const fs = require('node:fs');
const path = require('node:path');
const { redactText } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');

let logFile = null;
const MAX_BYTES = 2 * 1024 * 1024;

function redact(value, depth = 0) {
  if (depth > 4) return '…';
  if (typeof value === 'string') {
    const clean = redactText(value);
    return clean.length > 500 ? `${clean.slice(0, 500)}…` : clean;
  }
  if (Array.isArray(value)) return value.slice(0, 20).map((v) => redact(v, depth + 1));
  if (value && typeof value === 'object') {
    const out = {};
    for (const [key, val] of Object.entries(value)) {
      if (/key|token|secret|password|authorization/i.test(key)) {
        out[key] = '[masqué]';
      } else {
        out[key] = redact(val, depth + 1);
      }
    }
    return out;
  }
  return value;
}

function init(dir) {
  try {
    fs.mkdirSync(dir, { recursive: true });
    logFile = path.join(dir, 'nexus-01.log');
    if (fs.existsSync(logFile) && fs.statSync(logFile).size > MAX_BYTES) {
      fs.renameSync(logFile, `${logFile}.old`);
    }
  } catch {
    logFile = null;
  }
}

function write(level, message, extra) {
  const detail = extra ? ` ${JSON.stringify(redact(extra))}` : '';
  const line = `${new Date().toISOString()} [${level}] ${redactText(String(message))}${detail}`;
  if (level === 'error') process.stderr.write(`${line}\n`);
  else process.stdout.write(`${line}\n`);
  if (!logFile) return;
  try {
    artifacts.appendLine(logFile, line);
  } catch {
    /* disque plein ou verrou : on ne bloque pas l'application */
  }
}

const log = {
  info: (message, extra) => write('info', message, extra),
  warn: (message, extra) => write('warn', message, extra),
  error: (message, extra) => write('error', message, extra),
  path: () => logFile,
};

module.exports = { init, log };
