const { app, BrowserWindow, Menu, dialog, safeStorage, screen, session, shell, Notification } = require('electron');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const { init: initLog, log } = require('./logger.cjs');
const { AppError } = require('./errors.cjs');
const store = require('./store.cjs');
const { restoreBounds, createBoundsSaver, attachRenderDiagnostics } = require('./window-lifecycle.cjs');
const saveBounds = createBoundsSaver(store);
const memory = require('./memory.cjs'); const memoryBank = require('./memory-bank.cjs');
const ipc = require('./ipc.cjs');
const { createTelegramService } = require('./ipc-telegram.cjs');
const { createTelegramAutoSync } = require('./telegram-auto.cjs');
const { createApproval } = require('./approval.cjs');
const { createNotifier } = require('./notifications.cjs');
const { createAutoBackup } = require('./auto-backup.cjs');
const { createHealth } = require('./health.cjs');
const { createUpdater } = require('./updater.cjs');
const { createToolbox } = require('./tools.cjs'); const packAuto = require('./pack-auto.cjs');
const { createRequests } = require('./requests.cjs');
const { createMagnitude, isMagnitudeEndpoint } = require('./magnitude.cjs');
const { createSculta } = require('./sculta.cjs');
const { createAgent } = require('./agent.cjs');
const { createAutonomy } = require('./autonomy.cjs');
const scheduler = require('./scheduler.cjs');
const evolution = require('./evolution.cjs');
const { createEvolutionSettingApplier } = require('./evolution-effects.cjs');
const modelPresets = require('./model-presets.cjs');
const artifacts = require('./artifacts.cjs');
const {
  applyResponseSecurity,
  hardenSession,
  hardenNavigation,
  hardenWebContents,
  allowMicrophoneSession,
} = require('./window-security.cjs');
const { createCapture } = require('./capture.cjs');
const { startLocalTestProvider } = require('./test-provider.cjs');
const { createSelfTests } = require('./main-selftest.cjs');

const APP_ID = 'com.nexus01.agent';
const isSmoke = process.argv.includes('--smoke-test');
const isWipeTest = process.argv.includes('--wipe-test');
const captureArg = process.argv.find((arg) => arg.startsWith('--capture='));
const captureDir = captureArg ? path.resolve(captureArg.slice('--capture='.length)) : '';
const isCapture = Boolean(captureDir);
const devArg = process.argv.find((arg) => arg.startsWith('--dev-url='));
const devUrl = devArg ? devArg.slice('--dev-url='.length) : '';

let mainWindow = null;
let smokeDir = '';
let runtime = null;
let backgroundPaused = false;
let scheduleBusy = false;
const runtimeTimers = [];

app.enableSandbox();
app.on('web-contents-created', (_event, contents) => {
  hardenWebContents(contents);
});

function broadcast(channel, payload) {
  for (const win of BrowserWindow.getAllWindows()) {
    if (!win.isDestroyed() && !win.webContents.isDestroyed()) {
      win.webContents.send(channel, payload);
    }
  }
}

// Les tests ne doivent pas toucher aux donnees reelles de l'utilisateur.
if (isSmoke || isCapture || isWipeTest) {
  smokeDir = path.join(os.tmpdir(), `nexus-temp-${process.pid}`);
  app.setPath('userData', smokeDir);
}

async function cryptoBridge() {
  let available = false;
  try {
    available = await safeStorage.isAsyncEncryptionAvailable();
  } catch {
    available = false;
  }
  if (!available) {
    log.warn('safeStorage indisponible : les données ne seront pas enregistrées en clair sur disque.');
    return { encrypt: null, decrypt: null };
  }
  return {
    encrypt: async (value) => (await safeStorage.encryptStringAsync(value)).toString('base64'),
    decrypt: async (value) => {
      const out = await safeStorage.decryptStringAsync(Buffer.from(value, 'base64'));
      if (typeof out === 'string') return out;
      return { result: out?.result ?? '', shouldReEncrypt: out?.shouldReEncrypt === true };
    },
  };
}

function capturePages(win) {
  const capture = createCapture({
    captureDir,
    store,
    startLocalTestProvider,
    cleanupSmoke,
    exit: (code) => app.exit(code),
  });
  return capture.capturePages(win);
}

function cleanupSmoke() {
  if (!smokeDir) return;
  try {
    fs.rmSync(smokeDir, { recursive: true, force: true });
  } catch {
    /* dossier temporaire deja supprime */
  }
}

const { runWipeTest, runSmoke } = createSelfTests({ app, store, cleanupSmoke });

function buildMenu() {
  const template = [
    {
      label: 'Fichier',
      submenu: [
        {
          label: 'Exporter les données…',
          click: async () => {
            try {
              await exportData();
            } catch (err) {
              log.warn('Export depuis le menu en echec', { message: err?.message });
              dialog.showErrorBox(
                'NEXUS-01',
                `L’export a échoué.\n${err?.message || 'Erreur inconnue.'}`,
              );
            }
          },
        },
        {
          label: 'Ouvrir le dossier du journal',
          click: () => openLog(),
        },
        { type: 'separator' },
        { role: 'quit', label: 'Quitter' },
      ],
    },
    {
      label: 'Édition',
      submenu: [
        { role: 'undo', label: 'Annuler' },
        { role: 'redo', label: 'Rétablir' },
        { type: 'separator' },
        { role: 'cut', label: 'Couper' },
        { role: 'copy', label: 'Copier' },
        { role: 'paste', label: 'Coller' },
        { role: 'selectAll', label: 'Tout sélectionner' },
      ],
    },
    {
      label: 'Affichage',
      submenu: [
        { role: 'reload', label: 'Recharger' },
        { role: 'resetZoom', label: 'Taille normale' },
        { role: 'zoomIn', label: 'Agrandir' },
        { role: 'zoomOut', label: 'Réduire' },
        { type: 'separator' },
        { role: 'togglefullscreen', label: 'Plein écran' },
        ...(devUrl ? [{ role: 'toggleDevTools', label: 'Outils de développement' }] : []),
      ],
    },
    {
      label: 'Aide',
      submenu: [
        {
          label: 'À propos de NEXUS-01',
          click: () => {
            dialog.showMessageBox({
              type: 'info',
              title: 'NEXUS-01',
              message: `NEXUS-01 ${app.getVersion()}`,
              detail:
                'Agent IA multi-modèles pour Windows.\n' +
                'Les réponses viennent de votre fournisseur compatible OpenAI.\n' +
                'Les données restent sur cet ordinateur.',
              buttons: ['Fermer'],
            });
          },
        },
        {
          label: 'Ouvrir le journal',
          click: () => openLog(),
        },
      ],
    },
  ];
  Menu.setApplicationMenu(Menu.buildFromTemplate(template));
}

function openLog() {
  const file = log.path();
  if (file && fs.existsSync(file)) shell.showItemInFolder(file);
}

async function exportData() {
  const target = await dialog.showSaveDialog({
    title: 'Exporter les données NEXUS-01',
    defaultPath: path.join(app.getPath('documents'), `nexus-01-export-${Date.now()}.json`),
    filters: [{ name: 'JSON', extensions: ['json'] }],
  });
  if (target.canceled || !target.filePath) return { canceled: true };
  const result = await store.writeExport(target.filePath);
  log.info('Export des données', { file: target.filePath, encrypted: result.encrypted });
  return { file: target.filePath };
}

async function importData() {
  const picked = await dialog.showOpenDialog({
    title: 'Restaurer une sauvegarde NEXUS-01',
    properties: ['openFile'],
    filters: [{ name: 'Sauvegarde JSON', extensions: ['json'] }],
  });
  if (picked.canceled || !picked.filePaths[0]) return { canceled: true };
  const file = picked.filePaths[0];
  if (fs.statSync(file).size > 50 * 1024 * 1024) {
    throw new AppError('BACKUP_TOO_LARGE', 'Fichier trop volumineux (50 Mo maximum).');
  }
  let raw;
  try {
    raw = JSON.parse(fs.readFileSync(file, 'utf8'));
  } catch {
    throw new AppError('BACKUP_INVALID', 'Ce fichier n’est pas un JSON valide.');
  }
  const result = await store.restore(raw);
  log.info('Restauration des données', { file, ...result });
  return { file, ...result };
}

function createWindow() {
  const bounds = restoreBounds(store, screen);
  const win = new BrowserWindow({
    ...bounds,
    minWidth: 980,
    minHeight: 700,
    show: false,
    backgroundColor: '#05070d',
    title: 'NEXUS-01',
    autoHideMenuBar: false,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
      webSecurity: true,
      webviewTag: false,
      allowRunningInsecureContent: false,
      nodeIntegrationInWorker: false,
      nodeIntegrationInSubFrames: false,
      safeDialogs: true,
      spellcheck: false,
      backgroundThrottling: false,
      devTools: Boolean(devUrl),
    },
  });

  hardenNavigation(win, shell);
  attachRenderDiagnostics(win, { app, dialog, log });
  if (store.windowBounds()?.maximized) win.maximize();
  win.once('ready-to-show', () => {
    if (!isSmoke && !isWipeTest) win.show();
  });
  win.on('resize', () => saveBounds(win));
  win.on('move', () => saveBounds(win));
  win.on('closed', () => {
    mainWindow = null;
  });

  if (devUrl) {
    win.loadURL(devUrl);
  } else {
    win.loadFile(path.join(__dirname, '..', 'dist', 'index.html'));
  }

  mainWindow = win;
  return win;
}

const gotLock = app.requestSingleInstanceLock();
if (!gotLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    if (mainWindow) {
      if (mainWindow.isMinimized()) mainWindow.restore();
      mainWindow.focus();
    }
  });

  app.setAppUserModelId(APP_ID);

  process.on('uncaughtException', (err) => {
    log.error('Exception non gérée', { message: err?.message, stack: err?.stack });
  });
  process.on('unhandledRejection', (err) => {
    log.error('Promesse rejetée', { message: err?.message });
  });

  let quitFlushStarted = false;
  app.on('before-quit', (event) => {
    if (quitFlushStarted) return;
    quitFlushStarted = true;
    event.preventDefault();
    for (const timer of runtimeTimers) clearInterval(timer);
    try {
      runtime?.telegramAuto?.stop();
    } catch {
      // Planificateur Telegram déjà arrêté.
    }
    try {
      runtime?.toolbox?.close();
    } catch {
      // Navigateur déjà fermé.
    }
    try {
      // Seul le processus Magnitude lancé par NEXUS-01 est arrêté ici.
      runtime?.magnitude?.stopOwnedSync();
    } catch {
      // Moteur déjà arrêté ou externe.
    }
    const pending = [
      Promise.resolve(store.flush()).catch((err) => {
        log.warn('Écriture des données avant fermeture impossible', { message: err?.message });
      }),
      Promise.resolve(memory.flush()).catch((err) => {
        log.warn('Écriture des notes avant fermeture impossible', { message: err?.message });
      }),
      Promise.resolve(memoryBank.flush()).catch((err) => log.warn('Mémoire apprenante non écrite avant fermeture', { message: err?.message })),
    ];
    Promise.all(pending).finally(() => app.quit());
  });

  app.whenReady().then(async () => {
    const startupDir = app.getPath('userData');
    const bridge = await cryptoBridge();
    const artifactsState = await artifacts.init({
      dir: startupDir,
      encrypt: bridge.encrypt,
      decrypt: bridge.decrypt,
    });
    initLog(startupDir);
    if (!artifactsState.ok) {
      log.warn('Chiffrement des artefacts de travail indisponible.', { reason: artifactsState.reason });
    }
    store.setStatusListener((status) => broadcast('storage:status', status));
    memory.setWriteErrorListener((error) => broadcast('memory:write-error', error));
    const opened = await store.init({
      dir: startupDir,
      encrypt: bridge.encrypt,
      decrypt: bridge.decrypt,
    });
    if (opened.status === 'locked') {
      const encrypted = opened.reason === 'decrypt';
      const choice = dialog.showMessageBoxSync({
        type: 'warning',
        title: 'NEXUS-01',
        message: encrypted
          ? 'Vos données sont illisibles sur ce compte Windows'
          : 'Votre fichier de données est illisible',
        detail: encrypted
          ? `Le fichier est chiffré pour un autre compte Windows. Il n'a pas été modifié.\n\nOuvrez NEXUS-01 avec le compte qui a créé ces données.\n\nSi vous démarrez une base vide, une copie du fichier est gardée dans le même dossier.`
          : `Le fichier de données n'a pas pu être lu. Il n'a pas été modifié.\n\nSi vous démarrez une base vide, une copie du fichier est gardée dans le même dossier.`,
        buttons: ['Quitter', 'Démarrer avec une base vide'],
        defaultId: 0,
        cancelId: 0,
        noLink: true,
      });
      if (choice !== 1) {
        app.quit();
        return;
      }
      let reset;
      try {
        reset = await store.resetLocked();
      } catch (err) {
        dialog.showErrorBox(
          'NEXUS-01',
          `Impossible de garder une copie du fichier. L'application va se fermer.\n${err?.message || ''}`,
        );
        app.quit();
        return;
      }
      log.warn('Base vide creee, ancien fichier sauvegarde.', { backup: reset.backup });
      try {
        const rotated = await artifacts.init({
          dir: startupDir,
          encrypt: bridge.encrypt,
          decrypt: bridge.decrypt,
          rotate: true,
        });
        if (rotated.ok) log.info('Nouvelle clé de chiffrement des artefacts créée.');
      } catch (err) {
        log.warn('Nouvelle clé des artefacts impossible', { message: err?.message });
      }
      dialog.showMessageBoxSync({
        type: 'info',
        title: 'NEXUS-01',
        message: 'Base vide créée',
        detail: `Le fichier précédent est conservé ici :\n${reset.backup}\n\nVous pouvez restaurer cette copie depuis l’assistant ou dans Paramètres.`,
        buttons: ['Continuer'],
        noLink: true,
      });
    }
    try {
      const migrated = await artifacts.migrate(startupDir);
      if (migrated.changed > 0) log.info('Anciens artefacts de travail chiffrés', migrated);
    } catch (err) {
      log.warn('Migration des artefacts de travail impossible', { message: err?.message });
    }
    // Le document peut demander le micro ; la permission n’est accordée que si la dictée locale est activée.
    applyResponseSecurity(session.defaultSession, { devUrl, allowMicrophone: true });
    hardenSession(session.defaultSession);
    allowMicrophoneSession(session.defaultSession, {
      allowMicrophone: () => store.getSettings().voiceSttEnabled === true,
    });
    app.on('web-contents-created', (_event, contents) => {
      contents.on('will-attach-webview', (event) => event.preventDefault());
    });
    const dataDir = path.dirname(store.dbFile());
    try { const synced = packAuto.syncAll(dataDir); if (synced.imported.length > 0 || synced.errors.length > 0) log.info('Packs synchronisés automatiquement', { imported: synced.imported.length, aliases: synced.aliases.length, errors: synced.errors.length }); } catch (err) { log.warn('Synchronisation automatique des packs impossible', { message: err?.message }); }
    const telegram = createTelegramService({ dataDir, store, app });
    const approval = createApproval();
    approval.setHandler(async (request) => {
      broadcast('approval:request', request);
      return undefined;
    });
    const notifier = createNotifier({ dataDir, broadcast, Notification });
    const autoBackup = createAutoBackup({
      dataDir,
      getSettings: store.getSettings,
      notify: notifier.notify,
      flush: () => store.flush(),
      getBrainDir: () => {
        const current = store.getSettings();
        return current.obsidianEnabled && current.obsidianVault ? current.obsidianVault : '';
      },
      log,
    });
    let lastBudgetAlertKey = '';
    const onBudget = (entry) => {
      const alerts = Array.isArray(entry?.usage?.alerts) ? entry.usage.alerts : [];
      const key = alerts.map((row) => `${row.kind}:${row.level}`).join('|');
      if (!key) {
        lastBudgetAlertKey = '';
        return;
      }
      if (key === lastBudgetAlertKey) return;
      lastBudgetAlertKey = key;
      notifier.notify({
        title: 'NEXUS-01 : alerte budget',
        body: alerts.map((row) => row.message).join(' '),
        level: alerts.some((row) => row.level === 'exceeded') ? 'error' : 'warning',
        source: 'budget',
        settings: store.getSettings(),
      });
    };
    const health = createHealth({
      dataDir,
      getSettings: store.getSettings,
      listModels: () => store.listModels(),
      appVersion: () => app.getVersion(),
      BrowserWindow,
    });
    const updater = createUpdater({
      app,
      log,
      broadcast,
      onBeforeInstall: () => store.flush(),
    });
    const sculta = createSculta({ dataDir });
    const toolbox = createToolbox({
      dataDir,
      getSettings: store.getSettings,
      approval,
      BrowserWindow,
      baseDir: app.getPath('documents'),
      sculta,
    });
    const requests = createRequests({ dataDir, onBudget });
    const magnitude = createMagnitude({ dataDir });
    const agent = createAgent({
      dataDir,
      toolbox,
      requests,
      store,
      approval,
      baseDir: app.getPath('documents'),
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
    runtime = { toolbox, agent, autonomy, approval, notifier, dataDir, magnitude, sculta, autoBackup, health, updater };
    // Arrete tout ce qui ecrit en fond avant une restauration complete.
    const pauseBackground = async () => {
      backgroundPaused = true;
      try {
        autonomy.cancel();
      } catch {
        // Autonomie deja arretee.
      }
      if (typeof agent.cancelAll === 'function') agent.cancelAll();
      if (typeof autonomy.waitForIdle === 'function') await autonomy.waitForIdle();
      if (typeof agent.waitForIdle === 'function') await agent.waitForIdle();
      if (typeof telegram?.waitForIdle === 'function') await telegram.waitForIdle();
      if (typeof runtime?.telegramAuto?.waitForIdle === 'function') {
        await runtime.telegramAuto.waitForIdle();
      }
      if (typeof autoBackup.waitForIdle === 'function') await autoBackup.waitForIdle();
      const started = Date.now();
      while (scheduleBusy && Date.now() - started < 5000) {
        await new Promise((resolve) => setTimeout(resolve, 20));
      }
    };
    const resumeBackground = () => {
      backgroundPaused = false;
    };
    const syncModels = async () => {
      if (backgroundPaused) return null;
      const settings = store.getSettings();
      const provider = modelPresets.providerFor(settings);
      if (!settings.baseUrl || (!settings.apiKey && settings.allowNoKey !== true)) {
        const status = {
          at: new Date().toISOString(),
          status: 'no_key',
          provider,
          total: 0,
          added: 0,
          skipped: 0,
          error: '',
          addedNames: [],
        };
        store.setModelSync(status);
        broadcast('models:synced', status);
        return null;
      }
      try {
        const result = await modelPresets.syncAll(store, settings);
        const status = {
          at: new Date().toISOString(),
          status: result.status,
          provider: result.provider,
          total: result.total,
          added: result.created.length,
          skipped: result.skipped.length,
          error: result.error || '',
          addedNames: result.created.slice(0, 12).map((row) => row.api_model || row.name || ''),
        };
        store.setModelSync(status);
        broadcast('models:synced', status);
        if (result.created.length > 0) {
          log.info('Modèles ajoutés automatiquement', {
            count: result.created.length,
            provider: result.provider,
          });
        } else if (result.status === 'error') {
          log.warn('Synchronisation des modèles sans réponse', {
            provider: result.provider,
            error: result.error,
          });
        }
        return result;
      } catch (err) {
        const status = {
          at: new Date().toISOString(),
          status: 'error',
          provider,
          total: 0,
          added: 0,
          skipped: 0,
          error: String(err?.message || 'Le fournisseur n’a pas répondu.').slice(0, 200),
          addedNames: [],
        };
        try {
          store.setModelSync(status);
          broadcast('models:synced', status);
        } catch {
          // Statut non enregistré : le journal garde la trace.
        }
        log.warn('Synchronisation des modèles ignorée', { message: err?.message });
        return null;
      }
    };
    const services = {
      dataDir,
      toolbox,
      agent,
      autonomy,
      approval,
      notifier,
      requests,
      magnitude,
      sculta,
      pauseBackground,
      resumeBackground,
      syncModels,
      autoBackup,
      health,
      updater,
      telegram,
      reloadStore: async () => {
        await store.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
        await artifacts.init({ dir: dataDir, encrypt: bridge.encrypt, decrypt: bridge.decrypt });
      },
    };
    agent.markInterrupted();
    autonomy.markInterrupted();
    ipc.register({
      app,
      openLog,
      exportData,
      importData,
      services,
      devUrl,
    });
    if (!isSmoke && !isCapture && !isWipeTest) {
      const modelSyncTimer = setInterval(() => { void syncModels(); }, 900000);
      runtimeTimers.push(modelSyncTimer);
      void syncModels();
      const tickSchedules = async () => {
        if (backgroundPaused || scheduleBusy) return;
        scheduleBusy = true;
        try {
          await scheduler.tick(dataDir, new Date(), async (task) => {
            const settings = store.getSettings();
            const autonomous = Boolean(task.autonomous && settings.autonomyMode);
            return agent.run({
              prompt: `Tâche planifiée : ${task.title}\n\n${task.prompt}`,
              model: task.model || undefined,
              autonomy: autonomous,
              allowDangerous: Boolean(settings.autonomyAllowDangerous),
              kind: 'scheduled',
            });
          });
        } catch (err) {
          log.warn('Tâches planifiées en échec', { message: err?.message });
        } finally {
          scheduleBusy = false;
        }
      };
      const scheduleTimer = setInterval(() => { void tickSchedules(); }, 30000);
      runtimeTimers.push(scheduleTimer);
      const autoBackupTimer = setInterval(() => { void autoBackup.tick(); }, 900000);
      runtimeTimers.push(autoBackupTimer);
      runtimeTimers.push(setTimeout(() => { void autoBackup.tick(); }, 45000));
      runtimeTimers.push(setTimeout(() => { void tickSchedules(); }, 6000));
      const telegramAuto = createTelegramAutoSync({
        service: telegram,
        isPaused: () => backgroundPaused,
        log,
      });
      telegramAuto.start();
      runtime.telegramAuto = telegramAuto;
      const initSettings = store.getSettings();
      const usesMagnitude = isMagnitudeEndpoint(initSettings.baseUrl)
        || (Array.isArray(initSettings.providers) && initSettings.providers.some((row) => row && row.enabled !== false && isMagnitudeEndpoint(row.baseUrl)));
      if (initSettings.magnitudeAutoStart !== false && usesMagnitude) {
        void magnitude.ensureServe(initSettings).then((result) => {
          if (!result.ready) log.warn('Moteur Magnitude indisponible au démarrage', { error: result.error || '' });
        }).catch((err) => log.warn('Cycle de vie Magnitude en échec', { message: err?.message }));
      }
      const applyEvolutionSetting = createEvolutionSettingApplier({
        dataDir,
        store,
        toolbox,
        magnitude,
        syncModels,
        evolution,
        log,
        isMagnitudeEndpoint,
      });
      const runEvolution = async () => {
        if (backgroundPaused) return;
        const settings = store.getSettings();
        if (!settings.evolutionEnabled) return;
        try {
          await evolution.scan(dataDir, settings, {}, {
            applySetting: applyEvolutionSetting,
          });
        } catch (err) {
          log.warn('Auto-évolution ignorée', { message: err?.message });
        }
      };
      const evolutionTimer = setInterval(() => { void runEvolution(); }, 3600000);
      runtimeTimers.push(evolutionTimer);
      runtimeTimers.push(setTimeout(() => { void runEvolution(); }, 15000));
    }
    if (!isSmoke && !isCapture) buildMenu();

    const win = createWindow();
    if (!isSmoke && !isCapture && !isWipeTest) updater.start();
    if (isCapture) {
      try {
        await capturePages(win);
      } catch (err) {
        log.error('Capture des captures en échec', { message: err?.message });
        cleanupSmoke();
        app.exit(1);
      }
    }
    if (isSmoke) await runSmoke(win);
    if (isWipeTest) await runWipeTest(win);
  });

  app.on('window-all-closed', () => {
    app.quit();
  });
}
