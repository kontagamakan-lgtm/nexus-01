/**
 * Dictée locale optionnelle inspirée de audio/vad.py, utterance.py et
 * local_speech.py (Freefall). L’audio va uniquement vers un serveur whisper.cpp
 * local sur 127.0.0.1. Aucun runtime ONNX ni modèle lourd embarqué, aucun envoi
 * au cloud, redirections refusées, 8 Mo et 60 s maximum. La lecture vocale TTS
 * est faite côté interface par la synthèse locale de Windows, sur clic explicite.
 */
'use strict';

const { AppError, ValidationError } = require('./errors.cjs');

const DEFAULT_URL = 'http://127.0.0.1:8178/inference';
const ALLOWED_PATHS = new Set(['/v1/audio/transcriptions', '/inference']);
const MAX_BYTES = 8 * 1024 * 1024;
const MAX_MS = 60000;
const MAX_TEXT = 4000;
const MIME_TYPES = {
  'audio/webm': 'audio.webm',
  'audio/ogg': 'audio.ogg',
  'audio/wav': 'audio.wav',
  'audio/x-wav': 'audio.wav',
  'audio/wave': 'audio.wav',
  'audio/mp4': 'audio.mp4',
  'audio/mpeg': 'audio.mp3',
  'audio/mp3': 'audio.mp3',
};

/** Valide strictement l’adresse locale whisper.cpp (127.0.0.1 uniquement). */
function normalizeSttUrl(raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) return DEFAULT_URL;
  if (text.length > 200) throw new ValidationError('Adresse whisper.cpp trop longue (200 caractères maximum).');
  let url;
  try {
    url = new URL(text);
  } catch {
    throw new ValidationError('Adresse whisper.cpp invalide.');
  }
  if (url.protocol !== 'http:') {
    throw new ValidationError('La dictée locale exige http://127.0.0.1 uniquement (jamais le cloud).');
  }
  if (url.username || url.password) {
    throw new ValidationError('Adresse whisper.cpp refusée : identifiants interdits.');
  }
  if (url.hostname !== '127.0.0.1') {
    throw new ValidationError('La dictée locale exige un serveur whisper.cpp sur 127.0.0.1 uniquement.');
  }
  if (!url.port) throw new ValidationError('Précisez le port du serveur whisper.cpp local (par exemple 8178).');
  const port = Number(url.port);
  if (!Number.isInteger(port) || port < 1 || port > 65535) {
    throw new ValidationError('Port du serveur whisper.cpp invalide.');
  }
  if (url.search || url.hash) {
    throw new ValidationError('Adresse whisper.cpp sans paramètres ni fragment.');
  }
  const pathname = url.pathname.replace(/\/+$/, '') || '/';
  if (!ALLOWED_PATHS.has(pathname)) {
    throw new ValidationError('Chemin whisper.cpp accepté : /v1/audio/transcriptions ou /inference.');
  }
  return `${url.protocol}//${url.host}${pathname}`;
}

function isLocalSttUrl(raw) {
  try {
    normalizeSttUrl(raw);
    return true;
  } catch {
    return false;
  }
}

function normalizeMime(raw) {
  const clean = String(raw || '').split(';')[0].trim().toLowerCase();
  if (!clean) return { mime: 'audio/webm', filename: 'audio.webm' };
  if (!MIME_TYPES[clean]) return null;
  return { mime: clean, filename: MIME_TYPES[clean] };
}

function decodeAudio(input) {
  const raw = typeof input === 'string' ? input : '';
  if (!raw.trim()) throw new ValidationError('Audio manquant.');
  const cleaned = raw
    .replace(/^data:[^,]*,/, '')
    .replace(/\s+/g, '')
    .replace(/-/g, '+')
    .replace(/_/g, '/');
  if (!cleaned || !/^[A-Za-z0-9+/]*={0,2}$/.test(cleaned) || cleaned.length % 4 === 1) {
    throw new ValidationError('Audio base64 invalide.');
  }
  const buffer = Buffer.from(cleaned, 'base64');
  if (buffer.length < 16) throw new ValidationError('Audio vide ou trop court.');
  if (buffer.length > MAX_BYTES) {
    throw new ValidationError('Audio trop volumineux (8 Mo maximum, 60 secondes maximum).');
  }
  return buffer;
}

/**
 * Transcrit un audio local via le serveur whisper.cpp sur 127.0.0.1.
 * Aucune redirection n’est suivie et aucune erreur ne contient l’audio.
 */
async function transcribe(input = {}, options = {}) {
  const url = normalizeSttUrl(input.url || options.url || DEFAULT_URL);
  const buffer = decodeAudio(input.audioBase64);
  const typed = normalizeMime(input.mime);
  if (!typed) throw new ValidationError('Format audio refusé (webm, ogg, wav, mp4 ou mpeg).');
  const language = /^[a-z]{2,5}$/i.test(String(input.language || '')) ? String(input.language).toLowerCase() : 'fr';
  const timeoutMs = Math.min(MAX_MS, Math.max(1000, Number(input.timeoutMs) || MAX_MS));
  const fetchImpl = options.fetchImpl || (typeof fetch === 'function' ? fetch : null);
  if (typeof fetchImpl !== 'function') throw new AppError('VOICE_UNAVAILABLE', 'Réseau local indisponible.');
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  const onAbort = () => controller.abort();
  if (options.signal) {
    if (options.signal.aborted) controller.abort();
    else options.signal.addEventListener('abort', onAbort, { once: true });
  }
  try {
    if (typeof FormData !== 'function' || typeof Blob !== 'function') {
      throw new AppError('VOICE_UNAVAILABLE', 'Traitement audio local indisponible.');
    }
    const buildBody = () => {
      const body = new FormData();
      body.append('file', new Blob([buffer], { type: typed.mime }), typed.filename);
      body.append('model', 'whisper-1');
      body.append('language', language);
      body.append('response_format', 'json');
      return body;
    };
    // whisper-server expose /inference ; les serveurs compatibles OpenAI exposent
    // /v1/audio/transcriptions. En cas de 404 sur cette ancienne adresse, on réessaie
    // une seule fois sur /inference du même serveur local.
    const candidates = [url];
    const parsed = new URL(url);
    if (parsed.pathname === '/v1/audio/transcriptions') {
      candidates.push(`${parsed.origin}/inference`);
    }
    let lastError = null;
    for (let index = 0; index < candidates.length; index += 1) {
      const target = candidates[index];
      const res = await fetchImpl(target, {
        method: 'POST',
        body: buildBody(),
        redirect: 'manual',
        signal: controller.signal,
      });
      if (res.type === 'opaqueredirect' || (res.status >= 300 && res.status < 400)) {
        throw new AppError('VOICE_REDIRECT_REFUSED', 'Redirection refusée : la dictée reste strictement locale (127.0.0.1).');
      }
      if (!res.ok) {
        lastError = new AppError('VOICE_STT_FAILED', `Serveur whisper.cpp local en erreur (${res.status}).`);
        if (res.status === 404 && index + 1 < candidates.length) continue;
        throw lastError;
      }
      const raw = (await res.text()).slice(0, 200000);
      let text = raw.trim();
      if (text.startsWith('{')) {
        try {
          const payload = JSON.parse(text);
          text = String(payload?.text ?? payload?.result ?? '').trim();
        } catch {
          // Réponse texte brute conservée.
        }
      }
      if (!text) throw new AppError('VOICE_EMPTY', 'Transcription vide du serveur whisper.cpp local.');
      return {
        ok: true,
        text: text.replace(/\s+/g, ' ').trim().slice(0, MAX_TEXT),
        local: true,
        url: target,
      };
    }
    throw lastError || new AppError('VOICE_STT_FAILED', 'Serveur whisper.cpp local en erreur.');
  } catch (err) {
    if (err instanceof AppError) throw err;
    if (err?.name === 'AbortError') {
      throw new AppError('VOICE_TIMEOUT', 'Délai dépassé (60 s) pour le serveur whisper.cpp local.');
    }
    throw new AppError(
      'VOICE_UNREACHABLE',
      'Serveur whisper.cpp local introuvable sur 127.0.0.1. Vérifiez qu’il est démarré et que l’adresse est correcte.',
    );
  } finally {
    clearTimeout(timer);
    if (options.signal) options.signal.removeEventListener('abort', onAbort);
  }
}

module.exports = {
  DEFAULT_URL,
  ALLOWED_PATHS,
  MAX_BYTES,
  MAX_MS,
  MAX_TEXT,
  normalizeSttUrl,
  isLocalSttUrl,
  transcribe,
};
