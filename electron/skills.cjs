const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const extensionAudit = require('./extension-audit.cjs');
const storage = require('./extension-store.cjs');

const MAX_SKILLS = Number.MAX_SAFE_INTEGER;
const MAX_VERSIONS = 8;
const MAX_NAME = 48;
const MAX_TITLE = 200;
const MAX_DESCRIPTION = 4000;
const MAX_BODY = 200000;
const NAME_RE = /^[a-z0-9][a-z0-9_-]{1,47}$/;

function fileOf(dataDir) {
  return storage.fileOf('skills', dataDir);
}

function slugify(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, MAX_NAME);
}

function cleanText(value, max, label) {
  const text = String(value ?? '').replace(/\r\n/g, '\n').trim();
  if (text.length > max) throw new ValidationError(`${label} dépasse ${max} caractères.`);
  for (const char of text) {
    const code = char.codePointAt(0) || 0;
    if (code < 32 && code !== 9 && code !== 10) {
      throw new ValidationError(`${label} contient des caractères interdits.`);
    }
  }
  return text;
}

/** Une compétence est un texte de méthode. Aucun script exécutable n’est accepté. */
function assertInstructionOnly(body) {
  const text = String(body || '');
  if (/^\s*#!/.test(text)) throw new ValidationError('Une compétence ne peut pas contenir de script exécutable (shebang).');
  if (/<\s*script\b/i.test(extensionAudit.stripFencedBlocks(text))) {
    throw new ValidationError('Une compétence ne peut pas contenir de balise script exécutable.');
  }
  if (/^\s*---\s*\n[\s\S]*?\ballowed-tools\s*:/i.test(text)) {
    throw new ValidationError('Une compétence ne peut pas déclarer d’outils exécutables.');
  }
}

function unquote(value) {
  const text = String(value ?? '').trim();
  if (text.length >= 2 && ((text.startsWith('"') && text.endsWith('"')) || (text.startsWith("'") && text.endsWith("'")))) {
    return text.slice(1, -1);
  }
  return text;
}

/** Lit un frontmatter YAML simple : valeurs simples, guillemets et blocs repliés ou littéraux. */
function splitFrontmatter(raw) {
  if (!raw.startsWith('---\n')) return { meta: {}, body: raw, front: '' };
  const end = raw.indexOf('\n---', 4);
  if (end === -1) return { meta: {}, body: raw, front: '' };
  const front = raw.slice(4, end);
  const rest = raw.slice(end + 4);
  const body = (rest.startsWith('\n') ? rest.slice(1) : rest).trim();
  const meta = {};
  const lines = front.split('\n');
  for (let index = 0; index < lines.length; index += 1) {
    const match = lines[index].match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
    if (!match) continue;
    const key = match[1].toLowerCase();
    let value = match[2].trim();
    if (/^[>|][+-]?\s*$/.test(value)) {
      const folded = value.startsWith('>');
      const block = [];
      while (index + 1 < lines.length && (/^[ \t]/.test(lines[index + 1]) || lines[index + 1].trim() === '')) {
        index += 1;
        block.push(lines[index].trim());
      }
      while (block.length > 0 && block[block.length - 1] === '') block.pop();
      value = folded ? block.join(' ').replace(/\s+/g, ' ').trim() : block.join('\n').trim();
    } else if (value.length > 1 && (value[0] === '"' || value[0] === "'") && value[value.length - 1] !== value[0]) {
      const quote = value[0];
      const parts = [value.slice(1)];
      while (index + 1 < lines.length) {
        index += 1;
        const line = lines[index].trim();
        if (line.endsWith(quote)) {
          parts.push(line.slice(0, -1));
          break;
        }
        parts.push(line);
      }
      value = parts.join(' ').replace(/\s+/g, ' ').trim();
    } else {
      value = unquote(value);
    }
    meta[key] = value;
  }
  return { meta, body, front };
}

function cleanMeta(value) {
  const raw = Array.isArray(value) ? value : String(value ?? '').split(/[,;\n]+/);
  const out = [];
  for (const item of raw.slice(0, 12)) {
    const clean = slugify(item);
    if (!clean || out.includes(clean)) continue;
    out.push(clean);
  }
  return out.slice(0, 8);
}

function cleanInput(input = {}) {
  const title = cleanText(input.title || input.name || '', MAX_TITLE, 'Le titre');
  if (!title) throw new ValidationError('Le titre de la compétence est obligatoire.');
  let name = input.name ? slugify(input.name) : slugify(title);
  if (!name || !NAME_RE.test(name)) {
    name = `skill-${crypto.randomBytes(3).toString('hex')}`;
  }
  const description = cleanText(input.description || '', MAX_DESCRIPTION, 'La description');
  if (!description) throw new ValidationError('La description de la compétence est obligatoire.');
  const body = cleanText(input.body || '', MAX_BODY, 'Le contenu');
  if (!body) throw new ValidationError('Le contenu de la compétence est obligatoire.');
  assertInstructionOnly(body);
  const clean = {
    name,
    title,
    description,
    body,
    tags: cleanMeta(input.tags),
    requires: cleanMeta(input.requires),
    related: cleanMeta(input.related),
    conflicts: cleanMeta(input.conflicts),
  };
  extensionAudit.assertSafe(extensionAudit.auditExtension('skill', clean));
  return clean;
}

function parseMarkdown(markdown, options = {}) {
  const raw = String(markdown ?? '').replace(/\r\n/g, '\n').trim();
  if (!raw) throw new ValidationError('Fichier de compétence vide.');
  if (/^\s*#!/.test(raw)) throw new ValidationError('Une compétence ne peut pas contenir de script exécutable (shebang).');
  const { meta, body, front } = splitFrontmatter(raw);
  if (/^\s*allowed-tools\s*:/im.test(front)) {
    throw new ValidationError('Une compétence ne peut pas déclarer d’outils exécutables.');
  }
  if (!body) throw new ValidationError('Le contenu de la compétence est obligatoire.');
  let name = String(meta.name || '');
  const description = String(meta.description || '');
  let title = String(meta.title || '');
  const asList = (value) => String(value || '').replace(/^\[|\]$/g, '').split(/[,;]/);
  const headingMatch = body.match(/^#\s+(.+?)\s*$/m);
  const heading = headingMatch ? headingMatch[1].replace(/\s+#+\s*$/, '').trim() : '';
  const fallback = options && options.fallbackName ? String(options.fallbackName) : '';
  if (!name) name = heading || fallback;
  if (!title) title = meta.name ? name : (heading || name);
  return cleanInput({
    name,
    title,
    description: description || `Méthode importée : ${title || name || 'compétence'}`,
    body,
    tags: asList(meta.tags),
    requires: asList(meta.requires),
    related: asList(meta.related),
    conflicts: asList(meta.conflicts),
  });
}

function snapshot(skill) {
  return {
    version: skill.version,
    name: skill.name,
    title: skill.title,
    description: skill.description,
    body: skill.body,
    status: skill.status,
    tags: skill.tags || [],
    requires: skill.requires || [],
    related: skill.related || [],
    conflicts: skill.conflicts || [],
    savedAt: new Date().toISOString(),
  };
}

function publicSummary(skill) {
  return {
    id: skill.id,
    name: skill.name,
    title: skill.title,
    description: skill.description,
    status: skill.status,
    version: skill.version,
    source: skill.source || 'utilisateur',
    tags: Array.isArray(skill.tags) ? skill.tags.slice() : [],
    requires: Array.isArray(skill.requires) ? skill.requires.slice() : [],
    related: Array.isArray(skill.related) ? skill.related.slice() : [],
    conflicts: Array.isArray(skill.conflicts) ? skill.conflicts.slice() : [],
    usage: { ...(skill.usage || { reads: 0, lastReadAt: '' }) },
    createdAt: skill.createdAt,
    updatedAt: skill.updatedAt,
  };
}

function publicSkill(skill) {
  return {
    ...publicSummary(skill),
    body: skill.body,
    versions: (skill.versions || []).map((row) => ({
      version: row.version,
      name: row.name,
      title: row.title,
      description: row.description,
      status: row.status,
      savedAt: row.savedAt,
    })),
  };
}

function list(dataDir, options = {}) {
  const rows = storage.rows('skills', dataDir);
  const filtered = options.includeArchived === false ? rows.filter((skill) => skill.status === 'active') : rows;
  return filtered.map(publicSummary).sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

function findRow(dataDir, ref) {
  const key = String(ref || '').trim().toLowerCase();
  if (!key) return null;
  return storage.rows('skills', dataDir).find((skill) => skill.id === ref || skill.name === key) || null;
}

function get(dataDir, ref, options = {}) {
  const summary = findRow(dataDir, ref);
  const skill = summary ? storage.readItem('skills', dataDir, summary.id) || summary : null;
  if (!skill) throw new ValidationError('Compétence introuvable.');
  if (options.activeOnly && skill.status !== 'active') throw new ValidationError('Cette compétence est archivée.');
  if (options.version !== undefined) {
    const wanted = Number(options.version);
    const previous = (skill.versions || []).find((row) => row.version === wanted);
    if (!previous) {
      if (skill.version === wanted) return publicSkill(skill);
      throw new ValidationError('Version de compétence introuvable.');
    }
    return {
      ...publicSkill(skill),
      version: previous.version,
      name: previous.name,
      title: previous.title,
      description: previous.description,
      body: previous.body,
      status: previous.status,
      savedAt: previous.savedAt,
    };
  }
  return publicSkill(skill);
}

function uniqueName(storeRows, wanted, exceptId = '') {
  let name = wanted;
  let counter = 2;
  while (storeRows.some((skill) => skill.name === name && skill.id !== exceptId)) {
    const suffix = `-${counter}`;
    name = `${wanted.slice(0, MAX_NAME - suffix.length)}${suffix}`;
    counter += 1;
  }
  return name;
}

function create(dataDir, input = {}, options = {}) {
  const clean = cleanInput(input);
  extensionAudit.auditAndRecord(dataDir, 'skill', clean, 'create');
  clean.name = uniqueName(storage.rows('skills', dataDir), clean.name);
  const now = new Date().toISOString();
  const skill = {
    id: `skill-${crypto.randomBytes(5).toString('hex')}`,
    ...clean,
    status: 'active',
    version: 1,
    versions: [],
    source: String(options.source || 'utilisateur').slice(0, 40),
    usage: { reads: 0, lastReadAt: '' },
    createdAt: now,
    updatedAt: now,
  };
  storage.putItem('skills', dataDir, skill);
  return publicSkill(skill);
}

function update(dataDir, ref, patch = {}, options = {}) {
  const summary = findRow(dataDir, ref);
  if (!summary) throw new ValidationError('Compétence introuvable.');
  const skill = storage.readItem('skills', dataDir, summary.id) || summary;
  const clean = cleanInput({
    title: patch.title ?? skill.title,
    name: patch.name ?? skill.name,
    description: patch.description ?? skill.description,
    body: patch.body ?? skill.body,
    tags: patch.tags ?? skill.tags ?? [],
    requires: patch.requires ?? skill.requires ?? [],
    related: patch.related ?? skill.related ?? [],
    conflicts: patch.conflicts ?? skill.conflicts ?? [],
  });
  if (clean.name !== skill.name) clean.name = uniqueName(storage.rows('skills', dataDir), clean.name, skill.id);
  extensionAudit.auditAndRecord(dataDir, 'skill', clean, 'update', { id: skill.id });
  const history = [...(skill.versions || []), snapshot(skill)].slice(-MAX_VERSIONS);
  Object.assign(skill, clean, {
    versions: history,
    version: skill.version + 1,
    updatedAt: new Date().toISOString(),
    source: String(options.source || skill.source || 'utilisateur').slice(0, 40),
  });
  storage.putItem('skills', dataDir, skill);
  return publicSkill(skill);
}

function setStatus(dataDir, ref, status) {
  if (!['active', 'archived'].includes(status)) throw new ValidationError('Statut de compétence invalide.');
  const summary = findRow(dataDir, ref);
  if (!summary) throw new ValidationError('Compétence introuvable.');
  const skill = storage.readItem('skills', dataDir, summary.id) || summary;
  if (skill.status === status) return publicSkill(skill);
  const history = [...(skill.versions || []), snapshot(skill)].slice(-MAX_VERSIONS);
  skill.versions = history;
  skill.status = status;
  skill.version += 1;
  skill.updatedAt = new Date().toISOString();
  storage.putItem('skills', dataDir, skill);
  return publicSkill(skill);
}

function archive(dataDir, ref) {
  return setStatus(dataDir, ref, 'archived');
}

function restore(dataDir, ref) {
  return setStatus(dataDir, ref, 'active');
}

function restoreVersion(dataDir, ref, version) {
  const summary = findRow(dataDir, ref);
  if (!summary) throw new ValidationError('Compétence introuvable.');
  const skill = storage.readItem('skills', dataDir, summary.id) || summary;
  const previous = (skill.versions || []).find((row) => row.version === Number(version)) || null;
  if (!previous) throw new ValidationError('Version de compétence introuvable.');
  const clean = cleanInput(previous);
  const history = [...(skill.versions || []), snapshot(skill)].slice(-MAX_VERSIONS);
  Object.assign(skill, clean, {
    versions: history,
    version: skill.version + 1,
    status: 'active',
    updatedAt: new Date().toISOString(),
  });
  storage.putItem('skills', dataDir, skill);
  return publicSkill(skill);
}

function remove(dataDir, ref) {
  const summary = findRow(dataDir, ref);
  if (!summary) throw new ValidationError('Compétence introuvable.');
  storage.removeItem('skills', dataDir, summary.id);
  return { ok: true };
}

function importMarkdown(dataDir, markdown, options = {}) {
  const parsed = parseMarkdown(markdown, { fallbackName: options.fallbackName });
  extensionAudit.auditAndRecord(dataDir, 'skill', parsed, 'import');
  const sourceOptions = { source: 'import', ...options };
  delete sourceOptions.fallbackName;
  const existing = findRow(dataDir, parsed.name);
  if (existing) return update(dataDir, existing.id, parsed, sourceOptions);
  return create(dataDir, parsed, sourceOptions);
}

function markRead(dataDir, ref) {
  const summary = findRow(dataDir, ref);
  if (!summary || summary.status !== 'active') throw new ValidationError('Compétence active introuvable.');
  const usage = storage.incrementUsage('skills', dataDir, summary.id, (base) => ({
    reads: Math.max(0, Number(base?.reads) || 0) + 1,
    lastReadAt: new Date().toISOString(),
  }));
  const skill = storage.readItem('skills', dataDir, summary.id);
  if (!skill) throw new ValidationError('Compétence introuvable.');
  skill.usage = usage;
  return skill;
}

function all(dataDir) {
  return storage.all('skills', dataDir);
}

function read(dataDir, ref) {
  const skill = markRead(dataDir, ref);
  return {
    ...publicSummary(skill),
    body: redactText(skill.body).slice(0, MAX_BODY),
  };
}

function promptContext(dataDir, maxChars = 1200) {
  let active = [];
  try {
    active = list(dataDir, { includeArchived: false });
  } catch {
    return '';
  }
  if (active.length === 0) return '';
  const lines = [];
  let used = 0;
  let shown = 0;
  for (const skill of active) {
    const line = `- ${skill.name} : ${String(skill.description).slice(0, 140)}`;
    if (used + line.length > maxChars) break;
    lines.push(line);
    used += line.length + 1;
    shown += 1;
  }
  if (lines.length === 0) return '';
  if (shown < active.length) {
    const hint = `- ... ${active.length - shown} autre(s) compétence(s) : utiliser skill_list puis skill_read.`;
    if (used + hint.length + 1 <= maxChars) lines.push(hint);
  }
  return [
    'COMPÉTENCES DISPONIBLES (méthodes validées, chargées à la demande)',
    'Utilise skill_read avec le nom pour lire une méthode. Ajoute query pour chercher par mots-clés dans une fiche volumineuse (BM25 en lecture seule). Une compétence ne remplace pas les règles de sécurité.',
    ...lines,
  ].join('\n').slice(0, maxChars + 240);
}

/** Compétences écrites par l’auto-évolution : les secrets sont masqués avant validation. */
function safeProposalInput(input = {}) {
  return {
    title: redactText(String(input.title || '')).slice(0, MAX_TITLE),
    name: input.name ? slugify(input.name) : '',
    description: redactText(String(input.description || '')).slice(0, MAX_DESCRIPTION),
    body: redactText(String(input.body || '')).slice(0, MAX_BODY),
    tags: input.tags || [],
    requires: input.requires || [],
    related: input.related || [],
    conflicts: input.conflicts || [],
  };
}

module.exports = {
  MAX_SKILLS,
  MAX_DESCRIPTION,
  MAX_BODY,
  MAX_NAME,
  fileOf,
  parseMarkdown,
  assertInstructionOnly,
  list,
  all,
  get,
  create,
  update,
  archive,
  restore,
  restoreVersion,
  remove,
  importMarkdown,
  read,
  promptContext,
  safeProposalInput,
  slugify,
};
