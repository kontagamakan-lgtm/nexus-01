/**
 * Pack Markdown AAS adapté : 14 méthodes françaises, sans script ni hook.
 * Sources et licences détaillées dans packs/aas/NOTICE.md.
 * Synchronisé automatiquement au démarrage, import manuel disponible, après audit.
 * N’écrase jamais une entrée existante.
 * Les empreintes sont vérifiées avec le manifeste du pack et épinglées après import.
 */
const fs = require('node:fs');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const audit = require('./audit.cjs');
const skills = require('./skills.cjs');
const extensionAudit = require('./extension-audit.cjs');
const packManifest = require('./pack-manifest.cjs');

const ATTRIBUTION = 'Adapté de Agentic Awesome Skills (github.com/sickn33/agentic-awesome-skills) : contenus originaux sous CC BY 4.0 ; sources tierces MIT, Apache-2.0 ou CC0-1.0 ; source recallmax à licence non établie. Textes français réécrits pour NEXUS-01.';
const LICENSE = 'Licences mixtes (voir NOTICE)';
const MAX_IMPORT_ITEMS = 20;

function packRoot() {
  return path.join(__dirname, '..', 'packs', 'aas');
}

function meta() {
  return {
    id: 'aas',
    title: 'Pack AAS adapté',
    version: '1.0.0',
    license: LICENSE,
    attribution: ATTRIBUTION,
  };
}

function readPackFile(relative) {
  const root = packRoot();
  const target = path.resolve(root, relative);
  if (!target.startsWith(path.resolve(root) + path.sep)) throw new ValidationError('Chemin de pack refusé.');
  return fs.readFileSync(target, 'utf8');
}

function readPackDir(dir) {
  try {
    return fs.readdirSync(dir).filter((name) => name.endsWith('.md')).sort();
  } catch {
    return [];
  }
}

function describeItem(kind, file, markdown) {
  const name = path.basename(file, '.md');
  const id = `${kind}:${name}`;
  try {
    const parsed = skills.parseMarkdown(markdown);
    const auditResult = extensionAudit.auditExtension('skill', parsed);
    const chars = parsed.body.length;
    const maxChars = skills.MAX_BODY;
    return {
      id,
      kind,
      file,
      name: parsed.name,
      title: parsed.title,
      description: parsed.description,
      chars,
      maxChars,
      sha256: packManifest.sha256(markdown),
      valid: !auditResult.blocked,
      error: auditResult.blocked ? extensionAudit.refusalMessage(auditResult).slice(0, 200) : '',
      findings: auditResult.findings.map((row) => row.code),
    };
  } catch (err) {
    return {
      id,
      kind,
      file,
      name,
      title: name,
      description: '',
      chars: markdown.length,
      maxChars: skills.MAX_BODY,
      sha256: packManifest.sha256(markdown),
      valid: false,
      error: String(err?.message || 'Fichier de pack illisible.').slice(0, 200),
      findings: [],
    };
  }
}

function list() {
  const root = packRoot();
  const items = [];
  for (const file of readPackDir(path.join(root, 'skills'))) {
    const relative = `skills/${file}`;
    items.push(describeItem('skill', relative, readPackFile(relative)));
  }
  const declared = packManifest.readManifest(root);
  const verification = declared ? packManifest.verifyManifest(root, declared) : { ok: false, problems: ['Manifeste absent.'], checked: 0 };
  return {
    id: 'aas',
    title: 'Pack AAS adapté',
    version: declared?.packVersion || meta().version,
    license: LICENSE,
    attribution: ATTRIBUTION,
    manifest: declared,
    manifestStatus: verification,
    items,
    limits: {
      maxSkills: skills.MAX_SKILLS,
      maxCommands: 0,
      maxSkillChars: skills.MAX_BODY,
      maxCommandChars: 0,
      maxImportItems: MAX_IMPORT_ITEMS,
    },
  };
}

/** Import d’éléments du pack (manuel ou synchronisation au démarrage ; tous si items est vide). */
function importItems(dataDir, input = {}) {
  const catalog = list();
  if (!catalog.manifestStatus.ok) {
    audit.logEvent(dataDir, 'aas_import_blocked', { problems: catalog.manifestStatus.problems.slice(0, 5) });
    throw new ValidationError(`Manifeste du pack invalide : ${catalog.manifestStatus.problems[0] || 'empreinte différente'}.`);
  }
  const wanted = Array.isArray(input.items) && input.items.length > 0
    ? input.items.map((id) => String(id)).slice(0, MAX_IMPORT_ITEMS)
    : catalog.items.map((item) => item.id).slice(0, MAX_IMPORT_ITEMS);
  const imported = [];
  const skipped = [];
  const errors = [];
  let skillCount = skills.list(dataDir).length;
  for (const id of wanted) {
    const item = catalog.items.find((row) => row.id === id);
    if (!item) {
      errors.push({ id, error: 'Élément inconnu.' });
      continue;
    }
    if (!item.valid) {
      errors.push({ id, kind: item.kind, name: item.name, error: item.error || 'Élément non conforme.' });
      continue;
    }
    const markdown = readPackFile(item.file);
    const pinCheck = packManifest.verifyPin(dataDir, { pack: 'aas', kind: item.kind, name: item.name, sha256: item.sha256 });
    if (!pinCheck.ok && input.allowRepin !== true) {
      errors.push({ id, kind: item.kind, name: item.name, error: 'Empreinte différente de l’épingle locale : réimportation refusée.' });
      continue;
    }
    const existing = skills.list(dataDir).find((row) => row.name === item.name);
    if (existing) {
      skipped.push({ kind: item.kind, name: item.name, reason: existing.source === 'aas' ? 'already_imported' : 'existing' });
      continue;
    }
    if (skillCount >= skills.MAX_SKILLS) {
      skipped.push({ kind: item.kind, name: item.name, reason: 'limit' });
      continue;
    }
    try {
      const saved = skills.importMarkdown(dataDir, markdown, { source: 'aas' });
      skillCount += 1;
      packManifest.pinItem(dataDir, { pack: 'aas', kind: item.kind, name: item.name, sha256: item.sha256, version: catalog.version });
      imported.push({ kind: item.kind, id: saved.id, name: saved.name, sha256: item.sha256 });
    } catch (err) {
      errors.push({ id, kind: item.kind, name: item.name, error: String(err?.message || 'Import impossible.').slice(0, 200) });
    }
  }
  audit.logEvent(dataDir, 'aas_import', {
    imported: imported.map((row) => `${row.kind}:${row.name}`),
    skipped,
    errors: errors.map((row) => ({ id: row.id, error: row.error })),
  });
  return { imported, skipped, errors, attribution: ATTRIBUTION, manifest: catalog.manifestStatus };
}

module.exports = { ATTRIBUTION, LICENSE, MAX_IMPORT_ITEMS, packRoot, list, importItems };
