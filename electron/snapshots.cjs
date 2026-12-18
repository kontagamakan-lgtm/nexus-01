const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { normalizeRoot, resolveInside } = require('./paths.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');

const MAX_FILES = 250;
const MAX_FILE_BYTES = 1024 * 1024;
const MAX_TOTAL_BYTES = 8 * 1024 * 1024;
const MAX_SNAPSHOTS = 15;
const SKIP_DIRS = new Set([
  '.git', 'node_modules', '.obsidian', '.trash', 'dist', 'release', 'build', '.next',
  '.venv', 'venv', '__pycache__', 'coverage', 'snapshots',
]);

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'snapshots.json');
}

function payloadDir(dataDir) {
  return path.join(path.resolve(dataDir), 'snapshots');
}

function payloadFile(dataDir, id) {
  return path.join(payloadDir(dataDir), `${id}.json`);
}

function emptyStore() {
  return { version: 1, snapshots: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return { version: 1, snapshots: Array.isArray(parsed.snapshots) ? parsed.snapshots : [] };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  artifacts.writeText(fileOf(dataDir), JSON.stringify({ version: 1, snapshots: store.snapshots.slice(-MAX_SNAPSHOTS) }, null, 2));
}

function sameRoot(a, b) {
  const left = normalizeRoot(a);
  const right = normalizeRoot(b);
  if (!left || !right) return false;
  if (process.platform === 'win32') return left.toLowerCase() === right.toLowerCase();
  return left === right;
}

function walkFiles(root, onFile) {
  const control = {
    stopped: false,
    stop() {
      this.stopped = true;
    },
  };
  const walk = (dir) => {
    if (control.stopped) return;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (control.stopped) return;
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name.toLowerCase())) continue;
        walk(full);
      } else if (entry.isFile()) {
        onFile(full);
      }
    }
  };
  walk(root);
  return control;
}

function prune(dataDir, store) {
  const kept = store.snapshots.slice(-MAX_SNAPSHOTS);
  const keepIds = new Set(kept.map((row) => row.id));
  let names = [];
  try {
    names = fs.readdirSync(payloadDir(dataDir)).filter((name) => name.endsWith('.json'));
  } catch {
    names = [];
  }
  for (const name of names) {
    const id = name.replace(/\.json$/, '');
    if (!keepIds.has(id)) {
      try {
        fs.unlinkSync(path.join(payloadDir(dataDir), name));
      } catch {
        // Déjà supprimé.
      }
    }
  }
  return kept;
}

function capture(dataDir, runId, rootInput, label = '') {
  const root = normalizeRoot(rootInput);
  if (!root) return { ok: false, error: 'Aucun dossier autorisé : snapshot impossible.' };
  try {
    if (!fs.statSync(root).isDirectory()) return { ok: false, error: 'Le dossier autorisé n’est pas un dossier.' };
  } catch {
    return { ok: false, error: 'Dossier autorisé introuvable.' };
  }
  const files = [];
  const contents = [];
  let bytes = 0;
  let complete = true;
  const walker = walkFiles(root, (full) => {
    if (files.length >= MAX_FILES) {
      complete = false;
      walker.stop();
      return;
    }
    let stat;
    try {
      stat = fs.statSync(full);
    } catch {
      return;
    }
    if (stat.size > MAX_FILE_BYTES || bytes + stat.size > MAX_TOTAL_BYTES) {
      complete = false;
      return;
    }
    try {
      const buffer = fs.readFileSync(full);
      const rel = path.relative(root, full).replace(/\\/g, '/');
      if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) return;
      files.push({
        path: rel,
        size: buffer.length,
        sha256: crypto.createHash('sha256').update(buffer).digest('hex'),
      });
      contents.push({ path: rel, data: buffer.toString('base64') });
      bytes += buffer.length;
    } catch {
      complete = false;
    }
  });
  const store = load(dataDir);
  const id = `snap-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const createdAt = new Date().toISOString();
  const entry = {
    id,
    runId: String(runId || '').slice(0, 80),
    root,
    label: String(label || '').slice(0, 120),
    createdAt,
    files: files.length,
    bytes,
    complete,
  };
  artifacts.writeText(payloadFile(dataDir, id), JSON.stringify({ version: 1, id, files: contents }));
  store.snapshots.push(entry);
  store.snapshots = prune(dataDir, store);
  save(dataDir, store);
  audit.logEvent(dataDir, 'snapshot_created', {
    id,
    runId: entry.runId,
    files: entry.files,
    bytes: entry.bytes,
    complete,
  });
  return { ok: true, snapshot: entry };
}

function list(dataDir) {
  return load(dataDir).snapshots.slice().reverse();
}

function get(dataDir, id) {
  const snapshot = load(dataDir).snapshots.find((row) => row.id === id);
  if (!snapshot) throw new ValidationError('Snapshot introuvable.');
  return snapshot;
}

function readPayload(dataDir, id) {
  try {
    return JSON.parse(artifacts.readText(payloadFile(dataDir, id)));
  } catch {
    throw new ValidationError('Snapshot illisible.');
  }
}

function preview(dataDir, id) {
  const snapshot = get(dataDir, id);
  const payload = readPayload(dataDir, id);
  return {
    ...snapshot,
    entries: (payload.files || []).map((row) => ({ path: row.path, bytes: Buffer.from(row.data, 'base64').length })),
  };
}

function restore(dataDir, id, settings = {}) {
  const snapshot = get(dataDir, id);
  const root = normalizeRoot(settings.allowedRoot);
  if (!root) throw new ValidationError('Choisissez le dossier autorisé avant de restaurer un snapshot.');
  if (!sameRoot(root, snapshot.root)) {
    throw new ValidationError('Le dossier autorisé ne correspond pas au snapshot.');
  }
  const payload = readPayload(dataDir, id);
  const kept = new Set();
  let restored = 0;
  for (const row of payload.files || []) {
    if (!row || typeof row.path !== 'string') continue;
    const target = resolveInside(root, row.path);
    const buffer = Buffer.from(String(row.data || ''), 'base64');
    fs.mkdirSync(path.dirname(target), { recursive: true });
    const tmp = `${target}.snap-${process.pid}`;
    fs.writeFileSync(tmp, buffer);
    fs.renameSync(tmp, target);
    const rel = path.relative(root, target).replace(/\\/g, '/');
    kept.add(rel);
    restored += 1;
  }
  let deleted = 0;
  if (snapshot.complete) {
    const extras = [];
    walkFiles(root, (full) => {
      const rel = path.relative(root, full).replace(/\\/g, '/');
      if (!kept.has(rel)) extras.push(full);
    });
    for (const file of extras) {
      try {
        fs.unlinkSync(file);
        deleted += 1;
      } catch {
        // Fichier déjà supprimé.
      }
    }
  }
  audit.logEvent(dataDir, 'snapshot_restored', { id, runId: snapshot.runId, restored, deleted, complete: snapshot.complete });
  return { ok: true, id, restored, deleted, complete: snapshot.complete };
}

module.exports = {
  MAX_FILES,
  MAX_FILE_BYTES,
  MAX_TOTAL_BYTES,
  MAX_SNAPSHOTS,
  fileOf,
  payloadDir,
  capture,
  list,
  get,
  preview,
  restore,
};
