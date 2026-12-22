const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const extensionAudit = require('./extension-audit.cjs');
const storage = require('./extension-store.cjs');

const MAX_COMMANDS = Number.MAX_SAFE_INTEGER;
const MAX_VERSIONS = 8;
const MAX_NAME = 32;
const MAX_DESCRIPTION = 4000;
const MAX_TEMPLATE = 100000;
const NAME_RE = /^[a-z0-9][a-z0-9_-]{1,31}$/;

function fileOf(dataDir) {
  return storage.fileOf('commands', dataDir);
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
  const clean = { name, description, template };
  extensionAudit.assertSafe(extensionAudit.auditExtension('command', clean));
  return clean;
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

function parseMarkdown(markdown, options = {}) {
  const raw = String(markdown ?? '').replace(/\r\n/g, '\n').trim();
  if (!raw) throw new ValidationError('Fichier de commande vide.');
  const { meta, body, front } = splitFrontmatter(raw);
  if (/^\s*allowed-tools\s*:/im.test(front)) {
    throw new ValidationError('Une commande ne peut pas déclarer d’outils exécutables.');
  }
  let name = String(meta.name || '');
  const description = String(meta.description || '');
  const headingMatch = body.match(/^#\s+(.+?)\s*$/m);
  const heading = headingMatch ? headingMatch[1].replace(/\s+#+\s*$/, '').trim() : '';
  if (!name) name = heading || String(options?.fallbackName || '');
  return cleanInput({ name, description: description || `Commande importée : ${name}`, template: body });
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
    usage: { ...(command.usage || { runs: 0, lastRunAt: '' }) },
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
  const rows = storage.rows('commands', dataDir);
  const filtered = options.includeArchived === false ? rows.filter((row) => row.status === 'active') : rows;
  return filtered.map(publicSummary).sort((a, b) => String(a.name).localeCompare(String(b.name)));
}

function findInRows(rows, ref) {
  const raw = String(ref || '').trim();
  const key = raw.replace(/^\//, '').toLowerCase();
  if (!key) return null;
  return rows.find((row) => row.id === raw || row.name === key) || null;
}

function findRow(dataDir, ref) {
  return findInRows(storage.rows('commands', dataDir), ref);
}

function get(dataDir, ref) {
  const summary = findRow(dataDir, ref);
  const command = summary ? storage.readItem('commands', dataDir, summary.id) || summary : null;
  if (!command) throw new ValidationError('Commande introuvable.');
  return publicCommand(command);
}

function create(dataDir, input = {}, options = {}) {
  const clean = cleanInput(input);
  clean.terms = templateTerms(clean.template);
  extensionAudit.auditAndRecord(dataDir, 'command', clean, 'create');
  if (storage.rows('commands', dataDir).some((row) => row.name === clean.name)) {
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
  storage.putItem('commands', dataDir, command);
  return publicCommand(command);
}

function update(dataDir, ref, patch = {}, options = {}) {
  const summary = findRow(dataDir, ref);
  if (!summary) throw new ValidationError('Commande introuvable.');
  const command = storage.readItem('commands', dataDir, summary.id) || summary;
  const clean = cleanInput({
    name: patch.name ?? command.name,
    description: patch.description ?? command.description,
    template: patch.template ?? command.template,
  });
  const rows = storage.rows('commands', dataDir);
  if (clean.name !== command.name && rows.some((row) => row.name === clean.name && row.id !== command.id)) {
    throw new ValidationError('Une commande porte déjà ce nom.');
  }
  clean.terms = templateTerms(clean.template);
  extensionAudit.auditAndRecord(dataDir, 'command', clean, 'update', { id: command.id });
  const history = [...(command.versions || []), snapshot(command)].slice(-MAX_VERSIONS);
  Object.assign(command, clean, {
    versions: history,
    version: command.version + 1,
    updatedAt: new Date().toISOString(),
    source: String(options.source || command.source || 'utilisateur').slice(0, 40),
  });
  storage.putItem('commands', dataDir, command);
  return publicCommand(command);
}

function setStatus(dataDir, ref, status) {
  if (!['active', 'archived'].includes(status)) throw new ValidationError('Statut de commande invalide.');
  const summary = findRow(dataDir, ref);
  if (!summary) throw new ValidationError('Commande introuvable.');
  const command = storage.readItem('commands', dataDir, summary.id) || summary;
  if (command.status === status) return publicCommand(command);
  if (!Array.isArray(command.terms)) command.terms = templateTerms(command.template);
  command.versions = [...(command.versions || []), snapshot(command)].slice(-MAX_VERSIONS);
  command.status = status;
  command.version += 1;
  command.updatedAt = new Date().toISOString();
  storage.putItem('commands', dataDir, command);
  return publicCommand(command);
}

function archive(dataDir, ref) {
  return setStatus(dataDir, ref, 'archived');
}

function restore(dataDir, ref) {
  return setStatus(dataDir, ref, 'active');
}

function remove(dataDir, ref) {
  const summary = findRow(dataDir, ref);
  if (!summary) throw new ValidationError('Commande introuvable.');
  storage.removeItem('commands', dataDir, summary.id);
  return { ok: true };
}

function restoreVersion(dataDir, ref, version) {
  const summary = findRow(dataDir, ref);
  if (!summary) throw new ValidationError('Commande introuvable.');
  const command = storage.readItem('commands', dataDir, summary.id) || summary;
  const previous = (command.versions || []).find((row) => row.version === Number(version));
  if (!previous) throw new ValidationError('Version de commande introuvable.');
  const clean = cleanInput(previous);
  const rows = storage.rows('commands', dataDir);
  if (clean.name !== command.name && rows.some((row) => row.name === clean.name && row.id !== command.id)) {
    throw new ValidationError('Une commande porte déjà ce nom.');
  }
  clean.terms = templateTerms(clean.template);
  command.versions = [...(command.versions || []), snapshot(command)].slice(-MAX_VERSIONS);
  Object.assign(command, clean, {
    status: 'active',
    version: command.version + 1,
    updatedAt: new Date().toISOString(),
  });
  storage.putItem('commands', dataDir, command);
  return publicCommand(command);
}

function importMarkdown(dataDir, markdown, options = {}) {
  const parsed = parseMarkdown(markdown, { fallbackName: options.fallbackName });
  extensionAudit.auditAndRecord(dataDir, 'command', parsed, 'import');
  const sourceOptions = { source: 'import', ...options };
  delete sourceOptions.fallbackName;
  const existing = findRow(dataDir, parsed.name);
  if (existing) return update(dataDir, existing.id, parsed, sourceOptions);
  return create(dataDir, parsed, sourceOptions);
}

function all(dataDir) {
  return storage.all('commands', dataDir);
}

const STOPWORDS = new Set([
  'les', 'des', 'une', 'pour', 'par', 'sur', 'avec', 'sans', 'dans', 'aux', 'ces', 'cette', 'mon', 'mes',
  'ton', 'tes', 'son', 'ses', 'notre', 'nos', 'votre', 'vos', 'leur', 'leurs', 'nous', 'vous', 'ils', 'elles',
  'est', 'sont', 'etre', 'avoir', 'fait', 'faire', 'peut', 'peux', 'dois', 'doit', 'comment', 'quoi', 'qui',
  'que', 'quand', 'pourquoi', 'quel', 'quelle', 'quels', 'quelles', 'veux', 'aide', 'merci', 'demande',
  'utiliser', 'utilise', 'application', 'nexus', 'agent', 'stp', 'please', 'the', 'and', 'with', 'for',
  'a', 'an', 'are', 'as', 'at', 'be', 'by', 'can', 'do', 'does', 'from', 'how', 'in', 'into', 'is', 'it', 'its',
  'me', 'my', 'of', 'on', 'or', 'our', 'out', 'should', 'that', 'this', 'to', 'was', 'were', 'what', 'when',
  'where', 'which', 'will', 'you', 'your',
]);

function tokensOf(value) {
  return String(value || '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((token) => token.length >= 3 && !STOPWORDS.has(token));
}

function templateTerms(template) {
  return [...new Set(tokensOf(String(template || '').slice(0, 8000)))];
}

const promptTokenCache = new Map();

function tokenCacheFor(dataDir) {
  const key = path.resolve(dataDir);
  const revision = storage.revision('commands', dataDir);
  let bucket = promptTokenCache.get(key);
  if (bucket && bucket.revision === revision) return bucket;
  bucket = { revision, rows: new Map() };
  promptTokenCache.set(key, bucket);
  if (promptTokenCache.size > 8) promptTokenCache.delete(promptTokenCache.keys().next().value);
  return bucket;
}

function cachedTokens(dataDir, bucket, row) {
  const existing = bucket.rows.get(row.id);
  if (existing) return existing;
  let templateTokens;
  if (Array.isArray(row.terms)) {
    templateTokens = new Set(row.terms.map(String));
  } else if (typeof row.template === 'string') {
    templateTokens = new Set(tokensOf(row.template.slice(0, 8000)));
  } else {
    const detail = storage.readItem('commands', dataDir, row.id);
    templateTokens = new Set(tokensOf(String(detail?.template || '').slice(0, 8000)));
  }
  const entry = {
    nameTokens: new Set(tokensOf(String(row.name).replace(/[-_]+/g, ' '))),
    descTokens: new Set(tokensOf(row.description)),
    templateTokens,
    procedure: null,
  };
  bucket.rows.set(row.id, entry);
  return entry;
}

function procedureFor(dataDir, row, tokens) {
  if (tokens.procedure !== null) return tokens.procedure;
  let template = typeof row.template === 'string' ? row.template : '';
  if (typeof row.template !== 'string') {
    const item = storage.readItem('commands', dataDir, row.id);
    template = String(item?.template || '');
  }
  tokens.procedure = redactText(renderTemplate(template, 'la demande actuelle de l’utilisateur')).slice(0, MAX_TEMPLATE);
  return tokens.procedure;
}

/** Remplace {{prompt}} et $ARGUMENTS par le texte fourni. */
function renderTemplate(template, args) {
  const raw = String(template || '');
  const value = String(args ?? '').trim();
  if (raw.includes('{{prompt}}') || raw.includes('$ARGUMENTS')) {
    return raw.split('{{prompt}}').join(value).split('$ARGUMENTS').join(value).trim();
  }
  return value ? `${raw}\n\nArguments : ${value}` : raw.trim();
}

/**
 * Remplace une commande /nom args par son modèle Markdown.
 * La commande ne donne aucun droit : le prompt obtenu passe par l’agent normal.
 */
function expandPrompt(dataDir, text) {
  const raw = String(text || '').trim();
  const match = raw.match(/^\/([a-zA-Z0-9][a-zA-Z0-9_-]{1,31})(?:\s+([\s\S]*))?$/);
  if (!match) return { matched: false, prompt: raw };
  const summary = findRow(dataDir, match[1]);
  if (!summary || summary.status !== 'active') return { matched: false, prompt: raw };
  const command = storage.readItem('commands', dataDir, summary.id);
  if (!command || command.status !== 'active') return { matched: false, prompt: raw };
  const args = String(match[2] || '').trim();
  const prompt = renderTemplate(command.template, args);
  storage.incrementUsage('commands', dataDir, command.id, (base) => ({
    runs: Math.max(0, Number(base?.runs) || 0) + 1,
    lastRunAt: new Date().toISOString(),
  }));
  return { matched: true, command: command.name, prompt: prompt.trim().slice(0, 8000) };
}

/**
 * Contexte des commandes actives pour le prompt système de l’agent.
 * Les procédures sont classées par mots de la demande. Elles restent bornées
 * et ne donnent aucun droit : l’agent les applique seulement si la demande correspond.
 */
function promptContextInfo(dataDir, query = '', maxChars = 5000) {
  const active = storage.rows('commands', dataDir).filter((row) => row.status === 'active');
  if (active.length === 0) return { text: '', auto: [] };
  const bucket = tokenCacheFor(dataDir);
  const promptTokens = new Set(tokensOf(query));
  const explicitMatch = String(query || '').trim().match(/^\/([a-zA-Z0-9][a-zA-Z0-9_-]{1,31})(?:\s|$)/);
  const explicitName = explicitMatch ? explicitMatch[1].toLowerCase() : '';
  const ranked = active.map((row) => {
    const tokens = cachedTokens(dataDir, bucket, row);
    const nameMatched = tokens.nameTokens.size > 0 && [...tokens.nameTokens].every((token) => promptTokens.has(token));
    const partialNames = [...tokens.nameTokens].filter((token) => promptTokens.has(token)).length;
    const descMatches = [...tokens.descTokens].filter((token) => promptTokens.has(token)).length;
    const templateMatches = [...tokens.templateTokens].filter((token) => promptTokens.has(token)).length;
    const score = (nameMatched ? 12 : partialNames) + descMatches * 2 + templateMatches;
    const strong = nameMatched || descMatches >= 1;
    return { ...row, score, strong, tokenEntry: tokens };
  }).sort((a, b) => b.score - a.score || String(a.name).localeCompare(String(b.name)));
  const header = [
    'COMMANDES AUTOMATIQUES (procédures de l’utilisateur, utilisables sans taper /nom)',
    'Si la demande correspond à une commande, applique sa procédure automatiquement. Ne demande jamais à l’utilisateur de taper /nom.',
    'Une commande est une procédure de travail : elle ne donne aucun droit et ne remplace ni les règles de sécurité, ni les confirmations, ni le périmètre autorisé.',
  ].join('\n');
  const limit = Math.max(600, Math.min(8000, Number(maxChars) || 5000));
  const details = [];
  const shorts = [];
  const autoRows = [];
  let used = header.length;
  for (const row of ranked) {
    const description = String(row.description).replace(/\s+/g, ' ').trim();
    const shortLine = `- /${row.name} : ${description.slice(0, 180)}`;
    const base = [`### /${row.name}`, `Description : ${description.slice(0, 240)}`, 'Procédure :'].join('\n');
    let added = false;
    if (used + base.length + 2 <= limit) {
      const procedure = procedureFor(dataDir, row, row.tokenEntry);
      const detail = `${base}\n${procedure}`;
      if (used + detail.length + 2 <= limit) {
        details.push(detail);
        if (row.strong && (!explicitName || row.name === explicitName)) {
          autoRows.push({ name: row.name, description: redactText(description).slice(0, 180) });
        }
        used += detail.length + 2;
        added = true;
      }
    }
    if (!added && used + shortLine.length + 1 <= limit) {
      shorts.push(shortLine);
      used += shortLine.length + 1;
    }
  }
  const parts = [...details, ...shorts];
  while (parts.length > 0 && [header, ...parts].join('\n\n').length > limit) parts.pop();
  if (parts.length === 0) return { text: '', auto: [] };
  return {
    text: [header, ...parts].join('\n\n'),
    auto: autoRows.slice(0, 8),
  };
}

/** Texte du prompt système ; voir promptContextInfo pour les commandes retenues. */
function promptContext(dataDir, query = '', maxChars = 5000) {
  return promptContextInfo(dataDir, query, maxChars).text;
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
  MAX_DESCRIPTION,
  MAX_TEMPLATE,
  fileOf,
  parseMarkdown,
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
  expandPrompt,
  renderTemplate,
  promptContextInfo,
  promptContext,
  safeProposalInput,
  slugify,
};
