const fs = require('node:fs');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { ValidationError } = require('./errors.cjs');

const IMAGE_EXTENSIONS = new Set(['.png', '.jpg', '.jpeg', '.bmp', '.tif', '.tiff', '.webp', '.gif']);

function candidateCommands(options = {}) {
  const list = [];
  if (options.command) list.push(options.command);
  if (process.env.NEXUS_TESSERACT) list.push(process.env.NEXUS_TESSERACT);
  if (process.env.TESSERACT_PATH) list.push(process.env.TESSERACT_PATH);
  if (process.platform === 'win32') {
    if (process.env.ProgramFiles) list.push(path.join(process.env.ProgramFiles, 'Tesseract-OCR', 'tesseract.exe'));
    if (process.env['ProgramFiles(x86)']) list.push(path.join(process.env['ProgramFiles(x86)'], 'Tesseract-OCR', 'tesseract.exe'));
    if (process.env.LOCALAPPDATA) list.push(path.join(process.env.LOCALAPPDATA, 'Programs', 'Tesseract-OCR', 'tesseract.exe'));
  }
  list.push('tesseract');
  return [...new Set(list.filter(Boolean))];
}

function whereTesseract() {
  try {
    const tool = process.platform === 'win32' ? 'where' : 'which';
    const result = spawnSync(tool, ['tesseract'], { encoding: 'utf8', timeout: 3000 });
    if (result.status === 0) {
      const first = String(result.stdout || '').split(/\r?\n/).map((line) => line.trim()).find(Boolean);
      if (first) return first;
    }
  } catch {
    // Recherche silencieuse.
  }
  return '';
}

function findTesseract(options = {}) {
  for (const candidate of candidateCommands(options)) {
    if (candidate === 'tesseract') {
      const found = whereTesseract();
      if (found) return found;
      continue;
    }
    try {
      if (fs.existsSync(candidate)) return candidate;
    } catch {
      // Candidat illisible.
    }
  }
  return '';
}

function status(options = {}) {
  const command = findTesseract(options);
  return {
    available: Boolean(command),
    command,
    languages: ['fra', 'eng'],
    hint: command ? '' : 'OCR indisponible. Installez Tesseract-OCR (UB Mannheim) puis relancez NEXUS-01.',
  };
}

function runTesseract(command, args, timeoutMs) {
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(command, args, { windowsHide: true });
    } catch (err) {
      reject(err);
      return;
    }
    let stdout = '';
    let stderr = '';
    let finished = false;
    const timer = setTimeout(() => {
      if (finished) return;
      finished = true;
      try {
        child.kill();
      } catch {
        // Déjà arrêté.
      }
      reject(new Error('Délai OCR dépassé.'));
    }, timeoutMs);
    child.stdout?.on('data', (chunk) => {
      if (stdout.length < 300000) stdout += String(chunk);
    });
    child.stderr?.on('data', (chunk) => {
      if (stderr.length < 20000) stderr += String(chunk);
    });
    child.on('error', (err) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      reject(err);
    });
    child.on('close', (code) => {
      if (finished) return;
      finished = true;
      clearTimeout(timer);
      resolve({ code, stdout, stderr });
    });
  });
}

async function image(filePath, options = {}) {
  const file = path.resolve(String(filePath || ''));
  const ext = path.extname(file).toLowerCase();
  if (!IMAGE_EXTENSIONS.has(ext)) {
    throw new ValidationError('Format d’image non pris en charge (png, jpg, bmp, tif, webp, gif).');
  }
  if (!fs.existsSync(file) || !fs.statSync(file).isFile()) throw new ValidationError('Image introuvable.');
  const command = findTesseract(options);
  if (!command && !options.run) throw new ValidationError(status(options).hint);
  const args = [file, 'stdout', '-l', options.lang || 'fra+eng'];
  const result = options.run
    ? await options.run(command || 'tesseract', args, options.timeoutMs || 30000)
    : await runTesseract(command, args, Math.max(1000, Number(options.timeoutMs) || 30000));
  if (result.code !== 0) {
    throw new ValidationError(`OCR en échec : ${String(result.stderr || 'erreur inconnue').trim().slice(0, 200)}`);
  }
  const text = String(result.stdout || '').replace(/\r/g, '').trim();
  const truncated = text.length > 30000;
  return { path: file, text: truncated ? text.slice(0, 30000) : text, chars: Math.min(text.length, 30000), truncated };
}

module.exports = { IMAGE_EXTENSIONS, findTesseract, status, image };
