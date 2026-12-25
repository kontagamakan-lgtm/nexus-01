const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');
const { ValidationError } = require('./errors.cjs');
const { resolveInside } = require('./paths.cjs');
const markitdown = require('./markitdown.cjs');

const TEXT_EXTENSIONS = new Set([
  '.txt', '.md', '.markdown', '.json', '.csv', '.log', '.xml', '.html', '.htm',
  '.js', '.cjs', '.mjs', '.ts', '.tsx', '.jsx', '.css', '.py', '.ps1', '.sh', '.yml', '.yaml', '.ini',
]);
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const BUILTIN_MARKITDOWN_FALLBACK = new Set(['.pdf', '.docx', '.xlsx']);
const MAX_ZIP_ENTRIES = 1000;
const MAX_ZIP_ENTRY_BYTES = 16 * 1024 * 1024;
const MAX_ZIP_TOTAL_BYTES = 32 * 1024 * 1024;
const MAX_PDF_INFLATED_BYTES = 32 * 1024 * 1024;

function decodeXml(text) {
  return String(text || '')
    .replace(/&#x([0-9a-f]+);/gi, (_m, hex) => String.fromCodePoint(parseInt(hex, 16)))
    .replace(/&#(\d+);/g, (_m, dec) => String.fromCodePoint(parseInt(dec, 10)))
    .replace(/&quot;/g, '"')
    .replace(/&apos;/g, "'")
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&amp;/g, '&');
}

function readZipEntries(buffer) {
  if (!Buffer.isBuffer(buffer) || buffer.length < 22) throw new ValidationError('Archive illisible.');
  let eocd = -1;
  const start = Math.max(0, buffer.length - 65557);
  for (let index = buffer.length - 22; index >= start; index -= 1) {
    if (buffer.readUInt32LE(index) === 0x06054b50) {
      eocd = index;
      break;
    }
  }
  if (eocd === -1) throw new ValidationError('Archive ZIP invalide.');
  const total = buffer.readUInt16LE(eocd + 10);
  let offset = buffer.readUInt32LE(eocd + 16);
  if (total === 0xffff || offset === 0xffffffff) throw new ValidationError('Archive ZIP64 non prise en charge.');
  if (total > MAX_ZIP_ENTRIES) throw new ValidationError('Archive ZIP avec trop d’entrées.');
  const entries = new Map();
  let seen = 0;
  let totalUncompressed = 0;
  while (seen < total && offset + 46 <= buffer.length) {
    if (buffer.readUInt32LE(offset) !== 0x02014b50) break;
    const method = buffer.readUInt16LE(offset + 10);
    const compSize = buffer.readUInt32LE(offset + 20);
    const uncompSize = buffer.readUInt32LE(offset + 24);
    const nameLen = buffer.readUInt16LE(offset + 28);
    const extraLen = buffer.readUInt16LE(offset + 30);
    const commentLen = buffer.readUInt16LE(offset + 32);
    const localOffset = buffer.readUInt32LE(offset + 42);
    const name = buffer.toString('utf8', offset + 46, offset + 46 + nameLen);
    offset += 46 + nameLen + extraLen + commentLen;
    seen += 1;
    if (seen > MAX_ZIP_ENTRIES) throw new ValidationError('Archive ZIP avec trop d’entrées.');
    if (uncompSize > MAX_ZIP_ENTRY_BYTES || totalUncompressed + uncompSize > MAX_ZIP_TOTAL_BYTES) {
      throw new ValidationError('Archive ZIP trop volumineuse.');
    }
    if (localOffset + 30 > buffer.length || buffer.readUInt32LE(localOffset) !== 0x04034b50) continue;
    const localNameLen = buffer.readUInt16LE(localOffset + 26);
    const localExtraLen = buffer.readUInt16LE(localOffset + 28);
    const dataStart = localOffset + 30 + localNameLen + localExtraLen;
    const dataEnd = dataStart + compSize;
    if (dataEnd > buffer.length) continue;
    const raw = buffer.subarray(dataStart, dataEnd);
    const remaining = Math.min(MAX_ZIP_ENTRY_BYTES, MAX_ZIP_TOTAL_BYTES - totalUncompressed);
    if (remaining <= 0) throw new ValidationError('Archive ZIP trop volumineuse.');
    try {
      if (method === 0) {
        if (raw.length > remaining) throw new ValidationError('Archive ZIP trop volumineuse.');
        totalUncompressed += raw.length;
        entries.set(name, Buffer.from(raw));
      } else if (method === 8) {
        const inflated = zlib.inflateRawSync(raw, { maxOutputLength: remaining });
        totalUncompressed += inflated.length;
        entries.set(name, inflated);
      }
    } catch (err) {
      if (err instanceof ValidationError) throw err;
      if (err?.code === 'ERR_BUFFER_TOO_LARGE') {
        throw new ValidationError('Archive ZIP trop volumineuse.');
      }
      // Entrée abîmée : on l'ignore sans bloquer le document.
    }
  }
  return entries;
}

function docxText(buffer) {
  const entries = readZipEntries(buffer);
  const xml = entries.get('word/document.xml');
  if (!xml) throw new ValidationError('Document DOCX sans texte lisible.');
  let text = xml.toString('utf8');
  text = text.replace(/<\/w:p>/gi, '\n').replace(/<w:tab\b[^>]*\/>/gi, '\t').replace(/<w:br\b[^>]*\/>/gi, '\n');
  text = text.replace(/<[^>]+>/g, '');
  return decodeXml(text).replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
}

function xlsxText(buffer) {
  const entries = readZipEntries(buffer);
  const shared = [];
  const sharedXml = entries.get('xl/sharedStrings.xml');
  if (sharedXml) {
    const raw = sharedXml.toString('utf8');
    for (const match of raw.matchAll(/<si\b[^>]*>([\s\S]*?)<\/si>/gi)) {
      const texts = [...match[1].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/gi)].map((m) => decodeXml(m[1]));
      shared.push(texts.join(''));
    }
  }
  const sheets = [...entries.keys()]
    .filter((name) => /^xl\/worksheets\/sheet\d+\.xml$/i.test(name))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));
  const lines = [];
  for (const sheetName of sheets.slice(0, 10)) {
    const xml = entries.get(sheetName)?.toString('utf8') || '';
    for (const row of xml.matchAll(/<row\b[^>]*>([\s\S]*?)<\/row>/gi)) {
      const cells = [];
      for (const cell of row[1].matchAll(/<c\b([^>]*)>([\s\S]*?)<\/c>/gi)) {
        const attrs = cell[1];
        const type = (attrs.match(/\bt="([^"]+)"/) || [])[1] || '';
        let value = '';
        if (type === 'inlineStr') {
          value = [...cell[2].matchAll(/<t\b[^>]*>([\s\S]*?)<\/t>/gi)].map((m) => decodeXml(m[1])).join('');
        } else {
          const raw = (cell[2].match(/<v>([\s\S]*?)<\/v>/i) || [])[1] || '';
          if (type === 's') value = shared[Number(raw)] ?? '';
          else value = decodeXml(raw);
        }
        if (value !== '') cells.push(String(value).replace(/\s+/g, ' ').trim());
      }
      if (cells.length > 0) lines.push(cells.join('\t'));
    }
  }
  return lines.join('\n').trim();
}

function decodePdfLiteral(raw) {
  return raw
    .replace(/\\([nrtbf()\\])/g, (_m, char) => ({ n: '\n', r: '\r', t: '\t', b: '\b', f: '\f', '(': '(', ')': ')', '\\': '\\' })[char] || char)
    .replace(/\\([0-7]{1,3})/g, (_m, oct) => String.fromCharCode(parseInt(oct, 8)));
}

function pdfText(buffer) {
  const latin = buffer.toString('latin1');
  const pieces = [];
  let inflatedTotal = 0;
  for (const match of latin.matchAll(/stream\r?\n([\s\S]*?)\r?\nendstream/g)) {
    const bodyStart = match.index + match[0].indexOf('stream') + 6;
    const newline = latin.slice(bodyStart, bodyStart + 2).match(/^\r?\n/);
    const leading = newline ? newline[0].length : 0;
    const rawLen = match[1].length;
    let content = match[1];
    const bytes = buffer.subarray(bodyStart + leading, bodyStart + leading + rawLen);
    const remaining = Math.min(10 * 1024 * 1024, MAX_PDF_INFLATED_BYTES - inflatedTotal);
    if (remaining <= 0) break;
    try {
      const inflated = zlib.inflateSync(bytes, { maxOutputLength: remaining });
      inflatedTotal += inflated.length;
      content = inflated.toString('latin1');
    } catch (firstErr) {
      if (firstErr?.code === 'ERR_BUFFER_TOO_LARGE') {
        throw new ValidationError('Flux PDF trop volumineux.');
      }
      try {
        const inflated = zlib.inflateRawSync(bytes, { maxOutputLength: remaining });
        inflatedTotal += inflated.length;
        content = inflated.toString('latin1');
      } catch (rawErr) {
        if (rawErr?.code === 'ERR_BUFFER_TOO_LARGE') {
          throw new ValidationError('Flux PDF trop volumineux.');
        }
        // Flux non compressé : on garde le texte brut.
      }
    }
    let chunkText = '';
    for (const textMatch of content.matchAll(/\(((?:\\.|[^\\()])*)\)\s*(?:Tj|'|")/g)) {
      chunkText += decodePdfLiteral(textMatch[1]);
    }
    for (const arrayMatch of content.matchAll(/\[([\s\S]*?)\]\s*TJ/g)) {
      let line = '';
      for (const item of arrayMatch[1].matchAll(/\(((?:\\.|[^\\()])*)\)/g)) line += decodePdfLiteral(item[1]);
      chunkText += line;
    }
    if (chunkText.trim()) pieces.push(chunkText);
  }
  return pieces.join('\n').split('\u0000').join('').replace(/[ \t]{2,}/g, ' ').replace(/\n{3,}/g, '\n\n').trim();
}

function extractText(filePath, options = {}) {
  const file = path.resolve(String(filePath || ''));
  const maxChars = Math.max(1000, Number(options.maxChars) || 120000);
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    throw new ValidationError('Fichier introuvable.');
  }
  if (!stat.isFile()) throw new ValidationError('Le chemin n’est pas un fichier.');
  if (stat.size > MAX_FILE_BYTES) throw new ValidationError('Fichier trop volumineux (50 Mo maximum).');
  const ext = path.extname(file).toLowerCase();
  let text = '';
  if (TEXT_EXTENSIONS.has(ext)) {
    text = fs.readFileSync(file, 'utf8');
  } else if (ext === '.docx') {
    text = docxText(fs.readFileSync(file));
  } else if (ext === '.xlsx') {
    text = xlsxText(fs.readFileSync(file));
  } else if (ext === '.pdf') {
    text = pdfText(fs.readFileSync(file));
  } else {
    throw new ValidationError(`Format non pris en charge : ${ext || 'sans extension'}. Formats acceptés : txt, md, html, csv, json, xml, pdf, docx, xlsx. Formats MarkItDown optionnels : pptx, xls, msg, epub, zip, images.`);
  }
  const truncated = text.length > maxChars;
  return { path: file, extension: ext, text: truncated ? text.slice(0, maxChars) : text, chars: Math.min(text.length, maxChars), truncated };
}

/** Extraction asynchrone : tente MarkItDown s’il est configuré, puis garde l’extracteur intégré. */
async function extractTextAsync(filePath, options = {}) {
  const raw = String(filePath || '');
  const file = options.allowedRoot
    ? resolveInside(options.allowedRoot, raw, { mustExist: true })
    : path.resolve(raw);
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    throw new ValidationError('Fichier introuvable.');
  }
  if (!stat.isFile()) throw new ValidationError('Le chemin n’est pas un fichier.');
  if (stat.size > MAX_FILE_BYTES) throw new ValidationError('Fichier trop volumineux (50 Mo maximum).');
  const ext = path.extname(file).toLowerCase();
  const maxChars = Math.max(1000, Number(options.maxChars) || 120000);
  if (options.markitdown !== false && markitdown.MARKITDOWN_EXTENSIONS.has(ext)) {
    let converted = null;
    try {
      converted = await markitdown.convertFile(file, {
        allowedRoot: options.allowedRoot,
        maxChars,
        timeoutMs: options.timeoutMs,
        env: options.env,
      });
    } catch (err) {
      if (!TEXT_EXTENSIONS.has(ext) && !BUILTIN_MARKITDOWN_FALLBACK.has(ext)) {
        throw err instanceof ValidationError
          ? err
          : new ValidationError(`Conversion MarkItDown impossible : ${String(err?.message || err).slice(0, 200)}`);
      }
    }
    if (converted && converted.text.trim()) {
      return {
        path: file,
        extension: ext,
        text: converted.text,
        chars: converted.chars ?? converted.text.length,
        truncated: Boolean(converted.truncated),
      };
    }
    if (converted && !TEXT_EXTENSIONS.has(ext) && !BUILTIN_MARKITDOWN_FALLBACK.has(ext)) {
      return { path: file, extension: ext, text: '', chars: 0, truncated: Boolean(converted.truncated) };
    }
  }
  return extractText(file, { ...options, maxChars });
}

module.exports = { extractText, extractTextAsync, readZipEntries, docxText, xlsxText, pdfText, TEXT_EXTENSIONS };
