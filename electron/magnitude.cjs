const { execFile, spawn } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');
const { AppError, ValidationError } = require('./errors.cjs');
const { log } = require('./logger.cjs');
const ai = require('./ai.cjs');

const LOCAL_BASE_URL = 'http://127.0.0.1:10100/inference/v1';
const LOCAL_HEALTH_URL = 'http://127.0.0.1:10100/health';
const LOCAL_API_KEY = 'magnitude-local';
const MAX_LOG_LINES = 240;
const MAX_OUTPUT_CHARS = 200000;

function cleanBase(value) {
  return String(value || '').trim().replace(/\/+$/, '');
}

function isMagnitudeEndpoint(value) {
  const base = cleanBase(value);
  if (!base) return false;
  try {
    const url = new URL(base);
    return /\/inference\/v1$/i.test(url.pathname) || /magnitude/i.test(url.hostname);
  } catch {
    return /:10100\/inference\/v1/i.test(base);
  }
}

function isLocalEndpoint(value) {
  const base = cleanBase(value);
  if (!base) return false;
  try {
    const url = new URL(base);
    const loopback = /^(127\.0\.0\.1|localhost|\[::1\])$/i.test(url.hostname);
    if (!loopback) return false;
    if (isMagnitudeEndpoint(base)) return true;
    const port = url.port || (url.protocol === 'https:' ? '443' : '80');
    return ['11434', '1234', '8080', '8000'].includes(port) && /\/v1$/i.test(url.pathname);
  } catch {
    return false;
  }
}

function isLoopbackUrl(value) {
  const base = cleanBase(value);
  if (!base) return false;
  try {
    const url = new URL(base);
    const host = url.hostname.toLowerCase().replace(/^\[|\]$/g, '');
    return host === '127.0.0.1' || host === 'localhost' || host === '::1';
  } catch {
    return /^https?:\/\/(127\.0\.0\.1|localhost|\[::1\])(?::|\/|$)/i.test(base);
  }
}

function isPlainHttpRemote(value) {
  const base = cleanBase(value);
  if (!base) return false;
  try {
    const url = new URL(base);
    return url.protocol === 'http:' && !isLoopbackUrl(base);
  } catch {
    return false;
  }
}

function healthUrlFor(baseUrl) {
  const base = cleanBase(baseUrl) || LOCAL_BASE_URL;
  try {
    const url = new URL(base);
    return `${url.protocol}//${url.host}/health`;
  } catch {
    return LOCAL_HEALTH_URL;
  }
}

function cleanId(value, label = 'identifiant') {
  const id = String(value ?? '').trim();
  if (!id || id.length > 200 || id.startsWith('-') || /[\r\n\0]/.test(id)) {
    throw new ValidationError(`${label} Magnitude invalide.`);
  }
  if (!/^[A-Za-z0-9._:/@+ -]+$/.test(id)) {
    throw new ValidationError(`${label} Magnitude invalide.`);
  }
  return id;
}

function cleanQuery(value) {
  const query = String(value ?? '').trim();
  if (!query || query.length > 120 || query.startsWith('-') || /[\r\n\0]/.test(query)) {
    throw new ValidationError('Recherche Magnitude invalide.');
  }
  return query;
}

function cleanPath(value) {
  const target = String(value ?? '').trim();
  if (!target || target.length > 500 || target.startsWith('-') || /[\r\n\0]/.test(target)) {
    throw new ValidationError('Dossier Magnitude invalide.');
  }
  return target;
}

const SEMVER_PATTERN = /\d+\.\d+\.\d+(?:[-+][0-9A-Za-z.-]+)?/;

function cleanContextChoice(value) {
  const raw = String(value ?? '').trim().toLowerCase();
  if (raw === 'auto') return 'auto';
  const match = /^(\d+)([km])?$/.exec(raw);
  if (!match) {
    throw new ValidationError('Contexte Magnitude invalide (auto, 24k, 1m ou nombre de jetons ≥ 4096).');
  }
  const amount = Number(match[1]);
  const unit = match[2];
  const tokens = amount * (unit === 'm' ? 1048576 : unit === 'k' ? 1024 : 1);
  if (!Number.isSafeInteger(tokens) || tokens < 4096) {
    throw new ValidationError('Contexte Magnitude invalide (au moins 4096 jetons).');
  }
  return raw;
}

function cleanDrafter(value) {
  const text = String(value ?? '').trim();
  if (!text || text.length > 500 || text.startsWith('-') || /[\r\n\0]/.test(text)) {
    throw new ValidationError('Drafter Magnitude invalide.');
  }
  const lower = text.toLowerCase();
  return lower === 'auto' || lower === 'none' || lower === 'built-in' ? lower : text;
}

function cleanVersion(value) {
  const text = String(value ?? '').trim();
  if (!new RegExp(`^${SEMVER_PATTERN.source}$`).test(text)) {
    throw new ValidationError('Version Magnitude invalide.');
  }
  return text;
}

function cleanMemorySize(value, flag) {
  const text = String(value ?? '').trim();
  if (/^(auto|automatic|none|reset)$/i.test(text)) return 'auto';
  if (!/^\d+(?:\.\d+)?(?:\s?(?:[KMGT](?:i?B)?|B))?$/i.test(text) || text.length > 40) {
    throw new ValidationError(`Taille mémoire Magnitude invalide pour ${flag} (ex. 44G, 16GiB, 512M ou auto).`);
  }
  return text;
}

function cleanMemoryDevice(value) {
  const text = String(value ?? '').trim();
  if (!text || text.length > 200 || text.startsWith('-') || !/^[A-Za-z0-9._:-]+$/.test(text)) {
    throw new ValidationError('Périphérique Magnitude invalide.');
  }
  return text;
}

function cleanDeviceSelection(input) {
  let values = [];
  if (Array.isArray(input)) {
    values = input;
  } else if (typeof input === 'string') {
    values = [input];
  } else if (input && typeof input === 'object' && input.selection !== undefined) {
    return cleanDeviceSelection(input.selection);
  } else {
    throw new ValidationError('Sélection Magnitude invalide (auto ou numéros de périphériques, ex. 1 2).');
  }
  const tokens = values
    .flatMap((value) => String(value).split(/[,\s]+/))
    .map((value) => value.trim())
    .filter(Boolean);
  if (tokens.length === 0) {
    throw new ValidationError('Indiquez auto ou au moins un numéro de périphérique Magnitude.');
  }
  if (tokens.length === 1 && /^auto(?:matic)?$/i.test(tokens[0])) return ['auto'];
  if (tokens.some((token) => !/^\d+$/.test(token))) {
    throw new ValidationError('Sélection Magnitude invalide (auto ou numéros de périphériques, ex. 1 2).');
  }
  return tokens;
}

/** Normalise la sortie texte de `magnitude status` (cette commande n'a pas de mode JSON). */
function parseStatusOutput(text) {
  const raw = String(text || '').trim();
  const status = {
    runtime: '',
    running: false,
    owner: '',
    version: '',
    pinnedVersion: '',
    address: '',
    activeModel: '',
    startsAtLogin: '',
    tray: '',
    retrying: '',
    endpoint: '',
    raw,
  };
  for (const line of raw.split(/\r?\n/)) {
    const endpoint = /^\s+On this computer:\s+(\S+)/.exec(line);
    if (endpoint) status.endpoint = endpoint[1].trim();
    const field = /^\s{2}([A-Za-z][A-Za-z ]*?)\s{2,}(.*)$/.exec(line);
    if (!field) continue;
    const label = field[1].trim();
    const value = field[2].trim();
    if (label === 'Runtime') status.runtime = value;
    else if (label === 'Owner') status.owner = value;
    else if (label === 'Version') {
      const pinned = /\(pinned(?: to ([^)]+))?\)/.exec(value);
      status.version = value.replace(/\s*\(pinned[^)]*\)\s*$/, '').trim();
      if (pinned) status.pinnedVersion = (pinned[1] || status.version).trim();
    } else if (label === 'Address') status.address = value;
    else if (label === 'Active model') status.activeModel = value;
    else if (label === 'Starts at login') status.startsAtLogin = value;
    else if (label === 'Tray') status.tray = value;
    else if (label === 'Retrying') status.retrying = value;
  }
  status.running = ['Starting', 'Ready'].includes(status.runtime);
  return status;
}

/** Normalise la sortie texte des commandes `magnitude update` (pas de mode JSON). */
function parseUpdateOutput(text) {
  const raw = String(text || '').trim();
  const lines = raw.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const parsed = {
    state: 'message',
    pinnedVersion: '',
    availableVersion: '',
    installedVersion: '',
    runningVersion: '',
    raw,
  };
  for (const line of lines) {
    const pinned = /^Pinned to Magnitude\s+(\S+)/.exec(line);
    if (pinned) {
      const match = SEMVER_PATTERN.exec(pinned[1]);
      parsed.pinnedVersion = match ? match[0] : pinned[1].replace(/\.$/, '');
    }
    const running = /currently running\s+([^)]+)/.exec(line);
    if (running) parsed.runningVersion = running[1].trim();
    const available = /^Magnitude\s+(\S+)\s+is available\b/.exec(line);
    if (available) parsed.availableVersion = available[1].replace(/\.$/, '');
    const ready = /^Magnitude\s+(\S+)\s+is ready to install\b/.exec(line);
    if (ready) parsed.availableVersion = ready[1].replace(/\.$/, '');
    const transfer = /^(?:Downloading|Preparing)\s+Magnitude\s+(\S+)/.exec(line);
    if (transfer) parsed.availableVersion = transfer[1].replace(/[:.]$/, '');
    const installed = /^Magnitude\s+(\S+)\s+(?:was installed|is already installed)\b/.exec(line);
    if (installed) parsed.installedVersion = installed[1].replace(/\.$/, '');
  }
  if (lines.some((line) => line.startsWith('Magnitude is up to date.'))) parsed.state = 'up-to-date';
  else if (lines.some((line) => line.startsWith('Unpinned Magnitude'))) parsed.state = 'unpinned';
  else if (lines.some((line) => line.startsWith('Checking for updates'))) parsed.state = 'checking';
  else if (lines.some((line) => line.startsWith('Downloading Magnitude'))) parsed.state = 'downloading';
  else if (lines.some((line) => line.startsWith('Preparing Magnitude'))) parsed.state = 'preparing';
  else if (/is ready to install\./.test(raw)) parsed.state = 'ready';
  else if (parsed.pinnedVersion) parsed.state = 'pinned';
  else if (parsed.availableVersion) parsed.state = 'available';
  else if (lines.some((line) => line.includes('No update check has completed'))) parsed.state = 'unknown';
  return parsed;
}

async function fetchHealth(url, timeoutMs = 2500) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  try {
    const response = await fetch(url, { method: 'GET', signal: controller.signal });
    let body = null;
    try {
      const text = await response.text();
      if (text) body = JSON.parse(text);
    } catch {
      body = null;
    }
    return { ok: response.ok, status: response.status, body };
  } catch (err) {
    return { ok: false, status: 0, error: err?.name === 'AbortError' ? 'délai dépassé' : err?.message || 'injoignable' };
  } finally {
    clearTimeout(timer);
  }
}

function parseJsonOutput(text) {
  const raw = String(text || '').trim();
  if (!raw) return null;
  try {
    return JSON.parse(raw);
  } catch {
    // Certaines commandes ajoutent une ligne de progression avant le JSON.
  }
  for (const opener of ['{', '[']) {
    const start = raw.indexOf(opener);
    if (start < 0) continue;
    const closer = opener === '{' ? '}' : ']';
    const end = raw.lastIndexOf(closer);
    if (end <= start) continue;
    try {
      return JSON.parse(raw.slice(start, end + 1));
    } catch {
      // On essaie l'autre délimiteur.
    }
  }
  return null;
}

function firstNumber(value, patterns, depth = 0) {
  if (depth > 5 || value === null || value === undefined) return null;
  if (typeof value === 'number' && Number.isFinite(value)) return value;
  if (typeof value === 'string') {
    const match = value.match(/-?\d+(?:[.,]\d+)?/);
    return match ? Number(match[0].replace(',', '.')) : null;
  }
  if (Array.isArray(value)) {
    for (const item of value) {
      const found = firstNumber(item, patterns, depth + 1);
      if (found !== null) return found;
    }
    return null;
  }
  if (typeof value !== 'object') return null;
  for (const [key, item] of Object.entries(value)) {
    if (patterns.some((pattern) => pattern.test(key)) && typeof item !== 'object') {
      const found = firstNumber(item, patterns, depth + 1);
      if (found !== null) return found;
    }
  }
  for (const item of Object.values(value)) {
    if (item && typeof item === 'object') {
      const found = firstNumber(item, patterns, depth + 1);
      if (found !== null) return found;
    }
  }
  return null;
}

function toGb(value, keyHint = '') {
  if (!Number.isFinite(value) || value <= 0) return null;
  if (/bytes|octets/i.test(keyHint) || value > 100000) return Math.round((value / 1024 ** 3) * 10) / 10;
  if (value > 512 && /mb|mib/i.test(keyHint)) return Math.round((value / 1024) * 10) / 10;
  return Math.round(value * 10) / 10;
}

function capacityFrom(hardware, memoryShow) {
  const hw = hardware && typeof hardware === 'object' && hardware.hardware && typeof hardware.hardware === 'object'
    ? hardware.hardware
    : hardware;
  const pools = Array.isArray(memoryShow?.pools) ? memoryShow.pools : [];
  let vramBytes = 0;
  let ramBytes = 0;
  if (hw && typeof hw === 'object') {
    if (Number.isFinite(hw.totalSystemMemoryBytes) && hw.totalSystemMemoryBytes > 0) {
      ramBytes = hw.totalSystemMemoryBytes;
    }
    if (Array.isArray(hw.memoryDomains)) {
      for (const domain of hw.memoryDomains) {
        if (domain?.kind === 'PhysicalDevice' && Number.isFinite(domain.totalBytes) && domain.totalBytes > 0) {
          vramBytes += domain.totalBytes;
        }
      }
    }
  }
  for (const pool of pools) {
    if (!pool || !Number.isFinite(pool.physicalBytes) || pool.physicalBytes <= 0) continue;
    if (pool.kind === 'PhysicalDevice' && vramBytes === 0) vramBytes += pool.physicalBytes;
    else if (pool.kind !== 'PhysicalDevice' && ramBytes === 0) ramBytes += pool.physicalBytes;
  }
  if (vramBytes > 0 || ramBytes > 0) {
    return {
      vramGB: vramBytes > 0 ? toGb(vramBytes, 'bytes') : null,
      ramGB: ramBytes > 0 ? toGb(ramBytes, 'bytes') : null,
    };
  }
  const merged = { hardware, memory: memoryShow };
  const vramRaw = firstNumber(merged, [/vram/i, /gpu.*mem(ory)?/i, /mem(ory)?.*gpu/i]);
  const ramRaw = firstNumber(merged, [/ram(?!.*(used|free|avail))|system.*mem|total.*mem/i]);
  const rawText = JSON.stringify(merged || {});
  const vramKey = (rawText.match(/"([^"]*vram[^"]*)"/i) || [])[1] || '';
  const ramKey = (rawText.match(/"([^"]*ram[^"]*)"/i) || [])[1] || '';
  return {
    vramGB: toGb(vramRaw || 0, vramKey),
    ramGB: toGb(ramRaw || 0, ramKey),
  };
}

function recommendParallelFor(hardware, memoryShow, modelCount = 3) {
  const { vramGB, ramGB } = capacityFrom(hardware, memoryShow);
  let slots = 1;
  let reason = 'Mémoire détectée insuffisante : un seul modèle à la fois.';
  if (vramGB && vramGB >= 8) {
    slots = Math.floor((vramGB * 0.8) / 4);
    reason = `${vramGB} Go de VRAM : environ 4 Go par modèle local.`;
  } else if (ramGB && ramGB >= 8) {
    slots = Math.floor((ramGB * 0.6) / 5);
    reason = `${vramGB ? `${vramGB} Go de VRAM et ` : ''}${ramGB} Go de RAM : environ 5 Go par modèle en mémoire système.`;
  } else if (!vramGB && !ramGB) {
    slots = 2;
    reason = 'Capacité non détectée : valeur prudente de 2 modèles locaux.';
  }
  const hardCap = Math.max(1, Math.min(6, Number(modelCount) || 3));
  const recommended = Math.max(1, Math.min(6, slots, hardCap));
  return {
    recommended,
    vramGB,
    ramGB,
    reason,
    warning: slots < hardCap ? 'Le nombre de modèles actifs dépasse ce que la mémoire permet de charger confortablement.' : '',
  };
}

function modelSizeGb(model) {
  if (!model || typeof model !== 'object') return null;
  const raw = firstNumber(model, [/size/i, /bytes/i, /disk/i]);
  if (raw === null) return null;
  const rawText = JSON.stringify(model);
  const key = (rawText.match(/"([^"]*size[^"]*)"/i) || [])[1] || '';
  return toGb(raw, key.includes('bytes') ? 'bytes' : 'gb');
}

function createMagnitude(options = {}) {
  const env = { ...(options.env || process.env) };
  const configuredBin = options.bin || env.NEXUS_MAGNITUDE_BIN || 'magnitude';
  const defaultBaseUrl = cleanBase(options.baseUrl) || LOCAL_BASE_URL;
  const defaultHealthUrl = options.healthUrl || healthUrlFor(defaultBaseUrl);
  const waitMs = Math.max(1000, Number(options.waitMs) || 20000);
  const ring = [];
  let child = null;
  let starting = null;

  function appendLog(line) {
    const text = String(line || '').replace(/\r/g, '').trim();
    if (!text) return;
    ring.push({ at: new Date().toISOString(), line: text.slice(0, 1000) });
    if (ring.length > MAX_LOG_LINES) ring.splice(0, ring.length - MAX_LOG_LINES);
    log.info('Magnitude : sortie moteur', { line: text.slice(0, 500) });
  }

  function resolveCommand(args) {
    const bin = cleanPath(configuredBin) || 'magnitude';
    // Un script Node est lancé avec l'exécutable Node et un tableau d'arguments :
    // aucun shell n'intervient, même sous Windows.
    if (/\.(c|m)?js$/i.test(bin)) {
      return { command: process.execPath, argv: [path.resolve(bin), ...args] };
    }
    if (process.platform === 'win32' && /\.(cmd|bat)$/i.test(bin)) {
      const error = new ValidationError(
        'Magnitude doit être un exécutable .exe (ou un script Node via NEXUS_MAGNITUDE_BIN), pas un fichier .cmd.',
      );
      error.code = 'MAGNITUDE_CLI';
      throw error;
    }
    return { command: bin, argv: args };
  }

  function runCli(args, opts = {}) {
    const list = (Array.isArray(args) ? args : []).map((item) => String(item));
    if (list.some((item) => /[\r\n\0]/.test(item))) {
      return Promise.reject(new ValidationError('Argument Magnitude invalide.'));
    }
    let invocation;
    try {
      invocation = resolveCommand(list);
    } catch (err) {
      return Promise.resolve({
        ok: false,
        code: -1,
        stdout: '',
        stderr: err.message,
        error: err.message,
        missing: false,
        argv: list,
      });
    }
    const timeout = Math.max(1000, Number(opts.timeoutMs) || 30000);
    return new Promise((resolve) => {
      execFile(
        invocation.command,
        invocation.argv,
        {
          timeout,
          maxBuffer: 4 * 1024 * 1024,
          windowsHide: true,
          shell: false,
          env: { ...env },
          encoding: 'utf8',
        },
        (err, stdout, stderr) => {
          const missing = Boolean(err && err.code === 'ENOENT');
          const timedOut = Boolean(err && err.killed);
          const out = String(stdout || '').slice(0, MAX_OUTPUT_CHARS);
          const errOut = String(stderr || '').slice(0, MAX_OUTPUT_CHARS);
          if (!opts.quiet && (err || errOut.trim())) {
            log.warn('Commande Magnitude en échec', {
              args: list.slice(0, 6),
              code: missing ? 'ENOENT' : err?.code || 1,
              stderr: errOut.slice(0, 300) || (err?.message || '').slice(0, 300),
            });
          }
          const message = missing
            ? 'La commande magnitude est introuvable. Installez Magnitude ou définissez NEXUS_MAGNITUDE_BIN.'
            : timedOut
              ? 'Magnitude a dépassé le délai autorisé.'
              : err
                ? errOut.trim().split('\n').slice(-3).join(' ').trim() || err.message
                : '';
          resolve({
            ok: !err,
            code: err ? (typeof err.code === 'number' ? err.code : 1) : 0,
            stdout: out,
            stderr: errOut,
            error: message,
            missing,
            timedOut,
            argv: list,
          });
        },
      );
    });
  }

  async function jsonCommand(args, opts = {}) {
    const result = await runCli(args, opts);
    if (!result.ok) {
      const error = new AppError('MAGNITUDE_CLI', result.error || 'Commande Magnitude en échec.');
      error.result = result;
      throw error;
    }
    const data = parseJsonOutput(result.stdout);
    return { ok: true, data, output: result.stdout.trim().slice(0, 20000), command: ['magnitude', ...args] };
  }

  async function actionCommand(args, opts = {}) {
    const result = await runCli(args, opts);
    if (!result.ok) {
      const error = new AppError('MAGNITUDE_CLI', result.error || 'Commande Magnitude en échec.');
      error.result = result;
      throw error;
    }
    return {
      ok: true,
      data: parseJsonOutput(result.stdout),
      output: result.stdout.trim().slice(0, 4000),
      command: ['magnitude', ...args],
    };
  }

  async function installed() {
    if (/\.(c|m)?js$/i.test(configuredBin) && !fs.existsSync(path.resolve(configuredBin))) return false;
    const result = await runCli(['--version'], { quiet: true, timeoutMs: 5000 });
    if (result.ok) return true;
    if (result.missing) return false;
    // Certains binaires répondent sur `status` mais pas sur --version.
    const fallback = await runCli(['--help'], { quiet: true, timeoutMs: 5000 });
    return fallback.ok && !fallback.missing;
  }

  function configuredBase(settings = {}) {
    if (isMagnitudeEndpoint(settings.baseUrl)) return cleanBase(settings.baseUrl);
    if (settings.magnitudeBaseUrl) return cleanBase(settings.magnitudeBaseUrl);
    return defaultBaseUrl;
  }

  function effectiveBaseKey(settings = {}, baseUrl = configuredBase(settings)) {
    if (isLoopbackUrl(baseUrl)) return LOCAL_API_KEY;
    if (settings.magnitudeRemoteKey) return settings.magnitudeRemoteKey;
    if (cleanBase(settings.baseUrl) === cleanBase(baseUrl) && settings.apiKey) return settings.apiKey;
    return LOCAL_API_KEY;
  }

  async function engineStatus(settings = {}, healthOverride = '') {
    const baseUrl = configuredBase(settings);
    const healthUrl = healthOverride || healthUrlFor(baseUrl);
    const health = await fetchHealth(healthUrl);
    let models = [];
    let modelsError = '';
    if (health.ok) {
      try {
        models = await ai.listModels({
          baseUrl,
          apiKey: effectiveBaseKey(settings, baseUrl),
          timeoutMs: 5000,
        });
      } catch (err) {
        modelsError = String(err?.message || 'Liste des modèles indisponible.');
      }
    }
    return { baseUrl, healthUrl, health, models, modelsError };
  }

  async function status(settings = {}) {
    const baseUrl = configuredBase(settings);
    const remote = !isLoopbackUrl(baseUrl);
    const [probe, cliInstalled] = await Promise.all([
      engineStatus(settings),
      installed(),
    ]);
    const { health, models, modelsError } = probe;
    let cliStatus = null;
    if (cliInstalled) {
      const result = await runCli(['status'], { quiet: true, timeoutMs: 5000 });
      if (result.ok) cliStatus = parseStatusOutput(result.stdout);
    }
    return {
      installed: cliInstalled,
      engineReady: health.ok,
      healthStatus: health.status || 0,
      healthError: health.ok ? '' : health.error || `HTTP ${health.status || 'injoignable'}`,
      owned: Boolean(child && child.exitCode === null),
      pid: child && child.exitCode === null ? child.pid : null,
      baseUrl,
      remote,
      plainHttpRemote: isPlainHttpRemote(baseUrl),
      autoStart: settings.magnitudeAutoStart !== false,
      apiKeyHint: effectiveBaseKey(settings, baseUrl) ? `••••${effectiveBaseKey(settings, baseUrl).slice(-4)}` : '',
      models,
      modelsError,
      cliStatus,
      pinnedVersion: (cliStatus && cliStatus.pinnedVersion) || settings.magnitudePinnedVersion || '',
      logs: ring.slice(-80),
      lastError: modelsError || '',
    };
  }

  async function waitForHealth(url, limitMs) {
    const started = Date.now();
    while (Date.now() - started < limitMs) {
      const health = await fetchHealth(url, 1500);
      if (health.ok) return true;
      await new Promise((resolve) => setTimeout(resolve, 400));
    }
    return false;
  }

  async function ensureServe(settings = {}) {
    const baseUrl = configuredBase(settings);
    const healthUrl = healthUrlFor(baseUrl);
    const existing = await fetchHealth(healthUrl);
    if (existing.ok) {
      return { started: false, ready: true, owned: Boolean(child && child.exitCode === null), baseUrl };
    }
    if (!isLoopbackUrl(baseUrl)) {
      return {
        started: false,
        ready: false,
        owned: Boolean(child && child.exitCode === null),
        baseUrl,
        error: `Serveur Magnitude distant injoignable (${healthUrl}).`,
      };
    }
    if (starting) return starting;
    if (child && child.exitCode === null) {
      const ready = await waitForHealth(healthUrl, Math.min(waitMs, 3000));
      return { started: true, ready, owned: true, baseUrl };
    }
    if (!(await installed())) {
      return {
        started: false,
        ready: false,
        owned: false,
        baseUrl,
        error: 'Magnitude est absent : installez la CLI ou configurez un serveur distant.',
      };
    }
    starting = (async () => {
      const parsed = new URL(healthUrl);
      const port = parsed.port || (parsed.protocol === 'https:' ? '443' : '80');
      // `magnitude serve` n'accepte ni --host ni --port : le port se règle par MAGNITUDE_PORT.
      const args = ['serve'];
      let invocation;
      try {
        invocation = resolveCommand(args);
      } catch (err) {
        return { started: false, ready: false, owned: false, baseUrl, error: err.message };
      }
      log.info('Démarrage du service Magnitude local.', { port });
      appendLog(`$ ${invocation.command} ${invocation.argv.join(' ')}`);
      const proc = spawn(invocation.command, invocation.argv, {
        shell: false,
        windowsHide: true,
        env: { ...env, MAGNITUDE_PORT: port },
        stdio: ['ignore', 'pipe', 'pipe'],
      });
      child = proc;
      let spawnError = '';
      proc.on('error', (err) => {
        spawnError = err?.code === 'ENOENT'
          ? 'La commande magnitude est introuvable.'
          : String(err?.message || 'Démarrage Magnitude impossible.');
        appendLog(`ERREUR : ${spawnError}`);
      });
      const capture = (stream) => {
        let buffer = '';
        stream.on('data', (chunk) => {
          buffer += chunk.toString('utf8');
          const lines = buffer.split(/\r?\n/);
          buffer = lines.pop() || '';
          for (const line of lines) appendLog(line);
        });
        stream.on('end', () => {
          if (buffer.trim()) appendLog(buffer);
          buffer = '';
        });
      };
      if (proc.stdout) capture(proc.stdout);
      if (proc.stderr) capture(proc.stderr);
      proc.on('exit', (code, signal) => {
        appendLog(`Moteur Magnitude arrêté (code ${code ?? '?'}${signal ? `, signal ${signal}` : ''}).`);
        if (child === proc) child = null;
      });
      const ready = await waitForHealth(healthUrl, waitMs);
      if (!ready) {
        if (proc.exitCode === null) {
          try {
            proc.kill();
          } catch {
            // Déjà arrêté.
          }
        }
        if (child === proc) child = null;
        return {
          started: true,
          ready: false,
          owned: false,
          baseUrl,
          error: spawnError || 'Le moteur Magnitude ne répond pas sur /health.',
        };
      }
      log.info('Moteur Magnitude prêt.', { pid: proc.pid, baseUrl });
      return { started: true, ready: true, owned: true, pid: proc.pid, baseUrl };
    })();
    try {
      return await starting;
    } finally {
      starting = null;
    }
  }

  function stopOwnedSync() {
    if (!child || child.exitCode !== null) {
      child = null;
      return false;
    }
    try {
      child.kill();
      appendLog('Arrêt du moteur Magnitude lancé par NEXUS-01.');
      return true;
    } catch (err) {
      log.warn('Arrêt Magnitude impossible', { message: err?.message });
      return false;
    }
  }

  async function stopOwned() {
    const stopped = stopOwnedSync();
    return {
      stopped,
      owned: false,
      reason: stopped ? '' : 'Aucun moteur Magnitude lancé par NEXUS-01 à arrêter.',
    };
  }

  async function models() {
    const result = await jsonCommand(['models', 'list', '--json']);
    return result;
  }

  async function diagnostic(settings = {}) {
    const current = await status(settings);
    let cliRaw = null;
    if (current.installed) {
      const result = await runCli(['status'], { quiet: true, timeoutMs: 5000 });
      cliRaw = result.ok ? result.stdout.trim().slice(0, 3000) : result.error;
    }
    const lines = [
      'Diagnostic NEXUS-01 · Moteur local Magnitude',
      `Date : ${new Date().toISOString()}`,
      `CLI installée : ${current.installed ? 'oui' : 'non'}`,
      `Moteur prêt : ${current.engineReady ? 'oui' : 'non'}`,
      `URL : ${current.baseUrl}`,
      `Santé : ${current.healthStatus || current.healthError || 'injoignable'}`,
      `Processus lancé par NEXUS-01 : ${current.owned ? `oui (pid ${current.pid})` : 'non'}`,
      `HTTP simple distant : ${current.plainHttpRemote ? 'oui (avertissement)' : 'non'}`,
      `Modèles : ${current.models.length ? current.models.join(', ') : 'aucun'}`,
      `Statut CLI : ${cliRaw ? cliRaw.replace(/\s+/g, ' ').slice(0, 1500) : '-'}`,
      '',
      'Dernières lignes du moteur :',
      ...(ring.length ? ring.slice(-40).map((row) => `${row.at} ${row.line}`) : ['(aucune sortie capturée)']),
    ];
    return { text: lines.join('\n'), status: current };
  }

  return {
    LOCAL_BASE_URL,
    LOCAL_API_KEY,
    baseUrl: defaultBaseUrl,
    healthUrl: defaultHealthUrl,
    runCli,
    installed,
    configuredBase,
    effectiveBaseKey,
    engineStatus,
    status,
    ensureServe,
    stopOwned,
    stopOwnedSync,
    models,
    diagnostic,
    logs: () => ring.slice(),
    hardware: () => jsonCommand(['hardware', '--json']),
    devicesList: () => jsonCommand(['devices', 'list', '--json']),
    devicesSet: (input) => jsonCommand(['devices', 'set', ...cleanDeviceSelection(input), '--json']),
    deviceSet: (input) => jsonCommand(['devices', 'set', ...cleanDeviceSelection(input), '--json']),
    memoryShow: () => jsonCommand(['memory', 'show', '--json']),
    memorySet: (payload = {}) => {
      const source = payload && typeof payload === 'object' && !Array.isArray(payload) ? payload : {};
      const flags = [
        ['ramMax', '--ram-max'],
        ['ramReserve', '--ram-reserve'],
        ['vramMax', '--vram-max'],
        ['vramReserve', '--vram-reserve'],
      ];
      const allowed = new Set([...flags.map(([key]) => key), 'device']);
      const unknown = Object.keys(source).filter((key) => !allowed.has(key) && source[key] !== undefined && source[key] !== null && source[key] !== '');
      if (unknown.length > 0) {
        throw new ValidationError(`Option mémoire Magnitude invalide : ${unknown.join(', ')}.`);
      }
      const args = [];
      for (const [key, flag] of flags) {
        if (source[key] === undefined || source[key] === null || String(source[key]).trim() === '') continue;
        args.push(flag, cleanMemorySize(source[key], flag));
      }
      const hasVramLimit = args.some((value) => value === '--vram-max' || value === '--vram-reserve');
      const hasAnyLimit = args.length > 0;
      if (!hasAnyLimit) {
        throw new ValidationError('Indiquez au moins une limite mémoire (--ram-max, --ram-reserve, --vram-max ou --vram-reserve).');
      }
      if (source.device !== undefined && source.device !== null && String(source.device).trim() !== '') {
        if (!hasVramLimit) {
          throw new ValidationError('--device exige --vram-max ou --vram-reserve.');
        }
        args.push('--device', cleanMemoryDevice(source.device));
      }
      return jsonCommand(['memory', 'set', ...args, '--json']);
    },
    memoryReset: () => jsonCommand(['memory', 'reset', '--json']),
    modelsRecommend: () => jsonCommand(['models', 'recommend', '--json']),
    modelsShow: (id) => jsonCommand(['models', 'show', cleanId(id, 'Modèle'), '--json']),
    modelsSearch: (query) => jsonCommand(['models', 'search', cleanQuery(query), '--json']),
    modelsPull: (id) => actionCommand(['models', 'pull', cleanId(id, 'Modèle')], { timeoutMs: 30 * 60 * 1000 }),
    modelsCancel: (id) => actionCommand(['models', 'cancel', cleanId(id, 'Modèle')]),
    modelsLoad: (id) => actionCommand(['models', 'load', cleanId(id, 'Modèle')]),
    modelsStop: (id) => actionCommand(['models', 'stop', cleanId(id, 'Modèle')]),
    modelsRm: (id) => actionCommand(['models', 'rm', cleanId(id, 'Modèle')]),
    modelsContext: (id, context) => actionCommand([
      'models',
      'context',
      cleanId(id, 'Modèle'),
      cleanContextChoice(context),
      '--json',
    ]),
    modelsDrafter: (id, drafter) => actionCommand([
      'models',
      'drafter',
      cleanId(id, 'Modèle'),
      cleanDrafter(drafter),
      '--json',
    ]),
    modelsToggle: (id, action) => {
      if (!['enable', 'disable'].includes(action)) throw new ValidationError('Action Magnitude invalide.');
      return actionCommand(['models', action, cleanId(id, 'Modèle')]);
    },
    foldersList: () => jsonCommand(['models', 'folders', 'list', '--json']),
    foldersAdd: (folderPath) => actionCommand(['models', 'folders', 'add', cleanPath(folderPath)]),
    foldersToggle: (target, action) => {
      if (!['enable', 'disable'].includes(action)) throw new ValidationError('Action Magnitude invalide.');
      return actionCommand(['models', 'folders', action, cleanPath(target)]);
    },
    hfStatus: () => jsonCommand(['hf', 'status', '--json']),
    updateCheck: async () => {
      const result = await actionCommand(['update', 'check'], { timeoutMs: 150000 });
      const parsed = parseUpdateOutput(result.output);
      return { ...result, data: parsed, state: parsed.state, pinnedVersion: parsed.pinnedVersion };
    },
    updateStatus: async () => {
      const result = await actionCommand(['update', 'status']);
      const parsed = parseUpdateOutput(result.output);
      return { ...result, data: parsed, state: parsed.state, pinnedVersion: parsed.pinnedVersion };
    },
    updateInstall: async () => {
      const result = await actionCommand(['update']);
      const parsed = parseUpdateOutput(result.output);
      return { ...result, data: parsed, state: parsed.state, pinnedVersion: parsed.pinnedVersion };
    },
    updatePin: async (version) => {
      const requested = version !== undefined && version !== null && String(version).trim() !== '' ? cleanVersion(version) : '';
      const result = await actionCommand(requested ? ['update', 'pin', requested] : ['update', 'pin']);
      const parsed = parseUpdateOutput(result.output);
      let pinnedVersion = parsed.pinnedVersion || requested;
      if (!pinnedVersion) {
        try {
          const current = await status();
          pinnedVersion = String(current.cliStatus?.pinnedVersion || '');
        } catch {
          // Le texte de pin reste la source principale.
        }
      }
      return { ...result, data: parsed, state: parsed.state, pinnedVersion };
    },
    updateUnpin: async () => {
      const result = await actionCommand(['update', 'unpin']);
      const parsed = parseUpdateOutput(result.output);
      return { ...result, data: { ...parsed, pinnedVersion: '' }, state: parsed.state, pinnedVersion: '' };
    },
    appOpen: () => actionCommand(['app', 'open']),
    recommendParallel: async (settings = {}, modelCount = 3) => {
      void settings;
      const [hw, mem] = await Promise.all([
        jsonCommand(['hardware', '--json']).catch(() => ({ data: null })),
        jsonCommand(['memory', 'show', '--json']).catch(() => ({ data: null })),
      ]);
      return recommendParallelFor(hw.data, mem.data, modelCount);
    },
    recommendations: async () => {
      const [recommend, hardware, memoryShow] = await Promise.all([
        jsonCommand(['models', 'recommend', '--json']),
        jsonCommand(['hardware', '--json']).catch(() => ({ data: null })),
        jsonCommand(['memory', 'show', '--json']).catch(() => ({ data: null })),
      ]);
      const list = Array.isArray(recommend.data)
        ? recommend.data
        : Array.isArray(recommend.data?.models)
          ? recommend.data.models
          : Array.isArray(recommend.data?.recommendations)
            ? recommend.data.recommendations
            : [];
      const shown = [];
      for (const row of list.slice(0, 5)) {
        const id = typeof row === 'string' ? row : row?.id || row?.model || row?.name;
        if (!id) {
          shown.push(row);
          continue;
        }
        try {
          const detail = await jsonCommand(['models', 'show', cleanId(String(id), 'Modèle'), '--json']);
          shown.push({ ...(typeof row === 'object' ? row : { id: String(id) }), detail: detail.data });
        } catch (err) {
          shown.push({ ...(typeof row === 'object' ? row : { id: String(id) }), detailError: err.message });
        }
      }
      const parallel = recommendParallelFor(hardware.data, memoryShow.data, 3);
      const largest = shown
        .map((row) => modelSizeGb(row.detail || row))
        .filter((value) => typeof value === 'number');
      const totalSize = largest.reduce((sum, value) => sum + (value || 0), 0);
      const capacity = (parallel.vramGB || 0) + (parallel.ramGB || 0) * 0.5;
      const warning = totalSize > 0 && capacity > 0 && totalSize > capacity
        ? `Les modèles recommandés (${totalSize.toFixed(1)} Go) dépassent la mémoire disponible estimée (${capacity.toFixed(1)} Go) s’ils tournent avec les autres.`
        : parallel.warning;
      return {
        ok: true,
        raw: recommend.data,
        models: shown,
        parallel,
        warning,
      };
    },
  };
}

module.exports = {
  createMagnitude,
  LOCAL_BASE_URL,
  LOCAL_HEALTH_URL,
  LOCAL_API_KEY,
  isMagnitudeEndpoint,
  isLocalEndpoint,
  isLoopbackUrl,
  isPlainHttpRemote,
  healthUrlFor,
  parseStatusOutput,
  parseUpdateOutput,
  recommendParallelFor,
  capacityFrom,
  modelSizeGb,
};
