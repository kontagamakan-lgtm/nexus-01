const fs = require('node:fs');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const memory = require('./memory.cjs');

const ALLOWED_SETTINGS = {
  agentMaxSteps: { min: 2, max: 20, integer: true },
  contextBudgetTokens: { min: 1500, max: 32000, integer: true },
  weeklyBudgetUsd: { min: 0, max: 100000, integer: false },
  monthlyBudgetUsd: { min: 0, max: 100000, integer: false },
  evolutionMaxCyclesPerDay: { min: 1, max: 10, integer: true },
};
const FORBIDDEN_KEYS = new Set(['apiKey', 'apiKeys', 'providers', 'allowedRoot', 'obsidianVault', 'shellEnabled', 'browserEnabled', 'browserAllowedDomains', 'autonomyMode', 'autonomyAllowDangerous']);

function today() {
  return new Date().toISOString().slice(0, 10);
}

function evolutionFile(dataDir) {
  return path.join(path.resolve(dataDir), 'evolution.json');
}

function emptyStore() {
  return { createdAt: new Date().toISOString(), proposals: [], applied: [], cycles: { date: today(), count: 0 } };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(evolutionFile(dataDir), 'utf8'));
    return {
      createdAt: parsed.createdAt || new Date().toISOString(),
      proposals: Array.isArray(parsed.proposals) ? parsed.proposals : [],
      applied: Array.isArray(parsed.applied) ? parsed.applied : [],
      cycles: parsed.cycles && parsed.cycles.date === today() ? parsed.cycles : { date: today(), count: 0 },
    };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  fs.mkdirSync(path.resolve(dataDir), { recursive: true });
  const file = evolutionFile(dataDir);
  const tmp = `${file}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(store, null, 2), 'utf8');
  fs.renameSync(tmp, file);
}

function settingsSignature(settings = {}) {
  const providers = Array.isArray(settings.providers) ? settings.providers.length : 0;
  return {
    agentMaxSteps: Number(settings.agentMaxSteps) || 8,
    contextBudgetTokens: Number(settings.contextBudgetTokens) || 6000,
    maxTokens: Number(settings.maxTokens) || 2048,
    temperature: typeof settings.temperature === 'number' ? settings.temperature : 0.2,
    timeoutSeconds: Number(settings.timeoutSeconds) || 45,
    weeklyBudgetUsd: Number(settings.weeklyBudgetUsd) || 0,
    monthlyBudgetUsd: Number(settings.monthlyBudgetUsd) || 0,
    evolutionMaxCyclesPerDay: Number(settings.evolutionMaxCyclesPerDay) || 3,
    providerCount: providers + (settings.apiKey ? 1 : 0),
  };
}

function collectAudit(dataDir) {
  const result = { denials: 0, failures: 0, byTool: {} };
  const file = path.join(path.resolve(dataDir), 'audit', 'audit.jsonl');
  let raw = '';
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    return result;
  }
  const lines = raw.trim().split(/\r?\n/).slice(-1500);
  for (const line of lines) {
    try {
      const row = JSON.parse(line);
      if (row.type === 'approval_denied' || row.type === 'gate_denied' || row.status === 'denied') result.denials += 1;
      if (row.type === 'tool_error' || row.ok === false) {
        result.failures += 1;
        const tool = String(row.tool || row.name || 'inconnu');
        result.byTool[tool] = (result.byTool[tool] || 0) + 1;
      }
    } catch {
      // Ligne d'audit illisible ignorée.
    }
  }
  return result;
}

function collectTraces(dataDir) {
  const result = { total: 0, failed: 0, maxStepsStops: 0, budgetStops: 0 };
  const dir = path.join(path.resolve(dataDir), 'traces');
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((name) => name.endsWith('.jsonl') || name.endsWith('.json')).slice(-200);
  } catch {
    return result;
  }
  for (const name of names) {
    try {
      const raw = fs.readFileSync(path.join(dir, name), 'utf8');
      let run = {};
      if (name.endsWith('.jsonl')) {
        for (const line of raw.split(/\r?\n/).filter(Boolean)) {
          try {
            const event = JSON.parse(line);
            if (event.type === 'run_finished') run = event;
          } catch {
            // Ligne incomplète ignorée.
          }
        }
      } else {
        run = JSON.parse(raw);
      }
      result.total += 1;
      if (run.status === 'error' || run.status === 'failed') result.failed += 1;
      if (run.stopReason === 'max_steps' || run.stopReason === 'maxSteps') result.maxStepsStops += 1;
      if (run.stopReason === 'context_budget' || run.stopReason === 'budget') result.budgetStops += 1;
    } catch {
      // Trace illisible ignorée.
    }
  }
  return result;
}

function oldestBackupAgeDays(dataDir) {
  const dir = path.join(path.resolve(dataDir), 'backups');
  try {
    const names = fs.readdirSync(dir).filter((name) => /\.(zip|nexusbackup)$/i.test(name));
    if (names.length === 0) return Infinity;
    const times = names.map((name) => {
      try {
        return fs.statSync(path.join(dir, name)).mtimeMs;
      } catch {
        return Date.now();
      }
    });
    const oldest = Math.min(...times);
    return Math.floor((Date.now() - oldest) / 86400000);
  } catch {
    return Infinity;
  }
}

function collectObservations(dataDir, settings, extra = {}) {
  const audit = collectAudit(dataDir);
  const traces = collectTraces(dataDir);
  const providers = (Array.isArray(settings.providers) ? settings.providers.length : 0) + (settings.apiKey ? 1 : 0);
  return {
    denials: extra.denials ?? audit.denials,
    failures: extra.failures ?? audit.failures,
    byTool: extra.byTool || audit.byTool,
    runs: extra.runs || traces,
    providers: extra.providers ?? providers,
    oldestBackupAgeDays: extra.oldestBackupAgeDays ?? oldestBackupAgeDays(dataDir),
  };
}

function buildSuggestions(settings, observations) {
  const rows = [];
  const current = settingsSignature(settings);
  const byTool = observations.byTool || {};
  const topTool = Object.entries(byTool).sort((a, b) => b[1] - a[1])[0];
  const runs = observations.runs || { total: 0, failed: 0, maxStepsStops: 0, budgetStops: 0 };

  if (observations.denials >= 3) {
    rows.push({
      kind: 'write_note',
      dedupeKey: 'confirmation-note',
      title: 'Revoir les confirmations refusées',
      reason: `${observations.denials} confirmation(s) refusée(s) dans l’audit récent.`,
      risk: 'low',
      action: {
        type: 'write_note',
        title: 'Auto-évolution - confirmations refusées',
        tags: ['evolution', 'securite'],
        body: `# Confirmations refusées\n\n${observations.denials} confirmation(s) ont été refusées.\n\nVérifiez les actions proposées et le contrat de sécurité dans Paramètres > Agent.`,
      },
    });
  }
  if (runs.maxStepsStops >= 2 && current.agentMaxSteps < 20) {
    const value = Math.min(20, current.agentMaxSteps + 2);
    rows.push({
      kind: 'set_setting',
      dedupeKey: `agentMaxSteps:${value}`,
      title: 'Augmenter la limite d’étapes de l’agent',
      reason: `${runs.maxStepsStops} tâche(s) se sont arrêtées à la limite de ${current.agentMaxSteps} étapes.`,
      risk: 'low',
      action: { type: 'set_setting', key: 'agentMaxSteps', value },
    });
  }
  if (runs.budgetStops >= 2 && current.contextBudgetTokens < 32000) {
    const value = Math.min(32000, Math.max(1500, current.contextBudgetTokens * 2));
    rows.push({
      kind: 'set_setting',
      dedupeKey: `contextBudgetTokens:${value}`,
      title: 'Augmenter le budget de contexte',
      reason: `${runs.budgetStops} tâche(s) ont atteint le budget de ${current.contextBudgetTokens} jetons.`,
      risk: 'low',
      action: { type: 'set_setting', key: 'contextBudgetTokens', value },
    });
  }
  if (topTool && topTool[1] >= 2 && observations.failures >= 2) {
    rows.push({
      kind: 'write_note',
      dedupeKey: `tool-failures:${topTool[0]}`,
      title: `Bilan des erreurs de l’outil ${topTool[0]}`,
      reason: `${observations.failures} erreur(s) récente(s), dont ${topTool[1]} pour ${topTool[0]}.`,
      risk: 'low',
      action: {
        type: 'write_note',
        title: `Auto-évolution - erreurs ${topTool[0]}`,
        tags: ['evolution', 'erreurs'],
        body: `# Erreurs de l’outil ${topTool[0]}\n\n${observations.failures} erreur(s) enregistrée(s).\n\nVérifiez les réglages, les droits d’accès et le dossier autorisé avant de relancer la tâche.`,
      },
    });
  }
  if (observations.providers <= 1 && runs.total >= 2) {
    rows.push({
      kind: 'write_note',
      dedupeKey: 'backup-provider-note',
      title: 'Prévoir un fournisseur de secours',
      reason: `${runs.total} exécution(s) avec ${observations.providers} fournisseur configuré.`,
      risk: 'low',
      action: {
        type: 'write_note',
        title: 'Auto-évolution - fournisseur de secours',
        tags: ['evolution', 'fournisseurs'],
        body: '# Fournisseur de secours\n\nAjoutez une clé de secours dans Paramètres > Fournisseurs pour continuer en cas d’indisponibilité du fournisseur principal.',
      },
    });
  }
  if (Number.isFinite(observations.oldestBackupAgeDays) && observations.oldestBackupAgeDays > 7) {
    rows.push({
      kind: 'write_note',
      dedupeKey: 'backup-reminder',
      title: 'Penser à sauvegarder NEXUS-01',
      reason: observations.oldestBackupAgeDays === Infinity ? 'Aucune sauvegarde trouvée.' : `Dernière sauvegarde ancienne (${observations.oldestBackupAgeDays} jours).`,
      risk: 'low',
      action: {
        type: 'write_note',
        title: 'Auto-évolution - sauvegarde',
        tags: ['evolution', 'sauvegarde'],
        body: '# Sauvegarde\n\nCréez une sauvegarde complète depuis Paramètres > Données et lancez le test de restauration.',
      },
    });
  }
  return rows.slice(0, 5);
}

function bumpCycle(store, settings) {
  const max = Math.max(1, Math.min(10, Number(settings.evolutionMaxCyclesPerDay) || 3));
  if (store.cycles.date !== today()) store.cycles = { date: today(), count: 0 };
  if (store.cycles.count >= max) return false;
  store.cycles.count += 1;
  return true;
}

function recentlyProposed(store, dedupeKey) {
  const weekAgo = Date.now() - 7 * 86400000;
  return store.proposals.some((row) => row.dedupeKey === dedupeKey && Date.parse(row.createdAt) > weekAgo && row.status !== 'rejected');
}

function scan(dataDir, settings = {}, extra = {}) {
  if (!settings.evolutionEnabled) return { enabled: false, created: [], observations: null };
  const store = load(dataDir);
  if (!bumpCycle(store, settings)) {
    return { enabled: true, skipped: 'max_cycles', created: [], alreadyProposed: true, cyclesToday: store.cycles.count };
  }
  const observations = collectObservations(dataDir, settings, extra);
  const suggestions = buildSuggestions(settings, observations);
  const created = [];
  for (const suggestion of suggestions) {
    if (recentlyProposed(store, suggestion.dedupeKey)) continue;
    const proposal = {
      id: `prop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      ...suggestion,
      status: 'proposed',
      createdAt: new Date().toISOString(),
    };
    store.proposals.push(proposal);
    created.push(proposal);
  }
  store.proposals = store.proposals.slice(-100);
  store.applied = store.applied.slice(-100);
  save(dataDir, store);
  return { enabled: true, created, observations, cyclesToday: store.cycles.count, maxPerDay: settings.evolutionMaxCyclesPerDay || 3 };
}

function validateSetting(key, value) {
  if (FORBIDDEN_KEYS.has(key) || !Object.prototype.hasOwnProperty.call(ALLOWED_SETTINGS, key)) {
    throw new ValidationError('Réglage non autorisé pour l’auto-évolution.');
  }
  const rule = ALLOWED_SETTINGS[key];
  const num = Number(value);
  if (!Number.isFinite(num) || num < rule.min || num > rule.max) throw new ValidationError(`Valeur refusée pour ${key}.`);
  if (rule.integer && !Number.isInteger(num)) throw new ValidationError(`${key} doit être un entier.`);
  return num;
}

async function applyProposal(dataDir, settings = {}, id, deps = {}) {
  if (!settings.evolutionEnabled) throw new ValidationError('L’auto-évolution est désactivée.');
  const store = load(dataDir);
  const proposal = store.proposals.find((row) => row.id === id);
  if (!proposal) throw new ValidationError('Proposition introuvable.');
  if (proposal.status !== 'proposed') throw new ValidationError('Cette proposition a déjà été traitée.');
  if (!bumpCycle(store, settings)) throw new ValidationError('Limite de cycles d’auto-évolution atteinte pour aujourd’hui.');
  const action = proposal.action || {};
  let outcome;
  if (action.type === 'set_setting') {
    const value = validateSetting(action.key, action.value);
    if (typeof deps.applySetting !== 'function') throw new ValidationError('Application des réglages indisponible.');
    await deps.applySetting(action.key, value);
    outcome = { key: action.key, value };
  } else if (action.type === 'write_note') {
    const title = String(action.title || proposal.title || '').trim();
    const body = String(action.body || '').trim();
    if (!title || !body) throw new ValidationError('Note d’auto-évolution incomplète.');
    if (!settings.obsidianEnabled) throw new ValidationError('Le cerveau Obsidian doit être activé pour cette proposition.');
    const saved = await memory.rememberKnowledge(settings, { title, body, tags: action.tags || ['evolution'] });
    if (!saved?.written) throw new ValidationError('Écriture de la note impossible (cerveau plein ou dossier indisponible).');
    outcome = { path: saved.path };
  } else {
    throw new ValidationError('Action d’auto-évolution non autorisée.');
  }
  proposal.status = 'applied';
  proposal.appliedAt = new Date().toISOString();
  store.applied.push({ id: proposal.id, dedupeKey: proposal.dedupeKey, title: proposal.title, appliedAt: proposal.appliedAt, action, outcome });
  save(dataDir, store);
  return { proposal, outcome, cyclesToday: store.cycles.count };
}

function rejectProposal(dataDir, id) {
  const store = load(dataDir);
  const proposal = store.proposals.find((row) => row.id === id);
  if (!proposal) throw new ValidationError('Proposition introuvable.');
  if (proposal.status !== 'proposed') throw new ValidationError('Cette proposition a déjà été traitée.');
  proposal.status = 'rejected';
  proposal.rejectedAt = new Date().toISOString();
  save(dataDir, store);
  return { proposal };
}

function status(dataDir, settings = {}) {
  const store = load(dataDir);
  const maxPerDay = Math.max(1, Math.min(10, Number(settings.evolutionMaxCyclesPerDay) || 3));
  const current = store.cycles.date === today() ? store.cycles.count : 0;
  return {
    enabled: Boolean(settings.evolutionEnabled),
    proposals: store.proposals.slice().reverse(),
    applied: store.applied.slice().reverse(),
    cyclesToday: current,
    maxPerDay,
    stats: settings.evolutionEnabled ? collectObservations(dataDir, settings) : null,
  };
}

module.exports = {
  scan,
  applyProposal,
  rejectProposal,
  status,
  load,
  buildSuggestions,
  collectObservations,
  validateSetting,
  ALLOWED_SETTINGS,
  evolutionFile,
};
