const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { log } = require('./logger.cjs');
const { ValidationError } = require('./errors.cjs');
const { createModelInput, updateModelInput, settingsPatch, BRAIN_LIMIT } = require('./validate.cjs');
const { DB_VERSION, CAPS, PALETTE, DEFAULT_GENOME, defaults } = require('./store-defaults.cjs');
const {
  importModel,
  importTask,
  importChat,
  importEvent,
  importGeneration,
  importRows,
} = require('./store-import.cjs');
const storeWipe = require('./store-wipe.cjs');
const storeBackup = require('./store-backup.cjs');

let filePath = null;
let encrypt = null;
let decrypt = null;
let encryptEnabled = false;
let reEncryptRequested = false;
let state = null;
let locked = false;
let lockReason = '';
let writeError = null;
let statusListener = null;

function dayKey() {
  return new Date().toISOString().slice(0, 10);
}

let tempSeq = 0;

function nextTempFile(file) {
  tempSeq += 1;
  return `${file}.tmp-${process.pid}-${tempSeq}`;
}

function encodedSecret(value) {
  if (typeof value === 'string') return value;
  if (Buffer.isBuffer(value)) return value.toString('base64');
  return String(value ?? '');
}

function decodedSecret(value) {
  if (value && typeof value === 'object' && value.shouldReEncrypt === true) {
    reEncryptRequested = true;
  }
  if (typeof value === 'string') return value;
  if (value && typeof value === 'object' && typeof value.result === 'string') return value.result;
  return String(value ?? '');
}

async function encryptSecret(value) {
  if (!value) return '';
  if (!encryptEnabled) throw new Error('Chiffrement indisponible.');
  const secret = encodedSecret(await encrypt(value));
  if (!secret) throw new Error('Chiffrement vide.');
  return secret;
}

async function snapshotForDisk() {
  const source = structuredClone(state);
  const mainKey = source.settings.apiKey || '';
  const mainCipher = source.settings.apiKeyCipher || '';
  const providers = Array.isArray(source.settings.providers) ? source.settings.providers : [];
  source.settings.apiKey = '';
  source.settings.apiKeyCipher = mainKey ? await encryptSecret(mainKey) : mainCipher;
  const magnitudeKey = source.settings.magnitudeRemoteKey || '';
  const magnitudeCipher = source.settings.magnitudeRemoteKeyCipher || '';
  source.settings.magnitudeRemoteKey = '';
  source.settings.magnitudeRemoteKeyCipher = magnitudeKey
    ? await encryptSecret(magnitudeKey)
    : magnitudeCipher;
  const rows = [];
  for (const provider of providers) {
    const key = provider.apiKey || '';
    const cipher = key ? await encryptSecret(key) : provider.apiKeyCipher || '';
    rows.push({
      id: provider.id || randomUUID(),
      name: provider.name || 'Fournisseur',
      baseUrl: provider.baseUrl || '',
      model: provider.model || '',
      enabled: provider.enabled !== false,
      ...(provider.local === true ? { local: true } : {}),
      ...(provider.priceInputPerM !== undefined ? { priceInputPerM: provider.priceInputPerM } : {}),
      ...(provider.priceOutputPerM !== undefined ? { priceOutputPerM: provider.priceOutputPerM } : {}),
      apiKeyCipher: cipher,
    });
  }
  source.settings.providers = rows;
  return source;
}

async function serializeState() {
  if (!encryptEnabled) {
    throw new ValidationError('Chiffrement des données indisponible : aucune écriture en clair.');
  }
  let copy;
  try {
    copy = await snapshotForDisk();
  } catch (err) {
    log.warn('Chiffrement des clés impossible, écriture annulée.', { message: err?.message });
    throw new ValidationError('Chiffrement des données impossible : aucune écriture en clair.');
  }
  const json = JSON.stringify(copy);
  try {
    // Tout le fichier est chiffre : taches et messages ne restent pas en clair sur le disque.
    const payload = encodedSecret(await encrypt(json));
    if (!payload) throw new Error('Chiffrement vide.');
    return JSON.stringify({ format: 'nexus-enc', version: DB_VERSION, payload });
  } catch (err) {
    log.warn('Chiffrement du fichier impossible, écriture annulée, aucune donnée en clair.', { message: err?.message });
    throw new ValidationError('Chiffrement des données impossible : aucune écriture en clair.');
  }
}

let hold = 0;
let dirty = false;
let revision = 0;
let pending = false;
let scheduled = false;
let writing = false;
let restoring = false;
const flushWaiters = [];

function settleWaiters() {
  while (flushWaiters.length > 0) {
    const resolve = flushWaiters.shift();
    resolve();
  }
}

function startWriter() {
  if (scheduled || writing || !filePath || locked || restoring) return;
  scheduled = true;
  setImmediate(() => {
    scheduled = false;
    void writeLoop();
  });
}

async function writeLoop() {
  if (writing || !filePath || locked || restoring) return;
  writing = true;
  try {
    while (pending && filePath && !locked) {
      pending = false;
      const target = filePath;
      const version = revision;
      let payload;
      try {
        payload = await serializeState();
      } catch (err) {
        log.warn('Préparation des données impossible', { message: err?.message });
        recordWriteError(err?.message || 'Préparation des données impossible.');
        break;
      }
      const tmp = nextTempFile(target);
      try {
        // Seule l'ecriture disque est asynchrone ; le renommage reste atomique.
        await fs.promises.writeFile(tmp, payload, 'utf8');
        if (version !== revision || target !== filePath || locked) {
          // Un effacement, une restauration ou une sauvegarde plus recente a pris le relais.
          try {
            fs.unlinkSync(tmp);
          } catch {
            /* temporaire deja supprime */
          }
          continue;
        }
        fs.renameSync(tmp, target);
        clearWriteError();
      } catch (err) {
        log.warn('Ecriture du fichier impossible', { message: err?.message });
        recordWriteError(err?.message || 'Écriture du fichier impossible.');
        try {
          fs.unlinkSync(tmp);
        } catch {
          /* temporaire deja supprime */
        }
        pending = false;
        break;
      }
    }
  } finally {
    writing = false;
    if (pending && filePath && !locked) startWriter();
    else if (!pending) settleWaiters();
  }
}

function save() {
  if (!filePath) return;
  // Pendant une restauration, une ecriture en attente ecraserait la sauvegarde.
  if (restoring) return;
  if (locked) {
    throw new ValidationError(
      'Les données sont verrouillées. Aucune écriture avant une décision au démarrage.',
    );
  }
  if (hold > 0) {
    dirty = true;
    return;
  }
  revision += 1;
  pending = true;
  startWriter();
}

/** Ecriture immediate atomique : effacement, restauration et rechargement ne perdent rien. */
async function saveNow() {
  if (!filePath) return;
  revision += 1;
  pending = false;
  const target = filePath;
  const version = revision;
  const tmp = nextTempFile(target);
  try {
    const payload = await serializeState();
    if (version !== revision || target !== filePath || locked) return;
    await fs.promises.writeFile(tmp, payload, 'utf8');
    if (version !== revision || target !== filePath || locked) {
      try {
        fs.unlinkSync(tmp);
      } catch {
        /* temporaire deja supprime */
      }
      return;
    }
    fs.renameSync(tmp, target);
    clearWriteError();
    settleWaiters();
  } catch (err) {
    recordWriteError(err?.message || 'Écriture du fichier impossible.');
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* temporaire deja absent */
    }
    throw err;
  }
}

/** Attend la fin des ecritures asynchrones en cours. */
function flush() {
  if (!filePath || locked || restoring) return Promise.resolve();
  if (!pending && !writing && !scheduled) return Promise.resolve();
  return new Promise((resolve) => {
    flushWaiters.push(resolve);
    startWriter();
  });
}

/** Bloque les ecritures asynchrones pendant une restauration. */
function beginRestore() {
  restoring = true;
  revision += 1;
  pending = false;
  dirty = false;
  settleWaiters();
}

/** Relance les ecritures apres une restauration, succes ou echec. */
function endRestore() {
  restoring = false;
  revision += 1;
  pending = false;
  dirty = false;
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

async function hydrateSettings() {
  const cipher = state.settings.apiKeyCipher;
  if (cipher) {
    try {
      state.settings.apiKey = decodedSecret(await decrypt(cipher));
    } catch {
      log.warn('Clé API illisible (autre compte Windows ?). Saisissez-la de nouveau.');
      state.settings.apiKey = '';
      state.settings.apiKeyCipher = '';
    }
  }
  const magnitudeCipher = typeof state.settings.magnitudeRemoteKeyCipher === 'string'
    ? state.settings.magnitudeRemoteKeyCipher
    : '';
  if (magnitudeCipher && !state.settings.magnitudeRemoteKey) {
    try {
      state.settings.magnitudeRemoteKey = decodedSecret(await decrypt(magnitudeCipher));
    } catch {
      log.warn('Clé réseau Magnitude illisible (autre compte Windows ?).');
      state.settings.magnitudeRemoteKey = '';
      state.settings.magnitudeRemoteKeyCipher = '';
    }
  }
  if (!state.settings.magnitudeRemoteKey) state.settings.magnitudeRemoteKey = '';
  if (!state.settings.magnitudeRemoteKeyCipher) state.settings.magnitudeRemoteKeyCipher = '';
  const providers = Array.isArray(state.settings.providers) ? state.settings.providers : [];
  const rows = [];
  for (const provider of providers) {
    if (!provider || typeof provider !== 'object') continue;
    const row = {
      id: typeof provider.id === 'string' && provider.id ? provider.id : randomUUID(),
      name: typeof provider.name === 'string' ? provider.name.slice(0, 80) : 'Fournisseur',
      baseUrl: typeof provider.baseUrl === 'string' ? provider.baseUrl.slice(0, 400) : '',
      model: typeof provider.model === 'string' ? provider.model.slice(0, 120) : '',
      enabled: provider.enabled !== false,
      apiKey: '',
      apiKeyCipher: typeof provider.apiKeyCipher === 'string' ? provider.apiKeyCipher : '',
    };
    if (provider.local === true) row.local = true;
    if (Number.isFinite(Number(provider.priceInputPerM)) && provider.priceInputPerM !== '' && provider.priceInputPerM !== null && provider.priceInputPerM !== undefined) {
      row.priceInputPerM = Number(provider.priceInputPerM);
    }
    if (Number.isFinite(Number(provider.priceOutputPerM)) && provider.priceOutputPerM !== '' && provider.priceOutputPerM !== null && provider.priceOutputPerM !== undefined) {
      row.priceOutputPerM = Number(provider.priceOutputPerM);
    }
    if (provider.apiKey) row.apiKey = provider.apiKey;
    else if (row.apiKeyCipher) {
      try {
        row.apiKey = decodedSecret(await decrypt(row.apiKeyCipher));
      } catch {
        log.warn('Clé fournisseur illisible (autre compte Windows ?).');
        row.apiKey = '';
        row.apiKeyCipher = '';
      }
    }
    rows.push(row);
  }
  state.settings.providers = rows;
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
async function loadState(raw) {
  state = { ...defaults(), ...raw };
  state.agent = { ...defaults().agent, ...(raw.agent || {}) };
  state.agent.genome = { ...DEFAULT_GENOME, ...(raw.agent?.genome || {}) };
  state.settings = { ...defaults().settings, ...(raw.settings || {}) };
  state.usage = { ...defaults().usage, ...(raw.usage || {}) };
  for (const key of ['models', 'tasks', 'chat', 'generations', 'events']) {
    if (!Array.isArray(state[key])) state[key] = [];
  }
  await hydrateSettings();
}

async function init({ dir, encrypt: enc, decrypt: dec }) {
  encrypt = typeof enc === 'function' ? enc : null;
  decrypt = typeof dec === 'function' ? dec : null;
  encryptEnabled = Boolean(encrypt);
  reEncryptRequested = false;
  if (filePath && !locked && (pending || writing || scheduled)) {
    try {
      await flush();
    } catch (err) {
      log.warn('Ecriture avant rechargement impossible', { message: err?.message });
    }
  }
  // Invalide toute ecriture asynchrone encore en vol vers l'ancien fichier.
  revision += 1;
  pending = false;
  dirty = false;
  restoring = false;
  writeError = null;
  settleWaiters();
  fs.mkdirSync(dir, { recursive: true });
  filePath = path.join(dir, 'nexus-01-data.json');
  locked = false;
  lockReason = '';

  if (!fs.existsSync(filePath)) {
    state = defaults();
    if (!encryptEnabled) {
      log.warn('Stockage non chiffre refuse : aucune ecriture en clair.');
      recordWriteError('Chiffrement Windows indisponible : les données restent en mémoire et ne seront pas enregistrées.');
      return { status: 'ready', file: filePath };
    }
    try {
      await saveNow();
    } catch (err) {
      // Le stockage reste utilisable en memoire ; l'alerte indique clairement l'absence d'ecriture.
      log.warn('Création du fichier chiffre impossible', { message: err?.message });
    }
    return { status: 'ready', file: filePath };
  }

  let stored;
  try {
    stored = JSON.parse(fs.readFileSync(filePath, 'utf8'));
  } catch {
    return lockStore('corrupt');
  }

  let raw;
  let legacyPlain = false;
  if (stored && stored.format === 'nexus-enc') {
    try {
      if (typeof decrypt !== 'function') throw new Error('Déchiffrement indisponible.');
      raw = JSON.parse(decodedSecret(await decrypt(stored.payload)));
    } catch {
      // Autre compte Windows : le fichier reste tel quel, rien n'est ecrase.
      return lockStore('decrypt');
    }
  } else {
    raw = stored;
    legacyPlain = true;
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) return lockStore('corrupt');
  }

  try {
    await loadState(raw);
  } catch {
    reEncryptRequested = false;
    return lockStore('corrupt');
  }
  if ((reEncryptRequested || legacyPlain) && encryptEnabled) {
    try {
      // Ancien fichier en clair ou rotation de cle : on reecrit tout le fichier chiffre.
      await saveNow();
    } catch (err) {
      log.warn('Réécriture du chiffrement impossible', { message: err?.message });
    }
  }
  if (!encryptEnabled) {
    log.warn('Stockage non chiffre refuse : aucune ecriture en clair.');
    recordWriteError('Chiffrement Windows indisponible : les données restent en mémoire et ne seront pas enregistrées.');
  }
  reEncryptRequested = false;
  return { status: 'ready', file: filePath };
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
    brainLimitMb: brainLimitMbOf(state.settings),
    allowedRoot: state.settings.allowedRoot || '',
    webEnabled: Boolean(state.settings.webEnabled),
    browserEnabled: Boolean(state.settings.browserEnabled),
    browserAllowedDomains: state.settings.browserAllowedDomains || '',
    shellEnabled: Boolean(state.settings.shellEnabled),
    agentModel: state.settings.agentModel || '',
    agentMaxSteps: Math.max(2, Math.min(20, Number(state.settings.agentMaxSteps) || 8)),
    contextBudgetTokens: Math.max(1500, Math.min(32000, Number(state.settings.contextBudgetTokens) || 6000)),
    weeklyBudgetUsd: Number(state.settings.weeklyBudgetUsd) || 0,
    monthlyBudgetUsd: Number(state.settings.monthlyBudgetUsd) || 0,
    priceInputPerM: Number(state.settings.priceInputPerM) || 0,
    priceOutputPerM: Number(state.settings.priceOutputPerM) || 0,
    evolutionEnabled: Boolean(state.settings.evolutionEnabled),
    evolutionMaxCyclesPerDay: Math.max(1, Math.min(10, Number(state.settings.evolutionMaxCyclesPerDay) || 3)),
    notifyDesktop: state.settings.notifyDesktop !== false,
    autonomyMode: Boolean(state.settings.autonomyMode),
    autonomyAllowDangerous: Boolean(state.settings.autonomyAllowDangerous),
    autonomyMaxCyclesPerDay: Math.max(1, Math.min(20, Number(state.settings.autonomyMaxCyclesPerDay) || 5)),
    providers: (Array.isArray(state.settings.providers) ? state.settings.providers : []).map((provider) => {
      const key = provider.apiKey || '';
      return {
        id: provider.id,
        name: provider.name,
        baseUrl: provider.baseUrl,
        model: provider.model,
        enabled: provider.enabled !== false,
        local: provider.local === true,
        priceInputPerM: provider.priceInputPerM,
        priceOutputPerM: provider.priceOutputPerM,
        hasKey: Boolean(key),
        keyHint: key ? `••••${key.slice(-4)}` : '',
      };
    }),
    magnitudeBaseUrl: state.settings.magnitudeBaseUrl || 'http://127.0.0.1:10100/inference/v1',
    magnitudeAutoStart: state.settings.magnitudeAutoStart !== false,
    hasMagnitudeKey: Boolean(state.settings.magnitudeRemoteKey),
    magnitudeKeyHint: state.settings.magnitudeRemoteKey
      ? `••••${state.settings.magnitudeRemoteKey.slice(-4)}`
      : '',
    magnitudePinnedVersion: state.settings.magnitudePinnedVersion || '',
    scultaEnabled: state.settings.scultaEnabled === true,
    scultaPrintEnabled: state.settings.scultaPrintEnabled === true,
    scultaUnit: ['m', 'cm', 'mm', 'um', 'in', 'ft'].includes(state.settings.scultaUnit)
      ? state.settings.scultaUnit
      : 'mm',
    scultaPrinter: typeof state.settings.scultaPrinter === 'string' ? state.settings.scultaPrinter : '',
    scultaMaterial: typeof state.settings.scultaMaterial === 'string' ? state.settings.scultaMaterial : '',
    mcpServers: typeof state.settings.mcpServers === 'string' ? state.settings.mcpServers : '[]',
    usage: getUsage(),
    onboardingDone: state.settings.onboardingDone,
  };
}

function brainLimitMbOf(settings) {
  const limit = Number(settings?.brainLimitMb);
  if (!Number.isFinite(limit)) return BRAIN_LIMIT.default;
  return Math.min(BRAIN_LIMIT.max, Math.max(BRAIN_LIMIT.min, Math.round(limit)));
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

function mergeProviders(rows, existing) {
  const list = Array.isArray(existing) ? existing : [];
  return (Array.isArray(rows) ? rows : []).slice(0, 8).map((row, index) => {
    const previous = row.id ? list.find((item) => item.id === row.id) : null;
    const id = previous?.id || row.id || randomUUID();
    const entry = {
      id,
      name: String(row.name || previous?.name || `Fournisseur ${index + 1}`).slice(0, 80),
      baseUrl: String(row.baseUrl ?? previous?.baseUrl ?? '').slice(0, 400),
      model: String(row.model ?? previous?.model ?? '').slice(0, 120),
      enabled: row.enabled !== false,
      apiKey: '',
      apiKeyCipher: '',
    };
    if (row.local === true) entry.local = true;
    for (const priceKey of ['priceInputPerM', 'priceOutputPerM']) {
      if (row[priceKey] === undefined || row[priceKey] === null || row[priceKey] === '') continue;
      const value = Number(row[priceKey]);
      if (Number.isFinite(value) && value >= 0) entry[priceKey] = value;
    }
    if (row.apiKey) {
      entry.apiKey = String(row.apiKey);
    } else if (!row.clearKey && previous?.apiKey) {
      entry.apiKey = previous.apiKey;
      entry.apiKeyCipher = previous.apiKeyCipher || '';
    }
    return entry;
  });
}

function saveSettings(patch) {
  const next = { ...state.settings };
  for (const [key, value] of Object.entries(patch)) {
    if (key === 'providers') {
      next.providers = mergeProviders(value, state.settings.providers);
      continue;
    }
    if (key === 'apiKey') {
      next.apiKey = value;
      next.apiKeyCipher = '';
      continue;
    }
    if (key === 'magnitudeRemoteKey') {
      next.magnitudeRemoteKey = value;
      next.magnitudeRemoteKeyCipher = '';
      continue;
    }
    if (key === 'clearMagnitudeKey') {
      if (value) {
        next.magnitudeRemoteKey = '';
        next.magnitudeRemoteKeyCipher = '';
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
    storage: storageStatus(),
  };
}

function windowBounds() {
  return state.settings.windowBounds || null;
}

function saveWindowBounds(bounds) {
  state.settings.windowBounds = bounds;
  save();
}

function wipe(options) {
  return storeWipe.wipe(filePath, {
    defaults,
    saveNow,
    removeBackups: options?.removeBackups === true,
    setState: (next) => {
      state = next;
    },
  });
}

/** Restaure une sauvegarde exportee. La cle API n'est jamais reprise. */
async function restore(raw) {
  if (raw && typeof raw === 'object' && raw.format === 'nexus-enc') {
    if (typeof raw.payload !== 'string' || !raw.payload) {
      throw new ValidationError('Ce fichier n’est pas une sauvegarde NEXUS-01.');
    }
    let decoded;
    try {
      decoded = JSON.parse(decodedSecret(await decrypt(raw.payload)));
    } catch {
      reEncryptRequested = false;
      throw new ValidationError(
        'Cette sauvegarde est chiffrée pour un autre compte Windows, ou elle est abîmée.',
      );
    }
    raw = decoded;
    reEncryptRequested = false;
  }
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
      magnitudeRemoteKey: '',
      magnitudeRemoteKeyCipher: '',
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
  await saveNow();
  const skipped = models.skipped + tasks.skipped + chat.skipped + generations.skipped + events.skipped;
  return { ok: true, models: next.models.length, tasks: next.tasks.length, skipped };
}

function exportPayload() {
  const copy = structuredClone(state);
  copy.settings.apiKey = '';
  copy.settings.apiKeyCipher = '';
  copy.settings.magnitudeRemoteKey = '';
  copy.settings.magnitudeRemoteKeyCipher = '';
  copy.settings.providers = (Array.isArray(copy.settings.providers) ? copy.settings.providers : []).map((provider) => ({
    id: provider.id,
    name: provider.name,
    baseUrl: provider.baseUrl,
    model: provider.model,
    enabled: provider.enabled !== false,
    ...(provider.local === true ? { local: true } : {}),
    ...(provider.priceInputPerM !== undefined ? { priceInputPerM: provider.priceInputPerM } : {}),
    ...(provider.priceOutputPerM !== undefined ? { priceOutputPerM: provider.priceOutputPerM } : {}),
    apiKeyCipher: '',
  }));
  return copy;
}

/** Prepare l'export JSON chiffre. Aucun export en clair n'est produit. */
async function serializeExport() {
  if (!encryptEnabled) {
    throw new ValidationError('Chiffrement de l’export indisponible : aucun export en clair.');
  }
  const json = JSON.stringify(exportPayload(), null, 2);
  try {
    const payload = encodedSecret(await encrypt(json));
    if (!payload) throw new Error('Chiffrement vide.');
    return JSON.stringify({ format: 'nexus-enc', version: DB_VERSION, payload });
  } catch (err) {
    log.warn('Chiffrement de l’export impossible', { message: err?.message });
    throw new ValidationError('Chiffrement de l’export impossible : aucun export en clair.');
  }
}

/** Ecrit l'export de facon atomique : fichier temporaire voisin puis renommage. */
async function writeExport(target) {
  if (typeof target !== 'string' || !target.trim()) {
    throw new ValidationError('Chemin d’export invalide.');
  }
  const payload = await serializeExport();
  const tmp = nextTempFile(target);
  try {
    await fs.promises.writeFile(tmp, payload, 'utf8');
    fs.renameSync(tmp, target);
  } catch (err) {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* temporaire deja absent */
    }
    throw err;
  }
  return { file: target, encrypted: true };
}

function dbFile() {
  return filePath;
}

function storageStatus() {
  return {
    locked,
    reason: lockReason,
    file: filePath,
    writeError: writeError ? { ...writeError } : null,
  };
}

function emitStorageStatus() {
  if (typeof statusListener !== 'function') return;
  try {
    statusListener(storageStatus());
  } catch (err) {
    log.warn('Notification de stockage impossible', { message: err?.message });
  }
}

/** Enregistre un échec d'écriture pour l'afficher dans l'interface. */
function recordWriteError(message) {
  writeError = {
    message: String(message || 'Erreur inconnue.'),
    at: new Date().toISOString(),
  };
  emitStorageStatus();
}

function clearWriteError() {
  if (!writeError) return;
  writeError = null;
  emitStorageStatus();
}

/** Relance l'écriture du fichier après un échec signalé. */
function retryWrite() {
  if (!filePath || locked) return storageStatus();
  if (writeError) save();
  return storageStatus();
}

function setStatusListener(listener) {
  statusListener = typeof listener === 'function' ? listener : null;
}

function listBackups() {
  return storeBackup.listBackups(filePath);
}

async function restoreBackup(file) {
  return storeBackup.restoreBackup(filePath, file, {
    decrypt,
    decodedSecret,
    loadState,
    saveNow,
    getState: () => state,
    clearReEncrypt: () => {
      reEncryptRequested = false;
    },
    afterLoad: () => {
      reEncryptRequested = false;
      locked = false;
      lockReason = '';
    },
  });
}

async function resetLocked() {
  return storeBackup.resetLocked(filePath, {
    isLocked: () => locked,
    defaults,
    setState: (next) => {
      state = next;
    },
    clearLock: () => {
      locked = false;
      lockReason = '';
    },
    saveNow,
  });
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
  serializeExport,
  writeExport,
  wipe,
  restore,
  getUsage,
  recordUsage,
  dbFile,
  flush,
  beginRestore,
  endRestore,
  storageStatus,
  retryWrite,
  setStatusListener,
  listBackups,
  restoreBackup,
  resetLocked,
  CAPS,
  DEFAULT_GENOME,
};
