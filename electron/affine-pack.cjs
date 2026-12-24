/**
 * Pack Markdown statique « AFFiNE » inspiré des concepts publics d’AFFiNE (MIT).
 * Synchronisé automatiquement au démarrage, import manuel disponible, sans script ni asset.
 * Audit avant import, aucune entrée écrasée.
 * Les empreintes sont vérifiées avec le manifeste du pack et épinglées après import.
 * Source distincte de l’auto-évolution : aucune écriture dans les fichiers d’évolution.
 */
const fs = require('node:fs');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const audit = require('./audit.cjs');
const skills = require('./skills.cjs');
const commands = require('./commands.cjs');
const extensionAudit = require('./extension-audit.cjs');
const packManifest = require('./pack-manifest.cjs');

const ATTRIBUTION = 'Adapté en français des concepts publics d’AFFiNE (github.com/toeverything/affine), Copyright (c) 2022-present TOEVERYTHING PTE. LTD. and affiliates, licence MIT. Compétences et commandes originales pour NEXUS-01 ; aucun code serveur, aucun script, aucun asset.';
const MAX_IMPORT_ITEMS = 20;

function packRoot() {
  return path.join(__dirname, '..', 'packs', 'affine');
}

function meta() {
  return {
    id: 'affine',
    title: 'Pack AFFiNE',
    version: '1.0.0',
    license: 'MIT',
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
    const parsed = kind === 'skill' ? skills.parseMarkdown(markdown) : commands.parseMarkdown(markdown);
    const auditResult = extensionAudit.auditExtension(kind, parsed);
    const chars = kind === 'skill' ? parsed.body.length : parsed.template.length;
    const maxChars = kind === 'skill' ? skills.MAX_BODY : commands.MAX_TEMPLATE;
    return {
      id,
      kind,
      file,
      name: parsed.name,
      title: kind === 'skill' ? parsed.title : `/${parsed.name}`,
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
      maxChars: kind === 'skill' ? skills.MAX_BODY : commands.MAX_TEMPLATE,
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
  for (const file of readPackDir(path.join(root, 'commands'))) {
    const relative = `commands/${file}`;
    items.push(describeItem('command', relative, readPackFile(relative)));
  }
  const declared = packManifest.readManifest(root);
  const verification = declared
    ? packManifest.verifyManifest(root, declared)
    : { ok: false, problems: ['Manifeste absent.'], checked: 0 };
  return {
    id: meta().id,
    title: meta().title,
    version: declared?.packVersion || meta().version,
    license: meta().license,
    attribution: ATTRIBUTION,
    manifest: declared,
    manifestStatus: verification,
    items,
    limits: {
      maxSkills: skills.MAX_SKILLS,
      maxCommands: commands.MAX_COMMANDS,
      maxSkillChars: skills.MAX_BODY,
      maxCommandChars: commands.MAX_TEMPLATE,
      maxImportItems: MAX_IMPORT_ITEMS,
    },
  };
}

/** Import d’éléments du pack (manuel ou synchronisation au démarrage ; tous si items est vide). */
function importItems(dataDir, input = {}) {
  const catalog = list();
  if (!catalog.manifestStatus.ok) {
    audit.logEvent(dataDir, 'affine_import_blocked', {
      problems: catalog.manifestStatus.problems.slice(0, 5),
    });
    throw new ValidationError(`Manifeste du pack invalide : ${catalog.manifestStatus.problems[0] || 'empreinte différente'}.`);
  }
  const wanted = Array.isArray(input.items) && input.items.length > 0
    ? input.items.map((id) => String(id)).slice(0, MAX_IMPORT_ITEMS)
    : catalog.items.map((item) => item.id).slice(0, MAX_IMPORT_ITEMS);
  const imported = [];
  const skipped = [];
  const errors = [];
  let skillCount = skills.list(dataDir).length;
  let commandCount = commands.list(dataDir).length;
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
    const pinCheck = packManifest.verifyPin(dataDir, {
      pack: 'affine',
      kind: item.kind,
      name: item.name,
      sha256: item.sha256,
    });
    if (!pinCheck.ok && input.allowRepin !== true) {
      errors.push({ id, kind: item.kind, name: item.name, error: 'Empreinte différente de l’épingle locale : réimportation refusée.' });
      continue;
    }
    if (item.kind === 'skill') {
      const existing = skills.list(dataDir).find((row) => row.name === item.name);
      if (existing) {
        skipped.push({ kind: item.kind, name: item.name, reason: existing.source === 'affine' ? 'already_imported' : 'existing' });
        continue;
      }
      if (skillCount >= skills.MAX_SKILLS) {
        skipped.push({ kind: item.kind, name: item.name, reason: 'limit' });
        continue;
      }
      try {
        const saved = skills.importMarkdown(dataDir, markdown, { source: 'affine' });
        skillCount += 1;
        packManifest.pinItem(dataDir, {
          pack: 'affine',
          kind: 'skill',
          name: item.name,
          sha256: item.sha256,
          version: catalog.version,
        });
        imported.push({ kind: item.kind, id: saved.id, name: saved.name, sha256: item.sha256 });
      } catch (err) {
        errors.push({ id, kind: item.kind, name: item.name, error: String(err?.message || 'Import impossible.').slice(0, 200) });
      }
    } else {
      const existing = commands.list(dataDir).find((row) => row.name === item.name);
      if (existing) {
        skipped.push({ kind: item.kind, name: item.name, reason: existing.source === 'affine' ? 'already_imported' : 'existing' });
        continue;
      }
      if (commandCount >= commands.MAX_COMMANDS) {
        skipped.push({ kind: item.kind, name: item.name, reason: 'limit' });
        continue;
      }
      try {
        const saved = commands.importMarkdown(dataDir, markdown, { source: 'affine' });
        commandCount += 1;
        packManifest.pinItem(dataDir, {
          pack: 'affine',
          kind: 'command',
          name: item.name,
          sha256: item.sha256,
          version: catalog.version,
        });
        imported.push({ kind: item.kind, id: saved.id, name: saved.name, sha256: item.sha256 });
      } catch (err) {
        errors.push({ id, kind: item.kind, name: item.name, error: String(err?.message || 'Import impossible.').slice(0, 200) });
      }
    }
  }
  audit.logEvent(dataDir, 'affine_import', {
    imported: imported.map((row) => `${row.kind}:${row.name}`),
    skipped,
    errors: errors.map((row) => ({ id: row.id, error: row.error })),
  });
  return { imported, skipped, errors, attribution: ATTRIBUTION, manifest: catalog.manifestStatus };
}

module.exports = { ATTRIBUTION, MAX_IMPORT_ITEMS, meta, packRoot, list, importItems };
