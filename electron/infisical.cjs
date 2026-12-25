/**
 * Configuration scellée Infisical, lecture CLI/API v4 et synchronisation manuelle
 * vers les pools de clés API des modèles. Aucune valeur de secret n’est renvoyée
 * à l’interface ni journalisée : seulement des compteurs et des indices masqués.
 */
const fs = require('node:fs');
const path = require('node:path');
const { spawn } = require('node:child_process');
const artifacts = require('./artifacts.cjs');
const keyPool = require('./key-pool.cjs');
const audit = require('./audit.cjs');
const { redactText } = require('./security.cjs');
const { ValidationError, AppError } = require('./errors.cjs');

const FILE_NAME = 'infisical.json';
const MODES = Object.freeze(['cli', 'api']);
const DEFAULT_API_URL = 'https://app.infisical.com';
const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
const MAX_SELECTED_SECRETS = 500;
const MAX_SECRETS = 5000;
const DEFAULT_TIMEOUT_MS = 30000;

const INFISICAL_MCP_TOOLS = Object.freeze(['list-projects', 'list-folders', 'list-secrets']);

function defaultConfig() {
  return {
    version: 1,
    mode: 'cli',
    cliPath: 'infisical',
    apiUrl: DEFAULT_API_URL,
    projectId: '',
    environment: 'dev',
    secretPath: '/',
    recursive: false,
    clientId: '',
    clientSecret: '',
    targetModel: '',
    selectedSecrets: [],
  };
}

function configFile(dataDir) {
  return path.join(path.resolve(String(dataDir || '')), FILE_NAME);
}

function hasControlChars(text) {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code <= 31 || code === 127) return true;
  }
  return false;
}

function cleanText(value, max, label) {
  const text = String(value ?? '').trim();
  if (text.length > max) throw new ValidationError(`${label} est trop long.`);
  if (/[\r\n\0]/.test(text)) throw new ValidationError(`${label} contient un caractère interdit.`);
  return text;
}

function normalizeMode(value, fallback = 'cli') {
  const mode = String(value ?? fallback).trim().toLowerCase();
  if (!MODES.includes(mode)) throw new ValidationError('Mode Infisical invalide (cli ou api).');
  return mode;
}

function normalizeApiUrl(value) {
  const raw = cleanText(value, 300, 'L’adresse Infisical');
  if (!raw) return DEFAULT_API_URL;
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new ValidationError('Adresse Infisical invalide.');
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new ValidationError('Adresse Infisical invalide : identifiants, paramètres ou fragment interdits.');
  }
  const host = parsed.hostname.toLowerCase();
  const local = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  if (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:')) {
    throw new ValidationError('Adresse Infisical refusée : HTTPS requis (HTTP local autorisé uniquement).');
  }
  return raw.replace(/\/+$/, '');
}

function normalizeProjectId(value) {
  const text = cleanText(value, 120, 'Le projet Infisical');
  if (text && !/^[A-Za-z0-9._-]+$/.test(text)) {
    throw new ValidationError('Projet Infisical invalide (lettres, chiffres, point, tiret ou souligné).');
  }
  return text;
}

function normalizeEnvironment(value) {
  const text = cleanText(value, 80, 'L’environnement Infisical');
  if (text && !/^[A-Za-z0-9._-]+$/.test(text)) {
    throw new ValidationError('Environnement Infisical invalide (lettres, chiffres, point, tiret ou souligné).');
  }
  return text;
}

function normalizeSecretPath(value) {
  let text = cleanText(value, 300, 'Le dossier Infisical');
  if (!text) text = '/';
  if (!text.startsWith('/')) text = `/${text}`;
  if (!text.startsWith('/') || !text.split('/').every((part) => /^[A-Za-z0-9._-]*$/.test(part))) {
    throw new ValidationError('Dossier Infisical invalide (caractères autorisés : lettres, chiffres, /, ., _, -).');
  }
  return text.length > 1 ? text.replace(/\/+$/, '') : '/';
}

function normalizeSecretName(value, label = 'Nom de secret Infisical') {
  const text = cleanText(value, 160, label);
  if (!text) return '';
  if (!/^[A-Za-z0-9_.-]+$/.test(text)) {
    throw new ValidationError(`${label} invalide.`);
  }
  return text;
}

function normalizeSelectedSecrets(value) {
  if (value === undefined) return undefined;
  if (!Array.isArray(value)) throw new ValidationError('Liste de secrets Infisical invalide.');
  const names = [];
  const seen = new Set();
  for (const item of value.slice(0, MAX_SELECTED_SECRETS + 1)) {
    const name = normalizeSecretName(item);
    if (!name || seen.has(name)) continue;
    seen.add(name);
    names.push(name);
  }
  if (names.length > MAX_SELECTED_SECRETS) throw new ValidationError('Trop de secrets Infisical sélectionnés.');
  return names;
}

function normalizeCliPath(value) {
  const text = cleanText(value, 260, 'Le chemin de la CLI Infisical');
  return text || 'infisical';
}

function normalizeCredential(value, max, label) {
  const text = cleanText(value, max, label);
  if (text && hasControlChars(text)) throw new ValidationError(`${label} invalide.`);
  return text;
}

function normalizeConfig(input = {}, base = defaultConfig()) {
  const next = { ...base };
  if (input.mode !== undefined) next.mode = normalizeMode(input.mode, base.mode);
  if (input.cliPath !== undefined) next.cliPath = normalizeCliPath(input.cliPath);
  if (input.apiUrl !== undefined) next.apiUrl = normalizeApiUrl(input.apiUrl);
  if (input.projectId !== undefined) next.projectId = normalizeProjectId(input.projectId);
  if (input.environment !== undefined) next.environment = normalizeEnvironment(input.environment);
  if (input.secretPath !== undefined) next.secretPath = normalizeSecretPath(input.secretPath);
  if (input.recursive !== undefined) next.recursive = input.recursive === true;
  if (input.targetModel !== undefined) next.targetModel = cleanText(input.targetModel, 120, 'Le modèle cible');
  if (input.selectedSecrets !== undefined) next.selectedSecrets = normalizeSelectedSecrets(input.selectedSecrets) || [];
  if (input.clearClientId === true) next.clientId = '';
  else if (input.clientId !== undefined) {
    const clientId = normalizeCredential(input.clientId, 200, 'L’identifiant client Infisical');
    if (clientId) next.clientId = clientId;
  }
  if (input.clearClientSecret === true) next.clientSecret = '';
  else if (input.clientSecret !== undefined) {
    const clientSecret = normalizeCredential(input.clientSecret, 500, 'Le secret client Infisical');
    if (clientSecret) next.clientSecret = clientSecret;
  }
  next.version = 1;
  return next;
}

function loadConfig(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(configFile(dataDir)));
    if (!parsed || typeof parsed !== 'object') return defaultConfig();
    return normalizeConfig(parsed, defaultConfig());
  } catch {
    return defaultConfig();
  }
}

function hasConfig(dataDir) {
  try {
    const parsed = JSON.parse(artifacts.readText(configFile(dataDir)));
    return Boolean(parsed && typeof parsed === 'object');
  } catch {
    return false;
  }
}

function hintOf(value) {
  const text = String(value || '');
  return text ? `••••${text.slice(-4)}` : '';
}

/** Vue publique : aucun secret ni identifiant en clair. */
function publicConfig(dataDir) {
  const config = loadConfig(dataDir);
  return {
    configured: hasConfig(dataDir),
    mode: config.mode,
    cliPath: config.cliPath,
    apiUrl: config.apiUrl,
    projectId: config.projectId,
    environment: config.environment,
    secretPath: config.secretPath,
    recursive: config.recursive,
    targetModel: config.targetModel,
    selectedSecrets: [...config.selectedSecrets],
    hasClientId: Boolean(config.clientId),
    hasClientSecret: Boolean(config.clientSecret),
    clientIdHint: hintOf(config.clientId),
    clientSecretHint: config.clientSecret ? '••••••••' : '',
    artifact: FILE_NAME,
    mcpTools: [...INFISICAL_MCP_TOOLS],
  };
}

function status(dataDir) {
  return publicConfig(dataDir);
}

function saveConfig(dataDir, input = {}) {
  const base = loadConfig(dataDir);
  const next = normalizeConfig(input || {}, base);
  artifacts.writeText(configFile(dataDir), JSON.stringify(next, null, 2));
  audit.logEvent(dataDir, 'infisical_config_saved', {
    mode: next.mode,
    projectId: next.projectId,
    environment: next.environment,
    secretPath: next.secretPath,
    targetModel: next.targetModel,
    recursive: next.recursive,
    selectedCount: next.selectedSecrets.length,
    hasClientId: Boolean(next.clientId),
    hasClientSecret: Boolean(next.clientSecret),
  });
  return publicConfig(dataDir);
}

function resolveFetchConfig(dataDir, overrides = {}) {
  const base = loadConfig(dataDir);
  const input = {};
  for (const key of ['mode', 'projectId', 'environment', 'secretPath', 'recursive']) {
    if (overrides[key] !== undefined) input[key] = overrides[key];
  }
  const config = normalizeConfig(input, base);
  if (!config.projectId) throw new ValidationError('Projet Infisical obligatoire.');
  if (!config.environment) throw new ValidationError('Environnement Infisical obligatoire.');
  if (config.mode === 'api') {
    if (!/^https?:\/\//i.test(config.apiUrl)) throw new ValidationError('Adresse Infisical invalide.');
    if (!config.clientId || !config.clientSecret) {
      throw new ValidationError('Identifiant et secret client Universal Auth requis pour le mode API Infisical.');
    }
  }
  return config;
}

function parseSecretsPayload(raw) {
  let parsed;
  if (typeof raw === 'string') {
    const text = raw.trim();
    if (!text) return [];
    if (Buffer.byteLength(text, 'utf8') > MAX_RESPONSE_BYTES) {
      throw new AppError('INFISICAL_RESPONSE', 'Réponse Infisical trop volumineuse.');
    }
    try {
      parsed = JSON.parse(text);
    } catch {
      throw new AppError('INFISICAL_FORMAT', 'Réponse JSON Infisical illisible.');
    }
  } else {
    parsed = raw;
  }
  let rows = null;
  if (Array.isArray(parsed)) rows = parsed;
  else if (parsed && typeof parsed === 'object') {
    if (Array.isArray(parsed.secrets)) rows = parsed.secrets;
    else if (Array.isArray(parsed.data)) rows = parsed.data;
    else if (parsed.secrets && typeof parsed.secrets === 'object') {
      rows = Object.entries(parsed.secrets).map(([key, value]) => (
        value && typeof value === 'object' ? { key, ...value } : { key, value }
      ));
    } else {
      rows = Object.entries(parsed).map(([key, value]) => (
        value && typeof value === 'object' && !Array.isArray(value)
          ? { key, value: value.value ?? value.secretValue ?? '' }
          : { key, value }
      ));
    }
  }
  if (!Array.isArray(rows)) throw new AppError('INFISICAL_FORMAT', 'Format JSON Infisical non pris en charge.');
  const secrets = [];
  const seen = new Map();
  for (const row of rows) {
    if (!row || typeof row !== 'object') continue;
    const rawName = row.secretKey ?? row.key ?? row.Key ?? row.name ?? row.KEY ?? '';
    const rawValue = row.secretValue ?? row.value ?? row.Value ?? row.VALUE ?? '';
    if (typeof rawName !== 'string' && typeof rawName !== 'number') continue;
    const name = String(rawName).trim();
    if (!name || /[\r\n\0]/.test(name) || name.length > 160) continue;
    if (rawValue === null || rawValue === undefined) continue;
    const value = typeof rawValue === 'string' ? rawValue : String(rawValue);
    if (value.length > 100000) continue;
    if (seen.has(name)) {
      secrets[seen.get(name)] = { name, value };
    } else {
      seen.set(name, secrets.length);
      secrets.push({ name, value });
    }
    if (secrets.length > MAX_SECRETS) {
      throw new AppError('INFISICAL_RESPONSE', 'Trop de secrets dans la réponse Infisical.');
    }
  }
  return secrets;
}

function resolveCli(cliPath, env = process.env) {
  const raw = String(cliPath || 'infisical').trim() || 'infisical';
  if (raw !== 'infisical') return raw;
  if (process.platform === 'win32' && env?.LOCALAPPDATA) {
    const candidate = path.join(String(env.LOCALAPPDATA), 'Microsoft', 'WinGet', 'Links', 'infisical.exe');
    try {
      if (fs.statSync(candidate).isFile()) return candidate;
    } catch {
      // Poursuite avec le PATH.
    }
  }
  return raw;
}

function runCliDefault(cliPath, args, options = {}) {
  const timeoutMs = Number(options.timeoutMs) > 0 ? Number(options.timeoutMs) : DEFAULT_TIMEOUT_MS;
  const env = options.env || process.env;
  return new Promise((resolve, reject) => {
    let child;
    try {
      child = spawn(resolveCli(cliPath, env), args, {
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env,
      });
    } catch {
      reject(new AppError('INFISICAL_CLI', 'Impossible de lancer la CLI Infisical.'));
      return;
    }
    let out = '';
    let err = '';
    let size = 0;
    let settled = false;
    const finish = (fn, value) => {
      if (settled) return;
      settled = true;
      clearTimeout(timer);
      fn(value);
    };
    const timer = setTimeout(() => {
      try {
        child.kill();
      } catch {
        /* processus déjà arrêté */
      }
      finish(reject, new AppError('INFISICAL_CLI', 'Délai dépassé pour la CLI Infisical.'));
    }, timeoutMs);
    child.stdout?.on('data', (chunk) => {
      size += chunk.length;
      if (size > MAX_RESPONSE_BYTES) {
        try {
          child.kill();
        } catch {
          /* processus déjà arrêté */
        }
        finish(reject, new AppError('INFISICAL_CLI', 'Réponse de la CLI Infisical trop volumineuse.'));
        return;
      }
      out += chunk.toString('utf8');
    });
    child.stderr?.on('data', (chunk) => {
      if (err.length < 4096) err += chunk.toString('utf8').slice(0, 4096);
    });
    child.on('error', () => {
      finish(reject, new AppError('INFISICAL_CLI', 'La CLI Infisical est introuvable ou ne peut pas démarrer.'));
    });
    child.on('close', (code) => {
      if (settled) return;
      if (code !== 0) {
        const safe = redactText(err).replace(/\s+/g, ' ').trim().slice(0, 180);
        finish(reject, new AppError('INFISICAL_CLI', `La CLI Infisical a échoué (code ${code ?? 'inconnu'}).${safe ? ` ${safe}` : ''}`));
        return;
      }
      finish(resolve, { stdout: out, stderr: err });
    });
  });
}

function cliArgs(config) {
  const common = [
    `--projectId=${config.projectId}`,
    `--env=${config.environment}`,
    `--path=${config.secretPath}`,
  ];
  // La CLI 0.46.3 n’accepte pas --recursive sur `secrets export` ; `secrets get`
  // expose --recursive et le même format JSON exploitable par parseSecretsPayload.
  if (config.recursive) {
    return ['secrets-manager', 'secrets', 'get', '--output=json', ...common, '--recursive'];
  }
  return ['secrets-manager', 'secrets', 'export', '--format=json', ...common];
}

async function fetchCliSecrets(config, deps = {}) {
  const run = typeof deps.runCli === 'function' ? deps.runCli : runCliDefault;
  const args = cliArgs(config);
  let result;
  try {
    result = await run(config.cliPath, args, { timeoutMs: deps.timeoutMs || DEFAULT_TIMEOUT_MS });
  } catch (err) {
    if (err instanceof AppError || err instanceof ValidationError) throw err;
    const message = redactText(err?.message || '').replace(/\s+/g, ' ').slice(0, 160);
    throw new AppError('INFISICAL_CLI', `Échec de la CLI Infisical.${message ? ` ${message}` : ''}`);
  }
  const stdout = typeof result === 'string' ? result : result?.stdout;
  return parseSecretsPayload(stdout ?? '');
}

async function requestJson(url, options = {}, deps = {}) {
  const fetchImpl = typeof deps.fetchImpl === 'function' ? deps.fetchImpl : globalThis.fetch;
  if (typeof fetchImpl !== 'function') throw new AppError('INFISICAL_NETWORK', 'Client HTTP indisponible.');
  const timeoutMs = Number(deps.timeoutMs) > 0 ? Number(deps.timeoutMs) : DEFAULT_TIMEOUT_MS;
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  let response;
  try {
    response = await fetchImpl(url, { ...options, signal: controller.signal });
  } catch {
    clearTimeout(timer);
    throw new AppError('INFISICAL_NETWORK', 'Adresse Infisical injoignable.');
  }
  try {
    if (!response || typeof response.text !== 'function') {
      throw new AppError('INFISICAL_NETWORK', 'Réponse HTTP Infisical invalide.');
    }
    let text;
    try {
      text = await response.text();
    } catch {
      throw new AppError('INFISICAL_NETWORK', 'Lecture de la réponse Infisical impossible.');
    }
    const status = Number(response.status) || 0;
    if (status < 200 || status >= 300) {
      if (status === 401 || status === 403) {
        throw new AppError('INFISICAL_AUTH', 'Authentification ou permission Infisical refusée.');
      }
      throw new AppError('INFISICAL_HTTP', `Réponse HTTP Infisical inattendue (${status || 'inconnue'}).`);
    }
    if (Buffer.byteLength(String(text ?? ''), 'utf8') > MAX_RESPONSE_BYTES) {
      throw new AppError('INFISICAL_RESPONSE', 'Réponse Infisical trop volumineuse.');
    }
    try {
      return JSON.parse(String(text ?? ''));
    } catch {
      throw new AppError('INFISICAL_FORMAT', 'Réponse JSON Infisical illisible.');
    }
  } finally {
    clearTimeout(timer);
  }
}

async function fetchApiSecrets(config, deps = {}) {
  if (!config.clientId || !config.clientSecret) {
    throw new ValidationError('Identifiant et secret client Universal Auth requis pour le mode API Infisical.');
  }
  const base = config.apiUrl.replace(/\/+$/, '');
  const login = await requestJson(
    `${base}/api/v1/auth/universal-auth/login`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Accept: 'application/json' },
      body: JSON.stringify({ clientId: config.clientId, clientSecret: config.clientSecret }),
    },
    deps,
  );
  const token = login && typeof login === 'object' ? (login.accessToken || login.access_token || '') : '';
  if (typeof token !== 'string' || !token.trim()) {
    throw new AppError('INFISICAL_AUTH', 'Jeton d’accès Infisical absent de la réponse d’authentification.');
  }
  const params = new URLSearchParams();
  params.set('projectId', config.projectId);
  params.set('environment', config.environment);
  params.set('secretPath', config.secretPath);
  if (config.recursive) params.set('recursive', 'true');
  const payload = await requestJson(
    `${base}/api/v4/secrets?${params.toString()}`,
    {
      method: 'GET',
      headers: { Accept: 'application/json', Authorization: `Bearer ${token.trim()}` },
    },
    deps,
  );
  return parseSecretsPayload(payload);
}

async function fetchSecrets(dataDir, overrides = {}, deps = {}) {
  const config = resolveFetchConfig(dataDir, overrides);
  const secrets = config.mode === 'api'
    ? await fetchApiSecrets(config, deps)
    : await fetchCliSecrets(config, deps);
  return { config, secrets };
}

/** Liste uniquement les noms de secrets, jamais les valeurs. */
async function listSecretNames(dataDir, overrides = {}, deps = {}) {
  const { config, secrets } = await fetchSecrets(dataDir, overrides, deps);
  const names = secrets.map((row) => row.name);
  audit.logEvent(dataDir, 'infisical_names_listed', {
    mode: config.mode,
    projectId: config.projectId,
    environment: config.environment,
    secretPath: config.secretPath,
    count: names.length,
  });
  return {
    names,
    count: names.length,
    mode: config.mode,
    projectId: config.projectId,
    environment: config.environment,
    secretPath: config.secretPath,
  };
}

/**
 * Récupère les secrets choisis et les ajoute au pool de clés chiffré du modèle ciblé.
 * N’écrit ni dans apiKey, ni dans providers, ni dans mcpServers, ni dans vault.enc.
 */
async function syncToPool(dataDir, input = {}, deps = {}) {
  const base = loadConfig(dataDir);
  const targetModel = cleanText(input.model ?? input.targetModel ?? base.targetModel ?? '', 120, 'Le modèle cible');
  if (!targetModel) throw new ValidationError('Modèle cible obligatoire pour la synchronisation Infisical.');
  const { config, secrets } = await fetchSecrets(dataDir, input, deps);
  const selectedInput = input.secrets !== undefined ? input.secrets : input.selectedSecrets;
  let chosenNames;
  if (Array.isArray(selectedInput) && selectedInput.length > 0) {
    chosenNames = normalizeSelectedSecrets(selectedInput) || [];
  } else if (selectedInput === undefined && base.selectedSecrets.length > 0) {
    chosenNames = [...base.selectedSecrets];
  } else {
    chosenNames = [];
  }
  const byName = new Map(secrets.map((row) => [row.name, row.value]));
  let selectedEntries;
  const missingNames = [];
  if (chosenNames.length > 0) {
    selectedEntries = [];
    for (const name of chosenNames) {
      if (byName.has(name)) selectedEntries.push({ name, value: byName.get(name) });
      else missingNames.push(name);
    }
  } else {
    selectedEntries = secrets.map((row) => ({ name: row.name, value: row.value }));
  }
  const pool = deps.keyPool || keyPool;
  const result = selectedEntries.length > 0
    ? pool.addKeys(
      dataDir,
      targetModel,
      selectedEntries.map((row) => ({ apiKey: row.value, label: row.name.slice(0, 60) })),
    )
    : pool.summary(dataDir, targetModel);
  const addedKeys = (Array.isArray(result.addedKeys) ? result.addedKeys : []).map((row) => ({
    id: row.id,
    label: row.label,
    hint: row.hint,
    state: row.state,
  }));
  const summary = {
    ok: true,
    mode: config.mode,
    projectId: config.projectId,
    environment: config.environment,
    secretPath: config.secretPath,
    model: targetModel,
    fetched: secrets.length,
    selected: selectedEntries.length,
    added: Number(result.added) || 0,
    duplicates: Number(result.duplicates) || 0,
    rejected: Number(result.rejected) || 0,
    capped: Number(result.capped) || 0,
    total: Number(result.total) || 0,
    available: Number(result.available) || 0,
    activeHint: typeof result.activeHint === 'string' ? result.activeHint : '',
    missingCount: missingNames.length,
    missingNames: missingNames.slice(0, 100),
    addedKeys,
    hints: addedKeys.map((row) => row.hint),
  };
  audit.logEvent(dataDir, 'infisical_sync', {
    mode: summary.mode,
    projectId: summary.projectId,
    environment: summary.environment,
    secretPath: summary.secretPath,
    model: summary.model,
    fetched: summary.fetched,
    selected: summary.selected,
    added: summary.added,
    duplicates: summary.duplicates,
    rejected: summary.rejected,
    capped: summary.capped,
    missingCount: summary.missingCount,
  });
  return summary;
}

/** Variables d’environnement du serveur MCP officiel, sans jamais les journaliser. */
function buildMcpEnv(config) {
  const source = config && typeof config === 'object' ? config : {};
  const apiUrl = normalizeApiUrl(source.apiUrl || DEFAULT_API_URL);
  const clientId = normalizeCredential(source.clientId, 200, 'L’identifiant client Infisical');
  const clientSecret = normalizeCredential(source.clientSecret, 500, 'Le secret client Infisical');
  if (!clientId || !clientSecret) {
    throw new ValidationError('Identité machine Infisical incomplète pour le serveur MCP.');
  }
  return {
    INFISICAL_HOST_URL: apiUrl,
    INFISICAL_UNIVERSAL_AUTH_CLIENT_ID: clientId,
    INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET: clientSecret,
    INFISICAL_ENABLED_TOOLS: INFISICAL_MCP_TOOLS.join(','),
    INFISICAL_MASK_SECRET_VALUES: 'true',
  };
}

function readMcpEnv(dataDir) {
  return buildMcpEnv(loadConfig(dataDir));
}

module.exports = {
  FILE_NAME,
  MODES,
  DEFAULT_API_URL,
  INFISICAL_MCP_TOOLS,
  defaultConfig,
  configFile,
  loadConfig,
  publicConfig,
  status,
  saveConfig,
  parseSecretsPayload,
  requestJson,
  fetchSecrets,
  listSecretNames,
  syncToPool,
  buildMcpEnv,
  readMcpEnv,
  runCliDefault,
};
