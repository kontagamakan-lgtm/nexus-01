/**
 * Vérification réelle d'interface Electron du panneau « Moteur local Magnitude ».
 * Une fausse CLI Node lance un faux serveur Magnitude local sur 127.0.0.1.
 * Le parcours vérifie le badge absent puis prêt, le chargement d'un modèle,
 * la confirmation de suppression (annulation puis validation), la copie
 * réelle du diagnostic dans le presse-papiers, les champs mémoire/VRAM,
 * la sélection GPU et les boutons d'épinglage. Aucun appel externe.
 *
 * Captures visuelles facultatives : définir NEXUS_MAGNITUDE_SHOTS vers un dossier.
 */
const fs = require('node:fs');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow, clipboard } = require('electron');

const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-magnitude-ui-'));
const userDataDir = path.join(baseDir, 'user-data');
const dataDir = path.join(baseDir, 'data');
const documentsDir = path.join(baseDir, 'documents');
const brainDir = path.join(baseDir, 'brain');
for (const dir of [userDataDir, dataDir, documentsDir, brainDir]) {
  fs.mkdirSync(dir, { recursive: true });
}
app.setPath('userData', userDataDir);
try {
  app.setPath('documents', documentsDir);
} catch {
  /* chemin système non modifiable */
}
app.commandLine.appendSwitch('disable-gpu');
app.commandLine.appendSwitch('no-sandbox');
app.commandLine.appendSwitch('disable-features', 'CalculateNativeWinOcclusion');

const shotsDir = process.env.NEXUS_MAGNITUDE_SHOTS
  ? path.resolve(process.env.NEXUS_MAGNITUDE_SHOTS)
  : '';
if (shotsDir) fs.mkdirSync(shotsDir, { recursive: true });

const store = require('../electron/store.cjs');
const ipc = require('../electron/ipc.cjs');
const artifacts = require('../electron/artifacts.cjs');
const { createApproval } = require('../electron/approval.cjs');
const { createNotifier } = require('../electron/notifications.cjs');
const { createMagnitude } = require('../electron/magnitude.cjs');
const { createRealCrypto } = require('./e2e-crypto.cjs');

const MODEL_ID = 'qwen2.5-7b-instruct';
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let win = null;
let magnitude = null;

function freePort() {
  return new Promise((resolve, reject) => {
    const probe = net.createServer();
    probe.once('error', reject);
    probe.listen(0, '127.0.0.1', () => {
      const port = probe.address().port;
      probe.close(() => resolve(port));
    });
  });
}

function writeFakeCli(scriptPath) {
  fs.writeFileSync(
    scriptPath,
    `const fs = require('node:fs');
const http = require('node:http');
const args = process.argv.slice(2);
const NL = String.fromCharCode(10);
const logFile = process.env.FAKE_MAGNITUDE_LOG || '';
const stateFile = process.env.FAKE_MAGNITUDE_STATE || '';
const serverLog = process.env.FAKE_MAGNITUDE_SERVER_LOG || '';
const port = Number(process.env.MAGNITUDE_PORT || process.env.FAKE_MAGNITUDE_PORT || 10100);
if (logFile) fs.appendFileSync(logFile, JSON.stringify(args) + '\\n');
function logHttp(line) {
  if (serverLog) fs.appendFileSync(serverLog, line + '\\n');
}
function defaultState() {
  return {
    models: [{ id: 'qwen2.5-7b-instruct', size: '4.7 Go' }],
    loadedModel: '',
    pinnedVersion: '',
    memory: {
      mode: 'automatic',
      limits: {},
      pools: [
        { pool: 'System memory', kind: 'System', physicalBytes: 34359738368, effectiveBytes: 34359738368, maxBytes: null, reserveBytes: null, mode: 'automatic' },
        { pool: 'GPU 1', kind: 'PhysicalDevice', physicalBytes: 12884901888, effectiveBytes: 12884901888, maxBytes: null, reserveBytes: null, mode: 'automatic' },
      ],
    },
    devices: {
      mode: 'automatic',
      interconnect: null,
      devices: [
        { index: 1, name: 'GPU test 1', vramBytes: 12884901888, backend: 'cuda', active: true },
        { index: 2, name: 'GPU test 2', vramBytes: 12884901888, backend: 'cuda', active: true },
      ],
    },
  };
}
function readState() {
  try {
    const value = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    if (value && Array.isArray(value.models)) {
      const base = defaultState();
      return {
        ...base,
        ...value,
        memory: value.memory && typeof value.memory === 'object' ? value.memory : base.memory,
        devices: value.devices && typeof value.devices === 'object' ? value.devices : base.devices,
      };
    }
  } catch {
    /* état initial */
  }
  return defaultState();
}
function parseSize(raw) {
  if (String(raw).toLowerCase() === 'auto') return null;
  const match = /^([0-9]+(?:[.][0-9]+)?)[ ]*([KMGT]?)(?:i?B)?$/i.exec(String(raw));
  if (!match) fail('taille invalide : ' + raw);
  const units = { '': 1, K: 1024, M: 1024 * 1024, G: 1024 * 1024 * 1024, T: 1024 * 1024 * 1024 * 1024 };
  return Math.round(Number(match[1]) * units[match[2].toUpperCase()]);
}
function writeState(value) {
  if (stateFile) fs.writeFileSync(stateFile, JSON.stringify(value, null, 2));
}
const out = (value) => { process.stdout.write(JSON.stringify(value) + '\\n'); };
const fail = (message) => { process.stderr.write('error: ' + message + '\\n'); process.exit(1); };
function probeHealth() {
  return new Promise((resolve) => {
    const req = http.get({ host: '127.0.0.1', port, path: '/health', timeout: 800 }, (res) => {
      res.resume();
      resolve(res.statusCode === 200);
    });
    req.on('timeout', () => { req.destroy(); resolve(false); });
    req.on('error', () => resolve(false));
  });
}
async function main() {
  if (args[0] === '--version') {
    process.stdout.write('magnitude 1.2.3\\n');
    process.exit(0);
  }
  if (args[0] === 'status') {
    if (args.length !== 1) fail("unknown option '" + args[1] + "'");
    const state = readState();
    const ready = await probeHealth();
    process.stdout.write([
      'Magnitude service',
      '  Runtime         ' + (ready ? 'Ready' : 'Stopped'),
      '  Owner           Headless',
      '  Version         ' + (state.pinnedVersion ? '1.2.3 (pinned to ' + state.pinnedVersion + ')' : '1.2.3'),
      '  Address         127.0.0.1:' + port,
      '  Active model    ' + (state.loadedModel || '-'),
      '',
      '  On this computer:   http://127.0.0.1:' + port,
      '',
    ].join('\\n'));
    process.exit(0);
  }
  if (args[0] === 'serve') {
    if (args.length !== 1) fail("unknown option '" + (args[1] || '') + "'");
    const server = http.createServer((req, res) => {
      const send = (status, data) => {
        logHttp(String(req.method || 'GET') + ' ' + String(req.url || '') + ' ' + status);
        res.writeHead(status, { 'content-type': 'application/json' });
        res.end(JSON.stringify(data));
      };
      if (req.url === '/health') return send(200, { status: 'ok', pid: process.pid });
      if (req.url === '/inference/v1/models') {
        const state = readState();
        return send(200, { data: state.models.map((row) => ({ id: row.id })) });
      }
      if (req.url === '/inference/v1/chat/completions') {
        return send(200, { choices: [{ message: { role: 'assistant', content: 'réponse locale de test' } }] });
      }
      return send(404, { error: 'route inconnue' });
    });
    server.listen(port, '127.0.0.1', () => {
      process.stdout.write('magnitude ready on 127.0.0.1:' + port + '\\n');
    });
    const stop = () => server.close(() => process.exit(0));
    process.on('SIGTERM', stop);
    process.on('SIGINT', stop);
    return;
  }
  if (args[0] === 'models') {
    const state = readState();
    if (args[1] === 'list') {
      if (!args.includes('--json')) fail('missing --json');
      out({
        initializing: false,
        preparation: {
          discovery: { complete: true, modelsFound: state.models.length },
          assessment: { complete: true, settledModels: state.models.length, totalModels: state.models.length },
          measurement: { _tag: 'Measured' },
        },
        models: state.models.map((row) => ({
          modelId: row.id,
          legacyAliases: [],
          origin: { _tag: 'Added', repository: 'test/' + row.id, commit: 'test' },
          presentation: {
            displayName: row.id,
            variantLabel: 'Q5_K_M',
            description: '',
            sourceLabel: 'Hugging Face',
            developer: { lab: 'test', name: 'Test', country: 'FR' },
            license: 'mit',
            sourceUrls: [],
          },
          drafterPending: false,
          drafterWithheld: false,
          drafterChoice: { _tag: 'Auto' },
          contextChoice: { _tag: 'Auto' },
          storageBytes: 4700000000,
          servingState: {
            _tag: 'Assessed',
            metadata: {
              format: 'gguf',
              architecture: 'test',
              quantization: 'Q5_K - Medium',
              quantizationName: '5-bit',
              storageBytes: 4700000000,
              maximumContextLength: 32768,
            },
            assessment: {
              _tag: 'Fits',
              profile: { contextLength: 32768 },
              served: { contextLength: 32768 },
              residency: { _tag: 'Resident' },
              placement: { deviceBytes: 0, hostBytes: 0, diskBytes: 0, lookupDiskBytes: 0 },
            },
          },
          acquisitionState: {
            _tag: 'Installed',
            installation: { installedBytes: 4700000000 },
            residencyState: state.loadedModel === row.id
              ? { _tag: 'Ready', allocation: { contextWindowTokens: 32768 } }
              : { _tag: 'Unloaded' },
          },
        })),
        unsupported: [],
        hidden: [],
        warnings: [],
      });
      process.exit(0);
    }
    if (args[1] === 'load') {
      const id = args[2];
      if (!state.models.some((row) => row.id === id)) fail('modèle absent : ' + id);
      state.loadedModel = id;
      writeState(state);
      out({ modelId: id });
      process.exit(0);
    }
    if (args[1] === 'rm') {
      const id = args[2];
      const before = state.models.length;
      state.models = state.models.filter((row) => row.id !== id);
      if (state.models.length === before) fail('modèle absent : ' + id);
      if (state.loadedModel === id) state.loadedModel = '';
      writeState(state);
      out({ modelId: id });
      process.exit(0);
    }
    if (args[1] === 'show') {
      out({ modelId: args[2], size_gb: 4.7, speed: '35 tok/s', placement: 'GPU VRAM' });
      process.exit(0);
    }
    if (args[1] === 'recommend') {
      out({ models: state.models.map((row) => row.id) });
      process.exit(0);
    }
    if (args[1] === 'context' || args[1] === 'drafter') {
      if (!state.models.some((row) => row.id === args[2])) fail('model_not_found');
    }
    out({ ok: true, args });
    process.exit(0);
  }
  if (args[0] === 'hardware') { out({ hardware: {} }); process.exit(0); }
  if (args[0] === 'memory') {
    const state = readState();
    if (args[1] === 'show') {
      if (!args.includes('--json')) fail('missing --json');
      out(state.memory);
      process.exit(0);
    }
    if (args[1] === 'reset') {
      if (!args.includes('--json')) fail('missing --json');
      state.memory = defaultState().memory;
      writeState(state);
      out(state.memory);
      process.exit(0);
    }
    if (args[1] === 'set') {
      if (!args.includes('--json')) fail('missing --json');
      const tokens = args.slice(2).filter((token) => token !== '--json');
      const allowed = ['--ram-max', '--ram-reserve', '--vram-max', '--vram-reserve', '--device'];
      const values = {};
      for (let index = 0; index < tokens.length; index += 2) {
        const flag = tokens[index];
        if (!allowed.includes(flag)) fail("unknown option '" + flag + "'");
        if (index + 1 >= tokens.length) fail('missing value for ' + flag);
        values[flag] = tokens[index + 1];
      }
      if (Object.keys(values).length === 0) fail('no memory limit provided');
      const limits = {};
      if ('--ram-max' in values) limits.host = { ...(limits.host || {}), maxBytes: parseSize(values['--ram-max']) };
      if ('--ram-reserve' in values) limits.host = { ...(limits.host || {}), reserveBytes: parseSize(values['--ram-reserve']) };
      if ('--vram-max' in values) limits.vram = { ...(limits.vram || {}), maxBytes: parseSize(values['--vram-max']) };
      if ('--vram-reserve' in values) limits.vram = { ...(limits.vram || {}), reserveBytes: parseSize(values['--vram-reserve']) };
      if ('--device' in values) limits.vram = { ...(limits.vram || {}), device: values['--device'] };
      const pools = defaultState().memory.pools.map((pool) => {
        if (pool.kind === 'System') {
          return { ...pool, maxBytes: limits.host?.maxBytes ?? null, reserveBytes: limits.host?.reserveBytes ?? null, effectiveBytes: limits.host?.maxBytes ?? pool.physicalBytes, mode: 'custom' };
        }
        return { ...pool, maxBytes: limits.vram?.maxBytes ?? null, reserveBytes: limits.vram?.reserveBytes ?? null, effectiveBytes: limits.vram?.maxBytes ?? pool.physicalBytes, mode: 'custom' };
      });
      state.memory = { mode: 'custom', limits, pools };
      writeState(state);
      out(state.memory);
      process.exit(0);
    }
    out(state.memory);
    process.exit(0);
  }
  if (args[0] === 'devices') {
    const state = readState();
    if (args[1] === 'list') {
      if (!args.includes('--json')) fail('missing --json');
      out(state.devices);
      process.exit(0);
    }
    if (args[1] === 'set') {
      if (!args.includes('--json')) fail('missing --json');
      const tokens = args.slice(2).filter((token) => token !== '--json');
      if (tokens.length === 0) fail('selection required');
      const flag = tokens.find((token) => token.startsWith('-'));
      if (flag) fail("unknown option '" + flag + "'");
      const automatic = tokens.length === 1 && /^auto(?:matic)?$/i.test(tokens[0]);
      if (!automatic && tokens.some((token) => !/^[0-9]+$/.test(token))) fail('invalid selection');
      state.devices = {
        mode: automatic ? 'automatic' : 'custom',
        interconnect: null,
        devices: defaultState().devices.devices.map((device) => ({
          ...device,
          active: automatic ? true : tokens.includes(String(device.index)),
        })),
      };
      writeState(state);
      out(state.devices);
      process.exit(0);
    }
    out(state.devices);
    process.exit(0);
  }
  if (args[0] === 'hf') { out({ logged_in: false, user: null }); process.exit(0); }
  if (args[0] === 'update') {
    const state = readState();
    const action = args[1] || 'install';
    if (action === 'pin') {
      if (args.length > 3) fail('too many version arguments');
      const version = args[2] || '1.2.3';
      state.pinnedVersion = version;
      writeState(state);
      process.stdout.write('Pinned to Magnitude ' + version + '. Automatic updates are paused.' + NL + 'Unpin: magnitude update unpin' + NL);
      process.exit(0);
    }
    if (action === 'unpin') {
      if (args.length > 2) fail("unknown option '" + args[2] + "'");
      state.pinnedVersion = '';
      writeState(state);
      process.stdout.write('Unpinned Magnitude. Updates will follow the release channel again.' + NL);
      process.exit(0);
    }
    if (action === 'check' || action === 'status') {
      process.stdout.write('Magnitude is up to date.' + NL);
      process.exit(0);
    }
    if (action === 'install') {
      process.stdout.write('Magnitude 1.2.3 is already installed.' + NL);
      process.exit(0);
    }
    process.stdout.write('Magnitude is up to date.' + NL);
    process.exit(0);
  }
  if (args[0] === 'app') { out({ opened: true }); process.exit(0); }
  out({ ok: true, args });
  process.exit(0);
}
main().catch((err) => fail(err && err.message ? err.message : String(err)));
`,
    'utf8',
  );
}

function cleanup() {
  try {
    magnitude?.stopOwnedSync();
  } catch {
    /* moteur déjà arrêté */
  }
  try {
    if (win && !win.isDestroyed()) win.destroy();
  } catch {
    /* fenêtre déjà fermée */
  }
  try {
    fs.chmodSync(store.dbFile(), 0o666);
  } catch {
    /* fichier absent ou déjà modifiable */
  }
  try {
    fs.rmSync(baseDir, { recursive: true, force: true });
  } catch {
    /* nettoyage au mieux */
  }
}

async function finish(result, code) {
  try {
    await store.flush();
  } catch {
    /* nettoyage au mieux */
  }
  cleanup();
  process.stdout.write(`MAGNITUDE_UI ${JSON.stringify(result)}\n`, () => app.exit(code));
}

app.whenReady().then(async () => {
  const result = {
    ok: false,
    checks: {},
    calls: {},
    shots: [],
    errors: [],
  };
  const checks = result.checks;
  const check = (condition, message) => {
    if (!condition) result.errors.push(message);
    return Boolean(condition);
  };
  try {
    const magPort = await freePort();
    const magnitudBase = `http://127.0.0.1:${magPort}/inference/v1`;
    const fakeDir = path.join(baseDir, 'fake');
    fs.mkdirSync(fakeDir, { recursive: true });
    const fakeCli = path.join(fakeDir, 'fake-magnitude.cjs');
    const callLog = path.join(fakeDir, 'calls.jsonl');
    const stateFile = path.join(fakeDir, 'state.json');
    const httpLog = path.join(fakeDir, 'http.jsonl');
    writeFakeCli(fakeCli);
    fs.writeFileSync(stateFile, JSON.stringify({
      models: [{ id: MODEL_ID, size: '4.7 Go' }],
      loadedModel: '',
      pinnedVersion: '',
      memory: {
        mode: 'automatic',
        limits: {},
        pools: [
          { pool: 'System memory', kind: 'System', physicalBytes: 34359738368, effectiveBytes: 34359738368, maxBytes: null, reserveBytes: null, mode: 'automatic' },
          { pool: 'GPU 1', kind: 'PhysicalDevice', physicalBytes: 12884901888, effectiveBytes: 12884901888, maxBytes: null, reserveBytes: null, mode: 'automatic' },
        ],
      },
      devices: {
        mode: 'automatic',
        interconnect: null,
        devices: [
          { index: 1, name: 'GPU test 1', vramBytes: 12884901888, backend: 'cuda', active: true },
          { index: 2, name: 'GPU test 2', vramBytes: 12884901888, backend: 'cuda', active: true },
        ],
      },
    }, null, 2));

    const { encrypt, decrypt } = createRealCrypto('magnitude-ui');
    await store.init({ dir: dataDir, encrypt, decrypt });
    const artifactsState = await artifacts.init({ dir: dataDir, encrypt, decrypt });
    if (!artifactsState.ok) throw new Error('Chiffrement des artefacts indisponible.');
    store.saveSettings({
      baseUrl: magnitudBase,
      magnitudeBaseUrl: magnitudBase,
      apiKey: 'magnitude-local',
      magnitudeAutoStart: false,
      autoJudge: false,
      maxParallel: 2,
      expertMode: false,
      obsidianEnabled: false,
      obsidianVault: brainDir,
      obsidianPrompted: true,
      onboardingDone: true,
      allowedRoot: dataDir,
      webEnabled: false,
      browserEnabled: false,
      shellEnabled: false,
      evolutionEnabled: false,
      autonomyMode: false,
      notifyDesktop: false,
    });

    magnitude = createMagnitude({
      dataDir,
      env: {
        ...process.env,
        NEXUS_MAGNITUDE_BIN: fakeCli,
        FAKE_MAGNITUDE_STATE: stateFile,
        FAKE_MAGNITUDE_LOG: callLog,
        FAKE_MAGNITUDE_SERVER_LOG: httpLog,
        FAKE_MAGNITUDE_PORT: String(magPort),
        // Le script .cjs doit être exécuté par Node, même si process.execPath est Electron.
        ELECTRON_RUN_AS_NODE: '1',
      },
    });

    const approval = createApproval();
    const notifier = createNotifier({ onEvent: (payload) => {
      for (const item of BrowserWindow.getAllWindows()) {
        if (!item.isDestroyed() && !item.webContents.isDestroyed()) item.webContents.send('notify:event', payload);
      }
    } });
    ipc.register({
      app,
      openLog: async () => true,
      exportData: async () => ({ file: '' }),
      importData: async () => ({ canceled: true }),
      services: {
        dataDir,
        approval,
        notifier,
        magnitude,
        reloadStore: async () => {
          await store.init({ dir: dataDir, encrypt, decrypt });
          await artifacts.init({ dir: dataDir, encrypt, decrypt });
        },
        pauseBackground: async () => {},
        resumeBackground: () => {},
      },
    });

    win = new BrowserWindow({
      show: false,
      width: 1366,
      height: 1000,
      backgroundColor: '#05070d',
      webPreferences: {
        preload: path.join(__dirname, '..', 'electron', 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        backgroundThrottling: false,
      },
    });
    const consoleErrors = [];
    win.webContents.on('console-message', (...args) => {
      try {
        const first = args[0];
        if (first && typeof first === 'object' && 'message' in first) {
          if (first.level === 'error' || first.level === 3) consoleErrors.push(String(first.message || ''));
        } else {
          const [, level, message] = args;
          if (Number(level) >= 3) consoleErrors.push(String(message || ''));
        }
      } catch {
        /* message de console illisible */
      }
    });
    await win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'), { hash: '/parametres' });
    const js = (code) => win.webContents.executeJavaScript(code);

    async function waitFor(fn, timeoutMs = 15000, intervalMs = 100) {
      const deadline = Date.now() + timeoutMs;
      while (Date.now() < deadline) {
        try {
          if (await fn()) return true;
        } catch {
          /* interface en cours de chargement */
        }
        await sleep(intervalMs);
      }
      return false;
    }
    async function waitCheck(label, fn, timeoutMs = 15000) {
      const ok = await waitFor(fn, timeoutMs);
      if (!ok) throw new Error(`Délai dépassé : ${label}`);
      return true;
    }
    const panelText = () =>
      js(`(() => {
        const heading = [...document.querySelectorAll('h2')].find((el) => el.textContent.includes('Moteur local Magnitude'));
        return heading?.closest('section')?.innerText || '';
      })()`);
    const badgeText = () =>
      js(`(() => {
        const heading = [...document.querySelectorAll('h2')].find((el) => el.textContent.includes('Moteur local Magnitude'));
        const section = heading?.closest('section');
        const badge = [...(section?.querySelectorAll('[role="status"]') || [])]
          .find((el) => el.textContent.includes('Moteur Magnitude'));
        return badge?.textContent.replace(/\\s+/g, ' ').trim() || '';
      })()`);
    const clickPanelButton = async (label) => {
      // Le panneau désactive tous ses boutons pendant une commande : attendre la fin du rendu.
      let status = '';
      const clicked = await waitFor(async () => {
        status = await js(`(() => {
          const heading = [...document.querySelectorAll('h2')].find((el) => el.textContent.includes('Moteur local Magnitude'));
          const section = heading?.closest('section');
          if (!section) return 'missing-panel';
          const clean = (item) => item.textContent.replace(/\\s+/g, ' ').trim();
          const target = [...section.querySelectorAll('button')].find((item) => clean(item) === ${JSON.stringify(label)});
          if (!target) return 'missing-button';
          if (target.disabled) return 'disabled-button';
          target.click();
          return 'clicked';
        })()`);
        return status === 'clicked';
      });
      if (!clicked) throw new Error(`Bouton panneau « ${label} » : ${status}`);
    };
    const waitPanelButtonEnabled = async (label) => {
      await waitCheck(`bouton panneau « ${label} » actif`, () =>
        js(`(() => {
          const heading = [...document.querySelectorAll('h2')].find((el) => el.textContent.includes('Moteur local Magnitude'));
          const section = heading?.closest('section');
          if (!section) return false;
          const target = [...section.querySelectorAll('button')].find((item) => item.textContent.includes(${JSON.stringify(label)}));
          return Boolean(target && !target.disabled);
        })()`),
      );
    };
    const clickDialogButton = async (label) => {
      const status = await js(`(() => {
        const dialog = document.querySelector('[role="dialog"]');
        if (!dialog) return 'missing-dialog';
        const clean = (item) => item.textContent.replace(/\\s+/g, ' ').trim();
        const target = [...dialog.querySelectorAll('button')].find((item) => clean(item) === ${JSON.stringify(label)});
        if (!target) return 'missing-button';
        if (target.disabled) return 'disabled-button';
        target.click();
        return 'clicked';
      })()`);
      if (status !== 'clicked') throw new Error(`Bouton dialogue « ${label} » : ${status}`);
    };
    const setField = async (selector, value) => {
      const status = await js(`(() => {
        const el = document.querySelector(${JSON.stringify(selector)});
        if (!el) return 'missing';
        const setter = Object.getOwnPropertyDescriptor(HTMLInputElement.prototype, 'value').set;
        setter.call(el, ${JSON.stringify(String(value))});
        el.dispatchEvent(new Event('input', { bubbles: true }));
        el.dispatchEvent(new Event('change', { bubbles: true }));
        return 'ok';
      })()`);
      if (status !== 'ok') throw new Error(`Champ introuvable : ${selector}`);
    };
    const readState = () => JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    const readCallLog = () => {
      if (!fs.existsSync(callLog)) return [];
      return fs.readFileSync(callLog, 'utf8').split(/\r?\n/).filter(Boolean).map((line) => JSON.parse(line));
    };
    const scrollToHeading = async (text) => {
      const ok = await js(`(() => {
        const heading = [...document.querySelectorAll('h2, h3')].find((el) => el.textContent.includes(${JSON.stringify(text)}));
        const target = heading?.closest('section') || heading;
        if (!target) return false;
        const top = target.getBoundingClientRect().top + window.scrollY - 98;
        window.scrollTo({ top: Math.max(0, top), behavior: 'instant' });
        return true;
      })()`);
      if (!ok) throw new Error(`Titre introuvable : ${text}`);
      await sleep(220);
    };
    const scrollToSubheading = async (text) => {
      const ok = await js(`(() => {
        const heading = [...document.querySelectorAll('h3')].find((el) => el.textContent.includes(${JSON.stringify(text)}));
        if (!heading) return false;
        heading.scrollIntoView({ block: 'center' });
        return true;
      })()`);
      if (!ok) throw new Error(`Sous-titre introuvable : ${text}`);
      await sleep(220);
    };
    const capture = async (name) => {
      if (!shotsDir) return;
      await js(`new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(() => resolve(true))))`);
      win.webContents.invalidate();
      await sleep(280);
      const image = await win.webContents.capturePage();
      const file = path.join(shotsDir, name);
      fs.writeFileSync(file, image.toPNG());
      result.shots.push(file);
    };

    await waitCheck('panneau Magnitude chargé', async () => {
      const text = await panelText();
      return text.includes('Moteur local Magnitude') && text.includes('CLI') && text.includes('installée');
    });
    await scrollToHeading('Moteur local Magnitude');
    const initialBadge = await badgeText();
    checks.badgeAbsent = initialBadge === 'Moteur Magnitude absent';
    check(checks.badgeAbsent, `Badge initial inattendu : ${initialBadge || '(vide)'}`);
    const initialText = await panelText();
    checks.engineAbsentShown = !initialText.includes('Charger le modèle');
    check(checks.engineAbsentShown, 'Les modèles sont listés alors que le moteur est absent.');
    await capture('01-magnitude-absent.png');

    await clickPanelButton('Démarrer le moteur');
    await waitCheck('moteur prêt', async () => (await badgeText()) === 'Moteur Magnitude prêt', 20000);
    await waitCheck('modèle listé', async () => {
      const text = await panelText();
      return text.includes(MODEL_ID) && text.includes('Charger le modèle') && text.includes('Unloaded');
    });
    checks.startedBadgeReady = true;
    checks.modelListed = true;
    const selectedOption = await js(`document.querySelector('#magnitude-model-select')?.value || ''`);
    checks.selectedModelId = selectedOption === MODEL_ID;
    check(checks.selectedModelId, `Sélection initiale inattendue : ${selectedOption || '(vide)'}`);
    const callsAfterStart = readCallLog();
    checks.fakeServeLaunched = callsAfterStart.some((args) => args.length === 1 && args[0] === 'serve');
    check(checks.fakeServeLaunched, 'La CLI factice n’a pas reçu la commande serve seule.');
    const httpLogText = fs.existsSync(httpLog) ? fs.readFileSync(httpLog, 'utf8') : '';
    checks.fakeServerReached = httpLogText.includes('GET /health 200') && httpLogText.includes('GET /inference/v1/models 200');
    check(checks.fakeServerReached, 'Le faux serveur Magnitude n’a pas reçu les requêtes attendues.');

    await clickPanelButton('Charger le modèle');
    await waitCheck('modèle chargé', async () => {
      const state = readState();
      const text = await panelText();
      return state.loadedModel === MODEL_ID && text.includes(`Chargé(s) : ${MODEL_ID}`) && text.includes('Ready');
    });
    checks.modelLoaded = readState().loadedModel === MODEL_ID;
    check(checks.modelLoaded, 'Le modèle n’est pas chargé après le clic.');
    const loadCalls = readCallLog().filter((args) => args[0] === 'models' && args[1] === 'load');
    checks.modelLoadCommand = loadCalls.some((args) => args[2] === MODEL_ID);
    check(checks.modelLoadCommand, 'La commande models load n’a pas été reçue par la CLI factice.');
    await scrollToHeading('Moteur local Magnitude');
    await capture('02-magnitude-ready-loaded.png');

    await setField('#magnitude-context', '48k');
    await clickPanelButton('Régler');
    await waitCheck('contexte réglé avec le modelId', () =>
      readCallLog().some((args) => JSON.stringify(args) === JSON.stringify(['models', 'context', MODEL_ID, '48k', '--json'])),
    );
    checks.contextCommand = readCallLog().some((args) => JSON.stringify(args) === JSON.stringify(['models', 'context', MODEL_ID, '48k', '--json']));
    check(checks.contextCommand, 'La commande models context n’a pas reçu le modelId réel.');

    await setField('#magnitude-drafter', 'none');
    await clickPanelButton('Appliquer');
    await waitCheck('drafter réglé avec le modelId', () =>
      readCallLog().some((args) => JSON.stringify(args) === JSON.stringify(['models', 'drafter', MODEL_ID, 'none', '--json'])),
    );
    checks.drafterCommand = readCallLog().some((args) => JSON.stringify(args) === JSON.stringify(['models', 'drafter', MODEL_ID, 'none', '--json']));
    check(checks.drafterCommand, 'La commande models drafter n’a pas reçu le modelId réel.');

    await clickPanelButton('Supprimer');
    await waitCheck('confirmation de suppression', () =>
      js(`(() => {
        const dialog = document.querySelector('[role="dialog"]');
        const text = dialog?.innerText || '';
        return text.includes('Supprimer ce modèle Magnitude ?') && text.includes(${JSON.stringify(MODEL_ID)}) && text.includes('irréversible');
      })()`),
    );
    checks.deleteConfirmationShown = true;
    await capture('03-magnitude-confirm-delete.png');
    await clickDialogButton('Annuler');
    await waitCheck('dialogue supprimé annulé', () => js(`!document.querySelector('[role="dialog"]')`));
    checks.cancelKeptModel = readState().models.some((row) => row.id === MODEL_ID) && (await panelText()).includes(MODEL_ID);
    check(checks.cancelKeptModel, 'Annuler a supprimé le modèle.');
    check(
      !readCallLog().some((args) => args[0] === 'models' && args[1] === 'rm'),
      'La CLI a reçu models rm malgré l’annulation.',
    );

    await clickPanelButton('Supprimer');
    await waitCheck('seconde confirmation de suppression', () =>
      js(`Boolean(document.querySelector('[role="dialog"]'))`),
    );
    await clickDialogButton('Supprimer');
    await waitCheck('modèle supprimé', async () => {
      const state = readState();
      const text = await panelText();
      return state.models.length === 0 && text.includes('Aucun modèle installé');
    });
    checks.deleteConfirmed = readState().models.length === 0;
    check(checks.deleteConfirmed, 'Le modèle n’est pas supprimé après confirmation.');
    const rmCalls = readCallLog().filter((args) => args[0] === 'models' && args[1] === 'rm');
    checks.deleteCommand = rmCalls.length === 1 && rmCalls[0][2] === MODEL_ID;
    check(checks.deleteCommand, 'La commande models rm attendue n’a pas été reçue une seule fois.');

    await scrollToSubheading('Journal et diagnostic du moteur');
    await clickPanelButton('Copier le diagnostic');
    await waitCheck('toast diagnostic copié', () =>
      js(`document.body.innerText.includes('Diagnostic Magnitude copié dans le presse-papiers.')`),
    );
    const copied = String((await clipboard.readText()) || '');
    checks.copyToastShown = true;
    checks.diagnosticCopied = copied.includes('Diagnostic NEXUS-01 · Moteur local Magnitude')
      && copied.includes('CLI installée : oui')
      && copied.includes('Moteur prêt : oui')
      && copied.includes(`URL : ${magnitudBase}`)
      && copied.includes('magnitude ready on 127.0.0.1:');
    check(checks.diagnosticCopied, `Diagnostic copié incomplet : ${copied.slice(0, 160)}`);
    result.copiedLength = copied.length;
    await capture('04-magnitude-diagnostic.png');

    const detailsState = await js(`(() => {
      const details = [...document.querySelectorAll('details')].find((el) =>
        el.querySelector('summary')?.textContent.includes('Contrôle avancé mémoire, GPU et diagnostics'));
      if (!details) return 'missing';
      if (!details.open) details.querySelector('summary').click();
      return details.open ? 'open' : 'closed';
    })()`);
    if (detailsState !== 'open') throw new Error(`Détails mémoire/GPU : ${detailsState}`);
    await setField('#magnitude-ram-max', '44G');
    await setField('#magnitude-ram-reserve', '8G');
    await setField('#magnitude-vram-max', '16GiB');
    await setField('#magnitude-vram-reserve', '2G');
    await setField('#magnitude-memory-device', '1');
    await clickPanelButton('Appliquer mémoire');
    await waitCheck('limites mémoire appliquées', async () => {
      const state = readState();
      const text = await panelText();
      return state.memory.mode === 'custom'
        && state.memory.limits.host?.maxBytes === 47244640256
        && state.memory.limits.host?.reserveBytes === 8589934592
        && state.memory.limits.vram?.maxBytes === 17179869184
        && state.memory.limits.vram?.reserveBytes === 2147483648
        && state.memory.limits.vram?.device === '1'
        && text.includes('"mode": "custom"')
        && text.includes('"maxBytes": 47244640256');
    });
    const expectedMemory = ['memory', 'set', '--ram-max', '44G', '--ram-reserve', '8G', '--vram-max', '16GiB', '--vram-reserve', '2G', '--device', '1', '--json'];
    checks.memorySetCommand = readCallLog().some((args) => JSON.stringify(args) === JSON.stringify(expectedMemory));
    check(checks.memorySetCommand, 'La commande memory set complète n’a pas été reçue par la CLI factice.');

    await setField('#magnitude-device-selection', '1 2');
    await clickPanelButton('Appliquer la sélection GPU');
    await waitCheck('sélection GPU appliquée', async () => {
      const state = readState();
      const text = await panelText();
      return state.devices.mode === 'custom'
        && state.devices.devices.filter((row) => row.active).length === 2
        && text.includes('GPU test 2');
    });
    const expectedDevices = ['devices', 'set', '1', '2', '--json'];
    checks.devicesSetCommand = readCallLog().some((args) => JSON.stringify(args) === JSON.stringify(expectedDevices));
    check(checks.devicesSetCommand, 'La commande devices set 1 2 n’a pas été reçue par la CLI factice.');
    await scrollToSubheading('Recommandations, mémoire et GPU');
    await capture('05-magnitude-memory-gpu.png');

    await waitPanelButtonEnabled('Réinitialiser mémoire');
    await clickPanelButton('Réinitialiser mémoire');
    await waitCheck('mémoire réinitialisée en mode automatique', async () => {
      const state = readState();
      const text = await panelText();
      return state.memory.mode === 'automatic'
        && state.memory.limits.host === undefined
        && state.memory.limits.vram === undefined
        && text.includes('"mode": "automatic"');
    });
    checks.memoryResetCommand = readCallLog().some((args) => JSON.stringify(args) === JSON.stringify(['memory', 'reset', '--json']));
    check(checks.memoryResetCommand, 'La commande memory reset --json n’a pas été reçue par la CLI factice.');
    await scrollToSubheading('Recommandations, mémoire et GPU');
    await capture('08-magnitude-memory-reset.png');

    await scrollToSubheading('Mises à jour Magnitude');
    await waitPanelButtonEnabled('Épingler la version');
    await clickPanelButton('Épingler la version');
    await waitCheck('version épinglée', async () => {
      const settings = store.getSettings();
      const text = await panelText();
      return settings.magnitudePinnedVersion === '1.2.3' && text.includes('Désépingler 1.2.3');
    });
    checks.pinCommand = readCallLog().filter((args) => args[0] === 'update' && args[1] === 'pin').length === 1;
    check(checks.pinCommand, 'La commande update pin n’a pas été reçue par la CLI factice.');
    await scrollToSubheading('Mises à jour Magnitude');
    await capture('06-magnitude-pinned.png');

    await waitPanelButtonEnabled('Désépingler 1.2.3');
    await clickPanelButton('Désépingler 1.2.3');
    await waitCheck('version désépinglée', async () => {
      const settings = store.getSettings();
      const text = await panelText();
      return settings.magnitudePinnedVersion === ''
        && text.includes('Épingler la version')
        && !text.includes('Désépingler 1.2.3');
    });
    checks.unpinCommand = readCallLog().filter((args) => args[0] === 'update' && args[1] === 'unpin').length === 1;
    check(checks.unpinCommand, 'La commande update unpin n’a pas été reçue par la CLI factice.');
    await scrollToSubheading('Mises à jour Magnitude');
    await capture('07-magnitude-unpinned.png');

    checks.consoleErrors = consoleErrors.length === 0;
    check(checks.consoleErrors, `Erreurs console : ${JSON.stringify(consoleErrors)}`);
    result.ok = result.errors.length === 0;
    await finish(result, result.ok ? 0 : 1);
  } catch (err) {
    result.errors.push(err && err.message ? err.message : String(err));
    result.ok = false;
    await finish(result, 1);
  }
});
