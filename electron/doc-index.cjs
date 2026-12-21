const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { extractTextAsync, TEXT_EXTENSIONS } = require('./extract.cjs');
const { requiredRoot, resolveInside } = require('./paths.cjs');
const artifacts = require('./artifacts.cjs');

const CHUNK_SIZE = 1000;
const CHUNK_OVERLAP = 150;
const MAX_LINKS_PER_DOC = 40;
const MAX_RELATED = 3;
const INDEXABLE = new Set([
  ...TEXT_EXTENSIONS, '.pdf', '.docx', '.pptx', '.xlsx', '.xls', '.msg', '.epub', '.zip',
]);
const SKIP_DIRS = new Set(['.git', 'node_modules', '.obsidian', '.trash', 'dist', 'release', 'data']);
const MAX_FILES = 400;
const MAX_FILE_BYTES = 5 * 1024 * 1024;
const STOP_WORDS = new Set([
  'alors', 'aussi', 'avec', 'avoir', 'cette', 'comme', 'dans', 'depuis', 'des', 'elle', 'elles', 'encore',
  'entre', 'être', 'fait', 'faire', 'leur', 'leurs', 'mais', 'même', 'nous', 'pour', 'plus', 'sans', 'selon',
  'sont', 'sous', 'sur', 'tout', 'tous', 'toute', 'toutes', 'une', 'vous', 'cela', 'cest', 'dune', 'dun',
  'the', 'and', 'for', 'with', 'that', 'this', 'from', 'are', 'was', 'were', 'have', 'has', 'not', 'you',
  'les', 'une', 'des', 'que', 'qui', 'quoi', 'dont', 'où', 'par', 'pas', 'peut', 'doit', 'être', 'aussi',
]);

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
    CREATE TABLE IF NOT EXISTS doc_links (source TEXT, target TEXT, label TEXT);
    CREATE INDEX IF NOT EXISTS idx_doc_links_source ON doc_links(source);
    CREATE INDEX IF NOT EXISTS idx_doc_links_target ON doc_links(target);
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
    const parsed = JSON.parse(artifacts.readText(fallbackFile(dataDir)));
    return {
      root: parsed.root || '',
      updatedAt: parsed.updatedAt || '',
      documents: Array.isArray(parsed.documents) ? parsed.documents : [],
      links: Array.isArray(parsed.links) ? parsed.links : [],
    };
  } catch {
    return { root: '', updatedAt: '', documents: [], links: [] };
  }
}

function fallbackSave(dataDir, index) {
  artifacts.writeText(fallbackFile(dataDir), JSON.stringify(index));
}

function tokenizeQuery(query) {
  const tokens = String(query || '').toLowerCase().split(/[^a-z0-9À-ÿ_]+/i).filter((word) => word.length >= 2);
  return [...new Set(tokens)].slice(0, 8);
}

function tokenizeText(text) {
  return String(text || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .split(/[^a-z0-9]+/i)
    .filter((word) => word.length >= 4 && !STOP_WORDS.has(word))
    .slice(0, 600);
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

function cleanLinkTarget(raw) {
  let value = String(raw || '').trim().replace(/^<|>$/g, '');
  if (!value) return '';
  if (/^(?:https?:|mailto:|data:|javascript:|tel:|#)/i.test(value)) return '';
  value = value.split('#')[0].split('?')[0].trim();
  if (!value) return '';
  try {
    value = decodeURIComponent(value);
  } catch {
    // Conserver la valeur brute si le pourcentage est invalide.
  }
  value = value.replace(/\\/g, '/').replace(/^\.\//, '');
  return value.slice(0, 300);
}

/** Extrait les liens Markdown [[note]] et [libellé](chemin.md) d’un texte. */
function extractLinks(text) {
  const body = String(text || '');
  const found = [];
  const seen = new Set();
  const push = (target, label) => {
    const clean = cleanLinkTarget(target);
    if (!clean || found.length >= MAX_LINKS_PER_DOC) return;
    const key = clean.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    found.push({ target: clean, label: String(label || '').trim().slice(0, 160) });
  };
  const wiki = /\[\[([^\]|]+)(?:\|([^\]]+))?\]\]/g;
  let match;
  while ((match = wiki.exec(body)) !== null) push(match[1], match[2] || '');
  const md = /\[([^\]]{1,200})\]\(([^)\s]{1,300})(?:\s+"[^"]*")?\)/g;
  while ((match = md.exec(body)) !== null) {
    if (match.index > 0 && body[match.index - 1] === '!') continue;
    push(match[2], match[1]);
  }
  return found;
}

function buildLookup(docs) {
  const lookup = new Map();
  const add = (key, doc) => {
    const clean = String(key || '').toLowerCase();
    if (clean && !lookup.has(clean)) lookup.set(clean, doc);
  };
  for (const doc of docs) {
    const rel = doc.relPath || '';
    const base = path.basename(doc.path);
    const stem = base.replace(/\.[^.]+$/, '');
    const relStem = rel.replace(/\.[^.]+$/, '');
    add(rel, doc);
    add(relStem, doc);
    add(base, doc);
    add(stem, doc);
    add(doc.title, doc);
    add(doc.path, doc);
  }
  return lookup;
}

function resolveLinkTarget(link, source, docs, lookup, root) {
  const raw = cleanLinkTarget(link.target);
  if (!raw) return null;
  if (raw.startsWith('/')) {
    const rel = path.relative(root, path.resolve(root, raw.replace(/^\/+/, ''))).replace(/\\/g, '/');
    return lookup.get(rel.toLowerCase()) || lookup.get(rel.replace(/\.[^.]+$/, '').toLowerCase()) || null;
  }
  if (raw.split('/').includes('..')) {
    const resolved = path.resolve(path.dirname(source), raw);
    const rel = path.relative(root, resolved).replace(/\\/g, '/');
    if (rel.startsWith('..')) return null;
    return lookup.get(rel.toLowerCase()) || lookup.get(rel.replace(/\.[^.]+$/, '').toLowerCase()) || null;
  }
  const key = raw.toLowerCase();
  const noExt = key.replace(/\.[^.]+$/, '');
  const base = path.posix.basename(key);
  return lookup.get(key) || lookup.get(noExt) || lookup.get(base) || lookup.get(base.replace(/\.[^.]+$/, '')) || null;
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
    fallback.links = (fallback.links || []).filter((row) => !String(row.source || '').startsWith(dir));
  }
  if (db) {
    db.prepare('DELETE FROM docs WHERE path LIKE ?').run(`${dir}%`);
    db.prepare('DELETE FROM doc_links WHERE source LIKE ?').run(`${dir}%`);
  }
  let indexed = 0;
  let skipped = 0;
  let chunksTotal = 0;
  const indexedDocs = [];
  const pendingLinks = [];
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
      indexedDocs.push({
        path: file,
        title: path.basename(file),
        relPath: path.relative(root, file).replace(/\\/g, '/'),
      });
      for (const link of extractLinks(text)) pendingLinks.push({ source: file, ...link });
      indexed += 1;
      chunksTotal += chunks.length;
    } catch {
      skipped += 1;
    }
  }
  const lookup = buildLookup(indexedDocs);
  const resolvedLinks = [];
  const seenLinks = new Set();
  for (const link of pendingLinks) {
    const targetDoc = resolveLinkTarget(link, link.source, indexedDocs, lookup, root);
    if (!targetDoc || targetDoc.path === link.source) continue;
    const key = `${link.source}\u0000${targetDoc.path}\u0000${link.label}`;
    if (seenLinks.has(key)) continue;
    seenLinks.add(key);
    const row = { source: link.source, target: targetDoc.path, label: link.label };
    resolvedLinks.push(row);
    if (db) {
      db.prepare('INSERT INTO doc_links (source, target, label) VALUES (?, ?, ?)').run(row.source, row.target, row.label);
    }
  }
  if (db) {
    setMeta(dataDir, 'root', dir);
    setMeta(dataDir, 'updatedAt', new Date().toISOString());
    persistDb(dataDir, db);
  } else {
    fallback.links.push(...resolvedLinks);
    fallback.updatedAt = new Date().toISOString();
    fallbackSave(dataDir, fallback);
  }
  return { root: dir, files: indexed, chunks: chunksTotal, skipped, links: resolvedLinks.length, updatedAt: new Date().toISOString() };
}

function docTextMap(dataDir, db) {
  const map = new Map();
  if (db) {
    let rows = [];
    try {
      rows = db.prepare('SELECT path, text FROM docs ORDER BY path LIMIT 4000').all();
    } catch {
      rows = [];
    }
    for (const row of rows) {
      const current = map.get(row.path) || { title: path.basename(row.path), chunks: [] };
      current.chunks.push(String(row.text || ''));
      map.set(row.path, current);
    }
  } else {
    const index = fallbackLoad(dataDir);
    for (const doc of index.documents || []) {
      map.set(doc.path, { title: doc.title || path.basename(doc.path), chunks: doc.chunks || [] });
    }
  }
  return map;
}

function relatedFor(pathValue, textMap, limit = MAX_RELATED) {
  const own = textMap.get(pathValue);
  if (!own) return [];
  const ownTokens = new Set(tokenizeText(own.chunks.join(' ')));
  if (ownTokens.size === 0) return [];
  const rows = [];
  for (const [candidatePath, candidate] of textMap.entries()) {
    if (candidatePath === pathValue) continue;
    const tokens = new Set(tokenizeText(candidate.chunks.join(' ')));
    if (tokens.size === 0) continue;
    let shared = 0;
    for (const token of ownTokens) if (tokens.has(token)) shared += 1;
    if (shared === 0) continue;
    const union = ownTokens.size + tokens.size - shared;
    const score = Number((shared / Math.max(1, union)).toFixed(4));
    rows.push({ path: candidatePath, title: candidate.title, score });
  }
  return rows.sort((a, b) => b.score - a.score || a.path.localeCompare(b.path)).slice(0, limit);
}

function linksMaps(dataDir, db) {
  const outgoing = new Map();
  const incoming = new Map();
  const add = (map, key, row) => {
    const list = map.get(key) || [];
    if (!list.some((item) => item.path === row.path && item.label === row.label)) list.push(row);
    map.set(key, list);
  };
  if (db) {
    let rows = [];
    try {
      rows = db.prepare('SELECT source, target, label FROM doc_links ORDER BY source, target LIMIT 5000').all();
    } catch {
      rows = [];
    }
    for (const row of rows) {
      add(outgoing, row.source, { path: row.target, title: path.basename(row.target), label: row.label || '' });
      add(incoming, row.target, { path: row.source, title: path.basename(row.source), label: row.label || '' });
    }
  } else {
    const index = fallbackLoad(dataDir);
    for (const row of index.links || []) {
      add(outgoing, row.source, { path: row.target, title: path.basename(row.target), label: row.label || '' });
      add(incoming, row.target, { path: row.source, title: path.basename(row.source), label: row.label || '' });
    }
  }
  return { outgoing, incoming };
}

function enrichRows(dataDir, db, rows) {
  if (rows.length === 0) return rows;
  const maps = linksMaps(dataDir, db);
  const textMap = docTextMap(dataDir, db);
  const relatedCache = new Map();
  return rows.map((row) => {
    if (!relatedCache.has(row.path)) relatedCache.set(row.path, relatedFor(row.path, textMap));
    return {
      ...row,
      links: maps.outgoing.get(row.path) || [],
      backlinks: maps.incoming.get(row.path) || [],
      related: relatedCache.get(row.path) || [],
    };
  });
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
    const base = rows.map((row) => ({
      path: row.path,
      title: row.title,
      chunk: row.chunk,
      score: Number((-row.rank || 0).toFixed ? (-row.rank).toFixed(4) : 0),
      snippet: makeSnippet(row.text, terms),
    }));
    return enrichRows(dataDir, db, base);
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
  return enrichRows(dataDir, null, rows.sort((a, b) => b.score - a.score).slice(0, limit));
}

function stats(dataDir) {
  const db = openDb(dataDir);
  if (db) {
    const chunks = db.prepare('SELECT COUNT(*) AS count FROM docs').get()?.count || 0;
    const files = db.prepare('SELECT COUNT(DISTINCT path) AS count FROM docs').get()?.count || 0;
    let links = 0;
    try {
      links = db.prepare('SELECT COUNT(*) AS count FROM doc_links').get()?.count || 0;
    } catch {
      links = 0;
    }
    return { available: true, engine: 'sqlite-fts5', root: getMeta(dataDir, 'root'), files, chunks, links, updatedAt: getMeta(dataDir, 'updatedAt') };
  }
  const index = fallbackLoad(dataDir);
  const docs = index.documents || [];
  return {
    available: true,
    engine: 'json',
    root: index.root || '',
    files: docs.length,
    chunks: docs.reduce((sum, doc) => sum + (doc.chunks?.length || 0), 0),
    links: (index.links || []).length,
    updatedAt: index.updatedAt || '',
  };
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

module.exports = {
  build,
  search,
  stats,
  chunksOf,
  tokenizeQuery,
  tokenizeText,
  extractLinks,
  hashFile,
  closeAll,
  CHUNK_SIZE,
  CHUNK_OVERLAP,
  MAX_LINKS_PER_DOC,
};
