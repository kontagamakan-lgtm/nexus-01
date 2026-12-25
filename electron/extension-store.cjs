/**
 * Stockage des compétences et commandes : index léger, fichier chiffré par élément
 * et compteurs d’usage séparés. L’ancien format monolithique reste lisible et est
 * migré à la première écriture. Les caches sont invalidés par la taille et la date
 * des fichiers, donc les remplacements externes et restaurations restent visibles.
 */
const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const artifacts = require('./artifacts.cjs');

const KINDS = {
  skills: {
    file: 'skills.json',
    dir: 'skills',
    usage: 'skills-usage.json',
    collection: 'skills',
    keys: [
      'id', 'name', 'title', 'description', 'status', 'version', 'source', 'tags',
      'requires', 'related', 'conflicts', 'usage', 'createdAt', 'updatedAt',
    ],
  },
  commands: {
    file: 'commands.json',
    dir: 'commands',
    usage: 'commands-usage.json',
    collection: 'commands',
    keys: [
      'id', 'name', 'description', 'status', 'version', 'source', 'usage', 'terms',
      'createdAt', 'updatedAt',
    ],
  },
};

const CACHE_LIMIT = 24;
const ITEM_CACHE_LIMIT = 48;
const cache = new Map();

function config(kind) {
  const cfg = KINDS[kind];
  if (!cfg) throw new Error(`Stockage d’extension inconnu : ${kind}`);
  return cfg;
}

function fileOf(kind, dataDir) {
  return path.join(path.resolve(dataDir), config(kind).file);
}

function itemsDir(kind, dataDir) {
  return path.join(path.resolve(dataDir), config(kind).dir);
}

function usageFileOf(kind, dataDir) {
  return path.join(path.resolve(dataDir), config(kind).usage);
}

function itemFileOf(kind, dataDir, id) {
  const name = crypto.createHash('sha256').update(String(id)).digest('hex');
  return path.join(itemsDir(kind, dataDir), `${name}.json`);
}

function signature(file) {
  try {
    const stat = fs.statSync(file);
    return `${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
  } catch {
    return 'absent';
  }
}

function entryOf(kind, dataDir) {
  const key = `${kind}\0${path.resolve(dataDir)}`;
  const existing = cache.get(key);
  if (existing) {
    cache.delete(key);
    cache.set(key, existing);
    return existing;
  }
  const entry = { indexSig: null, split: true, rows: [], usageSig: null, usage: {}, items: new Map() };
  cache.set(key, entry);
  if (cache.size > CACHE_LIMIT) cache.delete(cache.keys().next().value);
  return entry;
}

function copyValue(value) {
  if (Array.isArray(value)) return value.slice();
  if (value && typeof value === 'object') return { ...value };
  return value;
}

function summaryOf(kind, row) {
  const out = {};
  for (const key of config(kind).keys) {
    if (row[key] !== undefined) out[key] = copyValue(row[key]);
  }
  return out;
}

function loadIndex(kind, dataDir) {
  const cfg = config(kind);
  const file = fileOf(kind, dataDir);
  const sig = signature(file);
  const entry = entryOf(kind, dataDir);
  if (entry.indexSig === sig) return entry;
  entry.items.clear();
  let parsed = null;
  try {
    parsed = JSON.parse(artifacts.readText(file));
  } catch {
    parsed = null;
  }
  const hasRows = Boolean(parsed && Array.isArray(parsed[cfg.collection]));
  if (hasRows && parsed.layout === 'split') {
    entry.split = true;
    entry.rows = parsed[cfg.collection].filter((row) => row && typeof row === 'object');
  } else if (hasRows) {
    entry.split = false;
    entry.rows = parsed[cfg.collection].filter((row) => row && typeof row === 'object');
  } else {
    entry.split = true;
    entry.rows = [];
  }
  entry.indexSig = sig;
  return entry;
}

function loadUsage(kind, dataDir) {
  const file = usageFileOf(kind, dataDir);
  const sig = signature(file);
  const entry = entryOf(kind, dataDir);
  if (entry.usageSig === sig) return entry.usage;
  let map = {};
  try {
    const parsed = JSON.parse(artifacts.readText(file));
    if (parsed && parsed.usage && typeof parsed.usage === 'object' && !Array.isArray(parsed.usage)) {
      map = parsed.usage;
    }
  } catch {
    map = {};
  }
  entry.usageSig = sig;
  entry.usage = map;
  return map;
}

function withUsage(row, usageMap, summary = null) {
  const id = row && row.id !== undefined ? row.id : '';
  const override = id !== '' ? usageMap[id] : null;
  const usage = override || summary?.usage || null;
  if (!usage) return row;
  return { ...row, usage: { ...usage } };
}

function rows(kind, dataDir) {
  const entry = loadIndex(kind, dataDir);
  if (!entry.split) return entry.rows;
  const usageMap = loadUsage(kind, dataDir);
  return entry.rows.map((row) => withUsage(row, usageMap));
}

function readItemRaw(kind, dataDir, id) {
  try {
    const parsed = JSON.parse(artifacts.readText(itemFileOf(kind, dataDir, id)));
    return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
  } catch {
    return null;
  }
}

function readItem(kind, dataDir, id) {
  const entry = loadIndex(kind, dataDir);
  if (!entry.split) {
    const found = entry.rows.find((row) => String(row.id) === String(id));
    return found ? { ...found } : null;
  }
  const usageMap = loadUsage(kind, dataDir);
  const cacheKey = String(id);
  let found = entry.items.get(cacheKey) || null;
  if (found) {
    entry.items.delete(cacheKey);
    entry.items.set(cacheKey, found);
  } else {
    found = readItemRaw(kind, dataDir, id);
    if (!found) return null;
    entry.items.set(cacheKey, found);
    if (entry.items.size > ITEM_CACHE_LIMIT) entry.items.delete(entry.items.keys().next().value);
  }
  const summary = entry.rows.find((row) => String(row.id) === String(id)) || null;
  return withUsage(found, usageMap, summary);
}

function writeIndex(kind, dataDir, summaries) {
  const cfg = config(kind);
  const file = fileOf(kind, dataDir);
  artifacts.writeText(file, JSON.stringify({ version: 2, layout: 'split', [cfg.collection]: summaries }));
  const entry = entryOf(kind, dataDir);
  entry.split = true;
  entry.rows = summaries;
  entry.items.clear();
  entry.indexSig = signature(file);
}

function writeItemFile(kind, dataDir, id, row) {
  artifacts.writeText(itemFileOf(kind, dataDir, id), JSON.stringify(row));
}

function ensureSplit(kind, dataDir) {
  const entry = loadIndex(kind, dataDir);
  if (entry.split) return entry;
  const summaries = [];
  for (let index = 0; index < entry.rows.length; index += 1) {
    const row = entry.rows[index];
    if (!row || typeof row !== 'object') continue;
    const id = String(row.id ?? row.name ?? `legacy-${index}`);
    const normalized = row.id === id ? row : { ...row, id };
    writeItemFile(kind, dataDir, id, normalized);
    summaries.push(summaryOf(kind, normalized));
  }
  writeIndex(kind, dataDir, summaries);
  if (Object.keys(loadUsage(kind, dataDir)).length > 0) writeUsage(kind, dataDir, {});
  return entryOf(kind, dataDir);
}

function putItem(kind, dataDir, row) {
  if (!row || row.id === undefined || row.id === null || row.id === '') {
    throw new Error('Élément sans identifiant.');
  }
  ensureSplit(kind, dataDir);
  writeItemFile(kind, dataDir, row.id, row);
  const entry = entryOf(kind, dataDir);
  const summary = summaryOf(kind, row);
  const nextRows = [...entry.rows.filter((item) => item.id !== row.id), summary];
  writeIndex(kind, dataDir, nextRows);
  return summary;
}

function removeItem(kind, dataDir, id) {
  ensureSplit(kind, dataDir);
  try {
    fs.rmSync(itemFileOf(kind, dataDir, id), { force: true });
  } catch {
    // Fichier déjà absent.
  }
  const entry = entryOf(kind, dataDir);
  writeIndex(kind, dataDir, entry.rows.filter((row) => row.id !== id));
  const usageMap = loadUsage(kind, dataDir);
  if (Object.prototype.hasOwnProperty.call(usageMap, id)) {
    const next = { ...usageMap };
    delete next[id];
    writeUsage(kind, dataDir, next);
  }
}

function writeUsage(kind, dataDir, usageMap) {
  const file = usageFileOf(kind, dataDir);
  artifacts.writeText(file, JSON.stringify({ version: 1, usage: usageMap }));
  const entry = entryOf(kind, dataDir);
  entry.usage = usageMap;
  entry.usageSig = signature(file);
}

function incrementUsage(kind, dataDir, id, update) {
  const entry = ensureSplit(kind, dataDir);
  const usageMap = loadUsage(kind, dataDir);
  const row = entry.rows.find((item) => item.id === id);
  const base = usageMap[id] || row?.usage || {};
  const next = update({ ...base });
  const map = { ...usageMap, [id]: next };
  writeUsage(kind, dataDir, map);
  return next;
}

function revision(kind, dataDir) {
  return loadIndex(kind, dataDir).indexSig;
}

function all(kind, dataDir) {
  const entry = loadIndex(kind, dataDir);
  if (!entry.split) return entry.rows.map((row) => ({ ...row }));
  const usageMap = loadUsage(kind, dataDir);
  return entry.rows.map((summary) => {
    const item = entry.items.get(String(summary.id)) || readItemRaw(kind, dataDir, summary.id);
    return withUsage(item || summary, usageMap, summary);
  });
}

module.exports = {
  fileOf,
  itemsDir,
  usageFileOf,
  itemFileOf,
  rows,
  revision,
  all,
  readItem,
  putItem,
  removeItem,
  incrementUsage,
};
