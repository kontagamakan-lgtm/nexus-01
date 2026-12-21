/**
 * Liens de connaissances dans le cerveau local Obsidian.
 * Version légère : analyse des liens [[wiki]], des liens Markdown et des backlinks.
 * Aucune base externe, aucune écriture dans les notes.
 */
const fs = require('node:fs');
const path = require('node:path');

const MAX_NOTES = 400;
const MAX_BYTES = 400000;
const MAX_LINKS = 16;

function safeInside(root, target) {
  const base = path.resolve(root);
  const full = path.resolve(target);
  return full === base || full.startsWith(base + path.sep);
}

function noteTitle(file) {
  return path.basename(file, '.md');
}

function collectNotes(root) {
  const out = [];
  const walk = (dir, depth) => {
    if (out.length >= MAX_NOTES || depth > 6) return;
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (out.length >= MAX_NOTES) break;
      if (entry.name.startsWith('.')) continue;
      const full = path.join(dir, entry.name);
      if (!safeInside(root, full)) continue;
      if (entry.isDirectory()) walk(full, depth + 1);
      else if (entry.isFile() && entry.name.toLowerCase().endsWith('.md')) out.push(full);
    }
  };
  walk(root, 0);
  return out;
}

function cleanTarget(raw) {
  return String(raw || '').split('#')[0].split('|')[0].replace(/\\/g, '/').trim().slice(0, 200);
}

function extractLinks(content) {
  const text = String(content || '');
  const links = [];
  const add = (target) => {
    const clean = cleanTarget(target);
    if (!clean) return;
    const value = clean.toLowerCase().endsWith('.md') ? clean : `${clean}.md`;
    if (!links.includes(value)) links.push(value);
  };
  for (const match of text.matchAll(/\[\[([^\]\n]{1,200})\]\]/g)) add(match[1]);
  for (const match of text.matchAll(/\[[^\]\n]{1,120}\]\(([^)\n]{1,200}\.md)(?:#[^)]*)?\)/g)) {
    const target = match[1];
    if (!/^https?:/i.test(target)) add(path.basename(target));
  }
  const front = text.match(/^---\n([\s\S]*?)\n---/);
  if (front) {
    for (const line of front[1].split('\n')) {
      const match = line.match(/^\s*links\s*:\s*(.+)$/i);
      if (match) {
        for (const item of match[1].split(/[,\s]+/)) add(item.replace(/^\[|\]$/g, '').replace(/^["']|["']$/g, ''));
      }
    }
  }
  return links.slice(0, MAX_LINKS);
}

/** Construit le graphe de liens du coffre Obsidian, sans modifier les notes. */
function graph(dataDir, settings = {}) {
  const rawVault = String(settings.obsidianVault || '').trim();
  if (!settings.obsidianEnabled || !rawVault || !path.isAbsolute(rawVault)) {
    return { enabled: false, vault: '', notes: [], edges: [], backlinks: {}, missing: [], summary: 'Cerveau Obsidian désactivé ou dossier invalide.' };
  }
  const root = path.resolve(rawVault);
  if (!fs.existsSync(root)) {
    return { enabled: false, vault: root, notes: [], edges: [], backlinks: {}, missing: [], summary: 'Dossier du cerveau introuvable.' };
  }
  const files = collectNotes(root);
  const byBase = new Map();
  const notes = [];
  for (const file of files) {
    const stat = (() => {
      try {
        return fs.statSync(file);
      } catch {
        return null;
      }
    })();
    if (!stat || stat.size > MAX_BYTES) continue;
    let content = '';
    try {
      content = fs.readFileSync(file, 'utf8');
    } catch {
      continue;
    }
    const rel = path.relative(root, file).replace(/\\/g, '/');
    const title = noteTitle(file);
    const links = extractLinks(content);
    const heading = content.match(/^#\s+(.+)$/m);
    const note = {
      path: rel,
      title: heading ? heading[1].trim().slice(0, 120) : title,
      base: title,
      links,
      backlinks: [],
    };
    notes.push(note);
    if (!byBase.has(title.toLowerCase())) byBase.set(title.toLowerCase(), note);
  }
  const edges = [];
  const missing = [];
  for (const note of notes) {
    for (const link of note.links) {
      const targetBase = path.basename(link, '.md').toLowerCase();
      const target = byBase.get(targetBase) || notes.find((row) => row.path.toLowerCase() === link.toLowerCase());
      if (!target) {
        missing.push({ from: note.path, target: link });
        continue;
      }
      if (target.path === note.path) continue;
      edges.push({ from: note.path, fromTitle: note.title, to: target.path, toTitle: target.title });
      if (!target.backlinks.includes(note.title) && target.backlinks.length < MAX_LINKS) target.backlinks.push(note.title);
    }
  }
  return {
    enabled: true,
    vault: root,
    notes: notes.map((note) => ({ path: note.path, title: note.title, links: note.links, backlinks: note.backlinks })),
    edges,
    missing,
    summary: `${notes.length} note(s), ${edges.length} lien(s), ${missing.length} cible(s) manquante(s).`,
  };
}

/** Propose des liens à partir de mots communs (sans écrire). */
function suggestions(dataDir, settings = {}, limit = 8) {
  const data = graph(dataDir, settings);
  if (!data.enabled) return { enabled: false, suggestions: [] };
  const root = path.resolve(data.vault);
  const wordsOf = (note) => {
    try {
      const text = fs.readFileSync(path.join(root, note.path), 'utf8').toLowerCase();
      return new Set((text.normalize('NFD').replace(/[\u0300-\u036f]/g, '').match(/[a-z0-9]{5,}/g) || []).slice(0, 400));
    } catch {
      return new Set();
    }
  };
  const rows = data.notes.map((note) => ({ note, words: wordsOf(note) }));
  const existing = new Set(data.edges.map((edge) => `${edge.from}|${edge.to}`));
  const found = [];
  for (let i = 0; i < rows.length; i += 1) {
    for (let j = i + 1; j < rows.length; j += 1) {
      const a = rows[i];
      const b = rows[j];
      if (existing.has(`${a.note.path}|${b.note.path}`) || existing.has(`${b.note.path}|${a.note.path}`)) continue;
      let common = 0;
      for (const word of a.words) if (b.words.has(word)) common += 1;
      const score = common / Math.max(8, Math.min(a.words.size, b.words.size));
      if (common >= 4 && score >= 0.12) {
        found.push({ from: a.note.path, fromTitle: a.note.title, to: b.note.path, toTitle: b.note.title, score: Math.round(score * 100) / 100 });
      }
    }
  }
  return { enabled: true, suggestions: found.sort((x, y) => y.score - x.score).slice(0, limit) };
}

module.exports = { MAX_NOTES, extractLinks, graph, suggestions };
