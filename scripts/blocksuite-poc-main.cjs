/**
 * Fenêtre Electron isolée pour la vérification du POC BlockSuite.
 * Utilise un dossier temporaire, le preload réel et la CSP de production.
 * Piloté par scripts/verify-blocksuite-poc.cjs (Playwright).
 */
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { app, BrowserWindow, session } = require('electron');

const ROOT = path.resolve(__dirname, '..');
const store = require('../electron/store.cjs');
const artifacts = require('../electron/artifacts.cjs');
const ipc = require('../electron/ipc.cjs');
const { createApproval } = require('../electron/approval.cjs');
const { createNotifier } = require('../electron/notifications.cjs');
const { createToolbox } = require('../electron/tools.cjs');
const { createRequests } = require('../electron/requests.cjs');
const { createAgent } = require('../electron/agent.cjs');
const { createAutonomy } = require('../electron/autonomy.cjs');
const docIndex = require('../electron/doc-index.cjs');
const { applyResponseSecurity, hardenWebContents } = require('../electron/window-security.cjs');
const { createRealCrypto } = require('./e2e-crypto.cjs');

const baseDir = fs.mkdtempSync(path.join(os.tmpdir(), 'nexus-blocksuite-poc-'));
const userDataDir = path.join(baseDir, 'user-data');
const dataDir = path.join(baseDir, 'data');
const allowedRoot = path.join(baseDir, 'root');
for (const dir of [userDataDir, dataDir, allowedRoot]) fs.mkdirSync(dir, { recursive: true });
app.setPath('userData', userDataDir);

const { encrypt, decrypt } = createRealCrypto('blocksuite-poc');
let win = null;
let toolbox = null;

function broadcast(channel, payload) {
  for (const item of BrowserWindow.getAllWindows()) {
    if (!item.isDestroyed() && !item.webContents.isDestroyed()) item.webContents.send(channel, payload);
  }
}

function cleanup() {
  try {
    if (typeof docIndex.closeAll === 'function') docIndex.closeAll();
  } catch {
    /* index déjà fermé */
  }
  try {
    if (toolbox) toolbox.close();
  } catch {
    /* navigateur déjà fermé */
  }
  try {
    if (win && !win.isDestroyed()) win.destroy();
  } catch {
    /* fenêtre déjà fermée */
  }
  try {
    fs.rmSync(baseDir, { recursive: true, force: true });
  } catch {
    /* nettoyage au mieux */
  }
}

app.whenReady().then(async () => {
  try {
    await store.init({ dir: dataDir, encrypt, decrypt });
    const artifactsState = await artifacts.init({ dir: dataDir, encrypt, decrypt });
    if (!artifactsState.ok) throw new Error('Chiffrement des artefacts indisponible.');
    store.saveSettings({
      baseUrl: 'http://127.0.0.1:9/v1',
      apiKey: 'cle-poc',
      autoJudge: false,
      maxParallel: 1,
      timeoutMs: 10000,
      expertMode: false,
      obsidianEnabled: false,
      obsidianVault: path.join(baseDir, 'brain'),
      obsidianPrompted: true,
      onboardingDone: true,
      allowedRoot,
      webEnabled: false,
      browserEnabled: false,
      shellEnabled: false,
      notifyDesktop: false,
      agentMaxSteps: 4,
      autonomyMode: false,
      autonomyAllowDangerous: false,
      evolutionEnabled: true,
      weeklyBudgetUsd: 0,
      monthlyBudgetUsd: 0,
      providers: [],
    });
    const approval = createApproval();
    approval.setHandler(async () => undefined);
    const notifier = createNotifier({ dataDir, broadcast, sendDesktop: () => false });
    toolbox = createToolbox({ dataDir, getSettings: store.getSettings, approval, BrowserWindow, baseDir: allowedRoot });
    const requests = createRequests({ dataDir });
    const agent = createAgent({
      dataDir,
      toolbox,
      requests,
      store,
      approval,
      baseDir: allowedRoot,
      notify: notifier.notify,
      onEvent: (event) => broadcast('agent:event', event),
    });
    const autonomy = createAutonomy({
      dataDir,
      agent,
      getSettings: store.getSettings,
      notify: notifier.notify,
      onEvent: (event) => broadcast('agent:event', event),
    });
    agent.markInterrupted();
    autonomy.markInterrupted();
    ipc.register({
      app,
      openLog: async () => true,
      exportData: async () => ({ canceled: true }),
      importData: async () => ({ canceled: true }),
      services: {
        dataDir,
        toolbox,
        agent,
        autonomy,
        approval,
        notifier,
        requests,
        reloadStore: async () => {
          await store.init({ dir: dataDir, encrypt, decrypt });
          await artifacts.init({ dir: dataDir, encrypt, decrypt });
        },
      },
    });
    applyResponseSecurity(session.defaultSession, {});
    global.__pocRequests = [];
    session.defaultSession.webRequest.onCompleted({ urls: ['file://*/*'] }, (details) => {
      if (details.url.includes('BlockSuiteEditorPoc')) {
        global.__pocRequests.push({ url: details.url, at: Date.now() });
      }
    });
    win = new BrowserWindow({
      show: false,
      width: 1366,
      height: 920,
      backgroundColor: '#05070d',
      webPreferences: {
        preload: path.join(ROOT, 'electron', 'preload.cjs'),
        contextIsolation: true,
        nodeIntegration: false,
        sandbox: true,
        spellcheck: false,
        backgroundThrottling: false,
      },
    });
    hardenWebContents(win.webContents);
    await win.loadFile(path.join(ROOT, 'dist', 'index.html'), { hash: '/agent' });
  } catch (error) {
    process.stderr.write(`POC_MAIN_ERROR ${error && error.stack ? error.stack : error}\n`);
    app.exit(1);
  }
});

app.on('window-all-closed', () => app.quit());
app.on('before-quit', cleanup);
