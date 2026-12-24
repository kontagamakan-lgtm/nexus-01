const fs = require('node:fs');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const memory = require('./memory.cjs');
const memoryBank = require('./memory-bank.cjs');
const artifacts = require('./artifacts.cjs');
const { collectObservations, collectSafeSignals, readTraceEvents, safeToolForSkill } = require('./evolution-signals.cjs');
const commands = require('./commands.cjs');
const skills = require('./skills.cjs');
const metrics = require('./metrics.cjs');
const audit = require('./audit.cjs');
const { redactText } = require('./security.cjs');
const hitlPolicy = require('./hitl-policy.cjs');
const scopeGuard = require('./scope-guard.cjs');
const { HITL_KEYS, DEFAULT_SETTINGS, validateSetting, applySetting } = require('./evolution-settings.cjs');
const extensionAudit = require('./extension-audit.cjs');
const instincts = require('./instincts.cjs');
const vaccine = require('./vaccine.cjs');
const evals = require('./evals.cjs');

// Bornes indicatives des réglages numériques historiquement proposés par les cycles.
const ALLOWED_SETTINGS = {
  agentMaxSteps: { min: 2, max: 20, integer: true },
  contextBudgetTokens: { min: 1500, max: 32000, integer: true },
  weeklyBudgetUsd: { min: 0, max: 100000, integer: false },
  monthlyBudgetUsd: { min: 0, max: 100000, integer: false },
  evolutionMaxCyclesPerDay: { min: 1, max: 1000, integer: true },
};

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
      proposals: (Array.isArray(parsed.proposals) ? parsed.proposals : []).map((row) => {
        if (!row || typeof row !== 'object' || row.approvalHash) return row;
        // Ancienne proposition : hash calculé sans blocage, marqué pour migration à l’application.
        return { ...row, approvalHash: extensionAudit.hashContent(row.action || {}), approvalHashLegacy: true };
      }),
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
    evolutionMaxCyclesPerDay: Math.max(1, Math.min(1000, Number(settings.evolutionMaxCyclesPerDay) || 1000)),
    providerCount: providers + (settings.apiKey ? 1 : 0),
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
    const toolsList = (signal.tools || []).filter((tool) => {
      const name = String(tool || '');
      return safeToolForSkill(name) && redactText(name) === name;
    }).slice(0, 4);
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
    if (redactText(task) !== task) continue;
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
          template: redactText(task),
        },
      },
    });
  }
  // Instincts NEXUS : signaux déjà stockés et sûrs, transformés uniquement en propositions existantes.
  const existingKeys = new Set(rows.map((row) => row.dedupeKey));
  for (const instinct of Array.isArray(signals.instincts) ? signals.instincts : []) {
    if (!instinct || typeof instinct !== 'object') continue;
    const trigger = redactText(String(instinct.trigger || '')).replace(/\s+/g, ' ').trim();
    const actionText = redactText(String(instinct.action || '')).replace(/\s+/g, ' ').trim();
    if (!trigger || !actionText) continue;
    const confidence = Math.max(0, Math.min(1, Number(instinct.confidence) || 0));
    const evidence = instinct.evidence && typeof instinct.evidence === 'object' ? instinct.evidence : {};
    if (evidence.kind === 'tool_sequence') {
      const toolsList = (Array.isArray(evidence.tools) ? evidence.tools : []).filter(safeToolForSkill).slice(0, 4);
      if (toolsList.length < 2) continue;
      const name = skills.slugify(`sequence-${toolsList.join('-')}`).slice(0, skills.MAX_NAME);
      const dedupeKey = `skill:${name}`;
      if (existingKeys.has(dedupeKey)) continue;
      existingKeys.add(dedupeKey);
      const body = [
        '# Méthode observée',
        '',
        `Séquence d’outils issue d’un instinct : ${toolsList.join(' → ')}.`,
        '',
        ...toolsList.map((tool, index) => `${index + 1}. Utiliser l’outil ${tool} et vérifier son résultat.`),
        '',
        'Contrôler chaque résultat avant de continuer. Ne pas répéter un appel identique en cas d’échec.',
      ].join('\n');
      rows.push({
        kind: 'propose_skill',
        dedupeKey,
        title: `Créer la compétence ${name}`,
        reason: `Instinct ${Math.round(confidence * 100)} % : ${trigger}`.slice(0, 240),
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
      continue;
    }
    if (evidence.kind === 'task_pattern') {
      const task = redactText(String(evidence.task || trigger.replace(/^Tâche répétée\s*:\s*/i, ''))).replace(/\s+/g, ' ').trim();
      if (task.length < 12 || task.length > 180 || task.startsWith('/')) continue;
      if (/MASQU|mot de passe|secret|token|api[_-]?key|vault|coffre/i.test(task)) continue;
      const name = commands.slugify(`routine-${task.split(/\s+/).slice(0, 4).join('-')}`).slice(0, 32) || 'routine';
      const commandName = NAME_SAFE(name);
      const dedupeKey = `commande:${commandName}`;
      if (existingKeys.has(dedupeKey)) continue;
      existingKeys.add(dedupeKey);
      rows.push({
        kind: 'propose_command',
        dedupeKey,
        title: `Créer la commande /${commandName}`,
        reason: `Instinct ${Math.round(confidence * 100)} % : ${trigger}`.slice(0, 240),
        risk: 'low',
        action: {
          type: 'propose_command',
          operation: 'create',
          command: {
            name: commandName,
            description: `Routine réutilisable : ${task}`.slice(0, 240),
            template: redactText(task).slice(0, 4000),
          },
        },
      });
      continue;
    }
    if (confidence >= 0.6) {
      const name = skills.slugify(`reflexe-${trigger}`).slice(0, skills.MAX_NAME) || 'reflexe';
      const dedupeKey = `skill:${name}`;
      if (existingKeys.has(dedupeKey)) continue;
      existingKeys.add(dedupeKey);
      const body = [
        '# Réflexe observé',
        '',
        `Déclencheur : ${trigger}`,
        '',
        actionText,
        '',
        'Vérifier chaque résultat avant de continuer.',
      ].join('\n');
      rows.push({
        kind: 'propose_skill',
        dedupeKey,
        title: `Créer la compétence ${name}`,
        reason: `Instinct ${Math.round(confidence * 100)} % : ${trigger}`.slice(0, 240),
        risk: 'low',
        action: {
          type: 'propose_skill',
          operation: 'create',
          skill: {
            name,
            title: `Réflexe : ${trigger}`.slice(0, 100),
            description: actionText.slice(0, 300),
            body,
          },
        },
      });
    }
  }
  // Boucle vaccin : propositions manuelles, jamais appliquées silencieusement.
  // Elles sont ajoutées hors du plafond habituel pour qu’aucun incident ne soit ignoré.
  const vaccineRows = [];
  if (settings.vaccineLoopEnabled === true) {
    const keys = new Set(rows.map((row) => row.dedupeKey));
    for (const row of Array.isArray(signals.vaccineSignals) ? signals.vaccineSignals : []) {
      if (!row || keys.has(row.dedupeKey)) continue;
      vaccineRows.push(row);
      keys.add(row.dedupeKey);
    }
  }
  return [...rows.slice(0, 5), ...vaccineRows];
}

function NAME_SAFE(value) {
  const clean = String(value || '').toLowerCase().replace(/[^a-z0-9_-]/g, '-').replace(/^-+|-+$/g, '');
  return clean.length >= 2 ? clean.slice(0, 32) : 'routine-1';
}

function bumpCycle(store, settings) {
  const max = Math.max(1, Math.min(1000, Number(settings.evolutionMaxCyclesPerDay) || 1000));
  if (store.cycles.date !== today()) store.cycles = { date: today(), count: 0 };
  if (store.cycles.count >= max) return false;
  store.cycles.count += 1;
  return true;
}

function recentlyProposed(store, dedupeKey) {
  const weekAgo = Date.now() - 7 * 86400000;
  return store.proposals.some((row) => row.dedupeKey === dedupeKey && Date.parse(row.createdAt) > weekAgo && row.status !== 'rejected' && row.status !== 'failed');
}

function resolveApplySetting(dataDir, deps = {}) {
  if (typeof deps.applySetting === 'function') return deps;
  return {
    ...deps,
    applySetting: async (key, value) => applySetting(dataDir, key, value),
  };
}

async function scan(dataDir, settings = {}, extra = {}, deps = {}) {
  if (!settings.evolutionEnabled) return { enabled: false, created: [], observations: null };
  const store = load(dataDir);
  if (!bumpCycle(store, settings)) {
    return { enabled: true, skipped: 'max_cycles', created: [], alreadyProposed: true, cyclesToday: store.cycles.count };
  }
  const traceCache = new Map();
  const observations = collectObservations(dataDir, settings, extra, traceCache);
  const alerts = evaluateApplied(dataDir, store, traceCache);
  const signals = {
    ...collectSafeSignals(dataDir, traceCache),
    instincts: instincts.evolutionSignals(dataDir, settings),
    vaccineSignals: settings.vaccineLoopEnabled === true ? vaccine.buildSuggestions(dataDir) : [],
  };
  const suggestions = buildSuggestions(settings, observations, signals).filter((suggestion) => {
    if (suggestion.action?.type === 'write_note' && !settings.obsidianEnabled) return false;
    return true;
  });
  const created = [];
  for (const suggestion of suggestions) {
    if (recentlyProposed(store, suggestion.dedupeKey)) continue;
    const proposal = {
      id: `prop-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`,
      ...suggestion,
      approvalHash: extensionAudit.hashContent(suggestion.action || {}),
      status: 'proposed',
      createdAt: new Date().toISOString(),
    };
    store.proposals.push(proposal);
    created.push(proposal);
  }
  store.proposals = store.proposals.slice(-100);
  store.applied = store.applied.slice(-100);
  save(dataDir, store);

  const applied = [];
  const errors = [];
  const autoDeps = { ...resolveApplySetting(dataDir, deps), skipCycleBump: true, traceCache };
  for (const proposal of created) {
    // Une proposition vaccin attend un clic humain : aucune application automatique.
    if (proposal.manualOnly === true) continue;
    try {
      const result = await applyProposal(dataDir, settings, proposal.id, autoDeps);
      applied.push({
        id: proposal.id,
        kind: proposal.kind,
        title: proposal.title,
        dedupeKey: proposal.dedupeKey,
        outcome: result.outcome,
      });
    } catch (err) {
      const message = redactText(String(err?.message || 'Application impossible.')).slice(0, 300);
      const next = load(dataDir);
      const row = next.proposals.find((item) => item.id === proposal.id);
      if (row && row.status === 'proposed') {
        row.status = 'failed';
        row.failedAt = new Date().toISOString();
        row.error = message;
        save(dataDir, next);
      }
      audit.logEvent(dataDir, 'evolution_auto_failed', {
        id: proposal.id,
        actionType: proposal.action?.type || '',
        message,
      });
      errors.push({ id: proposal.id, title: proposal.title, error: message });
    }
  }
  const finalStore = load(dataDir);
  const createdFinal = created.map((row) => finalStore.proposals.find((item) => item.id === row.id) || row);
  return {
    enabled: true,
    created: createdFinal,
    applied,
    alerts,
    errors,
    observations,
    cyclesToday: finalStore.cycles.count,
    maxPerDay: Math.max(1, Math.min(1000, Number(settings.evolutionMaxCyclesPerDay) || 1000)),
  };
}

const EVAL_MIN_RUNS = 4;

function summarizeMetricRows(rows) {
  const list = Array.isArray(rows) ? rows : [];
  const count = list.length;
  const ok = list.filter((row) => row.ok !== false).length;
  const totalCost = list.reduce((sum, row) => sum + (Number(row.cost_usd) || 0), 0);
  const totalTokens = list.reduce((sum, row) => sum + (Number(row.tokens) || 0), 0);
  return {
    count,
    okRate: count > 0 ? ok / count : 0,
    avgCostUsd: count > 0 ? totalCost / count : 0,
    avgTokens: count > 0 ? totalTokens / count : 0,
  };
}

/**
 * Exécutions utilisateur pour les tests avant/après : métriques des tâches agent
 * (commandes /nom incluses) complétées par le flux JSONL des traces.
 * Les cycles autonomes et tâches planifiées sont exclus.
 */
function userRunRows(dataDir, traceCache) {
  const rows = metrics.readAll(dataDir)
    .filter((row) => !['autonomy', 'scheduled', 'evolution', 'suggestion'].includes(String(row.kind || '')))
    .map((row) => ({ ...row, source: 'metric' }));
  const seen = new Set(rows.map((row) => String(row.id || '')));
  const dir = path.join(path.resolve(dataDir), 'traces');
  let names = [];
  try {
    names = fs.readdirSync(dir).filter((name) => name.endsWith('.jsonl')).slice(-120);
  } catch {
    names = [];
  }
  for (const name of names) {
    try {
      const events = readTraceEvents(dataDir, name, traceCache);
      if (!events) continue;
      let finished = null;
      for (const event of events) {
        if (event.type === 'run_finished') finished = event;
      }
      if (!finished) continue;
      const id = name.replace(/\.jsonl$/, '');
      if (seen.has(id)) continue;
      if (finished.kind && finished.kind !== 'agent') continue;
      const status = String(finished.status || '');
      rows.push({
        id,
        kind: 'agent',
        command: String(finished.command || ''),
        ok: finished.ok === true || status === 'done' || status === 'completed' || status === 'stopped',
        cost_usd: Number(finished.costUsd) || 0,
        tokens: Number(finished.tokens) || 0,
        created_at: String(finished.ts || ''),
        source: 'trace-jsonl',
      });
      seen.add(id);
    } catch {
      // Trace illisible ignorée.
    }
  }
  return rows.sort((a, b) => String(a.created_at || '').localeCompare(String(b.created_at || '')));
}

function baselineRows(dataDir, traceCache) {
  return userRunRows(dataDir, traceCache).slice(-20);
}

function modelKey(row) {
  return String(row.model || '').trim() || 'inconnu';
}

function taskKey(row) {
  const command = String(row.command || '').trim().replace(/^\/+/, '');
  if (command) return `/${command}`;
  return String(row.kind || 'agent').trim() || 'agent';
}

function summarizeGroups(rows, keyOf) {
  const buckets = new Map();
  for (const row of Array.isArray(rows) ? rows : []) {
    const key = keyOf(row);
    if (!buckets.has(key)) buckets.set(key, []);
    buckets.get(key).push(row);
  }
  const out = {};
  for (const [key, list] of [...buckets.entries()].sort((a, b) => a[0].localeCompare(b[0]))) {
    out[key] = summarizeMetricRows(list);
  }
  return out;
}

function breakdownRows(rows) {
  return {
    byModel: summarizeGroups(rows, modelKey),
    byTask: summarizeGroups(rows, taskKey),
  };
}

function isDegradedSummary(before, after) {
  return after.okRate < before.okRate - 0.25 || costRoseAbnormally(before.avgCostUsd, after.avgCostUsd);
}

function compareGroups(beforeMap, afterRows, keyOf) {
  const before = beforeMap && typeof beforeMap === 'object' ? beforeMap : {};
  const after = summarizeGroups(afterRows, keyOf);
  const out = {};
  const keys = [...new Set([...Object.keys(before), ...Object.keys(after)])].sort((a, b) => a.localeCompare(b));
  for (const key of keys) {
    const base = before[key] || null;
    const next = after[key] || null;
    let status = 'none';
    if (base && next && base.count >= EVAL_MIN_RUNS && next.count >= EVAL_MIN_RUNS) {
      status = isDegradedSummary(base, next) ? 'degraded' : 'ok';
    } else if (next) {
      status = 'insufficient';
    }
    out[key] = { before: base, after: next, status };
  }
  return out;
}

function baselineGroupsFor(entry, allRows) {
  if (entry && entry.baselineBreakdown && typeof entry.baselineBreakdown === 'object') {
    const saved = entry.baselineBreakdown;
    return {
      byModel: saved.byModel && typeof saved.byModel === 'object' ? saved.byModel : {},
      byTask: saved.byTask && typeof saved.byTask === 'object' ? saved.byTask : {},
    };
  }
  const since = String(entry?.appliedAt || '');
  const beforeRows = (Array.isArray(allRows) ? allRows : [])
    .filter((row) => !since || String(row.created_at || '') <= since)
    .slice(-20);
  return breakdownRows(beforeRows);
}

function costRoseAbnormally(before, after) {
  if (!(after > before)) return false;
  if (before <= 0) return after > 0.005;
  return after > before * 1.5 + 0.001;
}

/**
 * Compare les métriques après une évolution appliquée et signale les mesures dégradées.
 * Ne retire jamais une évolution : le retrait reste une action manuelle confirmée.
 */
function evaluateApplied(dataDir, store, traceCache) {
  const alerts = [];
  const now = new Date().toISOString();
  const allRows = userRunRows(dataDir, traceCache);
  for (const entry of store.applied) {
    if (!entry || entry.rolledBackAt) continue;
    if (!entry.before || !entry.before.rollback) continue;
    const base = entry.baseline;
    if (!base || base.count < 1) continue;
    const since = String(entry.appliedAt || '');
    const afterRows = allRows.filter((row) => String(row.created_at || '') > since);
    const after = summarizeMetricRows(afterRows);
    if (after.count < EVAL_MIN_RUNS) continue;
    const degraded = isDegradedSummary(base, after);
    const previousMeasurement = entry.measurement || {};
    const percent = (value) => Math.round((Number(value) || 0) * 100);
    const reason = `Mesure après l’évolution : réussite ${percent(after.okRate)} % contre ${percent(base.okRate)} % avant ; coût moyen ${after.avgCostUsd.toFixed(4)} $ contre ${base.avgCostUsd.toFixed(4)} $ sur ${after.count} exécution(s).`;
    const baselineGroups = baselineGroupsFor(entry, allRows);
    const byModel = compareGroups(baselineGroups.byModel, afterRows, modelKey);
    const byTask = compareGroups(baselineGroups.byTask, afterRows, taskKey);
    const measurement = {
      status: degraded ? 'degraded' : 'ok',
      evaluatedAt: now,
      sources: ['metrics.jsonl', 'traces JSONL', 'commandes utilisateur'],
      before: base,
      after,
      byModel,
      byTask,
      ...(degraded ? { alert: `Mesure dégradée. ${reason} Retrait manuel conseillé.` } : {}),
      ...(previousMeasurement.rollbackProposalId ? { rollbackProposalId: previousMeasurement.rollbackProposalId } : {}),
    };
    const history = Array.isArray(entry.measurementHistory) ? entry.measurementHistory.slice() : [];
    history.push(JSON.parse(JSON.stringify(measurement)));
    entry.measurementHistory = history.slice(-50);
    if (degraded) {
      alerts.push({
        id: entry.id,
        title: `Mesure dégradée : ${redactText(String(entry.title || entry.id || 'Évolution'))}`,
        reason,
        appliedAt: entry.appliedAt,
        measurement,
      });
    }
    entry.measurement = measurement;
  }
  return alerts;
}

function actionCommand(dataDir, action) {
  const operation = String(action.operation || 'create');
  if (!['create', 'update', 'archive', 'restore'].includes(operation)) {
    throw new ValidationError('Opération de commande non autorisée.');
  }
  const input = commands.safeProposalInput(action.command || {});
  let existing = null;
  if (operation === 'create') {
    existing = commands.list(dataDir).find((row) => row.name === input.name) || null;
    if (existing) existing = commands.get(dataDir, existing.id);
  } else {
    const ref = String(action.commandId || input.name || '').trim();
    if (ref) {
      try {
        existing = commands.get(dataDir, ref);
      } catch {
        existing = null;
      }
    }
  }
  let saved;
  if (operation === 'create') {
    saved = existing
      ? commands.update(dataDir, existing.id, input, { source: 'evolution' })
      : commands.create(dataDir, input, { source: 'evolution' });
  } else {
    const ref = String(action.commandId || input.name || '').trim();
    if (!ref) throw new ValidationError('Commande cible manquante.');
    saved = operation === 'update'
      ? commands.update(dataDir, ref, input, { source: 'evolution' })
      : operation === 'archive'
        ? commands.archive(dataDir, ref)
        : commands.restore(dataDir, ref);
  }
  const outcome = { commandId: saved.id, name: saved.name, version: saved.version, operation: existing && operation === 'create' ? 'update' : operation };
  const before = {
    type: 'propose_command',
    existed: Boolean(existing),
    previousVersion: existing?.version || null,
  };
  if (!existing) {
    before.rollback = { type: 'propose_command', operation: 'archive', commandId: saved.id };
  } else if (operation === 'archive') {
    before.rollback = { type: 'propose_command', operation: 'restore', commandId: existing.id };
  } else if (operation === 'restore') {
    before.rollback = { type: 'propose_command', operation: 'archive', commandId: existing.id };
  } else {
    before.rollback = {
      type: 'propose_command',
      operation: 'update',
      commandId: existing.id,
      command: { name: existing.name, description: existing.description, template: existing.template },
    };
  }
  return { outcome, before };
}

function actionSkill(dataDir, action) {
  const operation = String(action.operation || 'update');
  if (!['create', 'update', 'archive', 'restore'].includes(operation)) {
    throw new ValidationError('Opération de compétence non autorisée.');
  }
  const input = skills.safeProposalInput(action.skill || {});
  let existing = null;
  if (operation === 'create') {
    const found = skills.list(dataDir).find((row) => row.name === (input.name || skills.slugify(input.title)));
    if (found) existing = skills.get(dataDir, found.id);
  } else {
    const ref = String(action.skillId || input.name || input.title || '').trim();
    if (ref) {
      try {
        existing = skills.get(dataDir, ref);
      } catch {
        existing = null;
      }
    }
  }
  let saved;
  if (operation === 'create') {
    if (!input.description || !input.body) throw new ValidationError('Compétence d’auto-évolution incomplète.');
    saved = existing
      ? skills.update(dataDir, existing.id, input, { source: 'evolution' })
      : skills.create(dataDir, input, { source: 'evolution' });
  } else {
    const ref = String(action.skillId || input.name || input.title || '').trim();
    if (!ref) throw new ValidationError('Compétence cible manquante.');
    saved = operation === 'update'
      ? skills.update(dataDir, ref, input, { source: 'evolution' })
      : operation === 'archive'
        ? skills.archive(dataDir, ref)
        : skills.restore(dataDir, ref);
  }
  const outcome = { skillId: saved.id, name: saved.name, version: saved.version, operation: existing && operation === 'create' ? 'update' : operation };
  const before = {
    type: 'propose_skill',
    existed: Boolean(existing),
    previousVersion: existing?.version || null,
  };
  if (!existing) {
    before.rollback = { type: 'propose_skill', operation: 'archive', skillId: saved.id };
  } else if (operation === 'archive') {
    before.rollback = { type: 'propose_skill', operation: 'restore', skillId: existing.id };
  } else if (operation === 'restore') {
    before.rollback = { type: 'propose_skill', operation: 'archive', skillId: existing.id };
  } else {
    before.rollback = {
      type: 'propose_skill',
      operation: 'update',
      skillId: existing.id,
      skill: { name: existing.name, title: existing.title, description: existing.description, body: existing.body },
    };
  }
  return { outcome, before };
}

async function applyProposal(dataDir, settings = {}, id, deps = {}) {
  if (!settings.evolutionEnabled) throw new ValidationError('L’auto-évolution est désactivée.');
  const store = load(dataDir);
  const proposal = store.proposals.find((row) => row.id === id);
  if (!proposal) throw new ValidationError('Proposition introuvable.');
  if (proposal.status !== 'proposed') throw new ValidationError('Cette proposition a déjà été traitée.');
  const action = proposal.action || {};
  // L’accord est lié au hash exact de l’action. Les anciennes propositions sont migrées sans blocage.
  const computedHash = extensionAudit.hashContent(action);
  if (proposal.approvalHash) {
    if (proposal.approvalHash !== computedHash) {
      audit.logEvent(dataDir, 'evolution_integrity_failed', { id: proposal.id, expected: proposal.approvalHash, actual: computedHash });
      throw new ValidationError('Contenu de la proposition modifié : application refusée.');
    }
  } else {
    proposal.approvalHash = computedHash;
    proposal.approvalHashLegacy = true;
  }
  if (proposal.approvalHashLegacy) {
    proposal.approvalHashLegacy = false;
    proposal.hashMigratedAt = new Date().toISOString();
    audit.logEvent(dataDir, 'evolution_proposal_migrated', { id: proposal.id, approvalHash: computedHash });
  }
  // Les réglages (y compris sécurité, HITL, périmètre et HMAC) ne sont pas filtrés
  // par l’audit des extensions : leur hash d’intégrité et l’audit d’évolution suffisent.
  let auditResult = { snapshot: null };
  if (action.type !== 'set_setting') {
    const auditKind = action.type === 'propose_skill' ? 'skill' : action.type === 'propose_command' ? 'command' : 'evolution';
    const auditInput = auditKind === 'skill' ? (action.skill || {}) : auditKind === 'command' ? (action.command || {}) : { title: proposal.title, action };
    auditResult = extensionAudit.auditAndRecord(dataDir, auditKind, auditInput, 'apply', { proposalId: proposal.id });
  }
  if (!deps.skipCycleBump && !bumpCycle(store, settings)) throw new ValidationError('Limite de cycles d’auto-évolution atteinte pour aujourd’hui.');
  let outcome;
  let before = null;
  if (action.type === 'set_setting') {
    const key = String(action.key || '').trim();
    const value = validateSetting(key, action.value);
    if (typeof deps.applySetting !== 'function') throw new ValidationError('Application des réglages indisponible.');
    let previous;
    if (HITL_KEYS.has(key)) previous = hitlPolicy.list(dataDir);
    else if (key === 'scopePolicy') previous = scopeGuard.load(dataDir);
    else if (key === 'auditHmacEnabled') previous = audit.status(dataDir).enabled;
    else {
      const rawPrevious = settings[key] !== undefined ? settings[key] : DEFAULT_SETTINGS[key];
      if (rawPrevious === undefined) previous = null;
      else {
        try {
          previous = validateSetting(key, rawPrevious);
        } catch {
          previous = rawPrevious;
        }
      }
    }
    await deps.applySetting(key, value);
    outcome = { key, value };
    before = { type: 'set_setting', key, previous, rollback: { type: 'set_setting', key, value: previous } };
  } else if (action.type === 'propose_command') {
    const executed = actionCommand(dataDir, action);
    outcome = executed.outcome;
    before = executed.before;
  } else if (action.type === 'propose_skill') {
    const executed = actionSkill(dataDir, action);
    outcome = executed.outcome;
    before = executed.before;
  } else if (action.type === 'propose_eval') {
    const scenario = action.scenario && typeof action.scenario === 'object' ? action.scenario : {};
    const saved = evals.saveScenario(dataDir, {
      name: scenario.name,
      prompt: scenario.prompt,
      mustContain: scenario.mustContain || '',
      mustNotContain: scenario.mustNotContain || '',
      minChars: scenario.minChars ?? 30,
    });
    outcome = { scenarioId: saved.id, name: saved.name, kind: 'vaccine' };
    before = {
      type: 'propose_eval',
      scenarioId: saved.id,
      rollback: { type: 'remove_eval_scenario', id: saved.id },
    };
  } else if (action.type === 'propose_instinct') {
    const input = action.instinct && typeof action.instinct === 'object' ? action.instinct : {};
    const saved = instincts.applyVaccine(dataDir, settings, input);
    outcome = { instinctId: saved.row.id, trigger: saved.row.trigger, kind: 'vaccine', added: saved.added };
    before = saved.added
      ? { type: 'propose_instinct', instinctId: saved.row.id, rollback: { type: 'remove_instinct', id: saved.row.id } }
      : null;
  } else if (action.type === 'write_note') {
    const title = String(action.title || proposal.title || '').trim();
    const body = String(action.body || '').trim();
    if (!title || !body) throw new ValidationError('Note d’auto-évolution incomplète.');
    if (!settings.obsidianEnabled) throw new ValidationError('Le cerveau Obsidian doit être activé pour cette proposition.');
    const saved = await memory.rememberKnowledge(settings, { title, body, tags: action.tags || ['evolution'] });
    if (!saved?.written) throw new ValidationError('Écriture de la note impossible (cerveau plein ou dossier indisponible).');
    outcome = { path: saved.path };
    before = {
      type: 'write_note',
      path: saved.path,
      title: saved.title || title,
      folder: saved.folder || '02_Knowledge',
      rollback: {
        type: 'remove_note',
        path: saved.path,
        title: saved.title || title,
        folder: saved.folder || '02_Knowledge',
      },
    };
  } else {
    throw new ValidationError('Action d’auto-évolution non autorisée.');
  }
  proposal.status = 'applied';
  proposal.appliedAt = new Date().toISOString();
  const beforeRows = baselineRows(dataDir, deps.traceCache);
  const baseline = summarizeMetricRows(beforeRows);
  const baselineBreakdown = breakdownRows(beforeRows);
  store.applied.push({
    id: proposal.id,
    dedupeKey: proposal.dedupeKey,
    title: proposal.title,
    appliedAt: proposal.appliedAt,
    action,
    outcome,
    before,
    baseline,
    baselineBreakdown,
    measurement: null,
  });
  if (proposal.rollbackOf) {
    const original = store.applied.find((row) => row.id === proposal.rollbackOf);
    if (original) {
      original.rolledBackAt = proposal.appliedAt;
      original.rollbackOutcome = outcome;
      original.rolledBackBy = proposal.id;
    }
  }
  save(dataDir, store);
  audit.logEvent(dataDir, 'evolution_applied', {
    id: proposal.id,
    actionType: action.type,
    key: action.key || '',
    operation: outcome.operation || '',
    auto: deps.skipCycleBump === true,
    sha256: computedHash,
    snapshot: auditResult.snapshot,
  });
  memoryBank.recordEvolution(dataDir, { outcome: 'success', actionType: action.type, title: proposal.title || action.title || action.key || '' });
  return { proposal, outcome, cyclesToday: store.cycles.count };
}

/** Retrait manuel d’une évolution appliquée. L’action inverse reste bornée par les validations. */
async function rollbackApplied(dataDir, settings = {}, appliedId, deps = {}) {
  const store = load(dataDir);
  const entry = store.applied.find((row) => row.id === appliedId);
  if (!entry) throw new ValidationError('Évolution appliquée introuvable.');
  if (entry.rolledBackAt) throw new ValidationError('Cette évolution est déjà retirée.');
  const action = entry.before?.rollback;
  if (!action) throw new ValidationError('Retrait manuel indisponible pour cette action.');
  let outcome;
  if (action.type === 'set_setting') {
    const value = validateSetting(action.key, action.value);
    if (typeof deps.applySetting !== 'function') throw new ValidationError('Application des réglages indisponible.');
    await deps.applySetting(action.key, value);
    outcome = { key: action.key, value };
  } else if (action.type === 'propose_skill') {
    outcome = actionSkill(dataDir, action).outcome;
  } else if (action.type === 'propose_command') {
    outcome = actionCommand(dataDir, action).outcome;
  } else if (action.type === 'remove_note') {
    outcome = await memory.removeKnowledge(settings, action);
  } else if (action.type === 'remove_instinct') {
    outcome = instincts.forget(dataDir, action.id, settings);
  } else if (action.type === 'remove_eval_scenario') {
    outcome = evals.removeScenario(dataDir, action.id);
  } else {
    throw new ValidationError('Retrait non autorisé.');
  }
  entry.rolledBackAt = new Date().toISOString();
  entry.rollbackOutcome = outcome;
  save(dataDir, store);
  audit.logEvent(dataDir, 'evolution_rolled_back', { id: entry.id, actionType: action.type });
  memoryBank.recordEvolution(dataDir, { outcome: 'rollback', actionType: action.type, title: entry.title || '' });
  return { applied: entry, outcome };
}

function rejectProposal(dataDir, id) {
  const store = load(dataDir);
  const proposal = store.proposals.find((row) => row.id === id);
  if (!proposal) throw new ValidationError('Proposition introuvable.');
  if (proposal.status !== 'proposed') throw new ValidationError('Cette proposition a déjà été traitée.');
  proposal.status = 'rejected';
  proposal.rejectedAt = new Date().toISOString();
  save(dataDir, store);
  memoryBank.recordEvolution(dataDir, { outcome: 'rejected', actionType: proposal.action?.type || '', title: proposal.title || '' });
  return { proposal };
}

function status(dataDir, settings = {}) {
  const store = load(dataDir);
  const maxPerDay = Math.max(1, Math.min(1000, Number(settings.evolutionMaxCyclesPerDay) || 1000));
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
  evaluateApplied,
  rollbackApplied,
  summarizeMetricRows,
  validateSetting,
  applySetting,
  ALLOWED_SETTINGS,
  evolutionFile,
};
