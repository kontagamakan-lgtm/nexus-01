const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { ValidationError } = require('./errors.cjs');

const MAGIC = 'NEXUSVLT1';
const VERSION = 1;
const KDF = Object.freeze({ N: 131072, r: 8, p: 1 });
const MIN_KDF_N = 16384;
const MAX_KDF_MEMORY = 128 * 1024 * 1024;
const SCRYPT_MAXMEM = 256 * 1024 * 1024;
const MAX_FAILURES = 5;
const session = { dataDir: '', key: null, entries: null, failures: 0, lockUntil: 0 };

function vaultFile(dataDir) {
  return path.join(dataDir, 'vault.enc');
}

function auditFile(dataDir) {
  return path.join(dataDir, 'vault-audit.jsonl');
}

function audit(dataDir, action, details = {}) {
  try {
    fs.mkdirSync(dataDir, { recursive: true });
    const { redactValue } = require('./security.cjs');
    fs.appendFileSync(
      auditFile(dataDir),
      `${JSON.stringify({ ts: new Date().toISOString(), action, details: redactValue(details) })}\n`,
      'utf8',
    );
  } catch {
    // Le journal d'audit ne bloque pas le coffre.
  }
}

function normalizeParams(params) {
  if (!params || typeof params !== 'object') return null;
  const N = Number(params.N);
  const r = Number(params.r);
  const p = Number(params.p);
  if (!Number.isInteger(N) || N < MIN_KDF_N || N > KDF.N || (N & (N - 1)) !== 0) return null;
  if (!Number.isInteger(r) || r < 8 || r > 16) return null;
  if (!Number.isInteger(p) || p < 1 || p > 4) return null;
  if (128 * N * r > MAX_KDF_MEMORY) return null;
  return { N, r, p };
}

function deriveKey(password, salt, params) {
  const safe = normalizeParams(params);
  if (!safe) throw new ValidationError('Paramètres de chiffrement du coffre invalides.');
  return crypto.scryptSync(String(password), salt, 32, {
    N: safe.N,
    r: safe.r,
    p: safe.p,
    maxmem: SCRYPT_MAXMEM,
  });
}

function aadFor(header) {
  return Buffer.from(JSON.stringify(header), 'utf8');
}

function sealWithKey(key, entries, createdAt, salt, params = KDF) {
  const nonce = crypto.randomBytes(12);
  const header = { magic: MAGIC, version: VERSION, kdf: 'scrypt', params, salt: salt.toString('base64'), nonce: nonce.toString('base64') };
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(aadFor(header));
  const plain = Buffer.from(JSON.stringify({ entries }), 'utf8');
  const ciphertext = Buffer.concat([cipher.update(plain), cipher.final()]);
  const tag = cipher.getAuthTag();
  return {
    ...header,
    tag: tag.toString('base64'),
    ciphertext: ciphertext.toString('base64'),
    createdAt,
    updatedAt: new Date().toISOString(),
  };
}

function sealExisting(key, entries, raw) {
  const salt = Buffer.from(raw.salt, 'base64');
  const nonce = crypto.randomBytes(12);
  const params = normalizeParams(raw.params) || KDF;
  const header = { magic: MAGIC, version: VERSION, kdf: 'scrypt', params, salt: salt.toString('base64'), nonce: nonce.toString('base64') };
  const cipher = crypto.createCipheriv('aes-256-gcm', key, nonce);
  cipher.setAAD(aadFor(header));
  const ciphertext = Buffer.concat([cipher.update(Buffer.from(JSON.stringify({ entries }), 'utf8')), cipher.final()]);
  return {
    ...header,
    tag: cipher.getAuthTag().toString('base64'),
    ciphertext: ciphertext.toString('base64'),
    createdAt: raw.createdAt || new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };
}

function openContainer(raw, key) {
  const nonce = Buffer.from(raw.nonce, 'base64');
  const header = { magic: raw.magic, version: raw.version, kdf: raw.kdf, params: raw.params, salt: raw.salt, nonce: raw.nonce };
  const decipher = crypto.createDecipheriv('aes-256-gcm', key, nonce);
  decipher.setAAD(aadFor(header));
  decipher.setAuthTag(Buffer.from(raw.tag, 'base64'));
  const plain = Buffer.concat([decipher.update(Buffer.from(raw.ciphertext, 'base64')), decipher.final()]);
  const parsed = JSON.parse(plain.toString('utf8'));
  return Array.isArray(parsed.entries) ? parsed.entries : [];
}

function writeContainer(dataDir, raw) {
  fs.mkdirSync(dataDir, { recursive: true });
  const target = vaultFile(dataDir);
  const tmp = `${target}.tmp-${process.pid}`;
  fs.writeFileSync(tmp, JSON.stringify(raw), 'utf8');
  fs.renameSync(tmp, target);
}

function readRaw(dataDir) {
  const target = vaultFile(dataDir);
  if (!fs.existsSync(target)) return null;
  try {
    const raw = JSON.parse(fs.readFileSync(target, 'utf8'));
    if (!raw || raw.magic !== MAGIC) throw new Error('format');
    return raw;
  } catch {
    throw new ValidationError('Coffre illisible ou abîmé.');
  }
}

function status(dataDir) {
  const exists = fs.existsSync(vaultFile(dataDir));
  const unlocked = Boolean(session.key && session.dataDir === path.resolve(dataDir));
  return {
    exists,
    unlocked,
    lockedUntil: session.lockUntil > Date.now() ? new Date(session.lockUntil).toISOString() : '',
    entries: unlocked && session.entries ? session.entries.length : 0,
    file: vaultFile(dataDir),
  };
}

function clearSession() {
  if (session.key) {
    try {
      session.key.fill(0);
    } catch {
      // Clé déjà effacée.
    }
  }
  session.key = null;
  session.entries = null;
  session.dataDir = '';
}

function create(dataDir, password) {
  const dir = path.resolve(dataDir);
  if (String(password || '').length < 8) {
    throw new ValidationError('Le mot de passe du coffre doit contenir au moins 8 caractères.');
  }
  if (fs.existsSync(vaultFile(dir))) throw new ValidationError('Un coffre existe déjà. Déverrouillez-le.');
  const salt = crypto.randomBytes(16);
  const key = deriveKey(password, salt, KDF);
  const createdAt = new Date().toISOString();
  const raw = sealWithKey(key, [], createdAt, salt, KDF);
  writeContainer(dir, raw);
  clearSession();
  session.dataDir = dir;
  session.key = key;
  session.entries = [];
  session.failures = 0;
  session.lockUntil = 0;
  audit(dir, 'vault.create', { entries: 0 });
  return status(dir);
}

function unlock(dataDir, password) {
  const dir = path.resolve(dataDir);
  const raw = readRaw(dir);
  if (!raw) throw new ValidationError('Aucun coffre. Créez-le avec un mot de passe.');
  if (session.lockUntil > Date.now()) {
    const seconds = Math.ceil((session.lockUntil - Date.now()) / 1000);
    throw new ValidationError(`Coffre temporairement verrouillé. Réessayez dans ${seconds} s.`);
  }
  let key;
  try {
    const salt = Buffer.from(raw.salt, 'base64');
    const params = normalizeParams(raw.params || KDF);
    key = deriveKey(password, salt, params);
    const entries = openContainer(raw, key);
    if (params.N !== KDF.N || params.r !== KDF.r || params.p !== KDF.p) {
      try {
        const nextSalt = crypto.randomBytes(16);
        const nextKey = deriveKey(password, nextSalt, KDF);
        writeContainer(dir, sealWithKey(nextKey, entries, raw.createdAt, nextSalt, KDF));
        try {
          key.fill(0);
        } catch {
          /* clé déjà effacée */
        }
        key = nextKey;
        audit(dir, 'vault.rekey', { N: KDF.N, r: KDF.r, p: KDF.p });
      } catch {
        // Le coffre reste lisible avec ses paramètres d'origine.
      }
    }
    clearSession();
    session.dataDir = dir;
    session.key = key;
    session.entries = entries;
    session.failures = 0;
    session.lockUntil = 0;
    audit(dir, 'vault.unlock', { entries: entries.length });
    return status(dir);
  } catch {
    if (key) {
      try { key.fill(0); } catch { /* déjà effacée */ }
    }
    session.failures += 1;
    if (session.failures >= MAX_FAILURES) {
      const extra = session.failures - MAX_FAILURES;
      const delay = Math.min(300, 15 * 2 ** Math.min(extra, 5)) * 1000;
      session.lockUntil = Date.now() + delay;
    }
    audit(dir, 'vault.unlock_failed', { failures: session.failures });
    throw new ValidationError('Mot de passe du coffre incorrect.');
  }
}

function lock(dataDir) {
  const dir = path.resolve(dataDir);
  if (session.dataDir === dir && session.key) audit(dir, 'vault.lock', {});
  clearSession();
  return status(dir);
}

function requireUnlocked(dataDir) {
  const dir = path.resolve(dataDir);
  if (!session.key || session.dataDir !== dir || !session.entries) {
    throw new ValidationError('Coffre verrouillé. Déverrouillez-le dans l’onglet Agent.');
  }
  return dir;
}

function persist(dataDir) {
  const raw = readRaw(dataDir);
  const sealed = sealExisting(session.key, session.entries, raw);
  writeContainer(dataDir, sealed);
}

function maskPassword() {
  return '••••••••';
}

function masked(entry) {
  return {
    id: entry.id,
    service: entry.service,
    username: entry.username || '',
    url: entry.url || '',
    hasPassword: Boolean(entry.password),
    password: entry.password ? maskPassword() : '',
    totpEnabled: Boolean(entry.totpSecret),
    notes: entry.notes || '',
    createdAt: entry.createdAt,
    updatedAt: entry.updatedAt,
  };
}

function cleanEntry(input = {}) {
  const service = String(input.service || '').trim().slice(0, 120);
  if (!service) throw new ValidationError('Le service est obligatoire.');
  const url = String(input.url || '').trim().slice(0, 500);
  const totpSecret = String(input.totpSecret || '').replace(/\s+/g, '').toUpperCase();
  if (totpSecret && !/^[A-Z2-7]+=*$/.test(totpSecret)) {
    throw new ValidationError('Le secret TOTP doit être en Base32.');
  }
  return {
    service,
    username: String(input.username || '').trim().slice(0, 200),
    password: String(input.password || '').slice(0, 500),
    url,
    notes: String(input.notes || '').slice(0, 2000),
    totpSecret,
  };
}

function list(dataDir) {
  requireUnlocked(dataDir);
  return [...session.entries]
    .sort((a, b) => a.service.localeCompare(b.service))
    .map(masked);
}

function getEntry(dataDir, id, options = {}) {
  const dir = requireUnlocked(dataDir);
  const entry = session.entries.find((row) => row.id === id);
  if (!entry) throw new ValidationError('Identifiant introuvable dans le coffre.');
  if (!options.reveal) return masked(entry);
  audit(dir, 'vault.get', { service: entry.service, reveal: true });
  return { ...masked(entry), password: entry.password || '' };
}

function addEntry(dataDir, input) {
  const dir = requireUnlocked(dataDir);
  const clean = cleanEntry(input);
  const now = new Date().toISOString();
  const entry = { id: crypto.randomUUID(), ...clean, createdAt: now, updatedAt: now };
  session.entries.push(entry);
  persist(dir);
  audit(dir, 'vault.add', { service: entry.service });
  return masked(entry);
}

function updateEntry(dataDir, id, input = {}) {
  const dir = requireUnlocked(dataDir);
  const entry = session.entries.find((row) => row.id === id);
  if (!entry) throw new ValidationError('Identifiant introuvable dans le coffre.');
  const merged = cleanEntry({
    service: input.service ?? entry.service,
    username: input.username ?? entry.username,
    password: input.password === undefined || input.password === '' ? entry.password : input.password,
    url: input.url ?? entry.url,
    notes: input.notes ?? entry.notes,
    totpSecret: input.totpSecret ?? entry.totpSecret,
  });
  Object.assign(entry, merged, { updatedAt: new Date().toISOString() });
  persist(dir);
  audit(dir, 'vault.update', { service: entry.service });
  return masked(entry);
}

function deleteEntry(dataDir, id) {
  const dir = requireUnlocked(dataDir);
  const entry = session.entries.find((row) => row.id === id);
  if (!entry) throw new ValidationError('Identifiant introuvable dans le coffre.');
  session.entries = session.entries.filter((row) => row.id !== id);
  persist(dir);
  audit(dir, 'vault.delete', { service: entry.service });
  return { ok: true };
}

function generatePassword(options = {}) {
  const length = Math.max(12, Math.min(64, Math.round(Number(options.length) || 20)));
  const upper = 'ABCDEFGHJKLMNPQRSTUVWXYZ';
  const lower = 'abcdefghijkmnopqrstuvwxyz';
  const digits = '23456789';
  const symbols = '!@#$%^&*()-_=+?';
  const sets = options.noSymbols
    ? [upper, lower, digits]
    : [upper, lower, digits, symbols];
  const all = sets.join('');
  const chars = sets.map((set) => set[crypto.randomInt(set.length)]);
  while (chars.length < length) chars.push(all[crypto.randomInt(all.length)]);
  for (let index = chars.length - 1; index > 0; index -= 1) {
    const swap = crypto.randomInt(index + 1);
    [chars[index], chars[swap]] = [chars[swap], chars[index]];
  }
  return chars.join('');
}

function base32Decode(input) {
  const alphabet = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567';
  const clean = String(input || '').toUpperCase().replace(/=+$/g, '').replace(/\s+/g, '');
  let bits = 0;
  let value = 0;
  const bytes = [];
  for (const char of clean) {
    const index = alphabet.indexOf(char);
    if (index === -1) throw new ValidationError('Secret TOTP invalide.');
    value = (value << 5) | index;
    bits += 5;
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 0xff);
      bits -= 8;
    }
  }
  return Buffer.from(bytes);
}

function totpCode(secret, options = {}) {
  const now = Number(options.now ?? Date.now());
  const step = Math.max(10, Number(options.step) || 30);
  const digits = Math.max(6, Math.min(10, Number(options.digits) || 6));
  const counter = Math.floor(now / 1000 / step);
  const buffer = Buffer.alloc(8);
  buffer.writeUInt32BE(Math.floor(counter / 2 ** 32), 0);
  buffer.writeUInt32BE(counter >>> 0, 4);
  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(buffer).digest();
  const offset = hmac[hmac.length - 1] & 0x0f;
  const binary = ((hmac[offset] & 0x7f) << 24) | (hmac[offset + 1] << 16) | (hmac[offset + 2] << 8) | hmac[offset + 3];
  const code = String(binary % 10 ** digits).padStart(digits, '0');
  return { code, expiresIn: step - Math.floor((now / 1000) % step), period: step };
}

function totp(dataDir, entryId, options = {}) {
  const dir = requireUnlocked(dataDir);
  const entry = session.entries.find((row) => row.id === entryId);
  if (!entry) throw new ValidationError('Identifiant introuvable dans le coffre.');
  if (!entry.totpSecret) throw new ValidationError('Aucun secret TOTP pour ce service.');
  const result = totpCode(entry.totpSecret, options);
  audit(dir, 'vault.totp', { service: entry.service });
  return result;
}

function backup(dataDir) {
  const dir = path.resolve(dataDir);
  const target = vaultFile(dir);
  if (!fs.existsSync(target)) throw new ValidationError('Aucun coffre à sauvegarder.');
  const stamp = new Date().toISOString().replace(/[:.]/g, '-');
  const dest = path.join(dir, `vault-backup-${stamp}.enc`);
  fs.copyFileSync(target, dest);
  audit(dir, 'vault.backup', { file: path.basename(dest) });
  return { ok: true, file: dest };
}

function auditLog(dataDir, limit = 100) {
  try {
    const lines = fs.readFileSync(auditFile(dataDir), 'utf8').split(/\r?\n/).filter(Boolean);
    return lines.slice(-limit).map((line) => JSON.parse(line));
  } catch {
    return [];
  }
}

module.exports = {
  status, create, unlock, lock, list, getEntry, addEntry, updateEntry, deleteEntry,
  generatePassword, totp, totpCode, backup, auditLog, base32Decode, vaultFile,
};
