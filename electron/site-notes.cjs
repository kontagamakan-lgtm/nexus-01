/**
 * Notes contextuelles par domaine ou outil, inspirées de app_notes.py (Freefall).
 * Artefact chiffré séparé site-notes.json : au plus 10 entrées, 5 lignes de
 * 200 caractères. Injectées seulement pour le domaine ou l’outil actif.
 * Aucune lecture par l’auto-évolution, aucun changement des confirmations.
 */
'use strict';

const fs = require('node:fs');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');

const MAX_ENTRIES = 10;
const MAX_LINES = 5;
const MAX_CHARS = 200;
const LIMITS = { maxEntries: MAX_ENTRIES, maxLines: MAX_LINES, maxChars: MAX_CHARS };

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'site-notes.json');
}

function normalizeDomain(raw) {
  let text = String(raw || '').trim().toLowerCase();
  if (!text) return '';
  if (!/^[a-z][a-z0-9+.-]*:\/\//.test(text)) text = `http://${text}`;
  try {
    const url = new URL(text);
    if (!['http:', 'https:'].includes(url.protocol)) return '';
    let host = url.hostname.toLowerCase().replace(/\.$/, '');
    if (host.startsWith('www.')) host = host.slice(4);
    if (!/^[a-z0-9]([a-z0-9.-]*[a-z0-9])?$/.test(host) || host.includes('..')) return '';
    return host.slice(0, 120);
  } catch {
    return '';
  }
}

function domainFromUrl(raw) {
  const text = String(raw || '').trim();
  if (!text) return '';
  return normalizeDomain(text);
}

function normalizeTarget(kind, raw) {
  if (kind === 'tool') {
    const name = String(raw || '').trim().toLowerCase();
    if (!/^[a-z][a-z0-9_]{1,60}$/.test(name)) throw new ValidationError('Nom d’outil invalide pour une note.');
    return name;
  }
  const domain = normalizeDomain(raw);
  if (!domain) throw new ValidationError('Domaine invalide pour une note (exemple : exemple.fr).');
  return domain;
}

function stripControl(value) {
  let out = '';
  for (const ch of String(value ?? '')) {
    const code = ch.codePointAt(0) || 0;
    out += code < 32 || code === 127 ? ' ' : ch;
  }
  return out;
}

function normalizeNotes(input) {
  const rows = Array.isArray(input)
    ? input
    : String(input ?? '').replace(/\r\n?/g, '\n').split('\n');
  const out = [];
  for (const row of rows) {
    const line = stripControl(row).trim();
    if (!line) continue;
    const redacted = redactText(line);
    if (redacted !== line) {
      throw new ValidationError('Une note ne doit contenir aucun secret ni jeton.');
    }
    out.push(line.slice(0, MAX_CHARS));
    if (out.length >= MAX_LINES) break;
  }
  if (out.length === 0) throw new ValidationError('Ajoutez au moins une note (5 lignes de 200 caractères maximum).');
  return out;
}

function cleanEntries(raw) {
  const entries = [];
  for (const row of Array.isArray(raw) ? raw : []) {
    if (!row || typeof row !== 'object') continue;
    const kind = row.kind === 'tool' ? 'tool' : 'domain';
    try {
      const target = normalizeTarget(kind, row.target);
      const notes = normalizeNotes(row.notes);
      entries.push({ id: `${kind}:${target}`, kind, target, notes, updatedAt: row.updatedAt || '' });
    } catch {
      // Entrée invalide ignorée à la lecture.
    }
    if (entries.length >= MAX_ENTRIES) break;
  }
  return entries;
}

function load(dataDir) {
  const file = fileOf(dataDir);
  if (!fs.existsSync(file)) return { version: 1, entries: [] };
  try {
    const raw = artifacts.readText(file);
    const parsed = JSON.parse(raw);
    return { version: 1, entries: cleanEntries(parsed?.entries) };
  } catch {
    return { version: 1, entries: [] };
  }
}

function save(dataDir, store) {
  fs.mkdirSync(path.resolve(dataDir), { recursive: true });
  artifacts.writeText(fileOf(dataDir), JSON.stringify({ version: 1, entries: store.entries }, null, 2));
}

function list(dataDir) {
  return { entries: load(dataDir).entries, limits: { ...LIMITS } };
}

function upsert(dataDir, input = {}) {
  const kind = input.kind === 'tool' ? 'tool' : 'domain';
  const target = normalizeTarget(kind, input.target);
  const notes = normalizeNotes(input.notes);
  const store = load(dataDir);
  const id = `${kind}:${target}`;
  const existing = store.entries.find((row) => row.id === id);
  const now = new Date().toISOString();
  if (existing) {
    existing.notes = notes;
    existing.updatedAt = now;
  } else {
    if (store.entries.length >= MAX_ENTRIES) {
      throw new ValidationError(`Limite de ${MAX_ENTRIES} entrées de notes atteinte. Supprimez une entrée.`);
    }
    store.entries.push({ id, kind, target, notes, updatedAt: now });
  }
  save(dataDir, store);
  audit.logEvent(dataDir, 'site_note_saved', { id, kind, lines: notes.length });
  return { entry: existing || store.entries[store.entries.length - 1], limits: { ...LIMITS } };
}

function remove(dataDir, input = {}) {
  const kind = input.kind === 'tool' ? 'tool' : 'domain';
  let target;
  try {
    target = normalizeTarget(kind, input.target);
  } catch {
    target = String(input.target || '').trim().toLowerCase();
  }
  const id = `${kind}:${target}`;
  const store = load(dataDir);
  const before = store.entries.length;
  store.entries = store.entries.filter((row) => row.id !== id);
  if (store.entries.length === before) throw new ValidationError('Note introuvable.');
  save(dataDir, store);
  audit.logEvent(dataDir, 'site_note_removed', { id });
  return { ok: true, id };
}

/** Notes applicables au domaine ou à l’outil actif uniquement. */
function forContext(dataDir, context = {}) {
  let entries;
  try {
    entries = load(dataDir).entries;
  } catch {
    return null;
  }
  if (entries.length === 0) return null;
  const tool = String(context.tool || '').trim().toLowerCase();
  const domain = normalizeDomain(context.domain || context.url || '');
  const matched = entries.filter((row) => (
    (row.kind === 'tool' && tool && row.target === tool)
    || (row.kind === 'domain' && domain && row.target === domain)
  ));
  if (matched.length === 0) return null;
  return {
    domain: domain || '',
    tool: tool || '',
    notes: matched.map((row) => ({ kind: row.kind, target: row.target, lines: row.notes.slice() })),
  };
}

module.exports = {
  MAX_ENTRIES,
  MAX_LINES,
  MAX_CHARS,
  LIMITS,
  fileOf,
  domainFromUrl,
  normalizeDomain,
  normalizeTarget,
  normalizeNotes,
  load,
  list,
  upsert,
  remove,
  forContext,
};
