const { ValidationError } = require('./errors.cjs');

const LOCAL_BASE_URL = 'http://127.0.0.1:10100/inference/v1';
const LOCAL_HEALTH_URL = 'http://127.0.0.1:10100/health';

function cleanBase(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

function isMagnitudeEndpoint(value) {
  const base = cleanBase(value);
  if (!base) return false;
  try {
    const url = new URL(base);
    return /\/inference\/v1$/i.test(url.pathname) || /magnitude/i.test(url.hostname);
  } catch {
    return /:10100\/inference\/v1/i.test(base);
  }
}

function isLocalEndpoint(value) {
  const base = cleanBase(value);
  if (!base) return false;
  try {
    const url = new URL(base);
    const loopback = /^(127\.0\.0\.1|localhost|\[::1\])$/i.test(url.hostname);
    if (!loopback) return false;
    if (isMagnitudeEndpoint(base)) return true;
    const port = url.port || (url.protocol === 'https:' ? '443' : '80');
    return ['11434', '1234', '8080', '8000'].includes(port) && /\/v1$/i.test(url.pathname);
  } catch {
    return false;
  }
}

function isLoopbackUrl(value) {
  const base = cleanBase(value);
  if (!base) return false;
  try {
    const url = new URL(base);
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return host === '127.0.0.1' || host === 'localhost' || host === '::1';
  } catch {
    return /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::|\/|$)/i.test(base);
  }
}

function isPlainHttpRemote(value) {
  const base = cleanBase(value);
  if (!base) return false;
  try {
    const url = new URL(base);
    return url.protocol === 'http:' && !isLoopbackUrl(base);
  } catch {
    return false;
  }
}

function healthUrlFor(baseUrl) {
  const base = cleanBase(baseUrl) || LOCAL_BASE_URL;
  try {
    const url = new URL(base);
    return `${url.protocol}//${url.host}/health`;
  } catch {
    return LOCAL_HEALTH_URL;
  }
}

function cleanId(value, label = 'identifiant') {
  const id = String(value ?? '').trim();
  if (!id || id.length > 200 || id.startsWith('-') || /[\r\n\0]/.test(id)) {
    throw new ValidationError(`${label} Magnitude invalide.`);
  }
  if (!/^[A-Za-z0-9._:/@+ -]+$/.test(id)) {
    throw new ValidationError(`${label} Magnitude invalide.`);
  }
  return id;
}

function cleanQuery(value) {
  const query = String(value ?? '').trim();
  if (!query || query.length > 120 || query.startsWith('-') || /[\r\n\0]/.test(query)) {
    throw new ValidationError('Recherche Magnitude invalide.');
  }
  return query;
}

function cleanPath(value) {
  const target = String(value ?? '').trim();
  if (!target || target.length > 500 || target.startsWith('-') || /[\r\n\0]/.test(target)) {
    throw new ValidationError('Dossier Magnitude invalide.');
  }
  return target;
}

const SEMVER_PATTERN = /\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?/;

function cleanContextChoice(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === 'auto') return 'auto';
  const match = /^(\d+)([km])?$/.exec(raw);
  if (!match) {
    throw new ValidationError('Contexte Magnitude invalide (auto, 24k, 1m ou nombre de jetons ≥ 4096).');
  }
  const amount = Number(match[1]);
  const unit = match[2];
  const tokens = amount * (unit === 'm' ? 1048576 : unit === 'k' ? 1024 : 1);
  if (!Number.isSafeInteger(tokens) || tokens < 4096) {
    throw new ValidationError('Contexte Magnitude invalide (au moins 4096 jetons).');
  }
  return raw;
}

function cleanDrafter(value) {
  const text = String(value ?? '').trim();
  if (!text || text.length > 500 || text.startsWith('-') || /[\r\n\0]/.test(text)) {
    throw new ValidationError('Drafter Magnitude invalide.');
  }
  const lower = text.toLowerCase();
  return lower === 'auto' || lower === 'none' || lower === 'built-in' ? lower : text;
}

function cleanVersion(value) {
  const text = String(value ?? '').trim();
  if (!new RegExp(`^${SEMVER_PATTERN.source}$`).test(text)) {
    throw new ValidationError('Version Magnitude invalide.');
  }
  return text;
}

function cleanMemorySize(value, flag) {
  const text = String(value ?? '').trim();
  if (/^(auto|automatic|none|reset)$/i.test(text)) return 'auto';
  if (!/^\d+(?:\.\d+)?(?:\s?(?:[KMGT](?:i?B)?|B))?$/i.test(text) || text.length > 40) {
    throw new ValidationError(`Taille mémoire Magnitude invalide pour ${flag} (ex. 44G, 16GiB, 512M ou auto).`);
  }
  return text;
}

function cleanMemoryDevice(value) {
  const text = String(value ?? '').trim();
  if (!text || text.length > 200 || text.startsWith('-') || !/^[A-Za-z0-9._:-]+$/.test(text)) {
    throw new ValidationError('Périphérique Magnitude invalide.');
  }
  return text;
}

function cleanDeviceSelection(input) {
  let values = [];
  if (Array.isArray(input)) {
    values = input;
  } else if (typeof input === 'string') {
    values = [input];
  } else if (input && typeof input === 'object' && input.selection !== undefined) {
    return cleanDeviceSelection(input.selection);
  } else {
    throw new ValidationError('Sélection Magnitude invalide (auto ou numéros de périphériques, ex. 1 2).');
  }
  const tokens = values
    .flatMap((value) => String(value).split(/[,\s]+/))
    .map((value) => value.trim())
    .filter(Boolean);
  if (tokens.length === 0) {
    throw new ValidationError('Indiquez auto ou au moins un numéro de périphérique Magnitude.');
  }
  if (tokens.length === 1 && /^auto(?:matic)?$/i.test(tokens[0])) return ['auto'];
  if (tokens.some((token) => !/^\d+$/.test(token))) {
    throw new ValidationError('Sélection Magnitude invalide (auto ou numéros de périphériques, ex. 1 2).');
  }
  return tokens;
}

module.exports = {
  LOCAL_BASE_URL,
  LOCAL_HEALTH_URL,
  SEMVER_PATTERN,
  cleanBase,
  isMagnitudeEndpoint,
  isLocalEndpoint,
  isLoopbackUrl,
  isPlainHttpRemote,
  healthUrlFor,
  cleanId,
  cleanQuery,
  cleanPath,
  cleanContextChoice,
  cleanDrafter,
  cleanVersion,
  cleanMemorySize,
  cleanMemoryDevice,
  cleanDeviceSelection,
};
