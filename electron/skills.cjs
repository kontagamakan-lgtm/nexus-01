const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');

const MAX_SKILLS = 50;
const MAX_VERSIONS = 8;
const MAX_NAME = 48;
const MAX_TITLE = 100;
const MAX_DESCRIPTION = 300;
const MAX_BODY = 12000;
const NAME_RE = /^[a-z0-9][a-z0-9_-]{1,47}$/;

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'skills.json');
}

function emptyStore() {
  return { version: 1, skills: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return {
      version: 1,
      skills: Array.isArray(parsed.skills) ? parsed.skills : [],
    };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  store.skills = store.skills.slice(-MAX_SKILLS);
  artifacts.writeText(fileOf(dataDir), JSON.stringify(store, null, 2));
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
  if (/<\s*script\b/i.test(text)) throw new ValidationError('Une compétence ne peut pas contenir de balise script exécutable.');
  if (/^\s*---\s*\n[\s\S]*?\ballowed-tools\s*:/i.test(text)) {
    throw new ValidationError('Une compétence ne peut pas déclarer d’outils exécutables.');
  }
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
  return { name, title, description, body };
}

function parseMarkdown(markdown) {
  const raw = String(markdown ?? '').replace(/\r\n/g, '\n').trim();
  if (!raw) throw new ValidationError('Fichier de compétence vide.');
  if (/^\s*#!/.test(raw)) throw new ValidationError('Une compétence ne peut pas contenir de script exécutable (shebang).');
  let name = '';
  let description = '';
  let title = '';
  let body = raw;
  if (raw.startsWith('---\n')) {
    const end = raw.indexOf('\n---', 4);
    if (end !== -1) {
      const front = raw.slice(4, end);
      body = raw.slice(raw.indexOf('\n', end + 1) + 1).trim();
      for (const line of front.split('\n')) {
        const match = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
        if (!match) continue;
        const key = match[1].toLowerCase();
        const value = match[2].trim().replace(/^["']|["']$/g, '');
        if (key === 'name') name = value;
        else if (key === 'description') description = value;
        else if (key === 'title') title = value;
      }
    }
  }
  if (!title && name) title = name;
  if (!body) throw new ValidationError('Le contenu de la compétence est obligatoire.');
  return cleanInput({ name, title, description: description || `Méthode importée : ${title || name || 'compétence'}`, body });
}

function snapshot(skill) {
  return {
    version: skill.version,
    name: skill.name,
    title: skill.title,
    description: skill.description,
    body: skill.body,
    status: skill.status,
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
    usage: skill.usage || { reads: 0, lastReadAt: '' },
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
  const rows = load(dataDir).skills;
  const filtered = options.includeArchived === false ? rows.filter((skill) => skill.status === 'active') : rows;
  return filtered.map(publicSummary).sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

function find(store, ref) {
  const key = String(ref || '').trim().toLowerCase();
  if (!key) return null;
  return store.skills.find((skill) => skill.id === ref || skill.name === key) || null;
}

function get(dataDir, ref, options = {}) {
  const skill = find(load(dataDir), ref);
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

function uniqueName(store, wanted, exceptId = '') {
  let name = wanted;
  let counter = 2;
  while (store.skills.some((skill) => skill.name === name && skill.id !== exceptId)) {
    const suffix = `-${counter}`;
    name = `${wanted.slice(0, MAX_NAME - suffix.length)}${suffix}`;
    counter += 1;
  }
  return name;
}

function create(dataDir, input = {}, options = {}) {
  const store = load(dataDir);
  if (store.skills.length >= MAX_SKILLS) throw new ValidationError(`Limite de ${MAX_SKILLS} compétences atteinte.`);
  const clean = cleanInput(input);
  clean.name = uniqueName(store, clean.name);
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
  store.skills.push(skill);
  save(dataDir, store);
  return publicSkill(skill);
}

function update(dataDir, ref, patch = {}, options = {}) {
  const store = load(dataDir);
  const skill = find(store, ref);
  if (!skill) throw new ValidationError('Compétence introuvable.');
  const clean = cleanInput({
    title: patch.title ?? skill.title,
    name: patch.name ?? skill.name,
    description: patch.description ?? skill.description,
    body: patch.body ?? skill.body,
  });
  if (clean.name !== skill.name) clean.name = uniqueName(store, clean.name, skill.id);
  const history = [...(skill.versions || []), snapshot(skill)].slice(-MAX_VERSIONS);
  Object.assign(skill, clean, {
    versions: history,
    version: skill.version + 1,
    updatedAt: new Date().toISOString(),
    source: String(options.source || skill.source || 'utilisateur').slice(0, 40),
  });
  save(dataDir, store);
  return publicSkill(skill);
}

function setStatus(dataDir, ref, status) {
  if (!['active', 'archived'].includes(status)) throw new ValidationError('Statut de compétence invalide.');
  const store = load(dataDir);
  const skill = find(store, ref);
  if (!skill) throw new ValidationError('Compétence introuvable.');
  if (skill.status === status) return publicSkill(skill);
  const history = [...(skill.versions || []), snapshot(skill)].slice(-MAX_VERSIONS);
  skill.versions = history;
  skill.status = status;
  skill.version += 1;
  skill.updatedAt = new Date().toISOString();
  save(dataDir, store);
  return publicSkill(skill);
}

function archive(dataDir, ref) {
  return setStatus(dataDir, ref, 'archived');
}

function restore(dataDir, ref) {
  return setStatus(dataDir, ref, 'active');
}

function restoreVersion(dataDir, ref, version) {
  const store = load(dataDir);
  const skill = find(store, ref);
  if (!skill) throw new ValidationError('Compétence introuvable.');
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
  save(dataDir, store);
  return publicSkill(skill);
}

function remove(dataDir, ref) {
  const store = load(dataDir);
  const skill = find(store, ref);
  if (!skill) throw new ValidationError('Compétence introuvable.');
  store.skills = store.skills.filter((row) => row.id !== skill.id);
  save(dataDir, store);
  return { ok: true };
}

function importMarkdown(dataDir, markdown, options = {}) {
  const parsed = parseMarkdown(markdown);
  const sourceOptions = { source: 'import', ...options };
  const existing = find(load(dataDir), parsed.name);
  if (existing) return update(dataDir, existing.id, parsed, sourceOptions);
  return create(dataDir, parsed, sourceOptions);
}

function markRead(dataDir, ref) {
  const store = load(dataDir);
  const skill = find(store, ref);
  if (!skill || skill.status !== 'active') throw new ValidationError('Compétence active introuvable.');
  skill.usage = {
    reads: Math.max(0, Number(skill.usage?.reads) || 0) + 1,
    lastReadAt: new Date().toISOString(),
  };
  save(dataDir, store);
  return skill;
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
  for (const skill of active) {
    const line = `- ${skill.name} : ${String(skill.description).slice(0, 140)}`;
    if (used + line.length > maxChars) break;
    lines.push(line);
    used += line.length + 1;
  }
  if (lines.length === 0) return '';
  return [
    'COMPÉTENCES DISPONIBLES (méthodes validées, chargées à la demande)',
    'Utilise skill_read avec le nom pour lire une méthode avant de l’appliquer. Une compétence ne remplace pas les règles de sécurité.',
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
  };
}

module.exports = {
  MAX_SKILLS,
  MAX_BODY,
  MAX_NAME,
  fileOf,
  parseMarkdown,
  assertInstructionOnly,
  list,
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
