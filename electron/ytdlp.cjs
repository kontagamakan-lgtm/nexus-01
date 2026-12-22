/**
 * Adaptateur unique yt-dlp de NEXUS-01.
 * Seul module autorisé à lancer yt-dlp : options fixes, sans shell, délai borné,
 * sortie dans <dossier autorisé>/Medias, noms nettoyés, erreurs masquées.
 * Aucun binaire n’est embarqué ; yt-dlp et ffmpeg restent optionnels.
 */
'use strict';

const fs = require('node:fs');
const net = require('node:net');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { ValidationError } = require('./errors.cjs');
const { isPrivateHost, resolveInside } = require('./paths.cjs');
const { redactText } = require('./security.cjs');

const OUTPUT_FOLDER = 'Medias';
const MAX_URL_CHARS = 2000;
const MAX_CAPTURE_BYTES = 64 * 1024;
const MAX_INSPECT_BYTES = 2 * 1024 * 1024;
const MAX_DURATION_SECONDS = 7200;
const MAX_MEDIA_BYTES = 1024 * 1024 * 1024;
const MAX_THUMBNAIL_BYTES = 2 * 1024 * 1024;
const MAX_PLAYLIST_ENTRIES = 50;
const MAX_PLAYLIST_SELECT = 5;
const MAX_SUBTITLE_CHARS = 120000;
const MAX_BRAIN_CHARS = 6000;
const TIMEOUTS = Object.freeze({
  inspect: 60000,
  playlist: 60000,
  video: 10 * 60 * 1000,
  audio: 10 * 60 * 1000,
  subtitles: 3 * 60 * 1000,
});

const QUALITIES = Object.freeze([
  Object.freeze({ id: '1080p', label: '1080p (Full HD)', maxHeight: 1080 }),
  Object.freeze({ id: '720p', label: '720p (HD)', maxHeight: 720 }),
  Object.freeze({ id: '480p', label: '480p (SD)', maxHeight: 480 }),
  Object.freeze({ id: '360p', label: '360p (léger)', maxHeight: 360 }),
]);
const AUDIO_FORMATS = Object.freeze(['m4a', 'mp3']);
const ALLOWED_IMAGE_EXT = new Set(['.jpg', '.jpeg', '.png', '.webp']);
const ALLOWED_SUB_EXT = new Set(['.vtt', '.srt']);
const FORBIDDEN_FLAGS = Object.freeze([
  /^--exec(?:-before-download)?$/i,
  /^--config(?:-locations?)?$/i,
  /^--cookies(?:-from-browser)?$/i,
  /^--plugin-dirs?$/i,
  /^--update(?:-to)?$/i,
  /^--batch-file$/i,
  /^--netrc(?:-location)?$/i,
  /^--download-archive$/i,
  /^--load-info-json$/i,
  /^--username$/i,
  /^--password$/i,
  /^--video-password$/i,
  /^--proxy$/i,
  /^--print(?:-traverse|-to-file)?$/i,
  /^-U$/,
]);

function cleanControl(value) {
  let out = '';
  for (const ch of String(value ?? '')) {
    const code = ch.charCodeAt(0);
    out += code < 32 || code === 127 ? ' ' : ch;
  }
  return out;
}

function hasControlChar(value) {
  for (let index = 0; index < value.length; index += 1) {
    const code = value.charCodeAt(index);
    if (code < 32 || code === 127) return true;
  }
  return false;
}

function cleanLine(value, max = 240) {
  return redactText(String(value ?? ''))
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max);
}

function sanitizeFileName(value, fallback = 'media', max = 90) {
  let text = cleanControl(value)
    .normalize('NFKC')
    .replace(/[<>:"/\\|?*]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .replace(/^[. ]+/, '')
    .replace(/[. ]+$/g, '');
  if (!text) text = fallback;
  if (/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(\..*)?$/i.test(text)) text = `_${text}`;
  if (text.length > max) text = text.slice(0, max).trim().replace(/[. ]+$/g, '');
  return text || fallback;
}

function uniquePath(dir, base, ext) {
  let candidate = path.join(dir, `${base}${ext}`);
  let index = 2;
  while (fs.existsSync(candidate)) {
    candidate = path.join(dir, `${base}-${index}${ext}`);
    index += 1;
  }
  return candidate;
}

function isFile(file) {
  try {
    return fs.statSync(file).isFile();
  } catch {
    return false;
  }
}

function resolveOnPath(command, env, platform) {
  try {
    const tool = platform === 'win32' ? 'where' : 'which';
    const result = spawnSync(tool, [command], {
      encoding: 'utf8',
      timeout: 3000,
      windowsHide: true,
      env: { ...process.env, ...(env || {}) },
    });
    if (result.status !== 0) return '';
    const lines = String(result.stdout || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    return lines.find((line) => isFile(line)) || lines[0] || '';
  } catch {
    return '';
  }
}

function resolveExecutable(candidate, env, platform) {
  const raw = String(candidate || '').trim().replace(/^["']+|["']+$/g, '');
  if (!raw || /[\r\n\0]/.test(raw)) return '';
  if (path.isAbsolute(raw) || /[\\/]/.test(raw)) {
    const absolute = path.resolve(raw);
    return isFile(absolute) ? absolute : '';
  }
  return resolveOnPath(raw, env, platform);
}

function resolveYtdlpBinary(env = process.env, platform = process.platform) {
  const override = String(env?.NEXUS_YTDLP_BIN || '').trim();
  if (override) return resolveExecutable(override, env, platform);
  if (env?.USERPROFILE) {
    const known = path.join(env.USERPROFILE, 'NEXUS-01-ytdlp', 'yt-dlp.exe');
    if (isFile(known)) return known;
  }
  return resolveExecutable('yt-dlp', env, platform);
}

function runVersion(command, args, env) {
  if (!command) return '';
  try {
    const result = spawnSync(command, args, {
      encoding: 'utf8',
      timeout: 12000,
      windowsHide: true,
      shell: false,
      env: { ...process.env, ...(env || {}) },
    });
    if (result.error || result.status !== 0) return '';
    const line = String(result.stdout || '').split(/\r?\n/).map((row) => row.trim()).find(Boolean) || '';
    return cleanLine(line, 80);
  } catch {
    return '';
  }
}

function ytdlpVersion(binary, env = process.env) {
  return runVersion(binary, ['--version'], env);
}

function ffmpegStatus(env = process.env, platform = process.platform) {
  const ffmpegOverride = String(env?.NEXUS_FFMPEG_BIN || '').trim();
  const ffprobeOverride = String(env?.NEXUS_FFPROBE_BIN || '').trim();
  const find = (name, override) => {
    if (override) return resolveExecutable(override, env, platform);
    if (platform === 'win32' && env?.LOCALAPPDATA) {
      const known = path.join(env.LOCALAPPDATA, 'Microsoft', 'WinGet', 'Links', `${name}.exe`);
      if (isFile(known)) return known;
    }
    return resolveExecutable(name, env, platform);
  };
  const ffmpeg = find('ffmpeg', ffmpegOverride);
  const ffprobe = find('ffprobe', ffprobeOverride);
  const available = Boolean(ffmpeg && ffprobe);
  const version = ffmpeg ? runVersion(ffmpeg, ['-version'], env) : '';
  return {
    available,
    ffmpeg,
    ffprobe,
    version,
    reason: available
      ? ''
      : 'ffmpeg et ffprobe sont absents : téléchargement simple et sous-titres disponibles, fusion vidéo/audio et extraction audio indisponibles.',
  };
}

function validateMediaUrl(raw) {
  const text = typeof raw === 'string' ? raw.trim() : '';
  if (!text) throw new ValidationError('Indiquez une URL de média.');
  if (text.length > MAX_URL_CHARS) throw new ValidationError('URL de média trop longue.');
  if (/\s/.test(text) || hasControlChar(text)) throw new ValidationError('URL de média invalide.');
  let parsed;
  try {
    parsed = new URL(text);
  } catch {
    throw new ValidationError('URL de média invalide.');
  }
  if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') {
    throw new ValidationError('Seules les URL http et https publiques sont acceptées.');
  }
  if (parsed.username || parsed.password) {
    throw new ValidationError('Les URL avec identifiants intégrés sont refusées.');
  }
  const host = parsed.hostname.replace(/^\[|\]$/g, '').toLowerCase();
  if (!host || host.length > 253 || !host.includes('.')) {
    throw new ValidationError('Le domaine de l’URL est invalide.');
  }
  if (isPrivateHost(host)) {
    throw new ValidationError('Les adresses locales ou privées sont refusées.');
  }
  if (net.isIP(host) === 0) {
    const labels = host.split('.');
    if (labels.some((label) => !label || label.length > 63 || !/^[a-z0-9-]+$/.test(label))) {
      throw new ValidationError('Le domaine de l’URL est invalide.');
    }
  }
  if (parsed.port && parsed.port !== '80' && parsed.port !== '443') {
    throw new ValidationError('Les ports non standards sont refusés.');
  }
  parsed.hash = '';
  return parsed.href.slice(0, MAX_URL_CHARS);
}

function normalizeQuality(id) {
  const raw = String(id || '720p').trim().toLowerCase();
  const found = QUALITIES.find((item) => item.id === raw);
  if (!found) throw new ValidationError('Qualité vidéo refusée. Choisissez 1080p, 720p, 480p ou 360p.');
  return found;
}

function normalizeAudioFormat(id) {
  const raw = String(id || 'm4a').trim().toLowerCase();
  if (!AUDIO_FORMATS.includes(raw)) throw new ValidationError('Format audio refusé. Choisissez m4a ou mp3.');
  return raw;
}

function normalizeSubtitleLang(value) {
  const raw = String(value || '').trim();
  if (!/^[A-Za-z0-9_-]{1,24}$/.test(raw)) {
    throw new ValidationError('Langue de sous-titres invalide.');
  }
  return raw;
}

function normalizePlaylistItems(items) {
  if (!Array.isArray(items) || items.length === 0) {
    throw new ValidationError('Sélectionnez au moins un élément de la playlist.');
  }
  if (items.length > MAX_PLAYLIST_SELECT) {
    throw new ValidationError(`Sélection limitée à ${MAX_PLAYLIST_SELECT} éléments.`);
  }
  const out = [];
  for (const item of items) {
    const value = Number(item);
    if (!Number.isInteger(value) || value < 1 || value > 10000) {
      throw new ValidationError('Index d’élément de playlist invalide.');
    }
    if (!out.includes(value)) out.push(value);
  }
  if (!out.length || out.length > MAX_PLAYLIST_SELECT) {
    throw new ValidationError(`Sélection limitée à ${MAX_PLAYLIST_SELECT} éléments.`);
  }
  return out.sort((a, b) => a - b);
}

function assertSafeArgs(args) {
  if (!Array.isArray(args) || args.some((item) => typeof item !== 'string' || /[\r\n\0]/.test(item))) {
    throw new ValidationError('Arguments yt-dlp invalides.');
  }
  for (const arg of args) {
    const flag = arg.split('=')[0];
    if (FORBIDDEN_FLAGS.some((pattern) => pattern.test(flag))) {
      throw new ValidationError('Option yt-dlp interdite : les réglages sont imposés par NEXUS-01.');
    }
  }
  return args;
}

function baseArgs() {
  return [
    '--ignore-config',
    '--no-plugin-dirs',
    '--no-progress',
    '--no-color',
    '--no-cache-dir',
    '--socket-timeout', '20',
    '--retries', '2',
    '--fragment-retries', '2',
  ];
}

function mediaLimitArgs() {
  return [
    '--max-filesize', `${Math.floor(MAX_MEDIA_BYTES / (1024 * 1024))}M`,
    '--match-filter', `duration <= ${MAX_DURATION_SECONDS} & !is_live`,
    '--no-live-from-start',
  ];
}

function defaultRun(command, args, options = {}) {
  return new Promise((resolve) => {
    const timeoutMs = Math.max(1000, Number(options.timeoutMs) || TIMEOUTS.inspect);
    const maxBytes = Math.max(1024, Number(options.maxBytes) || MAX_CAPTURE_BYTES);
    let child;
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timedOut = false;
    let overflow = false;
    let spawnError = '';
    const finish = (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        code: typeof code === 'number' ? code : -1,
        signal: signal || '',
        stdout,
        stderr,
        timedOut,
        overflow,
        error: spawnError,
      });
    };
    try {
      child = spawn(command, args, {
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, YTDLP_NO_PLUGINS: '1', ...(options.env || {}) },
      });
    } catch (err) {
      resolve({ code: -1, signal: '', stdout: '', stderr: '', timedOut: false, overflow: false, error: cleanLine(err?.message || 'démarrage impossible', 300) });
      return;
    }
    const killTree = () => {
      try {
        child.kill();
      } catch {
        // Processus déjà arrêté.
      }
      if (process.platform === 'win32' && child.pid) {
        try {
          spawn('taskkill', ['/pid', String(child.pid), '/T', '/F'], { shell: false, windowsHide: true, stdio: 'ignore' });
        } catch {
          // Arrêt déjà demandé.
        }
      }
    };
    const timer = setTimeout(() => {
      timedOut = true;
      killTree();
      finish(-1, 'TIMEOUT');
    }, timeoutMs);
    child.stdout?.on('data', (chunk) => {
      if (overflow) return;
      stdout += String(chunk);
      if (Buffer.byteLength(stdout, 'utf8') > maxBytes) {
        overflow = true;
        stdout = stdout.slice(0, maxBytes);
        killTree();
        finish(-1, 'OVERFLOW');
      }
    });
    child.stderr?.on('data', (chunk) => {
      stderr = `${stderr}${String(chunk)}`.slice(-MAX_CAPTURE_BYTES);
    });
    child.on('error', (err) => {
      spawnError = err?.code === 'ENOENT' ? 'yt-dlp introuvable.' : cleanLine(err?.message || 'erreur de démarrage', 300);
      finish(-1);
    });
    child.on('close', (code, signal) => finish(code, signal));
  });
}

function normalizeSubtitleList(value) {
  if (!value || typeof value !== 'object') return [];
  return Object.keys(value)
    .filter((key) => /^[A-Za-z0-9_-]{1,24}$/.test(key))
    .sort()
    .slice(0, 30);
}

function safeSize(value) {
  const number = Number(value);
  return Number.isFinite(number) && number > 0 ? Math.round(number) : 0;
}

function normalizeMetadata(raw, sourceUrl = '') {
  const data = raw && typeof raw === 'object' ? raw : {};
  const formats = (Array.isArray(data.formats) ? data.formats : []).slice(0, 60).map((item) => ({
    formatId: cleanLine(item?.format_id, 40),
    ext: cleanLine(item?.ext, 12).toLowerCase(),
    height: safeSize(item?.height) || 0,
    fps: safeSize(item?.fps) || 0,
    size: safeSize(item?.filesize) || safeSize(item?.filesize_approx),
    vcodec: cleanLine(item?.vcodec, 24),
    acodec: cleanLine(item?.acodec, 24),
    note: cleanLine(item?.format_note, 80),
  })).filter((item) => item.ext);
  const estimated = safeSize(data.filesize) || safeSize(data.filesize_approx)
    || formats.reduce((max, item) => (item.size > max ? item.size : max), 0);
  const durationSeconds = Math.max(0, Math.round(Number(data.duration) || 0));
  const webpageUrl = (() => {
    const candidate = String(data.webpage_url || sourceUrl || '').trim();
    try {
      return validateMediaUrl(candidate);
    } catch {
      return '';
    }
  })();
  const thumbnail = (() => {
    const candidate = String(data.thumbnail || '').trim();
    try {
      return validateMediaUrl(candidate);
    } catch {
      return '';
    }
  })();
  const isLive = Boolean(data.is_live || data.live_status === 'is_live');
  return {
    id: cleanLine(data.id, 80),
    title: cleanLine(data.title, 200) || 'Média sans titre',
    uploader: cleanLine(data.uploader || data.channel || data.creator, 120),
    channel: cleanLine(data.channel, 120),
    extractor: cleanLine(data.extractor_key || data.extractor, 60),
    durationSeconds,
    isLive,
    webpageUrl,
    thumbnail,
    formats: formats.slice(0, 16),
    subtitles: { manual: normalizeSubtitleList(data.subtitles), automatic: normalizeSubtitleList(data.automatic_captions) },
    estimatedBytes: estimated,
    tooLong: durationSeconds > MAX_DURATION_SECONDS,
    maxDurationSeconds: MAX_DURATION_SECONDS,
    maxFileBytes: MAX_MEDIA_BYTES,
  };
}

function decodeEntities(text) {
  return String(text || '')
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#(\d{1,5});/g, (_, code) => String.fromCharCode(Math.min(65535, Number(code))))
    .replace(/&nbsp;/g, ' ');
}

/** Convertit des sous-titres VTT/SRT en texte propre, sans balises ni doublons. */
function subtitleToText(raw) {
  const lines = String(raw || '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  let skipBlock = false;
  for (const original of lines) {
    const line = original.trim();
    if (!line) {
      skipBlock = false;
      continue;
    }
    if (/^WEBVTT\b/i.test(line)) continue;
    if (/^(Kind|Language):\s/i.test(line)) continue;
    if (/^(NOTE|STYLE|REGION)\b/i.test(line)) {
      skipBlock = true;
      continue;
    }
    if (skipBlock) continue;
    if (/^\d+$/.test(line)) continue;
    if (/^\d{1,2}:\d{2}(?::\d{2})?[.,]\d{1,3}\s*-->/.test(line)) continue;
    if (/^align:|^position:|^line:/.test(line)) continue;
    let text = line
      .replace(/<[^>]{1,120}>/g, ' ')
      .replace(/\{\\[^}]{1,80}\}/g, ' ')
      .replace(/\[[^\]]{1,60}\]/g, ' ');
    text = cleanControl(decodeEntities(text))
      .replace(/\s+/g, ' ')
      .trim();
    if (!text) continue;
    if (out[out.length - 1] === text) continue;
    out.push(text);
  }
  const textValue = out.join('\n').trim();
  return {
    text: textValue.slice(0, MAX_SUBTITLE_CHARS),
    truncated: textValue.length > MAX_SUBTITLE_CHARS,
    lines: out.length,
  };
}

function ytdlpError(result, prefix = 'yt-dlp a échoué') {
  if (!result) return `${prefix}.`;
  if (result.timedOut) return 'Délai yt-dlp dépassé : processus arrêté.';
  if (result.overflow) return 'Réponse yt-dlp trop volumineuse : processus arrêté.';
  if (result.error) return `${prefix} : ${cleanLine(result.error, 220)}`;
  const detail = String(result.stderr || result.stdout || '')
    .split(/\r?\n/)
    .map((line) => cleanLine(line.replace(new RegExp(`${String.fromCharCode(27)}\\[[0-9;]*m`, 'g'), ''), 220))
    .filter(Boolean)
    .slice(-1)[0];
  return detail ? `${prefix} : ${detail}` : `${prefix} (code ${result.code ?? -1}).`;
}

function createYtdlp(options = {}) {
  const env = options.env || process.env;
  const platform = options.platform || process.platform;
  const run = typeof options.runProcess === 'function' ? options.runProcess : defaultRun;
  const binaryOption = typeof options.binary === 'string' ? options.binary.trim() : '';
  const ffmpeg = () => (typeof options.ffmpegStatus === 'function'
    ? options.ffmpegStatus({ env, platform })
    : ffmpegStatus(env, platform));
  let heavyBusy = false;

  function binary() {
    const found = binaryOption || resolveYtdlpBinary(env, platform);
    if (!found) {
      throw new ValidationError('yt-dlp est absent. Installez-le depuis Paramètres → Outils externes.');
    }
    return found;
  }

  function status() {
    const found = binaryOption || resolveYtdlpBinary(env, platform);
    const version = found ? (typeof options.version === 'function' ? options.version(found) : ytdlpVersion(found, env)) : '';
    const ff = ffmpeg();
    return {
      installed: Boolean(found),
      path: found || '',
      version: version || '',
      ffmpeg: {
        available: Boolean(ff.available),
        ffmpeg: ff.ffmpeg || '',
        ffprobe: ff.ffprobe || '',
        version: ff.version || '',
      },
      degraded: !ff.available,
      mode: ff.available ? 'complet' : 'degrade',
      qualities: QUALITIES.map((item) => ({ id: item.id, label: item.label, maxHeight: item.maxHeight })),
      audioFormats: [...AUDIO_FORMATS],
      maxDurationSeconds: MAX_DURATION_SECONDS,
      maxFileBytes: MAX_MEDIA_BYTES,
      maxThumbnailBytes: MAX_THUMBNAIL_BYTES,
      maxPlaylistEntries: MAX_PLAYLIST_ENTRIES,
      maxPlaylistSelect: MAX_PLAYLIST_SELECT,
      outputFolder: OUTPUT_FOLDER,
      hint: found
        ? (ff.available ? '' : 'ffmpeg/ffprobe absents : mode dégradé (vidéo simple et sous-titres seulement).')
        : 'yt-dlp absent : aucune inspection ni aucun téléchargement possible.',
    };
  }

  async function runYtdlp(args, runOptions = {}) {
    const safe = assertSafeArgs(args);
    const result = await run(binary(), safe, {
      timeoutMs: runOptions.timeoutMs || TIMEOUTS.inspect,
      maxBytes: runOptions.maxBytes || MAX_CAPTURE_BYTES,
      label: 'yt-dlp',
    });
    if (!result || result.code !== 0 || result.timedOut || result.overflow) {
      throw new ValidationError(ytdlpError(result));
    }
    return result;
  }

  async function runJson(args, runOptions = {}) {
    const result = await runYtdlp(args, { ...runOptions, maxBytes: MAX_INSPECT_BYTES });
    let parsed;
    try {
      parsed = JSON.parse(String(result.stdout || '').trim());
    } catch {
      throw new ValidationError('Réponse yt-dlp illisible.');
    }
    if (!parsed || typeof parsed !== 'object') throw new ValidationError('Réponse yt-dlp illisible.');
    return parsed;
  }

  async function inspect(rawUrl) {
    const url = validateMediaUrl(rawUrl);
    const raw = await runJson([
      ...baseArgs(),
      '--skip-download',
      '--no-playlist',
      '--playlist-end', '1',
      '--dump-single-json',
      '--', url,
    ], { timeoutMs: TIMEOUTS.inspect });
    return { ok: true, url, ...normalizeMetadata(raw, url) };
  }

  async function previewPlaylist(rawUrl) {
    const url = validateMediaUrl(rawUrl);
    const raw = await runJson([
      ...baseArgs(),
      '--skip-download',
      '--flat-playlist',
      '--playlist-end', String(MAX_PLAYLIST_ENTRIES + 1),
      '--dump-single-json',
      '--', url,
    ], { timeoutMs: TIMEOUTS.playlist });
    const all = Array.isArray(raw.entries) ? raw.entries : [];
    const entries = all.slice(0, MAX_PLAYLIST_ENTRIES).map((item, index) => ({
      index: index + 1,
      id: cleanLine(item?.id, 80),
      title: cleanLine(item?.title, 160) || `Élément ${index + 1}`,
      uploader: cleanLine(item?.uploader || item?.channel, 100),
      durationSeconds: Math.max(0, Math.round(Number(item?.duration) || 0)),
      url: (() => {
        const candidate = String(item?.webpage_url || item?.url || '').trim();
        if (!candidate) return '';
        try {
          return validateMediaUrl(candidate);
        } catch {
          return '';
        }
      })(),
    }));
    return {
      ok: true,
      url,
      title: cleanLine(raw.title, 200) || 'Playlist',
      uploader: cleanLine(raw.uploader || raw.channel, 120),
      count: all.length,
      truncated: all.length > MAX_PLAYLIST_ENTRIES,
      maxSelect: MAX_PLAYLIST_SELECT,
      entries,
    };
  }

  function requireRoot(root) {
    const raw = String(root || '').trim();
    if (!raw) throw new ValidationError('Choisissez d’abord un dossier de travail autorisé.');
    const mediaDir = resolveInside(raw, OUTPUT_FOLDER, { mustExist: false });
    fs.mkdirSync(mediaDir, { recursive: true });
    return mediaDir;
  }

  function stagingDir(mediaDir) {
    return fs.mkdtempSync(path.join(mediaDir, '.ytdlp-'));
  }

  function collectFiles(dir) {
    const rows = [];
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return rows;
    }
    for (const entry of entries) {
      if (!entry.isFile()) continue;
      if (/\.(part|ytdl|temp|tmp)$/i.test(entry.name)) continue;
      rows.push(path.join(dir, entry.name));
    }
    return rows;
  }

  function moveOutput(staging, mediaDir, fallbackName) {
    const files = collectFiles(staging);
    if (files.length === 0) throw new ValidationError('yt-dlp n’a produit aucun fichier.');
    const moved = [];
    for (const file of files) {
      const stat = fs.statSync(file);
      if (stat.size > MAX_MEDIA_BYTES) {
        throw new ValidationError(`Fichier trop volumineux (limite ${Math.floor(MAX_MEDIA_BYTES / (1024 * 1024))} Mo).`);
      }
      if (stat.size <= 0) continue;
      const ext = path.extname(file).toLowerCase().replace(/[^.a-z0-9]/g, '').slice(0, 12) || '.bin';
      const base = sanitizeFileName(path.basename(file, path.extname(file)), fallbackName);
      const target = uniquePath(mediaDir, base, ext);
      fs.renameSync(file, target);
      const relativePath = `${OUTPUT_FOLDER}/${path.basename(target)}`;
      moved.push({ name: path.basename(target), relativePath, path: target, bytes: stat.size });
    }
    if (moved.length === 0) throw new ValidationError('yt-dlp n’a produit aucun fichier exploitable.');
    return moved;
  }

  function audioArgs(fmt, url, playlistItems) {
    const ff = ffmpeg();
    if (!ff.available) {
      throw new ValidationError('ffmpeg et ffprobe sont requis pour extraire un fichier audio m4a ou mp3.');
    }
    const playlist = playlistItems
      ? ['--playlist-items', playlistItems.join(',')]
      : ['--no-playlist'];
    return [
      ...baseArgs(),
      ...playlist,
      ...mediaLimitArgs(),
      '-f', 'ba/b',
      '-x',
      '--audio-format', fmt,
      '--audio-quality', '5',
      '--', url,
    ];
  }

  function videoArgs(quality, url, playlistItems) {
    const ff = ffmpeg();
    const h = quality.maxHeight;
    const selector = ff.available
      ? `bv*[height<=${h}][ext=mp4]+ba[ext=m4a]/b[height<=${h}][ext=mp4]/bv*[height<=${h}]+ba/b[height<=${h}]/b`
      : `b[height<=${h}][ext=mp4]/b[height<=${h}]/b`;
    const playlist = playlistItems
      ? ['--playlist-items', playlistItems.join(',')]
      : ['--no-playlist'];
    return [
      ...baseArgs(),
      ...playlist,
      ...mediaLimitArgs(),
      '-f', selector,
      ...(ff.available ? ['--merge-output-format', 'mp4'] : []),
      '--', url,
    ];
  }

  async function download(payload = {}, context = {}) {
    const kind = payload.kind === 'audio' ? 'audio' : 'video';
    const url = validateMediaUrl(payload.url);
    const quality = normalizeQuality(payload.quality);
    const audioFormat = normalizeAudioFormat(payload.audioFormat);
    const items = payload.items === undefined || payload.items === null ? null : normalizePlaylistItems(payload.items);
    if (kind === 'audio' && !ffmpeg().available) {
      throw new ValidationError('ffmpeg et ffprobe sont requis pour extraire un fichier audio m4a ou mp3.');
    }
    if (heavyBusy) {
      throw new ValidationError('Un téléchargement lourd est déjà en cours. Attendez la fin avant d’en lancer un autre.');
    }
    heavyBusy = true;
    let staging = '';
    try {
      let metadata = null;
      if (!items) {
        metadata = await inspect(url);
        if (metadata.isLive) throw new ValidationError('Les diffusions en direct ne sont pas téléchargées.');
        if (metadata.tooLong) {
          throw new ValidationError(`Vidéo trop longue (limite ${MAX_DURATION_SECONDS / 3600} h).`);
        }
      }
      const mediaDir = requireRoot(context.root);
      staging = stagingDir(mediaDir);
      const args = kind === 'audio'
        ? audioArgs(audioFormat, url, items)
        : videoArgs(quality, url, items);
      const fullArgs = [
        ...args.slice(0, -2),
        '-P', staging,
        '-o', '%(title).80B [%(id)s].%(ext)s',
        ...args.slice(-2),
      ];
      await runYtdlp(fullArgs, { timeoutMs: kind === 'audio' ? TIMEOUTS.audio : TIMEOUTS.video, maxBytes: MAX_CAPTURE_BYTES });
      const files = moveOutput(staging, mediaDir, kind === 'audio' ? 'audio' : 'video');
      const first = files[0];
      return {
        ok: true,
        kind,
        url,
        title: metadata?.title || '',
        durationSeconds: metadata?.durationSeconds || 0,
        quality: kind === 'video' ? quality.id : '',
        audioFormat: kind === 'audio' ? audioFormat : '',
        ...first,
        files,
      };
    } finally {
      heavyBusy = false;
      if (staging) {
        try {
          fs.rmSync(staging, { recursive: true, force: true });
        } catch {
          // Nettoyage silencieux du dossier temporaire.
        }
      }
    }
  }

  async function downloadSubtitles(payload = {}, context = {}) {
    const url = validateMediaUrl(payload.url);
    const lang = normalizeSubtitleLang(payload.lang);
    const auto = payload.auto === true;
    const includeThumbnail = payload.includeThumbnail === true;
    const metadata = await inspect(url);
    const available = auto ? metadata.subtitles.automatic : metadata.subtitles.manual;
    if (!available.includes(lang)) {
      throw new ValidationError(
        `Sous-titres ${auto ? 'automatiques' : 'manuels'} indisponibles pour la langue ${lang}.`,
      );
    }
    const mediaDir = requireRoot(context.root);
    const staging = stagingDir(mediaDir);
    try {
      const args = [
        ...baseArgs(),
        '--skip-download',
        '--no-playlist',
        auto ? '--write-auto-subs' : '--write-subs',
        '--sub-langs', lang,
        '--sub-format', 'vtt/srt/best',
        ...(includeThumbnail ? ['--write-thumbnail'] : []),
        '-P', staging,
        '-o', '%(title).80B [%(id)s].%(ext)s',
        '--', url,
      ];
      await runYtdlp(args, { timeoutMs: TIMEOUTS.subtitles, maxBytes: MAX_CAPTURE_BYTES });
      const produced = collectFiles(staging);
      const subFile = produced.find((file) => ALLOWED_SUB_EXT.has(path.extname(file).toLowerCase()));
      if (!subFile) throw new ValidationError('Aucun fichier de sous-titres récupéré.');
      const subStat = fs.statSync(subFile);
      if (subStat.size <= 0) throw new ValidationError('Fichier de sous-titres vide.');
      if (subStat.size > 8 * 1024 * 1024) throw new ValidationError('Fichier de sous-titres trop volumineux.');
      const parsed = subtitleToText(fs.readFileSync(subFile, 'utf8'));
      if (!parsed.text) throw new ValidationError('Sous-titres vides après nettoyage.');
      let thumbnail = null;
      let thumbnailWarning = '';
      if (includeThumbnail) {
        const image = produced.find((file) => ALLOWED_IMAGE_EXT.has(path.extname(file).toLowerCase()));
        if (!image) {
          thumbnailWarning = 'Miniature indisponible pour ce média.';
        } else {
          const size = fs.statSync(image).size;
          if (size > 0 && size <= MAX_THUMBNAIL_BYTES) {
            const ext = path.extname(image).toLowerCase().replace('.jpeg', '.jpg');
            const base = sanitizeFileName(`${metadata.title}-miniature`, 'miniature');
            const target = uniquePath(mediaDir, base, ext);
            fs.renameSync(image, target);
            thumbnail = {
              name: path.basename(target),
              relativePath: `${OUTPUT_FOLDER}/${path.basename(target)}`,
              path: target,
              bytes: size,
              format: ext.slice(1),
            };
          } else {
            thumbnailWarning = 'Miniature ignorée : taille maximale dépassée.';
          }
        }
      }
      const title = metadata.title;
      const baseName = sanitizeFileName(title, 'sous-titres');
      const mdTarget = uniquePath(mediaDir, `${baseName}-sous-titres`, '.md');
      const mdName = path.basename(mdTarget);
      const dateIso = new Date().toISOString();
      const typeLabel = auto ? 'automatiques' : 'manuels';
      const headerLines = [
        '---',
        'tags: [nexus, source, media, sous-titres]',
        `created: ${dateIso}`,
        `source: ${url}`,
        `langue: ${lang}`,
        `sous-titres: ${auto ? 'automatiques' : 'manuels'}`,
        '---',
        '',
        `# ${title}`,
        '',
        `- URL : ${url}`,
        `- Date : ${dateIso}`,
        `- Langue : ${lang} (${typeLabel})`,
        `- Source : ${metadata.uploader || metadata.channel || 'inconnue'}${metadata.durationSeconds ? ` · ${metadata.durationSeconds} s` : ''}`,
      ];
      if (thumbnail) headerLines.push(`- Miniature : ![Miniature](${thumbnail.name})`);
      headerLines.push('', '## Texte', '', parsed.text, '');
      if (parsed.truncated) headerLines.push('', '> Texte tronqué à la taille maximale de la note.', '');
      const markdown = headerLines.join('\n');
      fs.writeFileSync(mdTarget, markdown, 'utf8');
      const brainBody = [
        `- URL : ${url}`,
        `- Date : ${dateIso}`,
        `- Langue : ${lang} (${typeLabel})`,
        `- Source : ${metadata.uploader || metadata.channel || 'inconnue'}`,
        ...(thumbnail ? [`- Miniature : ${thumbnail.relativePath}`] : []),
        '',
        '## Texte',
        '',
        parsed.text,
      ].join('\n').slice(0, MAX_BRAIN_CHARS);
      let brain = { written: false, reason: 'disabled' };
      if (typeof options.onSubtitleNote === 'function') {
        brain = await options.onSubtitleNote({
          title,
          url,
          date: dateIso,
          lang,
          auto,
          uploader: metadata.uploader || metadata.channel || '',
          content: brainBody,
          thumbnail,
          markdown,
          relativePath: `${OUTPUT_FOLDER}/${mdName}`,
        });
      }
      return {
        ok: true,
        url,
        title,
        uploader: metadata.uploader || metadata.channel || '',
        durationSeconds: metadata.durationSeconds || 0,
        language: lang,
        auto,
        typeLabel,
        relativePath: `${OUTPUT_FOLDER}/${mdName}`,
        path: mdTarget,
        name: mdName,
        bytes: Buffer.byteLength(markdown, 'utf8'),
        chars: parsed.text.length,
        truncated: parsed.truncated,
        textPreview: parsed.text.slice(0, 600),
        thumbnail,
        thumbnailWarning,
        brain,
      };
    } finally {
      try {
        fs.rmSync(staging, { recursive: true, force: true });
      } catch {
        // Nettoyage silencieux du dossier temporaire.
      }
    }
  }

  return { status, inspect, previewPlaylist, download, downloadSubtitles };
}

module.exports = {
  AUDIO_FORMATS,
  MAX_DURATION_SECONDS,
  MAX_MEDIA_BYTES,
  MAX_PLAYLIST_ENTRIES,
  MAX_PLAYLIST_SELECT,
  MAX_THUMBNAIL_BYTES,
  OUTPUT_FOLDER,
  QUALITIES,
  TIMEOUTS,
  assertSafeArgs,
  baseArgs,
  cleanLine,
  createYtdlp,
  defaultRun,
  ffmpegStatus,
  normalizeAudioFormat,
  normalizePlaylistItems,
  normalizeQuality,
  normalizeSubtitleLang,
  resolveYtdlpBinary,
  sanitizeFileName,
  subtitleToText,
  validateMediaUrl,
  ytdlpVersion,
};
