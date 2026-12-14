const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { log } = require('./logger.cjs');
const { ValidationError } = require('./errors.cjs');
const { createModelInput, updateModelInput, settingsPatch, STATUSES } = require('./validate.cjs');

const DB_VERSION = 1;
const BACKUP_MARK = '.sauvegarde-';
const CAPS = { tasks: 300, chat: 400, events: 600, generations: 300 };
const PALETTE = [
  '#22d3ee', '#2dd4bf', '#a3e635', '#fb7185', '#fbbf24',
  '#34d399', '#60a5fa', '#f472b6', '#2dd4bf',
];
const DEFAULT_GENOME = {
  mutation_rate: 0.2,
  crossover_rate: 0.15,
  selection: 'tournament',
  exploration: 0.1,
};

let filePath = null;
let encrypt = (value) => value;
let decrypt = (value) => value;
let encryptEnabled = false;
let state = null;
let locked = false;
let lockReason = '';

function defaults() {
  const now = new Date().toISOString();
  return {
    version: DB_VERSION,
    agent: {
      name: 'NEXUS-01',
      generation: 1,
      fitness: 50,
      tasks_processed: 0,
      genome: { ...DEFAULT_GENOME },
      updated_at: now,
    },
    models: [],
    tasks: [],
    chat: [],
    generations: [],
    events: [],
    settings: {
      baseUrl: 'https://api.openai.com/v1',
      apiKey: '',
      apiKeyCipher: '',
      judgeModel: '',
      autoJudge: true,
      maxParallel: 3,
      timeoutMs: 60000,
      dailyCallLimit: 300,
      dailyTokenLimit: 2000000,
      expertMode: true,
      obsidianEnabled: false,
      obsidianVault: '',
      obsidianPrompted: false,
      onboardingDone: false,
      windowBounds: null,
    },
    usage: { date: '', calls: 0, tokens: 0 },
  };
}

function dayKey() {
  return new Date().toISOString().slice(0, 10);
}

function writeAtomic(file, payload) {
  // Ecriture dans un fichier temporaire puis renommage : jamais de fichier a moitie ecrit.
  const tmp = `${file}.tmp`;
  fs.writeFileSync(tmp, payload, 'utf8');
  fs.renameSync(tmp, file);
}

function persistable() {
  const copy = structuredClone(state);
  copy.settings.apiKey = '';
  if (state.settings.apiKey) {
    try {
      copy.settings.apiKeyCipher = encrypt(state.settings.apiKey);
    } catch {
      log.warn('Chiffrement de la clé impossible, clé non enregistrée.');
      copy.settings.apiKeyCipher = '';
    }
  }
  return copy;
}

let hold = 0;
let dirty = false;

function save() {
  if (!filePath) return;
  if (locked) {
    throw new ValidationError(
      'Les données sont verrouillées. Aucune écriture avant une décision au démarrage.',
    );
  }
  if (hold > 0) {
    dirty = true;
    return;
  }
  const json = JSON.stringify(persistable());
  if (encryptEnabled) {
    try {
      // Tout le fichier est chiffre : taches et messages ne restent pas en clair sur le disque.
      writeAtomic(
        filePath,
        JSON.stringify({ format: 'nexus-enc', version: DB_VERSION, payload: encrypt(json) }),
      );
      return;
    } catch {
      log.warn('Chiffrement du fichier impossible, ecriture en clair.');
    }
  }
  writeAtomic(filePath, json);
}

/** Regroupe plusieurs changements en une seule ecriture du fichier. */
function batch(fn) {
  hold += 1;
  try {
    return fn();
  } finally {
    hold -= 1;
    if (hold === 0 && dirty) {
      dirty = false;
      save();
    }
  }
}

function hydrateSettings() {
  const cipher = state.settings.apiKeyCipher;
  if (cipher) {
    try {
      state.settings.apiKey = decrypt(cipher);
    } catch {
      log.warn('Clé API illisible (autre compte Windows ?). Saisissez-la de nouveau.');
      state.settings.apiKey = '';
      state.settings.apiKeyCipher = '';
    }
  }
}

function lockStore(reason) {
  locked = true;
  lockReason = reason;
  state = defaults();
  log.error('Base locale non lisible : fichier conserve, demarrage en attente.', {
    reason,
    file: filePath,
  });
  return { status: 'locked', reason, file: filePath };
}

/** Installe un contenu deja lu (fichier principal ou copie locale). */
function loadState(raw) {
  state = { ...defaults(), ...raw };
  state.agent = { ...defaults().agent, ...(raw.agent || {}) };
  state.agent.genome = { ...DEFAULT_GENOME, ...(raw.agent?.genome || {}) };
  state.settings = { ...defaults().settings, ...(raw.settings || {}) };
  state.usage = { ...defaults().usage, ...(raw.usage || {}) };
  for (const key of ['models', 'tasks', 'chat', 'generations', 'events']) {
    if (!Array.isArray(state[key])) state[key] = [];
  }
  hydrateSettings();
}

function init({ dir, encrypt: enc, decrypt: dec }) {
  if (typeof enc === 'function') {
    encrypt = enc;
    encryptEnabled = true;
  }
  if (typeof dec === 'function') decrypt = dec;
  fs.mkdirSync(dir, { recursive: true });
  filePath = path.join(dir, 'nexus-01-data.json');
  locked = false;
  lockReason = '';

  if (!fs.existsSync(filePath)) {
    state = defaults();
    save();
    return { status: 'ready', file: filePath };
  }

  let stored;
  try {
    stored = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return lockStore('corrupt');
  }

  let raw;
  if (stored && stored.format === 'nexus-enc') {
    try {
      raw = JSON.parse(decrypt(stored.payload));
    } catch {
      // Autre compte Windows : le fichier reste tel quel, rien n'est ecrase.
      return lockStore('decrypt');
    }
  } else {
    raw = stored;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return lockStore('corrupt');
  }

  try {
    loadState(raw);
    return { status: 'ready', file: filePath };
  } catch {
    return lockStore('corrupt');
  }
}

function getAgent() {
  return structuredClone(state.agent);
}

function getSettings() {
  return structuredClone(state.settings);
}

function redactedSettings() {
  const key = state.settings.apiKey || '';
  return {
    baseUrl: state.settings.baseUrl,
    hasKey: key.length > 0,
    keyHint: key ? `••••${key.slice(-4)}` : '',
    judgeModel: state.settings.judgeModel,
    autoJudge: state.settings.autoJudge,
    maxParallel: state.settings.maxParallel,
    timeoutMs: state.settings.timeoutMs,
    dailyCallLimit: state.settings.dailyCallLimit,
    dailyTokenLimit: state.settings.dailyTokenLimit,
    expertMode: state.settings.expertMode !== false,
    obsidianEnabled: Boolean(state.settings.obsidianEnabled),
    obsidianVault: state.settings.obsidianVault || '',
    usage: getUsage(),
    onboardingDone: state.settings.onboardingDone,
  };
}

function getUsage() {
  if (!state.usage || state.usage.date !== dayKey()) {
    state.usage = { date: dayKey(), calls: 0, tokens: 0 };
  }
  return { ...state.usage };
}

function recordUsage({ calls = 0, tokens = 0 } = {}) {
  const usage = getUsage();
  state.usage = {
    date: usage.date,
    calls: usage.calls + Math.max(0, Math.round(Number(calls) || 0)),
    tokens: usage.tokens + Math.max(0, Math.round(Number(tokens) || 0)),
  };
  save();
  return { ...state.usage };
}

function saveSettings(patch) {
  const next = { ...state.settings };
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'apiKey') {
      next.apiKey = value;
      next.apiKeyCipher = '';
      if (value) {
        try {
          next.apiKeyCipher = encrypt(value);
        } catch {
          log.warn('Chiffrement indisponible : la clé reste en mémoire seulement.');
        }
      }
      continue;
    }
    if (key === 'onboardingDone') {
      next.onboardingDone = Boolean(value);
      continue;
    }
    if (key === 'windowBounds') {
      next.windowBounds = value;
      continue;
    }
    next[key] = value;
  }
  state.settings = next;
  save();
  return redactedSettings();
}

function setOnboarding(done) {
  return saveSettings({ onboardingDone: done });
}

function clearApiKey() {
  state.settings.apiKey = '';
  state.settings.apiKeyCipher = '';
  save();
  return redactedSettings();
}

function listModels() {
  return structuredClone(state.models);
}

function getModel(id) {
  return state.models.find((m) => m.id === id) || null;
}

function createModel(input) {
  const clean = createModelInput(input);
  if (state.models.some((m) => m.name.toLowerCase() === clean.name.toLowerCase())) {
    throw new ValidationError('Un modèle porte déjà ce nom.');
  }
  const model = {
    id: randomUUID(),
    ...clean,
    status: 'active',
    weight: 1,
    tasks_completed: 0,
    successes: 0,
    avg_score: 0.5,
    color: PALETTE[state.models.length % PALETTE.length],
    created_at: new Date().toISOString(),
  };
  state.models.push(model);
  save();
  return structuredClone(model);
}

function updateModel(id, input) {
  const model = state.models.find((m) => m.id === id);
  if (!model) throw new ValidationError('Modèle introuvable.');
  const patch = updateModelInput(input);
  if (patch.name) {
    const clash = state.models.some(
      (m) => m.id !== id && m.name.toLowerCase() === patch.name.toLowerCase(),
    );
    if (clash) throw new ValidationError('Un modèle porte déjà ce nom.');
  }
  Object.assign(model, patch);
  save();
  return structuredClone(model);
}

function deleteModel(id) {
  const before = state.models.length;
  state.models = state.models.filter((m) => m.id !== id);
  if (state.models.length === before) throw new ValidationError('Modèle introuvable.');
  if (state.settings.judgeModel === id) state.settings.judgeModel = '';
  save();
  return { ok: true };
}

function bumpModelStats(updates) {
  for (const update of updates) {
    const model = state.models.find((m) => m.id === update.model_id);
    if (!model) continue;
    const previous = model.tasks_completed || 0;
    const next = previous + 1;
    const avg = (Number(model.avg_score || 0.5) * previous + update.score) / next;
    model.tasks_completed = next;
    model.avg_score = Math.round(avg * 1000) / 1000;
    if (update.won) model.successes = (model.successes || 0) + 1;
  }
  save();
}

function addTask(task) {
  state.tasks.unshift(task);
  state.tasks = state.tasks.slice(0, CAPS.tasks);
  save();
  return structuredClone(task);
}

function listTasks(limit = 20) {
  return structuredClone(state.tasks.slice(0, limit));
}

function addChat(messages) {
  state.chat.push(...messages);
  state.chat = state.chat.slice(-CAPS.chat);
  save();
}

function listChat(limit = 200) {
  return structuredClone(state.chat.slice(-limit));
}

function clearChat() {
  state.chat = [];
  save();
}

function addEvents(events) {
  state.events.unshift(...events);
  state.events = state.events.slice(0, CAPS.events);
  save();
}

function listEvents(limit = 40) {
  return structuredClone(state.events.slice(0, limit));
}

function addGeneration(generation) {
  state.generations.push(generation);
  state.generations = state.generations.slice(-CAPS.generations);
  save();
  return structuredClone(generation);
}

function listGenerations() {
  return structuredClone(state.generations);
}

function updateAgent(patch) {
  state.agent = { ...state.agent, ...patch, updated_at: new Date().toISOString() };
  save();
  return structuredClone(state.agent);
}

function stats() {
  return {
    state: structuredClone(state.agent),
    models: structuredClone(state.models),
    generations: structuredClone(state.generations),
    events: structuredClone(state.events.slice(0, 40)),
    taskCount: state.tasks.length,
    chatCount: state.chat.length,
    usage: getUsage(),
    settings: redactedSettings(),
  };
}

function windowBounds() {
  return state.settings.windowBounds || null;
}

function saveWindowBounds(bounds) {
  state.settings.windowBounds = bounds;
  save();
}

function wipe() {
  state = defaults();
  save();
  return { ok: true };
}

function importDate(value) {
  if (typeof value === 'string' && value.trim()) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return value;
  }
  return new Date().toISOString();
}

function importNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.round(Math.min(max, Math.max(min, number)) * 100) / 100;
}

function cleanScores(value) {
  if (!Array.isArray(value)) return [];
  return value
    .filter((row) => row && typeof row === 'object' && typeof row.model_id === 'string')
    .map((row) => ({
      ...row,
      name: typeof row.name === 'string' ? row.name : '',
      score: importNumber(row.score, 0, 1, 0),
    }));
}

/** Valide un modele importe avec les memes regles qu'a sa creation. */
function importModel(row, seen) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  if (!id || seen.ids.has(id)) return null;
  let clean;
  try {
    clean = createModelInput(row);
  } catch {
    return null;
  }
  if (seen.names.has(clean.name.toLowerCase())) return null;
  seen.ids.add(id);
  seen.names.add(clean.name.toLowerCase());
  return {
    ...clean,
    id,
    status: STATUSES.includes(row.status) ? row.status : 'active',
    weight: importNumber(row.weight, 0.1, 3, 1),
    tasks_completed: Math.round(importNumber(row.tasks_completed, 0, 1000000000, 0)),
    successes: Math.round(importNumber(row.successes, 0, 1000000000, 0)),
    avg_score: importNumber(row.avg_score, 0, 1, 0.5),
    color: /^#[0-9a-f]{6}$/i.test(row.color)
      ? row.color
      : PALETTE[seen.ids.size % PALETTE.length],
    created_at: importDate(row.created_at),
  };
}

function importTask(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  const prompt = typeof row.prompt === 'string' ? row.prompt.trim() : '';
  if (!id || !prompt) return null;
  return {
    ...row,
    id,
    prompt: prompt.slice(0, 8000),
    status: typeof row.status === 'string' && row.status ? row.status : 'completed',
    scores: cleanScores(row.scores),
    failures: Array.isArray(row.failures) ? row.failures : [],
    created_at: importDate(row.created_at),
  };
}

function importChat(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  const content = typeof row.content === 'string' ? row.content.trim() : '';
  if (!id || !content) return null;
  if (row.role !== 'user' && row.role !== 'agent') return null;
  return {
    ...row,
    id,
    content: content.slice(0, 8000),
    author: typeof row.author === 'string' ? row.author : row.role === 'user' ? 'Vous' : 'NEXUS-01',
    scores: cleanScores(row.scores),
    created_at: importDate(row.created_at),
  };
}

function importEvent(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  const description = typeof row.description === 'string' ? row.description.trim() : '';
  if (!id || !description) return null;
  return {
    ...row,
    id,
    description: description.slice(0, 500),
    type: typeof row.type === 'string' ? row.type : 'info',
    impact: importNumber(row.impact, -100000, 100000, 0),
    created_at: importDate(row.created_at),
  };
}

function importGeneration(row) {
  if (!row || typeof row !== 'object' || Array.isArray(row)) return null;
  const id = typeof row.id === 'string' ? row.id.trim() : '';
  if (!id || !Number.isFinite(Number(row.fitness))) return null;
  return {
    ...row,
    id,
    generation: Math.round(importNumber(row.generation, 1, 1000000000, 1)),
    fitness: importNumber(row.fitness, 0, 100, 0),
    population: Math.round(importNumber(row.population, 0, 100000, 0)),
    mutations: Array.isArray(row.mutations)
      ? row.mutations
          .filter((mutation) => mutation && typeof mutation === 'object')
          .map((mutation) => ({
            ...mutation,
            detail: typeof mutation.detail === 'string' ? mutation.detail : '',
            impact: importNumber(mutation.impact, -100000, 100000, 0),
          }))
      : [],
    created_at: importDate(row.created_at),
  };
}

function importRows(value, limit, fromEnd, sanitize) {
  const rows = Array.isArray(value) ? value : [];
  const kept = [];
  let skipped = 0;
  for (const row of rows) {
    const clean = sanitize(row);
    if (clean) kept.push(clean);
    else skipped += 1;
  }
  return { rows: fromEnd ? kept.slice(-limit) : kept.slice(0, limit), skipped };
}

/** Restaure une sauvegarde exportee. La cle API n'est jamais reprise. */
function restore(raw) {
  if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
    throw new ValidationError('Ce fichier n’est pas une sauvegarde NEXUS-01.');
  }
  const known = ['agent', 'models', 'tasks', 'chat', 'generations', 'events', 'settings'];
  if (!known.some((key) => key in raw)) {
    throw new ValidationError('Ce fichier n’est pas une sauvegarde NEXUS-01.');
  }
  const base = defaults();
  const settings = {};
  const source = raw.settings && typeof raw.settings === 'object' ? raw.settings : {};
  for (const key of Object.keys(source)) {
    try {
      Object.assign(settings, settingsPatch({ [key]: source[key] }));
    } catch {
      // Une valeur abimee ne doit pas annuler les autres reglages valides.
    }
  }
  const seen = { ids: new Set(), names: new Set() };
  const models = importRows(raw.models, 50, false, (row) => importModel(row, seen));
  const tasks = importRows(raw.tasks, CAPS.tasks, false, importTask);
  const chat = importRows(raw.chat, CAPS.chat, true, importChat);
  const generations = importRows(raw.generations, CAPS.generations, true, importGeneration);
  const events = importRows(raw.events, CAPS.events, false, importEvent);
  const next = {
    ...base,
    agent: {
      ...base.agent,
      ...(raw.agent && typeof raw.agent === 'object' ? raw.agent : {}),
      genome: { ...DEFAULT_GENOME, ...(raw.agent?.genome || {}) },
    },
    settings: {
      ...base.settings,
      ...settings,
      apiKey: '',
      apiKeyCipher: '',
      onboardingDone: Boolean(source.onboardingDone),
      windowBounds:
        source.windowBounds && typeof source.windowBounds === 'object'
          ? source.windowBounds
          : null,
    },
    models: models.rows,
    tasks: tasks.rows,
    chat: chat.rows,
    generations: generations.rows,
    events: events.rows,
    usage: { date: '', calls: 0, tokens: 0 },
  };
  next.agent.generation = Number(next.agent.generation) || 1;
  next.agent.fitness = Number(next.agent.fitness) || 50;
  next.agent.tasks_processed = Number(next.agent.tasks_processed) || 0;
  if (next.settings.judgeModel && !next.models.some((m) => m.id === next.settings.judgeModel)) {
    next.settings.judgeModel = '';
  }
  state = next;
  save();
  const skipped = models.skipped + tasks.skipped + chat.skipped + generations.skipped + events.skipped;
  return { ok: true, models: next.models.length, tasks: next.tasks.length, skipped };
}

function exportPayload() {
  const copy = persistable();
  copy.settings.apiKey = '';
  copy.settings.apiKeyCipher = '';
  return copy;
}

function dbFile() {
  return filePath;
}

function storageStatus() {
  return { locked, reason: lockReason, file: filePath };
}

/** Liste les copies gardees dans le dossier de donnees, la plus recente d'abord. */
function listBackups() {
  if (!filePath) return [];
  const dir = path.dirname(filePath);
  const prefix = `${path.basename(filePath)}${BACKUP_MARK}`;
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const rows = [];
  for (const name of names) {
    if (!name.startsWith(prefix)) continue;
    const full = path.join(dir, name);
    try {
      const stat = fs.statSync(full);
      if (!stat.isFile()) continue;
      rows.push({
        file: full,
        name,
        size: stat.size,
        createdAt: stat.mtime.toISOString(),
      });
    } catch {
      // Copie supprimee entre la lecture du dossier et le stat : on l'ignore.
    }
  }
  return rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

/** Restaure une copie locale chiffree, sans passer par le dossier Windows. */
function restoreBackup(file) {
  if (!filePath) throw new ValidationError('Le dossier de données n’est pas prêt.');
  if (typeof file !== 'string' || !file.trim()) {
    throw new ValidationError('Sauvegarde locale introuvable.');
  }
  const dir = path.resolve(path.dirname(filePath));
  const target = path.resolve(file);
  const prefix = `${path.basename(filePath)}${BACKUP_MARK}`;
  if (path.dirname(target) !== dir || !path.basename(target).startsWith(prefix)) {
    throw new ValidationError('Ce fichier n’est pas une sauvegarde locale NEXUS-01.');
  }
  let text;
  try {
    const stat = fs.statSync(target);
    if (stat.size > 50 * 1024 * 1024) {
      throw new ValidationError('Cette sauvegarde est trop volumineuse (50 Mo maximum).');
    }
    text = fs.readFileSync(target, 'utf8');
  } catch (err) {
    if (err instanceof ValidationError) throw err;
    throw new ValidationError('Cette sauvegarde locale est introuvable.');
  }
  let stored;
  try {
    stored = JSON.parse(text);
  } catch {
    throw new ValidationError('Cette sauvegarde locale est illisible.');
  }
  let raw = stored;
  let encrypted = false;
  if (stored && stored.format === 'nexus-enc') {
    encrypted = true;
    try {
      raw = JSON.parse(decrypt(stored.payload));
    } catch {
      throw new ValidationError(
        'Cette sauvegarde est chiffrée pour un autre compte Windows, ou elle est abîmée.',
      );
    }
  }
  const known = ['agent', 'models', 'tasks', 'chat', 'generations', 'events', 'settings'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !known.some((key) => key in raw)) {
    throw new ValidationError('Ce fichier n’est pas une sauvegarde NEXUS-01.');
  }
  loadState(raw);
  locked = false;
  lockReason = '';
  save();
  log.info('Sauvegarde locale restaurée', { file: target, encrypted });
  return {
    ok: true,
    file: target,
    encrypted,
    models: state.models.length,
    tasks: state.tasks.length,
  };
}

/** Demarre une base vide apres avoir garde une copie intacte du fichier illisible. */
function resetLocked() {
  if (!locked) throw new ValidationError('Aucune donnée verrouillée.');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = `${filePath}.sauvegarde-${stamp}`;
  if (fs.existsSync(filePath)) fs.copyFileSync(filePath, backup);
  locked = false;
  lockReason = '';
  state = defaults();
  save();
  return { ok: true, backup };
}

module.exports = {
  init,
  getAgent,
  getSettings,
  redactedSettings,
  batch,
  saveSettings,
  setOnboarding,
  clearApiKey,
  listModels,
  getModel,
  createModel,
  updateModel,
  deleteModel,
  bumpModelStats,
  addTask,
  listTasks,
  addChat,
  listChat,
  clearChat,
  addEvents,
  listEvents,
  addGeneration,
  listGenerations,
  updateAgent,
  stats,
  windowBounds,
  saveWindowBounds,
  exportPayload,
  wipe,
  restore,
  getUsage,
  recordUsage,
  dbFile,
  storageStatus,
  listBackups,
  restoreBackup,
  resetLocked,
  CAPS,
  DEFAULT_GENOME,
};
