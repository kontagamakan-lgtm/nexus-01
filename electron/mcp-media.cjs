/**
 * Médias MCP : images et artefacts restent locaux. Décodage base64 borné,
 * contrôle du type réel, écriture atomique sous <dossier autorisé>/Captures/.
 */
const crypto = require('node:crypto');
const fs = require('node:fs');
const { ValidationError } = require('./errors.cjs');
const { requiredRoot, resolveInside } = require('./paths.cjs');

const CAPTURE_FOLDER = 'Captures';
const MAX_IMAGE_BYTES = 16 * 1024 * 1024;
const MAX_ARTIFACT_BYTES = 16 * 1024 * 1024;
const MAX_ARTIFACT_ENTRIES = 8;

const MIME_TYPES = {
  'image/png': { ext: '.png', magic: 'png' },
  'image/jpeg': { ext: '.jpg', magic: 'jpeg' },
  'image/webp': { ext: '.webp', magic: 'webp' },
  'image/gif': { ext: '.gif', magic: 'gif' },
  'image/apng': { ext: '.apng', magic: 'png' },
  'image/bmp': { ext: '.bmp', magic: 'none' },
  'image/tiff': { ext: '.tiff', magic: 'none' },
  'application/pdf': { ext: '.pdf', magic: 'none' },
  'text/plain': { ext: '.txt', magic: 'none' },
  'text/markdown': { ext: '.md', magic: 'none' },
  'text/html': { ext: '.html', magic: 'none' },
  'application/json': { ext: '.json', magic: 'none' },
  'video/mp4': { ext: '.mp4', magic: 'none' },
  'image/apng-seq': { ext: '.apng', magic: 'none' },
  'application/octet-stream': { ext: '.bin', magic: 'none' },
};

function cleanMime(value, fallback = 'application/octet-stream') {
  const mime = String(value || '').split(';')[0].trim().toLowerCase();
  return MIME_TYPES[mime] ? mime : fallback;
}

function decodeBase64(input, maxBytes, label = 'média') {
  if (typeof input !== 'string' || !input.trim()) {
    throw new ValidationError(`Contenu ${label} vide ou invalide.`);
  }
  const data = input.replace(/\s+/g, '');
  const limitChars = Math.ceil(maxBytes / 3) * 4 + 4;
  if (data.length > limitChars) {
    throw new ValidationError(`${label} trop volumineux (limite ${Math.round(maxBytes / (1024 * 1024))} Mo).`);
  }
  if (data.length % 4 !== 0 || !/^[A-Za-z0-9+/]+={0,2}$/.test(data)) {
    throw new ValidationError(`Encodage base64 invalide pour le ${label}.`);
  }
  const buffer = Buffer.from(data, 'base64');
  if (!buffer.length) throw new ValidationError(`Contenu ${label} vide.`);
  if (buffer.length > maxBytes) {
    throw new ValidationError(`${label} trop volumineux (limite ${Math.round(maxBytes / (1024 * 1024))} Mo).`);
  }
  return buffer;
}

function hasMagic(buffer, kind) {
  if (kind === 'png') {
    const signature = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a];
    return buffer.length >= 8 && signature.every((byte, index) => buffer[index] === byte);
  }
  if (kind === 'jpeg') {
    return buffer.length >= 3 && buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (kind === 'webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (kind === 'gif') {
    const header = buffer.length >= 6 ? buffer.subarray(0, 6).toString('ascii') : '';
    return header === 'GIF87a' || header === 'GIF89a';
  }
  return true;
}

function stamp() {
  const now = new Date();
  const pad = (value) => String(value).padStart(2, '0');
  return `${now.getUTCFullYear()}${pad(now.getUTCMonth() + 1)}${pad(now.getUTCDate())}-${pad(now.getUTCHours())}${pad(now.getUTCMinutes())}${pad(now.getUTCSeconds())}`;
}

function writeControlled(buffer, options = {}) {
  const root = requiredRoot({ allowedRoot: options.allowedRoot });
  const dir = resolveInside(root, CAPTURE_FOLDER, { mustExist: false });
  fs.mkdirSync(dir, { recursive: true });
  const hash = crypto.createHash('sha256').update(buffer).digest('hex');
  const prefix = String(options.prefix || 'mcp-media').toLowerCase().replace(/[^a-z0-9-]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 40) || 'mcp-media';
  const ext = String(options.extension || '.bin').toLowerCase().replace(/[^a-z0-9.]+/g, '') || '.bin';
  let filePath = '';
  let name = '';
  for (let attempt = 0; attempt < 20; attempt += 1) {
    name = `${prefix}-${stamp()}-${hash.slice(0, 12)}${attempt ? `-${attempt}` : ''}${ext}`;
    filePath = resolveInside(root, `${CAPTURE_FOLDER}/${name}`, { mustExist: false });
    try {
      fs.writeFileSync(filePath, buffer, { flag: 'wx' });
      break;
    } catch (err) {
      if (err?.code !== 'EEXIST' || attempt === 19) {
        throw new ValidationError(`Écriture de la capture MCP impossible : ${String(err?.message || err).slice(0, 160)}`);
      }
    }
  }
  return {
    path: filePath,
    relativePath: `${CAPTURE_FOLDER}/${name}`,
    bytes: buffer.length,
    sha256: hash,
    mimeType: options.mimeType || 'application/octet-stream',
  };
}

function saveImage(block, options = {}) {
  const rawMime = String(block?.mimeType || block?.mime_type || block?.mime || 'image/png').toLowerCase();
  const mimeType = rawMime === 'image/jpg' ? 'image/jpeg' : rawMime;
  const type = MIME_TYPES[mimeType];
  if (!type || !mimeType.startsWith('image/')) {
    throw new ValidationError('Type d’image MCP refusé (png, jpeg, webp, gif acceptés).');
  }
  const buffer = decodeBase64(block?.data, MAX_IMAGE_BYTES, 'image MCP');
  if (!hasMagic(buffer, type.magic)) {
    throw new ValidationError('Le contenu de l’image MCP ne correspond pas à son type annoncé.');
  }
  const saved = writeControlled(buffer, {
    allowedRoot: options.allowedRoot,
    prefix: options.prefix || 'mcp-media',
    extension: type.ext,
    mimeType,
  });
  return { ...saved, kind: 'image' };
}

function extensionForMime(mimeType) {
  return MIME_TYPES[mimeType]?.ext || '.bin';
}

function processArtifactChunk(state, options = {}) {
  const { args = {}, payload = {}, allowedRoot } = options;
  if (!payload || typeof payload !== 'object') return null;
  const raw =
    typeof payload.data === 'string'
      ? payload.data
      : typeof payload.chunk === 'string'
        ? payload.chunk
        : typeof payload.base64 === 'string'
          ? payload.base64
          : typeof payload.content === 'string'
            ? payload.content
            : '';
  if (!raw) return null;
  const artifactId = String(payload.artifact_id || payload.artifactId || args.artifact_id || '').trim().slice(0, 120) || 'artifact';
  const offset = Number(payload.offset ?? args.offset ?? 0);
  if (!Number.isFinite(offset) || offset < 0) throw new ValidationError('Position d’artefact MCP invalide.');
  const mimeType = cleanMime(payload.mime_type || payload.mimeType || payload.content_type || payload.mime);
  const eof = payload.eof === true || payload.done === true;
  const entries = state.artifacts;
  let entry = entries.get(artifactId);
  if (!offset) {
    entry = { chunks: [], bytes: 0, mimeType };
  } else if (!entry) {
    throw new ValidationError('Morceau d’artefact MCP reçu sans premier morceau.');
  }
  if (entry.bytes !== offset) {
    throw new ValidationError('Morceau d’artefact MCP hors séquence.');
  }
  if (!entries.has(artifactId) && entries.size >= MAX_ARTIFACT_ENTRIES) {
    throw new ValidationError('Trop d’artefacts MCP en attente (8 maximum).');
  }
  const remaining = MAX_ARTIFACT_BYTES - entry.bytes;
  if (remaining <= 0) throw new ValidationError('Artefact MCP trop volumineux (16 Mo maximum).');
  const buffer = decodeBase64(raw, Math.min(remaining, 4 * 1024 * 1024), 'artefact MCP');
  entry.chunks.push(buffer);
  entry.bytes += buffer.length;
  entry.mimeType = cleanMime(payload.mime_type || payload.mimeType || entry.mimeType, entry.mimeType);
  if (!eof) {
    entries.set(artifactId, entry);
    return {
      artifact_id: artifactId,
      eof: false,
      offset,
      next_offset: Number(payload.next_offset ?? entry.bytes),
      received_bytes: entry.bytes,
      chunk_bytes: buffer.length,
    };
  }
  entries.delete(artifactId);
  const full = Buffer.concat(entry.chunks, entry.bytes);
  const saved = writeControlled(full, {
    allowedRoot,
    prefix: options.prefix || 'mcp-artifact',
    extension: extensionForMime(entry.mimeType),
    mimeType: entry.mimeType,
  });
  return { artifact_id: artifactId, eof: true, ...saved, kind: 'artifact' };
}

module.exports = {
  CAPTURE_FOLDER,
  MAX_IMAGE_BYTES,
  MAX_ARTIFACT_BYTES,
  MAX_ARTIFACT_ENTRIES,
  decodeBase64,
  hasMagic,
  writeControlled,
  saveImage,
  processArtifactChunk,
};
