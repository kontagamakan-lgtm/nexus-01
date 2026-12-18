const fs = require('node:fs');
const path = require('node:path');
const { log } = require('./logger.cjs');
const { ValidationError } = require('./errors.cjs');

const BACKUP_MARK = '.sauvegarde-';

/** Liste les copies gardees dans le dossier de donnees, la plus recente d'abord. */
function listBackups(filePath) {
  if (!filePath) return [];
  const dir = path.dirname(filePath);
  const prefix = `${path.basename(filePath)}${BACKUP_MARK}`;
  let names;
  try {
    names = fs.readdirSync(dir);
  } catch {
    return [];
  }
  const rows = [];
  for (const name of names) {
    if (!name.startsWith(prefix)) continue;
    const full = path.join(dir, name);
    try {
      const stat = fs.statSync(full);
      if (!stat.isFile()) continue;
      rows.push({
        file: full,
        name,
        size: stat.size,
        createdAt: stat.mtime.toISOString(),
      });
    } catch {
      // Copie supprimee entre la lecture du dossier et le stat : on l'ignore.
    }
  }
  return rows.sort((a, b) => (a.createdAt < b.createdAt ? 1 : -1));
}

/** Restaure une copie locale chiffree, sans passer par le dossier Windows. */
async function restoreBackup(filePath, file, deps) {
  const { decrypt, decodedSecret, loadState, saveNow, getState, clearReEncrypt, afterLoad } = deps;
  if (!filePath) throw new ValidationError('Le dossier de données n’est pas prêt.');
  if (typeof file !== 'string' || !file.trim()) {
    throw new ValidationError('Sauvegarde locale introuvable.');
  }
  const dir = path.resolve(path.dirname(filePath));
  const target = path.resolve(file);
  const prefix = `${path.basename(filePath)}${BACKUP_MARK}`;
  if (path.dirname(target) !== dir || !path.basename(target).startsWith(prefix)) {
    throw new ValidationError('Ce fichier n’est pas une sauvegarde locale NEXUS-01.');
  }
  let text;
  try {
    const stat = fs.statSync(target);
    if (stat.size > 50 * 1024 * 1024) {
      throw new ValidationError('Cette sauvegarde est trop volumineuse (50 Mo maximum).');
    }
    text = fs.readFileSync(target, 'utf8');
  } catch (err) {
    if (err instanceof ValidationError) throw err;
    throw new ValidationError('Cette sauvegarde locale est introuvable.');
  }
  let stored;
  try {
    stored = JSON.parse(text);
  } catch {
    throw new ValidationError('Cette sauvegarde locale est illisible.');
  }
  let raw = stored;
  let encrypted = false;
  clearReEncrypt();
  if (stored && stored.format === 'nexus-enc') {
    encrypted = true;
    try {
      raw = JSON.parse(decodedSecret(await decrypt(stored.payload)));
    } catch {
      throw new ValidationError(
        'Cette sauvegarde est chiffrée pour un autre compte Windows, ou elle est abîmée.',
      );
    }
  }
  const known = ['agent', 'models', 'tasks', 'chat', 'generations', 'events', 'settings'];
  if (!raw || typeof raw !== 'object' || Array.isArray(raw) || !known.some((key) => key in raw)) {
    throw new ValidationError('Ce fichier n’est pas une sauvegarde NEXUS-01.');
  }
  await loadState(raw);
  // Le fichier principal est toujours réécrit avec le chiffrement courant.
  afterLoad();
  await saveNow();
  log.info('Sauvegarde locale restaurée', { file: target, encrypted });
  const state = getState();
  return {
    ok: true,
    file: target,
    encrypted,
    models: state.models.length,
    tasks: state.tasks.length,
  };
}

/** Demarre une base vide apres avoir garde une copie intacte du fichier illisible. */
async function resetLocked(filePath, deps) {
  const { isLocked, defaults, setState, clearLock, saveNow } = deps;
  if (!isLocked()) throw new ValidationError('Aucune donnée verrouillée.');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const backup = `${filePath}.sauvegarde-${stamp}`;
  if (fs.existsSync(filePath)) fs.copyFileSync(filePath, backup);
  clearLock();
  setState(defaults());
  await saveNow();
  return { ok: true, backup };
}

module.exports = { listBackups, restoreBackup, resetLocked };
