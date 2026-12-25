/**
 * Hex : historique de dictée et captures .hexannotation (imports humains,
 * lectures bornées et OCR NEXUS réutilisé). Aucune synchronisation automatique.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { requiredRoot, resolveInside } = require('./paths.cjs');

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.bmp', '.tif', '.tiff', '.webp', '.gif']);
const MAX_HISTORY_ENTRIES = 200;
const MAX_HISTORY_TEXT = 50000;
const MAX_ANNOTATION_MANIFEST = 64 * 1024 * 1024;
const MAX_ANNOTATION_TEXT = 4 * 1024 * 1024;
const MAX_ANNOTATION_IMAGES = 12;
const MAX_ANNOTATION_OCR = 60000;
const MAX_IMAGE_BYTES = 12 * 1024 * 1024;
const MAX_DOC_BYTES = 2 * 1024 * 1024;

function stamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
}

function createHexLibrary(deps = {}) {
  const {
    getSettings, readJson, indexFolder, rememberNote, auditEvent,
    cleanLine, cleanText, slug, shortHash, formatDateMs, relPath, ocr,
  } = deps;

  function historyArgs(payload = {}, fixedLimit) {
    const args = ['history', '--json'];
    const since = String(payload.since || '').trim();
    const until = String(payload.until || '').trim();
    const app = cleanLine(payload.app, 80);
    const datePattern = /^\d{4}-\d{2}-\d{2}(?:[T ]\d{2}:\d{2}(?::\d{2})?)?$/;
    if (since) {
      if (!datePattern.test(since)) throw new ValidationError('Date de début invalide (AAAA-MM-JJ).');
      args.push('--since', since);
    }
    if (until) {
      if (!datePattern.test(until)) throw new ValidationError('Date de fin invalide (AAAA-MM-JJ).');
      args.push('--until', until);
    }
    if (app) {
      if (app.startsWith('-')) throw new ValidationError('Nom d’application Hex invalide.');
      args.push('--app', app);
    }
    const requested = fixedLimit || Math.round(Number(payload.limit) || 50);
    const limit = Math.min(MAX_HISTORY_ENTRIES, Math.max(1, requested));
    args.push('--limit', String(limit));
    return { args, limit, since, until, app };
  }

  function historyEntry(row) {
    const text = String(row?.final_text ?? row?.finalText ?? '').replace(/\r\n?/g, '\n').trim();
    const truncated = text.length > MAX_HISTORY_TEXT;
    return {
      id: cleanLine(row?.id, 140),
      timestamp_ms: Number(row?.timestamp_ms ?? row?.timestampMs) || 0,
      application: cleanLine(row?.application, 120),
      mode: cleanLine(row?.mode, 40),
      kind: cleanLine(row?.kind, 40),
      final_text: truncated ? text.slice(0, MAX_HISTORY_TEXT) : text,
      truncated,
      recording: row?.recording === true,
    };
  }

  async function previewHistory(payload = {}) {
    const { args, since, until, app } = historyArgs(payload, 50);
    const data = await readJson(args, 'historique de dictée Hex', {
      timeoutMs: 20000,
      maxChars: 2 * 1024 * 1024,
    });
    const rows = Array.isArray(data.entries) ? data.entries : [];
    const entries = rows.slice(0, MAX_HISTORY_ENTRIES).map(historyEntry).filter((entry) => entry.id);
    const retentionRaw = data.retention === undefined || data.retention === null
      ? ''
      : typeof data.retention === 'object'
        ? JSON.stringify(data.retention)
        : String(data.retention);
    auditEvent('hex_history_preview', { since, until, app, count: entries.length });
    return {
      version: Number(data.version) || 0,
      retention: retentionRaw.slice(0, 200),
      entries,
      total: rows.length,
      truncated: Boolean(data.truncated) || rows.length > MAX_HISTORY_ENTRIES,
    };
  }

  async function importHistory(payload = {}) {
    const ids = Array.isArray(payload.ids)
      ? [...new Set(payload.ids.map((id) => cleanLine(id, 140)).filter(Boolean))].slice(0, 100)
      : [];
    if (ids.length === 0) throw new ValidationError('Sélectionnez au moins une dictée à importer.');
    const { args, since, until, app } = historyArgs(payload, MAX_HISTORY_ENTRIES);
    const settings = getSettings();
    const root = requiredRoot(settings);
    const data = await readJson(args, 'historique de dictée Hex', {
      timeoutMs: 20000,
      maxChars: 2 * 1024 * 1024,
    });
    const rows = (Array.isArray(data.entries) ? data.entries : [])
      .map(historyEntry)
      .filter((entry) => entry.id && ids.includes(entry.id));
    if (rows.length === 0) throw new ValidationError('Aucune dictée sélectionnée n’est disponible dans cet intervalle.');
    const folder = 'Hex/Historique';
    const dir = resolveInside(root, folder, { mustExist: false });
    fs.mkdirSync(dir, { recursive: true });
    const imported = [];
    const duplicates = [];
    const errors = [];
    const warnings = [];
    const savedById = new Map();
    try {
      for (const entry of rows) {
        const filename = `dictee-${shortHash(entry.id)}.md`;
        const relativePath = `${folder}/${filename}`;
        const target = resolveInside(root, relativePath, { mustExist: false });
        if (fs.existsSync(target)) {
          duplicates.push({ id: entry.id, relativePath });
          continue;
        }
        const date = formatDateMs(entry.timestamp_ms);
        const title = `Dictée Hex${date ? ` du ${date.slice(0, 16).replace('T', ' ')}` : ''}`;
        const body = [
          `# ${title}`,
          '',
          `- Identifiant Hex : ${entry.id}`,
          `- Date : ${date || 'inconnue'}`,
          `- Application : ${entry.application || 'inconnue'}`,
          `- Mode : ${entry.mode || 'inconnu'}`,
          `- Type : ${entry.kind || 'inconnu'}`,
          '- Source : import manuel de l’historique Hex.',
          '',
          '## Texte',
          '',
          entry.final_text || '(texte vide)',
          '',
        ].join('\n');
        const bytes = Buffer.byteLength(body, 'utf8');
        if (bytes > MAX_DOC_BYTES) {
          errors.push({ id: entry.id, error: 'Note trop volumineuse (2 Mo maximum).' });
          continue;
        }
        fs.writeFileSync(target, body, 'utf8');
        const row = {
          id: entry.id,
          title,
          relativePath,
          path: target,
          bytes,
          truncated: entry.truncated,
          brain: null,
        };
        imported.push(row);
        savedById.set(entry.id, { row, entry, title, body });
      }
      let indexStats = null;
      if (imported.length > 0) {
        const indexed = indexFolder(settings, folder);
        indexStats = indexed.stats;
        if (indexed.warning) warnings.push(indexed.warning);
        for (const saved of savedById.values()) {
          saved.row.brain = await rememberNote(settings, {
            title: saved.title,
            body: saved.entry.final_text || '',
            tags: ['hex', 'dictee', 'historique'],
            source: saved.row.relativePath,
          });
        }
      }
      if (rows.some((entry) => entry.truncated)) warnings.push('Certaines dictées ont été tronquées (taille bornée).');
      auditEvent('hex_history_import', {
        ok: true,
        since,
        until,
        app,
        imported: imported.length,
        duplicates: duplicates.length,
        errors: errors.length,
      });
      return {
        ok: true,
        imported,
        duplicates,
        errors,
        warnings,
        indexed: Boolean(indexStats),
        index: indexStats,
      };
    } catch (err) {
      auditEvent('hex_history_import', {
        ok: false,
        since,
        until,
        app,
        imported: imported.length,
        error: cleanLine(err?.message, 240),
      });
      throw err;
    }
  }

  function readTextBounded(file, maxBytes) {
    const stat = fs.statSync(file);
    if (stat.size > maxBytes) {
      const fd = fs.openSync(file, 'r');
      try {
        const buffer = Buffer.alloc(maxBytes);
        const read = fs.readSync(fd, buffer, 0, maxBytes, 0);
        return { text: buffer.subarray(0, read).toString('utf8'), truncated: true, bytes: stat.size };
      } finally {
        fs.closeSync(fd);
      }
    }
    return { text: fs.readFileSync(file, 'utf8'), truncated: false, bytes: stat.size };
  }

  function collectImages(dir, base, acc, warnings) {
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    const names = entries.map((entry) => entry.name).sort((a, b) => a.localeCompare(b));
    for (const entry of entries.sort((a, b) => names.indexOf(a.name) - names.indexOf(b.name))) {
      if (acc.length >= MAX_ANNOTATION_IMAGES * 3) break;
      const full = path.join(dir, entry.name);
      if (entry.isSymbolicLink()) continue;
      if (entry.isDirectory()) {
        if (acc.length < MAX_ANNOTATION_IMAGES * 3) collectImages(full, base, acc, warnings);
        continue;
      }
      if (!entry.isFile() || !IMAGE_EXTENSIONS.has(path.extname(entry.name).toLowerCase())) continue;
      let stat;
      try {
        stat = fs.statSync(full);
      } catch {
        continue;
      }
      if (stat.size > MAX_IMAGE_BYTES) {
        warnings.push(`Image ignorée car trop volumineuse : ${relPath(base, full)}`);
        continue;
      }
      acc.push({ path: full, relativePath: relPath(base, full), bytes: stat.size });
    }
  }

  async function inspectInternal(payload = {}) {
    const settings = getSettings();
    const root = requiredRoot(settings);
    const rawPath = typeof payload.path === 'string' ? payload.path.trim() : '';
    if (!rawPath) throw new ValidationError('Indiquez un dossier .hexannotation du dossier autorisé.');
    const dir = resolveInside(root, rawPath, { mustExist: true });
    const stat = fs.statSync(dir);
    if (!stat.isDirectory()) throw new ValidationError('Le chemin .hexannotation doit être un dossier.');
    const relativePath = relPath(root, dir);
    const warnings = [];
    const summaryFile = path.join(dir, 'summary.md');
    const manifestFile = path.join(dir, 'annotation.json');
    let summary = '';
    let summaryTruncated = false;
    if (fs.existsSync(summaryFile) && fs.statSync(summaryFile).isFile()) {
      const read = readTextBounded(summaryFile, MAX_ANNOTATION_TEXT);
      summary = cleanText(read.text, 120000);
      summaryTruncated = read.truncated || read.text.length > summary.length;
      if (summaryTruncated) warnings.push('summary.md tronqué (taille bornée).');
    }
    let annotationKeys = [];
    let annotationFacts = [];
    let annotationVersion = 0;
    let title = '';
    let manifestBytes = 0;
    if (fs.existsSync(manifestFile) && fs.statSync(manifestFile).isFile()) {
      const manifestStat = fs.statSync(manifestFile);
      if (manifestStat.size > MAX_ANNOTATION_MANIFEST) {
        throw new ValidationError('Manifeste .hexannotation trop volumineux (64 Mo maximum).');
      }
      manifestBytes = manifestStat.size;
      let parsed;
      try {
        parsed = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
      } catch {
        throw new ValidationError('annotation.json illisible : JSON invalide.');
      }
      if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
        throw new ValidationError('annotation.json invalide.');
      }
      annotationVersion = Number(parsed.formatVersion ?? parsed.format_version) || 0;
      if (annotationVersion && annotationVersion !== 1) {
        throw new ValidationError(`Version .hexannotation non prise en charge (${annotationVersion}).`);
      }
      const annotation = parsed.annotation && typeof parsed.annotation === 'object' && !Array.isArray(parsed.annotation)
        ? parsed.annotation
        : null;
      if (!annotation) throw new ValidationError('annotation.json : objet annotation manquant.');
      annotationKeys = Object.keys(annotation).slice(0, 30);
      title = cleanLine(annotation.title || annotation.name || parsed.title, 160);
      for (const key of annotationKeys.slice(0, 16)) {
        const value = annotation[key];
        if (value === null || ['string', 'number', 'boolean'].includes(typeof value)) {
          annotationFacts.push(`${key} : ${cleanLine(value, 200)}`);
        } else if (Array.isArray(value)) {
          annotationFacts.push(`${key} : ${value.length} élément(s)`);
        } else if (value && typeof value === 'object') {
          annotationFacts.push(`${key} : ${Object.keys(value).slice(0, 10).join(', ').slice(0, 160)}`);
        }
      }
    }
    if (!summary && annotationKeys.length === 0) {
      throw new ValidationError('Dossier .hexannotation invalide : summary.md et annotation.json sont absents.');
    }
    if (!title) title = cleanLine(path.basename(dir).replace(/\.hexannotation$/i, ''), 160) || 'Capture Annotate Hex';
    const found = [];
    collectImages(dir, dir, found, warnings);
    if (found.length > MAX_ANNOTATION_IMAGES) warnings.push(`Seules les ${MAX_ANNOTATION_IMAGES} premières images sont lues.`);
    const selected = found.slice(0, MAX_ANNOTATION_IMAGES);
    let ocrState = { available: true, hint: '' };
    try {
      if (typeof ocr.status === 'function') ocrState = ocr.status();
    } catch {
      ocrState = { available: true, hint: '' };
    }
    const images = [];
    let ocrChars = 0;
    let ocrTruncated = false;
    for (const image of selected) {
      const row = { relativePath: image.relativePath, bytes: image.bytes, text: '', chars: 0, error: '' };
      if (!ocrState?.available) {
        row.error = cleanLine(ocrState?.hint || 'OCR Tesseract indisponible.', 200);
        images.push(row);
        continue;
      }
      if (ocrChars >= MAX_ANNOTATION_OCR) {
        ocrTruncated = true;
        images.push(row);
        continue;
      }
      try {
        const recognized = await ocr.image(image.path, {});
        const text = String(recognized?.text || '').replace(/\r\n?/g, '\n').trim();
        const remaining = MAX_ANNOTATION_OCR - ocrChars;
        row.text = text.slice(0, remaining);
        row.chars = row.text.length;
        if (text.length > remaining) ocrTruncated = true;
        ocrChars += row.text.length;
      } catch (err) {
        row.error = cleanLine(err?.message, 200) || 'OCR en échec.';
      }
      images.push(row);
    }
    if (!ocrState?.available) warnings.push(cleanLine(ocrState?.hint || 'OCR Tesseract indisponible : images listées sans texte.', 200));
    if (ocrTruncated) warnings.push('Texte OCR tronqué (taille bornée).');
    auditEvent('hex_annotation_inspect', {
      ok: true,
      relativePath,
      images: images.length,
      ocrChars,
    });
    return {
      ok: true,
      path: dir,
      relativePath,
      title,
      summary,
      summaryTruncated,
      annotationKeys,
      annotationFacts,
      annotationVersion,
      manifestBytes,
      images,
      imageCount: found.length,
      ocrAvailable: Boolean(ocrState?.available),
      ocrHint: cleanLine(ocrState?.hint, 240),
      ocrChars,
      warnings,
    };
  }

  async function inspectAnnotation(payload = {}) {
    try {
      return await inspectInternal(payload);
    } catch (err) {
      auditEvent('hex_annotation_inspect', {
        ok: false,
        path: cleanLine(payload?.path, 200),
        error: cleanLine(err?.message, 240),
      });
      throw err;
    }
  }

  async function importAnnotation(payload = {}) {
    const settings = getSettings();
    const root = requiredRoot(settings);
    let relativePath = '';
    try {
      const preview = await inspectInternal(payload);
      const lines = [
        `# ${preview.title}`,
        '',
        `- Dossier Hex : ${preview.relativePath}`,
        `- Date d’import : ${new Date().toISOString()}`,
        `- Manifeste : version ${preview.annotationVersion || 'inconnue'}, ${preview.manifestBytes} octet(s)`,
        '- Source : import manuel .hexannotation (lecture seule).',
        '',
        '## Résumé',
        '',
        preview.summary || '(aucun summary.md)',
        '',
        '## Annotation',
        '',
        ...(preview.annotationFacts.length > 0 ? preview.annotationFacts.map((fact) => `- ${fact}`) : ['- (aucun champ lisible)']),
        '',
        '## Images et OCR',
        '',
      ];
      if (preview.images.length === 0) lines.push('(aucune image trouvée)');
      preview.images.forEach((image) => {
        lines.push(`### ${image.relativePath}`, '');
        if (image.text) lines.push(image.text, '');
        else lines.push(image.error ? `(OCR indisponible : ${image.error})` : '(aucun texte OCR)', '');
      });
      const body = `${lines.join('\n')}\n`;
      const bytes = Buffer.byteLength(body, 'utf8');
      if (bytes > MAX_DOC_BYTES) throw new ValidationError('Rapport .hexannotation trop volumineux (2 Mo maximum).');
      const folder = 'Hex/Annotations';
      const dir = resolveInside(root, folder, { mustExist: false });
      fs.mkdirSync(dir, { recursive: true });
      const filename = `annotation-${slug(preview.title, 'hex')}-${stamp()}-${crypto.randomBytes(2).toString('hex')}.md`;
      relativePath = `${folder}/${filename}`;
      const target = resolveInside(root, relativePath, { mustExist: false });
      fs.writeFileSync(target, body, 'utf8');
      const warnings = [...preview.warnings];
      const indexed = indexFolder(settings, folder);
      if (indexed.warning) warnings.push(indexed.warning);
      const brain = await rememberNote(settings, {
        title: `Annotation Hex : ${preview.title}`,
        body: body.slice(0, 12000),
        tags: ['hex', 'annotation'],
        source: relativePath,
      });
      auditEvent('hex_annotation_import', {
        ok: true,
        source: preview.relativePath,
        relativePath,
        images: preview.images.length,
        ocrChars: preview.ocrChars,
        bytes,
      });
      return {
        ok: true,
        imported: true,
        title: preview.title,
        path: target,
        relativePath,
        bytes,
        images: preview.images.length,
        ocrChars: preview.ocrChars,
        ocrAvailable: preview.ocrAvailable,
        indexed: Boolean(indexed.stats),
        index: indexed.stats || null,
        brain,
        warnings,
      };
    } catch (err) {
      auditEvent('hex_annotation_import', {
        ok: false,
        relativePath,
        error: cleanLine(err?.message, 240),
      });
      throw err;
    }
  }


  return { previewHistory, importHistory, inspectAnnotation, importAnnotation };
}

module.exports = { createHexLibrary };
