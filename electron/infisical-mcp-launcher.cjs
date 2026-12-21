/**
 * Lanceur local du serveur MCP officiel @infisical/mcp (0.1.0, Apache-2.0).
 * Exécuté par mcp.cjs via Electron comme Node (ELECTRON_RUN_AS_NODE=1).
 * Lit l’artefact scellé infisical.json, impose une liste blanche lecture seule
 * et le masquage des valeurs, sans jamais écrire de secret dans mcpServers.
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const Module = require('node:module');
const { spawn } = require('node:child_process');
const { redactText } = require('./security.cjs');

const REQUIRED_PACKAGE = '@infisical/mcp';
const REQUIRED_VERSION = '0.1.0';
const CONFIG_FILE = 'infisical.json';
const MAGIC_TEXT = 'NEXUSSEAL1:';
const DEFAULT_API_URL = 'https://app.infisical.com';
const ENABLED_TOOLS = 'list-projects,list-folders,list-secrets';
const MASK_SECRET_VALUES = 'true';
const IS_HELPER = process.env.NEXUS_INFISICAL_DECRYPT_HELPER === '1';

function clean(value, max, label) {
  const text = String(value ?? '').trim();
  if (!text) throw new Error(`${label} manquant.`);
  if (text.length > max) throw new Error(`${label} trop long.`);
  if (/[\r\n\0]/.test(text)) throw new Error(`${label} invalide.`);
  return text;
}

function hasControlChars(text) {
  for (let index = 0; index < text.length; index += 1) {
    const code = text.charCodeAt(index);
    if (code <= 31 || code === 127) return true;
  }
  return false;
}

function normalizeApiUrl(value) {
  const raw = clean(value || DEFAULT_API_URL, 300, 'Adresse Infisical');
  let parsed;
  try {
    parsed = new URL(raw);
  } catch {
    throw new Error('Adresse Infisical invalide.');
  }
  if (parsed.username || parsed.password || parsed.search || parsed.hash) {
    throw new Error('Adresse Infisical invalide.');
  }
  const host = parsed.hostname.toLowerCase();
  const local = host === 'localhost' || host === '127.0.0.1' || host === '::1';
  if (parsed.protocol !== 'https:' && !(local && parsed.protocol === 'http:')) {
    throw new Error('Adresse Infisical refusée : HTTPS requis.');
  }
  return raw.replace(/\/+$/, '');
}

/** Variables d’environnement strictement lecture seule et masquées. */
function buildEnv(config) {
  const source = config && typeof config === 'object' ? config : {};
  const apiUrl = normalizeApiUrl(source.apiUrl || source.hostUrl || DEFAULT_API_URL);
  const clientId = clean(source.clientId || source.client_id, 200, 'Identifiant client Infisical');
  const clientSecret = clean(source.clientSecret || source.client_secret, 500, 'Secret client Infisical');
  if (hasControlChars(clientId) || hasControlChars(clientSecret)) {
    throw new Error('Identité machine Infisical invalide.');
  }
  return {
    INFISICAL_HOST_URL: apiUrl,
    INFISICAL_UNIVERSAL_AUTH_CLIENT_ID: clientId,
    INFISICAL_UNIVERSAL_AUTH_CLIENT_SECRET: clientSecret,
    INFISICAL_ENABLED_TOOLS: ENABLED_TOOLS,
    INFISICAL_MASK_SECRET_VALUES: MASK_SECRET_VALUES,
  };
}

function parseArgs(argv) {
  const args = Array.isArray(argv) ? argv.map((item) => String(item)) : [];
  let dataDir = '';
  let packageDir = '';
  for (let index = 0; index < args.length; index += 1) {
    const arg = args[index];
    if (arg === '--data-dir') {
      if (index + 1 >= args.length) throw new Error('Option --data-dir sans valeur.');
      dataDir = args[index + 1];
      index += 1;
    } else if (arg.startsWith('--data-dir=')) {
      dataDir = arg.slice('--data-dir='.length);
    } else if (arg === '--package-dir') {
      if (index + 1 >= args.length) throw new Error('Option --package-dir sans valeur.');
      packageDir = args[index + 1];
      index += 1;
    } else if (arg.startsWith('--package-dir=')) {
      packageDir = arg.slice('--package-dir='.length);
    } else {
      throw new Error(`Argument du lanceur Infisical MCP refusé : ${arg.slice(0, 80)}.`);
    }
  }
  return { dataDir: dataDir ? path.resolve(dataDir) : '', packageDir: packageDir ? path.resolve(packageDir) : '' };
}

function defaultDataDirCandidates() {
  const home = os.homedir();
  if (process.platform === 'win32') {
    const appData = process.env.APPDATA || path.join(home, 'AppData', 'Roaming');
    return [path.join(appData, 'NEXUS-01'), path.join(appData, 'nexus-01')];
  }
  if (process.platform === 'darwin') {
    const base = path.join(home, 'Library', 'Application Support');
    return [path.join(base, 'NEXUS-01'), path.join(base, 'nexus-01')];
  }
  const configHome = process.env.XDG_CONFIG_HOME || path.join(home, '.config');
  return [path.join(configHome, 'NEXUS-01'), path.join(configHome, 'nexus-01')];
}

function resolveDataDir(explicit) {
  const fromEnv = String(process.env.NEXUS_DATA_DIR || '').trim();
  const chosen = String(explicit || fromEnv || '').trim();
  if (chosen) return path.resolve(chosen);
  const candidates = defaultDataDirCandidates();
  for (const candidate of candidates) {
    try {
      if (fs.existsSync(path.join(candidate, CONFIG_FILE)) || fs.existsSync(path.join(candidate, 'nexus-key.enc'))) {
        return candidate;
      }
    } catch {
      /* candidat illisible */
    }
  }
  return candidates[0];
}

function runDecryptHelper() {
  // Processus Electron principal sans ELECTRON_RUN_AS_NODE : accès à safeStorage.
  const { app, safeStorage } = require('electron');
  const dataDir = process.env.NEXUS_INFISICAL_HELPER_DIR || '';
  // Windows conserve la clé safeStorage dans le Local State du dossier userData
  // de l’application : le helper doit utiliser le même dossier que NEXUS-01.
  if (dataDir) {
    try {
      app.setPath('userData', dataDir);
    } catch {
      /* chemin déjà défini */
    }
  }
  try {
    app.disableHardwareAcceleration();
  } catch {
    /* option indisponible */
  }
  const finish = (payload, code) => {
    const write = () => app.exit(code);
    try {
      process.stdout.write(`${JSON.stringify(payload)}\n`, write);
    } catch {
      write();
    }
  };
  app.whenReady().then(async () => {
    try {
      if (!dataDir) throw new Error('Dossier de données absent.');
      let available = false;
      try {
        available = await safeStorage.isAsyncEncryptionAvailable();
      } catch {
        available = false;
      }
      if (!available) throw new Error('Chiffrement Windows indisponible pour le compte courant.');
      const encrypt = async (value) => (await safeStorage.encryptStringAsync(value)).toString('base64');
      const decrypt = async (value) => {
        const out = await safeStorage.decryptStringAsync(Buffer.from(value, 'base64'));
        if (typeof out === 'string') return out;
        return { result: out?.result ?? '', shouldReEncrypt: out?.shouldReEncrypt === true };
      };
      const artifacts = require('./artifacts.cjs');
      const state = await artifacts.init({ dir: dataDir, encrypt, decrypt });
      if (!state.ok) throw new Error('Artefact scellé illisible.');
      const raw = artifacts.readText(path.join(dataDir, CONFIG_FILE));
      const config = JSON.parse(raw);
      if (!config || typeof config !== 'object') throw new Error('Configuration Infisical invalide.');
      finish({ ok: true, config }, 0);
    } catch (err) {
      finish({ ok: false, error: redactText(String(err?.message || 'Lecture de l’artefact impossible.')).slice(0, 200) }, 1);
    }
  });
}

function decryptViaElectronHelper(dataDir, timeoutMs = 20000) {
  return new Promise((resolve, reject) => {
    if (!process.versions.electron) {
      reject(new Error('Artefact scellé : déchiffrement Electron indisponible.'));
      return;
    }
    const env = { ...process.env, NEXUS_INFISICAL_DECRYPT_HELPER: '1', NEXUS_INFISICAL_HELPER_DIR: dataDir };
    delete env.ELECTRON_RUN_AS_NODE;
    let child;
    try {
      child = spawn(process.execPath, [__filename], {
        env,
        shell: false,
        windowsHide: true,
        stdio: ['ignore', 'pipe', 'pipe'],
      });
    } catch {
      reject(new Error('Lancement du déchiffrement Electron impossible.'));
      return;
    }
    let out = '';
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
      finish(reject, new Error('Délai dépassé pour lire l’artefact Infisical scellé.'));
    }, timeoutMs);
    child.stdout?.on('data', (chunk) => {
      if (out.length < 200000) out += chunk.toString('utf8');
    });
    child.on('error', () => finish(reject, new Error('Déchiffrement Electron de l’artefact impossible.')));
    child.on('close', () => {
      if (settled) return;
      const lines = out.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
      for (let index = lines.length - 1; index >= 0; index -= 1) {
        let parsed;
        try {
          parsed = JSON.parse(lines[index]);
        } catch {
          continue;
        }
        if (parsed && parsed.ok === true && parsed.config && typeof parsed.config === 'object') {
          finish(resolve, parsed.config);
          return;
        }
        if (parsed && parsed.ok === false) {
          finish(reject, new Error(redactText(String(parsed.error || 'Artefact scellé illisible.')).slice(0, 200)));
          return;
        }
      }
      finish(reject, new Error('Lecture de l’artefact Infisical scellé impossible.'));
    });
  });
}

async function readConfig(dataDir, options = {}) {
  const file = path.join(path.resolve(String(dataDir || '')), CONFIG_FILE);
  let raw;
  try {
    raw = fs.readFileSync(file, 'utf8');
  } catch {
    throw new Error('Configuration Infisical introuvable : enregistrez-la dans Paramètres.');
  }
  if (!raw.startsWith(MAGIC_TEXT)) {
    try {
      const config = JSON.parse(raw);
      if (!config || typeof config !== 'object') throw new Error('format');
      return config;
    } catch {
      throw new Error('Configuration Infisical illisible.');
    }
  }
  if (typeof options.readSealed === 'function') {
    const config = await options.readSealed(file);
    if (!config || typeof config !== 'object') throw new Error('Configuration Infisical illisible.');
    return config;
  }
  // Même processus avec artefacts déjà initialisés (tests, outils internes).
  try {
    const artifacts = require('./artifacts.cjs');
    const config = JSON.parse(artifacts.readText(file));
    if (config && typeof config === 'object') return config;
  } catch {
    /* processus enfant : déchiffrement par Electron principal */
  }
  return decryptViaElectronHelper(path.resolve(String(dataDir || '')), Number(options.timeoutMs) || 20000);
}

function packageSearchPaths(packageDir) {
  const paths = [];
  if (packageDir) paths.push(path.resolve(packageDir));
  if (process.env.NEXUS_INFISICAL_MCP_DIR) paths.push(path.resolve(process.env.NEXUS_INFISICAL_MCP_DIR));
  paths.push(path.join(__dirname, '..'), __dirname);
  if (process.platform === 'win32' && process.env.APPDATA) {
    paths.push(path.join(process.env.APPDATA, 'npm', 'node_modules'));
  } else {
    paths.push('/usr/local/lib/node_modules', '/usr/lib/node_modules');
  }
  return paths;
}

function resolvePackageInfo(packageDir) {
  let packageFile = '';
  try {
    packageFile = require.resolve(`${REQUIRED_PACKAGE}/package.json`, {
      paths: packageSearchPaths(packageDir),
    });
  } catch {
    throw new Error(
      `Serveur Infisical MCP introuvable : installez ${REQUIRED_PACKAGE}@${REQUIRED_VERSION} séparément (non embarqué).`,
    );
  }
  const dir = path.dirname(packageFile);
  let pkg;
  try {
    pkg = JSON.parse(fs.readFileSync(packageFile, 'utf8'));
  } catch {
    throw new Error('Lanceur Infisical MCP : paquet illisible.');
  }
  if (String(pkg?.version || '') !== REQUIRED_VERSION) {
    throw new Error(
      `Lanceur Infisical MCP : version ${REQUIRED_VERSION} requise (version installée : ${String(pkg?.version || 'inconnue').slice(0, 20)}).`,
    );
  }
  const candidates = [];
  if (typeof pkg.main === 'string' && pkg.main.trim()) candidates.push(pkg.main.trim());
  if (typeof pkg.bin === 'string' && pkg.bin.trim()) candidates.push(pkg.bin.trim());
  else if (pkg.bin && typeof pkg.bin === 'object') {
    for (const value of Object.values(pkg.bin)) {
      if (typeof value === 'string' && value.trim()) candidates.push(value.trim());
    }
  }
  candidates.push('dist/index.js', 'dist/cli.js', 'index.js');
  for (const candidate of candidates) {
    const entry = path.resolve(dir, candidate);
    if (entry.startsWith(dir + path.sep) && fs.existsSync(entry) && fs.statSync(entry).isFile()) {
      return { dir, version: REQUIRED_VERSION, entry };
    }
  }
  throw new Error('Lanceur Infisical MCP : point d’entrée du paquet introuvable.');
}

function resolveCliPath(packageDir) {
  return resolvePackageInfo(packageDir).entry;
}

async function main(argv = process.argv.slice(2), options = {}) {
  const parsed = parseArgs(argv);
  const dataDir = resolveDataDir(parsed.dataDir);
  const config = await readConfig(dataDir, options);
  const env = buildEnv(config);
  const entry = resolveCliPath(parsed.packageDir);
  for (const [key, value] of Object.entries(env)) process.env[key] = value;
  process.argv = [process.execPath, entry];
  // Le paquet officiel 0.1.0 démarre son serveur seulement si `require.main === module`.
  // Module._load avec isMain=true exécute le point d’entrée comme module principal
  // sans lancer un second processus, ce qui préserve le stdio et l’arrêt de session.
  const loaded = Module._load(entry, null, true);
  return { env, entry, loaded };
}

if (IS_HELPER) {
  runDecryptHelper();
} else if (require.main === module) {
  main().catch((err) => {
    process.stderr.write(`${redactText(String(err?.message || err)).slice(0, 300)}\n`);
    process.exitCode = 1;
  });
}

module.exports = {
  REQUIRED_PACKAGE,
  REQUIRED_VERSION,
  CONFIG_FILE,
  ENABLED_TOOLS,
  MASK_SECRET_VALUES,
  buildEnv,
  parseArgs,
  resolveDataDir,
  readConfig,
  resolvePackageInfo,
  resolveCliPath,
  resolveEntryPath: resolveCliPath,
  resolvePackagePath: resolveCliPath,
  main,
};
