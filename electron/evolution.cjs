const fs = require('node:fs');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const memory = require('./memory.cjs');
const artifacts = require('./artifacts.cjs');
const capabilities = require('./capabilities.cjs');
const commands = require('./commands.cjs');
const skills = require('./skills.cjs');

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
    const parsed = JSON.parse(artifacts.readText(evolutionFile(dataDir)));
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
  artifacts.writeText(evolutionFile(dataDir), JSON.stringify(store, null, 2));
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
  let lines = [];
  try {
    lines = artifacts.readLines(file).slice(-1500);
  } catch {
    return result;
  }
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
      let run = {};
      if (name.endsWith('.jsonl')) {
        for (const line of artifacts.readLines(path.join(dir, name))) {
          try {
            const event = JSON.parse(line);
            if (event.type === 'run_finished') run = event;
          } catch {
            // Ligne incomplète ignorée.
          }
        }
      } else {
        run = JSON.parse(artifacts.readText(path.join(dir, name)));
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

function safeToolForSkill(name) {
  try {
    const caps = capabilities.capabilitiesFor(name);
    if (caps.sensitive || caps.scope === 'vault' || caps.scope === 'mcp') return false;
    if (name === 'shell_run' || name === 'evolution_run_skill' || name === 'skill_read' || name === 'skill_list') return false;
    return true;
  } catch {
    return false;
  }
}

/**
 * Extrait uniquement des noms d’outils et des tâches déjà masquées.
 * Une trace touchant un outil sensible est ignorée en entier.
 */
function collectSafeSignals(dataDir) {
  const result = { sequences: [], tasks: [] };
  const dir = path.join(path.resolve(dataDir), 'traces');
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((name) => name.endsWith('.jsonl')).slice(-80);
  } catch {
    return result;
  }
  const sequenceCounts = new Map();
  const taskCounts = new Map();
  for (const name of names) {
    try {
      const events = [];
      for (const line of artifacts.readLines(path.join(dir, name))) {
        try {
          events.push(JSON.parse(line));
        } catch {
          // Ligne incomplète ignorée.
        }
      }
      const finished = [...events].reverse().find((event) => event.type === 'run_finished');
      if (!finished || finished.status === 'error' || finished.status === 'failed') continue;
      const started = events.find((event) => event.type === 'run_started') || {};
      const tools = [];
      let safe = true;
      for (const event of events) {
        if (event.type !== 'tool_call') continue;
        if (event.sensitive || !safeToolForSkill(event.tool)) {
          safe = false;
          break;
        }
        tools.push(String(event.tool));
      }
      if (!safe) continue;
      const sequence = tools.slice(0, 4);
      if (sequence.length >= 2) {
        const key = sequence.join('>');
        sequenceCounts.set(key, (sequenceCounts.get(key) || 0) + 1);
      }
      const task = String(started.task || '').replace(/\s+/g, ' ').trim();
      if (task.length >= 12 && task.length <= 180 && !/MASQU|mot de passe|secret|token|api[_-]?key|vault|coffre/i.test(task)) {
        taskCounts.set(task, (taskCounts.get(task) || 0) + 1);
      }
    } catch {
      // Trace illisible ignorée.
    }
  }
  result.sequences = [...sequenceCounts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([key, count]) => ({ tools: key.split('>'), count }))
    .sort((a, b) => b.count - a.count || b.tools.length - a.tools.length)
    .slice(0, 3);
  result.tasks = [...taskCounts.entries()]
    .filter(([, count]) => count >= 2)
    .map(([task, count]) => ({ task, count }))
    .sort((a, b) => b.count - a.count)
    .slice(0, 2);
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

function buildSuggestions(settings, observations, signals = {}) {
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
  for (const signal of Array.isArray(signals.sequences) ? signals.sequences : []) {
    const toolsList = (signal.tools || []).filter(safeToolForSkill).slice(0, 4);
    if (toolsList.length < 2) continue;
    const name = skills.slugify(`sequence-${toolsList.join('-')}`).slice(0, skills.MAX_NAME);
    const body = [
      '# Méthode observée',
      '',
      `Séquence d’outils réussie : ${toolsList.join(' → ')}.`,
      '',
      ...toolsList.map((tool, index) => `${index + 1}. Utiliser l’outil ${tool} et vérifier son résultat.`),
      '',
      'Contrôler chaque résultat avant de continuer. Ne pas répéter un appel identique en cas d’échec.',
    ].join('\n');
    rows.push({
      kind: 'propose_skill',
      dedupeKey: `skill:${name}`,
      title: `Créer la compétence ${name}`,
      reason: `Séquence ${toolsList.join(' → ')} réussie ${Math.max(2, Number(signal.count) || 2)} fois sur des traces sans outil sensible.`,
      risk: 'low',
      action: {
        type: 'propose_skill',
        operation: 'create',
        skill: {
          name,
          title: `Séquence ${toolsList.join(' → ')}`.slice(0, 100),
          description: `Méthode réutilisable : ${toolsList.join(' puis ')}.`.slice(0, 300),
          body,
        },
      },
    });
  }
  for (const signal of Array.isArray(signals.tasks) ? signals.tasks : []) {
    const task = String(signal.task || '').replace(/\s+/g, ' ').trim();
    if (task.length < 12 || task.length > 180 || task.startsWith('/')) continue;
    if (/MASQU|mot de passe|secret|token|api[_-]?key|vault|coffre/i.test(task)) continue;
    const name = commands.slugify(`routine-${task.split(/\s+/).slice(0, 4).join('-')}`).slice(0, 32) || 'routine';
    const commandName = NAME_SAFE(name);
    rows.push({
      kind: 'propose_command',
      dedupeKey: `commande:${commandName}`,
      title: `Créer la commande /${commandName}`,
      reason: `Tâche répétée ${Math.max(2, Number(signal.count) || 2)} fois dans des traces sans secret.`,
      risk: 'low',
      action: {
        type: 'propose_command',
        operation: 'create',
        command: {
          name: commandName,
          description: `Routine réutilisable : ${task}`.slice(0, 240),
          template: task,
        },
      },
    });
  }
  return rows.slice(0, 5);
}

function NAME_SAFE(value) {
  const clean = String(value || '').toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/^-+|-+$/g, '');
  return clean.length >= 2 ? clean.slice(0, 32) : 'routine-1';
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
  const signals = collectSafeSignals(dataDir);
  const suggestions = buildSuggestions(settings, observations, signals);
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
  } else if (action.type === 'propose_command') {
    const operation = String(action.operation || 'create');
    if (!['create', 'update', 'archive', 'restore'].includes(operation)) {
      throw new ValidationError('Opération de commande non autorisée.');
    }
    const input = commands.safeProposalInput(action.command || {});
    let saved;
    if (operation === 'create') {
      const existing = commands.list(dataDir).find((row) => row.name === input.name);
      if (existing) {
        saved = commands.update(dataDir, existing.id, input, { source: 'evolution' });
      } else {
        saved = commands.create(dataDir, input, { source: 'evolution' });
      }
      outcome = { commandId: saved.id, name: saved.name, version: saved.version, operation: existing ? 'update' : 'create' };
    } else {
      const ref = String(action.commandId || input.name || '').trim();
      if (!ref) throw new ValidationError('Commande cible manquante.');
      saved = operation === 'update'
        ? commands.update(dataDir, ref, input, { source: 'evolution' })
        : operation === 'archive'
          ? commands.archive(dataDir, ref)
          : commands.restore(dataDir, ref);
      outcome = { commandId: saved.id, name: saved.name, version: saved.version, operation };
    }
  } else if (action.type === 'propose_skill') {
    const operation = String(action.operation || 'create');
    if (!['create', 'update', 'archive', 'restore'].includes(operation)) {
      throw new ValidationError('Opération de compétence non autorisée.');
    }
    const input = skills.safeProposalInput(action.skill || {});
    let saved;
    if (operation === 'create') {
      if (!input.description || !input.body) throw new ValidationError('Compétence d’auto-évolution incomplète.');
      const existing = skills.list(dataDir).find((row) => row.name === (input.name || skills.slugify(input.title)));
      saved = existing
        ? skills.update(dataDir, existing.id, input, { source: 'evolution' })
        : skills.create(dataDir, input, { source: 'evolution' });
      outcome = { skillId: saved.id, name: saved.name, version: saved.version, operation: existing ? 'update' : 'create' };
    } else {
      const ref = String(action.skillId || input.name || input.title || '').trim();
      if (!ref) throw new ValidationError('Compétence cible manquante.');
      saved = operation === 'update'
        ? skills.update(dataDir, ref, input, { source: 'evolution' })
        : operation === 'archive'
          ? skills.archive(dataDir, ref)
          : skills.restore(dataDir, ref);
      outcome = { skillId: saved.id, name: saved.name, version: saved.version, operation };
    }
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
  collectSafeSignals,
  validateSetting,
  ALLOWED_SETTINGS,
  evolutionFile,
};
