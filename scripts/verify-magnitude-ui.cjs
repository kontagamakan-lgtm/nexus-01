/**
 * Vérification réelle d'interface Electron du panneau « Moteur local Magnitude ».
 * Une fausse CLI Node lance un faux serveur Magnitude local sur 127.0.0.1.
 * Le parcours vérifie le badge absent puis prêt, le chargement d'un modèle,
 * la confirmation de suppression (annulation puis validation) et la copie
 * réelle du diagnostic dans le presse-papiers. Aucun appel externe.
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
const logFile = process.env.FAKE_MAGNITUDE_LOG || '';
const stateFile = process.env.FAKE_MAGNITUDE_STATE || '';
const serverLog = process.env.FAKE_MAGNITUDE_SERVER_LOG || '';
const port = Number(process.env.MAGNITUDE_PORT || process.env.FAKE_MAGNITUDE_PORT || 10100);
if (logFile) fs.appendFileSync(logFile, JSON.stringify(args) + '\\n');
function logHttp(line) {
  if (serverLog) fs.appendFileSync(serverLog, line + '\\n');
}
function readState() {
  try {
    const value = JSON.parse(fs.readFileSync(stateFile, 'utf8'));
    if (value && Array.isArray(value.models)) return value;
  } catch {
    /* état initial */
  }
  return { models: [{ id: 'qwen2.5-7b-instruct', size: '4.7 Go' }], loadedModel: '' };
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
      '  Version         1.2.3',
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
      out(state.models.map((row) => ({
        id: row.id,
        size: row.size || '4.7 Go',
        status: state.loadedModel === row.id ? 'loaded' : 'ready',
        loaded: state.loadedModel === row.id,
      })));
      process.exit(0);
    }
    if (args[1] === 'load') {
      const id = args[2];
      if (!state.models.some((row) => row.id === id)) fail('modèle absent : ' + id);
      state.loadedModel = id;
      writeState(state);
      out({ ok: true, model: id });
      process.exit(0);
    }
    if (args[1] === 'rm') {
      const id = args[2];
      const before = state.models.length;
      state.models = state.models.filter((row) => row.id !== id);
      if (state.models.length === before) fail('modèle absent : ' + id);
      if (state.loadedModel === id) state.loadedModel = '';
      writeState(state);
      out({ ok: true, removed: id });
      process.exit(0);
    }
    if (args[1] === 'show') {
      out({ id: args[2], size_gb: 4.7, speed: '35 tok/s', placement: 'GPU VRAM' });
      process.exit(0);
    }
    if (args[1] === 'recommend') {
      out({ models: state.models.map((row) => row.id) });
      process.exit(0);
    }
    out({ ok: true, args });
    process.exit(0);
  }
  if (args[0] === 'hardware') { out({ hardware: {} }); process.exit(0); }
  if (args[0] === 'memory') { out({ mode: 'automatic', limits: {}, pools: [] }); process.exit(0); }
  if (args[0] === 'devices') { out({ mode: 'automatic', devices: [] }); process.exit(0); }
  if (args[0] === 'hf') { out({ logged_in: false, user: null }); process.exit(0); }
  if (args[0] === 'update') { process.stdout.write('Magnitude is up to date.\\n'); process.exit(0); }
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
    fs.writeFileSync(stateFile, JSON.stringify({ models: [{ id: MODEL_ID, size: '4.7 Go' }], loadedModel: '' }, null, 2));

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
      const status = await js(`(() => {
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
      if (status !== 'clicked') throw new Error(`Bouton panneau « ${label} » : ${status}`);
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
    await waitCheck('modèle listé', async () => (await panelText()).includes(MODEL_ID) && (await panelText()).includes('Charger le modèle'));
    checks.startedBadgeReady = true;
    checks.modelListed = true;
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
      return state.loadedModel === MODEL_ID && text.includes(`Chargé(s) : ${MODEL_ID}`);
    });
    checks.modelLoaded = readState().loadedModel === MODEL_ID;
    check(checks.modelLoaded, 'Le modèle n’est pas chargé après le clic.');
    const loadCalls = readCallLog().filter((args) => args[0] === 'models' && args[1] === 'load');
    checks.modelLoadCommand = loadCalls.some((args) => args[2] === MODEL_ID);
    check(checks.modelLoadCommand, 'La commande models load n’a pas été reçue par la CLI factice.');
    await scrollToHeading('Moteur local Magnitude');
    await capture('02-magnitude-ready-loaded.png');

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
