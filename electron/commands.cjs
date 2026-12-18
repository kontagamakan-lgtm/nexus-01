const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');

const MAX_COMMANDS = 50;
const MAX_VERSIONS = 8;
const MAX_NAME = 32;
const MAX_DESCRIPTION = 240;
const MAX_TEMPLATE = 4000;
const NAME_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/;

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'commands.json');
}

function emptyStore() {
  return { version: 1, commands: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return { version: 1, commands: Array.isArray(parsed.commands) ? parsed.commands : [] };
  } catch {
    return emptyStore();
  }
}

function save(dataDir, store) {
  store.commands = store.commands.slice(-MAX_COMMANDS);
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

function cleanInput(input = {}) {
  const nameRaw = String(input.name || '').replace(/^\//, '');
  const name = nameRaw ? slugify(nameRaw) : '';
  if (!name || !NAME_RE.test(name)) throw new ValidationError('Nom de commande invalide (lettres minuscules, chiffres, - ou _, 2 à 32 caractères).');
  const description = cleanText(input.description || '', MAX_DESCRIPTION, 'La description');
  if (!description) throw new ValidationError('La description de la commande est obligatoire.');
  const template = cleanText(input.template || '', MAX_TEMPLATE, 'Le modèle');
  if (!template) throw new ValidationError('Le modèle de la commande est obligatoire.');
  return { name, description, template };
}

function parseMarkdown(markdown) {
  const raw = String(markdown ?? '').replace(/\r\n/g, '\n').trim();
  if (!raw) throw new ValidationError('Fichier de commande vide.');
  let name = '';
  let description = '';
  let template = raw;
  if (raw.startsWith('---\n')) {
    const end = raw.indexOf('\n---', 4);
    if (end !== -1) {
      const front = raw.slice(4, end);
      template = raw.slice(raw.indexOf('\n', end + 1) + 1).trim();
      for (const line of front.split('\n')) {
        const match = line.match(/^([a-zA-Z0-9_-]+)\s*:\s*(.*)$/);
        if (!match) continue;
        const key = match[1].toLowerCase();
        const value = match[2].trim().replace(/^["']|["']$/g, '');
        if (key === 'name') name = value;
        else if (key === 'description') description = value;
      }
    }
  }
  return cleanInput({ name, description: description || `Commande importée : ${name}`, template });
}

function snapshot(command) {
  return {
    version: command.version,
    name: command.name,
    description: command.description,
    template: command.template,
    status: command.status,
    savedAt: new Date().toISOString(),
  };
}

function publicSummary(command) {
  return {
    id: command.id,
    name: command.name,
    description: command.description,
    status: command.status,
    version: command.version,
    source: command.source || 'utilisateur',
    usage: command.usage || { runs: 0, lastRunAt: '' },
    createdAt: command.createdAt,
    updatedAt: command.updatedAt,
  };
}

function publicCommand(command) {
  return {
    ...publicSummary(command),
    template: command.template,
    versions: (command.versions || []).map((row) => ({
      version: row.version,
      name: row.name,
      description: row.description,
      status: row.status,
      savedAt: row.savedAt,
    })),
  };
}

function list(dataDir, options = {}) {
  const rows = load(dataDir).commands;
  const filtered = options.includeArchived === false ? rows.filter((row) => row.status === 'active') : rows;
  return filtered.map(publicSummary).sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

function find(store, ref) {
  const raw = String(ref || '').trim();
  const key = raw.replace(/^\//, '').toLowerCase();
  if (!key) return null;
  return store.commands.find((row) => row.id === raw || row.name === key) || null;
}

function get(dataDir, ref) {
  const command = find(load(dataDir), ref);
  if (!command) throw new ValidationError('Commande introuvable.');
  return publicCommand(command);
}

function create(dataDir, input = {}, options = {}) {
  const store = load(dataDir);
  if (store.commands.length >= MAX_COMMANDS) throw new ValidationError(`Limite de ${MAX_COMMANDS} commandes atteinte.`);
  const clean = cleanInput(input);
  if (store.commands.some((row) => row.name === clean.name)) {
    throw new ValidationError('Une commande porte déjà ce nom.');
  }
  const now = new Date().toISOString();
  const command = {
    id: `cmd-${crypto.randomBytes(5).toString('hex')}`,
    ...clean,
    status: 'active',
    version: 1,
    versions: [],
    source: String(options.source || 'utilisateur').slice(0, 40),
    usage: { runs: 0, lastRunAt: '' },
    createdAt: now,
    updatedAt: now,
  };
  store.commands.push(command);
  save(dataDir, store);
  return publicCommand(command);
}

function update(dataDir, ref, patch = {}, options = {}) {
  const store = load(dataDir);
  const command = find(store, ref);
  if (!command) throw new ValidationError('Commande introuvable.');
  const clean = cleanInput({
    name: patch.name ?? command.name,
    description: patch.description ?? command.description,
    template: patch.template ?? command.template,
  });
  if (clean.name !== command.name && store.commands.some((row) => row.name === clean.name && row.id !== command.id)) {
    throw new ValidationError('Une commande porte déjà ce nom.');
  }
  const history = [...(command.versions || []), snapshot(command)].slice(-MAX_VERSIONS);
  Object.assign(command, clean, {
    versions: history,
    version: command.version + 1,
    updatedAt: new Date().toISOString(),
    source: String(options.source || command.source || 'utilisateur').slice(0, 40),
  });
  save(dataDir, store);
  return publicCommand(command);
}

function setStatus(dataDir, ref, status) {
  if (!['active', 'archived'].includes(status)) throw new ValidationError('Statut de commande invalide.');
  const store = load(dataDir);
  const command = find(store, ref);
  if (!command) throw new ValidationError('Commande introuvable.');
  if (command.status === status) return publicCommand(command);
  command.versions = [...(command.versions || []), snapshot(command)].slice(-MAX_VERSIONS);
  command.status = status;
  command.version += 1;
  command.updatedAt = new Date().toISOString();
  save(dataDir, store);
  return publicCommand(command);
}

function archive(dataDir, ref) {
  return setStatus(dataDir, ref, 'archived');
}

function restore(dataDir, ref) {
  return setStatus(dataDir, ref, 'active');
}

function remove(dataDir, ref) {
  const store = load(dataDir);
  const command = find(store, ref);
  if (!command) throw new ValidationError('Commande introuvable.');
  store.commands = store.commands.filter((row) => row.id !== command.id);
  save(dataDir, store);
  return { ok: true };
}

function restoreVersion(dataDir, ref, version) {
  const store = load(dataDir);
  const command = find(store, ref);
  if (!command) throw new ValidationError('Commande introuvable.');
  const previous = (command.versions || []).find((row) => row.version === Number(version));
  if (!previous) throw new ValidationError('Version de commande introuvable.');
  const clean = cleanInput(previous);
  if (clean.name !== command.name && store.commands.some((row) => row.name === clean.name && row.id !== command.id)) {
    throw new ValidationError('Une commande porte déjà ce nom.');
  }
  command.versions = [...(command.versions || []), snapshot(command)].slice(-MAX_VERSIONS);
  Object.assign(command, clean, {
    status: 'active',
    version: command.version + 1,
    updatedAt: new Date().toISOString(),
  });
  save(dataDir, store);
  return publicCommand(command);
}

function importMarkdown(dataDir, markdown, options = {}) {
  const parsed = parseMarkdown(markdown);
  const existing = find(load(dataDir), parsed.name);
  if (existing) return update(dataDir, existing.id, parsed, { source: 'import', ...options });
  return create(dataDir, parsed, { source: 'import', ...options });
}

/**
 * Remplace une commande /nom args par son modèle Markdown.
 * La commande ne donne aucun droit : le prompt obtenu passe par l’agent normal.
 */
function expandPrompt(dataDir, text) {
  const raw = String(text || '').trim();
  const match = raw.match(/^\/([a-zA-Z0-9][a-zA-Z0-9_-]{1,31})(?:\s+([\s\S]*))?$/);
  if (!match) return { matched: false, prompt: raw };
  const store = load(dataDir);
  const command = find(store, match[1]);
  if (!command || command.status !== 'active') return { matched: false, prompt: raw };
  const args = String(match[2] || '').trim();
  let prompt = command.template;
  if (command.template.includes('$ARGUMENTS')) prompt = command.template.split('$ARGUMENTS').join(args);
  else if (args) prompt = `${command.template}\n\nArguments : ${args}`;
  command.usage = {
    runs: Math.max(0, Number(command.usage?.runs) || 0) + 1,
    lastRunAt: new Date().toISOString(),
  };
  save(dataDir, store);
  return { matched: true, command: command.name, prompt: prompt.trim().slice(0, 8000) };
}

function safeProposalInput(input = {}) {
  return {
    name: slugify(String(input.name || '').replace(/^\//, '')),
    description: redactText(String(input.description || '')).slice(0, MAX_DESCRIPTION),
    template: redactText(String(input.template || '')).slice(0, MAX_TEMPLATE),
  };
}

module.exports = {
  MAX_COMMANDS,
  MAX_TEMPLATE,
  fileOf,
  parseMarkdown,
  list,
  get,
  create,
  update,
  archive,
  restore,
  restoreVersion,
  remove,
  importMarkdown,
  expandPrompt,
  safeProposalInput,
  slugify,
};
