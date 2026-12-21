/**
 * Manifeste d’extension et épinglage par hash.
 * Un pack Markdown déclare ses éléments, leur type et leur empreinte SHA-256.
 * Les épingles locales permettent de vérifier qu’un élément importé n’a pas changé.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');

const MAX_ITEMS = 80;
const MAX_PINS = 200;

function sha256(text) {
  // Les fins de ligne CRLF/LF ne doivent pas changer l’empreinte d’un pack.
  const normalized = String(text ?? '').replace(/\r\n/g, '\n');
  return crypto.createHash('sha256').update(normalized, 'utf8').digest('hex');
}

function listMarkdown(dir) {
  try {
    return fs.readdirSync(dir).filter((name) => name.endsWith('.md')).sort();
  } catch {
    return [];
  }
}

function parseMeta(markdown, kind) {
  const raw = String(markdown ?? '').replace(/\r\n/g, '\n');
  const out = { name: '', title: '', description: '' };
  if (!raw.startsWith('---\n')) {
    out.name = path.basename('x', '.md');
    return out;
  }
  const end = raw.indexOf('\n---', 4);
  if (end === -1) return out;
  for (const line of raw.slice(4, end).split('\n')) {
    const match = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (!match) continue;
    const key = match[1].toLowerCase();
    const value = match[2].trim().replace(/^["']|["']$/g, '');
    if (key === 'name') out.name = value;
    else if (key === 'title') out.title = value;
    else if (key === 'description') out.description = value;
  }
  if (!out.title && kind === 'command' && out.name) out.title = `/${out.name}`;
  return out;
}

/** Construit un manifeste déterministe à partir des fichiers du pack. */
function manifestFor(root, meta = {}) {
  const base = path.resolve(root);
  const items = [];
  for (const kind of ['skill', 'command']) {
    const dir = path.join(base, kind === 'skill' ? 'skills' : 'commands');
    for (const file of listMarkdown(dir)) {
      const absolute = path.join(dir, file);
      const relative = `${kind === 'skill' ? 'skills' : 'commands'}/${file}`;
      const markdown = fs.readFileSync(absolute, 'utf8');
      const parsed = parseMeta(markdown, kind);
      items.push({
        kind,
        file: relative,
        name: parsed.name || path.basename(file, '.md'),
        title: parsed.title || parsed.name || path.basename(file, '.md'),
        description: parsed.description || '',
        chars: markdown.length,
        sha256: sha256(markdown),
      });
    }
  }
  return {
    manifestVersion: 1,
    packVersion: String(meta.version || '1.0.0').slice(0, 20),
    id: String(meta.id || path.basename(base)).slice(0, 60),
    title: String(meta.title || meta.id || path.basename(base)).slice(0, 100),
    license: String(meta.license || '').slice(0, 40),
    attribution: String(meta.attribution || '').slice(0, 500),
    items: items.slice(0, MAX_ITEMS),
    count: Math.min(items.length, MAX_ITEMS),
  };
}

function readManifest(root) {
  try {
    const raw = fs.readFileSync(path.join(path.resolve(root), 'manifest.json'), 'utf8');
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.items)) return null;
    return parsed;
  } catch {
    return null;
  }
}

/** Vérifie un manifeste déclaré contre les fichiers réels. */
function verifyManifest(root, manifest = null) {
  const base = path.resolve(root);
  const declared = manifest || readManifest(base);
  if (!declared) return { ok: false, problems: ['Manifeste absent ou illisible.'], checked: 0 };
  const actual = manifestFor(base, {
    id: declared.id,
    title: declared.title,
    version: declared.packVersion,
    license: declared.license,
    attribution: declared.attribution,
  });
  const byFile = new Map(actual.items.map((item) => [item.file, item]));
  const problems = [];
  let checked = 0;
  for (const item of declared.items.slice(0, MAX_ITEMS)) {
    const found = byFile.get(String(item.file || ''));
    if (!found) {
      problems.push(`Élément manquant : ${String(item.file || '').slice(0, 100)}.`);
      continue;
    }
    checked += 1;
    if (String(item.sha256 || '') !== found.sha256) {
      problems.push(`Empreinte modifiée : ${String(item.file || '').slice(0, 100)}.`);
    }
  }
  const declaredFiles = new Set(declared.items.map((item) => String(item.file || '')));
  for (const item of actual.items) {
    if (!declaredFiles.has(item.file)) problems.push(`Élément non déclaré : ${item.file}.`);
  }
  return { ok: problems.length === 0, problems, checked, total: actual.items.length };
}

function pinsFile(dataDir) {
  return path.join(path.resolve(dataDir), 'pack-pins.json');
}

function loadPins(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(pinsFile(dataDir)));
    return { version: 1, pins: Array.isArray(parsed.pins) ? parsed.pins : [] };
  } catch {
    return { version: 1, pins: [] };
  }
}

function savePins(dataDir, store) {
  store.pins = store.pins.slice(-MAX_PINS);
  artifacts.writeText(pinsFile(dataDir), JSON.stringify({ version: 1, pins: store.pins }, null, 2));
}

function pinItem(dataDir, input = {}) {
  const pack = String(input.pack || '').trim().slice(0, 60);
  const kind = String(input.kind || '').trim();
  const name = String(input.name || '').trim().slice(0, 80);
  const sha256Value = String(input.sha256 || '').trim().toLowerCase();
  if (!pack || !['skill', 'command'].includes(kind) || !name || !/^[a-f0-9]{64}$/.test(sha256Value)) {
    throw new ValidationError('Épingle de pack invalide.');
  }
  const store = loadPins(dataDir);
  const existing = store.pins.find((row) => row.pack === pack && row.kind === kind && row.name === name);
  const pinnedAt = new Date().toISOString();
  if (existing) {
    if (existing.sha256 !== sha256Value) {
      existing.previousSha256 = existing.sha256;
      existing.sha256 = sha256Value;
      existing.updatedAt = pinnedAt;
    }
    existing.version = Number(input.version) || existing.version || 1;
  } else {
    store.pins.push({ pack, kind, name, sha256: sha256Value, version: Number(input.version) || 1, pinnedAt, updatedAt: pinnedAt });
  }
  savePins(dataDir, store);
  return store.pins.find((row) => row.pack === pack && row.kind === kind && row.name === name);
}

function listPins(dataDir) {
  return loadPins(dataDir).pins;
}

function verifyPin(dataDir, input = {}) {
  const pack = String(input.pack || '');
  const kind = String(input.kind || '');
  const name = String(input.name || '');
  const pin = loadPins(dataDir).pins.find((row) => row.pack === pack && row.kind === kind && row.name === name);
  if (!pin) return { pinned: false, ok: true, sha256: '' };
  const actual = String(input.sha256 || '');
  const ok = actual === pin.sha256;
  if (!ok) audit.logEvent(dataDir, 'pack_pin_mismatch', { pack, kind, name, expected: pin.sha256, actual });
  return { pinned: true, ok, sha256: pin.sha256, previousSha256: pin.previousSha256 || '' };
}

module.exports = {
  MAX_ITEMS,
  MAX_PINS,
  sha256,
  manifestFor,
  readManifest,
  verifyManifest,
  pinsFile,
  loadPins,
  pinItem,
  listPins,
  verifyPin,
};
