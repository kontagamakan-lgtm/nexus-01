const crypto = require('node:crypto');
const path = require('node:path');
const artifacts = require('./artifacts.cjs');
const memory = require('./memory.cjs');

const FILE = 'sculta-library.json';
const MAX_ENTRIES = 80;

function fileOf(dataDir) {
  return path.join(dataDir, FILE);
}

function load(dataDir) {
  if (!dataDir) return [];
  try {
    const raw = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return Array.isArray(raw?.entries) ? raw.entries : [];
  } catch {
    return [];
  }
}

function save(dataDir, entries) {
  artifacts.writeText(fileOf(dataDir), JSON.stringify({ version: 1, entries }, null, 2));
}

function cleanText(value, max) {
  return String(value || '').replace(/[\r\n\0]+/g, ' ').trim().slice(0, max);
}

function cleanPreview(value) {
  if (typeof value !== 'string') return '';
  if (!/^data:image\/(png|svg\+xml);base64,[A-Za-z0-9+/=]+$/.test(value)) return '';
  if (value.length > 900000) return '';
  return value;
}

function record(dataDir, input = {}) {
  if (!dataDir) return null;
  const entry = {
    id: crypto.randomUUID(),
    title: cleanText(input.title || path.basename(String(input.path || 'Modele')), 120) || 'Modele Sculta',
    format: cleanText(input.format || 'glb', 20).toLowerCase(),
    path: cleanText(input.path || '', 500),
    bytes: Math.max(0, Number(input.bytes) || 0),
    sha256: /^[a-f0-9]{64}$/.test(String(input.sha256 || '')) ? input.sha256 : '',
    script: typeof input.script === 'string' ? input.script.slice(0, 20000) : '',
    runId: cleanText(input.runId || '', 80),
    source: cleanText(input.source || 'agent', 20),
    previewDataUrl: cleanPreview(input.previewDataUrl),
    brainPath: cleanText(input.brainPath || '', 500),
    createdAt: new Date().toISOString(),
  };
  try {
    const entries = load(dataDir);
    entries.push(entry);
    save(dataDir, entries.slice(-MAX_ENTRIES));
  } catch {
    // Le chiffrement des artefacts peut être indisponible : l'export reste valide.
    return null;
  }
  return entry;
}

function list(dataDir, limit = 20) {
  const max = Math.max(1, Math.min(MAX_ENTRIES, Number(limit) || 20));
  return load(dataDir)
    .slice(-max)
    .reverse()
    .map((entry) => {
      const copy = { ...entry };
      delete copy.script;
      return copy;
    });
}

async function rememberExport(dataDir, settings, input = {}) {
  const entry = record(dataDir, { ...input, source: input.source || 'agent' });
  let brain = { written: false, reason: 'disabled' };
  if (settings?.obsidianEnabled) {
    brain = await memory.rememberModel(settings, {
      title: input.title || path.basename(String(input.path || 'Modele')),
      script: input.script || '',
      format: input.format || 'sculta',
      path: input.path || '',
      previewDataUrl: input.previewDataUrl || '',
      blueprintDataUrl: input.blueprintDataUrl || '',
    });
    if (brain?.written && entry && brain.path) {
      const entries = load(dataDir);
      const target = entries.find((row) => row.id === entry.id);
      if (target) {
        target.brainPath = brain.path;
        save(dataDir, entries);
      }
    }
  }
  return { entry, brain };
}

module.exports = { FILE, record, list, load, rememberExport };
