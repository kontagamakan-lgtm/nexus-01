const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');
const artifacts = require('./artifacts.cjs');
const store = require('./store.cjs');

const MAX_BRAIN_BYTES = 100 * 1024 * 1024;

function backupsDir(dataDir) {
  return path.join(dataDir, 'backups');
}

function isInside(baseDir, target, allowSame = false) {
  const rel = path.relative(baseDir, target);
  if (!rel) return allowSame;
  return rel !== '..' && !rel.startsWith(`..${path.sep}`) && !path.isAbsolute(rel);
}

/** Verifie qu'un chemin de manifeste reste un chemin relatif simple, sans sortie de dossier. */
function safeRelativePath(value) {
  if (typeof value !== 'string' || !value || value.includes('\0')) return null;
  const normalized = value.replace(/\\/g, '/');
  if (normalized.startsWith('/') || /^[a-zA-Z]:/.test(normalized)) return null;
  const parts = normalized.split('/');
  if (parts.some((part) => !part || part === '.' || part === '..')) return null;
  return parts.join('/');
}

function resolveInside(baseDir, value) {
  const rel = safeRelativePath(value);
  if (!rel) return null;
  const base = path.resolve(baseDir);
  const target = path.resolve(base, ...rel.split('/'));
  if (!isInside(base, target)) return null;
  return { rel, file: target };
}

function isRealInside(baseDir, target, allowSame = false) {
  try {
    const base = fs.realpathSync(baseDir);
    const real = fs.realpathSync(target);
    return isInside(base, real, allowSame);
  } catch {
    return false;
  }
}

/** Verifie aussi les dossiers parents deja presents pour bloquer les liens symboliques. */
function safeDestination(baseDir, value) {
  const resolved = resolveInside(baseDir, value);
  if (!resolved) return null;
  const base = path.resolve(baseDir);
  const parts = resolved.rel.split('/');
  let cursor = base;
  for (const part of parts.slice(0, -1)) {
    cursor = path.join(cursor, part);
    let stat;
    try {
      stat = fs.lstatSync(cursor);
    } catch {
      break;
    }
    if (stat.isSymbolicLink() || !stat.isDirectory()) return null;
  }
  return resolved;
}

function hashFile(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function dirSize(dir, max = MAX_BRAIN_BYTES + 1) {
  let total = 0;
  const walk = (current) => {
    if (total > max) return;
    let entries;
    try {
      entries = fs.readdirSync(current, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(current, entry.name);
      if (entry.isDirectory()) walk(full);
      else if (entry.isFile()) {
        try {
          total += fs.statSync(full).size;
        } catch {
          // Fichier disparu.
        }
      }
    }
  };
  walk(dir);
  return total;
}

function collectFiles(dataDir, list, base, excluded) {
  if (!fs.existsSync(base)) return;
  const stat = fs.statSync(base);
  if (stat.isFile()) {
    list.push(base);
    return;
  }
  if (!stat.isDirectory()) return;
  for (const entry of fs.readdirSync(base, { withFileTypes: true })) {
    if (entry.isSymbolicLink()) continue;
    const full = path.join(base, entry.name);
    const rel = path.relative(dataDir, full).replace(/\\/g, '/');
    if (excluded.some((prefix) => rel === prefix || rel.startsWith(`${prefix}/`))) continue;
    if (entry.isDirectory()) collectFiles(dataDir, list, full, excluded);
    else if (entry.isFile()) list.push(full);
  }
}

function copyInto(source, dest) {
  fs.mkdirSync(path.dirname(dest), { recursive: true });
  fs.cpSync(source, dest, { recursive: true, dereference: false, errorOnExist: false });
}

function create(dataDir, options = {}) {
  const dir = path.resolve(dataDir);
  fs.mkdirSync(backupsDir(dir), { recursive: true });
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const name = `sauvegarde-${stamp}`;
  const target = path.join(backupsDir(dir), name);
  fs.mkdirSync(target, { recursive: true });
  const excluded = ['backups', 'browser-shot', 'traces/tmp', 'nexus-01.log.old'];
  const files = [];
  for (const item of [
    'nexus-01-data.json',
    'nexus-key.enc',
    'vault.enc',
    'vault-audit.jsonl',
    'project-memory.json',
    'memory-bank.json',
    'sculta-library.json',
    'skills.json',
    'commands.json',
    'skills-usage.json',
    'commands-usage.json',
    'skills',
    'commands',
    'snapshots.json',
    'trusted-projects.json',
    'hooks.json',
    'connections.json',
    'proposals.json',
    'schedules.json',
    'metrics.jsonl',
    'budget.json',
    'model-key-pools.json',
    'infisical.json',
    'affine-docs.json',
    'telegram-brain.json',
    'evolution.json',
    'instincts.json',
    'evals.json',
    'skill-review.json',
    'context-checkpoints.jsonl',
    'doc-index.sqlite',
    'doc-index.json',
    'agent-runs',
    'browser-journal.json',
    'backup-status.json',
    'notifications.json',
    'autonomy.json',
    'transactions',
    'browser-shots',
    'traces',
    'audit',
    'evolution',
    'context-archives',
    'snapshots',
  ]) {
    const full = path.join(dir, item);
    if (fs.existsSync(full)) collectFiles(dir, files, full, excluded);
  }
  const warnings = [];
  if (options.brainDir && fs.existsSync(options.brainDir)) {
    const size = dirSize(options.brainDir);
    if (size <= MAX_BRAIN_BYTES) {
      collectFiles(dir, files, options.brainDir, []);
      // Le cerveau est copié à part pour ne pas mélanger les chemins relatifs.
      const brainTarget = path.join(target, 'cerveau');
      fs.cpSync(options.brainDir, brainTarget, { recursive: true, dereference: false, errorOnExist: false });
    } else {
      warnings.push('Cerveau non copié : dossier trop volumineux (plus de 100 Mo).');
    }
  }
  const manifestFiles = [];
  for (const file of files) {
    try {
      const rel = path.relative(dir, file).replace(/\\/g, '/');
      if (rel.startsWith('..') || path.isAbsolute(rel)) continue;
      const dest = path.join(target, rel);
      copyInto(file, dest);
      const stat = fs.statSync(dest);
      manifestFiles.push({ path: rel, size: stat.size, sha256: hashFile(dest) });
    } catch {
      warnings.push(`Fichier ignoré : ${path.basename(file)}.`);
    }
  }
  let brainIncluded = false;
  const brainFiles = [];
  const brainTarget = path.join(target, 'cerveau');
  if (options.brainDir && fs.existsSync(brainTarget)) {
    brainIncluded = true;
    const collected = [];
    collectFiles(brainTarget, collected, brainTarget, []);
    for (const file of collected) {
      try {
        const rel = path.relative(brainTarget, file).replace(/\\/g, '/');
        if (!rel || rel.startsWith('..') || path.isAbsolute(rel)) continue;
        const stat = fs.statSync(file);
        brainFiles.push({ path: rel, size: stat.size, sha256: hashFile(file) });
      } catch {
        // Fichier du cerveau ignoré.
      }
    }
  }
  const manifest = {
    version: 1,
    name,
    createdAt: new Date().toISOString(),
    files: manifestFiles,
    brainIncluded,
    brainFiles,
    artifactsEncrypted: artifacts.isSealedMode(),
    warnings,
  };
  fs.writeFileSync(path.join(target, 'manifest.json'), JSON.stringify(manifest, null, 2), 'utf8');
  const bytes = manifestFiles.reduce((sum, row) => sum + row.size, 0) + brainFiles.reduce((sum, row) => sum + row.size, 0);
  return { ok: true, name, dir: target, files: manifestFiles.length, bytes, brainIncluded, brainFiles: brainFiles.length, warnings };
}

function list(dataDir) {
  const base = backupsDir(dataDir);
  let names = [];
  try {
    names = fs.readdirSync(base, { withFileTypes: true }).filter((entry) => entry.isDirectory()).map((entry) => entry.name);
  } catch {
    return [];
  }
  const rows = [];
  for (const name of names) {
    try {
      const manifest = JSON.parse(fs.readFileSync(path.join(base, name, 'manifest.json'), 'utf8'));
      rows.push({
        name,
        createdAt: manifest.createdAt || '',
        files: (Array.isArray(manifest.files) ? manifest.files.length : 0) + (Array.isArray(manifest.brainFiles) ? manifest.brainFiles.length : 0),
        bytes: (manifest.files || []).reduce((sum, row) => sum + (row.size || 0), 0) + (manifest.brainFiles || []).reduce((sum, row) => sum + (row.size || 0), 0),
        brainIncluded: Boolean(manifest.brainIncluded),
        warnings: manifest.warnings || [],
      });
    } catch {
      // Dossier incomplet : ignoré.
    }
  }
  return rows.sort((a, b) => String(b.createdAt).localeCompare(String(a.createdAt)));
}

function safeName(name) {
  const text = String(name || '');
  if (!/^[a-zA-Z0-9._-]{1,120}$/.test(text) || text === '.' || text === '..') {
    throw new ValidationError('Nom de sauvegarde invalide.');
  }
  return text;
}

async function drill(dataDir, name) {
  const dir = path.resolve(dataDir);
  const safe = safeName(name);
  const source = path.join(backupsDir(dir), safe);
  if (!fs.existsSync(source)) throw new ValidationError('Sauvegarde introuvable.');
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(source, 'manifest.json'), 'utf8'));
  } catch {
    throw new ValidationError('Manifeste illisible.');
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new ValidationError('Manifeste illisible.');
  }
  const temp = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-drill-'));
  const problems = [];
  let checked = 0;
  try {
    const files = Array.isArray(manifest.files) ? manifest.files : [];
    for (const row of files) {
      const rawPath = row && typeof row === 'object' ? row.path : '';
      const resolved = resolveInside(source, rawPath);
      if (!resolved) {
        problems.push(`Chemin refusé : ${String(rawPath)}`);
        continue;
      }
      const rel = resolved.rel;
      const src = resolved.file;
      const destInfo = resolveInside(temp, rel);
      if (!destInfo) {
        problems.push(`Chemin refusé : ${rel}`);
        continue;
      }
      const dest = destInfo.file;
      if (!fs.existsSync(src)) {
        problems.push(`Fichier manquant : ${rel}`);
        continue;
      }
      if (!isRealInside(source, src)) {
        problems.push(`Chemin refusé : ${rel}`);
        continue;
      }
      fs.mkdirSync(path.dirname(dest), { recursive: true });
      fs.copyFileSync(src, dest);
      if (hashFile(dest) !== row.sha256) {
        problems.push(`Empreinte différente : ${rel}`);
      }
      checked += 1;
    }
    const dataFile = path.join(temp, 'nexus-01-data.json');
    if (fs.existsSync(dataFile)) {
      try {
        const parsed = JSON.parse(artifacts.readText(dataFile));
        if (!parsed || typeof parsed !== 'object') problems.push('Fichier de données invalide.');
      } catch {
        problems.push('Fichier de données illisible.');
      }
    }
    const memoryFile = path.join(temp, 'project-memory.json');
    if (fs.existsSync(memoryFile)) {
      try {
        const parsed = JSON.parse(artifacts.readText(memoryFile));
        if (!Array.isArray(parsed.notes)) problems.push('Mémoire projet illisible.');
      } catch {
        problems.push('Mémoire projet illisible.');
      }
    }
    if (fs.existsSync(path.join(source, 'vault.enc'))) {
      try {
        const raw = JSON.parse(fs.readFileSync(path.join(source, 'vault.enc'), 'utf8'));
        if (raw.magic !== 'NEXUSVLT1') problems.push('Coffre illisible.');
      } catch {
        problems.push('Coffre illisible.');
      }
    }
    if (manifest.brainIncluded) {
      const brainRoot = path.join(source, 'cerveau');
      if (!fs.existsSync(brainRoot)) {
        problems.push('Cerveau manquant dans la sauvegarde.');
      } else if (!isRealInside(source, brainRoot)) {
        problems.push('Chemin du cerveau refusé : cerveau');
      } else {
        const brainFiles = Array.isArray(manifest.brainFiles) ? manifest.brainFiles : [];
        for (const row of brainFiles) {
          const rawPath = row && typeof row === 'object' ? row.path : '';
          const resolved = resolveInside(brainRoot, rawPath);
          if (!resolved) {
            problems.push(`Chemin du cerveau refusé : ${String(rawPath)}`);
            continue;
          }
          const rel = resolved.rel;
          const brainFile = resolved.file;
          if (!fs.existsSync(brainFile)) {
            problems.push(`Fichier du cerveau manquant : ${rel}`);
            continue;
          }
          if (!isRealInside(brainRoot, brainFile)) {
            problems.push(`Chemin du cerveau refusé : ${rel}`);
            continue;
          }
          if (hashFile(brainFile) !== row.sha256) problems.push(`Empreinte du cerveau différente : ${rel}`);
          checked += 1;
        }
      }
    }
    for (const name of [
      'evolution.json', 'proposals.json', 'schedules.json', 'budget.json', 'autonomy.json',
      'skills.json', 'commands.json', 'skills-usage.json', 'commands-usage.json',
      'snapshots.json', 'trusted-projects.json', 'hooks.json', 'connections.json',
      'instincts.json', 'evals.json', 'skill-review.json', 'model-key-pools.json',
      'infisical.json', 'affine-docs.json', 'memory-bank.json',
    ]) {
      const file = path.join(temp, name);
      if (!fs.existsSync(file)) continue;
      try {
        const parsed = JSON.parse(artifacts.readText(file));
        if (!parsed || typeof parsed !== 'object') problems.push(`Fichier invalide : ${name}.`);
      } catch {
        problems.push(`Fichier illisible : ${name}.`);
      }
    }
  } finally {
    try {
      fs.rmSync(temp, { recursive: true, force: true });
    } catch {
      // Dossier temporaire déjà supprimé.
    }
  }
  return { ok: problems.length === 0, name: safe, checked, problems };
}

/** Restaure une sauvegarde complète après vérification des empreintes. */
async function restore(dataDir, name, options = {}) {
  const dir = path.resolve(dataDir);
  const safe = safeName(name);
  const source = path.join(backupsDir(dir), safe);
  const verification = await drill(dir, safe);
  if (!verification.ok) {
    throw new ValidationError(`Sauvegarde invalide : ${verification.problems.slice(0, 3).join(' ')}`);
  }
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(path.join(source, 'manifest.json'), 'utf8'));
  } catch {
    throw new ValidationError('Manifeste illisible.');
  }
  if (!manifest || typeof manifest !== 'object' || Array.isArray(manifest)) {
    throw new ValidationError('Manifeste illisible.');
  }
  const files = Array.isArray(manifest.files) ? manifest.files : [];
  const manifestPaths = new Set(
    files
      .map((row) => (row && typeof row === 'object' ? safeRelativePath(row.path) : null))
      .filter(Boolean),
  );
  // Attendre les écritures en attente pour qu'elles ne remplacent pas les fichiers restaurés.
  await store.flush();
  // Copie de sécurité de l'état actuel avant remplacement.
  try {
    create(dir, { brainDir: options.brainDir || '' });
  } catch {
    // La copie de sécurité ne bloque pas la restauration vérifiée.
  }
  let restored = 0;
  for (const row of files) {
    const rawPath = row && typeof row === 'object' ? row.path : '';
    const destInfo = safeDestination(dir, rawPath);
    if (!destInfo) throw new ValidationError('Chemin de sauvegarde refusé.');
    const srcInfo = resolveInside(source, destInfo.rel);
    if (!srcInfo) throw new ValidationError('Chemin de sauvegarde refusé.');
    const src = srcInfo.file;
    if (!fs.existsSync(src)) continue;
    if (!isRealInside(source, src)) throw new ValidationError('Chemin de sauvegarde refusé.');
    fs.mkdirSync(path.dirname(destInfo.file), { recursive: true });
    if (!isRealInside(dir, path.dirname(destInfo.file), true)) {
      throw new ValidationError('Chemin de restauration refusé.');
    }
    const tmp = `${destInfo.file}.restore-${process.pid}`;
    fs.copyFileSync(src, tmp);
    fs.renameSync(tmp, destInfo.file);
    restored += 1;
  }
  // Si le journal d'audit restauré ne vient pas avec sa clé HMAC, retirer la clé
  // courante devenue étrangère à ce journal : la vérification signalera la clé manquante.
  let hmacKeyCleared = false;
  if (manifestPaths.has('audit/audit.jsonl') && !manifestPaths.has('audit/audit-hmac.key')) {
    try {
      fs.unlinkSync(path.join(dir, 'audit', 'audit-hmac.key'));
      hmacKeyCleared = true;
    } catch {
      hmacKeyCleared = false;
    }
  }
  let brainRestored = false;
  const brainSource = path.join(source, 'cerveau');
  if (fs.existsSync(brainSource) && options.brainDir) {
    if (!isRealInside(source, brainSource)) {
      throw new ValidationError('Chemin du cerveau refusé.');
    }
    fs.cpSync(brainSource, options.brainDir, {
      recursive: true,
      force: true,
      dereference: false,
      filter: (entry) => {
        try {
          return !fs.lstatSync(entry).isSymbolicLink();
        } catch {
          return false;
        }
      },
    });
    brainRestored = true;
  }
  return { ok: true, name: safe, restored, brainRestored, hmacKeyCleared };
}

module.exports = { create, list, drill, restore, backupsDir, dirSize };
