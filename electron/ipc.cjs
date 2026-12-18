const path = require('node:path');
const { ipcMain, dialog, shell } = require('electron');
const { AppError, toPublicError, ValidationError } = require('./errors.cjs');
const { isTrustedIpcFrame } = require('./ipc-guard.cjs');
const { log } = require('./logger.cjs');
const store = require('./store.cjs');
const memory = require('./memory.cjs');
const core = require('./core.cjs');
const ai = require('./ai.cjs');
const { settingsPatch, assertUrl, assertApiKey, BRAIN_LIMIT } = require('./validate.cjs');
const projectMemory = require('./project-memory.cjs');
const vault = require('./vault.cjs');
const docIndex = require('./doc-index.cjs');
const ocr = require('./ocr.cjs');
const proposals = require('./proposals.cjs');
const backup = require('./backup.cjs');
const traces = require('./traces.cjs');
const audit = require('./audit.cjs');
const metrics = require('./metrics.cjs');
const evolution = require('./evolution.cjs');
const scheduler = require('./scheduler.cjs');
const budget = require('./budget.cjs');
const { routeStatus } = require('./requests.cjs');
const { safePreview } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');

function register({ app, openLog, exportData, importData, services = {}, devUrl = '' }) {
  const dataDir = services.dataDir || path.dirname(store.dbFile());
  const toolbox = services.toolbox;
  const frameOptions = { devUrl: typeof devUrl === 'string' ? devUrl : '' };
  const denied = () => ({
    ok: false,
    error: toPublicError(new AppError('IPC_FORBIDDEN', 'Canal IPC refusé.')),
  });
  const trusted = (event, channel) => {
    if (isTrustedIpcFrame(event, frameOptions)) return true;
    log.warn(`IPC ${channel} refusé : fenêtre non autorisée.`);
    return false;
  };
  const handle = (channel, fn) => {
    ipcMain.handle(channel, async (event, payload) => {
      if (!trusted(event, channel)) return denied();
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

  handle('data:wipe', async (payload) => {
    const removeBackups = payload?.removeBackups === true;
    docIndex.closeAll();
    if (typeof services.agent?.cancelAll === 'function') services.agent.cancelAll();
    await store.flush();
    const result = await store.wipe({ removeBackups });
    try {
      // Cle neuve apres l'effacement : aucun ancien artefact ne reste lisible.
      await artifacts.rotate(dataDir);
    } catch (err) {
      log.warn('Nouvelle clé des artefacts impossible', { message: err?.message });
    }
    return result;
  });

  handle('data:import', () => importData());

  handle('data:backups', () => store.listBackups());

  handle('data:restore-backup', (payload) => store.restoreBackup(payload?.file));
  handle('storage:status', () => store.storageStatus());
  handle('storage:retry', () => store.retryWrite());

  const memoryStatus = () => memory.status(store.getSettings(), app.getPath('documents'));
  const prepareAndSaveBrain = async (vault, limitOverride) => {
    const settings = store.getSettings();
    const limitMb = limitOverride ?? settings.brainLimitMb;
    const prepared = await memory.prepareBrain(vault, app.getPath('documents'), limitMb);
    store.saveSettings({
      obsidianEnabled: true,
      obsidianVault: prepared.vault,
      brainLimitMb: prepared.limitMb,
      obsidianPrompted: true,
    });
    return prepared;
  };
  handle('memory:status', () => memoryStatus());
  handle('memory:install', () => memory.installObsidian());
  handle('memory:pick-folder', async () => {
    const picked = await dialog.showOpenDialog({
      title: 'Choisir le dossier du cerveau',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (picked.canceled || !picked.filePaths[0]) return { canceled: true };
    return { canceled: false, vault: picked.filePaths[0] };
  });
  handle('memory:choose', async () => {
    const picked = await dialog.showOpenDialog({
      title: 'Choisir le dossier du cerveau',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (picked.canceled || !picked.filePaths[0]) return { canceled: true };
    const prepared = await prepareAndSaveBrain(picked.filePaths[0]);
    return { canceled: false, ...(await memoryStatus()), vault: prepared.vault };
  });
  handle('memory:enable', async (payload) => {
    const settings = store.getSettings();
    await prepareAndSaveBrain(payload?.vault || settings.obsidianVault || '', settings.brainLimitMb);
    return memoryStatus();
  });
  handle('memory:set-limit', async (payload) => {
    if (payload?.limitMb === undefined) {
      throw new ValidationError('La taille du cerveau est obligatoire.');
    }
    const patch = settingsPatch({ brainLimitMb: payload?.limitMb });
    const settings = store.getSettings();
    if (settings.obsidianEnabled && settings.obsidianVault) {
      await prepareAndSaveBrain(settings.obsidianVault, patch.brainLimitMb);
    } else {
      store.saveSettings({ brainLimitMb: patch.brainLimitMb });
    }
    return memoryStatus();
  });
  handle('memory:disable', () => {
    store.saveSettings({ obsidianEnabled: false, obsidianPrompted: true });
    return memoryStatus();
  });
  handle('memory:open', async () => {
    const vault = await memory.ensureVault(
      store.getSettings().obsidianVault,
      app.getPath('documents'),
    );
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

  handle('setup:complete', async (payload) => {
    const rawSettings =
      payload?.settings && typeof payload.settings === 'object' ? payload.settings : {};
    const patch = settingsPatch(rawSettings);
    if (patch.obsidianEnabled) {
      const rawVault = typeof rawSettings.obsidianVault === 'string' ? rawSettings.obsidianVault.trim() : '';
      const prepared = await memory.prepareBrain(
        rawVault,
        app.getPath('documents'),
        patch.brainLimitMb ?? BRAIN_LIMIT.default,
      );
      patch.obsidianVault = prepared.vault;
      patch.brainLimitMb = prepared.limitMb;
      patch.obsidianPrompted = true;
    }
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
      if (!trusted(event, channel)) return denied();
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

  // Agent, approbations, autonomie et tâches planifiées.
  handle('agent:run', (payload) => services.agent.run({
    prompt: payload?.prompt,
    modelId: payload?.modelId || '',
    kind: 'agent',
  }));
  handle('agent:pause', (payload) => services.agent.pause(payload?.runId));
  handle('agent:resume', (payload) => services.agent.resume(payload?.runId));
  handle('agent:cancel', (payload) => services.agent.cancel(payload?.runId));
  handle('agent:runs', () => services.agent.listRuns(40));
  handle('agent:run-get', (payload) => services.agent.getRun(payload?.runId));
  handle('agent:pick-folder', async () => {
    const picked = await dialog.showOpenDialog({
      title: 'Choisir le dossier de travail autorisé',
      properties: ['openDirectory', 'createDirectory'],
    });
    if (picked.canceled || !picked.filePaths[0]) return { canceled: true };
    return { canceled: false, path: picked.filePaths[0] };
  });
  handle('approval:pending', () => services.approval.listPending());
  handle('approval:respond', (payload) => {
    const settled = services.approval.settle(payload?.id, Boolean(payload?.approved), payload?.reason || '');
    return { settled, id: payload?.id || '' };
  });
  handle('autonomy:status', () => services.autonomy.status());
  handle('autonomy:run', (payload) => services.autonomy.run({
    goal: payload?.goal,
    maxCycles: payload?.maxCycles,
    modelId: payload?.modelId || '',
  }));
  handle('autonomy:resume', () => services.autonomy.resume());
  handle('autonomy:pause', () => services.autonomy.pause());
  handle('autonomy:cancel', () => services.autonomy.cancel());

  handle('schedules:list', () => scheduler.list(dataDir));
  handle('schedules:create', (payload) => scheduler.create(dataDir, payload || {}));
  handle('schedules:update', (payload) => {
    const { id, ...patch } = payload || {};
    return scheduler.update(dataDir, id, patch);
  });
  handle('schedules:delete', (payload) => scheduler.remove(dataDir, payload?.id));
  handle('schedules:toggle', (payload) => scheduler.toggle(dataDir, payload?.id, payload?.enabled));

  // Mémoire projet avec provenance.
  handle('project-memory:list', () => projectMemory.list(dataDir));
  handle('project-memory:add', (payload) => projectMemory.add(dataDir, payload || {}));
  handle('project-memory:update', (payload) => {
    const { id, ...patch } = payload || {};
    return projectMemory.update(dataDir, id, patch);
  });
  handle('project-memory:delete', (payload) => projectMemory.remove(dataDir, payload?.id));

  // Coffre d'identifiants.
  handle('vault:status', () => vault.status(dataDir));
  handle('vault:create', (payload) => vault.create(dataDir, payload?.password));
  handle('vault:unlock', (payload) => vault.unlock(dataDir, payload?.password));
  handle('vault:lock', () => vault.lock(dataDir));
  handle('vault:list', () => vault.list(dataDir));
  handle('vault:add', (payload) => vault.addEntry(dataDir, payload || {}));
  handle('vault:update', (payload) => {
    const { id, ...patch } = payload || {};
    return vault.updateEntry(dataDir, id, patch);
  });
  handle('vault:delete', (payload) => vault.deleteEntry(dataDir, payload?.id));
  handle('vault:reveal', (payload) => vault.getEntry(dataDir, payload?.id, { reveal: true }));
  handle('vault:totp', (payload) => vault.totp(dataDir, payload?.id));
  handle('vault:generate', (payload) => ({ password: vault.generatePassword({ length: payload?.length || 20 }) }));
  handle('vault:backup', () => vault.backup(dataDir));
  handle('vault:audit', () => vault.auditLog(dataDir, 100));

  // Documents, index et OCR.
  handle('documents:stats', () => docIndex.stats(dataDir));
  handle('documents:build', (payload) => docIndex.build(dataDir, store.getSettings(), payload?.path || '.'));
  handle('documents:search', (payload) => docIndex.search(dataDir, payload?.query, { limit: payload?.limit || 6 }));
  handle('documents:ocr-status', () => ocr.status());
  handle('documents:ocr', (payload) => toolbox.execute('ocr_image', { path: payload?.path }, { runId: 'manual-ocr', settings: store.getSettings() }));

  // Propositions à approuver.
  handle('proposals:list', () => proposals.list(dataDir, 100));
  handle('proposals:create', (payload) => proposals.create(dataDir, payload || {}));
  handle('proposals:reject', (payload) => proposals.reject(dataDir, payload?.id, payload?.reason));
  handle('proposals:approve', (payload) => proposals.approve(dataDir, payload?.id, async (proposal) => {
    const settings = store.getSettings();
    const action = proposal.action || {};
    if (action.type === 'note') {
      const saved = await memory.rememberKnowledge(settings, {
        title: action.title,
        body: action.body,
        tags: ['proposition'],
        source: 'proposition approuvee',
      });
      if (!saved?.written) throw new ValidationError('Écriture de la note impossible (cerveau plein ou désactivé).');
      return { summary: `Note enregistrée : ${saved.path}`, path: saved.path };
    }
    if (action.type === 'file_write') {
      const result = await toolbox.execute('fs_write_text', { path: action.path, content: action.content }, {
        runId: `prop-${proposal.id}`,
        settings,
        preApproved: true,
      });
      return { summary: `Fichier écrit : ${result.path}`, ...result };
    }
    if (action.type === 'shell') {
      if (!settings.shellEnabled) throw new ValidationError('Le shell est désactivé dans les réglages.');
      const result = await toolbox.execute('shell_run', {
        command: action.command,
        cwd: action.cwd || '.',
        timeoutSeconds: action.timeoutSeconds || 30,
      }, { runId: `prop-${proposal.id}`, settings, preApproved: true });
      return {
        summary: `Commande exécutée (code ${result.exitCode}).`,
        exitCode: result.exitCode,
        timedOut: result.timedOut,
        stdout: String(result.stdout || '').slice(0, 800),
        stderr: String(result.stderr || '').slice(0, 400),
      };
    }
    throw new ValidationError('Action de proposition inconnue.');
  }));

  // Sauvegarde complète et test de restauration.
  const brainDirOf = () => {
    const settings = store.getSettings();
    return settings.obsidianEnabled && settings.obsidianVault ? settings.obsidianVault : '';
  };
  handle('backups:list', () => backup.list(dataDir));
  handle('backups:create', () => backup.create(dataDir, { brainDir: brainDirOf() }));
  handle('backups:drill', (payload) => backup.drill(dataDir, payload?.name));
  handle('backups:restore', async (payload) => {
    docIndex.closeAll();
    // 1. Arrete le planning, l'autonomie et les executions actives.
    if (typeof services.pauseBackground === 'function') {
      await services.pauseBackground();
    } else {
      if (typeof services.autonomy?.cancel === 'function') services.autonomy.cancel();
      if (typeof services.agent?.cancelAll === 'function') services.agent.cancelAll();
      if (typeof services.autonomy?.waitForIdle === 'function') await services.autonomy.waitForIdle();
      if (typeof services.agent?.waitForIdle === 'function') await services.agent.waitForIdle();
    }
    try {
      // 2. Vide les ecritures en attente.
      await store.flush();
      // 3. Bloque toute nouvelle ecriture jusqu'au rechargement.
      store.beginRestore();
      const result = await backup.restore(dataDir, payload?.name, { brainDir: brainDirOf() });
      try {
        vault.lock(dataDir);
      } catch {
        // Coffre déjà verrouillé.
      }
      if (typeof services.reloadStore === 'function') await services.reloadStore();
      return result;
    } finally {
      store.endRestore();
      if (typeof services.resumeBackground === 'function') services.resumeBackground();
    }
  });

  // Traces, audit, rejeu et métriques.
  handle('traces:list', () => traces.list(dataDir, 100));
  handle('traces:get', (payload) => traces.get(dataDir, payload?.runId));
  handle('traces:replay', (payload) => traces.replay(dataDir, payload?.runId, payload?.execute ? {
    executeTool: async (name, args) => toolbox.execute(name, args, {
      runId: `replay-${String(payload?.runId || 'run').slice(0, 50)}`,
      settings: store.getSettings(),
    }),
  } : {}));
  handle('traces:audit', () => audit.listEvents(dataDir, 150));
  handle('traces:verify', () => ({ audit: audit.verify(dataDir), chain: traces.verifyAudit(dataDir) }));
  handle('metrics:list', () => ({
    records: metrics.list(dataDir, 60),
    summary: metrics.summary(dataDir),
    anomalies: metrics.anomalies(dataDir),
  }));

  // Auto-évolution limitée.
  handle('evolution:status', () => evolution.status(dataDir, store.getSettings()));
  handle('evolution:scan', () => evolution.scan(dataDir, store.getSettings()));
  handle('evolution:apply', (payload) => evolution.applyProposal(dataDir, store.getSettings(), payload?.id, {
    applySetting: async (key, value) => {
      store.saveSettings(settingsPatch({ [key]: value }));
    },
  }));
  handle('evolution:reject', (payload) => evolution.rejectProposal(dataDir, payload?.id));

  handle('notifications:list', () => services.notifier.list(100));
  handle('budget:summary', () => budget.summary(dataDir, store.getSettings()));
  handle('routes:status', () => routeStatus(store.getSettings()));
  handle('debug:safe-preview', (payload) => safePreview(payload));
}

module.exports = { register };
