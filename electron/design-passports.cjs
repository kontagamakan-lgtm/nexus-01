/**
 * Passeports de modèles Design DNA.
 * Stockage dans les artefacts chiffrés existants et, sur demande, dans le cerveau Obsidian.
 * Aucun nouvel outil agent, aucune base de données séparée.
 */
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const { redactText } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');
const audit = require('./audit.cjs');
const memory = require('./memory.cjs');

const MAX_PASSPORTS = 100;
const MAX_FIELD = 300;
const MAX_MODEL = 2500;
const MAX_LIST_ITEMS = 8;
const MAX_ITEM_CHARS = 240;
const MAX_QUERY = 200;
const MAX_LIST = 100;
const MAX_MARKDOWN = 11500;
const MATURITIES = ['brouillon', 'structuré', 'vérifié', 'archivé'];
const STORAGES = ['artifact', 'obsidian'];

function fileOf(dataDir) {
  return path.join(path.resolve(dataDir), 'design-passports.json');
}

function emptyStore() {
  return { version: 1, items: [] };
}

function load(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(fileOf(dataDir)));
    return {
      version: 1,
      items: Array.isArray(parsed?.items) ? parsed.items : [],
    };
  } catch {
    return emptyStore();
  }
}

function saveStore(dataDir, store) {
  artifacts.writeText(fileOf(dataDir), JSON.stringify({
    version: 1,
    items: (Array.isArray(store.items) ? store.items : []).slice(-MAX_PASSPORTS),
  }, null, 2));
}

function cleanText(value, max, label) {
  const text = redactText(String(value ?? '').replace(/\r\n/g, '\n').trim());
  if (text.length > max) throw new ValidationError(`${label} dépasse ${max} caractères.`);
  return text;
}

function toLines(value, label) {
  const raw = Array.isArray(value) ? value : String(value ?? '').split(/\r?\n/);
  const out = [];
  for (const row of raw) {
    const text = cleanText(String(row ?? '').replace(/\s+/g, ' '), MAX_ITEM_CHARS, label);
    if (!text) continue;
    out.push(text);
    if (out.length > MAX_LIST_ITEMS) throw new ValidationError(`${label} dépasse ${MAX_LIST_ITEMS} éléments.`);
  }
  return out;
}

function normalize(value) {
  return String(value ?? '')
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase();
}

function markdownOf(record) {
  const lines = [
    `# Passeport design — ${record.name}`,
    '',
    `- Identifiant : ${record.id}`,
    `- Version : ${record.version}`,
    `- Propriétaire : ${record.owner || 'non renseigné'}`,
    `- Maturité : ${record.maturity}`,
    `- Canvas : ${record.canvas || 'inconnu'}`,
    `- Rendu épinglé : ${record.renderer || 'non vérifié'}`,
    `- Licence : ${record.license || 'non renseignée'}`,
    `- Source : ${record.source || 'non renseignée'}`,
    `- Empreinte de référence : ${record.referenceHash || 'non renseignée'}`,
    `- Date : ${record.createdAt}`,
    '',
  ];
  if (record.model) lines.push('## Modèle', '', record.model, '');
  const section = (title, rows) => {
    lines.push(`## ${title}`, '');
    if (rows.length === 0) lines.push('- Non renseigné.');
    else for (const row of rows) lines.push(`- ${row}`);
    lines.push('');
  };
  section('Décisions', record.decisions);
  section('Limites', record.limits);
  section('Preuves', record.proofs);
  return lines.join('\n').trim();
}

/** Enregistre un nouveau passeport après validation. Aucune opération automatique. */
async function save(dataDir, settings = {}, input = {}) {
  const name = cleanText(input.name, 120, 'Le nom du modèle');
  if (!name) throw new ValidationError('Le nom du modèle est obligatoire.');
  const version = cleanText(input.version || '1.0.0', 40, 'La version') || '1.0.0';
  const owner = cleanText(input.owner, 120, 'Le propriétaire');
  const maturityRaw = cleanText(input.maturity || 'brouillon', 40, 'La maturité') || 'brouillon';
  const maturity = MATURITIES.includes(maturityRaw) ? maturityRaw : '';
  if (!maturity) throw new ValidationError(`Maturité invalide (${MATURITIES.join(', ')}).`);
  const canvas = cleanText(input.canvas, MAX_FIELD, 'Le canvas');
  const renderer = cleanText(input.renderer, MAX_FIELD, 'Le rendu épinglé');
  const license = cleanText(input.license, 160, 'La licence');
  const source = cleanText(input.source, MAX_FIELD, 'La source');
  const model = cleanText(input.model, MAX_MODEL, 'Le modèle');
  const decisions = toLines(input.decisions, 'Les décisions');
  const limits = toLines(input.limits, 'Les limites');
  const proofs = toLines(input.proofs, 'Les preuves');
  let referenceHash = cleanText(input.referenceHash, 80, 'L’empreinte de référence');
  if (referenceHash) {
    if (!/^[a-f0-9]{64}$/i.test(referenceHash)) throw new ValidationError('Empreinte de référence invalide (SHA-256 attendu).');
    referenceHash = referenceHash.toLowerCase();
  }
  const storageRaw = cleanText(input.storage || 'artifact', 20, 'Le stockage') || 'artifact';
  const storage = STORAGES.includes(storageRaw) ? storageRaw : '';
  if (!storage) throw new ValidationError('Stockage invalide (artifact ou obsidian).');
  if (storage === 'obsidian') {
    const vault = String(settings?.obsidianVault || '').trim();
    if (!settings?.obsidianEnabled || !vault || !path.isAbsolute(vault)) {
      throw new ValidationError('Le cerveau Obsidian doit être activé pour enregistrer ce passeport.');
    }
  }

  const id = `psp-${Date.now().toString(36)}-${crypto.randomBytes(3).toString('hex')}`;
  const now = new Date().toISOString();
  const record = {
    id,
    name,
    version,
    owner,
    maturity,
    canvas,
    renderer,
    license,
    source,
    referenceHash,
    model,
    decisions,
    limits,
    proofs,
    storage,
    notePath: '',
    createdAt: now,
  };

  const markdown = markdownOf(record);
  if (markdown.length > MAX_MARKDOWN) throw new ValidationError(`Le passeport dépasse ${MAX_MARKDOWN} caractères.`);

  if (storage === 'obsidian') {
    const saved = await memory.rememberKnowledge(settings, {
      title: `Passeport design — ${name} (${version})`,
      body: markdown,
      tags: ['design-dna', 'passeport', 'modele'],
      source: `Design DNA · ${id}`,
    });
    if (!saved?.written) {
      throw new ValidationError('Écriture de la note Obsidian impossible (cerveau plein ou dossier indisponible).');
    }
    const root = path.resolve(String(settings.obsidianVault));
    record.notePath = path.relative(root, saved.path).replace(/\\/g, '/');
  }

  const store = load(dataDir);
  if (store.items.length >= MAX_PASSPORTS) throw new ValidationError(`Limite de ${MAX_PASSPORTS} passeports atteinte.`);
  store.items.push(record);
  saveStore(dataDir, store);
  audit.logEvent(dataDir, 'design_passport_saved', {
    id: record.id,
    maturity: record.maturity,
    storage: record.storage,
    note: Boolean(record.notePath),
  });
  return record;
}

/** Liste et recherche les passeports sans modifier les données. */
function list(dataDir, settings = {}, input = {}) {
  const query = normalize(String(input?.query || '').trim().slice(0, MAX_QUERY));
  const tokens = query.split(/\s+/).filter(Boolean);
  const store = load(dataDir);
  let items = store.items.slice().sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
  if (tokens.length > 0) {
    items = items.filter((row) => {
      const haystack = normalize([
        row.id,
        row.name,
        row.version,
        row.owner,
        row.maturity,
        row.canvas,
        row.renderer,
        row.license,
        row.source,
        row.referenceHash,
        row.model,
        ...(Array.isArray(row.decisions) ? row.decisions : []),
        ...(Array.isArray(row.limits) ? row.limits : []),
        ...(Array.isArray(row.proofs) ? row.proofs : []),
      ].join(' '));
      return tokens.every((token) => haystack.includes(token));
    });
  }
  const requested = Number(input?.limit);
  const limit = Number.isFinite(requested) ? Math.max(1, Math.min(MAX_LIST, Math.round(requested))) : MAX_LIST;
  const matched = items.length;
  items = items.slice(0, limit);
  return {
    items,
    total: store.items.length,
    matched,
    obsidianEnabled: Boolean(settings?.obsidianEnabled && settings?.obsidianVault),
    limits: { maxPassports: MAX_PASSPORTS },
  };
}

function get(dataDir, id) {
  const wanted = String(id || '').trim();
  if (!wanted) return null;
  return load(dataDir).items.find((row) => row.id === wanted) || null;
}

module.exports = {
  MATURITIES,
  STORAGES,
  MAX_PASSPORTS,
  fileOf,
  load,
  save,
  list,
  get,
  markdownOf,
};
