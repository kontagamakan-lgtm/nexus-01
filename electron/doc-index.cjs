const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { extractTextAsync, TEXT_EXTENSIONS } = require('./extract.cjs');
const { requiredRoot, resolveInside } = require('./paths.cjs');
const artifacts = require('./artifacts.cjs');

const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 150;
const INDEXABLE = new Set([
  ...TEXT_EXTENSIONS, '.pdf', '.docx', '.pptx', '.xlsx', '.xls', '.msg', '.epub', '.zip',
]);
const SKIP_DIRS = new Set(['.git', 'node_modules', '.obsidian', '.trash', 'dist', 'release', 'data']);
const MAX_FILES = 400;
const MAX_FILE_BYTES = 5 * 1024 * 1024;

function chunksOf(text) {
  const flat = String(text || '').replace(/\s+/g, ' ').trim();
  if (!flat) return [];
  const step = CHUNK_SIZE - CHUNK_OVERLAP;
  const chunks = [];
  for (let start = 0; start < flat.length; start += step) {
    const piece = flat.slice(start, start + CHUNK_SIZE).trim();
    if (piece) chunks.push(piece);
    if (start + CHUNK_SIZE >= flat.length) break;
  }
  return chunks;
}

function indexFile(dataDir) {
  return path.join(dataDir, 'doc-index.sqlite');
}

let sqliteSupport = null;
function loadSqlite() {
  if (sqliteSupport !== null) return sqliteSupport;
  try {
    const mod = require('node:sqlite');
    if (!mod?.DatabaseSync) throw new Error('module absent');
    sqliteSupport = mod;
  } catch {
    sqliteSupport = false;
  }
  return sqliteSupport;
}

const browsers = new Map();
const SCHEMA = `
    CREATE VIRTUAL TABLE IF NOT EXISTS docs USING fts5(
      path UNINDEXED, title UNINDEXED, chunk UNINDEXED, text,
      tokenize = 'unicode61 remove_diacritics 2'
    );
    CREATE TABLE IF NOT EXISTS meta (key TEXT PRIMARY KEY, value TEXT);
  `;

function openDb(dataDir) {
  const key = path.resolve(dataDir);
  const existing = browsers.get(key);
  if (existing) return existing;
  const sqlite = loadSqlite();
  if (!sqlite) return null;
  fs.mkdirSync(dataDir, { recursive: true });
  // Base en memoire : le disque ne recoit qu'un instantane chiffre.
  let db;
  try {
    db = new sqlite.DatabaseSync(':memory:');
    if (typeof db.serialize !== 'function' || typeof db.deserialize !== 'function') {
      try {
        db.close();
      } catch {
        /* base deja fermee */
      }
      return null;
    }
    const file = indexFile(dataDir);
    if (fs.existsSync(file)) {
      const raw = fs.readFileSync(file);
      if (artifacts.isSealedBuffer(raw)) {
        const clear = artifacts.openBuffer(raw);
        if (clear.length > 0) db.deserialize(clear);
      }
    }
    db.exec(SCHEMA);
  } catch {
    try {
      if (db) db.close();
    } catch {
      /* base deja fermee */
    }
    return null;
  }
  browsers.set(key, db);
  return db;
}

function persistDb(dataDir, db) {
  if (!db) return;
  artifacts.writeBuffer(indexFile(dataDir), Buffer.from(db.serialize()));
}

function getMeta(dataDir, key) {
  const db = openDb(dataDir);
  if (!db) return '';
  const row = db.prepare('SELECT value FROM meta WHERE key = ?').get(key);
  return row?.value || '';
}

function setMeta(dataDir, key, value) {
  const db = openDb(dataDir);
  if (!db) return;
  db.prepare('INSERT INTO meta (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value').run(key, String(value));
}

function walkFiles(root) {
  const files = [];
  const walk = (dir, depth) => {
    if (files.length >= MAX_FILES || depth > 8) return;
    let entries;
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (files.length >= MAX_FILES) return;
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (SKIP_DIRS.has(entry.name.toLowerCase()) || entry.name.startsWith('.')) continue;
        walk(full, depth + 1);
      } else if (entry.isFile() && INDEXABLE.has(path.extname(entry.name).toLowerCase())) {
        files.push(full);
      }
    }
  };
  walk(root, 0);
  return files;
}

function fallbackFile(dataDir) {
  return path.join(dataDir, 'doc-index.json');
}

function fallbackLoad(dataDir) {
  try {
    return JSON.parse(artifacts.readText(fallbackFile(dataDir)));
  } catch {
    return { root: '', updatedAt: '', documents: [] };
  }
}

function fallbackSave(dataDir, index) {
  artifacts.writeText(fallbackFile(dataDir), JSON.stringify(index));
}

function tokenizeQuery(query) {
  const tokens = String(query || '').toLowerCase().split(/[^a-z0-9À-ÿ_]+/i).filter((word) => word.length >= 2);
  return [...new Set(tokens)].slice(0, 8);
}

function makeSnippet(text, terms, maxChars = 420) {
  const body = String(text || '');
  const lower = body.toLowerCase();
  let position = -1;
  for (const term of terms) {
    const found = lower.indexOf(term.toLowerCase());
    if (found !== -1 && (position === -1 || found < position)) position = found;
  }
  const start = Math.max(0, position === -1 ? 0 : position - 140);
  return body.slice(start, start + maxChars).trim();
}

async function build(dataDir, settings, inputRoot = '.') {
  const root = requiredRoot(settings);
  const dir = resolveInside(root, inputRoot || '.', { mustExist: true });
  if (!fs.statSync(dir).isDirectory()) throw new ValidationError('L’index se construit sur un dossier.');
  const files = walkFiles(dir);
  const db = openDb(dataDir);
  const fallback = db ? null : fallbackLoad(dataDir);
  if (fallback) {
    fallback.root = dir;
    fallback.documents = (fallback.documents || []).filter((doc) => !doc.path.startsWith(dir));
  }
  if (db) {
    db.prepare('DELETE FROM docs WHERE path LIKE ?').run(`${dir}%`);
  }
  let indexed = 0;
  let skipped = 0;
  let chunksTotal = 0;
  for (const file of files) {
    try {
      const stat = fs.statSync(file);
      if (stat.size > MAX_FILE_BYTES) {
        skipped += 1;
        continue;
      }
      const { text } = await extractTextAsync(file, { maxChars: 300000, allowedRoot: root });
      const chunks = chunksOf(text);
      if (chunks.length === 0) {
        skipped += 1;
        continue;
      }
      if (db) {
        const insert = db.prepare('INSERT INTO docs (path, title, chunk, text) VALUES (?, ?, ?, ?)');
        chunks.forEach((chunk, index) => insert.run(file, path.basename(file), index, chunk));
      } else {
        fallback.documents.push({ path: file, title: path.basename(file), chunks });
      }
      indexed += 1;
      chunksTotal += chunks.length;
    } catch {
      skipped += 1;
    }
  }
  if (db) {
    setMeta(dataDir, 'root', dir);
    setMeta(dataDir, 'updatedAt', new Date().toISOString());
    persistDb(dataDir, db);
  } else {
    fallback.updatedAt = new Date().toISOString();
    fallbackSave(dataDir, fallback);
  }
  return { root: dir, files: indexed, chunks: chunksTotal, skipped, updatedAt: new Date().toISOString() };
}

async function search(dataDir, query, options = {}) {
  const terms = tokenizeQuery(query);
  const limit = Math.max(1, Math.min(20, Number(options.limit) || 6));
  if (terms.length === 0) return [];
  const db = openDb(dataDir);
  if (db) {
    const total = db.prepare('SELECT COUNT(*) AS count FROM docs').get()?.count || 0;
    if (total === 0) return [];
    const match = terms.map((term) => `"${term.replace(/"/g, '')}"*`).join(' OR ');
    let rows = [];
    try {
      rows = db
        .prepare('SELECT path, title, chunk, text, bm25(docs) AS rank FROM docs WHERE docs MATCH ? ORDER BY rank LIMIT ?')
        .all(match, limit);
    } catch {
      return [];
    }
    return rows.map((row) => ({
      path: row.path,
      title: row.title,
      chunk: row.chunk,
      score: Number((-row.rank || 0).toFixed ? (-row.rank).toFixed(4) : 0),
      snippet: makeSnippet(row.text, terms),
    }));
  }
  const index = fallbackLoad(dataDir);
  const rows = [];
  for (const doc of index.documents || []) {
    doc.chunks.forEach((chunk, chunkIndex) => {
      const lower = chunk.toLowerCase();
      const hits = terms.reduce((sum, term) => sum + (lower.includes(term) ? 1 : 0), 0);
      if (hits > 0) rows.push({ path: doc.path, title: doc.title, chunk: chunkIndex, score: hits / terms.length, snippet: makeSnippet(chunk, terms) });
    });
  }
  return rows.sort((a, b) => b.score - a.score).slice(0, limit);
}

function stats(dataDir) {
  const db = openDb(dataDir);
  if (db) {
    const chunks = db.prepare('SELECT COUNT(*) AS count FROM docs').get()?.count || 0;
    const files = db.prepare('SELECT COUNT(DISTINCT path) AS count FROM docs').get()?.count || 0;
    return { available: true, engine: 'sqlite-fts5', root: getMeta(dataDir, 'root'), files, chunks, updatedAt: getMeta(dataDir, 'updatedAt') };
  }
  const index = fallbackLoad(dataDir);
  const docs = index.documents || [];
  return { available: true, engine: 'json', root: index.root || '', files: docs.length, chunks: docs.reduce((sum, doc) => sum + (doc.chunks?.length || 0), 0), updatedAt: index.updatedAt || '' };
}

function hashFile(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function closeAll() {
  for (const db of browsers.values()) {
    try {
      db.close();
    } catch {
      // Base déjà fermée.
    }
  }
  browsers.clear();
}

module.exports = { build, search, stats, chunksOf, tokenizeQuery, hashFile, closeAll, CHUNK_SIZE, CHUNK_OVERLAP };
