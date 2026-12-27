/**
 * Hex (optionnel, externe) : détection, lecture des réunions, transcription audio,
 * dictée par CLI, vocabulaire .hexwords, historique et captures .hexannotation.
 * Aucune installation, mise à jour, suppression ou synchronisation automatique.
 */
const { spawn, spawnSync } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { AppError, ValidationError } = require('./errors.cjs');
const { requiredRoot, resolveInside } = require('./paths.cjs');
const defaultAudit = require('./audit.cjs');
const defaultOcr = require('./ocr.cjs');
const defaultDocIndex = require('./doc-index.cjs');
const defaultMemory = require('./memory.cjs');
const { createHexLibrary } = require('./hex-library.cjs');

const ABSENT_MESSAGE =
  'Hex est absent ou introuvable dans PATH. Installez Hex depuis l’assistant de premier démarrage, ajoutez-le au PATH ou définissez NEXUS_HEX, puis relancez NEXUS-01.';
const MODEL_MESSAGE =
  'Modèle Hex manquant : ouvrez Hex, installez un modèle local, puis relancez la vérification du statut. NEXUS-01 ne télécharge rien.';
const AUDIO_EXTENSIONS = new Set([
  '.wav', '.aiff', '.aif', '.caf', '.flac', '.mp3',
  '.ogg', '.oga', '.webm', '.mkv', '.mp4', '.m4a', '.mov',
]);
const MAX_STDERR = 40000;
const MAX_AUDIO_BYTES = 200 * 1024 * 1024;
const MAX_DOC_BYTES = 2 * 1024 * 1024;
const MAX_TRANSCRIPT_CHARS = 300000;
const MAX_SUBTITLE_BYTES = 4 * 1024 * 1024;
const MAX_GLOSSARY_TERMS = 200;
const TRANSCRIBE_TIMEOUT_MS = 600000;
const HEX_READONLY_TOOLS = Object.freeze([
  'list_meetings',
  'search_transcripts',
  'get_transcript',
  'get_meeting_notes',
  'get_chapters',
]);

function stamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
}

function cleanLine(value, max) {
  return String(value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function cleanText(value, max) {
  return String(value ?? '').replace(/\r\n?/g, '\n').trim().slice(0, max);
}

function slug(value, fallback = 'hex') {
  const text = String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
  return text || fallback;
}

function shortHash(value) {
  return crypto.createHash('sha1').update(String(value)).digest('hex').slice(0, 12);
}

function formatClock(ms) {
  const total = Math.max(0, Math.floor((Number(ms) || 0) / 1000));
  const hours = Math.floor(total / 3600);
  const minutes = Math.floor((total % 3600) / 60);
  const seconds = total % 60;
  return [hours, minutes, seconds].map((n) => String(n).padStart(2, '0')).join(':');
}

function formatDateMs(ms) {
  const value = Number(ms);
  if (!Number.isFinite(value) || value <= 0) return '';
  try {
    return new Date(value).toISOString();
  } catch {
    return '';
  }
}

function relPath(root, target) {
  return path.relative(root, target).split(path.sep).join('/');
}

function locateHex(env = process.env, platform = process.platform) {
  const override = String(env?.NEXUS_HEX || '').trim();
  if (override) {
    try {
      if (fs.statSync(override).isFile()) return override;
    } catch {
      // Continue avec les emplacements standards.
    }
  }
  if (platform === 'win32' && env?.APPDATA) {
    const known = path.join(String(env.APPDATA), 'hex', 'bin', 'hex.com');
    try {
      if (fs.statSync(known).isFile()) return known;
    } catch {
      // Continue avec PATH.
    }
  }
  try {
    const tool = platform === 'win32' ? 'where' : 'which';
    const result = spawnSync(tool, ['hex'], {
      encoding: 'utf8',
      timeout: 3000,
      windowsHide: true,
    });
    if (result.status === 0) {
      const first = String(result.stdout || '').split(/\r?\n/).map((line) => line.trim()).find(Boolean);
      if (first) return first;
    }
  } catch {
    // Recherche silencieuse.
  }
  return '';
}

function validateMeetingId(value) {
  const id = cleanLine(value, 160);
  if (!id || !/^[A-Za-z0-9][A-Za-z0-9._:-]{0,159}$/.test(id)) {
    throw new ValidationError('Identifiant de réunion Hex invalide.');
  }
  return id;
}

function createHex(options = {}) {
  const getSettings = typeof options.getSettings === 'function' ? options.getSettings : () => options.settings || {};
  const audit = options.audit || defaultAudit;
  const ocr = options.ocr || defaultOcr;
  const docIndex = options.docIndex || defaultDocIndex;
  const memory = options.memory || defaultMemory;
  const runOverride = typeof options.run === 'function' ? options.run : null;
  const binaryOverride = options.binary !== undefined ? String(options.binary || '') : null;
  const env = options.env || process.env;
  const platform = options.platform || process.platform;
  const dataDir = options.dataDir || '';
  const appVersion = String(options.appVersion || '1.2.1');

  function locate() {
    return binaryOverride !== null ? binaryOverride : locateHex(env, platform);
  }

  function absent() {
    return new AppError('HEX_UNAVAILABLE', ABSENT_MESSAGE);
  }

  function auditEvent(type, payload) {
    try {
      audit.logEvent(dataDir, type, payload);
    } catch {
      // Journal d'audit indisponible : ne pas masquer le résultat.
    }
  }

  function runCli(args, opts = {}) {
    const timeoutMs = Math.max(1000, Number(opts.timeoutMs) || 15000);
    const maxChars = Math.max(200, Number(opts.maxChars) || 1024 * 1024);
    const binary = locate();
    if (!binary) return Promise.reject(absent());
    if (runOverride) {
      return Promise.resolve()
        .then(() => runOverride(args, { binary, timeoutMs, maxChars }))
        .then((result) => ({
          code: typeof result?.code === 'number' ? result.code : 0,
          stdout: String(result?.stdout || ''),
          stderr: String(result?.stderr || ''),
          truncated: Boolean(result?.truncated),
        }));
    }
    return new Promise((resolve, reject) => {
      let child;
      try {
        child = spawn(binary, args, { windowsHide: true, shell: false });
      } catch (err) {
        reject(err?.code === 'ENOENT' ? absent() : new AppError('HEX_ERROR', `Hex : ${cleanLine(err?.message, 200)}`));
        return;
      }
      let stdout = '';
      let stderr = '';
      let settled = false;
      let truncated = false;
      const timer = setTimeout(() => {
        if (settled) return;
        settled = true;
        try {
          child.kill();
        } catch {
          // Déjà arrêté.
        }
        reject(new AppError('HEX_TIMEOUT', `Hex n’a pas répondu en ${Math.round(timeoutMs / 1000)} s.`));
      }, timeoutMs);
      child.stdout?.on('data', (chunk) => {
        if (stdout.length >= maxChars) {
          truncated = true;
          return;
        }
        stdout += String(chunk);
        if (stdout.length > maxChars) {
          stdout = stdout.slice(0, maxChars);
          truncated = true;
        }
      });
      child.stderr?.on('data', (chunk) => {
        if (stderr.length < MAX_STDERR) stderr = (stderr + String(chunk)).slice(0, MAX_STDERR);
      });
      child.on('error', (err) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        reject(err?.code === 'ENOENT' ? absent() : new AppError('HEX_ERROR', `Hex : ${cleanLine(err?.message, 200)}`));
      });
      child.on('close', (code) => {
        if (settled) return;
        settled = true;
        clearTimeout(timer);
        resolve({ code: typeof code === 'number' ? code : 1, stdout, stderr, truncated });
      });
    });
  }

  function isModelError(text) {
    return /model[-_ ]?unavailable|model[-_ ]?missing|mod[eè]le.{0,40}(absent|manquant|indisponible|introuvable)/i.test(String(text || ''));
  }

  function cliError(result, fallback) {
    const detail = cleanLine([result?.stderr, result?.stdout].filter(Boolean).join(' '), 240);
    if (isModelError(detail)) return new AppError('HEX_MODEL_MISSING', MODEL_MESSAGE);
    return new AppError('HEX_ERROR', detail ? `${fallback} : ${detail}` : fallback);
  }

  function parseJsonResult(result, label) {
    if (result?.truncated) throw new ValidationError(`Réponse Hex trop volumineuse (${label}).`);
    try {
      const parsed = JSON.parse(String(result?.stdout || '').trim() || 'null');
      if (!parsed || typeof parsed !== 'object') throw new Error('objet attendu');
      return parsed;
    } catch {
      throw new AppError('HEX_ERROR', `Réponse Hex illisible (${label}).`);
    }
  }

  async function readJson(args, label, opts) {
    const result = await runCli(args, opts);
    if (result.code !== 0) throw cliError(result, `${label} impossible`);
    return parseJsonResult(result, label);
  }

  function indexFolder(settings, folder) {
    try {
      const stats = docIndex.build(dataDir, settings, folder);
      return { stats, warning: '' };
    } catch (err) {
      return { stats: null, warning: `Index non construit : ${cleanLine(err?.message, 160)}` };
    }
  }

  async function rememberNote(settings, input) {
    if (typeof memory.rememberKnowledge !== 'function') return { written: false, reason: 'unavailable' };
    try {
      const result = await memory.rememberKnowledge(settings, input);
      return result || { written: false };
    } catch (err) {
      return { written: false, reason: cleanLine(err?.message, 120) };
    }
  }

  function safeModel(value) {
    if (!value || typeof value !== 'object') return null;
    return {
      id: cleanLine(value.id, 80),
      name: cleanLine(value.name, 120),
      installed: value.installed === true,
    };
  }

  function safeMeeting(value) {
    if (!value || typeof value !== 'object') return null;
    const meeting = value.meeting && typeof value.meeting === 'object' ? value.meeting : value;
    return {
      state: cleanLine(meeting.state, 40),
      id: cleanLine(meeting.id, 120),
      title: cleanLine(meeting.title, 160),
      elapsedSeconds: Number.isFinite(Number(meeting.elapsed_seconds ?? meeting.elapsedSeconds))
        ? Math.max(0, Number(meeting.elapsed_seconds ?? meeting.elapsedSeconds))
        : 0,
    };
  }

  function absentStatus() {
    return {
      installed: false,
      ready: false,
      running: false,
      state: 'absent',
      label: 'Hex absent',
      version: '',
      binary: '',
      model: null,
      meeting: null,
      readOnly: true,
      meetingControl: false,
      message: ABSENT_MESSAGE,
    };
  }

  async function status() {
    const binary = locate();
    if (!binary) return absentStatus();
    let version = '';
    let versionError = '';
    try {
      const versionResult = await runCli(['--version'], { timeoutMs: 5000, maxChars: 400 });
      if (versionResult.code === 0) version = cleanLine(versionResult.stdout, 80);
      else versionError = cleanLine(versionResult.stderr || versionResult.stdout, 160);
    } catch (err) {
      if (err?.code === 'HEX_UNAVAILABLE') return absentStatus();
      versionError = cleanLine(err?.message, 160);
    }
    let payload = null;
    let statusError = '';
    let running = false;
    try {
      const result = await runCli(['status', '--json'], { timeoutMs: 9000, maxChars: 512 * 1024 });
      if (result.code === 0) {
        running = true;
        try {
          payload = parseJsonResult(result, 'statut');
        } catch (err) {
          statusError = cleanLine(err?.message, 160);
        }
      } else {
        statusError = cleanLine(result.stderr || result.stdout, 160) || (result.code === 3 ? 'Application Hex arrêtée.' : 'Statut Hex indisponible.');
      }
    } catch (err) {
      if (err?.code === 'HEX_UNAVAILABLE') return { ...absentStatus(), binary };
      statusError = cleanLine(err?.message, 160);
    }
    const model = running && payload ? safeModel(payload.model) : null;
    const hasModel = Boolean(model && model.installed !== false && (model.id || model.name));
    let state = 'stopped';
    let label = 'Hex installé, application arrêtée';
    let ready = false;
    if (running) {
      if (hasModel) {
        state = 'ready';
        label = 'Hex prêt';
        ready = true;
      } else {
        state = 'model_missing';
        label = 'Modèle Hex manquant';
      }
    } else if (!version && versionError) {
      state = 'error';
      label = 'Hex indisponible';
    }
    return {
      installed: true,
      ready,
      running,
      state,
      label,
      version: version || cleanLine(payload?.app_version, 80),
      binary,
      model,
      meeting: running && payload ? safeMeeting(payload.meeting) : null,
      readOnly: true,
      meetingControl: false,
      message: ready
        ? 'Lecture seule : NEXUS-01 ne démarre ni n’arrête l’enregistrement Hex.'
        : statusError || versionError || (running ? 'Installez un modèle local dans Hex.' : 'Ouvrez Hex pour activer le statut.'),
    };
  }

  async function diagnostic() {
    const current = await status();
    const lines = [
      'Diagnostic Hex (lecture seule)',
      `Statut : ${current.label}`,
      `Version : ${current.version || 'inconnue'}`,
      `Binaire : ${current.binary || 'introuvable'}`,
      `Modèle : ${current.model?.name || current.model?.id || 'non mesuré'}`,
      `Réunion : ${current.meeting?.state || 'non mesurée'}`,
      `Message : ${current.message || 'aucun'}`,
    ];
    return { ...current, text: lines.join('\n') };
  }

  async function listMeetings() {
    const data = await readJson(['meetings', 'list', '--json'], 'liste des réunions Hex', {
      timeoutMs: 20000,
      maxChars: 2 * 1024 * 1024,
    });
    const rows = Array.isArray(data.meetings) ? data.meetings : [];
    const meetings = rows.slice(0, 200).map((row) => ({
      id: cleanLine(row?.id, 160),
      title: cleanLine(row?.title, 200) || 'Réunion sans titre',
      timestampMs: Number(row?.timestamp_ms ?? row?.timestampMs) || 0,
      durationMs: Number(row?.duration_ms ?? row?.durationMs) || 0,
      application: cleanLine(row?.application, 120),
      status: cleanLine(row?.status, 40),
      inProgress: row?.in_progress === true || row?.inProgress === true,
      transcriptSource: cleanLine(row?.transcript_source ?? row?.transcriptSource, 60),
      warnings: Array.isArray(row?.warnings) ? row.warnings.slice(0, 10).map((w) => cleanLine(w, 200)) : [],
    })).filter((row) => row.id);
    return {
      version: Number(data.version) || 0,
      meetings,
      total: rows.length,
      skipped: Number(data.skipped) || 0,
      truncated: Boolean(data.truncated) || rows.length > 200,
    };
  }

  async function showMeeting(id) {
    const result = await runCli(['meetings', 'show', id, '--json'], {
      timeoutMs: 30000,
      maxChars: 4 * 1024 * 1024,
    });
    if (result.code !== 0) throw cliError(result, 'Lecture de la réunion Hex impossible');
    return parseJsonResult(result, 'réunion Hex');
  }

  function meetingMarkdown(data, requestedId) {
    const meta = data.meeting && typeof data.meeting === 'object' ? data.meeting : {};
    const title = cleanLine(meta.title || `Réunion Hex ${requestedId}`, 200) || 'Réunion Hex';
    const lines = [`# ${title}`, ''];
    lines.push(`- Identifiant Hex : ${cleanLine(meta.id || requestedId, 160)}`);
    const timestamp = formatDateMs(meta.timestamp_ms ?? meta.timestampMs);
    if (timestamp) lines.push(`- Date : ${timestamp}`);
    const duration = Number(meta.duration_ms ?? meta.durationMs);
    if (Number.isFinite(duration) && duration > 0) lines.push(`- Durée : ${formatClock(duration)}`);
    if (meta.application) lines.push(`- Application : ${cleanLine(meta.application, 120)}`);
    if (meta.status) lines.push(`- Statut : ${cleanLine(meta.status, 40)}`);
    lines.push('- Source : import manuel Hex, lecture seule.', '');
    toMarkdownSections(data, lines);
    return { title, body: lines.join('\n') };
  }

  function addDataSections(data, lines) {
    let truncated = false;
    const notes = data.notes && typeof data.notes === 'object' ? data.notes : null;
    if (notes && (notes.title || notes.summary)) {
      lines.push('## Notes Hex', '');
      if (notes.title) lines.push(`### ${cleanLine(notes.title, 200)}`, '');
      if (notes.summary) {
        const summary = cleanText(notes.summary, 120000);
        lines.push(summary, '');
        if (String(notes.summary).length > summary.length) truncated = true;
      }
    }
    const chapters = Array.isArray(data.chapters) ? data.chapters : [];
    if (chapters.length > 0) {
      lines.push('## Chapitres', '');
      chapters.slice(0, 400).forEach((chapter) => {
        const start = formatClock(chapter?.start_ms ?? chapter?.startMs);
        const end = formatClock(chapter?.end_ms ?? chapter?.endMs);
        const heading = cleanLine(chapter?.title || `Chapitre ${chapter?.number ?? ''}`, 200);
        lines.push(`- ${start} à ${end} : ${heading}${chapter?.summary ? ` : ${cleanLine(chapter.summary, 400)}` : ''}`);
      });
      if (chapters.length > 400) truncated = true;
      lines.push('');
    }
    const entries = Array.isArray(data.entries) ? data.entries : [];
    if (entries.length > 0) {
      lines.push('## Transcription', '');
      let chars = 0;
      entries.slice(0, 6000).forEach((entry) => {
        if (chars >= 700000) {
          truncated = true;
          return;
        }
        const text = cleanLine(entry?.text, 4000);
        if (!text) return;
        const start = formatClock(entry?.start_ms ?? entry?.startMs);
        const end = formatClock(entry?.end_ms ?? entry?.endMs);
        const source = entry?.source === 'system' ? 'système' : entry?.source === 'microphone' ? 'micro' : cleanLine(entry?.source, 30) || 'source';
        const speaker = entry?.speaker ? ` · ${cleanLine(entry.speaker, 80)}` : '';
        lines.push(`- [${start} à ${end}] ${source}${speaker} : ${text}`);
        chars += text.length;
      });
      if (entries.length > 6000) truncated = true;
      lines.push('');
    }
    if (data.tags && Array.isArray(data.tags) && data.tags.length > 0) {
      lines.push(`Tags Hex : ${data.tags.slice(0, 30).map((tag) => `#${slug(tag, 'tag')}`).join(' ')}`, '');
    }
    return { truncated, entries: entries.length, chapters: chapters.length };
  }

  function toMarkdownSections(data, lines) {
    return addDataSections(data, lines);
  }

  async function importMeeting(payload = {}) {
    const id = validateMeetingId(payload.id);
    const settings = getSettings();
    const root = requiredRoot(settings);
    let relativePath = '';
    try {
      const data = await showMeeting(id);
      const built = meetingMarkdown(data, id);
      const folder = 'Hex/Reunions';
      const dir = resolveInside(root, folder, { mustExist: false });
      fs.mkdirSync(dir, { recursive: true });
      const filename = `reunion-${slug(id, 'reunion')}-${shortHash(id)}.md`;
      const target = resolveInside(root, `${folder}/${filename}`, { mustExist: false });
      relativePath = `${folder}/${filename}`;
      if (fs.existsSync(target)) {
        auditEvent('hex_meeting_import', { ok: true, id, relativePath, duplicate: true });
        return {
          imported: false,
          duplicate: true,
          id,
          title: built.title,
          path: target,
          relativePath,
          indexed: false,
          brain: null,
          warnings: ['Réunion déjà importée (même identifiant Hex).'],
        };
      }
      const meta = addDataSections(data, []);
      const body = `${built.body}\n`;
      const bytes = Buffer.byteLength(body, 'utf8');
      if (bytes > MAX_DOC_BYTES) {
        throw new ValidationError('Réunion Hex trop volumineuse (2 Mo maximum). Import refusé.');
      }
      fs.writeFileSync(target, body, 'utf8');
      const warnings = [];
      const indexed = indexFolder(settings, folder);
      if (indexed.warning) warnings.push(indexed.warning);
      const brain = await rememberNote(settings, {
        title: `Réunion Hex : ${built.title}`,
        body: `${built.body}\n\nIdentifiant Hex : ${id}\nPlage horaire et locuteurs : voir la transcription importée.`,
        tags: ['hex', 'reunion'],
        source: relativePath,
      });
      if (meta.truncated) warnings.push('Transcription tronquée dans la note (taille bornée).');
      auditEvent('hex_meeting_import', { ok: true, id, relativePath, duplicate: false, bytes, truncated: meta.truncated });
      return {
        imported: true,
        duplicate: false,
        id,
        title: built.title,
        path: target,
        relativePath,
        bytes,
        entries: meta.entries,
        chapters: meta.chapters,
        truncated: meta.truncated,
        indexed: Boolean(indexed.stats),
        index: indexed.stats || null,
        brain,
        warnings,
      };
    } catch (err) {
      auditEvent('hex_meeting_import', {
        ok: false,
        id,
        relativePath,
        error: cleanLine(err?.message, 240),
      });
      throw err;
    }
  }

  async function exportSubtitles(payload = {}) {
    const id = validateMeetingId(payload.id);
    const format = String(payload.format || 'srt').trim().toLowerCase();
    if (!['srt', 'vtt'].includes(format)) throw new ValidationError('Format de sous-titres invalide (srt ou vtt).');
    const settings = getSettings();
    const root = requiredRoot(settings);
    const result = await runCli(['meetings', 'show', id, format === 'vtt' ? '--vtt' : '--srt'], {
      timeoutMs: 30000,
      maxChars: MAX_SUBTITLE_BYTES,
    });
    if (result.truncated) throw new ValidationError('Sous-titres trop volumineux (4 Mo maximum).');
    if (result.code !== 0) throw cliError(result, 'Export des sous-titres Hex impossible');
    const text = String(result.stdout || '').replace(/\r\n/g, '\n').trim();
    if (!text) throw new ValidationError('Aucun sous-titre produit pour cette réunion.');
    const bytes = Buffer.byteLength(text, 'utf8');
    if (bytes > MAX_SUBTITLE_BYTES) throw new ValidationError('Sous-titres trop volumineux (4 Mo maximum).');
    let relativePath = '';
    try {
      const folder = 'Hex/Sous-titres';
      const dir = resolveInside(root, folder, { mustExist: false });
      fs.mkdirSync(dir, { recursive: true });
      const filename = `sous-titres-${slug(id, 'reunion')}-${shortHash(id)}.${format}`;
      relativePath = `${folder}/${filename}`;
      const target = resolveInside(root, relativePath, { mustExist: false });
      fs.writeFileSync(target, `${text}\n`, 'utf8');
      auditEvent('hex_subtitles_export', { ok: true, id, format, relativePath, bytes });
      return { ok: true, id, format, path: target, relativePath, bytes, chars: text.length };
    } catch (err) {
      auditEvent('hex_subtitles_export', {
        ok: false,
        id,
        format,
        relativePath,
        error: cleanLine(err?.message, 240),
      });
      throw err;
    }
  }

  async function transcribe(payload = {}) {
    const settings = getSettings();
    const root = requiredRoot(settings);
    const rawPath = typeof payload.path === 'string' ? payload.path.trim() : '';
    if (!rawPath) throw new ValidationError('Indiquez un fichier audio ou vidéo du dossier autorisé.');
    const file = resolveInside(root, rawPath, { mustExist: true });
    const stat = fs.statSync(file);
    if (!stat.isFile()) throw new ValidationError('Le chemin audio n’est pas un fichier.');
    const ext = path.extname(file).toLowerCase();
    if (!AUDIO_EXTENSIONS.has(ext)) {
      throw new ValidationError('Format audio ou vidéo non pris en charge (WAV, MP3, FLAC, Ogg, WebM, MP4, M4A, MOV…).');
    }
    if (stat.size <= 0) throw new ValidationError('Fichier audio vide.');
    if (stat.size > MAX_AUDIO_BYTES) throw new ValidationError('Fichier audio trop volumineux (200 Mo maximum).');
    const relativePath = relPath(root, file);
    const started = Date.now();
    try {
      const result = await runCli(['transcribe', file, '--json'], {
        timeoutMs: TRANSCRIBE_TIMEOUT_MS,
        maxChars: MAX_TRANSCRIPT_CHARS * 4 + 200000,
      });
      let parsed = null;
      try {
        if (!result.truncated) parsed = JSON.parse(String(result.stdout || '').trim() || 'null');
      } catch {
        parsed = null;
      }
      const statusText = String(parsed?.transcript?.status || parsed?.status || parsed?.error?.code || parsed?.error || '').toLowerCase();
      if (result.code === 4 || statusText === 'no-speech' || statusText === 'no_speech') {
        throw new ValidationError('Aucune parole détectée dans ce fichier. Vérifiez l’audio ou essayez un autre extrait.');
      }
      if (isModelError(statusText) || isModelError(result.stderr)) {
        throw new AppError('HEX_MODEL_MISSING', MODEL_MESSAGE);
      }
      if (result.code !== 0) throw cliError(result, 'Transcription Hex impossible');
      if (result.truncated) throw new ValidationError('Transcription trop volumineuse (sortie bornée).');
      if (!parsed || typeof parsed !== 'object') throw new AppError('HEX_ERROR', 'Réponse Hex illisible (transcription).');
      const transcript = parsed.transcript && typeof parsed.transcript === 'object' ? parsed.transcript : parsed;
      const rawText = String(transcript.text ?? parsed.text ?? '').replace(/\r\n?/g, '\n').trim();
      if (!rawText) throw new ValidationError('Aucune parole détectée dans ce fichier.');
      const truncated = rawText.length > MAX_TRANSCRIPT_CHARS;
      const text = truncated ? rawText.slice(0, MAX_TRANSCRIPT_CHARS) : rawText;
      const durationMs = Date.now() - started;
      auditEvent('hex_transcribe', {
        ok: true,
        path: relativePath,
        bytes: stat.size,
        chars: text.length,
        truncated,
        durationMs,
      });
      return {
        ok: true,
        path: file,
        relativePath,
        chars: text.length,
        truncated,
        text,
        durationMs,
      };
    } catch (err) {
      auditEvent('hex_transcribe', {
        ok: false,
        path: relativePath,
        bytes: stat.size,
        error: cleanLine(err?.message, 240),
      });
      throw err;
    }
  }

  async function saveTranscript(payload = {}) {
    const kind = payload.kind === 'dictee' ? 'dictee' : 'transcription';
    const rawText = String(payload.text || '').replace(/\r\n?/g, '\n').trim();
    if (!rawText) throw new ValidationError('Le texte à enregistrer est vide.');
    if (rawText.length > MAX_TRANSCRIPT_CHARS) {
      throw new ValidationError('Texte trop long (300000 caractères maximum).');
    }
    const name = cleanLine(payload.name, 120);
    const title = name || (kind === 'dictee' ? 'Dictée Hex' : 'Transcription Hex');
    const settings = getSettings();
    const root = requiredRoot(settings);
    let relativePath = '';
    try {
      const folder = kind === 'dictee' ? 'Hex/Dictees' : 'Hex/Transcriptions';
      const dir = resolveInside(root, folder, { mustExist: false });
      fs.mkdirSync(dir, { recursive: true });
      const filename = `${slug(title, kind === 'dictee' ? 'dictee' : 'transcription')}-${stamp()}-${crypto.randomBytes(2).toString('hex')}.md`;
      relativePath = `${folder}/${filename}`;
      const target = resolveInside(root, relativePath, { mustExist: false });
      const source = kind === 'dictee' ? 'Dictée Hex' : 'Transcription Hex';
      const body = [
        `# ${title}`,
        '',
        `- Source : ${source}`,
        `- Date : ${new Date().toISOString()}`,
        '',
        '## Texte',
        '',
        rawText,
        '',
      ].join('\n');
      const bytes = Buffer.byteLength(body, 'utf8');
      if (bytes > MAX_DOC_BYTES) throw new ValidationError('Note trop volumineuse (2 Mo maximum).');
      fs.writeFileSync(target, body, 'utf8');
      const warnings = [];
      const indexed = indexFolder(settings, folder);
      if (indexed.warning) warnings.push(indexed.warning);
      const brain = await rememberNote(settings, {
        title: `${source} : ${title}`,
        body: rawText,
        tags: kind === 'dictee' ? ['hex', 'dictee'] : ['hex', 'transcription'],
        source: relativePath,
      });
      auditEvent('hex_transcript_save', { ok: true, kind, relativePath, bytes, chars: rawText.length });
      return {
        ok: true,
        kind,
        title,
        path: target,
        relativePath,
        bytes,
        chars: rawText.length,
        indexed: Boolean(indexed.stats),
        index: indexed.stats || null,
        brain,
        warnings,
      };
    } catch (err) {
      auditEvent('hex_transcript_save', {
        ok: false,
        kind,
        relativePath,
        error: cleanLine(err?.message, 240),
      });
      throw err;
    }
  }

  async function dictationStart() {
    try {
      const result = await runCli(['dictation', 'start'], { timeoutMs: 15000, maxChars: 4000 });
      if (result.code !== 0) throw cliError(result, 'Démarrage de la dictée Hex impossible');
      auditEvent('hex_dictation_start', { ok: true });
      return { started: true, ok: true };
    } catch (err) {
      auditEvent('hex_dictation_start', { ok: false, error: cleanLine(err?.message, 240) });
      throw err;
    }
  }

  async function dictationStopPrint() {
    try {
      const result = await runCli(['dictation', 'stop', '--print'], { timeoutMs: 65000, maxChars: MAX_TRANSCRIPT_CHARS * 4 });
      if (result.code !== 0) throw cliError(result, 'Arrêt de la dictée Hex impossible');
      if (result.truncated) throw new ValidationError('Dictée trop volumineuse (sortie bornée).');
      const rawText = String(result.stdout || '').replace(/\r\n?/g, '\n').trim();
      const truncated = rawText.length > MAX_TRANSCRIPT_CHARS;
      const text = truncated ? rawText.slice(0, MAX_TRANSCRIPT_CHARS) : rawText;
      auditEvent('hex_dictation_stop', { ok: true, chars: text.length, truncated });
      return { ok: true, text, chars: text.length, truncated };
    } catch (err) {
      auditEvent('hex_dictation_stop', { ok: false, error: cleanLine(err?.message, 240) });
      throw err;
    }
  }

  function parseGlossary(raw) {
    const lines = String(raw || '').replace(/\r\n?/g, '\n').split('\n').map((line) => line.trim()).filter(Boolean);
    const seen = new Set();
    const vocabulary = [];
    for (const line of lines) {
      const parts = line.split('|').map((part) => part.trim());
      const term = cleanLine(parts[0], 80);
      if (!term) continue;
      const key = term.toLocaleLowerCase('fr-FR');
      if (seen.has(key)) continue;
      seen.add(key);
      const soundsLike = String(parts[1] || '')
        .split(',')
        .map((item) => cleanLine(item, 80))
        .filter(Boolean)
        .slice(0, 5);
      const entry = { term };
      if (soundsLike.length > 0) entry.soundsLike = soundsLike;
      vocabulary.push(entry);
      if (vocabulary.length >= MAX_GLOSSARY_TERMS) break;
    }
    return { vocabulary, skipped: Math.max(0, lines.length - vocabulary.length) };
  }

  async function exportVocabulary(payload = {}) {
    const settings = getSettings();
    const root = requiredRoot(settings);
    const raw = payload.glossary !== undefined ? payload.glossary : settings.hexGlossary;
    const parsed = parseGlossary(raw);
    if (parsed.vocabulary.length === 0) {
      throw new ValidationError('Le glossaire Hex est vide. Ajoutez au moins un terme, un par ligne.');
    }
    const manifest = {
      format: 'hex.words',
      version: 1,
      madeBy: { app: 'NEXUS-01', version: appVersion },
      vocabulary: parsed.vocabulary,
      replacements: [],
    };
    const body = `${JSON.stringify(manifest, null, 2)}\n`;
    const bytes = Buffer.byteLength(body, 'utf8');
    if (bytes > 1024 * 1024) throw new ValidationError('Fichier .hexwords trop volumineux (1 Mo maximum).');
    let relativePath = '';
    try {
      const dir = resolveInside(root, 'Hex', { mustExist: false });
      fs.mkdirSync(dir, { recursive: true });
      relativePath = 'Hex/vocabulaire.hexwords';
      const target = resolveInside(root, relativePath, { mustExist: false });
      fs.writeFileSync(target, body, 'utf8');
      auditEvent('hex_vocabulary_export', {
        ok: true,
        relativePath,
        terms: parsed.vocabulary.length,
        bytes,
      });
      return {
        ok: true,
        path: target,
        relativePath,
        format: 'hex.words',
        version: 1,
        terms: parsed.vocabulary.length,
        skipped: parsed.skipped,
        bytes,
        preview: parsed.vocabulary.slice(0, 12),
      };
    } catch (err) {
      auditEvent('hex_vocabulary_export', {
        ok: false,
        relativePath,
        error: cleanLine(err?.message, 240),
      });
      throw err;
    }
  }

  const library = createHexLibrary({
    getSettings,
    readJson,
    indexFolder,
    rememberNote,
    auditEvent,
    cleanLine,
    cleanText,
    slug,
    shortHash,
    formatDateMs,
    relPath,
    ocr,
  });

  return {
    status,
    diagnostic,
    listMeetings,
    importMeeting,
    exportSubtitles,
    transcribe,
    saveTranscript,
    dictationStart,
    dictationStopPrint,
    exportVocabulary,
    previewHistory: library.previewHistory,
    importHistory: library.importHistory,
    inspectAnnotation: library.inspectAnnotation,
    importAnnotation: library.importAnnotation,
  };
}

module.exports = {
  createHex,
  locateHex,
  HEX_READONLY_TOOLS,
  AUDIO_EXTENSIONS,
  ABSENT_MESSAGE,
  MODEL_MESSAGE,
};
