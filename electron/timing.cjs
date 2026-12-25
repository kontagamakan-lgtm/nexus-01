/**
 * Chronométrage fin multi-phases inspiré de Freefall (clock.py).
 * Données d’observation uniquement : aucun effet sur le fitness ni sur l’auto-évolution.
 */
'use strict';

const PHASES = [
  'request_ms',
  'transport_ms',
  'first_token_ms',
  'tool_ms',
  'tool_response_ms',
  'user_return_ms',
  'total_ms',
];

function ms(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n < 0) return 0;
  return Math.round(n);
}

function emptyBucket() {
  return {
    request_ms: 0,
    transport_ms: 0,
    first_token_ms: 0,
    tool_ms: 0,
    tool_response_ms: 0,
    user_return_ms: 0,
    total_ms: 0,
  };
}

function addModel(bucket, event) {
  const request = ms(event.durationMs ?? event.requestMs);
  bucket.request_ms += request;
  bucket.transport_ms += ms(event.transportMs);
  bucket.first_token_ms += ms(event.firstTokenMs);
}

function addTool(bucket, event) {
  bucket.tool_ms += ms(event.durationMs);
  bucket.tool_response_ms += ms(event.responseMs);
}

/** Résume toutes les phases d’une liste d’événements de trace. */
function summarizeEvents(events = []) {
  const phases = emptyBucket();
  const counts = {
    requests: 0,
    transport: 0,
    firstToken: 0,
    tools: 0,
    toolResponses: 0,
    userReturns: 0,
  };
  const perModel = {};
  const perTool = {};
  let startedAt = 0;
  let finishedAt = 0;

  for (const event of Array.isArray(events) ? events : []) {
    if (!event || typeof event !== 'object') continue;
    const ts = Date.parse(event.ts || '');
    if (event.type === 'run_started' && ts) startedAt = ts;
    if (event.type === 'run_finished' && ts) finishedAt = ts;
    if (event.type === 'meter') {
      counts.requests += 1;
      if (event.transportMs !== undefined) counts.transport += 1;
      if (event.firstTokenMs !== undefined) counts.firstToken += 1;
      addModel(phases, event);
      const model = String(event.model || event.route || 'modèle');
      if (!perModel[model]) perModel[model] = { ...emptyBucket(), requests: 0 };
      addModel(perModel[model], event);
      perModel[model].requests += 1;
      perModel[model].total_ms += ms(event.durationMs ?? event.requestMs);
    } else if (event.type === 'tool_result') {
      counts.tools += 1;
      if (event.responseMs !== undefined) counts.toolResponses += 1;
      addTool(phases, event);
      const tool = String(event.tool || 'outil');
      if (!perTool[tool]) perTool[tool] = { ...emptyBucket(), calls: 0 };
      addTool(perTool[tool], event);
      perTool[tool].calls += 1;
      perTool[tool].total_ms += ms(event.durationMs) + ms(event.responseMs);
    } else if (event.type === 'timing' && event.phase === 'user_return_ms') {
      counts.userReturns += 1;
      phases.user_return_ms = Math.max(phases.user_return_ms, ms(event.ms));
    }
  }

  phases.total_ms = startedAt && finishedAt && finishedAt >= startedAt
    ? finishedAt - startedAt
    : phases.request_ms + phases.tool_ms + phases.tool_response_ms;
  for (const row of Object.values(perModel)) row.total_ms = row.total_ms || row.request_ms;
  return { phases, counts, perModel, perTool };
}

/** Résumé direct depuis l’état d’une exécution (ledger + journal d’outils). */
function summarizeState(state = {}) {
  const phases = emptyBucket();
  const ledger = Array.isArray(state.ledger) ? state.ledger : [];
  for (const meter of ledger) {
    if (!meter || typeof meter !== 'object') continue;
    phases.request_ms += ms(meter.durationMs);
    phases.transport_ms += ms(meter.transportMs);
    phases.first_token_ms += ms(meter.firstTokenMs);
  }
  const toolTimings = Array.isArray(state.toolTimings) ? state.toolTimings : [];
  for (const row of toolTimings) {
    if (!row || typeof row !== 'object') continue;
    phases.tool_ms += ms(row.durationMs);
    phases.tool_response_ms += ms(row.responseMs);
  }
  const started = Date.parse(state.startedAt || '');
  const ended = Date.parse(state.updatedAt || '');
  phases.total_ms = started && ended && ended >= started ? ended - started : phases.request_ms + phases.tool_ms;
  if (state.timings && state.timings.user_return_ms) phases.user_return_ms = ms(state.timings.user_return_ms);
  return phases;
}

/** Champs de métriques ajoutés à l’enregistrement existant (lecture seule). */
function metricFields(state = {}) {
  const phases = summarizeState(state);
  return {
    request_ms: phases.request_ms,
    transport_ms: phases.transport_ms,
    first_token_ms: phases.first_token_ms,
    tool_ms: phases.tool_ms,
    tool_response_ms: phases.tool_response_ms,
    user_return_ms: phases.user_return_ms,
  };
}

/** Marque le retour utilisateur (premier événement visible côté interface). */
function markUserReturn(traces, dataDir, runId, msValue) {
  const value = ms(msValue);
  if (!runId || value <= 0) return { ok: false, ms: 0 };
  try {
    traces.append(dataDir, runId, 'timing', { phase: 'user_return_ms', ms: value });
  } catch {
    return { ok: false, ms: value };
  }
  return { ok: true, ms: value };
}

module.exports = { PHASES, summarizeEvents, summarizeState, metricFields, markUserReturn };
