'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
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

module.exports = {
  OUTPUT_FOLDER,
  MAX_URL_CHARS,
  MAX_CAPTURE_BYTES,
  MAX_INSPECT_BYTES,
  MAX_DURATION_SECONDS,
  MAX_MEDIA_BYTES,
  MAX_THUMBNAIL_BYTES,
  MAX_PLAYLIST_ENTRIES,
  MAX_PLAYLIST_SELECT,
  MAX_SUBTITLE_CHARS,
  MAX_BRAIN_CHARS,
  TIMEOUTS,
  QUALITIES,
  AUDIO_FORMATS,
  ALLOWED_IMAGE_EXT,
  ALLOWED_SUB_EXT,
  FORBIDDEN_FLAGS,
  cleanControl,
  hasControlChar,
  cleanLine,
  sanitizeFileName,
  uniquePath,
  isFile,
  resolveOnPath,
  resolveExecutable,
  resolveYtdlpBinary,
  runVersion,
  ytdlpVersion,
  ffmpegStatus,
};
