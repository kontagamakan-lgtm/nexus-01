const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactValue } = require('./security.cjs');
const timing = require('./timing.cjs');
const artifacts = require('./artifacts.cjs');

const MAX_TRACES = 80;
const MAX_STRING = 12000;
const seqCache = new Map();

function tracesDir(dataDir) {
  return path.join(dataDir, 'traces');
}

function auditPath(dataDir) {
  return path.join(dataDir, 'audit', 'chain.jsonl');
}

function safeId(runId) {
  const id = String(runId || '');
  if (!/^[a-zA-Z0-9_-]{1,80}$/.test(id)) throw new ValidationError('Identifiant de trace invalide.');
  return id;
}

function tracePath(dataDir, runId) {
  return path.join(tracesDir(dataDir), `${safeId(runId)}.jsonl`);
}

function limitValue(value) {
  if (typeof value === 'string' && value.length > MAX_STRING) return `${value.slice(0, MAX_STRING)}…`;
  if (Array.isArray(value)) return value.slice(0, 50).map(limitValue);
  if (value && typeof value === 'object') {
    const out = {};
    let count = 0;
    for (const [key, inner] of Object.entries(value)) {
      count += 1;
      if (count > 80) break;
      out[key] = limitValue(inner);
    }
    return out;
  }
  return value;
}

function nextSeq(runId, file) {
  if (seqCache.has(runId)) return seqCache.get(runId) + 1;
  let seq = 0;
  try {
    const lines = artifacts.readLines(file);
    for (let index = lines.length - 1; index >= 0; index -= 1) {
      try {
        const parsed = JSON.parse(lines[index]);
        if (Number.isInteger(parsed.seq)) {
          seq = parsed.seq + 1;
          break;
        }
      } catch {
        // Ligne coupée : on continue vers le début.
      }
    }
  } catch {
    seq = 0;
  }
  return seq;
}

function writeLine(dataDir, runId, record) {
  const dir = tracesDir(dataDir);
  fs.mkdirSync(dir, { recursive: true });
  const file = tracePath(dataDir, runId);
  const seq = nextSeq(safeId(runId), file);
  const row = { seq, ts: new Date().toISOString(), ...record };
  artifacts.appendLine(file, JSON.stringify(redactValue(row)));
  seqCache.set(safeId(runId), seq);
  return row;
}

function start(dataDir, runId, meta = {}) {
  const id = safeId(runId);
  seqCache.delete(id);
  prune(dataDir);
  writeLine(dataDir, id, {
    type: 'run_started',
    kind: meta.kind || 'agent',
    task: String(meta.task || '').slice(0, 8000),
    model: meta.model || '',
    input: meta.input || {},
  });
  return id;
}

function append(dataDir, runId, type, payload = {}) {
  return writeLine(dataDir, runId, { type: String(type || 'event'), ...limitValue(payload) });
}

function hashFile(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function sealAudit(dataDir, runId, file) {
  const target = auditPath(dataDir);
  fs.mkdirSync(path.dirname(target), { recursive: true });
  let prevHash = '';
  try {
    const lines = artifacts.readLines(target);
    if (lines.length > 0) prevHash = JSON.parse(lines[lines.length - 1]).hash || '';
  } catch {
    prevHash = '';
  }
  const traceHash = hashFile(file);
  const ts = new Date().toISOString();
  const hash = crypto.createHash('sha256').update(`${prevHash}|${traceHash}|${runId}|${ts}`).digest('hex');
  const entry = { ts, type: 'trace.seal', runId, traceHash, prevHash, hash };
  artifacts.appendLine(target, JSON.stringify(entry));
  return entry;
}

function finish(dataDir, runId, payload = {}) {
  const id = safeId(runId);
  writeLine(dataDir, id, { type: 'run_finished', status: payload.status || 'completed', ...payload });
  try {
    return sealAudit(dataDir, id, tracePath(dataDir, id));
  } catch {
    return null;
  }
}

function readEvents(file) {
  const events = [];
  for (const line of artifacts.readLines(file)) {
    try {
      events.push(JSON.parse(line));
    } catch {
      // Dernière ligne coupée après interruption : on garde le reste.
    }
  }
  return events;
}

function get(dataDir, runId) {
  const id = safeId(runId);
  const file = tracePath(dataDir, id);
  if (!fs.existsSync(file)) throw new ValidationError('Trace introuvable.');
  let events;
  try {
    events = readEvents(file);
  } catch {
    throw new ValidationError('Trace illisible.');
  }
  const startEvent = events.find((event) => event.type === 'run_started') || {};
  const endEvent = [...events].reverse().find((event) => event.type === 'run_finished') || null;
  const toolCalls = events.filter((event) => event.type === 'tool_call');
  const lastReply = [...events].reverse().find((event) => event.type === 'assistant_message' || event.type === 'final');
  return {
    id,
    task: startEvent.task || '',
    kind: startEvent.kind || 'agent',
    model: startEvent.model || '',
    startedAt: startEvent.ts || events[0]?.ts || '',
    finishedAt: endEvent?.ts || '',
    status: endEvent?.status || (endEvent ? 'completed' : 'interrupted'),
    result: endEvent?.result || lastReply?.content || '',
    events,
    toolCalls,
    timings: timing.summarizeEvents(events),
    interrupted: !endEvent,
  };
}

function list(dataDir, limit = 50) {
  let names = [];
  try {
    names = fs.readdirSync(tracesDir(dataDir)).filter((name) => name.endsWith('.jsonl'));
  } catch {
    return [];
  }
  const rows = [];
  for (const name of names) {
    const file = path.join(tracesDir(dataDir), name);
    try {
      const stat = fs.statSync(file);
      const events = readEvents(file);
      const startEvent = events.find((event) => event.type === 'run_started') || {};
      const endEvent = [...events].reverse().find((event) => event.type === 'run_finished');
      const toolCalls = events.filter((event) => event.type === 'tool_call').length;
      const lastReply = [...events].reverse().find((event) => event.type === 'assistant_message' || event.type === 'final');
      rows.push({
        id: name.replace(/\.jsonl$/, ''),
        task: startEvent.task || '',
        kind: startEvent.kind || 'agent',
        model: startEvent.model || '',
        status: endEvent?.status || 'interrupted',
        interrupted: !endEvent,
        startedAt: startEvent.ts || stat.mtime.toISOString(),
        finishedAt: endEvent?.ts || '',
        toolCalls,
        result: String(endEvent?.result || lastReply?.content || '').slice(0, 500),
        size: stat.size,
      });
    } catch {
      // Trace illisible : ignorée dans la liste.
    }
  }
  return rows.sort((a, b) => String(b.startedAt).localeCompare(String(a.startedAt))).slice(0, limit);
}

/** Exporte les événements déchiffrés d’une exécution au format JSONL stable. */
function exportJsonl(dataDir, runId) {
  const trace = get(dataDir, runId);
  return trace.events.map((event) => JSON.stringify({ schema: 'nexus-run-event-v1', runId: trace.id, ...event })).join('\n') + '\n';
}

function prune(dataDir, max = MAX_TRACES) {
  let names = [];
  try {
    names = fs
      .readdirSync(tracesDir(dataDir))
      .filter((name) => name.endsWith('.jsonl'))
      .map((name) => ({ name, mtime: fs.statSync(path.join(tracesDir(dataDir), name)).mtimeMs }))
      .sort((a, b) => b.mtime - a.mtime);
  } catch {
    return 0;
  }
  let removed = 0;
  for (const row of names.slice(max)) {
    try {
      fs.unlinkSync(path.join(tracesDir(dataDir), row.name));
      removed += 1;
    } catch {
      // Déjà supprimée.
    }
  }
  return removed;
}

function verifyAudit(dataDir) {
  let lines = [];
  try {
    lines = artifacts.readLines(auditPath(dataDir));
  } catch {
    if (!fs.existsSync(auditPath(dataDir))) return { ok: true, entries: 0, problem: '' };
    return { ok: false, entries: 0, problem: 'Ligne d’audit illisible.' };
  }
  let prev = '';
  let count = 0;
  for (const line of lines) {
    let entry;
    try {
      entry = JSON.parse(line);
    } catch {
      return { ok: false, entries: count, problem: 'Ligne d’audit illisible.' };
    }
    const expected = crypto
      .createHash('sha256')
      .update(`${prev}|${entry.traceHash}|${entry.runId}|${entry.ts}`)
      .digest('hex');
    if (entry.prevHash !== prev || entry.hash !== expected) {
      return { ok: false, entries: count, problem: 'La chaîne d’audit a été modifiée.' };
    }
    // Sceau : on recalcule l'empreinte du fichier de trace et on la compare au sceau.
    let file;
    try {
      file = tracePath(dataDir, entry.runId);
    } catch {
      return { ok: false, entries: count, problem: 'Entrée d’audit invalide.' };
    }
    if (fs.existsSync(file)) {
      let actual = '';
      try {
        actual = hashFile(file);
      } catch {
        return { ok: false, entries: count, problem: `Trace illisible : ${entry.runId}.` };
      }
      if (actual !== entry.traceHash) {
        return { ok: false, entries: count, problem: `La trace ${entry.runId} a été modifiée.` };
      }
    }
    prev = entry.hash;
    count += 1;
  }
  return { ok: true, entries: count, problem: '' };
}

async function replay(dataDir, runId, options = {}) {
  const trace = get(dataDir, runId);
  const timeline = [];
  const replayed = [];
  const skipped = [];
  for (const event of trace.events) {
    if (event.type === 'tool_call') {
      const call = { tool: event.tool, arguments: event.arguments || {}, step: event.step, replayable: Boolean(event.replayable) };
      timeline.push({ type: 'tool_call', ...call });
      if (options.executeTool) {
        if (call.replayable) {
          try {
            const observation = await options.executeTool(call.tool, call.arguments);
            replayed.push({ ...call, ok: true, observation });
          } catch (err) {
            replayed.push({ ...call, ok: false, error: err?.message || 'Erreur' });
          }
        } else {
          skipped.push({ ...call, reason: 'Action à effet non rejouée.' });
        }
      }
    } else if (event.type === 'tool_result') {
      timeline.push({ type: 'tool_result', tool: event.tool, ok: event.ok, summary: event.summary || event.safeSummary || '', step: event.step });
    } else if (event.type === 'assistant_message' || event.type === 'final') {
      timeline.push({ type: event.type, content: event.content || '' });
    } else if (event.type === 'error') {
      timeline.push({ type: 'error', message: event.message || '' });
    }
  }
  return { runId: trace.id, task: trace.task, status: trace.status, events: timeline, replayed, skipped };
}

module.exports = {
  start, append, finish, get, list, prune, verifyAudit, replay, exportJsonl, tracePath, auditPath, MAX_TRACES,
};
