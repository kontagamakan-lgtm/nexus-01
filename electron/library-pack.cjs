/**
 * Bibliothèque libre free-programming-books : fiches compactes et sources indexables.
 * Le pack est en lecture seule. Aucun script ni hook. Licence CC BY 4.0.
 */
const fs = require('node:fs');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const { requiredRoot, resolveInside } = require('./paths.cjs');
const audit = require('./audit.cjs');
const docIndex = require('./doc-index.cjs');
const memory = require('./memory.cjs');
const skills = require('./skills.cjs');
const commands = require('./commands.cjs');

const FOLDER = 'Ressources/free-programming-books';
const VAULT_FOLDER = '02_Knowledge/bibliotheque';
const MAX_FICHE_CHARS = 12000;

function packRoot() {
  return path.join(__dirname, '..', 'packs', 'bibliotheque');
}

function packFile(relative) {
  const root = path.resolve(packRoot());
  const target = path.resolve(root, relative);
  if (!target.startsWith(root + path.sep)) throw new ValidationError('Chemin de bibliothèque refusé.');
  return target;
}

function readManifest() {
  try {
    return JSON.parse(fs.readFileSync(packFile('manifest.json'), 'utf8'));
  } catch {
    throw new ValidationError('Manifeste de la bibliothèque illisible.');
  }
}

function appResource(relative) {
  try {
    return fs.readFileSync(packFile(relative), 'utf8');
  } catch {
    return '';
  }
}

function targetDir(settings = {}) {
  try {
    const root = requiredRoot(settings);
    return resolveInside(root, FOLDER);
  } catch {
    return '';
  }
}

function installedAt(manifest, settings) {
  const dir = targetDir(settings);
  if (!dir) return false;
  const expected = (manifest.files || []).filter((row) => row.path.startsWith('sources/') || row.path.startsWith('fiches/'));
  return expected.length > 0 && expected.every((row) => fs.existsSync(path.join(dir, row.path)));
}

/** Catalogue lisible par l'interface : fiches compactes, sources et état d'installation. */
function list(settings = {}) {
  const manifest = readManifest();
  const destination = targetDir(settings);
  return {
    id: manifest.id,
    title: manifest.title,
    repository: manifest.repository,
    commit: manifest.commit,
    importedAt: manifest.importedAt,
    license: manifest.license,
    licenseUrl: manifest.licenseUrl,
    attribution: manifest.attribution,
    cards: manifest.cards || [],
    sources: manifest.sources || [],
    destination,
    vaultFolder: VAULT_FOLDER,
    installed: installedAt(manifest, settings),
  };
}

function vaultUsage(vault) {
  let bytes = 0;
  const walk = (dir) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        try {
          bytes += fs.statSync(full).size;
        } catch {
          // Fichier supprimé pendant la lecture.
        }
      }
    }
  };
  walk(vault);
  return bytes;
}

async function writeVaultNotes(settings, manifest) {
  const notes = [];
  const warnings = [];
  if (!settings?.obsidianEnabled || !settings?.obsidianVault) {
    return { notes, warnings, folder: '' };
  }
  const vault = path.resolve(settings.obsidianVault);
  await memory.ensureVault(vault);
  const folder = path.join(vault, VAULT_FOLDER);
  fs.mkdirSync(folder, { recursive: true });
  const limitMb = Math.max(1, Number(settings.brainLimitMb) || 500);
  const limitBytes = limitMb * 1024 * 1024;
  let used = vaultUsage(vault);
  for (const card of manifest.cards || []) {
    const source = packFile(`fiches/${card.file}`);
    const content = fs.readFileSync(source, 'utf8');
    if (content.length > MAX_FICHE_CHARS) {
      warnings.push(`Fiche ignorée (trop longue) : ${card.file}`);
      continue;
    }
    const target = resolveInside(vault, `${VAULT_FOLDER}/${card.file}`);
    const bytes = Buffer.byteLength(content, 'utf8');
    const existing = fs.existsSync(target) ? fs.statSync(target).size : 0;
    if (used - existing + bytes > limitBytes) {
      warnings.push(`Cerveau plein : fiche non écrite ${card.file}`);
      continue;
    }
    fs.writeFileSync(target, content, 'utf8');
    used += bytes - existing;
    notes.push({ file: card.file, path: target });
  }
  return { notes, warnings, folder: VAULT_FOLDER };
}

function importStarterItems(dataDir) {
  const imported = [];
  const skipped = [];
  const skillMarkdown = appResource('app/competences/bibliotheque-ressources.md');
  if (skillMarkdown) {
    const existing = skills.list(dataDir).find((row) => row.name === 'bibliotheque-ressources');
    if (existing && existing.source !== 'bibliotheque') {
      skipped.push({ kind: 'skill', name: 'bibliotheque-ressources', reason: 'existing' });
    } else {
      const saved = skills.importMarkdown(dataDir, skillMarkdown, { source: 'bibliotheque' });
      imported.push({ kind: 'skill', id: saved.id, name: saved.name });
    }
  }
  const commandMarkdown = appResource('app/commandes/ressource.md');
  if (commandMarkdown) {
    const existing = commands.list(dataDir).find((row) => row.name === 'ressource');
    if (existing && existing.source !== 'bibliotheque') {
      skipped.push({ kind: 'command', name: 'ressource', reason: 'existing' });
    } else {
      const saved = commands.importMarkdown(dataDir, commandMarkdown, { source: 'bibliotheque' });
      imported.push({ kind: 'command', id: saved.id, name: saved.name });
    }
  }
  return { imported, skipped };
}

/**
 * Installe les fiches et sources dans le dossier autorisé, ajoute les notes au cerveau
 * si Obsidian est activé, importe la commande /ressource et la compétence associée,
 * puis construit l'index documentaire local.
 */
async function install(dataDir, settings = {}) {
  const manifest = readManifest();
  const root = requiredRoot(settings);
  const target = resolveInside(root, FOLDER);
  fs.mkdirSync(target, { recursive: true });
  const packFiles = (manifest.files || []).filter(
    (row) =>
      row.path.startsWith('sources/') ||
      row.path.startsWith('fiches/') ||
      row.path === 'LICENSE' ||
      row.path === 'NOTICE.md',
  );
  let copied = 0;
  for (const row of packFiles) {
    const source = packFile(row.path);
    const destination = resolveInside(target, row.path);
    fs.mkdirSync(path.dirname(destination), { recursive: true });
    fs.copyFileSync(source, destination);
    copied += 1;
  }
  fs.copyFileSync(packFile('manifest.json'), resolveInside(target, 'manifest.json'));
  copied += 1;
  const warnings = [];
  const vault = await writeVaultNotes(settings, manifest);
  warnings.push(...vault.warnings);
  const app = importStarterItems(dataDir);
  let index = null;
  try {
    index = await docIndex.build(dataDir, settings, FOLDER);
  } catch (err) {
    warnings.push(`Index documentaire non construit : ${String(err?.message || 'erreur').slice(0, 160)}`);
  }
  audit.logEvent(dataDir, 'library_installed', {
    commit: manifest.commit,
    files: copied,
    notes: vault.notes.length,
    indexedFiles: index?.files || 0,
    appItems: app.imported.map((row) => `${row.kind}:${row.name}`),
    warnings: warnings.length,
  });
  return {
    ok: Boolean(index) && warnings.every((line) => !line.startsWith('Index documentaire')),
    installed: true,
    destination: target,
    files: copied,
    cards: (manifest.cards || []).length,
    notes: vault.notes.map((row) => row.file),
    vaultFolder: vault.folder,
    app,
    index,
    warnings,
    attribution: manifest.attribution,
  };
}

module.exports = {
  FOLDER,
  VAULT_FOLDER,
  MAX_FICHE_CHARS,
  packRoot,
  readManifest,
  list,
  install,
  importStarterItems,
};
