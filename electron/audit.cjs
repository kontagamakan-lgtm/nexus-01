const fs = require('node:fs');
const path = require('node:path');
const crypto = require('node:crypto');
const { redactValue } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');

function auditFile(dataDir) {
  return path.join(path.resolve(dataDir), 'audit', 'audit.jsonl');
}

function lastHash(file) {
  try {
    const lines = artifacts.readLines(file);
    if (lines.length === 0) return '';
    return JSON.parse(lines[lines.length - 1]).hash || '';
  } catch {
    return '';
  }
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
    const row = { ts, type: String(type), prevHash, hash, ...safePayload };
    artifacts.appendLine(file, JSON.stringify(row));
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

function verify(dataDir) {
  let lines = [];
  try {
    lines = artifacts.readLines(auditFile(dataDir));
  } catch {
    if (!fs.existsSync(auditFile(dataDir))) return { ok: true, entries: 0, problem: '' };
    return { ok: false, entries: 0, problem: 'Ligne d’audit illisible.' };
  }
  let prev = '';
  let count = 0;
  for (const line of lines) {
    let row;
    try {
      row = JSON.parse(line);
    } catch {
      return { ok: false, entries: count, problem: 'Ligne d’audit illisible.' };
    }
    const { ts, type, prevHash, hash, ...payload } = row;
    const expected = crypto
      .createHash('sha256')
      .update(`${prev}|${type}|${ts}|${JSON.stringify(payload)}`)
      .digest('hex');
    if (prevHash !== prev || hash !== expected) {
      return { ok: false, entries: count, problem: 'La chaîne d’audit a été modifiée.' };
    }
    prev = hash;
    count += 1;
  }
  return { ok: true, entries: count, problem: '' };
}

module.exports = { auditFile, logEvent, listEvents, verify };
