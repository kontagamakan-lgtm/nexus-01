/**
 * POC d’éditeur de blocs local inspiré de BlockSuite (MIT), sans dépendance lourde.
 * Documents stockés dans l’artefact scellé affine-docs.json, sauvegardé et effacé avec le reste.
 * Aucun outil agent, aucun onglet, aucune écriture dans les fichiers d’auto-évolution.
 */
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');

const FILE_NAME = 'affine-docs.json';
const MAX_DOCS = 50;
const MAX_BLOCKS = 500;
const MAX_TITLE = 200;
const MAX_BLOCK_TEXT = 60000;
const MAX_TOTAL_TEXT = 320000;
const BLOCK_TYPES = ['paragraph', 'heading', 'list', 'ordered', 'code', 'callout', 'quote', 'latex', 'table', 'image', 'divider'];
const ID_RE = /^doc-[a-z0-9-]{1,48}$/;
const IMAGE_RE = /^data:image\/(?:png|jpe?g|gif|webp);base64,[a-z0-9+/=\s]+$/i;

function fileOf(dataDir) {
  return require('node:path').join(dataDir, FILE_NAME);
}

function emptyStore() {
  return { version: 1, documents: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    if (!parsed || typeof parsed !== 'object' || !Array.isArray(parsed.documents)) return emptyStore();
    return { version: 1, documents: parsed.documents.filter((doc) => doc && typeof doc === 'object' && ID_RE.test(String(doc.id || ''))) };
  } catch {
    return emptyStore();
  }
}

function saveStore(dataDir, store) {
  artifacts.writeText(fileOf(dataDir), JSON.stringify(store));
}

function cleanText(value, max, label) {
  const text = String(value ?? '').replace(/\r\n/g, '\n');
  if (text.length > max) throw new ValidationError(`${label} dépasse ${max} caractères.`);
  return text;
}

function sanitizeBlocks(input) {
  if (!Array.isArray(input)) throw new ValidationError('La liste de blocs est obligatoire.');
  if (input.length > MAX_BLOCKS) throw new ValidationError(`Un document est limité à ${MAX_BLOCKS} blocs.`);
  let total = 0;
  const blocks = [];
  for (const raw of input) {
    if (!raw || typeof raw !== 'object') throw new ValidationError('Bloc invalide.');
    const type = String(raw.type || 'paragraph');
    if (!BLOCK_TYPES.includes(type)) throw new ValidationError(`Type de bloc refusé : ${type.slice(0, 30)}.`);
    let text = cleanText(raw.text || '', MAX_BLOCK_TEXT, 'Le texte d’un bloc');
    if (type === 'image' && text.trim() && !IMAGE_RE.test(text.trim())) {
      throw new ValidationError('Image refusée : data URL locale PNG, JPEG, GIF ou WebP attendue.');
    }
    if (type === 'image' && text.length > MAX_TOTAL_TEXT) throw new ValidationError('Image trop volumineuse.');
    if (type === 'divider') text = '';
    total += text.length;
    if (total > MAX_TOTAL_TEXT) throw new ValidationError(`Le document dépasse ${MAX_TOTAL_TEXT} caractères.`);
    const id = /^b-[a-z0-9-]{1,40}$/.test(String(raw.id || '')) ? String(raw.id) : `b-${crypto.randomBytes(4).toString('hex')}`;
    const block = { id, type, text };
    if (type === 'code') {
      const language = String(raw.language || '').toLowerCase().replace(/[^a-z0-9+#.-]/g, '').slice(0, 24);
      if (language) block.language = language;
    }
    blocks.push(block);
  }
  return blocks;
}

function metaOf(doc) {
  return {
    id: doc.id,
    title: doc.title,
    blocks: Array.isArray(doc.blocks) ? doc.blocks.length : 0,
    createdAt: doc.createdAt,
    updatedAt: doc.updatedAt,
  };
}

function list(dataDir) {
  const store = load(dataDir);
  const documents = store.documents
    .map(metaOf)
    .sort((a, b) => String(b.updatedAt).localeCompare(String(a.updatedAt)));
  return {
    documents,
    limits: { maxDocs: MAX_DOCS, maxBlocks: MAX_BLOCKS, maxTitle: MAX_TITLE, maxBlockText: MAX_BLOCK_TEXT, maxTotalText: MAX_TOTAL_TEXT },
  };
}

function get(dataDir, id) {
  const key = String(id || '');
  if (!ID_RE.test(key)) throw new ValidationError('Identifiant de document invalide.');
  const doc = load(dataDir).documents.find((row) => row.id === key);
  if (!doc) throw new ValidationError('Document introuvable.');
  return doc;
}

function save(dataDir, input = {}) {
  const store = load(dataDir);
  const requestedId = input.id ? String(input.id) : '';
  const existingIndex = requestedId ? store.documents.findIndex((row) => row.id === requestedId) : -1;
  if (requestedId && !ID_RE.test(requestedId)) throw new ValidationError('Identifiant de document invalide.');
  if (existingIndex === -1 && store.documents.length >= MAX_DOCS) {
    throw new ValidationError(`Limite de ${MAX_DOCS} documents atteinte.`);
  }
  const title = cleanText(String(input.title ?? '').trim() || 'Sans titre', MAX_TITLE, 'Le titre');
  const blocks = sanitizeBlocks(Array.isArray(input.blocks) ? input.blocks : [{ type: 'paragraph', text: '' }]);
  const now = new Date().toISOString();
  const existing = existingIndex >= 0 ? store.documents[existingIndex] : null;
  const doc = {
    id: existing ? existing.id : `doc-${crypto.randomBytes(6).toString('hex')}`,
    title,
    blocks,
    createdAt: existing?.createdAt || now,
    updatedAt: now,
  };
  if (existing) store.documents[existingIndex] = doc;
  else store.documents.push(doc);
  saveStore(dataDir, store);
  audit.logEvent(dataDir, 'affine_editor_save', { id: doc.id, blocks: blocks.length });
  return doc;
}

function remove(dataDir, id) {
  const key = String(id || '');
  if (!ID_RE.test(key)) throw new ValidationError('Identifiant de document invalide.');
  const store = load(dataDir);
  const index = store.documents.findIndex((row) => row.id === key);
  if (index === -1) throw new ValidationError('Document introuvable.');
  store.documents.splice(index, 1);
  saveStore(dataDir, store);
  audit.logEvent(dataDir, 'affine_editor_delete', { id: key });
  return { ok: true, id: key };
}

module.exports = {
  FILE_NAME,
  BLOCK_TYPES,
  MAX_DOCS,
  MAX_BLOCKS,
  MAX_TITLE,
  MAX_BLOCK_TEXT,
  MAX_TOTAL_TEXT,
  list,
  get,
  save,
  remove,
};
