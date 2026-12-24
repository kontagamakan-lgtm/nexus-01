/** Handlers IPC du moteur local Magnitude. */
function registerMagnitude({
  handle,
  store,
  magnitude,
  clipboard,
  assertUrl,
  assertApiKey,
  settingsPatch,
  isMagnitudeLocal,
  maybeStartMagnitude,
}) {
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
}

module.exports = { registerMagnitude };
