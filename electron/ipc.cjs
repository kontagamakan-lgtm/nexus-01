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
const ocr = require('./ocr.cjs');
const proposals = require('./proposals.cjs');
const backup = require('./backup.cjs');
const traces = require('./traces.cjs');
const audit = require('./audit.cjs');
const metrics = require('./metrics.cjs');
const evolution = require('./evolution.cjs');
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
const scultaLibrary = require('./sculta-library.cjs');
const { requiredRoot, resolveInside } = require('./paths.cjs');
const { safePreview } = require('./security.cjs');
const artifacts = require('./artifacts.cjs');

function register({ app, openLog, exportData, importData, services = {}, devUrl = '' }) {
  const dataDir = services.dataDir || path.dirname(store.dbFile());
  const toolbox = services.toolbox;
  const requests = services.requests || null;
  const magnitude = services.magnitude || createMagnitude({ dataDir });
  const sculta = services.sculta || createSculta({ dataDir });
  const usesMagnitude = (settings) =>
    isMagnitudeEndpoint(settings.baseUrl)
    || (Array.isArray(settings.providers) && settings.providers.some((row) => row && row.enabled !== false && isMagnitudeEndpoint(row.baseUrl)));
  const maybeStartMagnitude = () => {
    const settings = store.getSettings();
    if (settings.magnitudeAutoStart === false || !usesMagnitude(settings)) return;
    void magnitude.ensureServe(settings).catch((err) => {
      log.warn('Démarrage Magnitude ignoré', { message: err?.message });
    });
  };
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
    const saved = store.saveSettings(patch);
    maybeStartMagnitude();
    return saved;
  });

  handle('settings:test', async (payload) => {
    const current = store.getSettings();
    const baseUrl = assertUrl(payload?.baseUrl ? String(payload.baseUrl) : current.baseUrl);
    const apiKey = payload?.apiKey
      ? assertApiKey(String(payload.apiKey))
      : isMagnitudeEndpoint(baseUrl)
        ? magnitude.effectiveBaseKey(current, baseUrl)
        : current.apiKey;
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
    maybeStartMagnitude();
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
  handleStream('tasks:run', (payload, emit) => core.runTask(store, payload, { onDelta: emit, requests, sculta: services.sculta || sculta }));

  handle('chat:list', () => store.listChat(200));
  handleStream('chat:send', (payload, emit) => core.runChat(store, payload, { onDelta: emit, requests, sculta: services.sculta || sculta }));
  handle('chat:clear', () => {
    store.clearChat();
    return { ok: true };
  });

  handle('evolve:run', () => core.evolve(store));

  // Agent, approbations, autonomie et tâches planifiées.
  handle('agent:run', (payload) => services.agent.run({
    prompt: payload?.prompt,
    modelId: payload?.modelId || '',
    profileId: payload?.profileId || '',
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
    if (!stat.isFile() || stat.size > 30000) throw new ValidationError('Fichier trop volumineux (30 Ko maximum).');
    const text = fs.readFileSync(picked.filePaths[0], 'utf8');
    const skill = skills.importMarkdown(dataDir, text, { source: 'import' });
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
    if (!stat.isFile() || stat.size > 20000) throw new ValidationError('Fichier trop volumineux (20 Ko maximum).');
    const command = commands.importMarkdown(dataDir, fs.readFileSync(picked.filePaths[0], 'utf8'));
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

  // Auto-évolution limitée.
  handle('evolution:status', () => evolution.status(dataDir, store.getSettings()));
  handle('evolution:scan', () => evolution.scan(dataDir, store.getSettings()));
  handle('evolution:apply', (payload) => evolution.applyProposal(dataDir, store.getSettings(), payload?.id, {
    applySetting: async (key, value) => {
      store.saveSettings(settingsPatch({ [key]: value }));
    },
  }));
  handle('evolution:reject', (payload) => evolution.rejectProposal(dataDir, payload?.id));
  handle('evolution:rollback', (payload) => evolution.rollbackApplied(dataDir, store.getSettings(), payload?.id, {
    applySetting: async (key, value) => {
      store.saveSettings(settingsPatch({ [key]: value }));
    },
  }));

  handle('notifications:list', () => services.notifier.list(100));
  handle('budget:summary', () => budget.summary(dataDir, store.getSettings()));
  handle('routes:status', () => routeStatus(store.getSettings()));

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
}

module.exports = { register };
