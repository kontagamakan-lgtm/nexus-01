/**
 * Garde-fou déterministe des boucles autonomes et des tours d’agent.
 * Aucun appel LLM. Ne relâche ni l’anti-boucle, ni les quotas, ni les budgets.
 */
const NO_PROGRESS_LIMIT = 2;
const ERROR_STREAK_LIMIT = 2;
const COST_DRIFT_FACTOR = 2.5;
const COST_DRIFT_MIN_EXCESS_USD = 0.005;
const COST_FIRST_EXCESS_USD = 0.05;

const MESSAGES = {
  no_progress: 'Garde-fou : deux cycles sans progrès. Reprenez après avoir changé l’approche ou l’objectif.',
  repeated_errors: 'Garde-fou : la même erreur se répète. Corrigez la cause puis reprenez manuellement.',
  cost_drift: 'Garde-fou : le coût d’un cycle dérive fortement. Vérifiez le modèle ou le budget puis reprenez manuellement.',
};

function createState() {
  return {
    cycles: [],
    costHistory: [],
    noProgress: 0,
    errorStreak: 0,
    lastError: '',
    lastProgressKey: '',
    pausedAt: '',
    guardReason: '',
    resumedByHumanAt: '',
  };
}

function ensureGuard(guard) {
  if (!guard || typeof guard !== 'object') return createState();
  if (!Array.isArray(guard.cycles)) guard.cycles = [];
  if (!Array.isArray(guard.costHistory)) guard.costHistory = [];
  guard.noProgress = Math.max(0, Number(guard.noProgress) || 0);
  guard.errorStreak = Math.max(0, Number(guard.errorStreak) || 0);
  guard.lastError = typeof guard.lastError === 'string' ? guard.lastError : '';
  guard.lastProgressKey = typeof guard.lastProgressKey === 'string' ? guard.lastProgressKey : '';
  return guard;
}

function normalizeReply(reply) {
  return String(reply || '')
    .replace(/AUTO_(?:TERMINE|CONTINUE)/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase()
    .slice(0, 600);
}

function progressKeyOf(result) {
  const reply = normalizeReply(result?.reply);
  if (reply) return reply;
  const status = String(result?.status || '');
  const stopReason = String(result?.stopReason || '');
  return `${status}|${stopReason}`;
}

function errorSignatureOf(result) {
  if (!result || typeof result !== 'object') return '';
  const status = String(result.status || '');
  const stopReason = String(result.stopReason || '');
  const error = String(result.error || '').replace(/\s+/g, ' ').trim().toLowerCase().slice(0, 200);
  if (status === 'error' || stopReason === 'anti_loop') {
    return error || stopReason || status || 'erreur';
  }
  return '';
}

function costDriftVerdict(guard, costUsd) {
  const history = guard.costHistory.filter((value) => Number.isFinite(Number(value)));
  const current = Math.max(0, Number(costUsd) || 0);
  if (history.length === 0) return null;
  const average = history.reduce((sum, value) => sum + value, 0) / history.length;
  if (average <= 0) {
    if (current > COST_FIRST_EXCESS_USD) return { reason: 'cost_drift', average: 0, current };
    return null;
  }
  const excess = current - average;
  if (current > average * COST_DRIFT_FACTOR && excess > COST_DRIFT_MIN_EXCESS_USD) {
    return { reason: 'cost_drift', average, current };
  }
  return null;
}

/**
 * Évalue un cycle autonome terminé. Retourne { pause, reason, message }.
 * Un cycle sans nouveau texte (même réponse, ou erreur répétée) est compté sans progrès.
 */
function evaluateCycle(guardInput, result = {}) {
  const guard = ensureGuard(guardInput);
  const costUsd = Math.max(0, Number(result.costUsd) || 0);
  const cycle = Math.max(1, Number(result.cycle) || guard.cycles.length + 1);
  const status = String(result.status || '');
  const stopReason = String(result.stopReason || '');
  const errorSignature = errorSignatureOf(result);

  if (errorSignature) {
    guard.errorStreak = guard.lastError === errorSignature ? guard.errorStreak + 1 : 1;
    guard.lastError = errorSignature;
  } else if (status === 'done' || status === 'stopped') {
    guard.errorStreak = 0;
    guard.lastError = '';
  }

  let progressKey = '';
  let noProgress = false;
  if (status !== 'cancelled' && !errorSignature) {
    progressKey = progressKeyOf(result);
    if (progressKey) {
      if (progressKey === guard.lastProgressKey) {
        guard.noProgress += 1;
        noProgress = true;
      } else {
        guard.noProgress = 1;
        guard.lastProgressKey = progressKey;
      }
    }
  }

  const drift = costDriftVerdict(guard, costUsd);
  guard.costHistory = [...guard.costHistory, costUsd].slice(-10);
  guard.cycles = [
    ...guard.cycles,
    {
      cycle,
      at: new Date().toISOString(),
      status,
      stopReason,
      costUsd,
      noProgress,
      errorSignature,
    },
  ].slice(-20);

  let reason = '';
  if (guard.errorStreak >= ERROR_STREAK_LIMIT) reason = 'repeated_errors';
  else if (guard.noProgress >= NO_PROGRESS_LIMIT) reason = 'no_progress';
  else if (drift) reason = 'cost_drift';

  if (!reason) return { pause: false, reason: '', message: '', noProgress: guard.noProgress, errorStreak: guard.errorStreak };
  const now = new Date().toISOString();
  guard.pausedAt = now;
  guard.guardReason = reason;
  let message = MESSAGES[reason] || 'Garde-fou déclenché : reprise humaine nécessaire.';
  if (reason === 'cost_drift' && drift) {
    message = `${MESSAGES.cost_drift} Coût du cycle : ${drift.current.toFixed(4)} $ contre ${drift.average.toFixed(4)} $ en moyenne.`;
  }
  return { pause: true, reason, message, noProgress: guard.noProgress, errorStreak: guard.errorStreak };
}

/** Reprise humaine : remet à zéro les compteurs de séries, sans relâcher les limites. */
function resetForHumanResume(guardInput) {
  const guard = ensureGuard(guardInput);
  guard.noProgress = 0;
  guard.errorStreak = 0;
  guard.lastError = '';
  guard.lastProgressKey = '';
  guard.pausedAt = '';
  guard.guardReason = '';
  guard.resumedByHumanAt = new Date().toISOString();
  return guard;
}

/** Évalue un tour d’agent : deux tours consécutifs avec les mêmes outils en échec. */
function agentTurn(state) {
  if (!state || typeof state !== 'object') return { stop: false, reason: '', message: '' };
  const guard = state.agentGuard && typeof state.agentGuard === 'object' ? state.agentGuard : { signature: '', count: 0, lastStep: 0 };
  state.agentGuard = guard;
  const step = Number(state.steps) || 0;
  if (guard.lastStep === step) return { stop: false, reason: '', message: '' };
  guard.lastStep = step;
  const rows = (Array.isArray(state.toolLog) ? state.toolLog : []).filter((row) => Number(row.step) === step);
  if (rows.length === 0) return { stop: false, reason: '', message: '' };
  const failed = rows.filter((row) => row.ok === false);
  if (failed.length < rows.length) {
    guard.signature = '';
    guard.count = 0;
    return { stop: false, reason: '', message: '' };
  }
  const signature = [...new Set(failed.map((row) => String(row.tool || 'outil')))].sort().join('>');
  guard.count = guard.signature === signature ? guard.count + 1 : 1;
  guard.signature = signature;
  if (guard.count < ERROR_STREAK_LIMIT) return { stop: false, reason: '', message: '' };
  const message = `Garde-fou : les outils ${signature.replace(/>/g, ', ')} échouent depuis ${guard.count} tours. Corrigez la cause ou reformulez la demande.`;
  return { stop: true, reason: 'repeated_errors', message };
}

function resetAgentGuard(state) {
  if (!state || typeof state !== 'object') return;
  state.agentGuard = { signature: '', count: 0, lastStep: 0 };
}

module.exports = {
  NO_PROGRESS_LIMIT,
  ERROR_STREAK_LIMIT,
  COST_DRIFT_FACTOR,
  COST_DRIFT_MIN_EXCESS_USD,
  MESSAGES,
  createState,
  evaluateCycle,
  resetForHumanResume,
  agentTurn,
  resetAgentGuard,
  progressKeyOf,
  errorSignatureOf,
};
