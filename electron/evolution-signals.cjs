const fs = require('node:fs');
const path = require('node:path');
const artifacts = require('./artifacts.cjs');
const capabilities = require('./capabilities.cjs');
const { redactText } = require('./security.cjs');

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
        const tool = redactText(String(row.tool || row.name || 'inconnu')).slice(0, 80) || 'inconnu';
        result.byTool[tool] = (result.byTool[tool] || 0) + 1;
      }
    } catch {
      // Ligne d'audit illisible ignorée.
    }
  }
  return result;
}

/** Lit et déchiffre un fichier de trace JSONL une seule fois par scan. */
function readTraceEvents(dataDir, name, cache) {
  const key = `${path.resolve(dataDir)}|${name}`;
  if (cache && typeof cache.has === 'function' && cache.has(key)) return cache.get(key);
  let events = null;
  try {
    events = [];
    for (const line of artifacts.readLines(path.join(path.resolve(dataDir), 'traces', name))) {
      try {
        events.push(JSON.parse(line));
      } catch {
        // Ligne incomplète ignorée.
      }
    }
  } catch {
    events = null;
  }
  if (cache && typeof cache.set === 'function') cache.set(key, events);
  return events;
}

function collectTraces(dataDir, cache) {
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
        const events = readTraceEvents(dataDir, name, cache);
        if (!events) continue;
        for (const event of events) {
          if (event.type === 'run_finished') run = event;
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
function collectSafeSignals(dataDir, cache) {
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
      const events = readTraceEvents(dataDir, name, cache);
      if (!events) continue;
      const finished = [...events].reverse().find((event) => event.type === 'run_finished');
      if (!finished || finished.status === 'error' || finished.status === 'failed') continue;
      const started = events.find((event) => event.type === 'run_started') || {};
      const tools = [];
      let safe = true;
      for (const event of events) {
        if (event.type !== 'tool_call') continue;
        const toolName = String(event.tool || '');
        if (event.sensitive || !safeToolForSkill(toolName) || redactText(toolName) !== toolName) {
          safe = false;
          break;
        }
        tools.push(toolName);
      }
      if (!safe) continue;
      const sequence = tools.slice(0, 4);
      if (sequence.length >= 2) {
        const key = sequence.join('>');
        sequenceCounts.set(key, (sequenceCounts.get(key) || 0) + 1);
      }
      const task = String(started.task || '').replace(/\s+/g, ' ').trim();
      if (task.length >= 12 && task.length <= 180 && redactText(task) === task && !/MASQU|mot de passe|secret|token|api[_-]?key|vault|coffre/i.test(task)) {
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

function collectObservations(dataDir, settings, extra = {}, cache) {
  const audit = collectAudit(dataDir);
  const traces = collectTraces(dataDir, cache);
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

module.exports = {
  collectObservations,
  collectSafeSignals,
  readTraceEvents,
  safeToolForSkill,
};
