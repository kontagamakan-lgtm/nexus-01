/**
 * Snow Shot (optionnel, externe) : capture directe vers le dossier autorisé,
 * OCR local Tesseract, et OCR local Snow Shot en complément manuel.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');
const { AppError, ValidationError } = require('./errors.cjs');
const { requiredRoot, resolveInside } = require('./paths.cjs');
const policy = require('./mcp-policy.cjs');
const media = require('./mcp-media.cjs');
const { parseJsonLoose } = require('./mcp.cjs');
const defaultOcr = require('./ocr.cjs');
const defaultAudit = require('./audit.cjs');

const TARGETS = ['current_monitor', 'focused_window'];
const KINDS = ['text', 'markdown', 'html', 'qr', 'table'];
const MAX_OCR_CHARS = 30000;

function stamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
}

function unwrap(parsed) {
  if (!parsed || typeof parsed !== 'object') return { envelope: null, result: null };
  if (parsed.result && typeof parsed.result === 'object' && !Array.isArray(parsed.result)) {
    return { envelope: parsed, result: parsed.result };
  }
  return { envelope: parsed, result: parsed };
}

function recognitionText(value, kind) {
  let data = value;
  if (data && typeof data === 'object' && data.result && typeof data.result === 'object' && data.text === undefined && data[kind] === undefined) {
    data = data.result;
  }
  if (typeof data === 'string') return data.trim();
  if (!data || typeof data !== 'object') return '';
  if (typeof data.text === 'string' && data.text) return data.text;
  if (typeof data[kind] === 'string' && data[kind]) return data[kind];
  if (Array.isArray(data.contents)) return data.contents.map((item) => String(item ?? '')).join('\n');
  if (Array.isArray(data.cells)) {
    return data.cells.map((cell) => String(cell?.text ?? '')).filter(Boolean).join('\n');
  }
  if (typeof data.result === 'string') return data.result;
  return '';
}

function sha256File(filePath) {
  return crypto.createHash('sha256').update(fs.readFileSync(filePath)).digest('hex');
}

function createSnowShot(options = {}) {
  const getSettings = typeof options.getSettings === 'function' ? options.getSettings : () => options.settings || {};
  const getMcp = typeof options.getMcp === 'function' ? options.getMcp : () => options.mcp || null;
  const ocr = options.ocr || defaultOcr;
  const audit = options.audit || defaultAudit;
  const dataDir = options.dataDir || '';

  function snowServer(settings) {
    const list = parseServersSafe(settings);
    return list.find((server) => server && server.enabled !== false && policy.isSnowShotServer(server)) || null;
  }

  function parseServersSafe(settings) {
    const raw = settings?.mcpServers;
    if (Array.isArray(raw)) return raw;
    if (typeof raw !== 'string' || !raw.trim()) return [];
    try {
      const list = JSON.parse(raw);
      return Array.isArray(list) ? list : [];
    } catch {
      return [];
    }
  }

  async function callSnow(settings, tool, args) {
    const mcp = getMcp();
    if (!mcp || typeof mcp.callTool !== 'function') throw new ValidationError('Client MCP indisponible.');
    const server = snowServer(settings);
    if (!server) throw new ValidationError('Snow Shot n’est pas configuré dans Serveurs MCP externes.');
    return mcp.callTool(settings, { server: server.name, tool, arguments: args });
  }

  function parseResponse(response, label) {
    if (response?.isError) {
      throw new AppError('MCP', `Snow Shot : ${String(response?.text || label || 'opération impossible').slice(0, 300)}`);
    }
    const parsed = parseJsonLoose(response?.text || '');
    if (!parsed || typeof parsed !== 'object') throw new ValidationError(`Réponse Snow Shot illisible (${label || 'outil'}).`);
    return unwrap(parsed);
  }

  async function cancelJob(settings, jobId) {
    if (!jobId) return;
    await callSnow(settings, 'snow_shot_job_cancel', { job_id: jobId }).catch(() => null);
  }

  async function waitJob(settings, initialJob, timeoutMs) {
    let job = initialJob;
    const deadline = Date.now() + timeoutMs;
    while (job && (job.status === 'running' || job.status === 'queued' || job.status === 'pending')) {
      if (Date.now() > deadline) {
        await cancelJob(settings, job.job_id);
        throw new ValidationError('OCR Snow Shot : délai dépassé.');
      }
      const wait = Math.min(1000, Math.max(100, Number(job.poll_interval_ms) || 250));
      await new Promise((resolve) => setTimeout(resolve, wait));
      const response = await callSnow(settings, 'snow_shot_job_get', { job_id: job.job_id });
      job = parseResponse(response, 'job_get').result;
    }
    if (!job || typeof job !== 'object') throw new ValidationError('OCR Snow Shot : résultat absent.');
    const status = String(job.status || 'completed').toLowerCase();
    if (!['completed', 'succeeded', 'success'].includes(status)) {
      throw new ValidationError(`OCR Snow Shot en échec (${status.slice(0, 40)}).`);
    }
    return job;
  }

  function auditEvent(type, payload) {
    try {
      audit.logEvent(dataDir, type, payload);
    } catch {
      // Journal d'audit indisponible : ne pas masquer le résultat.
    }
  }

  async function capture(payload = {}) {
    const target = payload.target === undefined ? 'current_monitor' : String(payload.target);
    if (!TARGETS.includes(target)) throw new ValidationError('Cible de capture Snow Shot invalide.');
    const settings = getSettings();
    let relativePath = '';
    let filePath = '';
    let sha256 = '';
    try {
      const root = requiredRoot(settings);
      const dir = resolveInside(root, media.CAPTURE_FOLDER, { mustExist: false });
      fs.mkdirSync(dir, { recursive: true });
      const name = `snow-shot-${target === 'focused_window' ? 'fenetre' : 'ecran'}-${stamp()}-${crypto.randomBytes(2).toString('hex')}.png`;
      relativePath = `${media.CAPTURE_FOLDER}/${name}`;
      filePath = resolveInside(root, relativePath, { mustExist: false });
      const response = await callSnow(settings, 'snow_shot_screenshot_direct_capture', {
        target,
        output: 'save',
        path: filePath,
        format: 'png',
        automatic_path: false,
      });
      if (response?.isError) {
        throw new ValidationError(`Snow Shot : ${String(response.text || 'capture impossible').slice(0, 300)}`);
      }
      if (!fs.existsSync(filePath)) throw new ValidationError('Snow Shot n’a pas enregistré la capture.');
      const stat = fs.statSync(filePath);
      if (!stat.isFile() || stat.size <= 0) throw new ValidationError('Capture Snow Shot vide ou invalide.');
      if (stat.size > media.MAX_IMAGE_BYTES) {
        try {
          fs.rmSync(filePath, { force: true });
        } catch {
          // Nettoyage silencieux.
        }
        throw new ValidationError('Capture Snow Shot trop volumineuse (16 Mo maximum).');
      }
      sha256 = sha256File(filePath);
      let text = '';
      let chars = 0;
      let truncated = false;
      let ocrAvailable = false;
      let hint = '';
      let ocrState = { available: false, hint: 'Tesseract OCR indisponible : capture enregistrée sans OCR.' };
      try {
        ocrState = ocr.status();
      } catch {
        // Statut OCR incertain.
      }
      if (ocrState?.available) {
        ocrAvailable = true;
        try {
          const recognized = await ocr.image(filePath, {});
          text = String(recognized?.text || '');
          chars = Number(recognized?.chars ?? text.length);
          truncated = Boolean(recognized?.truncated);
        } catch (err) {
          hint = String(err?.message || 'OCR en échec.').slice(0, 200);
        }
      } else {
        hint = String(ocrState?.hint || 'Tesseract OCR indisponible : capture enregistrée sans OCR.').slice(0, 240);
      }
      auditEvent('snow_shot_capture', {
        ok: true,
        target,
        path: relativePath,
        bytes: stat.size,
        sha256,
        ocrChars: chars,
      });
      return {
        ok: true,
        target,
        path: filePath,
        relativePath,
        bytes: stat.size,
        sha256,
        ocrAvailable,
        text,
        chars,
        truncated,
        hint,
      };
    } catch (err) {
      auditEvent('snow_shot_capture', {
        ok: false,
        target,
        path: relativePath,
        error: String(err?.message || 'Erreur').slice(0, 240),
      });
      throw err;
    }
  }

  async function ocrImage(payload = {}) {
    const requestedKind = payload.kind === undefined ? 'text' : String(payload.kind);
    if (!KINDS.includes(requestedKind)) throw new ValidationError('Type d’OCR Snow Shot invalide.');
    const kind = requestedKind;
    const settings = getSettings();
    const root = requiredRoot(settings);
    const rawPath = typeof payload.path === 'string' ? payload.path.trim() : '';
    if (!rawPath) throw new ValidationError('Indiquez le chemin d’une image dans le dossier autorisé.');
    const target = resolveInside(root, rawPath, { mustExist: true });
    const stat = fs.statSync(target);
    if (!stat.isFile()) throw new ValidationError('Le chemin OCR Snow Shot n’est pas un fichier.');
    const relativePath = path.relative(root, target).split(path.sep).join('/');
    let documentId = '';
    let revision = 0;
    try {
      const opened = parseResponse(await callSnow(settings, 'snow_shot_document_open', { path: target }), 'document_open');
      documentId = String(opened.result?.document_id || opened.result?.documentId || '');
      revision = Number(opened.envelope?.revision ?? opened.result?.revision ?? 0);
      if (!documentId) throw new ValidationError('Snow Shot n’a pas ouvert le document.');
      if (!Number.isFinite(revision)) revision = 0;
      const started = parseResponse(
        await callSnow(settings, 'snow_shot_document_recognize', {
          document_id: documentId,
          expected_revision: revision,
          kind,
        }),
        'document_recognize',
      );
      let job = started.result;
      if (job?.job_id) job = await waitJob(settings, job, Number(options.timeoutMs) || 90000);
      const exported = parseResponse(
        await callSnow(settings, 'snow_shot_document_export_recognition', {
          document_id: documentId,
          expected_revision: revision,
          format: kind,
          output: 'return',
        }),
        'document_export_recognition',
      );
      const rawText = recognitionText(exported.result, kind).replace(/\r/g, '').trim();
      const truncated = rawText.length > MAX_OCR_CHARS;
      const text = truncated ? rawText.slice(0, MAX_OCR_CHARS) : rawText;
      auditEvent('snow_shot_ocr', {
        ok: true,
        path: relativePath,
        kind,
        chars: text.length,
      });
      return {
        path: target,
        relativePath,
        kind,
        engine: 'snow-shot',
        text,
        chars: text.length,
        truncated,
      };
    } catch (err) {
      auditEvent('snow_shot_ocr', {
        ok: false,
        path: relativePath,
        kind,
        error: String(err?.message || 'Erreur').slice(0, 240),
      });
      throw err;
    } finally {
      if (documentId) {
        await callSnow(settings, 'snow_shot_document_close', {
          document_id: documentId,
          expected_revision: revision,
        }).catch(() => null);
      }
    }
  }

  return { capture, ocrImage };
}

module.exports = { createSnowShot, TARGETS, KINDS };
