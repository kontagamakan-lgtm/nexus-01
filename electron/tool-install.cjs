/**
 * Installation guidée des outils externes de NEXUS-01.
 * Catalogue fixe, sources officielles HTTPS, appels sans shell et sorties bornées.
 * Aucun identifiant arbitraire du renderer n'est exécuté : seuls les outils du
 * catalogue sont installables. Obsidian n'est pas géré par ce module.
 */
'use strict';

const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { spawn, spawnSync } = require('node:child_process');
const { ValidationError } = require('./errors.cjs');
const { log } = require('./logger.cjs');
const ytdlp = require('./ytdlp.cjs');
const ytdlpInstall = require('./ytdlp-install.cjs');

const INSTALL_TIMEOUT_MS = 15 * 60 * 1000;
const DOWNLOAD_TIMEOUT_MS = 30 * 1000;
const MAX_SCRIPT_BYTES = 2 * 1024 * 1024;
const MAX_OUTPUT_CAPTURE = 16000;
const MAX_DIAGNOSTIC_CHARS = 220;
const SCULTA_PRINT_REPO = 'https://github.com/wrong-nebula/sculta';
const SCULTA_PRINT_PACKAGE = 'sculta-print';
const SCULTA_PRINT_COMMAND = `cargo install --git ${SCULTA_PRINT_REPO} ${SCULTA_PRINT_PACKAGE}`;

const CATALOG = Object.freeze([
  Object.freeze({
    id: 'hex',
    label: 'Hex',
    description: 'Dictée locale, réunions et sous-titres.',
    method: 'script',
    source: 'https://anoma.ly/hex/files/install-windows.ps1',
    note: 'Après l’installation, ouvrez Hex et installez un modèle local pour activer la dictée.',
  }),
  Object.freeze({
    id: 'sculta',
    label: 'Sculta',
    description: 'CAO 3D en ligne de commande.',
    method: 'script',
    source: 'https://raw.githubusercontent.com/wrong-nebula/sculta/main/scripts/install.ps1',
    note: 'Après l’installation, Sculta est détecté sans redémarrer le PC.',
  }),
  Object.freeze({
    id: 'sculta-print',
    label: 'Sculta Print',
    description: 'Impression 3D et export 3MF.',
    method: 'cargo',
    source: SCULTA_PRINT_REPO,
    command: SCULTA_PRINT_COMMAND,
    note: 'Avec Rust et cargo, NEXUS-01 installe Sculta Print automatiquement. Sinon, exécutez la commande officielle ci-dessous.',
  }),
  Object.freeze({
    id: 'snow-shot',
    label: 'Snow Shot',
    description: 'Captures d’écran et OCR local via MCP.',
    method: 'winget',
    wingetId: 'mg-chao.snow-shot',
    source: 'https://github.com/mg-chao/snow-shot',
    note: 'Après l’installation, ouvrez Snow Shot, activez le serveur MCP puis ajoutez-le dans Paramètres → Serveurs MCP externes.',
  }),
  Object.freeze({
    id: 'tesseract',
    label: 'Tesseract OCR',
    description: 'OCR local des images et des captures.',
    method: 'winget',
    wingetId: 'UB-Mannheim.TesseractOCR',
    source: 'https://github.com/UB-Mannheim/tesseract/wiki',
    note: 'Windows peut demander une confirmation administrateur (UAC) pendant l’installation.',
  }),
  Object.freeze({
    id: 'magnitude',
    label: 'Magnitude',
    description: 'Moteur de modèles locaux.',
    method: 'script',
    source: 'https://magnitude.dev/install.ps1',
    note: 'Le moteur local démarre depuis NEXUS-01 après l’installation.',
  }),
  Object.freeze({
    id: 'markitdown',
    label: 'MarkItDown',
    description: 'Conversion locale PPTX, XLS, MSG, EPUB et ZIP.',
    method: 'markitdown',
    source: 'https://github.com/microsoft/markitdown',
    note: 'NEXUS-01 crée un environnement Python isolé et y installe la CLI MarkItDown.',
  }),
  Object.freeze({
    id: 'infisical',
    label: 'Infisical CLI',
    description: 'Synchronisation manuelle de secrets.',
    method: 'winget',
    wingetId: 'infisical.infisical',
    source: 'https://infisical.com',
    note: 'Renseignez ensuite le projet dans Paramètres → Infisical.',
  }),
  Object.freeze({
    id: 'yt-dlp',
    label: 'yt-dlp',
    description: 'Inspection et téléchargement contrôlé de médias (optionnel).',
    method: 'ytdlp',
    optional: true,
    source: ytdlpInstall.YTDLP_EXE_URL,
    note: 'Source officielle GitHub en HTTPS, empreinte SHA-256 vérifiée. Mise à jour manuelle depuis cet assistant, jamais automatique.',
  }),
  Object.freeze({
    id: 'ffmpeg',
    label: 'ffmpeg + ffprobe',
    description: 'Fusion vidéo/audio, extraction audio et métadonnées (optionnel).',
    method: 'winget',
    wingetId: 'Gyan.FFmpeg',
    optional: true,
    source: 'https://ffmpeg.org/download.html',
    note: 'Optionnel : sans ffmpeg, NEXUS-01 garde les téléchargements vidéo simples et les sous-titres, en mode dégradé.',
  }),
]);

const MARKITDOWN_SCRIPT = String.raw`$ErrorActionPreference = 'Stop'

function Test-PythonVersion {
  param([string]$Exe)
  if (-not $Exe) { return $false }
  try {
    $raw = (& $Exe -c 'import sys; print(sys.version_info[0], sys.version_info[1])' 2>$null | Out-String).Trim()
    if ($LASTEXITCODE -ne 0 -or -not $raw) { return $false }
    $parts = $raw -split '\s+'
    if ($parts.Count -lt 2) { return $false }
    $major = [int]$parts[0]
    $minor = [int]$parts[1]
    return ($major -eq 3 -and $minor -ge 10 -and $minor -le 14)
  } catch {
    return $false
  }
}

$python = ''
$cmd = Get-Command python.exe -ErrorAction SilentlyContinue
if ($cmd -and (Test-PythonVersion $cmd.Source)) { $python = $cmd.Source }
if (-not $python) {
  $py = Get-Command py.exe -ErrorAction SilentlyContinue
  if ($py) {
    foreach ($v in @('-3.14', '-3.13', '-3.12', '-3.11', '-3.10')) {
      $candidate = (& $py.Source $v -c 'import sys; print(sys.executable)' 2>$null | Out-String).Trim()
      if ($LASTEXITCODE -eq 0 -and $candidate -and (Test-PythonVersion $candidate)) {
        $python = $candidate
        break
      }
    }
  }
}
if (-not $python) {
  $winget = Get-Command winget.exe -ErrorAction SilentlyContinue
  if (-not $winget) { throw 'Python 3.10 a 3.14 est requis et winget est introuvable.' }
  & $winget.Source install --id Python.Python.3.14 -e --silent --accept-package-agreements --accept-source-agreements --disable-interactivity --scope user
  if ($LASTEXITCODE -ne 0) { throw 'Installation de Python impossible.' }
  $roots = @((Join-Path $env:LOCALAPPDATA 'Programs\Python'), $env:ProgramFiles)
  foreach ($minor in 14..10) {
    foreach ($root in $roots) {
      if (-not $root) { continue }
      $folder = Join-Path $root ('Python3' + $minor)
      $candidate = Join-Path $folder 'python.exe'
      if ((Test-Path $candidate) -and (Test-PythonVersion $candidate)) {
        $python = $candidate
        break
      }
    }
    if ($python) { break }
  }
}
if (-not $python) { throw 'Python 3.10 a 3.14 reste introuvable apres installation.' }

$dir = Join-Path $env:USERPROFILE 'NEXUS-01-markitdown'
$venv = Join-Path $dir '.venv'
$venvPython = Join-Path $venv 'Scripts\python.exe'
$markitdown = Join-Path $venv 'Scripts\markitdown.exe'
if (-not (Test-Path $markitdown)) {
  New-Item -ItemType Directory -Force -Path $dir | Out-Null
  if (-not (Test-Path $venvPython)) {
    & $python -m venv $venv
    if ($LASTEXITCODE -ne 0) { throw 'Creation de l environnement Python isole impossible.' }
  }
  & $venvPython -m pip install --disable-pip-version-check --no-input 'markitdown[pdf,docx,pptx,xlsx,xls,outlook]>=0.1.9,<0.2.0'
  if ($LASTEXITCODE -ne 0) { throw 'Installation de MarkItDown impossible.' }
}
if (-not (Test-Path $markitdown)) { throw 'Commande markitdown introuvable apres installation.' }
[Environment]::SetEnvironmentVariable('NEXUS_MARKITDOWN_BIN', $markitdown, 'User')
Write-Output ('MarkItDown installe : ' + $markitdown)
`;

function cleanText(value, max = 500) {
  return String(value ?? '').replace(/[\r\n\t]+/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
}

function isFile(filePath) {
  if (!filePath) return false;
  try {
    return fs.statSync(filePath).isFile();
  } catch {
    return false;
  }
}

function spawnEnv(env) {
  return { ...process.env, ...(env || {}) };
}

function resolveExecutable(candidate, env, platform) {
  const raw = String(candidate || '').trim().replace(/^["']+|["']+$/g, '');
  if (!raw || /[\r\n\0]/.test(raw)) return '';
  if (path.isAbsolute(raw) || /[\\/]/.test(raw)) {
    const absolute = path.resolve(raw);
    return isFile(absolute) ? absolute : '';
  }
  try {
    const tool = platform === 'win32' ? 'where' : 'which';
    const result = spawnSync(tool, [raw], {
      encoding: 'utf8',
      timeout: 3000,
      windowsHide: true,
      env: spawnEnv(env),
    });
    if (result.status !== 0) return '';
    const lines = String(result.stdout || '').split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
    // Windows peut refuser stat() sur l’alias WindowsApps de winget : `where` a déjà répondu.
    return lines.find((line) => isFile(line)) || lines[0] || '';
  } catch {
    return '';
  }
}

function firstFile(candidates) {
  for (const candidate of candidates) {
    if (candidate && isFile(candidate)) return candidate;
  }
  return '';
}

function pathWithEnv(env, key, names) {
  const base = env?.[key];
  if (!base) return [];
  return names.map((name) => path.join(base, name));
}

function rustMsiBinDirs(env, platform) {
  if (platform !== 'win32') return [];
  const bases = [
    env?.ProgramFiles,
    env?.ProgramW6432,
    env?.['ProgramFiles(x86)'],
    env?.LOCALAPPDATA ? path.join(env.LOCALAPPDATA, 'Programs') : '',
  ].filter(Boolean);
  const dirs = [];
  for (const base of bases) {
    let entries = [];
    try {
      entries = fs.readdirSync(base, { withFileTypes: true });
    } catch {
      continue;
    }
    for (const entry of entries) {
      if (!entry.isDirectory() || !/^Rust(?:\s+stable\b.*)?$/i.test(entry.name)) continue;
      dirs.push(path.join(base, entry.name, 'bin'));
    }
  }
  return [...new Set(dirs)];
}

function cargoBinDirs(env, platform) {
  const dirs = [];
  if (env?.CARGO_HOME) dirs.push(path.join(env.CARGO_HOME, 'bin'));
  if (env?.USERPROFILE) dirs.push(path.join(env.USERPROFILE, '.cargo', 'bin'));
  if (env?.HOME) dirs.push(path.join(env.HOME, '.cargo', 'bin'));
  dirs.push(...rustMsiBinDirs(env, platform));
  return [...new Set(dirs)];
}

function cargoBinFile(env, platform, name) {
  const exe = platform === 'win32' ? `${name}.exe` : name;
  return firstFile(cargoBinDirs(env, platform).map((dir) => path.join(dir, exe)));
}

function resolveRustToolchain(env, platform) {
  const resolveOne = (name) => resolveExecutable(name, env, platform) || cargoBinFile(env, platform, name);
  const cargo = resolveOne('cargo');
  const rustc = resolveOne('rustc');
  return { available: Boolean(cargo && rustc), cargo, rustc };
}

function cargoInstallEnv(env, rust) {
  const extra = [];
  if (rust.cargo && (path.isAbsolute(rust.cargo) || /[\\/]/.test(rust.cargo))) {
    extra.push(path.dirname(rust.cargo));
  }
  if (rust.rustc && (path.isAbsolute(rust.rustc) || /[\\/]/.test(rust.rustc))) {
    extra.push(path.dirname(rust.rustc));
  }
  const out = { CARGO_TERM_COLOR: 'never' };
  if (extra.length === 0) return out;
  const current = env?.PATH || env?.Path || process.env.PATH || process.env.Path || '';
  out.PATH = [...new Set(extra), current].filter(Boolean).join(path.delimiter);
  if (rust.rustc) out.RUSTC = rust.rustc;
  return out;
}

function detectHex(ctx) {
  const { env, platform } = ctx;
  const override = cleanText(env.NEXUS_HEX, 1000);
  if (override) {
    const found = resolveExecutable(override, env, platform);
    return { installed: Boolean(found), detail: found || 'NEXUS_HEX pointe vers un fichier introuvable.' };
  }
  const known = firstFile(pathWithEnv(env, 'APPDATA', [path.join('hex', 'bin', 'hex.com'), path.join('hex', 'bin', 'hex.exe')]));
  if (known) return { installed: true, detail: known };
  const found = resolveExecutable('hex', env, platform);
  return { installed: Boolean(found), detail: found };
}

function detectSculta(ctx) {
  const { env, platform } = ctx;
  const override = cleanText(env.NEXUS_SCULTA_BIN, 1000);
  if (override) {
    const found = resolveExecutable(override, env, platform);
    return { installed: Boolean(found), detail: found || 'NEXUS_SCULTA_BIN pointe vers un fichier introuvable.' };
  }
  const known = firstFile(pathWithEnv(env, 'LOCALAPPDATA', [path.join('sculta', 'bin', 'sculta.exe')]));
  if (known) return { installed: true, detail: known };
  const found = resolveExecutable('sculta', env, platform);
  return { installed: Boolean(found), detail: found };
}

function detectScultaPrint(ctx) {
  const { env, platform } = ctx;
  const override = cleanText(env.NEXUS_SCULTA_PRINT_BIN, 1000);
  if (override) {
    const found = resolveExecutable(override, env, platform);
    return { installed: Boolean(found), detail: found || 'NEXUS_SCULTA_PRINT_BIN pointe vers un fichier introuvable.' };
  }
  const known = firstFile([
    ...pathWithEnv(env, 'LOCALAPPDATA', [path.join('sculta', 'bin', 'sculta-print.exe')]),
    cargoBinFile(env, platform, 'sculta-print'),
  ]);
  if (known) return { installed: true, detail: known };
  const found = resolveExecutable('sculta-print', env, platform);
  return { installed: Boolean(found), detail: found };
}

function detectSnowShot(ctx) {
  const { env, platform } = ctx;
  const override = cleanText(env.NEXUS_SNOW_SHOT_BIN || env.NEXUS_SNOW_SHOT_MCP, 1000);
  if (override) {
    const found = resolveExecutable(override, env, platform);
    return { installed: Boolean(found), detail: found || 'NEXUS_SNOW_SHOT_BIN pointe vers un fichier introuvable.' };
  }
  const byPath = resolveExecutable('snow-shot-mcp.exe', env, platform)
    || resolveExecutable('snow-shot.exe', env, platform);
  if (byPath) return { installed: true, detail: byPath };
  if (platform === 'win32') {
    const roots = [
      env.LOCALAPPDATA && path.join(env.LOCALAPPDATA, 'Programs'),
      env.ProgramFiles,
      env['ProgramFiles(x86)'],
      env.LOCALAPPDATA,
      env.APPDATA,
    ].filter(Boolean);
    const candidates = [];
    for (const root of roots) {
      for (const folder of ['Snow Shot', 'SnowShot', 'snow-shot']) {
        const dir = path.join(root, folder);
        for (const name of ['snow-shot-mcp.exe', 'Snow Shot.exe', 'SnowShot.exe', 'snow-shot.exe']) {
          candidates.push(path.join(dir, name), path.join(dir, 'bin', name));
        }
      }
    }
    const known = firstFile(candidates);
    if (known) return { installed: true, detail: known };
  }
  return { installed: false, detail: '' };
}

function detectTesseract(ctx) {
  const { env, platform } = ctx;
  const override = cleanText(env.NEXUS_TESSERACT || env.TESSERACT_PATH, 1000);
  if (override) {
    const found = resolveExecutable(override, env, platform);
    return { installed: Boolean(found), detail: found || 'Le chemin Tesseract configuré est introuvable.' };
  }
  if (platform === 'win32') {
    const known = firstFile([
      ...pathWithEnv(env, 'ProgramFiles', [path.join('Tesseract-OCR', 'tesseract.exe')]),
      ...pathWithEnv(env, 'ProgramFiles(x86)', [path.join('Tesseract-OCR', 'tesseract.exe')]),
      ...pathWithEnv(env, 'LOCALAPPDATA', [path.join('Programs', 'Tesseract-OCR', 'tesseract.exe')]),
    ]);
    if (known) return { installed: true, detail: known };
  }
  const found = resolveExecutable('tesseract', env, platform);
  return { installed: Boolean(found), detail: found };
}

function detectMagnitude(ctx) {
  const { env, platform } = ctx;
  const override = cleanText(env.NEXUS_MAGNITUDE_BIN, 1000);
  if (override) {
    const found = resolveExecutable(override, env, platform);
    return { installed: Boolean(found), detail: found || 'NEXUS_MAGNITUDE_BIN pointe vers un fichier introuvable.' };
  }
  const known = firstFile([
    ...pathWithEnv(env, 'LOCALAPPDATA', [path.join('Programs', 'Magnitude CLI', 'magnitude.exe')]),
    ...(env.USERPROFILE
      ? [
          path.join(env.USERPROFILE, '.magnitude', 'cli', 'bin', 'magnitude.exe'),
          path.join(env.USERPROFILE, '.magnitude', 'cli', 'current', 'magnitude.exe'),
        ]
      : []),
  ]);
  if (known) return { installed: true, detail: known };
  const found = resolveExecutable('magnitude', env, platform);
  return { installed: Boolean(found), detail: found };
}

function detectMarkitdown(ctx) {
  const { env, platform } = ctx;
  const override = cleanText(env.NEXUS_MARKITDOWN_BIN, 1000);
  if (override) {
    const found = resolveExecutable(override, env, platform);
    return { installed: Boolean(found), detail: found || 'NEXUS_MARKITDOWN_BIN pointe vers un fichier introuvable.' };
  }
  if (platform === 'win32' && env.USERPROFILE) {
    const known = firstFile([path.join(env.USERPROFILE, 'NEXUS-01-markitdown', '.venv', 'Scripts', 'markitdown.exe')]);
    if (known) return { installed: true, detail: known };
  }
  try {
    const markitdown = require('./markitdown.cjs');
    const engine = markitdown.resolveEngine({ env: spawnEnv(env) });
    return { installed: Boolean(engine), detail: engine?.command || '' };
  } catch {
    return { installed: false, detail: '' };
  }
}

function detectInfisical(ctx) {
  const { env, platform, dataDir } = ctx;
  const cliPath = cleanText(env.NEXUS_INFISICAL_BIN, 1000);
  if (cliPath) {
    const found = resolveExecutable(cliPath, env, platform);
    return { installed: Boolean(found), detail: found || 'NEXUS_INFISICAL_BIN pointe vers un fichier introuvable.' };
  }
  try {
    const infisical = require('./infisical.cjs');
    const configured = cleanText(infisical.status(dataDir)?.cliPath, 1000);
    if (configured && configured !== 'infisical') {
      const found = resolveExecutable(configured, env, platform);
      if (found) return { installed: true, detail: found };
    }
  } catch {
    // Configuration illisible : poursuite avec les emplacements standards.
  }
  const known = firstFile(pathWithEnv(env, 'LOCALAPPDATA', [path.join('Microsoft', 'WinGet', 'Links', 'infisical.exe')]));
  if (known) return { installed: true, detail: known };
  const found = resolveExecutable('infisical', env, platform);
  return { installed: Boolean(found), detail: found };
}

function detectYtdlp(ctx) {
  const { env, platform } = ctx;
  const override = cleanText(env.NEXUS_YTDLP_BIN, 1000);
  if (override) {
    const found = ytdlp.resolveYtdlpBinary(env, platform);
    return {
      installed: Boolean(found),
      detail: found || 'NEXUS_YTDLP_BIN pointe vers un fichier introuvable.',
      version: found ? ytdlp.ytdlpVersion(found, env) : '',
    };
  }
  const found = ytdlp.resolveYtdlpBinary(env, platform);
  return {
    installed: Boolean(found),
    detail: found || '',
    version: found ? ytdlp.ytdlpVersion(found, env) : '',
  };
}

function detectFfmpeg(ctx) {
  const { env, platform } = ctx;
  const status = ytdlp.ffmpegStatus(env, platform);
  let detail = status.ffmpeg || '';
  if (status.available) detail = `${status.ffmpeg} · ${status.ffprobe}`;
  else if (env.NEXUS_FFMPEG_BIN && !status.ffmpeg) detail = 'NEXUS_FFMPEG_BIN pointe vers un fichier introuvable.';
  else if (env.NEXUS_FFPROBE_BIN && !status.ffprobe) detail = 'NEXUS_FFPROBE_BIN pointe vers un fichier introuvable.';
  else if (status.ffmpeg && !status.ffprobe) detail = 'ffmpeg détecté, mais ffprobe est introuvable.';
  else if (status.ffprobe && !status.ffmpeg) detail = 'ffprobe détecté, mais ffmpeg est introuvable.';
  return { installed: status.available, detail, version: status.version };
}

const DETECTORS = Object.freeze({
  hex: detectHex,
  sculta: detectSculta,
  'sculta-print': detectScultaPrint,
  'snow-shot': detectSnowShot,
  tesseract: detectTesseract,
  magnitude: detectMagnitude,
  markitdown: detectMarkitdown,
  infisical: detectInfisical,
  'yt-dlp': detectYtdlp,
  ffmpeg: detectFfmpeg,
});

function defaultRunProcess(command, args, options = {}) {
  return new Promise((resolve) => {
    const timeoutMs = Math.max(1000, Number(options.timeoutMs) || INSTALL_TIMEOUT_MS);
    let child;
    let stdout = '';
    let stderr = '';
    let settled = false;
    let timedOut = false;
    let spawnError = '';
    const finish = (code, signal) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      resolve({
        code: typeof code === 'number' ? code : -1,
        signal: signal || '',
        stdout,
        stderr,
        timedOut,
        error: spawnError,
      });
    };
    try {
      child = spawn(command, args, {
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: spawnEnv(options.env),
      });
    } catch (err) {
      spawnError = cleanText(err?.message || 'démarrage impossible', 500);
      resolve({ code: -1, signal: '', stdout: '', stderr: '', timedOut: false, error: spawnError });
      return;
    }
    const timer = setTimeout(() => {
      timedOut = true;
      try {
        child.kill();
      } catch {
        // Processus déjà arrêté.
      }
      finish(-1, 'TIMEOUT');
    }, timeoutMs);
    child.stdout?.on('data', (chunk) => {
      stdout = `${stdout}${String(chunk)}`.slice(-MAX_OUTPUT_CAPTURE);
    });
    child.stderr?.on('data', (chunk) => {
      stderr = `${stderr}${String(chunk)}`.slice(-MAX_OUTPUT_CAPTURE);
    });
    child.on('error', (err) => {
      spawnError = err?.code === 'ENOENT'
        ? `Commande introuvable : ${command}`
        : cleanText(err?.message || 'erreur de démarrage', 500);
      finish(-1);
    });
    child.on('close', (code, signal) => finish(code, signal));
  });
}

async function defaultDownloadText(url, options = {}) {
  if (!/^https:\/\//i.test(String(url || ''))) throw new Error('Source non HTTPS refusée.');
  if (typeof fetch !== 'function') throw new Error('Téléchargement HTTPS indisponible.');
  const timeoutMs = Math.max(1000, Number(options.timeoutMs) || DOWNLOAD_TIMEOUT_MS);
  const maxBytes = Math.max(1024, Number(options.maxBytes) || MAX_SCRIPT_BYTES);
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, {
      redirect: 'follow',
      signal: controller.signal,
      headers: { 'user-agent': 'NEXUS-01 tool installer' },
    });
    if (response.url && !/^https:\/\//i.test(response.url)) throw new Error('Redirection non HTTPS refusée.');
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    const declared = Number(response.headers.get('content-length') || 0);
    if (declared > maxBytes) throw new Error('Script trop volumineux.');
    const text = await response.text();
    if (Buffer.byteLength(text, 'utf8') > maxBytes) throw new Error('Script trop volumineux.');
    return text;
  } catch (err) {
    if (err?.name === 'AbortError') throw new Error('Délai de téléchargement dépassé.');
    throw err;
  } finally {
    clearTimeout(timer);
  }
}

function diagnosticFrom(result) {
  if (!result) return '';
  if (result.timedOut) return 'Délai d’installation dépassé.';
  if (result.error) return cleanText(result.error, MAX_DIAGNOSTIC_CHARS);
  const output = `${result.stderr || ''}\n${result.stdout || ''}`
    .split(/\r?\n/)
    .map((line) => cleanText(line, MAX_DIAGNOSTIC_CHARS))
    .filter(Boolean);
  return output.slice(-1)[0] || '';
}

function normalizeDetection(value) {
  if (typeof value === 'boolean') return { installed: value, detail: '' };
  if (!value || typeof value !== 'object') return { installed: false, detail: '' };
  return {
    installed: Boolean(value.installed ?? value.found),
    detail: cleanText(value.detail ?? value.path ?? '', 1000),
    version: cleanText(value.version ?? '', 80),
  };
}

function createToolInstaller(options = {}) {
  const env = options.env || process.env;
  const platform = options.platform || process.platform;
  const dataDir = options.dataDir || '';
  const downloadText = typeof options.downloadText === 'function' ? options.downloadText : defaultDownloadText;
  const runProcess = typeof options.runProcess === 'function' ? options.runProcess : defaultRunProcess;
  const customDetect = options.detect;
  const pending = new Map();

  const context = { env, platform, dataDir };

  function detectOne(tool) {
    let value;
    if (typeof customDetect === 'function') value = customDetect(tool, context);
    else if (customDetect && typeof customDetect[tool.id] === 'function') value = customDetect[tool.id](context);
    else value = DETECTORS[tool.id](context);
    return normalizeDetection(value);
  }

  function hasWinget() {
    if (options.hasWinget !== undefined) return Boolean(options.hasWinget);
    return platform === 'win32' && Boolean(resolveExecutable('winget', env, platform));
  }

  function rustStatus() {
    if (options.hasRust !== undefined) {
      const available = Boolean(options.hasRust);
      return { available, cargo: available ? 'cargo' : '', rustc: '' };
    }
    return resolveRustToolchain(env, platform);
  }

  function buildStatus() {
    const wingetAvailable = hasWinget();
    const rust = rustStatus();
    const items = CATALOG.map((tool) => {
      const detection = detectOne(tool);
      const installed = detection.installed;
      let installable = platform === 'win32' && tool.method !== 'manual' && !installed;
      let detail = detection.detail;
      if (installed) {
        installable = false;
        if (!detail) detail = 'Installé.';
      } else if (platform !== 'win32') {
        installable = false;
        detail = 'Installation automatique disponible uniquement sous Windows.';
      } else if (tool.method === 'winget' && !wingetAvailable) {
        installable = false;
        detail = 'winget est introuvable. Installez App Installer (winget), puis réessayez.';
      } else if (tool.method === 'cargo' && !rust.available) {
        installable = false;
        detail = 'Rust (rustc) et cargo sont introuvables. Installez Rust depuis https://rustup.rs, puis relancez la vérification.';
      }
      return {
        id: tool.id,
        label: tool.label,
        description: tool.description,
        installed,
        installable,
        method: tool.method,
        source: tool.source,
        ...(tool.command ? { command: tool.command } : {}),
        note: tool.note,
        detail,
        version: detection.version || '',
        optional: tool.optional === true,
      };
    });
    const missing = items.filter((item) => !item.installed).length;
    return {
      platform,
      items,
      missing,
      installableMissing: items.filter((item) => item.installable).length,
      allInstalled: missing === 0,
    };
  }

  function status() {
    return buildStatus();
  }

  async function runPowerShell(content, label) {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-tool-'));
    const script = path.join(dir, 'install.ps1');
    try {
      fs.writeFileSync(script, content, { encoding: 'utf8' });
      return await runProcess(
        'powershell.exe',
        ['-NoProfile', '-NonInteractive', '-ExecutionPolicy', 'Bypass', '-File', script],
        { timeoutMs: INSTALL_TIMEOUT_MS, label },
      );
    } finally {
      try {
        fs.rmSync(dir, { recursive: true, force: true });
      } catch {
        // Nettoyage silencieux du dossier temporaire.
      }
    }
  }

  async function runWinget(tool) {
    return runProcess(
      'winget',
      [
        'install',
        '--id', tool.wingetId,
        '--exact',
        '--source', 'winget',
        '--silent',
        '--accept-package-agreements',
        '--accept-source-agreements',
        '--disable-interactivity',
      ],
      { timeoutMs: INSTALL_TIMEOUT_MS, label: tool.label },
    );
  }

  async function runYtdlpScript(tool) {
    const sums = await downloadText(ytdlpInstall.YTDLP_SUMS_URL, {
      timeoutMs: DOWNLOAD_TIMEOUT_MS,
      maxBytes: 256 * 1024,
    });
    const expected = ytdlpInstall.parseYtdlpSum(sums);
    return runPowerShell(ytdlpInstall.buildYtdlpScript(expected), tool.label);
  }

  async function runScriptTool(tool) {
    const script = await downloadText(tool.source, {
      timeoutMs: DOWNLOAD_TIMEOUT_MS,
      maxBytes: MAX_SCRIPT_BYTES,
    });
    if (typeof script !== 'string' || !script.trim()) throw new Error('Script d’installation vide.');
    if (Buffer.byteLength(script, 'utf8') > MAX_SCRIPT_BYTES) throw new Error('Script d’installation trop volumineux.');
    return runPowerShell(script, tool.label);
  }

  async function execute(tool) {
    if (tool.method === 'manual') {
      return {
        id: tool.id,
        ok: false,
        installed: false,
        alreadyInstalled: false,
        restartRequired: false,
        message: tool.note,
      };
    }
    if (platform !== 'win32') {
      return {
        id: tool.id,
        ok: false,
        installed: false,
        alreadyInstalled: false,
        restartRequired: false,
        message: 'Installation automatique disponible uniquement sous Windows.',
      };
    }
    if (tool.method === 'winget' && !hasWinget()) {
      return {
        id: tool.id,
        ok: false,
        installed: false,
        alreadyInstalled: false,
        restartRequired: false,
        message: 'winget est introuvable. Installez App Installer (winget), puis réessayez.',
      };
    }
    const rust = rustStatus();
    if (tool.method === 'cargo' && !rust.available) {
      return {
        id: tool.id,
        ok: false,
        installed: false,
        alreadyInstalled: false,
        restartRequired: false,
        message: `Rust (rustc) et cargo sont introuvables. Installez Rust depuis https://rustup.rs, puis exécutez : ${tool.command}`,
      };
    }
    let result;
    try {
      if (tool.method === 'winget') result = await runWinget(tool);
      else if (tool.method === 'markitdown') result = await runPowerShell(MARKITDOWN_SCRIPT, tool.label);
      else if (tool.method === 'ytdlp') result = await runYtdlpScript(tool);
      else if (tool.method === 'cargo') {
        result = await runProcess(
          rust.cargo || 'cargo',
          ['install', '--git', SCULTA_PRINT_REPO, SCULTA_PRINT_PACKAGE],
          { timeoutMs: INSTALL_TIMEOUT_MS, label: tool.label, env: cargoInstallEnv(env, rust) },
        );
      } else {
        result = await runScriptTool(tool);
      }
    } catch (err) {
      const reason = cleanText(err?.message || 'téléchargement impossible', MAX_DIAGNOSTIC_CHARS);
      log.warn('Installation outil externe : préparation impossible', { id: tool.id, error: reason });
      return {
        id: tool.id,
        ok: false,
        installed: false,
        alreadyInstalled: false,
        restartRequired: false,
        message: tool.method === 'cargo'
          ? `Installation de ${tool.label} impossible : ${reason}`
          : `Téléchargement ou préparation de ${tool.label} impossible : ${reason}`,
      };
    }
    if (!result || result.code !== 0) {
      const diagnostic = diagnosticFrom(result);
      log.warn('Installation outil externe en échec', {
        id: tool.id,
        code: result?.code ?? -1,
        timedOut: Boolean(result?.timedOut),
        diagnostic: diagnostic.slice(0, 300),
      });
      return {
        id: tool.id,
        ok: false,
        installed: false,
        alreadyInstalled: false,
        restartRequired: false,
        message: diagnostic
          ? `Installation de ${tool.label} en échec : ${diagnostic}`
          : `Installation de ${tool.label} en échec (code ${result?.code ?? -1}).`,
      };
    }
    const detected = detectOne(tool);
    log.info('Outil externe installé', { id: tool.id, detected: detected.installed });
    return {
      id: tool.id,
      ok: true,
      installed: detected.installed,
      alreadyInstalled: false,
      restartRequired: true,
      message: detected.installed
        ? `${tool.label} installé.`
        : `${tool.label} installé, mais sa commande n’est pas encore détectée. Redémarrez NEXUS-01.`,
    };
  }

  /** Mise à jour manuelle yt-dlp uniquement, avec vérification SHA-256. */
  async function update(toolId) {
    const id = cleanText(toolId, 80);
    if (id !== 'yt-dlp') throw new ValidationError('Mise à jour manuelle disponible uniquement pour yt-dlp.');
    const tool = CATALOG.find((item) => item.id === 'yt-dlp');
    if (platform !== 'win32') {
      return { id, ok: false, installed: false, alreadyInstalled: false, restartRequired: false, message: 'Mise à jour automatique disponible uniquement sous Windows.' };
    }
    if (pending.has('yt-dlp-update')) return pending.get('yt-dlp-update');
    const task = (async () => {
      let result;
      try {
        result = await runYtdlpScript(tool);
      } catch (err) {
        const reason = cleanText(err?.message || 'téléchargement impossible', MAX_DIAGNOSTIC_CHARS);
        log.warn('Mise à jour yt-dlp : préparation impossible', { error: reason });
        return { id, ok: false, installed: false, alreadyInstalled: false, restartRequired: false, message: `Mise à jour de yt-dlp impossible : ${reason}` };
      }
      if (!result || result.code !== 0) {
        const diagnostic = diagnosticFrom(result);
        log.warn('Mise à jour yt-dlp en échec', { code: result?.code ?? -1, timedOut: Boolean(result?.timedOut), diagnostic: diagnostic.slice(0, 300) });
        return {
          id, ok: false, installed: false, alreadyInstalled: false, restartRequired: false,
          message: diagnostic ? `Mise à jour de yt-dlp en échec : ${diagnostic}` : `Mise à jour de yt-dlp en échec (code ${result?.code ?? -1}).`,
        };
      }
      const detected = detectOne(tool);
      log.info('yt-dlp mis à jour manuellement', { version: detected.version || '', detected: detected.installed });
      return {
        id, ok: true, installed: detected.installed, alreadyInstalled: false, restartRequired: false,
        message: detected.installed ? 'yt-dlp mis à jour (SHA-256 vérifiée).' : 'yt-dlp mis à jour, mais sa commande n’est pas encore détectée.',
      };
    })().finally(() => pending.delete('yt-dlp-update'));
    pending.set('yt-dlp-update', task);
    return task;
  }

  async function install(toolId) {
    const id = cleanText(toolId, 80);
    const tool = CATALOG.find((item) => item.id === id);
    if (!tool) throw new ValidationError('Outil externe inconnu.');
    const detection = detectOne(tool);
    if (detection.installed) {
      return Promise.resolve({
        id: tool.id,
        ok: true,
        installed: true,
        alreadyInstalled: true,
        restartRequired: false,
        message: `${tool.label} est déjà installé.`,
      });
    }
    if (pending.has(tool.id)) return pending.get(tool.id);
    const task = execute(tool).finally(() => pending.delete(tool.id));
    pending.set(tool.id, task);
    return task;
  }

  return { status, install, update };
}

module.exports = {
  CATALOG,
  MARKITDOWN_SCRIPT,
  createToolInstaller,
  defaultDownloadText,
  defaultRunProcess,
};
