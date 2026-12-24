const fs = require('node:fs');
const path = require('node:path');
const { ipcMain, dialog, shell, clipboard } = require('electron');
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
const affineEditor = require('./affine-editor.cjs');
const ocr = require('./ocr.cjs');
const proposals = require('./proposals.cjs');
const backup = require('./backup.cjs');
const traces = require('./traces.cjs');
const audit = require('./audit.cjs');
const metrics = require('./metrics.cjs');
const evolution = require('./evolution.cjs');
const { createEvolutionSettingApplier } = require('./evolution-effects.cjs');
const evals = require('./evals.cjs');
const skills = require('./skills.cjs');
const commands = require('./commands.cjs');
const snapshots = require('./snapshots.cjs');
const instructions = require('./instructions.cjs');
const hooks = require('./hooks.cjs');
const connections = require('./connections.cjs');
const scheduler = require('./scheduler.cjs');
const budget = require('./budget.cjs');
const { routeStatus } = require('./requests.cjs');
const { createMagnitude, isMagnitudeEndpoint, isLocalEndpoint: isMagnitudeLocal } = require('./magnitude.cjs');
const { createSculta, cleanScript } = require('./sculta.cjs');
const { createSnowShot } = require('./snow-shot.cjs');
const { createHex } = require('./hex.cjs');
const scultaLibrary = require('./sculta-library.cjs');
const { requiredRoot, resolveInside } = require('./paths.cjs');
const { safePreview } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');
const extensionAudit = require('./extension-audit.cjs');
const { registerAdvanced } = require('./ipc-ecc.cjs');
const { registerDecepticon } = require('./ipc-decepticon.cjs'); const { registerFreefall } = require('./ipc-freefall.cjs');
const { registerInfisical } = require('./ipc-infisical.cjs');
const { createTelegramService, registerTelegram } = require('./ipc-telegram.cjs');
const { registerTools } = require('./ipc-tools.cjs');
const { registerYtdlp } = require('./ipc-ytdlp.cjs');
const libraryPack = require('./library-pack.cjs');
const modelPresets = require('./model-presets.cjs');
const freeProviders = require('./free-providers.cjs');
const keyPool = require('./key-pool.cjs');
const { registerChatAttachment, chatAttachments } = require('./ipc-chat.cjs'); const { registerMemoryBank } = require('./ipc-memory-bank.cjs');
function register({ app, openLog, exportData, importData, services = {}, devUrl = '' }) {
  const dataDir = services.dataDir || path.dirname(store.dbFile());
  const toolbox = services.toolbox;
  const requests = services.requests || null;
  const magnitude = services.magnitude || createMagnitude({ dataDir });
  const sculta = services.sculta || createSculta({ dataDir });
  const snowShot = services.snowShot || createSnowShot({
    dataDir,
    getSettings: () => store.getSettings(),
    getMcp: () => services.mcp || toolbox?.mcp || null,
  });
  const hex = services.hex || createHex({
    dataDir,
    getSettings: () => store.getSettings(),
    appVersion: typeof app?.getVersion === 'function' ? app.getVersion() : '1.1.0',
  });
  const applyEvolutionSetting = createEvolutionSettingApplier({
    dataDir,
    store,
    toolbox,
    magnitude,
    evolution,
    evals,
    services,
    log,
    isMagnitudeEndpoint,
  });
  const syncEvalReports = applyEvolutionSetting.syncEvalReports;
  const maybeStartMagnitude = applyEvolutionSetting.maybeStartMagnitude;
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
    const canPause = typeof services.pauseBackground === 'function';
    if (canPause) {
      await services.pauseBackground();
    } else if (typeof services.agent?.cancelAll === 'function') {
      services.agent.cancelAll();
    }
    try {
      await store.flush();
      const result = await store.wipe({ removeBackups });
      try {
        // Cle neuve apres l'effacement : aucun ancien artefact ne reste lisible.
        await artifacts.rotate(dataDir);
      } catch (err) {
        log.warn('Nouvelle clé des artefacts impossible', { message: err?.message });
      }
      return result;
    } finally {
      if (canPause && typeof services.resumeBackground === 'function') services.resumeBackground();
    }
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
    const effectiveBase = patch.baseUrl !== undefined ? patch.baseUrl : store.getSettings().baseUrl;
    const effectiveProvider = freeProviders.providerForBaseUrl(effectiveBase);
    if (effectiveProvider) {
      patch.priceInputPerM = 0;
      patch.priceOutputPerM = 0;
      if (effectiveProvider.maxParallelHint) {
        const requested =
          patch.maxParallel !== undefined ? patch.maxParallel : store.getSettings().maxParallel;
        patch.maxParallel = freeProviders.clampParallelForBaseUrl(
          effectiveBase,
          requested,
          effectiveProvider.maxParallelHint,
        );
      }
    }
    if (payload?.onboardingDone !== undefined) patch.onboardingDone = Boolean(payload.onboardingDone);
    if (patch.mcpServers !== undefined) extensionAudit.assertMcp(dataDir, patch.mcpServers, 'save');
    const saved = store.saveSettings(patch);
    try {
      if (patch.auditHmacEnabled === true) audit.enableHmac(dataDir);
      else if (patch.auditHmacEnabled === false) audit.disableHmac(dataDir);
    } catch {
      // Signature HMAC non bloquante pour l’enregistrement des réglages.
    }
    if (patch.mcpServers !== undefined && typeof toolbox?.closeMcp === 'function') toolbox.closeMcp();
    syncEvalReports(patch);
    maybeStartMagnitude();
    if ((patch.baseUrl !== undefined || patch.apiKey !== undefined || patch.allowNoKey !== undefined) && typeof services.syncModels === 'function') {
      void services.syncModels();
    }
    return saved;
  });

  handle('settings:test', async (payload) => {
    const current = store.getSettings();
    const baseUrl = assertUrl(payload?.baseUrl ? String(payload.baseUrl) : current.baseUrl);
    const currentBase = String(current.baseUrl || '').trim().replace(/\/+$/, '');
    const allowNoKey = typeof payload?.allowNoKey === 'boolean'
      ? payload.allowNoKey === true
      : baseUrl === currentBase && current.allowNoKey === true;
    const apiKey = payload?.apiKey
      ? assertApiKey(String(payload.apiKey))
      : isMagnitudeEndpoint(baseUrl)
        ? magnitude.effectiveBaseKey(current, baseUrl)
        : baseUrl === currentBase
          ? current.apiKey
          : '';
    if (!apiKey && !allowNoKey) {
      return { models: [], warning: 'Aucune clé API à tester.' };
    }
    const models = await ai.listModels({
      baseUrl,
      apiKey: apiKey || '',
      timeoutMs: 15000,
    });
    const filtered = freeProviders.filterFreeModels(baseUrl, models);
    return { models: filtered, filtered: models.length - filtered.length };
  });

  handle('setup:complete', async (payload) => {
    const rawSettings =
      payload?.settings && typeof payload.settings === 'object' ? payload.settings : {};
    const patch = settingsPatch(rawSettings);
    const setupBase = patch.baseUrl !== undefined ? patch.baseUrl : store.getSettings().baseUrl;
    const setupProvider = freeProviders.providerForBaseUrl(setupBase);
    if (setupProvider) {
      patch.priceInputPerM = 0;
      patch.priceOutputPerM = 0;
      if (setupProvider.maxParallelHint) {
        const requested =
          patch.maxParallel !== undefined ? patch.maxParallel : store.getSettings().maxParallel;
        patch.maxParallel = freeProviders.clampParallelForBaseUrl(
          setupBase,
          requested,
          setupProvider.maxParallelHint,
        );
      }
    }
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
    if (patch.mcpServers !== undefined) extensionAudit.assertMcp(dataDir, patch.mcpServers, 'setup');
    patch.onboardingDone = true;
    store.saveSettings(patch);
    if (patch.mcpServers !== undefined && typeof toolbox?.closeMcp === 'function') toolbox.closeMcp();
    syncEvalReports(patch);
    maybeStartMagnitude();
    const created = [];
    for (const preset of Array.isArray(payload?.models) ? payload.models : []) {
      try {
        let row = store.createModel(preset);
        if (freeProviders.modelStatusForProvider(store.getSettings().baseUrl) === 'inactive' && row?.status !== 'inactive') {
          row = store.updateModel(row.id, { status: 'inactive' });
        }
        created.push(row);
      } catch (err) {
        log.warn('Modèle ignoré pendant la configuration', {
          name: preset?.name,
          message: err?.message,
        });
      }
    }
    if (typeof services.syncModels === 'function') void services.syncModels();
    return { settings: store.redactedSettings(), models: created };
  });

  handle('models:list', () => store.listModels());
  handle('models:create', (payload) => store.createModel(payload || {}));
  handle('models:update', (payload) => {
    const { id, ...patch } = payload || {};
    return store.updateModel(id, patch);
  });
  handle('models:delete', (payload) => store.deleteModel(payload?.id));
  handle('providers:catalog', () => freeProviders.publicCatalog());
  handle('models:add-trio', () => modelPresets.addTrio(store, store.getSettings()));
  handle('models:add-free', (payload) => modelPresets.addFree(store, store.getSettings(), {
    includeDeleted: payload?.includeDeleted === true,
  }));
  handle('models:sync', (payload) => modelPresets.syncAll(store, store.getSettings(), {
    includeDeleted: payload?.includeDeleted === true,
  }));
  handle('models:sync-status', () => store.getModelSync());
  handle('models:key-pools', () => keyPool.list(dataDir));
  handle('models:key-pool-get', (payload) => {
    const model = String(payload?.model || '').trim();
    if (!model) throw new ValidationError('Identifiant de modèle obligatoire.');
    return keyPool.summary(dataDir, model);
  });
  handle('models:key-pool-add', (payload) => {
    const model = String(payload?.model || '').trim();
    if (!model) throw new ValidationError('Identifiant de modèle obligatoire.');
    return keyPool.addKeys(dataDir, model, payload?.keys ?? payload?.apiKeys ?? '');
  });
  handle('models:key-pool-import', (payload) => {
    const model = String(payload?.model || '').trim();
    if (!model) throw new ValidationError('Identifiant de modèle obligatoire.');
    const settings = store.getSettings();
    return keyPool.importCurrent(dataDir, model, settings.apiKey || '');
  });
  handle('models:key-pool-next', (payload) => {
    const model = String(payload?.model || '').trim();
    if (!model) throw new ValidationError('Identifiant de modèle obligatoire.');
    return keyPool.next(dataDir, model);
  });
  handle('models:key-pool-reset', (payload) => {
    const model = String(payload?.model || '').trim();
    if (!model) throw new ValidationError('Identifiant de modèle obligatoire.');
    return keyPool.reset(dataDir, model, typeof payload?.id === 'string' ? payload.id : '');
  });
  handle('models:key-pool-remove', (payload) => {
    const model = String(payload?.model || '').trim();
    if (!model) throw new ValidationError('Identifiant de modèle obligatoire.');
    return keyPool.removeKey(dataDir, model, String(payload?.id || ''));
  });
  handle('models:key-pool-clear', (payload) => {
    const model = String(payload?.model || '').trim();
    if (!model) throw new ValidationError('Identifiant de modèle obligatoire.');
    return keyPool.clear(dataDir, model);
  });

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
  handleStream('tasks:run', (payload, emit) => core.runTask(store, payload, { onDelta: emit, requests, sculta: services.sculta || sculta, dataDir }));

  handle('chat:list', (payload) => store.listChat(200, payload?.conversationId)); handle('chat:conversations', () => store.listChatConversations());
  handleStream('chat:send', (payload, emit) => core.runChat(store, { ...(payload || {}), attachments: chatAttachments.resolve(payload?.attachmentIds) }, { onDelta: emit, requests, sculta: services.sculta || sculta, dataDir }));
  handle('chat:clear', (payload) => { store.clearChat(payload?.conversationId); return { ok: true }; }); handle('chat:archive', (payload) => store.archiveChat(payload?.conversationId)); handle('chat:unarchive', (payload) => store.unarchiveChat(payload?.conversationId));

  handle('evolve:run', () => core.evolve(store));

  // Agent, approbations, autonomie et tâches planifiées.
  handle('agent:run', (payload) => services.agent.run({
    prompt: payload?.prompt,
    modelId: payload?.modelId || '',
    profileId: payload?.profileId || '',
    taskProfile: payload?.taskProfile || '',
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
  handle('library:list', () => libraryPack.list(store.getSettings()));
  handle('library:install', () => libraryPack.install(dataDir, store.getSettings()));
  handle('documents:ocr-status', () => ocr.status());
  handle('documents:ocr', (payload) => toolbox.execute('ocr_image', { path: payload?.path }, { runId: 'manual-ocr', settings: store.getSettings() }));
  handle('documents:snow-shot-capture', (payload) => snowShot.capture({ target: payload?.target }));
  handle('documents:snow-shot-ocr', (payload) => snowShot.ocrImage({ path: payload?.path, kind: payload?.kind }));
  handle('affine-docs:list', () => affineEditor.list(dataDir));
  handle('affine-docs:get', (payload) => affineEditor.get(dataDir, payload?.id));
  handle('affine-docs:save', (payload) => affineEditor.save(dataDir, payload || {}));
  handle('affine-docs:delete', (payload) => affineEditor.remove(dataDir, payload?.id));

  // Hex (optionnel, externe) : lecture seule, imports humains et sorties bornées.
  handle('hex:status', () => hex.status());
  handle('hex:diagnostic', () => hex.diagnostic());
  handle('hex:list-meetings', () => hex.listMeetings());
  handle('hex:import-meeting', (payload) => hex.importMeeting({ id: payload?.id }));
  handle('hex:export-subtitles', (payload) => hex.exportSubtitles({ id: payload?.id, format: payload?.format }));
  handle('hex:transcribe', (payload) => hex.transcribe({ path: payload?.path }));
  handle('hex:save-transcript', (payload) => hex.saveTranscript({ name: payload?.name, text: payload?.text, kind: payload?.kind }));
  handle('hex:dictation-start', () => hex.dictationStart());
  handle('hex:dictation-stop', () => hex.dictationStopPrint());
  handle('hex:export-vocabulary', (payload) => hex.exportVocabulary(payload?.glossary !== undefined ? { glossary: payload.glossary } : {}));
  handle('hex:history-preview', (payload) => hex.previewHistory({
    since: payload?.since,
    until: payload?.until,
    app: payload?.app,
    limit: payload?.limit,
  }));
  handle('hex:history-import', (payload) => hex.importHistory({
    since: payload?.since,
    until: payload?.until,
    app: payload?.app,
    ids: payload?.ids,
  }));
  handle('hex:annotation-inspect', (payload) => hex.inspectAnnotation({ path: payload?.path }));
  handle('hex:annotation-import', (payload) => hex.importAnnotation({ path: payload?.path }));

  // Compétences Markdown versionnées, sans script exécutable.
  handle('skills:list', () => skills.list(dataDir));
  handle('skills:get', (payload) => skills.get(dataDir, payload?.id, { version: payload?.version }));
  handle('skills:create', (payload) => skills.create(dataDir, payload || {}));
  handle('skills:update', (payload) => skills.update(dataDir, payload?.id, payload || {}));
  handle('skills:archive', (payload) => skills.archive(dataDir, payload?.id));
  handle('skills:restore', (payload) => skills.restore(dataDir, payload?.id));
  handle('skills:restore-version', (payload) => skills.restoreVersion(dataDir, payload?.id, payload?.version));
  handle('skills:import-file', async () => {
    const picked = await dialog.showOpenDialog({
      title: 'Importer une compétence Markdown',
      properties: ['openFile'],
      filters: [{ name: 'Compétence Markdown', extensions: ['md', 'markdown', 'txt'] }],
    });
    if (picked.canceled || !picked.filePaths[0]) return { canceled: true };
    const stat = fs.statSync(picked.filePaths[0]);
    if (!stat.isFile() || stat.size > 1000000) throw new ValidationError('Fichier trop volumineux (1 Mo maximum).');
    const text = fs.readFileSync(picked.filePaths[0], 'utf8');
    const base = path.basename(picked.filePaths[0], path.extname(picked.filePaths[0]));
    const fallbackName = base.toLowerCase() === 'skill' ? path.basename(path.dirname(picked.filePaths[0])) : base;
    const skill = skills.importMarkdown(dataDir, text, { source: 'import', fallbackName });
    return { canceled: false, skill };
  });

  // Commandes utilisateur Markdown, sans droit supplémentaire.
  handle('commands:list', () => commands.list(dataDir));
  handle('commands:get', (payload) => commands.get(dataDir, payload?.id));
  handle('commands:create', (payload) => commands.create(dataDir, payload || {}));
  handle('commands:update', (payload) => commands.update(dataDir, payload?.id, payload || {}));
  handle('commands:archive', (payload) => commands.archive(dataDir, payload?.id));
  handle('commands:restore', (payload) => commands.restore(dataDir, payload?.id));
  handle('commands:restore-version', (payload) => commands.restoreVersion(dataDir, payload?.id, payload?.version));
  handle('commands:remove', (payload) => commands.remove(dataDir, payload?.id));
  handle('commands:import-file', async () => {
    const picked = await dialog.showOpenDialog({
      title: 'Importer une commande Markdown',
      properties: ['openFile'],
      filters: [{ name: 'Commande Markdown', extensions: ['md', 'markdown', 'txt'] }],
    });
    if (picked.canceled || !picked.filePaths[0]) return { canceled: true };
    const stat = fs.statSync(picked.filePaths[0]);
    if (!stat.isFile() || stat.size > 500000) throw new ValidationError('Fichier trop volumineux (500 Ko maximum).');
    const fallbackName = path.basename(picked.filePaths[0], path.extname(picked.filePaths[0]));
    const command = commands.importMarkdown(dataDir, fs.readFileSync(picked.filePaths[0], 'utf8'), { fallbackName });
    return { canceled: false, command };
  });

  // Instructions projet AGENTS.md : lecture seulement après confiance explicite.
  handle('instructions:status', () => instructions.status(dataDir, store.getSettings()));
  handle('instructions:trust', (payload) => instructions.trust(dataDir, payload?.root || store.getSettings().allowedRoot));
  handle('instructions:untrust', (payload) => instructions.untrust(dataDir, payload?.root || store.getSettings().allowedRoot));

  // Connexions nommées : profils de modèle sans identifiants stockés.
  handle('connections:list', () => connections.list(dataDir));
  handle('connections:create', (payload) => connections.create(dataDir, payload || {}, store.getSettings()));
  handle('connections:update', (payload) => connections.update(dataDir, payload?.id, payload || {}, store.getSettings()));
  handle('connections:remove', (payload) => connections.remove(dataDir, payload?.id));

  // Hooks utilisateur locaux, désactivés par défaut et jamais modifiables par l’agent.
  handle('hooks:list', () => hooks.list(dataDir));
  handle('hooks:create', (payload) => hooks.create(dataDir, payload || {}));
  handle('hooks:update', (payload) => hooks.update(dataDir, payload?.id, payload || {}));
  handle('hooks:remove', (payload) => hooks.remove(dataDir, payload?.id));
  handle('hooks:toggle', (payload) => hooks.toggle(dataDir, payload?.id, payload?.enabled));

  // Snapshots chiffrés du dossier autorisé, annulables par l’utilisateur.
  handle('snapshots:list', () => snapshots.list(dataDir));
  handle('snapshots:preview', (payload) => snapshots.preview(dataDir, payload?.id));
  handle('snapshots:restore', (payload) => snapshots.restore(dataDir, payload?.id, store.getSettings()));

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
  handle('backups:create', async () => {
    // Le fichier de donnees doit contenir les dernieres cles enregistrees avant la copie.
    await store.flush();
    return backup.create(dataDir, { brainDir: brainDirOf() });
  });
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
  handle('traces:export-jsonl', async (payload) => {
    const runId = String(payload?.runId || '').slice(0, 80);
    const text = traces.exportJsonl(dataDir, runId);
    const picked = await dialog.showSaveDialog({
      title: 'Exporter le flux JSONL de l’exécution',
      defaultPath: `${runId}.jsonl`,
      filters: [{ name: 'Flux JSONL', extensions: ['jsonl'] }],
    });
    if (picked.canceled || !picked.filePath) return { canceled: true, events: text.split('\n').filter(Boolean).length };
    fs.writeFileSync(picked.filePath, text, 'utf8');
    return { canceled: false, path: picked.filePath, events: text.split('\n').filter(Boolean).length };
  });
  handle('traces:audit', () => audit.listEvents(dataDir, 150));
  handle('traces:verify', () => ({ audit: audit.verify(dataDir), chain: traces.verifyAudit(dataDir) }));
  handle('metrics:list', () => ({
    records: metrics.list(dataDir, 60),
    summary: metrics.summary(dataDir),
    anomalies: metrics.anomalies(dataDir),
  }));

  // Auto-évolution : accès complet à tous les réglages, y compris sécurité, HITL, périmètre et HMAC.
  // Les effets en direct sont partagés avec le minuteur de main.cjs (evolution-effects.cjs).
  handle('evolution:status', () => evolution.status(dataDir, store.getSettings()));
  handle('evolution:scan', () => evolution.scan(dataDir, store.getSettings(), {}, {
    applySetting: applyEvolutionSetting,
  }));
  handle('evolution:apply', (payload) => evolution.applyProposal(dataDir, store.getSettings(), payload?.id, {
    applySetting: applyEvolutionSetting,
  }));
  handle('evolution:reject', (payload) => evolution.rejectProposal(dataDir, payload?.id));
  handle('evolution:rollback', (payload) => evolution.rollbackApplied(dataDir, store.getSettings(), payload?.id, {
    applySetting: applyEvolutionSetting,
  }));

  handle('notifications:list', () => services.notifier.list(100));
  handle('budget:summary', () => budget.summary(dataDir, store.getSettings()));
  handle('routes:status', () => routeStatus(store.getSettings(), {
    hasPool: (model) => keyPool.hasPool(dataDir, model),
  }));

  // Moteur local Magnitude : statut, cycle de vie, diagnostic et commandes CLI.
  handle('magnitude:status', (payload) => {
    let settings = store.getSettings();
    if (payload && typeof payload === 'object' && payload.baseUrl) {
      const baseUrl = assertUrl(String(payload.baseUrl));
      settings = {
        ...settings,
        baseUrl,
        magnitudeBaseUrl: baseUrl,
        magnitudeRemoteKey: payload.apiKey ? assertApiKey(String(payload.apiKey)) : settings.magnitudeRemoteKey,
      };
    }
    return magnitude.status(settings);
  });
  handle('magnitude:start', async () => {
    const action = await magnitude.ensureServe(store.getSettings());
    return { ...(await magnitude.status(store.getSettings())), action };
  });
  handle('magnitude:stop', async () => {
    const action = await magnitude.stopOwned();
    return { ...(await magnitude.status(store.getSettings())), action };
  });
  handle('magnitude:diagnostic', () => magnitude.diagnostic(store.getSettings()));
  handle('magnitude:copy-diagnostic', async () => {
    const report = await magnitude.diagnostic(store.getSettings());
    await clipboard.writeText(report.text);
    return { ok: true, length: report.text.length };
  });
  handle('magnitude:logs', () => magnitude.logs());
  handle('magnitude:save-remote', (payload) => {
    const raw = payload && typeof payload === 'object' ? payload : {};
    const remoteRaw = String(raw.baseUrl ?? store.getSettings().magnitudeBaseUrl ?? '').trim();
    const baseUrl = remoteRaw ? assertUrl(remoteRaw) : 'http://127.0.0.1:10100/inference/v1';
    const input = {
      magnitudeBaseUrl: baseUrl,
      magnitudeAutoStart: raw.autoStart !== false,
    };
    if (raw.apiKey !== undefined) input.magnitudeRemoteKey = String(raw.apiKey || '');
    if (raw.clearKey) {
      input.magnitudeRemoteKey = '';
      input.clearMagnitudeKey = true;
    }
    const patch = settingsPatch(input);
    if (raw.applyToPrimary !== false) {
      patch.baseUrl = baseUrl;
      const remoteMagnitude = !isMagnitudeLocal(baseUrl);
      const keyProvided = raw.apiKey !== undefined && String(raw.apiKey || '').trim();
      if (remoteMagnitude && !keyProvided && (raw.clearKey || !store.getSettings().magnitudeRemoteKey)) {
        // Évite d'envoyer par erreur l'ancienne clé cloud vers un serveur Magnitude distant sans clé réseau.
        patch.apiKey = 'magnitude-local';
      }
    }
    const saved = store.saveSettings(patch);
    maybeStartMagnitude();
    return saved;
  });
  handle('magnitude:parallel', () => {
    const active = store.listModels().filter((model) => model.status === 'active').length;
    return magnitude.recommendParallel(store.getSettings(), Math.max(1, active || 3));
  });
  handle('magnitude:hardware', () => magnitude.hardware());
  handle('magnitude:devices', () => magnitude.devicesList());
  handle('magnitude:device-set', (payload) => magnitude.devicesSet(payload && typeof payload === 'object' && 'selection' in payload ? payload.selection : payload));
  handle('magnitude:memory', () => magnitude.memoryShow());
  handle('magnitude:memory-set', (payload) => magnitude.memorySet(payload || {}));
  handle('magnitude:memory-reset', () => magnitude.memoryReset());
  handle('magnitude:models', () => magnitude.models());
  handle('magnitude:recommend', () => magnitude.recommendations());
  handle('magnitude:model-show', (payload) => magnitude.modelsShow(payload?.id));
  handle('magnitude:model-search', (payload) => magnitude.modelsSearch(payload?.query));
  handle('magnitude:model-pull', (payload) => magnitude.modelsPull(payload?.id));
  handle('magnitude:model-cancel', (payload) => magnitude.modelsCancel(payload?.id));
  handle('magnitude:model-load', (payload) => magnitude.modelsLoad(payload?.id));
  handle('magnitude:model-stop', (payload) => magnitude.modelsStop(payload?.id));
  handle('magnitude:model-remove', (payload) => magnitude.modelsRm(payload?.id));
  handle('magnitude:model-context', (payload) => magnitude.modelsContext(payload?.id, payload?.context ?? payload?.tokens));
  handle('magnitude:model-drafter', (payload) => magnitude.modelsDrafter(payload?.id, payload?.drafter));
  handle('magnitude:model-toggle', (payload) => magnitude.modelsToggle(payload?.id, payload?.action));
  handle('magnitude:folders', () => magnitude.foldersList());
  handle('magnitude:folder-add', (payload) => magnitude.foldersAdd(payload?.path));
  handle('magnitude:folder-toggle', (payload) => magnitude.foldersToggle(payload?.target, payload?.action));
  handle('magnitude:hf-status', () => magnitude.hfStatus());
  handle('magnitude:update-check', () => magnitude.updateCheck());
  handle('magnitude:update-status', () => magnitude.updateStatus());
  handle('magnitude:update-install', () => magnitude.updateInstall());
  handle('magnitude:update-pin', async (payload) => {
    const result = await magnitude.updatePin(payload?.version);
    let version = typeof result.pinnedVersion === 'string' ? result.pinnedVersion : '';
    if (!version) {
      try {
        const current = await magnitude.status(store.getSettings());
        version = String(current.cliStatus?.pinnedVersion || '');
      } catch {
        // Le texte de la commande update pin reste la source principale.
      }
    }
    if (version) store.saveSettings({ magnitudePinnedVersion: version });
    return { ...result, pinnedVersion: version };
  });
  handle('magnitude:update-unpin', async () => {
    const result = await magnitude.updateUnpin();
    store.saveSettings({ magnitudePinnedVersion: '' });
    return { ...result, pinnedVersion: '' };
  });
  handle('magnitude:open-app', () => magnitude.appOpen());

  // Moteur CAO Sculta externe : statut, diagnostic et test.
  handle('sculta:status', () => sculta.status(store.getSettings()));
  handle('sculta:diagnostic', () => sculta.diagnostic(store.getSettings()));
  handle('sculta:copy-diagnostic', async () => {
    const report = await sculta.diagnostic(store.getSettings());
    await clipboard.writeText(report.text);
    return { ok: true, length: report.text.length };
  });
  handle('sculta:test', () => sculta.test(store.getSettings()));
  const exportPreviewData = (settings, exported) => {
    if (!exported?.path || (exported.format !== 'png' && exported.format !== 'svg')) return '';
    try {
      const root = requiredRoot(settings);
      const target = resolveInside(root, exported.path);
      const stat = fs.statSync(target);
      const limit = exported.format === 'png' ? 650 * 1024 : 250 * 1024;
      if (!stat.isFile() || stat.size <= 0 || stat.size > limit) return '';
      const mime = exported.format === 'png' ? 'image/png' : 'image/svg+xml';
      return `data:${mime};base64,${fs.readFileSync(target).toString('base64')}`;
    } catch {
      return '';
    }
  };
  handle('sculta:studio-run', (payload) => sculta.studioRun({
    code: payload?.code,
    settings: store.getSettings(),
    view: payload?.view,
    size: payload?.size,
    render: payload?.render !== false,
    includeModel: payload?.includeModel !== false,
    runId: 'studio',
  }));
  handle('sculta:studio-tx', (payload) => sculta.tx({
    action: payload?.action,
    tag: payload?.tag || 'studio',
    settings: store.getSettings(),
    runId: 'studio',
  }));
  handle('sculta:studio-export', async (payload) => {
    const settings = store.getSettings();
    const exported = await sculta.exportModel({
      code: payload?.code,
      format: payload?.format,
      path: payload?.path,
      view: payload?.view,
      size: payload?.size,
      settings,
      runId: 'studio',
    });
    const previewDataUrl = exportPreviewData(settings, exported) || (typeof payload?.previewDataUrl === 'string' ? payload.previewDataUrl : '');
    const remembered = await scultaLibrary.rememberExport(dataDir, settings, {
      title: path.basename(exported.path || payload?.path || 'Modele'),
      script: payload?.code,
      format: exported.format,
      path: exported.path,
      bytes: exported.bytes,
      sha256: exported.sha256,
      runId: 'studio',
      source: 'studio',
      previewDataUrl,
      blueprintDataUrl: payload?.blueprintDataUrl || '',
    });
    return { ...exported, library: remembered.entry, brain: remembered.brain };
  });
  handle('sculta:studio-remember', async (payload) => {
    const settings = store.getSettings();
    if (!settings.obsidianEnabled || !settings.obsidianVault) {
      throw new ValidationError('Le cerveau Obsidian est désactivé dans les réglages.');
    }
    const script = cleanScript(payload?.code);
    const remembered = await scultaLibrary.rememberExport(dataDir, settings, {
      title: payload?.title || 'Modele Sculta',
      script,
      format: payload?.format || 'sculta',
      path: payload?.path || '',
      runId: 'studio',
      source: 'studio',
      previewDataUrl: payload?.previewDataUrl || '',
      blueprintDataUrl: payload?.blueprintDataUrl || '',
    });
    if (!remembered.brain?.written) {
      throw new ValidationError('Écriture de la note impossible (cerveau plein ou dossier indisponible).');
    }
    return { entry: remembered.entry, brain: remembered.brain };
  });
  handle('sculta:library', (payload) => scultaLibrary.list(dataDir, Number(payload?.limit) || 20));
  handle('sculta:print-profiles', (payload) => sculta.printProfiles({
    tech: payload?.tech,
    settings: store.getSettings(),
  }));
  handle('sculta:print-check', (payload) => sculta.printCheck({
    code: payload?.code,
    printer: payload?.printer,
    material: payload?.material,
    heatmap: payload?.heatmap,
    settings: store.getSettings(),
  }));
  handle('sculta:print-orient', (payload) => sculta.printOrient({
    code: payload?.code,
    printer: payload?.printer,
    material: payload?.material,
    settings: store.getSettings(),
  }));
  handle('sculta:print-export', async (payload) => {
    const settings = store.getSettings();
    const exported = await sculta.printExport({
      code: payload?.code,
      format: payload?.format || '3mf',
      path: payload?.path,
      printer: payload?.printer,
      material: payload?.material,
      orient: payload?.orient === true,
      modifiers: payload?.modifiers,
      noThumbnail: payload?.noThumbnail === true,
      settings,
    });
    const remembered = await scultaLibrary.rememberExport(dataDir, settings, {
      title: path.basename(exported.path || payload?.path || 'Modele'),
      script: payload?.code,
      format: exported.format,
      path: exported.path,
      bytes: exported.bytes,
      sha256: exported.sha256,
      runId: 'studio',
      source: 'print',
      previewDataUrl: '',
    });
    return { ...exported, library: remembered.entry, brain: remembered.brain };
  });
  handle('debug:safe-preview', (payload) => safePreview(payload));

  // Ajouts ECC adaptés : instincts, évaluations, revue, points de reprise, revue croisée, packs.
  registerAdvanced({ handle, dataDir, store, requests, services });
  // Ajouts Decepticon : sécurité, contrats, plans, preuves, graphes et packs.
  registerDecepticon({ handle, dataDir, store, requests, services }); registerFreefall({ handle, dataDir, store, requests, services, app });
  // Synchronisation manuelle Infisical : artefact scellé, pools de clés uniquement.
  registerInfisical({ handle, dataDir, store, requests, services });
  // Synchronisation Telegram → cerveau Obsidian (compte personnel, lecture seule).
  const telegram = services.telegram || createTelegramService({ dataDir, store, app });
  registerTelegram({ handle, dataDir, store, app, service: telegram });
  // Assistant de premier démarrage : statut et installation des outils externes.
  registerTools({ handle, dataDir, store, requests, services });
  // Téléchargement de médias contrôlé par yt-dlp (optionnel, sans nouvel outil agent).
  registerYtdlp({ handle, dataDir, store, requests, services });
  registerChatAttachment({ handle, dialog }); registerMemoryBank({ handle, dataDir });
}
module.exports = { register };
