const { ipcMain, dialog, shell } = require('electron');
const { toPublicError } = require('./errors.cjs');
const { log } = require('./logger.cjs');
const store = require('./store.cjs');
const memory = require('./memory.cjs');
const core = require('./core.cjs');
const ai = require('./ai.cjs');
const { settingsPatch, assertUrl, assertApiKey } = require('./validate.cjs');

function register({ app, openLog, exportData, importData }) {
  const handle = (channel, fn) => {
    ipcMain.handle(channel, async (_event, payload) => {
      try {
        return { ok: true, data: await fn(payload) };
      } catch (err) {
        log.warn(`IPC ${channel} en echec`, { code: err?.code, message: err?.message });
        return { ok: false, error: toPublicError(err) };
      }
    });
  };

  handle('app:info', () => ({
    version: app.getVersion(),
    platform: process.platform,
    electron: process.versions.electron,
    chrome: process.versions.chrome,
    node: process.versions.node,
    dataFile: store.dbFile(),
    logFile: log.path(),
  }));

  handle('app:open-log', () => {
    openLog();
    return true;
  });

  handle('app:export', () => exportData());

  handle('data:wipe', () => store.wipe());

  handle('data:import', () => importData());

  handle('data:backups', () => store.listBackups());

  handle('data:restore-backup', (payload) => store.restoreBackup(payload?.file));

  const memoryStatus = () => memory.status(store.getSettings(), app.getPath('documents'));
  handle('memory:status', () => memoryStatus());
  handle('memory:install', () => memory.installObsidian());
  handle('memory:choose', async () => {
    const picked = await dialog.showOpenDialog({
      title: 'Choisir le dossier du vault Obsidian',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (picked.canceled || !picked.filePaths[0]) return { canceled: true };
    const vault = memory.ensureVault(picked.filePaths[0], app.getPath('documents'));
    store.saveSettings({ obsidianEnabled: true, obsidianVault: vault, obsidianPrompted: true });
    return { canceled: false, ...memoryStatus() };
  });
  handle('memory:enable', (payload) => {
    const vault = memory.ensureVault(payload?.vault, app.getPath('documents'));
    store.saveSettings({ obsidianEnabled: true, obsidianVault: vault, obsidianPrompted: true });
    return memoryStatus();
  });
  handle('memory:disable', () => {
    store.saveSettings({ obsidianEnabled: false, obsidianPrompted: true });
    return memoryStatus();
  });
  handle('memory:open', async () => {
    const vault = memory.ensureVault(store.getSettings().obsidianVault, app.getPath('documents'));
    await shell.openPath(vault);
    return { ok: true, vault };
  });

  handle('app:log-error', (payload) => {
    const message = typeof payload?.message === 'string' ? payload.message.slice(0, 500) : 'Erreur inconnue';
    const stack = typeof payload?.stack === 'string' ? payload.stack.slice(0, 4000) : '';
    log.error('Erreur interface', { message, stack });
    return true;
  });

  handle('stats:get', () => store.stats());

  handle('settings:get', () => store.redactedSettings());

  handle('settings:clear-key', () => store.clearApiKey());

  handle('settings:save', (payload) => {
    const patch = settingsPatch(payload || {});
    if (payload?.onboardingDone !== undefined) patch.onboardingDone = Boolean(payload.onboardingDone);
    return store.saveSettings(patch);
  });

  handle('settings:test', async (payload) => {
    const current = store.getSettings();
    const baseUrl = assertUrl(payload?.baseUrl ? String(payload.baseUrl) : current.baseUrl);
    const apiKey = payload?.apiKey ? assertApiKey(String(payload.apiKey)) : current.apiKey;
    if (!apiKey) {
      return { models: [], warning: 'Aucune clé API à tester.' };
    }
    const models = await ai.listModels({
      baseUrl,
      apiKey,
      timeoutMs: 15000,
    });
    return { models };
  });

  handle('setup:complete', (payload) => {
    const patch = settingsPatch(payload?.settings || {});
    patch.onboardingDone = true;
    store.saveSettings(patch);
    const created = [];
    for (const preset of Array.isArray(payload?.models) ? payload.models : []) {
      try {
        created.push(store.createModel(preset));
      } catch (err) {
        log.warn('Modèle ignoré pendant la configuration', {
          name: preset?.name,
          message: err?.message,
        });
      }
    }
    return { settings: store.redactedSettings(), models: created };
  });

  handle('models:list', () => store.listModels());
  handle('models:create', (payload) => store.createModel(payload || {}));
  handle('models:update', (payload) => {
    const { id, ...patch } = payload || {};
    return store.updateModel(id, patch);
  });
  handle('models:delete', (payload) => store.deleteModel(payload?.id));

  // Ces deux canaux envoient le texte au fur et a mesure sur 'stream:delta'.
  const handleStream = (channel, fn) => {
    ipcMain.handle(channel, async (event, payload) => {
      const emit = (delta) => {
        if (!event.sender.isDestroyed()) event.sender.send('stream:delta', delta);
      };
      try {
        return { ok: true, data: await fn(payload || {}, emit) };
      } catch (err) {
        log.warn(`IPC ${channel} en echec`, { code: err?.code, message: err?.message });
        return { ok: false, error: toPublicError(err) };
      }
    });
  };

  handle('run:cancel', (payload) => core.cancelRun(payload?.runId));

  handle('tasks:list', () => store.listTasks(20));
  handleStream('tasks:run', (payload, emit) => core.runTask(store, payload, { onDelta: emit }));

  handle('chat:list', () => store.listChat(200));
  handleStream('chat:send', (payload, emit) => core.runChat(store, payload, { onDelta: emit }));
  handle('chat:clear', () => {
    store.clearChat();
    return { ok: true };
  });

  handle('evolve:run', () => core.evolve(store));
}

module.exports = { register };
