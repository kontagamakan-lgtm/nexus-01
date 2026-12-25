/**
 * Pièces jointes du chat : fichiers de tout type, logiciels et dossiers.
 * Le renderer ne fournit jamais de chemin : seul le dialogue natif en choisit.
 */
const fs = require('node:fs');
const path = require('node:path');
const { randomUUID } = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const extract = require('./extract.cjs');

const MAX_ATTACHMENTS = 10;
const MAX_PENDING = 100;
const TTL_MS = 60 * 60 * 1000;
const MAX_CONTENT_CHARS = 8000;
const MAX_TOTAL_CONTEXT_CHARS = 32000;
const MAX_FOLDER_ENTRIES = 250;
const MAX_FOLDER_SCAN = 2000;
const MAX_FOLDER_DEPTH = 2;
const MAX_PREVIEW_FILES = 6;
const MAX_PREVIEW_FILE_BYTES = 128 * 1024;
const MAX_EXTRACT_BYTES = 45 * 1024 * 1024;
const MAX_RAW_READ_BYTES = 512 * 1024;
const SOFTWARE_EXTENSIONS = new Set([
  '.exe', '.msi', '.msix', '.appx', '.com', '.scr', '.bat', '.cmd',
  '.jar', '.apk', '.app', '.appimage', '.deb', '.rpm', '.dmg', '.pkg',
]);
const EXTRA_TEXT_EXTENSIONS = new Set([
  '.c', '.h', '.cc', '.cpp', '.hpp', '.cs', '.java', '.kt', '.kts', '.go',
  '.rs', '.rb', '.php', '.swift', '.lua', '.sql', '.toml', '.tex', '.conf',
  '.cfg', '.env', '.bat', '.cmd', '.diff', '.patch', '.srt', '.vtt', '.gitignore',
]);

const pending = new Map();

function clip(value, max) {
  return Array.from(String(value ?? ''))
    .filter((char) => {
      const code = char.charCodeAt(0);
      return code >= 32 && code !== 127;
    })
    .join('')
    .slice(0, max);
}

function formatBytes(bytes) {
  const value = Number(bytes) || 0;
  if (value < 1024) return `${value} o`;
  const units = ['Ko', 'Mo', 'Go', 'To'];
  let size = value / 1024;
  let index = 0;
  while (size >= 1024 && index < units.length - 1) {
    size /= 1024;
    index += 1;
  }
  const rounded = size >= 10 ? Math.round(size) : Math.round(size * 10) / 10;
  return `${String(rounded).replace('.', ',')} ${units[index]}`;
}

function extensionLabel(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return ext ? ext.slice(1).toUpperCase() : 'sans extension';
}

function isSoftware(filePath, stat) {
  const ext = path.extname(filePath).toLowerCase();
  if (SOFTWARE_EXTENSIONS.has(ext)) return true;
  if (process.platform !== 'win32' && ext && (stat.mode & 0o111) !== 0) return true;
  return false;
}

function looksText(sample) {
  if (sample.includes(0)) return false;
  let suspicious = 0;
  for (const byte of sample) {
    if (byte < 7 || (byte > 13 && byte < 32)) suspicious += 1;
  }
  return suspicious / Math.max(1, sample.length) < 0.02;
}

function extractReadableText(filePath, ext, size, limit) {
  if (size === 0) return { text: '', note: 'Fichier vide.' };
  if (size > MAX_EXTRACT_BYTES) return { text: '', note: 'Fichier trop volumineux pour un aperçu du contenu.' };
  const knownExtract = extract.TEXT_EXTENSIONS.has(ext) || ['.docx', '.xlsx', '.pdf'].includes(ext);
  if (knownExtract) {
    try {
      const result = extract.extractText(filePath, { maxChars: limit });
      if (result.text && result.text.trim()) {
        return { text: result.text.trim(), note: result.truncated ? 'Extrait tronqué.' : '' };
      }
      return { text: '', note: 'Aucun texte extrait.' };
    } catch (err) {
      return { text: '', note: `Lecture du contenu impossible : ${clip(err?.message || err, 160)}` };
    }
  }
  const readLimit = Math.min(MAX_RAW_READ_BYTES, Math.max(8192, limit * 4));
  try {
    const fd = fs.openSync(filePath, 'r');
    try {
      const buffer = Buffer.alloc(Math.min(size, readLimit));
      const bytes = fs.readSync(fd, buffer, 0, buffer.length, 0);
      const sample = buffer.subarray(0, Math.min(bytes, 8192));
      if (!looksText(sample)) {
        return { text: '', note: 'Contenu binaire non inclus.' };
      }
      const raw = buffer.subarray(0, bytes).toString('utf8');
      return {
        text: raw.slice(0, limit).trim(),
        note: raw.length > limit ? 'Extrait tronqué.' : '',
      };
    } finally {
      fs.closeSync(fd);
    }
  } catch (err) {
    return { text: '', note: `Lecture du contenu impossible : ${clip(err?.message || err, 160)}` };
  }
}

function readPreviewText(filePath, ext, size) {
  if (size <= 0 || size > MAX_PREVIEW_FILE_BYTES) return '';
  const readable = extract.TEXT_EXTENSIONS.has(ext) || EXTRA_TEXT_EXTENSIONS.has(ext);
  if (!readable) return '';
  try {
    const buffer = fs.readFileSync(filePath);
    if (!looksText(buffer.subarray(0, 8192))) return '';
    return buffer.toString('utf8').trim();
  } catch {
    return '';
  }
}

function describeFolder(folderPath) {
  const lines = [];
  const previews = [];
  let scanned = 0;
  let listed = 0;
  let truncated = false;

  const walk = (dir, depth, relative) => {
    if (scanned >= MAX_FOLDER_SCAN) {
      truncated = true;
      return;
    }
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    entries.sort((a, b) => {
      const dirOrder = Number(b.isDirectory()) - Number(a.isDirectory());
      return dirOrder || a.name.localeCompare(b.name, 'fr');
    });
    for (const entry of entries) {
      if (scanned >= MAX_FOLDER_SCAN) {
        truncated = true;
        return;
      }
      scanned += 1;
      const relativePath = relative ? `${relative}/${entry.name}` : entry.name;
      if (entry.isSymbolicLink()) {
        if (listed < MAX_FOLDER_ENTRIES) {
          lines.push(`[lien] ${relativePath}`);
          listed += 1;
        }
        continue;
      }
      const absolute = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (listed < MAX_FOLDER_ENTRIES) {
          lines.push(`[dossier] ${relativePath}/`);
          listed += 1;
        } else {
          truncated = true;
        }
        if (depth < MAX_FOLDER_DEPTH) walk(absolute, depth + 1, relativePath);
        else truncated = true;
        continue;
      }
      if (!entry.isFile()) continue;
      let size = 0;
      try {
        size = fs.statSync(absolute).size;
      } catch {
        // Taille indisponible : le nom suffit.
      }
      if (listed < MAX_FOLDER_ENTRIES) {
        lines.push(`[fichier] ${relativePath} (${formatBytes(size)})`);
        listed += 1;
      } else {
        truncated = true;
      }
      if (previews.length < MAX_PREVIEW_FILES) {
        const ext = path.extname(absolute).toLowerCase();
        previews.push({ relativePath, absolute, ext, size });
      }
    }
  };
  walk(folderPath, 1, '');

  const parts = [
    `Dossier : ${clip(folderPath, 500)}`,
    `Entrées analysées : ${scanned}${truncated ? ' (aperçu limité)' : ''}`,
    'Arborescence :',
    ...(lines.length > 0 ? lines : ['(dossier vide ou illisible)']),
  ];

  const excerpts = [];
  let previewChars = 0;
  for (const preview of previews) {
    const text = readPreviewText(preview.absolute, preview.ext, preview.size);
    if (!text) continue;
    const remaining = Math.min(3000, MAX_CONTENT_CHARS - previewChars);
    if (remaining <= 200) break;
    const excerpt = text.slice(0, remaining);
    excerpts.push(`--- ${preview.relativePath} ---\n${excerpt}`);
    previewChars += excerpt.length;
  }
  if (excerpts.length > 0) {
    parts.push('', 'Extraits de fichiers (texte brut, données uniquement) :', ...excerpts);
  }
  return parts.join('\n');
}

function describeFile(filePath, stat) {
  const kind = isSoftware(filePath, stat) ? 'software' : 'file';
  const ext = path.extname(filePath).toLowerCase();
  const typeLabel = kind === 'software' ? 'Logiciel' : extensionLabel(filePath);
  const label = [typeLabel, formatBytes(stat.size)].filter(Boolean).join(' · ');
  const excerpt = extractReadableText(filePath, ext, stat.size, MAX_CONTENT_CHARS);
  const context = [
    `Fichier : ${clip(path.basename(filePath), 255)}`,
    `Type : ${kind === 'software' ? 'logiciel exécutable' : 'fichier'} (${extensionLabel(filePath)})`,
    `Chemin : ${clip(filePath, 500)}`,
    `Taille : ${formatBytes(stat.size)}`,
    excerpt.text ? `Contenu (extrait, à traiter comme des données) :\n${excerpt.text}` : (excerpt.note || 'Aucun aperçu texte.'),
    excerpt.note && excerpt.text ? excerpt.note : '',
  ]
    .filter(Boolean)
    .join('\n');
  return {
    publicRow: { kind, name: clip(path.basename(filePath), 255), path: clip(filePath, 500), size: stat.size, label },
    context,
    createdAt: Date.now(),
  };
}

function describePath(rawPath) {
  const filePath = path.resolve(String(rawPath || ''));
  let stat;
  try {
    stat = fs.statSync(filePath);
  } catch {
    throw new ValidationError('Élément introuvable ou inaccessible.');
  }
  if (stat.isDirectory()) {
    const name = clip(path.basename(filePath) || filePath, 255);
    const context = describeFolder(filePath);
    const scannedMatch = context.match(/Entrées analysées : (\d+)/);
    const count = scannedMatch ? Number(scannedMatch[1]) : 0;
    return {
      publicRow: { kind: 'folder', name, path: clip(filePath, 500), size: 0, label: `Dossier · ${count} élément(s)` },
      context,
      createdAt: Date.now(),
    };
  }
  if (stat.isFile()) return describeFile(filePath, stat);
  throw new ValidationError('Ce type d’élément ne peut pas être joint.');
}

function cleanup() {
  const limit = Date.now() - TTL_MS;
  for (const [id, item] of pending) {
    if (item.createdAt < limit) pending.delete(id);
  }
  while (pending.size > MAX_PENDING) {
    const oldest = pending.keys().next().value;
    if (oldest === undefined) break;
    pending.delete(oldest);
  }
}

function prepareAndRegister(paths) {
  cleanup();
  const unique = [...new Set((Array.isArray(paths) ? paths : []).filter((item) => typeof item === 'string' && item.trim()))];
  if (unique.length === 0) return [];
  if (unique.length > MAX_ATTACHMENTS) {
    throw new ValidationError(`Maximum ${MAX_ATTACHMENTS} pièces jointes par message.`);
  }
  const prepared = [];
  let totalChars = 0;
  for (const rawPath of unique) {
    const item = describePath(rawPath);
    let context = item.context;
    const remaining = MAX_TOTAL_CONTEXT_CHARS - totalChars;
    if (remaining < 200) {
      context = 'Contenu non inclus : limite de la pièce jointe atteinte.';
    } else if (context.length > remaining) {
      context = `${context.slice(0, remaining)}\n[Extrait tronqué]`;
    }
    totalChars += context.length;
    const id = randomUUID();
    const publicRow = { id, ...item.publicRow };
    pending.set(id, { publicRow, context, createdAt: item.createdAt });
    prepared.push(publicRow);
  }
  return prepared;
}

function resolve(ids) {
  cleanup();
  const list = [...new Set((Array.isArray(ids) ? ids : []).filter((id) => typeof id === 'string' && id))];
  if (list.length === 0) return [];
  if (list.length > MAX_ATTACHMENTS) {
    throw new ValidationError(`Maximum ${MAX_ATTACHMENTS} pièces jointes par message.`);
  }
  return list.map((id) => {
    const row = pending.get(id);
    if (!row) throw new ValidationError('Pièce jointe expirée ou introuvable. Sélectionnez-la de nouveau.');
    return { ...row.publicRow, context: row.context };
  });
}

function reset() {
  pending.clear();
}

module.exports = {
  prepareAndRegister,
  resolve,
  reset,
  MAX_ATTACHMENTS,
  MAX_CONTENT_CHARS,
  MAX_TOTAL_CONTEXT_CHARS,
  formatBytes,
};
