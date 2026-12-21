/**
 * Adaptateur local optionnel MarkItDown.
 * Appelle uniquement un exécutable ou un script local, sans shell.
 * Les plugins, les URI réseau et les services cloud ne sont jamais activés.
 */
const { spawn, spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { ValidationError } = require('./errors.cjs');
const { resolveInside } = require('./paths.cjs');

const MARKITDOWN_EXTENSIONS = new Set([
  '.pdf', '.docx', '.pptx', '.xlsx', '.xls', '.msg', '.epub',
  '.html', '.htm', '.csv', '.json', '.xml', '.zip',
  '.png', '.jpg', '.jpeg', '.tif', '.tiff', '.bmp', '.gif', '.webp',
]);
const MAX_FILE_BYTES = 50 * 1024 * 1024;
const DEFAULT_TIMEOUT_MS = 30000;
const MAX_TIMEOUT_MS = 120000;
const MAX_OUTPUT_CHARS = 300000;
const MAX_OUTPUT_BYTES = 4 * 1024 * 1024;
const MAX_STDERR_CHARS = 20000;

let pathCache = { key: '', value: '' };

function resetCache() {
  pathCache = { key: '', value: '' };
}

function cleanCommand(value) {
  return String(value || '').trim().replace(/^["']|["']$/g, '');
}

function inspectCommand(command, env, kind) {
  const raw = cleanCommand(command);
  if (!raw || /[\r\n\0]/.test(raw)) return null;
  if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(raw)) return null;
  if (/\.(c|m)?js$/i.test(raw)) {
    return { kind, command: process.execPath, args: [path.resolve(raw)], nodeScript: true };
  }
  if (/\.py$/i.test(raw)) {
    const python = cleanCommand(env.NEXUS_PYTHON) || (process.platform === 'win32' ? 'python' : 'python3');
    if (!python || /[\r\n\0]/.test(python)) return null;
    return { kind, command: python, args: [path.resolve(raw)], nodeScript: false };
  }
  return { kind, command: raw, args: [], nodeScript: false };
}

function pythonEngine(env) {
  if (!env.NEXUS_MARKITDOWN_PYTHON && !env.NEXUS_MARKITDOWN_ENGINE) return null;
  const python = cleanCommand(env.NEXUS_MARKITDOWN_PYTHON) || cleanCommand(env.NEXUS_PYTHON)
    || (process.platform === 'win32' ? 'python' : 'python3');
  if (!python || /[\r\n\0]/.test(python)) return null;
  const configured = cleanCommand(env.NEXUS_MARKITDOWN_ENGINE);
  const script = path.resolve(configured || path.join(__dirname, '..', 'tools', 'markitdown-engine', 'markitdown_engine.py'));
  try {
    if (!fs.statSync(script).isFile()) return null;
  } catch {
    return null;
  }
  return { kind: 'python', command: python, args: [script], nodeScript: false };
}

function findOnPath(env) {
  const key = `${process.platform}:${env.PATH || env.Path || ''}`;
  if (pathCache.key === key) return pathCache.value;
  let found = '';
  const tool = process.platform === 'win32' ? 'where' : 'which';
  try {
    const result = spawnSync(tool, ['markitdown'], {
      encoding: 'utf8',
      timeout: 3000,
      windowsHide: true,
      env,
    });
    if (result.status === 0) {
      found = String(result.stdout || '')
        .split(/\r?\n/)
        .map((line) => line.trim())
        .find(Boolean) || '';
    }
  } catch {
    // Recherche silencieuse.
  }
  pathCache = { key, value: found };
  return found;
}

function resolveEngine(options = {}) {
  if (options.disabled) return null;
  const env = options.env || process.env;
  if (env.NEXUS_MARKITDOWN_BIN) {
    return inspectCommand(env.NEXUS_MARKITDOWN_BIN, env, 'cli');
  }
  const python = pythonEngine(env);
  if (python) return python;
  const localBin = process.platform === 'win32' && env.USERPROFILE
    ? path.join(env.USERPROFILE, 'NEXUS-01-markitdown', '.venv', 'Scripts', 'markitdown.exe')
    : '';
  if (localBin) {
    try {
      if (fs.statSync(localBin).isFile()) return inspectCommand(localBin, env, 'cli');
    } catch {
      // Pas encore installé par l’assistant.
    }
  }
  const found = findOnPath(env);
  return found ? inspectCommand(found, env, 'cli') : null;
}

function validateFile(filePath, options = {}) {
  const raw = String(filePath || '').trim();
  if (!raw) throw new ValidationError('Fichier introuvable.');
  let file;
  if (options.allowedRoot) {
    file = resolveInside(options.allowedRoot, raw, { mustExist: true });
  } else {
    file = path.resolve(raw);
  }
  let stat;
  try {
    stat = fs.statSync(file);
  } catch {
    throw new ValidationError('Fichier introuvable.');
  }
  if (!stat.isFile()) throw new ValidationError('Le chemin n’est pas un fichier.');
  if (stat.size > MAX_FILE_BYTES) throw new ValidationError('Fichier trop volumineux (50 Mo maximum).');
  const ext = path.extname(file).toLowerCase();
  if (!MARKITDOWN_EXTENSIONS.has(ext)) {
    throw new ValidationError(`Format non pris en charge par MarkItDown : ${ext || 'sans extension'}.`);
  }
  return file;
}

function runEngine(engine, file, options = {}, env = process.env) {
  return new Promise((resolve, reject) => {
    const maxChars = Math.max(1000, Math.min(MAX_OUTPUT_CHARS, Number(options.maxChars) || 120000));
    const timeoutMs = Math.max(500, Math.min(MAX_TIMEOUT_MS, Number(options.timeoutMs) || DEFAULT_TIMEOUT_MS));
    const maxBytes = Math.min(MAX_OUTPUT_BYTES, Math.max(256 * 1024, maxChars * 4 + 64 * 1024));
    let child;
    try {
      child = spawn(engine.command, [...engine.args, file], {
        env: {
          ...env,
          MARKITDOWN_ENABLE_PLUGINS: 'false',
          ...(engine.nodeScript ? { ELECTRON_RUN_AS_NODE: '1' } : {}),
        },
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch (err) {
      reject(new ValidationError(`Démarrage de MarkItDown impossible : ${String(err?.message || err).slice(0, 200)}`));
      return;
    }

    const chunks = [];
    let outputBytes = 0;
    let stderr = '';
    let capped = false;
    let timedOut = false;
    let settled = false;

    const kill = () => {
      try {
        child.kill();
      } catch {
        // Déjà arrêté.
      }
    };
    const finish = (error, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      if (error) reject(error);
      else resolve(value);
    };
    const timer = setTimeout(() => {
      timedOut = true;
      kill();
    }, timeoutMs);

    child.stdout?.on('data', (chunk) => {
      if (capped) return;
      const buffer = Buffer.isBuffer(chunk) ? chunk : Buffer.from(String(chunk));
      const remaining = maxBytes - outputBytes;
      if (remaining <= 0) {
        capped = true;
        kill();
        return;
      }
      const part = buffer.length > remaining ? buffer.subarray(0, remaining) : buffer;
      chunks.push(part);
      outputBytes += part.length;
      if (buffer.length > remaining) {
        capped = true;
        kill();
      }
    });
    child.stderr?.on('data', (chunk) => {
      if (stderr.length >= MAX_STDERR_CHARS) return;
      stderr += String(chunk).slice(0, MAX_STDERR_CHARS - stderr.length);
    });
    child.on('error', (err) => {
      const detail = err?.code === 'ENOENT'
        ? 'commande introuvable. Installez MarkItDown ou définissez NEXUS_MARKITDOWN_BIN.'
        : String(err?.message || err).slice(0, 200);
      finish(new ValidationError(`MarkItDown ne démarre pas : ${detail}`));
    });
    child.on('close', (code, signal) => {
      if (timedOut) {
        finish(new ValidationError(`Conversion MarkItDown trop longue (${Math.round(timeoutMs / 1000)} s maximum).`));
        return;
      }
      if (!capped && code !== 0) {
        const detail = stderr.replace(/\s+/g, ' ').trim().slice(0, 200) || `code ${code ?? signal ?? 'inconnu'}`;
        finish(new ValidationError(`Conversion MarkItDown impossible : ${detail}`));
        return;
      }
      let text = Buffer.concat(chunks).toString('utf8').replace(/\r\n?/g, '\n').trim();
      const cut = text.length > maxChars;
      if (cut) text = text.slice(0, maxChars);
      finish(null, {
        text,
        chars: text.length,
        truncated: capped || cut,
        engine: engine.kind,
      });
    });
  });
}

async function convertFile(filePath, options = {}) {
  const env = options.env || process.env;
  const engine = resolveEngine({ env, disabled: options.disabled });
  if (!engine) return null;
  const file = validateFile(filePath, options);
  return runEngine(engine, file, options, env);
}

module.exports = {
  MARKITDOWN_EXTENSIONS,
  convertFile,
  resolveEngine,
  resetCache,
};
