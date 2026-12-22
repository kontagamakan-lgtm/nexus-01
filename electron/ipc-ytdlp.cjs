/**
 * Service et canaux IPC yt-dlp.
 * Actions manuelles uniquement : statut, inspection, playlist, téléchargement
 * vidéo/audio, sous-titres vers Markdown et cerveau Obsidian.
 * Chaque opération est journalisée dans l’audit avec tool: 'ytdlp'.
 */
'use strict';

const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const { requiredRoot } = require('./paths.cjs');
const memory = require('./memory.cjs');
const audit = require('./audit.cjs');
const ytdlp = require('./ytdlp.cjs');

function safeSubject(url) {
  try {
    const parsed = new URL(ytdlp.validateMediaUrl(url));
    return `${parsed.origin}${parsed.pathname}`.slice(0, 300);
  } catch {
    return 'url-invalide';
  }
}

function createYtdlpService(options = {}) {
  const dataDir = options.dataDir || '';
  const store = options.store;
  const getSettings = () => (typeof options.getSettings === 'function'
    ? options.getSettings()
    : (store ? store.getSettings() : {}));
  const adapter = options.adapter || ytdlp.createYtdlp({
    env: options.env,
    platform: options.platform,
    runProcess: options.runProcess,
    binary: options.binary,
    ffmpegStatus: options.ffmpegStatus,
    onSubtitleNote: async (note) => memory.rememberSource(getSettings(), {
      title: note.title,
      url: note.url,
      kind: 'media',
      content: note.content,
      created_at: note.date,
    }),
  });

  function event(type, payload) {
    if (!dataDir) return;
    audit.logEvent(dataDir, type, { tool: 'ytdlp', ...payload });
  }

  async function runAudited(type, action, payload, fn) {
    try {
      const result = await fn();
      event(type, { action, ok: true, subject: payload.subject || '', ...(payload.extra || {}) });
      return result;
    } catch (err) {
      event(type, {
        action,
        ok: false,
        subject: payload.subject || '',
        error: ytdlp.cleanLine(err?.message || 'erreur yt-dlp', 240),
        ...(payload.extra || {}),
      });
      throw err;
    }
  }

  function status() {
    let current = null;
    try {
      current = store ? store.getSettings() : {};
    } catch {
      current = {};
    }
    let root = '';
    try {
      root = requiredRoot(current);
    } catch {
      root = '';
    }
    return {
      ...adapter.status(),
      allowedRoot: root,
      destination: root ? `${root}${path.sep}${ytdlp.OUTPUT_FOLDER}` : '',
    };
  }

  async function inspect(payload = {}) {
    const subject = safeSubject(payload.url);
    return runAudited('ytdlp_inspect', 'inspect', { subject }, () => adapter.inspect(payload.url));
  }

  async function playlist(payload = {}) {
    const subject = safeSubject(payload.url);
    return runAudited('ytdlp_playlist', 'playlist', { subject }, () => adapter.previewPlaylist(payload.url));
  }

  async function download(payload = {}) {
    const subject = safeSubject(payload.url);
    const kind = payload.kind === 'audio' ? 'audio' : 'video';
    const extra = { kind, items: Array.isArray(payload.items) ? payload.items.length : 0 };
    return runAudited('ytdlp_download', kind, { subject, extra }, () => adapter.download({
      url: payload.url,
      kind,
      quality: payload.quality,
      audioFormat: payload.audioFormat,
      items: payload.items,
    }, { root: requiredRoot(getSettings()) }));
  }

  async function subtitles(payload = {}) {
    const subject = safeSubject(payload.url);
    const extra = { auto: payload.auto === true, lang: ytdlp.cleanLine(payload.lang, 24) };
    return runAudited('ytdlp_subtitles', 'subtitles', { subject, extra }, () => adapter.downloadSubtitles({
      url: payload.url,
      lang: payload.lang,
      auto: payload.auto === true,
      includeThumbnail: payload.includeThumbnail === true,
    }, { root: requiredRoot(getSettings()) }));
  }

  return { status, inspect, playlist, download, subtitles };
}

function registerYtdlp({ handle, dataDir, store, services = {} }) {
  const service = services.ytdlp || createYtdlpService({ dataDir, store });
  handle('ytdlp:status', () => service.status());
  handle('ytdlp:inspect', (payload) => service.inspect(payload || {}));
  handle('ytdlp:playlist', (payload) => service.playlist(payload || {}));
  handle('ytdlp:download', (payload) => {
    if (!payload || typeof payload !== 'object') throw new ValidationError('Demande de téléchargement invalide.');
    return service.download(payload);
  });
  handle('ytdlp:subtitles', (payload) => {
    if (!payload || typeof payload !== 'object') throw new ValidationError('Demande de sous-titres invalide.');
    return service.subtitles(payload);
  });
}

module.exports = { createYtdlpService, registerYtdlp };
