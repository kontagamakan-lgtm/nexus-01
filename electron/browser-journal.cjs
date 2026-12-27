const path = require('node:path');
const artifacts = require('./artifacts.cjs');

const FILE_NAME = 'browser-journal.json';
const MAX_ENTRIES = 200;

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir || '.'), FILE_NAME);
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return {
      version: 1,
      entries: Array.isArray(parsed.entries) ? parsed.entries.slice(-MAX_ENTRIES) : [],
    };
  } catch {
    return { version: 1, entries: [] };
  }
}

function save(dataDir, value) {
  artifacts.writeText(fileOf(dataDir), JSON.stringify(value, null, 2));
}

function hostOf(raw) {
  try {
    return new URL(String(raw || '')).hostname.slice(0, 180);
  } catch {
    return '';
  }
}

function record(dataDir, entry = {}) {
  const url = String(entry.url || '').slice(0, 1200);
  const row = {
    at: new Date().toISOString(),
    host: hostOf(url),
    url,
    title: String(entry.title || '').slice(0, 180),
    action: String(entry.action || 'visit').slice(0, 30),
  };
  try {
    const store = load(dataDir);
    store.entries.push(row);
    if (store.entries.length > MAX_ENTRIES) store.entries = store.entries.slice(-MAX_ENTRIES);
    save(dataDir, store);
  } catch {
    // Journal facultatif : une erreur d'écriture ne bloque jamais la navigation.
  }
  return row;
}

function list(dataDir, limit = 100) {
  const store = load(dataDir);
  const max = Math.max(1, Math.min(MAX_ENTRIES, Number(limit) || 100));
  return {
    entries: store.entries.slice(-max).reverse(),
    total: store.entries.length,
  };
}

function clear(dataDir) {
  save(dataDir, { version: 1, entries: [] });
  return { ok: true };
}

module.exports = { FILE_NAME, MAX_ENTRIES, fileOf, load, record, list, clear };
