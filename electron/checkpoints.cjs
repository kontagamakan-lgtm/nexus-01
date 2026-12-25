/**
 * Points de reprise chiffrés et bornés.
 * Un point contient un bilan court : objectif, faits, fichiers touchés, prochaine étape.
 * Les archives de contexte et trimMessagesDetailed ne sont pas remplacés.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');

const MAX_CHECKPOINTS = 40;
const MAX_FACTS = 8;
const MAX_FILES = 15;
const SUGGEST_RATIO = 0.75;
const MAX_RATIO = 0.8;

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'context-checkpoints.jsonl');
}

function cleanText(value, max) {
  return redactText(String(value ?? '').replace(/\s+/g, ' ').trim()).slice(0, max);
}

function cleanList(value, maxItems, maxChars) {
  const rows = Array.isArray(value) ? value : [];
  const out = [];
  for (const item of rows) {
    const text = cleanText(item, maxChars);
    if (!text || out.includes(text)) continue;
    out.push(text);
    if (out.length >= maxItems) break;
  }
  return out;
}

function noteFile(state, args = {}) {
  if (!state || !args || typeof args !== 'object') return;
  const raw = args.path;
  if (typeof raw !== 'string' || !raw.trim()) return;
  const value = cleanText(raw, 160);
  if (!value) return;
  const files = Array.isArray(state.filesTouched) ? state.filesTouched : [];
  if (!files.includes(value)) files.push(value);
  state.filesTouched = files.slice(-MAX_FILES);
}

function prune(dataDir) {
  try {
    const file = fileOf(dataDir);
    if (!fs.existsSync(file)) return;
    const lines = artifacts.readLines(file);
    if (lines.length > MAX_CHECKPOINTS) {
      artifacts.writeLines(file, lines.slice(-MAX_CHECKPOINTS));
    }
  } catch {
    // Élagage non bloquant.
  }
}

function buildEntry(state = {}, meta = {}) {
  const objectiveSource = meta.objective || state.prompt || state.goal || '';
  const objective = cleanText(String(objectiveSource).split('\n')[0], 300) || 'Objectif non précisé.';
  const toolFacts = (Array.isArray(state.toolLog) ? state.toolLog : [])
    .slice(-5)
    .map((row) => `${row.tool || 'outil'} : ${row.ok ? 'réussi' : 'échec'}`);
  const replyFact = state.reply ? `Réponse en cours : ${String(state.reply).slice(0, 180)}` : '';
  const facts = cleanList(
    [
      ...(Array.isArray(meta.facts) ? meta.facts : []),
      ...toolFacts,
      ...(replyFact ? [replyFact] : []),
    ],
    MAX_FACTS,
    200,
  );
  const filesTouched = cleanList(
    [...(Array.isArray(meta.filesTouched) ? meta.filesTouched : []), ...(Array.isArray(state.filesTouched) ? state.filesTouched : [])],
    MAX_FILES,
    160,
  );
  const nextStep =
    cleanText(meta.nextStep, 300) ||
    (state.autonomy
      ? 'Poursuivre le cycle autonome avec le budget de contexte restant.'
      : 'Poursuivre la tâche avec le contexte restant et vérifier chaque résultat.');
  const budgetTokens = Math.max(0, Number(meta.budgetTokens ?? state.contextBudgetTokens) || 0);
  const tokens = Math.max(0, Number(meta.tokens ?? state.tokens) || 0);
  const ratio = budgetTokens > 0 ? Math.round(Math.min(2, tokens / budgetTokens) * 1000) / 1000 : 0;
  return {
    id: `ckpt-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`,
    runId: String(state.runId || meta.runId || 'direct').replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80) || 'direct',
    at: new Date().toISOString(),
    step: Math.max(0, Number(meta.step ?? state.steps) || 0),
    objective,
    facts,
    filesTouched,
    nextStep,
    tokens,
    budgetTokens,
    ratio,
    source: ['suggestion', 'manual', 'tool'].includes(meta.source) ? meta.source : 'manual',
  };
}

function readAll(dataDir) {
  try {
    const file = fileOf(dataDir);
    if (!fs.existsSync(file)) return [];
    return artifacts.readLines(file)
      .map((line) => {
        try {
          return JSON.parse(line);
        } catch {
          return null;
        }
      })
      .filter((row) => row && typeof row === 'object' && row.id);
  } catch {
    return [];
  }
}

function create(dataDir, state = {}, meta = {}) {
  const entry = buildEntry(state, meta);
  artifacts.appendLine(fileOf(dataDir), JSON.stringify(entry));
  prune(dataDir);
  audit.logEvent(dataDir, 'checkpoint_created', {
    id: entry.id,
    runId: entry.runId,
    step: entry.step,
    ratio: entry.ratio,
    source: entry.source,
  });
  return entry;
}

/** Crée un point de reprise depuis un état d’exécution enregistré (clic humain). */
function createFromRun(dataDir, payload = {}) {
  const runId = String(payload.runId || '').slice(0, 80);
  let state = {};
  if (runId) {
    try {
      const { readRun } = require('./agent-state.cjs');
      state = readRun(dataDir, runId) || {};
    } catch {
      state = {};
    }
  }
  if (!state.runId) state.runId = runId || 'direct';
  if (!state.runId) throw new ValidationError('Exécution introuvable pour le point de reprise.');
  if (!state.runId && !payload.objective) throw new ValidationError('Objectif du point de reprise manquant.');
  return create(dataDir, state, {
    objective: payload.objective,
    nextStep: payload.nextStep,
    facts: payload.facts,
    filesTouched: payload.filesTouched,
    step: payload.step,
    tokens: payload.tokens,
    budgetTokens: payload.budgetTokens,
    source: 'manual',
  });
}

function list(dataDir, options = {}) {
  const limit = Math.max(1, Math.min(MAX_CHECKPOINTS, Number(options.limit) || 20));
  const runId = String(options.runId || '').trim();
  return readAll(dataDir)
    .filter((row) => !runId || row.runId === runId)
    .reverse()
    .slice(0, limit);
}

function get(dataDir, id) {
  const entry = readAll(dataDir).find((row) => row.id === id);
  if (!entry) throw new ValidationError('Point de reprise introuvable.');
  return entry;
}

function resumePrompt(entry) {
  if (!entry || typeof entry !== 'object') throw new ValidationError('Point de reprise introuvable.');
  const lines = [
    `Reprendre depuis le point de reprise ${entry.id}.`,
    `Objectif : ${entry.objective}`,
  ];
  if (Array.isArray(entry.facts) && entry.facts.length > 0) {
    lines.push('Faits connus :', ...entry.facts.map((fact) => `- ${fact}`));
  }
  if (Array.isArray(entry.filesTouched) && entry.filesTouched.length > 0) {
    lines.push('Fichiers touchés :', ...entry.filesTouched.map((file) => `- ${file}`));
  }
  lines.push(`Prochaine étape : ${entry.nextStep}`);
  lines.push('Vérifie l’état actuel avant d’agir. Ne répète pas une action déjà confirmée sans vérifier son résultat.');
  return lines.join('\n').slice(0, 1800);
}

function resumePromptFor(dataDir, id) {
  const entry = get(dataDir, id);
  return { id: entry.id, prompt: resumePrompt(entry) };
}

function ratioOf(ledgerEntry, fallbackBudget = 0) {
  const budget = Math.max(0, Number(ledgerEntry?.budgetTokens ?? ledgerEntry?.contextBudgetTokens ?? fallbackBudget) || 0);
  const tokens = Math.max(0, Number(ledgerEntry?.contextTokens ?? ledgerEntry?.tokens) || 0);
  if (budget <= 0) return 0;
  return Math.round((tokens / budget) * 1000) / 1000;
}

/**
 * Appelé après chaque mesure de contexte : suggère un point de reprise vers 75–80 % du budget.
 * Ne replie pas le contexte et n’active pas context_manage.
 */
function afterMeter({ dataDir, state, emit, persist, audit: auditModule = audit }) {
  if (!state || !Array.isArray(state.ledger) || state.ledger.length === 0) return null;
  const meter = state.ledger[state.ledger.length - 1];
  const ratio = ratioOf(meter, state.contextBudgetTokens);
  const step = Number(state.steps) || 0;
  if (ratio < SUGGEST_RATIO || state.checkpointSuggestedStep === step) return null;
  state.checkpointSuggestedStep = step;
  const payload = {
    runId: state.runId,
    step,
    ratio,
    percent: Math.round(ratio * 100),
    suggested: ratio >= SUGGEST_RATIO && ratio <= MAX_RATIO ? 'optimal' : 'haut',
    contextTokens: Math.max(0, Number(meter.contextTokens) || 0),
    budgetTokens: Math.max(0, Number(meter.budgetTokens ?? meter.contextBudgetTokens) || 0),
    message:
      ratio <= MAX_RATIO
        ? `Budget de contexte à ${Math.round(ratio * 100)} % : moment conseillé pour enregistrer un point de reprise.`
        : `Budget de contexte à ${Math.round(ratio * 100)} % : enregistrez un point de reprise ou repliez le contexte.`,
  };
  try {
    emit('checkpoint_suggested', payload);
  } catch {
    // Interface absente.
  }
  try {
    auditModule.logEvent(dataDir, 'checkpoint_suggested', {
      runId: state.runId,
      step,
      ratio,
    });
  } catch {
    // Audit non bloquant.
  }
  try {
    if (typeof persist === 'function') persist(state);
  } catch {
    // Persistance non bloquante.
  }
  return payload;
}

module.exports = {
  MAX_CHECKPOINTS,
  SUGGEST_RATIO,
  MAX_RATIO,
  fileOf,
  noteFile,
  buildEntry,
  create,
  createFromRun,
  list,
  get,
  resumePrompt,
  resumePromptFor,
  ratioOf,
  afterMeter,
};
