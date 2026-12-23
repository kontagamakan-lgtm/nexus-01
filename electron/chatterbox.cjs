/**
 * Synthèse vocale locale optionnelle via Chatterbox (MIT, resemble-ai/chatterbox).
 * Le pont Python écoute uniquement sur 127.0.0.1. Aucune redirection, aucun envoi
 * cloud, texte limité à 3000 caractères, WAV limité à 32 Mo, référence vocale
 * limitée au dossier autorisé avec consentement explicite. Le watermark Perth
 * de Chatterbox est conservé. L’auto-évolution n’est pas modifiée.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { AppError, ValidationError } = require('./errors.cjs');

const DEFAULT_URL = 'http://127.0.0.1:8180';
const ALLOWED_MODELS = ['multilingual', 'turbo', 'nano', 'original'];
const ENGLISH_ONLY_MODELS = ['turbo', 'nano', 'original'];
const ALLOWED_LANGUAGES = [
  'ar', 'zh', 'da', 'nl', 'en', 'fi', 'fr', 'de', 'el', 'he', 'hi', 'it',
  'ja', 'ko', 'ms', 'no', 'pl', 'pt', 'ru', 'es', 'sw', 'sv', 'tr',
];
const REFERENCE_EXTENSIONS = new Set(['.wav', '.mp3', '.flac', '.ogg', '.m4a']);
const MAX_TEXT = 3000;
const MAX_AUDIO_BYTES = 32 * 1024 * 1024;
const MAX_REFERENCE_BYTES = 10 * 1024 * 1024;
const MAX_MS = 300000;
const HEALTH_MS = 3000;

/** Valide strictement l’adresse de base du pont Chatterbox (127.0.0.1 uniquement). */
function normalizeTtsUrl(raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return DEFAULT_URL;
  if (text.length > 200) throw new ValidationError('Adresse Chatterbox trop longue (200 caractères maximum).');
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new ValidationError('Adresse Chatterbox invalide.');
  }
  if (url.protocol !== 'http:') {
    throw new ValidationError('La lecture Chatterbox exige http://127.0.0.1 uniquement (jamais le cloud).');
  }
  if (url.username || url.password) {
    throw new ValidationError('Adresse Chatterbox refusée : identifiants interdits.');
  }
  if (url.hostname !== '127.0.0.1') {
    throw new ValidationError('La lecture Chatterbox exige un pont local sur 127.0.0.1 uniquement.');
  }
  if (!url.port) throw new ValidationError('Précisez le port du pont Chatterbox local (par exemple 8180).');
  const port = Number(url.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ValidationError('Port du pont Chatterbox invalide.');
  }
  if (url.search || url.hash) {
    throw new ValidationError('Adresse Chatterbox sans paramètres ni fragment.');
  }
  const pathname = url.pathname.replace(/\/+$/, '');
  if (pathname) {
    throw new ValidationError('Indiquez l’adresse de base du pont Chatterbox, sans chemin (par exemple http://127.0.0.1:8180).');
  }
  return `${url.protocol}//${url.host}`;
}

function isLocalTtsUrl(raw) {
  try {
    normalizeTtsUrl(raw);
    return true;
  } catch {
    return false;
  }
}

function normalizeModel(raw) {
  const value = String(raw || 'multilingual').trim().toLowerCase();
  if (!ALLOWED_MODELS.includes(value)) {
    throw new ValidationError('Modèle Chatterbox refusé (multilingual, turbo, nano ou original).');
  }
  return value;
}

function normalizeLanguage(raw, model) {
  const value = String(raw || 'fr').trim().toLowerCase();
  if (!ALLOWED_LANGUAGES.includes(value)) {
    throw new ValidationError('Langue non prise en charge par Chatterbox Multilingual.');
  }
  if (ENGLISH_ONLY_MODELS.includes(model) && value !== 'en') {
    throw new ValidationError('Les modèles Turbo, Nano et Original sont en anglais. Choisissez Multilingual pour le français.');
  }
  return value;
}

function cleanText(raw) {
  const value = typeof raw === 'string' ? raw : '';
  if (!value.trim()) throw new ValidationError('Texte à lire manquant.');
  const text = value.trim();
  if (text.length > MAX_TEXT) {
    throw new ValidationError(`Texte trop long pour Chatterbox (${MAX_TEXT} caractères maximum).`);
  }
  return text;
}

function clampNumber(value, min, max, fallback) {
  const number = Number(value);
  if (!Number.isFinite(number)) return fallback;
  return Math.round(Math.min(max, Math.max(min, number)) * 10000) / 10000;
}

function resolveReference(raw, options = {}) {
  const value = typeof raw === 'string' ? raw.trim() : '';
  if (!value) return '';
  if (value.length > 600 || value.includes('\0')) throw new ValidationError('Référence vocale invalide.');
  if (options.consent !== true) {
    throw new ValidationError('Clonage vocal refusé : cochez le consentement explicite dans Paramètres > Agent.');
  }
  const allowedRoot = typeof options.allowedRoot === 'string' ? options.allowedRoot.trim() : '';
  if (!allowedRoot) {
    throw new ValidationError('Référence vocale refusée : définissez d’abord un dossier autorisé.');
  }
  let root;
  let candidate;
  try {
    root = fs.realpathSync(allowedRoot);
    candidate = fs.realpathSync(value);
  } catch {
    throw new ValidationError('Référence vocale introuvable dans le dossier autorisé.');
  }
  const relative = path.relative(root, candidate);
  if (!relative || relative.startsWith('..') || path.isAbsolute(relative)) {
    throw new ValidationError('Référence vocale refusée : fichier hors du dossier autorisé.');
  }
  let stat;
  try {
    stat = fs.statSync(candidate);
  } catch {
    throw new ValidationError('Référence vocale introuvable.');
  }
  if (!stat.isFile()) throw new ValidationError('Référence vocale refusée : un fichier audio est attendu.');
  if (!REFERENCE_EXTENSIONS.has(path.extname(candidate).toLowerCase())) {
    throw new ValidationError('Format de référence refusé (wav, mp3, flac, ogg ou m4a).');
  }
  if (stat.size < 16) throw new ValidationError('Référence vocale vide ou trop courte.');
  if (stat.size > MAX_REFERENCE_BYTES) {
    throw new ValidationError('Référence vocale trop volumineuse (10 Mo maximum).');
  }
  return candidate;
}

function headerValue(headers, name) {
  if (!headers) return '';
  if (typeof headers.get === 'function') {
    try {
      return String(headers.get(name) || '');
    } catch {
      return '';
    }
  }
  const key = Object.keys(headers).find((item) => item.toLowerCase() === name.toLowerCase());
  return key ? String(headers[key] || '') : '';
}

function responseErrorDetail(text) {
  const raw = String(text || '').trim();
  if (!raw) return '';
  try {
    const parsed = JSON.parse(raw);
    const message = parsed?.error?.message ?? parsed?.error ?? parsed?.message;
    if (typeof message === 'string' && message.trim()) return message.trim().slice(0, 300);
  } catch {
    // Réponse non JSON : extrait borné.
  }
  return raw.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 300);
}

/**
 * Synthétise un texte en WAV via le pont Chatterbox local sur 127.0.0.1.
 * Aucune redirection n’est suivie et aucune erreur ne contient le texte ou l’audio.
 */
async function synthesize(input = {}, options = {}) {
  const url = normalizeTtsUrl(input.url || options.url || DEFAULT_URL);
  const text = cleanText(input.text);
  const model = normalizeModel(input.model);
  const language = normalizeLanguage(input.language, model);
  const exaggeration = clampNumber(input.exaggeration, 0, 1, 0.5);
  const cfgWeight = clampNumber(input.cfgWeight, 0, 1, 0.5);
  const temperature = clampNumber(input.temperature, 0.05, 1.5, 0.8);
  const reference = resolveReference(input.referencePath, {
    allowedRoot: options.allowedRoot || input.allowedRoot,
    consent: options.consent === true || input.consent === true,
  });
  const timeoutMs = Math.min(MAX_MS, Math.max(1000, Number(input.timeoutMs) || MAX_MS));
  const fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (typeof fetchImpl !== 'function') throw new AppError('CHATTERBOX_UNAVAILABLE', 'Réseau local indisponible.');
  const speechUrl = `${url}/v1/audio/speech`;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener('abort', onAbort, { once: true });
  }
  try {
    const payload = {
      input: text,
      model,
      language,
      exaggeration,
      cfg_weight: cfgWeight,
      temperature,
    };
    if (reference) payload.reference_audio_path = reference;
    const res = await fetchImpl(speechUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'audio/wav' },
      body: JSON.stringify(payload),
      redirect: 'manual',
      signal: controller.signal,
    });
    if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
      throw new AppError('CHATTERBOX_REDIRECT_REFUSED', 'Redirection refusée : la lecture reste strictement locale (127.0.0.1).');
    }
    if (!res.ok) {
      let detail = '';
      try {
        detail = responseErrorDetail(typeof res.text === 'function' ? await res.text() : '');
      } catch {
        detail = '';
      }
      const suffix = detail ? ` : ${detail}` : '';
      throw new AppError('CHATTERBOX_FAILED', `Pont Chatterbox local en erreur (${res.status})${suffix}.`);
    }
    const contentType = headerValue(res.headers, 'content-type').toLowerCase();
    if (contentType && !/audio\/(x-)?wav|audio\/wave/.test(contentType)) {
      throw new AppError('CHATTERBOX_INVALID_AUDIO', 'Réponse audio WAV invalide du pont Chatterbox local.');
    }
    const raw = Buffer.from(await res.arrayBuffer());
    if (raw.length < 44) throw new AppError('CHATTERBOX_INVALID_AUDIO', 'Réponse audio WAV vide ou tronquée.');
    if (raw.length > MAX_AUDIO_BYTES) {
      throw new AppError('CHATTERBOX_TOO_LARGE', 'Audio Chatterbox trop volumineux (32 Mo maximum).');
    }
    if (raw.subarray(0, 4).toString('ascii') !== 'RIFF' || raw.subarray(8, 12).toString('ascii') !== 'WAVE') {
      throw new AppError('CHATTERBOX_INVALID_AUDIO', 'Réponse audio WAV invalide du pont Chatterbox local.');
    }
    const watermark = headerValue(res.headers, 'x-chatterbox-watermark') || 'perth';
    return {
      ok: true,
      audioBase64: raw.toString('base64'),
      mime: 'audio/wav',
      bytes: raw.length,
      model,
      language,
      local: true,
      url: speechUrl,
      watermark,
      device: headerValue(res.headers, 'x-chatterbox-device'),
    };
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err?.name === 'AbortError') {
      throw new AppError('CHATTERBOX_TIMEOUT', 'Délai dépassé (300 s) pour le pont Chatterbox local.');
    }
    throw new AppError(
      'CHATTERBOX_UNREACHABLE',
      'Pont Chatterbox local introuvable sur 127.0.0.1. Lancez tools/chatterbox-bridge.py et vérifiez l’adresse.',
    );
  } finally {
    clearTimeout(timer);
    if (options.signal) options.signal.removeEventListener('abort', onAbort);
  }
}

/** Diagnostic en lecture seule du pont Chatterbox local. */
async function checkHealth(input = {}, options = {}) {
  const url = normalizeTtsUrl(input.url || options.url || DEFAULT_URL);
  const fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (typeof fetchImpl !== 'function') {
    return { ok: false, reachable: false, url, error: 'Réseau local indisponible.' };
  }
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), HEALTH_MS);
  try {
    const res = await fetchImpl(`${url}/health`, { method: 'GET', redirect: 'manual', signal: controller.signal });
    if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
      return { ok: false, reachable: false, url, error: 'Redirection refusée : le pont doit rester sur 127.0.0.1.' };
    }
    if (!res.ok) {
      return { ok: false, reachable: false, url, error: `Pont Chatterbox local en erreur (${res.status}).` };
    }
    let parsed;
    try {
      parsed = JSON.parse(String(await res.text()).slice(0, 20000));
    } catch {
      return { ok: false, reachable: false, url, error: 'Réponse /health invalide du pont Chatterbox.' };
    }
    if (parsed?.ok !== true || parsed?.service !== 'chatterbox-bridge') {
      return { ok: false, reachable: false, url, error: 'Service local inconnu sur ce port (pont Chatterbox attendu).' };
    }
    const models = Array.isArray(parsed.models)
      ? parsed.models.filter((row) => ALLOWED_MODELS.includes(String(row)))
      : [];
    const languages = Array.isArray(parsed.languages)
      ? parsed.languages.filter((row) => ALLOWED_LANGUAGES.includes(String(row)))
      : [];
    return {
      ok: true,
      reachable: true,
      url,
      service: 'chatterbox-bridge',
      version: Number(parsed.version) || 1,
      engine: 'chatterbox',
      watermark: String(parsed.watermark || 'perth').slice(0, 40),
      models,
      languages,
      englishOnlyModels: ENGLISH_ONLY_MODELS.filter((row) => models.includes(row)),
      installed: parsed.installed === true,
      device: String(parsed.device || '').slice(0, 20),
      referenceAllowed: parsed.referenceAllowed === true,
      loadedModels: Array.isArray(parsed.loadedModels)
        ? parsed.loadedModels.filter((row) => ALLOWED_MODELS.includes(String(row)))
        : [],
    };
  } catch (err) {
    if (err?.name === 'AbortError') {
      return { ok: false, reachable: false, url, error: 'Délai dépassé (3 s) pour le diagnostic du pont Chatterbox local.' };
    }
    return {
      ok: false,
      reachable: false,
      url,
      error: 'Pont Chatterbox local introuvable sur 127.0.0.1. Lancez tools/chatterbox-bridge.py et vérifiez l’adresse.',
    };
  } finally {
    clearTimeout(timer);
  }
}

module.exports = {
  DEFAULT_URL,
  ALLOWED_MODELS,
  ALLOWED_LANGUAGES,
  ENGLISH_ONLY_MODELS,
  MAX_TEXT,
  MAX_AUDIO_BYTES,
  MAX_REFERENCE_BYTES,
  MAX_MS,
  normalizeTtsUrl,
  isLocalTtsUrl,
  normalizeModel,
  normalizeLanguage,
  resolveReference,
  synthesize,
  checkHealth,
};
