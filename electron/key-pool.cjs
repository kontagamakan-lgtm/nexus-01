/**
 * Pools de clés API par modèle (api_model), chiffrés via artifacts.cjs.
 * Plusieurs milliers de clés par modèle : la clé active reste utilisée jusqu'à
 * épuisement (429/402) ou refus (401/403), puis la rotation passe à la suivante.
 */
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const artifacts = require('./artifacts.cjs');
const { ValidationError } = require('./errors.cjs');
const { assertApiKey } = require('./validate.cjs');

const FILE_NAME = 'model-key-pools.json';
const MAX_KEYS_PER_MODEL = 5000;
const MAX_ADD_PER_CALL = 6000;
const QUOTA_COOLDOWN_MS = 24 * 60 * 60 * 1000;
const BILLING_COOLDOWN_MS = 30 * 24 * 60 * 60 * 1000;
const ROTATION_CODES = new Set(['PROVIDER_QUOTA', 'PROVIDER_BILLING', 'PROVIDER_AUTH']);
// Dernières utilisations gardées en mémoire : un succès ne réécrit jamais le fichier du pool.
// Elles sont persistées à la prochaine écriture réelle (échec, ajout, suppression, réinitialisation).
const recentSuccess = new Map();

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), FILE_NAME);
}

function recentDir(dataDir) {
  return path.resolve(String(dataDir));
}

function applyRecentSuccess(dataDir, pools) {
  const byModel = recentSuccess.get(recentDir(dataDir));
  if (!byModel) return;
  for (const [model, pool] of Object.entries(pools)) {
    const marks = byModel.get(model);
    if (!marks) continue;
    for (const row of pool.keys) {
      const usedAt = marks.get(row.id);
      if (usedAt) {
        row.lastUsedAt = usedAt;
        row.lastError = '';
      }
    }
  }
}

function forgetRecent(dataDir, model, keyId = '') {
  const byModel = recentSuccess.get(recentDir(dataDir));
  if (!byModel) return;
  if (!model) {
    recentSuccess.delete(recentDir(dataDir));
    return;
  }
  const marks = byModel.get(model);
  if (!marks) return;
  if (keyId) marks.delete(keyId);
  else byModel.delete(model);
  if (byModel.size === 0) recentSuccess.delete(recentDir(dataDir));
}

function modelKey(apiModel) {
  return String(apiModel || '').trim().toLowerCase().slice(0, 120);
}

function hintOf(apiKey) {
  const text = String(apiKey || '');
  return text ? `••••${text.slice(-4)}` : '';
}

function emptyStore() {
  return { version: 1, pools: {} };
}

function normalizeKey(row, index) {
  if (!row || typeof row !== 'object') return null;
  const apiKey = typeof row.apiKey === 'string' ? row.apiKey : '';
  if (!apiKey) return null;
  const state = ['available', 'exhausted', 'invalid'].includes(row.state)
    ? row.state
    : 'available';
  return {
    id: typeof row.id === 'string' && row.id ? row.id : `key-${index + 1}-${randomUUID().slice(0, 8)}`,
    label: typeof row.label === 'string' ? row.label.slice(0, 60) : '',
    apiKey,
    hint: hintOf(apiKey),
    enabled: row.enabled !== false,
    state,
    cooldownUntil: typeof row.cooldownUntil === 'string' ? row.cooldownUntil : '',
    lastError: typeof row.lastError === 'string' ? row.lastError.slice(0, 80) : '',
    lastUsedAt: typeof row.lastUsedAt === 'string' ? row.lastUsedAt : '',
    addedAt: typeof row.addedAt === 'string' ? row.addedAt : '',
  };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return emptyStore();
    const pools = {};
    const source = parsed.pools && typeof parsed.pools === 'object' ? parsed.pools : {};
    for (const [model, pool] of Object.entries(source)) {
      const key = modelKey(model);
      if (!key || !pool || typeof pool !== 'object') continue;
      const keys = (Array.isArray(pool.keys) ? pool.keys : [])
        .map((row, index) => normalizeKey(row, index))
        .filter(Boolean)
        .slice(0, MAX_KEYS_PER_MODEL);
      const cursor = Number.isInteger(pool.cursor) && pool.cursor >= 0 ? pool.cursor : 0;
      pools[key] = { keys, cursor: keys.length > 0 ? cursor % keys.length : 0 };
    }
    applyRecentSuccess(dataDir, pools);
    return { version: 1, pools };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  artifacts.writeText(fileOf(dataDir), JSON.stringify({ version: 1, pools: store.pools }, null, 2));
}

function eligible(row, now = Date.now()) {
  if (!row || row.enabled === false) return false;
  if (row.state === 'available') return true;
  if (row.state === 'invalid') return false;
  const until = Date.parse(row.cooldownUntil || '');
  return !Number.isFinite(until) || until <= now;
}

function publicKey(row, now = Date.now()) {
  const expired = row.state === 'exhausted' && eligible(row, now);
  return {
    id: row.id,
    label: row.label,
    hint: row.hint,
    enabled: row.enabled,
    state: expired ? 'available' : row.state,
    cooldownUntil: expired ? '' : row.cooldownUntil,
    lastError: row.lastError,
    lastUsedAt: row.lastUsedAt,
    addedAt: row.addedAt,
  };
}

function summarize(model, pool) {
  const keys = Array.isArray(pool?.keys) ? pool.keys : [];
  const now = Date.now();
  let available = 0;
  let exhausted = 0;
  let invalid = 0;
  let disabled = 0;
  for (const row of keys) {
    if (row.enabled === false) disabled += 1;
    else if (row.state === 'invalid') invalid += 1;
    else if (row.state === 'exhausted' && !eligible(row, now)) exhausted += 1;
    else if (eligible(row, now)) available += 1;
  }
  const activeIndex = keys.length > 0 ? (pool.cursor % keys.length) : 0;
  return {
    model,
    total: keys.length,
    available,
    exhausted,
    invalid,
    disabled,
    activeHint: keys[activeIndex]?.hint || '',
    keys: keys.map((row) => publicKey(row, now)),
  };
}

function summary(dataDir, apiModel) {
  const key = modelKey(apiModel);
  if (!key) throw new ValidationError('Identifiant de modèle obligatoire pour le pool de clés.');
  const pool = load(dataDir).pools[key] || { keys: [], cursor: 0 };
  return summarize(apiModel, pool);
}

function list(dataDir) {
  const store = load(dataDir);
  return Object.entries(store.pools)
    .filter(([, pool]) => pool.keys.length > 0)
    .map(([model, pool]) => summarize(model, pool))
    .sort((a, b) => a.model.localeCompare(b.model));
}

/** Vrai si un pool non vide existe : il devient alors la source unique des clés pour ce modèle. */
function hasPool(dataDir, apiModel) {
  if (!dataDir) return false;
  const pool = load(dataDir).pools[modelKey(apiModel)];
  return Boolean(pool && pool.keys.length > 0);
}

function parseEntries(input) {
  const list = Array.isArray(input) ? input : [input];
  const entries = [];
  for (const item of list) {
    if (typeof item === 'string') {
      for (const part of item.split(/[\r\n,;]+/)) {
        const apiKey = part.trim();
        if (apiKey) entries.push({ apiKey, label: '' });
      }
    } else if (item && typeof item === 'object') {
      entries.push({
        apiKey: typeof item.apiKey === 'string' ? item.apiKey : '',
        label: typeof item.label === 'string' ? item.label.trim().slice(0, 60) : '',
      });
    }
    if (entries.length >= MAX_ADD_PER_CALL) break;
  }
  return entries.slice(0, MAX_ADD_PER_CALL);
}

function addKeys(dataDir, apiModel, input) {
  const model = String(apiModel || '').trim().slice(0, 120);
  const key = modelKey(model);
  if (!key) throw new ValidationError('Identifiant de modèle obligatoire pour ajouter des clés.');
  const store = load(dataDir);
  const pool = store.pools[key] || { keys: [], cursor: 0 };
  const existing = new Set(pool.keys.map((row) => row.apiKey));
  const batch = new Set();
  const added = [];
  const duplicates = [];
  const rejected = [];
  let capped = 0;
  for (const entry of parseEntries(input)) {
    if (pool.keys.length >= MAX_KEYS_PER_MODEL) {
      capped += 1;
      continue;
    }
    let apiKey;
    try {
      apiKey = assertApiKey(entry.apiKey);
    } catch {
      rejected.push({ reason: 'format' });
      continue;
    }
    if (!apiKey) {
      rejected.push({ reason: 'vide' });
      continue;
    }
    if (existing.has(apiKey) || batch.has(apiKey)) {
      duplicates.push(hintOf(apiKey));
      continue;
    }
    batch.add(apiKey);
    const row = {
      id: `k-${randomUUID()}`,
      label: entry.label,
      apiKey,
      hint: hintOf(apiKey),
      enabled: true,
      state: 'available',
      cooldownUntil: '',
      lastError: '',
      lastUsedAt: '',
      addedAt: new Date().toISOString(),
    };
    pool.keys.push(row);
    added.push(publicKey(row));
  }
  store.pools[key] = pool;
  if (added.length > 0) save(dataDir, store);
  return {
    ...summarize(model, pool),
    added: added.length,
    duplicates: duplicates.length,
    rejected: rejected.length,
    capped,
    addedKeys: added,
  };
}

function importCurrent(dataDir, apiModel, currentKey) {
  let key = '';
  try {
    key = assertApiKey(currentKey || '');
  } catch {
    key = '';
  }
  if (!key) throw new ValidationError('Aucune clé principale à importer.');
  return addKeys(dataDir, apiModel, [{ apiKey: key, label: 'Clé principale' }]);
}

function removeKey(dataDir, apiModel, keyId) {
  const model = String(apiModel || '').trim();
  const key = modelKey(model);
  forgetRecent(dataDir, key, keyId);
  const store = load(dataDir);
  const pool = store.pools[key];
  if (!pool) throw new ValidationError('Pool de clés introuvable.');
  const before = pool.keys.length;
  pool.keys = pool.keys.filter((row) => row.id !== keyId);
  if (pool.keys.length === before) throw new ValidationError('Clé introuvable dans ce pool.');
  if (pool.keys.length === 0) delete store.pools[key];
  else if (pool.cursor >= pool.keys.length) pool.cursor = 0;
  save(dataDir, store);
  return pool.keys.length > 0 ? summary(dataDir, model) : { ...summarize(model, { keys: [], cursor: 0 }), removed: true };
}

function clear(dataDir, apiModel) {
  const model = String(apiModel || '').trim();
  const key = modelKey(model);
  forgetRecent(dataDir, key);
  const store = load(dataDir);
  delete store.pools[key];
  save(dataDir, store);
  return { model, total: 0, available: 0, exhausted: 0, invalid: 0, disabled: 0, keys: [] };
}

function reset(dataDir, apiModel, keyId = '') {
  const model = String(apiModel || '').trim();
  const key = modelKey(model);
  if (!key) throw new ValidationError('Identifiant de modèle obligatoire.');
  const store = load(dataDir);
  const pool = store.pools[key];
  if (!pool) throw new ValidationError('Pool de clés introuvable.');
  for (const row of pool.keys) {
    if (keyId && row.id !== keyId) continue;
    row.state = 'available';
    row.cooldownUntil = '';
    row.lastError = '';
  }
  pool.cursor = 0;
  save(dataDir, store);
  return summarize(model, pool);
}

function next(dataDir, apiModel) {
  const model = String(apiModel || '').trim();
  const key = modelKey(model);
  if (!key) throw new ValidationError('Identifiant de modèle obligatoire.');
  const store = load(dataDir);
  const pool = store.pools[key];
  if (!pool || pool.keys.length === 0) throw new ValidationError('Pool de clés introuvable.');
  pool.cursor = (pool.cursor + 1) % pool.keys.length;
  save(dataDir, store);
  return summarize(model, pool);
}

/** Retourne la clé active (curseur collant) ou la première clé disponible suivante. */
function pickKey(dataDir, apiModel) {
  if (!dataDir) return null;
  const key = modelKey(apiModel);
  if (!key) return null;
  const store = load(dataDir);
  const pool = store.pools[key];
  if (!pool || pool.keys.length === 0) return null;
  const total = pool.keys.length;
  const start = ((pool.cursor % total) + total) % total;
  const now = Date.now();
  for (let offset = 0; offset < total; offset += 1) {
    const index = (start + offset) % total;
    const row = pool.keys[index];
    if (!eligible(row, now)) continue;
    if (index !== pool.cursor) {
      pool.cursor = index;
      save(dataDir, store);
    }
    return { id: row.id, apiKey: row.apiKey, hint: row.hint, label: row.label };
  }
  return null;
}

function markFailure(dataDir, apiModel, keyId, code, detail = '') {
  const key = modelKey(apiModel);
  if (!key || !dataDir) return null;
  const store = load(dataDir);
  // Un échec efface le marqueur de succès en mémoire pour ne pas masquer lastError.
  if (keyId) forgetRecent(dataDir, key, keyId);
  const pool = store.pools[key];
  if (!pool) return null;
  const index = pool.keys.findIndex((row) => row.id === keyId);
  if (index < 0) return null;
  const row = pool.keys[index];
  const now = Date.now();
  if (code === 'PROVIDER_AUTH') {
    row.state = 'invalid';
    row.cooldownUntil = '';
  } else if (code === 'PROVIDER_BILLING') {
    row.state = 'exhausted';
    row.cooldownUntil = new Date(now + BILLING_COOLDOWN_MS).toISOString();
  } else {
    row.state = 'exhausted';
    row.cooldownUntil = new Date(now + QUOTA_COOLDOWN_MS).toISOString();
  }
  row.lastError = String(code || detail || 'PROVIDER_ERROR').slice(0, 80);
  pool.cursor = (index + 1) % pool.keys.length;
  save(dataDir, store);
  return { id: row.id, hint: row.hint, state: row.state };
}

function markSuccess(dataDir, apiModel, keyId) {
  const key = modelKey(apiModel);
  if (!key || !dataDir || !keyId) return;
  const dir = recentDir(dataDir);
  let byModel = recentSuccess.get(dir);
  if (!byModel) {
    byModel = new Map();
    recentSuccess.set(dir, byModel);
  }
  let marks = byModel.get(key);
  if (!marks) {
    marks = new Map();
    byModel.set(key, marks);
  }
  marks.set(keyId, new Date().toISOString());
  if (marks.size > MAX_KEYS_PER_MODEL) {
    const oldest = marks.keys().next().value;
    if (oldest) marks.delete(oldest);
  }
}

module.exports = {
  FILE_NAME,
  MAX_KEYS_PER_MODEL,
  ROTATION_CODES,
  fileOf,
  modelKey,
  load,
  list,
  summary,
  hasPool,
  addKeys,
  importCurrent,
  removeKey,
  clear,
  reset,
  next,
  pickKey,
  markFailure,
  markSuccess,
};
