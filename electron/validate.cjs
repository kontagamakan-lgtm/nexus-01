const { ValidationError } = require('./errors.cjs');

const SPECIALTIES = ['code', 'math', 'analyse', 'creatif', 'general'];
const STATUSES = ['active', 'inactive', 'quarantine'];

const LIMITS = {
  prompt: 8000,
  message: 8000,
  name: 80,
  provider: 60,
  apiModel: 120,
  baseUrl: 400,
  key: 400,
  maxParallel: { min: 1, max: 6 },
  temperature: { min: 0.1, max: 1.5 },
  weight: { min: 0.1, max: 3 },
  timeout: { min: 5000, max: 180000 },
};

function clampNumber(value, min, max, fallback) {
  const n = typeof value === 'number' ? value : Number.parseFloat(value);
  if (!Number.isFinite(n)) return fallback;
  return Math.round(Math.min(max, Math.max(min, n)) * 100) / 100;
}

function cleanString(value, maxLength) {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLength);
}

function requireText(value, maxLength, label) {
  const text = cleanString(value, maxLength);
  if (!text) throw new ValidationError(`${label} est obligatoire.`);
  return text;
}

function assertPrompt(value, label = 'Le prompt') {
  const text = typeof value === 'string' ? value.trim() : '';
  if (!text) throw new ValidationError(`${label} est obligatoire.`);
  if (text.length > LIMITS.prompt) {
    throw new ValidationError(`${label} dépasse ${LIMITS.prompt} caractères.`);
  }
  return text;
}

function assertSpecialty(value) {
  return SPECIALTIES.includes(value) ? value : 'general';
}

function assertStatus(value) {
  if (value === undefined) return undefined;
  if (!STATUSES.includes(value)) throw new ValidationError('Statut inconnu.');
  return value;
}

function assertUrl(value) {
  const raw = requireText(value, LIMITS.baseUrl, "L'adresse du fournisseur");
  let url;
  try {
    url = new URL(raw);
  } catch {
    throw new ValidationError("L'adresse du fournisseur est invalide.");
  }
  if (url.protocol !== 'https:' && url.protocol !== 'http:') {
    throw new ValidationError("L'adresse doit commencer par https:// ou http://.");
  }
  const local = ['localhost', '127.0.0.1', '::1'].includes(url.hostname);
  if (url.protocol === 'http:' && !local) {
    throw new ValidationError('Le HTTP simple est accepté seulement pour localhost.');
  }
  return raw.replace(/\/+$/, '');
}

function assertApiKey(value) {
  if (typeof value !== 'string') throw new ValidationError('La clé API est invalide.');
  const key = value.trim();
  if (key.length === 0) return '';
  if (key.length > LIMITS.key) throw new ValidationError('La clé API est trop longue.');
  if (/\s/.test(key)) throw new ValidationError('La clé API ne doit pas contenir d’espace.');
  return key;
}

function createModelInput(input = {}) {
  return {
    name: requireText(input.name, LIMITS.name, 'Le nom du modèle'),
    provider: requireText(input.provider, LIMITS.provider, 'Le fournisseur'),
    api_model: requireText(input.api_model, LIMITS.apiModel, "L'identifiant du modèle"),
    specialty: assertSpecialty(input.specialty),
    temperature: clampNumber(
      input.temperature,
      LIMITS.temperature.min,
      LIMITS.temperature.max,
      0.7,
    ),
  };
}

function updateModelInput(input = {}) {
  const patch = {};
  if (input.name !== undefined) patch.name = requireText(input.name, LIMITS.name, 'Le nom du modèle');
  if (input.provider !== undefined) {
    patch.provider = requireText(input.provider, LIMITS.provider, 'Le fournisseur');
  }
  if (input.api_model !== undefined) {
    patch.api_model = requireText(input.api_model, LIMITS.apiModel, "L'identifiant du modèle");
  }
  if (input.specialty !== undefined) patch.specialty = assertSpecialty(input.specialty);
  if (input.status !== undefined) patch.status = assertStatus(input.status);
  if (input.weight !== undefined) {
    patch.weight = clampNumber(
      input.weight,
      LIMITS.weight.min,
      LIMITS.weight.max,
      1,
    );
  }
  if (input.temperature !== undefined) {
    patch.temperature = clampNumber(
      input.temperature,
      LIMITS.temperature.min,
      LIMITS.temperature.max,
      0.7,
    );
  }
  return patch;
}

function settingsPatch(input = {}) {
  const patch = {};
  if (input.baseUrl !== undefined) patch.baseUrl = assertUrl(input.baseUrl);
  if (input.apiKey !== undefined) patch.apiKey = assertApiKey(input.apiKey);
  if (input.judgeModel !== undefined) {
    patch.judgeModel = typeof input.judgeModel === 'string' ? input.judgeModel.slice(0, 60) : '';
  }
  if (input.autoJudge !== undefined) patch.autoJudge = Boolean(input.autoJudge);
  if (input.maxParallel !== undefined) {
    patch.maxParallel = Math.round(
      clampNumber(input.maxParallel, LIMITS.maxParallel.min, LIMITS.maxParallel.max, 3),
    );
  }
  if (input.timeoutMs !== undefined) {
    patch.timeoutMs = Math.round(
      clampNumber(input.timeoutMs, LIMITS.timeout.min, LIMITS.timeout.max, 60000),
    );
  }
  if (input.dailyCallLimit !== undefined) {
    patch.dailyCallLimit = Math.round(clampNumber(input.dailyCallLimit, 0, 10000, 300));
  }
  if (input.dailyTokenLimit !== undefined) {
    patch.dailyTokenLimit = Math.round(
      clampNumber(input.dailyTokenLimit, 0, 50000000, 2000000),
    );
  }
  if (input.expertMode !== undefined) {
    patch.expertMode = Boolean(input.expertMode);
  }
  if (input.obsidianEnabled !== undefined) {
    patch.obsidianEnabled = Boolean(input.obsidianEnabled);
  }
  if (input.obsidianVault !== undefined) {
    const value = typeof input.obsidianVault === 'string' ? input.obsidianVault.trim() : '';
    const parsed = value ? require('node:path').parse(value) : null;
    patch.obsidianVault =
      value && require('node:path').isAbsolute(value) && parsed.root !== value
        ? value.slice(0, 500)
        : '';
  }
  if (input.obsidianPrompted !== undefined) {
    patch.obsidianPrompted = Boolean(input.obsidianPrompted);
  }
  return patch;
}

module.exports = {
  SPECIALTIES,
  STATUSES,
  LIMITS,
  clampNumber,
  cleanString,
  assertPrompt,
  assertSpecialty,
  assertStatus,
  assertUrl,
  assertApiKey,
  createModelInput,
  updateModelInput,
  settingsPatch,
};
