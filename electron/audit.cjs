const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { redactValue } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');

function auditFile(dataDir) {
  return path.join(path.resolve(dataDir), 'audit', 'audit.jsonl');
}

function keyFile(dataDir) {
  return path.join(path.resolve(dataDir), 'audit', 'audit-hmac.key');
}

function readKey(dataDir) {
  try {
    const parsed = JSON.parse(fs.readFileSync(keyFile(dataDir), 'utf8'));
    if (!parsed || !/^[a-f0-9]{64}$/.test(String(parsed.key || ''))) return null;
    return parsed;
  } catch {
    return null;
  }
}

const lastHashCache = new Map();

function fileSignature(file) {
  try {
    const stat = fs.statSync(file);
    return `${stat.size}:${stat.mtimeMs}:${stat.ctimeMs}`;
  } catch {
    return 'absent';
  }
}

function cacheLastHash(file, hash) {
  lastHashCache.set(file, { sig: fileSignature(file), hash });
  if (lastHashCache.size > 16) lastHashCache.delete(lastHashCache.keys().next().value);
}

function lastHash(file) {
  const sig = fileSignature(file);
  const cached = lastHashCache.get(file);
  if (cached && cached.sig === sig) return cached.hash;
  try {
    const lines = artifacts.readLines(file);
    const hash = lines.length === 0 ? '' : JSON.parse(lines[lines.length - 1]).hash || '';
    lastHashCache.set(file, { sig, hash });
    if (lastHashCache.size > 16) lastHashCache.delete(lastHashCache.keys().next().value);
    return hash;
  } catch {
    return '';
  }
}

function sign(hash, prevHash, key) {
  return crypto.createHmac('sha256', key).update(`${hash}|${prevHash}`).digest('hex');
}

function logEvent(dataDir, type, payload = {}) {
  const file = auditFile(dataDir);
  try {
    fs.mkdirSync(path.dirname(file), { recursive: true });
    const prevHash = lastHash(file);
    const ts = new Date().toISOString();
    const safePayload = redactValue(payload);
    const hash = crypto
      .createHash('sha256')
      .update(`${prevHash}|${type}|${ts}|${JSON.stringify(safePayload)}`)
      .digest('hex');
    const key = readKey(dataDir);
    const row = { ts, type: String(type), prevHash, hash, ...(key ? { hmac: sign(hash, prevHash, key.key) } : {}), ...safePayload };
    artifacts.appendLine(file, JSON.stringify(row));
    cacheLastHash(file, hash);
    return row;
  } catch {
    return null;
  }
}

function listEvents(dataDir, limit = 100) {
  try {
    const lines = artifacts.readLines(auditFile(dataDir));
    return lines.slice(-Math.max(1, limit)).map((line) => {
      try {
        return JSON.parse(line);
      } catch {
        return null;
      }
    }).filter(Boolean).reverse();
  } catch {
    return [];
  }
}

/** Active la signature HMAC locale. Les entrées existantes restent vérifiables. */
function enableHmac(dataDir) {
  fs.mkdirSync(path.dirname(keyFile(dataDir)), { recursive: true });
  if (readKey(dataDir)) return status(dataDir);
  const key = crypto.randomBytes(32).toString('hex');
  const meta = {
    version: 1,
    key,
    createdAt: new Date().toISOString(),
    fromPrevHash: lastHash(auditFile(dataDir)),
  };
  fs.writeFileSync(keyFile(dataDir), JSON.stringify(meta, null, 2), { encoding: 'utf8', mode: 0o600 });
  return status(dataDir);
}

/** Désactive la signature : la clé locale est retirée, la chaîne SHA-256 reste vérifiable. */
function disableHmac(dataDir) {
  try {
    fs.unlinkSync(keyFile(dataDir));
  } catch {
    // Clé déjà absente.
  }
  return status(dataDir);
}

function status(dataDir) {
  const key = readKey(dataDir);
  return {
    enabled: Boolean(key),
    algorithm: 'HMAC-SHA256',
    createdAt: key?.createdAt || '',
    keyFile: keyFile(dataDir),
  };
}

function verify(dataDir) {
  let lines = [];
  try {
    lines = artifacts.readLines(auditFile(dataDir));
  } catch {
    if (!fs.existsSync(auditFile(dataDir))) return { ok: true, entries: 0, signed: 0, hmacEnabled: Boolean(readKey(dataDir)), problem: '' };
    return { ok: false, entries: 0, signed: 0, hmacEnabled: Boolean(readKey(dataDir)), problem: 'Ligne d’audit illisible.' };
  }
  const key = readKey(dataDir);
  let prev = '';
  let count = 0;
  let signed = 0;
  let unverified = 0;
  let mustSign = false;
  for (const line of lines) {
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      return { ok: false, entries: count, signed, hmacEnabled: Boolean(key), problem: 'Ligne d’audit illisible.' };
    }
    const { ts, type, prevHash, hash, hmac, ...payload } = row;
    const expected = crypto
      .createHash('sha256')
      .update(`${prev}|${type}|${ts}|${JSON.stringify(payload)}`)
      .digest('hex');
    if (prevHash !== prev || hash !== expected) {
      return { ok: false, entries: count, signed, hmacEnabled: Boolean(key), problem: 'La chaîne d’audit a été modifiée.' };
    }
    if (key && !mustSign && prevHash === key.fromPrevHash) mustSign = true;
    // Avant le début de l’époque de la clé active, une signature ancienne (ou l’absence
    // de signature) reste valide : seule la chaîne SHA-256 est contrôlée.
    if (hmac) {
      if (!key) {
        unverified += 1;
      } else if (mustSign) {
        const expectedHmac = sign(hash, prevHash, key.key);
        const a = Buffer.from(String(hmac), 'utf8');
        const b = Buffer.from(expectedHmac, 'utf8');
        if (a.length !== b.length || !crypto.timingSafeEqual(a, b)) {
          return { ok: false, entries: count, signed, hmacEnabled: true, problem: 'Signature HMAC de l’audit invalide.' };
        }
        signed += 1;
      }
    } else if (mustSign) {
      return { ok: false, entries: count, signed, hmacEnabled: true, problem: 'Signature HMAC manquante sur une entrée récente.' };
    }
    prev = hash;
    count += 1;
  }
  if (unverified > 0) {
    return {
      ok: false,
      entries: count,
      signed,
      hmacEnabled: false,
      keyMissing: true,
      unverifiedSignatures: unverified,
      problem: 'Clé HMAC manquante ou illisible : signatures de l’audit non vérifiables.',
    };
  }
  return { ok: true, entries: count, signed, hmacEnabled: Boolean(key), problem: '' };
}

module.exports = { auditFile, keyFile, logEvent, listEvents, verify, enableHmac, disableHmac, status };
