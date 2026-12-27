const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');

const MAGIC_TEXT = 'NEXUSSEAL1:';
const MAGIC_BUFFER = Buffer.from('NEXUSSEALB1', 'ascii');
const AAD = Buffer.from('nexus-artifact-v1', 'utf8');
const KEY_FILE = 'nexus-key.enc';

const JSON_FILES = [
  'project-memory.json',
  'memory-bank.json',
  'proposals.json',
  'schedules.json',
  'budget.json',
  'evolution.json',
  'autonomy.json',
  'notifications.json',
  'doc-index.json',
  'sculta-library.json',
  'skills.json',
  'commands.json',
  'skills-usage.json',
  'commands-usage.json',
  'snapshots.json',
  'trusted-projects.json',
  'hooks.json',
  'connections.json',
  'instincts.json',
  'evals.json',
  'site-notes.json',
  'routines.json',
  'skill-review.json',
  'design-passports.json',
  'goals-roles.json',
  'model-key-pools.json',
  'infisical.json',
  'affine-docs.json',
  'telegram-brain.json',
  'browser-journal.json',
  'backup-status.json',
];
const LINE_FILES = [
  'metrics.jsonl',
  'vault-audit.jsonl',
  'audit/audit.jsonl',
  'nexus-01.log',
  'nexus-01.log.old',
  'context-checkpoints.jsonl',
];
const SQLITE_AUX = [
  'doc-index.sqlite-wal',
  'doc-index.sqlite-shm',
  'doc-index.sqlite-journal',
];

const state = {
  key: null,
  // Par defaut, aucune ecriture en clair : il faut une cle initialisee.
  mode: 'blocked',
  encrypt: null,
  decrypt: null,
  dir: '',
};
let tempSeq = 0;

function nextTemp(file) {
  tempSeq += 1;
  return `${file}.tmp-${process.pid}-${tempSeq}`;
}

function mode() {
  return state.mode;
}

function isSealedMode() {
  return state.mode === 'sealed' && Boolean(state.key);
}

function keyFile(dir) {
  return path.join(dir || state.dir, KEY_FILE);
}

function encryptBytes(plain) {
  if (!state.key) throw new Error('Chiffrement des artefacts indisponible.');
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', state.key, iv);
  cipher.setAAD(AAD);
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), ciphertext]);
}

function decryptBytes(payload) {
  if (!state.key) throw new Error('Artefacts chiffrés illisibles.');
  if (payload.length < 28) throw new Error('Artefacts chiffrés illisibles.');
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const ciphertext = payload.subarray(28);
  const decipher = crypto.createDecipheriv('aes-256-gcm', state.key, iv);
  decipher.setAAD(AAD);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(ciphertext), decipher.final()]);
}

function isSealedText(value) {
  return typeof value === 'string' && value.startsWith(MAGIC_TEXT);
}

function isSealedBuffer(value) {
  if (!Buffer.isBuffer(value) || value.length < MAGIC_BUFFER.length) return false;
  return value.subarray(0, MAGIC_BUFFER.length).equals(MAGIC_BUFFER);
}

function sealText(value) {
  const text = String(value ?? '');
  if (!state.key) throw new Error('Chiffrement des artefacts indisponible.');
  return `${MAGIC_TEXT}${encryptBytes(Buffer.from(text, 'utf8')).toString('base64')}`;
}

function openText(value) {
  const text = String(value ?? '');
  if (!isSealedText(text)) return text;
  return decryptBytes(Buffer.from(text.slice(MAGIC_TEXT.length), 'base64')).toString('utf8');
}

function sealBuffer(value) {
  const buffer = Buffer.isBuffer(value) ? value : Buffer.from(String(value ?? ''), 'utf8');
  if (!state.key) throw new Error('Chiffrement des artefacts indisponible.');
  return Buffer.concat([MAGIC_BUFFER, encryptBytes(buffer)]);
}

function openBuffer(value) {
  const buffer = Buffer.isBuffer(value) ? value : Buffer.from(value ?? '');
  if (isSealedBuffer(buffer)) return decryptBytes(buffer.subarray(MAGIC_BUFFER.length));
  return buffer;
}

function writeRaw(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  const tmp = nextTemp(file);
  try {
    fs.writeFileSync(tmp, data);
    fs.renameSync(tmp, file);
  } catch (err) {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* temporaire déjà supprimé */
    }
    throw err;
  }
}

async function writeRawAsync(file, data) {
  await fs.promises.mkdir(path.dirname(file), { recursive: true });
  const tmp = nextTemp(file);
  try {
    await fs.promises.writeFile(tmp, data);
    await fs.promises.rename(tmp, file);
  } catch (err) {
    try {
      await fs.promises.unlink(tmp);
    } catch {
      /* temporaire déjà supprimé */
    }
    throw err;
  }
}

async function writeTextAsync(file, value) {
  await writeRawAsync(file, sealText(value));
}

function writeText(file, value) {
  writeRaw(file, sealText(value));
}

function writeBuffer(file, value) {
  writeRaw(file, sealBuffer(value));
}

function readText(file) {
  return openText(fs.readFileSync(file, 'utf8'));
}

async function readTextAsync(file) {
  return openText(await fs.promises.readFile(file, 'utf8'));
}

function readBuffer(file) {
  return openBuffer(fs.readFileSync(file));
}

function readLines(file) {
  return fs
    .readFileSync(file, 'utf8')
    .split(/\r?\n/)
    .filter(Boolean)
    .map(openText);
}

function writeLines(file, lines) {
  const rows = Array.isArray(lines) ? lines : [];
  if (!state.key) throw new Error('Chiffrement des artefacts indisponible.');
  writeRaw(file, rows.length ? `${rows.map((line) => sealText(line)).join('\n')}\n` : '');
}

function appendLine(file, line) {
  if (!state.key) throw new Error('Chiffrement des artefacts indisponible.');
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.appendFileSync(file, `${sealText(line)}\n`, 'utf8');
}

function clearKey() {
  if (state.key) {
    try {
      state.key.fill(0);
    } catch {
      /* clé déjà effacée */
    }
  }
  state.key = null;
}

function reset() {
  clearKey();
  state.mode = 'blocked';
  state.encrypt = null;
  state.decrypt = null;
  state.dir = '';
}

async function init(options = {}) {
  const dir = options.dir ? path.resolve(options.dir) : '';
  state.dir = dir;
  state.encrypt = typeof options.encrypt === 'function' ? options.encrypt : null;
  state.decrypt = typeof options.decrypt === 'function' ? options.decrypt : null;
  if (!dir) {
    reset();
    return { ok: false, reason: 'no-dir', mode: 'blocked' };
  }
  const file = keyFile(dir);
  if (fs.existsSync(file) && !options.rotate) {
    try {
      const stored = JSON.parse(fs.readFileSync(file, 'utf8'));
      if (!stored || stored.format !== 'nexus-key' || typeof stored.wrapped !== 'string') {
        throw new Error('format');
      }
      if (!state.decrypt) throw new Error('dechiffrement indisponible');
      const plain = await state.decrypt(stored.wrapped);
      const material =
        typeof plain === 'string'
          ? plain
          : plain && typeof plain === 'object' && typeof plain.result === 'string'
            ? plain.result
            : '';
      const key = Buffer.from(material, 'base64');
      if (key.length !== 32) throw new Error('cle invalide');
      clearKey();
      state.key = key;
      state.mode = 'sealed';
      return { ok: true, created: false, mode: 'sealed' };
    } catch {
      clearKey();
      state.mode = 'blocked';
      return { ok: false, reason: 'decrypt', mode: 'blocked' };
    }
  }
  if (!state.encrypt) {
    clearKey();
    state.mode = 'blocked';
    return { ok: false, reason: 'unavailable', mode: 'blocked' };
  }
  try {
    const key = crypto.randomBytes(32);
    const wrapped = await state.encrypt(key.toString('base64'));
    if (typeof wrapped !== 'string' || !wrapped) throw new Error('chiffrement vide');
    writeRaw(file, JSON.stringify({ format: 'nexus-key', version: 1, wrapped }));
    clearKey();
    state.key = key;
    state.mode = 'sealed';
    return { ok: true, created: true, mode: 'sealed' };
  } catch {
    clearKey();
    state.mode = 'blocked';
    return { ok: false, reason: 'encrypt', mode: 'blocked' };
  }
}

/** Recrée une clé neuve après un effacement complet. */
async function rotate(dir) {
  const target = dir || state.dir;
  if (!target || !state.encrypt) return { ok: false, reason: 'inactive' };
  return init({
    dir: target,
    encrypt: state.encrypt,
    decrypt: state.decrypt,
    rotate: true,
  });
}

function hashFile(file) {
  return crypto.createHash('sha256').update(fs.readFileSync(file)).digest('hex');
}

function hasSealedBufferPrefix(file) {
  let fd;
  try {
    fd = fs.openSync(file, 'r');
    const header = Buffer.alloc(MAGIC_BUFFER.length);
    const read = fs.readSync(fd, header, 0, header.length, 0);
    return read === header.length && header.equals(MAGIC_BUFFER);
  } catch {
    return false;
  } finally {
    if (fd !== undefined) {
      try {
        fs.closeSync(fd);
      } catch {
        /* descripteur déjà fermé */
      }
    }
  }
}

function sealTextFileIfNeeded(file) {
  try {
    if (!fs.existsSync(file)) return false;
    const raw = fs.readFileSync(file, 'utf8');
    if (isSealedText(raw)) return false;
    writeText(file, raw);
    return true;
  } catch {
    return false;
  }
}

function sealLinesFileIfNeeded(file) {
  try {
    if (!fs.existsSync(file)) return 0;
    const raw = fs.readFileSync(file, 'utf8');
    const lines = raw.split(/\r?\n/).filter(Boolean);
    if (lines.length === 0) return 0;
    if (lines.every(isSealedText)) return 0;
    const clear = lines.some(isSealedText) ? lines.map(openText) : lines;
    writeLines(file, clear);
    return lines.length;
  } catch {
    return 0;
  }
}

function sealBufferFileIfNeeded(file) {
  try {
    if (!fs.existsSync(file)) return false;
    if (hasSealedBufferPrefix(file)) return false;
    writeBuffer(file, fs.readFileSync(file));
    return true;
  } catch {
    return false;
  }
}

function migrateSqlite(file) {
  try {
    if (!fs.existsSync(file)) return false;
    const raw = fs.readFileSync(file);
    if (isSealedBuffer(raw)) return false;
    if (raw.subarray(0, 15).toString('utf8') === 'SQLite format 3') {
      writeBuffer(file, raw);
      return true;
    }
    fs.rmSync(file, { force: true });
    return true;
  } catch {
    return false;
  }
}

function migrateTransactions(baseDir) {
  let changed = 0;
  const walk = (dir) => {
    let entries = [];
    try {
      entries = fs.readdirSync(dir, { withFileTypes: true });
    } catch {
      return;
    }
    for (const entry of entries) {
      if (entry.isSymbolicLink()) continue;
      const full = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        walk(full);
        continue;
      }
      if (!entry.isFile()) continue;
      if (entry.name === 'journal.json') {
        if (sealTextFileIfNeeded(full)) changed += 1;
      } else if (sealBufferFileIfNeeded(full)) {
        changed += 1;
      }
    }
  };
  walk(path.join(baseDir, 'transactions'));
  return changed;
}

/** Chiffre les traces puis recalcule les sceaux de la chaîne d'audit. */
function migrateTracesAndChain(baseDir) {
  let changed = 0;
  const newHashes = new Map();
  const traceRoot = path.join(baseDir, 'traces');
  let names = [];
  try {
    names = fs.readdirSync(traceRoot).filter((name) => name.endsWith('.jsonl'));
  } catch {
    names = [];
  }
  for (const name of names) {
    const file = path.join(traceRoot, name);
    try {
      const raw = fs.readFileSync(file, 'utf8');
      const lines = raw.split(/\r?\n/).filter(Boolean);
      if (lines.length > 0 && !lines.every(isSealedText)) {
        const clear = lines.some(isSealedText) ? lines.map(openText) : lines;
        writeLines(file, clear);
        newHashes.set(name.replace(/\.jsonl$/, ''), hashFile(file));
        changed += 1;
      }
    } catch {
      /* trace illisible : laissée telle quelle */
    }
  }
  const chainFile = path.join(baseDir, 'audit', 'chain.jsonl');
  if (newHashes.size > 0) {
    try {
      if (fs.existsSync(chainFile)) {
        const rows = [];
        let prev = '';
        for (const line of readLines(chainFile)) {
          let entry;
          try {
            entry = JSON.parse(line);
          } catch {
            continue;
          }
          if (!entry || typeof entry !== 'object') continue;
          if (newHashes.has(entry.runId)) entry.traceHash = newHashes.get(entry.runId);
          entry.prevHash = prev;
          entry.hash = crypto
            .createHash('sha256')
            .update(`${prev}|${entry.traceHash}|${entry.runId}|${entry.ts}`)
            .digest('hex');
          prev = entry.hash;
          rows.push(JSON.stringify(entry));
        }
        if (rows.length > 0) {
          writeLines(chainFile, rows);
          changed += 1;
        }
      }
    } catch {
      /* chaîne illisible : laissée telle quelle */
    }
  } else if (sealLinesFileIfNeeded(chainFile) > 0) {
    changed += 1;
  }
  return changed;
}

function migrateJsonDir(baseDir, folder) {
  let changed = 0;
  const root = path.join(baseDir, folder);
  let names = [];
  try {
    names = fs.readdirSync(root).filter((name) => name.endsWith('.json'));
  } catch {
    names = [];
  }
  for (const name of names) {
    if (sealTextFileIfNeeded(path.join(root, name))) changed += 1;
  }
  return changed;
}

function migrateAgentRuns(baseDir) {
  return migrateJsonDir(baseDir, 'agent-runs');
}

function migrateShots(baseDir) {
  let changed = 0;
  const root = path.join(baseDir, 'browser-shots');
  let names = [];
  try {
    names = fs.readdirSync(root);
  } catch {
    names = [];
  }
  for (const name of names) {
    if (sealBufferFileIfNeeded(path.join(root, name))) changed += 1;
  }
  return changed;
}

function migrateBackupDir(dir, keySource) {
  const manifestFile = path.join(dir, 'manifest.json');
  let manifest;
  try {
    manifest = JSON.parse(fs.readFileSync(manifestFile, 'utf8'));
  } catch {
    return 0;
  }
  if (!manifest || typeof manifest !== 'object' || !Array.isArray(manifest.files)) return 0;
  if (manifest.artifactsEncrypted === true) return 0;
  let changed = migrateTracesAndChain(dir);
  const touched = changed;
  const kept = [];
  let keyRow = null;
  for (const row of manifest.files) {
    if (!row || typeof row !== 'object' || typeof row.path !== 'string') continue;
    const rel = row.path.replace(/\\/g, '/');
    if (rel === 'nexus-key.enc') {
      keyRow = row;
      continue;
    }
    if (rel.startsWith('cerveau/') || rel === 'manifest.json') {
      kept.push(row);
      continue;
    }
    const full = path.join(dir, ...rel.split('/'));
    if (SQLITE_AUX.includes(rel)) {
      try {
        if (fs.existsSync(full)) fs.rmSync(full, { force: true });
      } catch {
        /* fichier déjà supprimé */
      }
      changed += 1;
      continue;
    }
    if (!fs.existsSync(full)) {
      changed += 1;
      continue;
    }
    let fileChanged = false;
    if (rel === 'doc-index.sqlite') {
      fileChanged = migrateSqlite(full);
    } else if (JSON_FILES.includes(rel)) {
      fileChanged = sealTextFileIfNeeded(full);
    } else if (
      (rel.startsWith('agent-runs/') || rel.startsWith('skills/') || rel.startsWith('commands/')) &&
      rel.endsWith('.json')
    ) {
      fileChanged = sealTextFileIfNeeded(full);
    } else if (rel.endsWith('.jsonl')) {
      if (!rel.startsWith('traces/') && rel !== 'audit/chain.jsonl') {
        fileChanged = sealLinesFileIfNeeded(full) > 0;
      }
    } else if (rel.startsWith('transactions/')) {
      fileChanged =
        path.basename(rel) === 'journal.json'
          ? sealTextFileIfNeeded(full)
          : sealBufferFileIfNeeded(full);
    } else if (rel.startsWith('browser-shots/')) {
      fileChanged = sealBufferFileIfNeeded(full);
    }
    if (fileChanged) {
      changed += 1;
      row.size = fs.statSync(full).size;
      row.sha256 = hashFile(full);
    }
    kept.push(row);
  }
  try {
    if (fs.existsSync(keySource)) {
      const wrapped = fs.readFileSync(keySource);
      const keyCopy = path.join(dir, 'nexus-key.enc');
      const same = fs.existsSync(keyCopy) && fs.readFileSync(keyCopy).equals(wrapped);
      if (!same) {
        writeRaw(keyCopy, wrapped);
        changed += 1;
      }
      const stat = fs.statSync(keyCopy);
      const nextRow = { path: 'nexus-key.enc', size: stat.size, sha256: hashFile(keyCopy) };
      if (!keyRow || keyRow.size !== nextRow.size || keyRow.sha256 !== nextRow.sha256) changed += 1;
      kept.push(nextRow);
    } else if (keyRow) {
      kept.push(keyRow);
    }
  } catch {
    if (keyRow) kept.push(keyRow);
  }
  // Un ancien manifeste garde les empreintes des fichiers en clair : on les recalcule.
  for (const row of kept) {
    const rel = String(row.path || '').replace(/\\/g, '/');
    if (rel.startsWith('cerveau/') || rel === 'manifest.json') continue;
    const full = path.join(dir, ...rel.split('/'));
    if (!fs.existsSync(full)) continue;
    try {
      const stat = fs.statSync(full);
      const sha = hashFile(full);
      if (row.size !== stat.size || row.sha256 !== sha) {
        row.size = stat.size;
        row.sha256 = sha;
        if (touched === 0) changed += 1;
      }
    } catch {
      /* fichier disparu : le test de restauration signalera l'absence */
    }
  }
  manifest.files = kept;
  manifest.artifactsEncrypted = true;
  try {
    writeRaw(manifestFile, JSON.stringify(manifest, null, 2));
  } catch {
    return changed;
  }
  return changed;
}

/** Chiffre les anciens artefacts en clair. Sans effet si le chiffrement n'est pas actif. */
async function migrate(dataDir) {
  if (!isSealedMode()) return { changed: 0, skipped: true };
  const dir = path.resolve(dataDir);
  let changed = 0;
  for (const name of JSON_FILES) {
    if (sealTextFileIfNeeded(path.join(dir, name))) changed += 1;
  }
  for (const name of LINE_FILES) {
    if (sealLinesFileIfNeeded(path.join(dir, name)) > 0) changed += 1;
  }
  changed += migrateAgentRuns(dir);
  changed += migrateJsonDir(dir, 'skills');
  changed += migrateJsonDir(dir, 'commands');
  changed += migrateTracesAndChain(dir);
  changed += migrateTransactions(dir);
  changed += migrateShots(dir);
  if (migrateSqlite(path.join(dir, 'doc-index.sqlite'))) changed += 1;
  for (const name of SQLITE_AUX) {
    const file = path.join(dir, name);
    try {
      if (fs.existsSync(file)) {
        fs.rmSync(file, { force: true });
        changed += 1;
      }
    } catch {
      /* fichier déjà supprimé */
    }
  }
  const backupRoot = path.join(dir, 'backups');
  let backups = [];
  try {
    backups = fs
      .readdirSync(backupRoot, { withFileTypes: true })
      .filter((entry) => entry.isDirectory())
      .map((entry) => path.join(backupRoot, entry.name));
  } catch {
    backups = [];
  }
  const keySource = keyFile(dir);
  for (const backupDir of backups) {
    try {
      changed += migrateBackupDir(backupDir, keySource);
    } catch {
      /* sauvegarde incomplète ignorée */
    }
  }
  return { changed };
}

module.exports = {
  mode,
  isSealedMode,
  init,
  rotate,
  reset,
  sealText,
  openText,
  sealBuffer,
  openBuffer,
  isSealedText,
  isSealedBuffer,
  readText,
  readTextAsync,
  readBuffer,
  readLines,
  writeText,
  writeTextAsync,
  writeBuffer,
  writeLines,
  appendLine,
  migrate,
};
