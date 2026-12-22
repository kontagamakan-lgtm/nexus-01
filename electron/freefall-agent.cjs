/**
 * Adaptateur d’agent pour les ajouts Freefall : mesures de chronométrage,
 * proposition de routine en fin d’exécution réussie. Aucune modification de la
 * logique d’auto-évolution, du fitness ou des confirmations.
 */
'use strict';

const timing = require('./timing.cjs');
const routines = require('./routines.cjs');

const SAFE_SCOPES = new Set([
  'files', 'shell', 'browser', 'web', 'context', 'skills', 'commands',
  'docs', 'vault', 'cad', 'evolution', 'memory', 'ocr', 'sculta', 'affine',
]);

function meterTiming(answer = {}) {
  return {
    transportMs: Math.max(0, Math.round(Number(answer?.transportMs) || 0)),
    firstTokenMs: Math.max(0, Math.round(Number(answer?.firstTokenMs) || 0)),
  };
}

/** Enregistre le nom de l’outil et sa durée ; jamais les arguments bruts. */
function noteTool(state, name, caps = {}, ok, durationMs = 0, responseMs = 0) {
  if (!state) return;
  if (!Array.isArray(state.routineSteps)) state.routineSteps = [];
  if (!Array.isArray(state.toolTimings)) state.toolTimings = [];
  if (ok) {
    state.toolTimings.push({
      tool: String(name || '').slice(0, 80),
      durationMs: Math.max(0, Math.round(Number(durationMs) || 0)),
      responseMs: Math.max(0, Math.round(Number(responseMs) || 0)),
    });
    const allowed = !caps.sensitive
      && !caps.dangerous
      && caps.scope !== 'mcp'
      && SAFE_SCOPES.has(String(caps.scope || ''));
    if (!allowed) state.routineUnsafe = true;
    if (state.routineSteps.length < routines.MAX_STEPS + 1) {
      state.routineSteps.push({ tool: String(name || '').slice(0, 80), allowed });
    } else {
      state.routineUnsafe = true;
    }
  }
}

function metricTimings(state = {}) {
  return timing.metricFields(state);
}

/** Fin d’exécution : résumé de chronométrage et proposition de routine encadrée. */
function noteFinish(dataDir, state) {
  if (!state) return null;
  try {
    state.timings = timing.summarizeState(state);
    if (dataDir && state.runId) {
      try {
        const traces = require('./traces.cjs');
        traces.append(dataDir, state.runId, 'timings', state.timings);
      } catch {
        // Trace indisponible : les mesures restent dans l’état.
      }
    }
  } catch {
    // Mesures non bloquantes.
  }
  if (!dataDir) return null;
  try {
    const eligible = state.status === 'done'
      && ['agent', 'routine'].includes(String(state.kind || 'agent'))
      && !state.routineUnsafe
      && Array.isArray(state.routineSteps)
      && state.routineSteps.length > 0
      && state.routineSteps.length <= routines.MAX_STEPS
      && state.routineSteps.every((row) => row && row.allowed);
    if (!eligible) {
      state.routineSuggestion = null;
      return null;
    }
    const steps = state.routineSteps.map((row) => ({ tool: row.tool }));
    const proposal = routines.propose(dataDir, {
      runId: state.runId,
      prompt: state.prompt,
      steps,
    });
    if (!proposal.created && proposal.reason === 'existing') {
      state.routineSuggestion = proposal.routine || null;
    } else {
      state.routineSuggestion = proposal.created ? proposal.routine : null;
    }
    return state.routineSuggestion;
  } catch {
    state.routineSuggestion = null;
    return null;
  }
}

module.exports = { meterTiming, noteTool, metricTimings, noteFinish };
