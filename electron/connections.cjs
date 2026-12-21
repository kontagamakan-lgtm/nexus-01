const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const artifacts = require('./artifacts.cjs');
const freeProviders = require('./free-providers.cjs');

const MAX_CONNECTIONS = 10;

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'connections.json');
}

function emptyStore() {
  return { version: 1, connections: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return { version: 1, connections: Array.isArray(parsed.connections) ? parsed.connections : [] };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  artifacts.writeText(fileOf(dataDir), JSON.stringify({ version: 1, connections: store.connections.slice(-MAX_CONNECTIONS) }, null, 2));
}

function cleanInput(input = {}, settings = {}) {
  const name = String(input.name || '').replace(/\s+/g, ' ').trim().slice(0, 60);
  if (name.length < 2) throw new ValidationError('Le nom de la connexion est obligatoire (2 caractères minimum).');
  const providerId = String(input.providerId || '').trim().slice(0, 60);
  if (providerId) {
    const provider = (Array.isArray(settings.providers) ? settings.providers : []).find((row) => row && row.id === providerId);
    if (!provider) throw new ValidationError('Fournisseur de la connexion introuvable. Enregistrez d’abord le fournisseur.');
  }
  const model = String(input.model || '').trim().slice(0, 120);
  if (!providerId && !model) throw new ValidationError('Indiquez un modèle ou un fournisseur pour la connexion.');
  const maxStepsRaw = Number(input.maxSteps);
  const maxSteps = Number.isInteger(maxStepsRaw) && maxStepsRaw >= 1 && maxStepsRaw <= 20
    ? maxStepsRaw
    : 8;
  const temperatureRaw = Number(input.temperature);
  const temperature = Number.isFinite(temperatureRaw) && temperatureRaw >= 0.1 && temperatureRaw <= 1.5
    ? Math.round(temperatureRaw * 100) / 100
    : 0.2;
  return { name, providerId, model, maxSteps, temperature, enabled: input.enabled !== false };
}

function list(dataDir) {
  return load(dataDir).connections.slice().sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

function publicView(profile) {
  return { ...profile };
}

function findRef(dataDir, ref) {
  const key = String(ref || '').trim().toLowerCase();
  if (!key) return null;
  return load(dataDir).connections.find((row) => row.id === ref || row.name.toLowerCase() === key) || null;
}

function get(dataDir, ref) {
  const profile = findRef(dataDir, ref);
  if (!profile) throw new ValidationError('Connexion nommée introuvable.');
  return publicView(profile);
}

function create(dataDir, input = {}, settings = {}) {
  const store = load(dataDir);
  if (store.connections.length >= MAX_CONNECTIONS) throw new ValidationError(`Limite de ${MAX_CONNECTIONS} connexions nommées atteinte.`);
  const clean = cleanInput(input, settings);
  if (store.connections.some((row) => row.name.toLowerCase() === clean.name.toLowerCase())) {
    throw new ValidationError('Une connexion porte déjà ce nom.');
  }
  const now = new Date().toISOString();
  const profile = {
    id: `conn-${crypto.randomBytes(4).toString('hex')}`,
    ...clean,
    createdAt: now,
    updatedAt: now,
  };
  store.connections.push(profile);
  save(dataDir, store);
  return publicView(profile);
}

function update(dataDir, idOrRef, patch = {}, settings = {}) {
  const store = load(dataDir);
  const current = store.connections.find((row) => row.id === idOrRef || row.name.toLowerCase() === String(idOrRef || '').toLowerCase());
  if (!current) throw new ValidationError('Connexion nommée introuvable.');
  const clean = cleanInput({
    name: patch.name ?? current.name,
    providerId: patch.providerId ?? current.providerId,
    model: patch.model ?? current.model,
    maxSteps: patch.maxSteps ?? current.maxSteps,
    temperature: patch.temperature ?? current.temperature,
    enabled: patch.enabled ?? current.enabled,
  }, settings);
  if (store.connections.some((row) => row.id !== current.id && row.name.toLowerCase() === clean.name.toLowerCase())) {
    throw new ValidationError('Une connexion porte déjà ce nom.');
  }
  Object.assign(current, clean, { updatedAt: new Date().toISOString() });
  save(dataDir, store);
  return publicView(current);
}

function remove(dataDir, idOrRef) {
  const store = load(dataDir);
  const before = store.connections.length;
  store.connections = store.connections.filter((row) => row.id !== idOrRef && row.name.toLowerCase() !== String(idOrRef || '').toLowerCase());
  if (store.connections.length === before) throw new ValidationError('Connexion nommée introuvable.');
  save(dataDir, store);
  return { ok: true };
}

/**
 * Applique un profil à une copie des réglages. Aucun identifiant n’est copié dans le profil :
 * la clé vient du fournisseur déjà configuré dans le stockage chiffré principal.
 */
function applyProfile(settings = {}, profile = null) {
  if (!profile) return settings;
  const base = { ...settings };
  const providers = Array.isArray(settings.providers) ? settings.providers : [];
  let provider = null;
  if (profile.providerId) {
    provider = providers.find((row) => row && row.id === profile.providerId) || null;
    if (!provider) throw new ValidationError('Fournisseur de la connexion introuvable.');
  }
  if (provider) {
    const allowNoKey = provider.allowNoKey === true;
    base.baseUrl = provider.baseUrl || settings.baseUrl;
    base.allowNoKey = allowNoKey;
    base.apiKey = provider.apiKey || (allowNoKey ? '' : settings.apiKey || '');
    if (provider.priceInputPerM !== undefined && provider.priceInputPerM !== null) base.priceInputPerM = provider.priceInputPerM;
    if (provider.priceOutputPerM !== undefined && provider.priceOutputPerM !== null) base.priceOutputPerM = provider.priceOutputPerM;
    if (provider.local === true) base.forceLocal = true;
  }
  // Fournisseur gratuit distant : prix à 0, jamais classé local, concurrence plafonnée.
  const catalogProvider = freeProviders.providerForBaseUrl(base.baseUrl);
  if (catalogProvider) {
    base.priceInputPerM = 0;
    base.priceOutputPerM = 0;
    if (catalogProvider.maxParallelHint) {
      base.maxParallel = freeProviders.clampParallelForBaseUrl(
        base.baseUrl,
        base.maxParallel,
        catalogProvider.maxParallelHint,
      );
    }
  }
  if (profile.model) base.agentModel = profile.model;
  else if (provider?.model) base.agentModel = provider.model;
  return base;
}

function effectiveModel(profile, provider = null) {
  if (!profile) return '';
  return String(profile.model || provider?.model || '').trim().slice(0, 120);
}

module.exports = {
  MAX_CONNECTIONS,
  fileOf,
  list,
  get,
  findRef,
  create,
  update,
  remove,
  applyProfile,
  effectiveModel,
};
