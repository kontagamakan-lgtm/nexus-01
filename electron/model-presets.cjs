/**
 * Modèles candidats et synchronisation complète depuis /models du fournisseur.
 * La sélection est dynamique : aucune liste de modèles n'est codée en dur ici.
 */
const ai = require('./ai.cjs');
const freeProviders = require('./free-providers.cjs');
const { ValidationError } = require('./errors.cjs');

const MAX_TRIO = 3;
const MAX_SYNC = 1000;
const ROLES = [
  { specialty: 'general', temperature: 0.4 },
  { specialty: 'code', temperature: 0.3 },
  { specialty: 'analyse', temperature: 0.2 },
];
const PROVIDER_LABELS = [
  { match: /(^|\.)api\.openai\.com$/i, provider: 'OpenAI' },
  { match: /(^|\.)openrouter\.ai$/i, provider: 'OpenRouter' },
  { match: /(^|\.)api\.groq\.com$/i, provider: 'Groq' },
  { match: /(^|\.)api\.mistral\.ai$/i, provider: 'Mistral AI' },
  { match: /^(localhost|127\.0\.0\.1|\[?::1\]?)$/i, provider: 'Fournisseur local' },
];

function hostOf(baseUrl) {
  try {
    return new URL(String(baseUrl || '')).hostname;
  } catch {
    return '';
  }
}

function providerFor(settings = {}) {
  const free = freeProviders.providerForBaseUrl(settings.baseUrl);
  if (free) return free.label;
  const host = hostOf(settings.baseUrl);
  if (!host) return 'Fournisseur principal';
  const known = PROVIDER_LABELS.find((row) => row.match.test(host));
  return known ? known.provider : host;
}

/** Conservé pour les appelants existants : décrit le fournisseur courant, sans modèle imposé. */
function trioFor(settings = {}) {
  const host = hostOf(settings.baseUrl);
  return { id: host || 'principal', provider: providerFor(settings), models: [] };
}

function normalizeIds(value) {
  const rows = Array.isArray(value) ? value : Array.isArray(value?.data) ? value.data : [];
  const seen = new Set();
  const ids = [];
  for (const row of rows) {
    const id = String(typeof row === 'string' ? row : row?.id || '').trim();
    const key = id.toLowerCase();
    if (!id || seen.has(key)) continue;
    seen.add(key);
    ids.push(id);
    if (ids.length >= MAX_SYNC) break;
  }
  return ids;
}

/** Lit la liste des modèles et garde l'erreur fournisseur, sans exposer la clé. */
async function providerListing(settings = {}, options = {}) {
  const baseUrl = String(settings.baseUrl || '').trim();
  const apiKey = String(settings.apiKey || '').trim();
  const allowNoKey = settings.allowNoKey === true;
  if (!baseUrl || (!apiKey && !allowNoKey)) {
    return { ids: [], error: '', missingKey: true, filtered: 0, totalRaw: 0 };
  }
  const listModels = typeof options.listModels === 'function' ? options.listModels : ai.listModels;
  const configuredTimeout = Number(options.timeoutMs) || Number(settings.timeoutMs) || 15000;
  try {
    const raw = await listModels({
      baseUrl,
      apiKey,
      timeoutMs: Math.min(15000, Math.max(2000, configuredTimeout)),
    });
    const normalized = normalizeIds(raw);
    // Le filtre gratuit s'applique avant d'ajouter le moindre modèle au pool actif.
    const ids = freeProviders.filterFreeModels(baseUrl, normalized);
    return {
      ids,
      error: '',
      missingKey: false,
      filtered: normalized.length - ids.length,
      totalRaw: normalized.length,
    };
  } catch (err) {
    let message = String(err?.message || 'Le fournisseur n’a pas répondu.')
      .replace(/\s+/g, ' ')
      .trim() || 'Le fournisseur n’a pas répondu.';
    if (apiKey) message = message.split(apiKey).join('[MASQUÉ]');
    return { ids: [], error: message.slice(0, 200), missingKey: false, filtered: 0, totalRaw: 0 };
  }
}

/** Lit la liste des modèles du fournisseur. Retourne [] si la clé, l'adresse ou le réseau manque. */
async function providerModelIds(settings = {}, options = {}) {
  return (await providerListing(settings, options)).ids;
}

function deletedModelKeys(store) {
  let rows = [];
  try {
    if (typeof store?.listDeletedModels === 'function') rows = store.listDeletedModels();
    else if (Array.isArray(store?.deletedModels)) rows = store.deletedModels;
  } catch {
    rows = [];
  }
  const keys = new Set();
  for (const row of Array.isArray(rows) ? rows : []) {
    if (!row || typeof row !== 'object') continue;
    const key = String(row.api_model || '').trim().toLowerCase();
    if (key) keys.add(key);
  }
  return keys;
}

function isDeletedModel(store, apiModel, keys) {
  const key = String(apiModel || '').trim().toLowerCase();
  if (!key) return false;
  if (keys.has(key)) return true;
  if (typeof store?.isModelDeleted === 'function') {
    try {
      return store.isModelDeleted(apiModel) === true;
    } catch {
      return false;
    }
  }
  return false;
}

function configuredRows(store) {
  let rows = [];
  try {
    rows = typeof store?.listModels === 'function' ? store.listModels() : [];
  } catch {
    rows = [];
  }
  return (Array.isArray(rows) ? rows : [])
    .filter((row) => row && String(row.api_model || '').trim())
    .slice()
    .sort((a, b) => (
      Number(b.status === 'active') - Number(a.status === 'active')
      || Number(b.weight || 0) - Number(a.weight || 0)
      || String(a.name || '').localeCompare(String(b.name || ''))
    ));
}

function configuredCandidate(row, index, fallbackProvider) {
  const role = ROLES[index % ROLES.length];
  const temperature = Number(row.temperature);
  return {
    name: String(row.name || row.api_model).slice(0, 80),
    api_model: String(row.api_model).trim().slice(0, 120),
    provider: String(row.provider || fallbackProvider).slice(0, 60),
    specialty: row.specialty || role.specialty,
    temperature: Number.isFinite(temperature) ? temperature : role.temperature,
  };
}

function providerCandidate(id, index, provider) {
  const apiModel = String(id || '').trim().slice(0, 120);
  if (!apiModel) return null;
  const role = ROLES[index % ROLES.length];
  return {
    name: apiModel.slice(0, 80),
    api_model: apiModel,
    provider,
    specialty: role.specialty,
    temperature: role.temperature,
  };
}

function selectProviderIds(ids, existingIds) {
  const fresh = [];
  const seen = new Set();
  for (const id of ids) {
    const key = id.toLowerCase();
    if (seen.has(key) || existingIds.has(key)) continue;
    seen.add(key);
    fresh.push(id);
    if (fresh.length >= MAX_TRIO) break;
  }
  // Aucun modèle nouveau : on renvoie les premiers du fournisseur pour signaler « déjà configuré ».
  return fresh.length > 0 ? fresh : ids.slice(0, MAX_TRIO);
}

function insertCandidate(store, candidate, activeStatus) {
  const row = store.createModel(candidate);
  if (activeStatus === 'inactive' && row?.status !== 'inactive' && typeof store.updateModel === 'function') {
    return store.updateModel(row.id, { status: 'inactive' });
  }
  return row;
}

function statusForProvider(settings) {
  return freeProviders.modelStatusForProvider(settings.baseUrl);
}

/** Un fournisseur gratuit connu reste à prix 0 (jamais local:true, ces API sont distantes). */
function ensureFreePrices(store, settings) {
  if (!freeProviders.providerForBaseUrl(settings.baseUrl)) return;
  if (typeof store?.getSettings !== 'function' || typeof store?.saveSettings !== 'function') return;
  try {
    const current = store.getSettings();
    if (Number(current.priceInputPerM) !== 0 || Number(current.priceOutputPerM) !== 0) {
      store.saveSettings({ priceInputPerM: 0, priceOutputPerM: 0 });
    }
  } catch {
    // Les prix restent inchangés si l'écriture échoue.
  }
}

async function selectTrio(store, settings = {}, options = {}) {
  const provider = providerFor(settings);
  const rows = configuredRows(store);
  if (rows.length >= MAX_TRIO) {
    return {
      provider,
      source: 'configured',
      candidates: rows.slice(0, MAX_TRIO).map((row, index) => configuredCandidate(row, index, provider)),
    };
  }
  const existingIds = new Set(rows.map((row) => String(row.api_model || '').trim().toLowerCase()).filter(Boolean));
  const providerIds = await providerModelIds(settings, options);
  if (providerIds.length > 0) {
    const picked = selectProviderIds(providerIds, existingIds);
    const list = picked
      .map((id, index) => providerCandidate(id, index, provider))
      .filter(Boolean);
    if (list.length > 0) return { provider, source: 'provider', candidates: list };
  }
  return {
    provider,
    source: 'configured',
    candidates: rows.slice(0, MAX_TRIO).map((row, index) => configuredCandidate(row, index, provider)),
  };
}

/** Modèles candidats dynamiques : /models du fournisseur, sinon modèles déjà configurés. */
async function candidates(store, settings = {}, options = {}) {
  const selected = await selectTrio(store, settings, options);
  return selected.candidates;
}

/** Ajoute jusqu'à trois modèles du fournisseur absents du magasin. Ne modifie jamais l'existant. */
async function addTrio(store, settings = {}, options = {}) {
  ensureFreePrices(store, settings);
  const selected = await selectTrio(store, settings, options);
  if (selected.candidates.length === 0) {
    throw new ValidationError('Aucun modèle disponible : vérifiez la clé API ou ajoutez des modèles.');
  }
  const listed = typeof store?.listModels === 'function' ? store.listModels() : [];
  const existing = Array.isArray(listed) ? listed.slice() : [];
  const created = [];
  const skipped = [];
  const modelStatus = statusForProvider(settings);
  for (const candidate of selected.candidates) {
    const sameName = existing.some((row) => String(row.name).toLowerCase() === candidate.name.toLowerCase());
    const sameApi = existing.some((row) => String(row.api_model).toLowerCase() === candidate.api_model.toLowerCase());
    if (sameName || sameApi) {
      skipped.push({ name: candidate.name, reason: 'existing' });
      continue;
    }
    try {
      const row = insertCandidate(store, candidate, modelStatus);
      created.push(row);
      existing.push(row);
    } catch (err) {
      skipped.push({ name: candidate.name, reason: String(err?.message || 'refusé').slice(0, 120) });
    }
  }
  return {
    provider: selected.provider,
    trio: selected.source,
    created,
    skipped,
    inactive: created.filter((row) => row.status === 'inactive').length,
    activePool: modelStatus === 'active',
  };
}

/** Ajoute tous les modèles du fournisseur absents du magasin. Ne modifie jamais l'existant. */
async function syncAll(store, settings = {}, options = {}) {
  ensureFreePrices(store, settings);
  const provider = providerFor(settings);
  const listing = await providerListing(settings, options);
  const providerIds = listing.ids;
  const listed = typeof store?.listModels === 'function' ? store.listModels() : [];
  const existing = Array.isArray(listed) ? listed.slice() : [];
  const created = [];
  const skipped = [];
  const includeDeleted = options.includeDeleted === true;
  const deletedKeys = includeDeleted ? new Set() : deletedModelKeys(store);
  const modelStatus = statusForProvider(settings);
  for (let index = 0; index < providerIds.length; index += 1) {
    const candidate = providerCandidate(providerIds[index], index, provider);
    if (!candidate) continue;
    const sameName = existing.some((row) => String(row.name || '').toLowerCase() === candidate.name.toLowerCase());
    const sameApi = existing.some(
      (row) => String(row.api_model || '').trim().toLowerCase() === candidate.api_model.toLowerCase(),
    );
    if (sameName || sameApi) {
      skipped.push({ name: candidate.name, reason: 'existing' });
      continue;
    }
    if (!includeDeleted && isDeletedModel(store, candidate.api_model, deletedKeys)) {
      skipped.push({ name: candidate.name, reason: 'deleted' });
      continue;
    }
    try {
      const row = insertCandidate(store, candidate, modelStatus);
      created.push(row);
      existing.push(row);
    } catch (err) {
      skipped.push({ name: candidate.name, reason: String(err?.message || 'refusé').slice(0, 120) });
    }
  }
  const status = listing.missingKey
    ? 'no_key'
    : listing.error
      ? 'error'
      : providerIds.length > 0
        ? 'ok'
        : 'empty';
  return {
    provider,
    source: status === 'ok' ? 'provider' : status === 'no_key' ? 'none' : status,
    status,
    total: providerIds.length,
    filtered: listing.filtered || 0,
    created,
    skipped,
    inactive: created.filter((row) => row.status === 'inactive').length,
    activePool: modelStatus === 'active',
    error: listing.error,
  };
}

/** Raccourci « ajouter les modèles gratuits » : /models filtré, sinon liste du catalogue. */
async function addFree(store, settings = {}, options = {}) {
  ensureFreePrices(store, settings);
  const provider = providerFor(settings);
  const entry = freeProviders.providerForBaseUrl(settings.baseUrl);
  const listing = await providerListing(settings, options);
  if (listing.missingKey) {
    throw new ValidationError(
      'Clé API absente. Saisissez une clé ou activez explicitement « Autoriser sans clé » (allowNoKey) dans Paramètres.',
    );
  }
  if (listing.error) {
    throw new ValidationError(`Le fournisseur n’a pas répondu : ${listing.error}`);
  }
  const providerIds = listing.ids.length > 0 ? listing.ids : (entry?.freeModels || []).slice(0, MAX_SYNC);
  const listed = typeof store?.listModels === 'function' ? store.listModels() : [];
  const existing = Array.isArray(listed) ? listed.slice() : [];
  const created = [];
  const skipped = [];
  const modelStatus = statusForProvider(settings);
  const includeDeleted = options.includeDeleted === true;
  const deletedKeys = includeDeleted ? new Set() : deletedModelKeys(store);
  for (let index = 0; index < providerIds.length; index += 1) {
    const candidate = providerCandidate(providerIds[index], index, provider);
    if (!candidate) continue;
    const sameName = existing.some((row) => String(row.name || '').toLowerCase() === candidate.name.toLowerCase());
    const sameApi = existing.some(
      (row) => String(row.api_model || '').trim().toLowerCase() === candidate.api_model.toLowerCase(),
    );
    if (sameName || sameApi) {
      skipped.push({ name: candidate.name, reason: 'existing' });
      continue;
    }
    if (!includeDeleted && isDeletedModel(store, candidate.api_model, deletedKeys)) {
      skipped.push({ name: candidate.name, reason: 'deleted' });
      continue;
    }
    try {
      const row = insertCandidate(store, candidate, modelStatus);
      created.push(row);
      existing.push(row);
    } catch (err) {
      skipped.push({ name: candidate.name, reason: String(err?.message || 'refusé').slice(0, 120) });
    }
  }
  return {
    provider,
    catalog: entry?.id || '',
    status: providerIds.length > 0 ? 'ok' : 'empty',
    total: providerIds.length,
    filtered: listing.filtered || 0,
    created,
    skipped,
    inactive: created.filter((row) => row.status === 'inactive').length,
    activePool: modelStatus === 'active',
    warning: entry?.warning || '',
    error: '',
  };
}

/** Retrouve le fournisseur d’un modèle stocké, par identifiant ou par modèle API. */
function providerForModel(storeOrModels, modelRef) {
  const wanted = String(modelRef || '').trim().toLowerCase();
  if (!wanted) return '';
  let rows = [];
  try {
    if (typeof storeOrModels?.listModels === 'function') rows = storeOrModels.listModels();
    else if (Array.isArray(storeOrModels)) rows = storeOrModels;
  } catch {
    rows = [];
  }
  const row = (Array.isArray(rows) ? rows : []).find((item) => (
    item
    && (String(item.id || '').trim().toLowerCase() === wanted
      || String(item.api_model || '').trim().toLowerCase() === wanted)
  ));
  return row ? String(row.provider || '').trim().slice(0, 60) : '';
}

module.exports = {
  MAX_TRIO,
  MAX_SYNC,
  providerFor,
  providerForModel,
  trioFor,
  providerModelIds,
  providerListing,
  candidates,
  addTrio,
  addFree,
  syncAll,
};
