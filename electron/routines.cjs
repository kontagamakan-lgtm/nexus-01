/**
 * Routines révisées inspirées de tasks/routines.py et server/routines.py (Freefall).
 * Proposition d’une tâche réussie en routine plafonnée à 40 étapes, sans secret
 * ni valeur brute. Validation humaine obligatoire avant enregistrement et avant
 * rejeu. Artefact chiffré routines.json, hors application automatique de
 * l’auto-évolution. Le rejeu passe par l’agent et les confirmations existants.
 */
'use strict';

const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');

const MAX_STEPS = 40;
const MAX_ROUTINES = 30;
const MAX_PROMPT = 2000;
const MAX_TITLE = 120;
const LIMITS = { maxSteps: MAX_STEPS, maxRoutines: MAX_ROUTINES, maxPromptChars: MAX_PROMPT };

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'routines.json');
}

function emptyStore() {
  return { version: 1, routines: [] };
}

function cleanPrompt(value) {
  const raw = String(value ?? '').replace(/\r\n?/g, '\n').trim();
  const redacted = redactText(raw);
  if (redacted !== raw || redacted.includes('[MASQUÉ')) {
    throw new ValidationError('Une routine ne doit contenir aucun secret, jeton ni clé.');
  }
  return raw.replace(/\s+/g, ' ').trim().slice(0, MAX_PROMPT);
}

function deriveTitle(prompt) {
  const first = String(prompt || '').split('\n')[0].replace(/\s+/g, ' ').trim();
  if (!first) return 'Routine sans titre';
  return first.length > 70 ? `${first.slice(0, 67).trim()}…` : first;
}

function normalizeSteps(input) {
  const rows = Array.isArray(input) ? input : [];
  const steps = [];
  for (const row of rows.slice(0, MAX_STEPS + 1)) {
    const name = typeof row === 'string' ? row : row?.tool;
    const tool = String(name || '').trim();
    if (!/^[a-z][a-z0-9_]{1,60}$/.test(tool)) {
      throw new ValidationError('Étape de routine invalide.');
    }
    // Seul le nom de l’outil est conservé : aucune valeur brute, aucun argument.
    steps.push({ tool });
  }
  if (steps.length === 0) throw new ValidationError('Une routine doit contenir au moins une étape.');
  if (steps.length > MAX_STEPS) {
    throw new ValidationError(`Une routine est plafonnée à ${MAX_STEPS} étapes.`);
  }
  return steps;
}

function cleanRoutine(row) {
  if (!row || typeof row !== 'object') return null;
  try {
    const prompt = cleanPrompt(row.prompt);
    if (!prompt) return null;
    const steps = normalizeSteps(row.steps);
    const status = row.status === 'saved' ? 'saved' : 'proposed';
    return {
      id: String(row.id || ''),
      title: String(row.title || deriveTitle(prompt)).slice(0, MAX_TITLE),
      prompt,
      steps,
      status,
      sourceRunId: String(row.sourceRunId || '').slice(0, 80),
      createdAt: row.createdAt || '',
      updatedAt: row.updatedAt || '',
      ...(row.savedAt ? { savedAt: row.savedAt } : {}),
      ...(row.lastReplayRunId ? { lastReplayRunId: row.lastReplayRunId } : {}),
      ...(row.replays ? { replays: Math.max(0, Math.round(Number(row.replays) || 0)) } : {}),
    };
  } catch {
    return null;
  }
}

function load(dataDir) {
  const file = fileOf(dataDir);
  try {
    const parsed = JSON.parse(artifacts.readText(file));
    const routines = (Array.isArray(parsed?.routines) ? parsed.routines : [])
      .map(cleanRoutine)
      .filter(Boolean)
      .slice(0, MAX_ROUTINES);
    return { version: 1, routines };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  artifacts.writeText(fileOf(dataDir), JSON.stringify({ version: 1, routines: store.routines }, null, 2));
}

function list(dataDir) {
  return { routines: load(dataDir).routines, limits: { ...LIMITS } };
}

/**
 * Propose une routine à partir d’une exécution réussie. Ne l’enregistre pas et
 * ne la rejoue pas : elle reste au statut « proposed » jusqu’à validation humaine.
 */
function propose(dataDir, input = {}) {
  try {
    const prompt = cleanPrompt(input.prompt);
    if (!prompt) return { created: false, reason: 'prompt' };
    const steps = normalizeSteps(input.steps);
    if (steps.length > MAX_STEPS) return { created: false, reason: 'steps' };
    const store = load(dataDir);
    const sourceRunId = String(input.runId || '').slice(0, 80);
    const signature = `${prompt}|${steps.map((row) => row.tool).join('>')}`;
    const existing = store.routines.find((row) => (
      (sourceRunId && row.sourceRunId === sourceRunId)
      || `${row.prompt}|${row.steps.map((step) => step.tool).join('>')}` === signature
    ));
    if (existing) return { created: false, routine: existing, reason: 'existing' };
    if (store.routines.length >= MAX_ROUTINES) return { created: false, reason: 'limit' };
    const now = new Date().toISOString();
    const routine = {
      id: `routine-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`,
      title: String(input.title || deriveTitle(prompt)).slice(0, MAX_TITLE),
      prompt,
      steps,
      status: 'proposed',
      sourceRunId,
      createdAt: now,
      updatedAt: now,
    };
    store.routines.push(routine);
    save(dataDir, store);
    audit.logEvent(dataDir, 'routine_proposed', { id: routine.id, steps: steps.length });
    return { created: true, routine };
  } catch (err) {
    return { created: false, reason: 'invalid', error: String(err?.message || '').slice(0, 160) };
  }
}

/** Enregistre une routine proposée, uniquement après confirmation humaine explicite. */
function saveCandidate(dataDir, input = {}) {
  if (input.confirm !== true) {
    throw new ValidationError('Confirmation humaine obligatoire pour enregistrer une routine (confirm: true).');
  }
  const id = String(input.id || '').trim();
  const store = load(dataDir);
  const routine = store.routines.find((row) => row.id === id);
  if (!routine) throw new ValidationError('Routine introuvable.');
  const steps = normalizeSteps(input.steps && Array.isArray(input.steps) ? input.steps : routine.steps);
  const prompt = input.prompt !== undefined ? cleanPrompt(input.prompt) : routine.prompt;
  if (!prompt) throw new ValidationError('La demande de la routine est obligatoire.');
  routine.prompt = prompt;
  routine.title = String(input.title || routine.title || deriveTitle(prompt)).slice(0, MAX_TITLE);
  routine.steps = steps;
  routine.status = 'saved';
  routine.savedAt = new Date().toISOString();
  routine.updatedAt = routine.savedAt;
  save(dataDir, store);
  audit.logEvent(dataDir, 'routine_saved', { id: routine.id, steps: steps.length });
  return { routine };
}

function remove(dataDir, input = {}) {
  const id = String(input.id || input || '').trim();
  const store = load(dataDir);
  const routine = store.routines.find((row) => row.id === id);
  if (!routine) throw new ValidationError('Routine introuvable.');
  store.routines = store.routines.filter((row) => row.id !== id);
  save(dataDir, store);
  audit.logEvent(dataDir, 'routine_removed', { id: routine.id });
  return { ok: true, id: routine.id };
}

function replayPrompt(routine) {
  const outline = routine.steps.map((row, index) => `${index + 1}. ${row.tool}`).join(' ; ');
  return [
    `Routine enregistrée « ${routine.title} » : ${routine.prompt}`,
    `Étapes indicatives (noms d’outils uniquement, sans valeur brute) : ${outline}.`,
    'Rejoue cette tâche avec les outils actuels et les confirmations habituelles. N’exécute aucune action sensible sans accord humain.',
  ].join('\n\n').slice(0, 7800);
}

/**
 * Rejoue une routine enregistrée via l’agent et les outils existants.
 * Exige une confirmation humaine distincte (confirm: true).
 */
async function replay(dataDir, input = {}, services = {}) {
  if (input.confirm !== true) {
    throw new ValidationError('Confirmation humaine obligatoire avant de rejouer une routine (confirm: true).');
  }
  const id = String(input.id || '').trim();
  const store = load(dataDir);
  const routine = store.routines.find((row) => row.id === id);
  if (!routine) throw new ValidationError('Routine introuvable.');
  if (routine.status !== 'saved') {
    throw new ValidationError('Enregistrez la routine après validation humaine avant de la rejouer.');
  }
  if (routine.steps.length < 1 || routine.steps.length > MAX_STEPS) {
    throw new ValidationError(`Une routine est plafonnée à ${MAX_STEPS} étapes.`);
  }
  const agent = services.agent;
  if (!agent || typeof agent.run !== 'function') throw new ValidationError('Agent indisponible pour le rejeu.');
  const prompt = replayPrompt(routine);
  routine.replays = (Number(routine.replays) || 0) + 1;
  routine.lastReplayAt = new Date().toISOString();
  routine.updatedAt = routine.lastReplayAt;
  save(dataDir, store);
  try {
    const run = await agent.run({ prompt, kind: 'routine' });
    routine.lastReplayRunId = String(run?.runId || '').slice(0, 80);
    save(dataDir, store);
    audit.logEvent(dataDir, 'routine_replayed', {
      id: routine.id,
      ok: true,
      runId: routine.lastReplayRunId,
      status: run?.status || '',
    });
    return { ok: true, routineId: routine.id, prompt, run };
  } catch (err) {
    audit.logEvent(dataDir, 'routine_replayed', {
      id: routine.id,
      ok: false,
      error: String(err?.message || 'erreur').slice(0, 200),
    });
    throw err;
  }
}

module.exports = {
  MAX_STEPS,
  MAX_ROUTINES,
  MAX_PROMPT,
  LIMITS,
  fileOf,
  load,
  list,
  propose,
  saveCandidate,
  remove,
  replay,
  replayPrompt,
};
