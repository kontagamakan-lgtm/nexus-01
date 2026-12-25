/**
 * Effets en direct après l'application d'un réglage par auto-évolution.
 * Le panneau (IPC) et le minuteur de main.cjs passent par cette même fabrique
 * pour appliquer les réglages avec les mêmes effets immédiats.
 */

const SYNC_MODEL_KEYS = new Set(['baseUrl', 'apiKey', 'providers', 'agentModel']);
const MAGNITUDE_KEYS = new Set([
  'baseUrl',
  'apiKey',
  'providers',
  'magnitudeBaseUrl',
  'magnitudeAutoStart',
  'magnitudeRemoteKey',
  'magnitudePinnedVersion',
]);
const EVAL_KEYS = new Set(['judgePassThreshold']);

function usesMagnitude(settings, isMagnitudeEndpoint) {
  if (!settings || typeof settings !== 'object' || typeof isMagnitudeEndpoint !== 'function') return false;
  if (isMagnitudeEndpoint(settings.baseUrl)) return true;
  return (
    Array.isArray(settings.providers) &&
    settings.providers.some(
      (row) => row && row.enabled !== false && isMagnitudeEndpoint(row.baseUrl),
    )
  );
}

function createEvolutionSettingApplier(options = {}) {
  const {
    dataDir,
    store,
    toolbox,
    magnitude,
    services = {},
    syncModels,
    evolution,
    evals,
    log,
    isMagnitudeEndpoint,
  } = options;
  const logger = log || { warn: () => {} };
  const resolvedSyncModels = syncModels || services.syncModels;

  const syncEvalReports = (patch) => {
    if (patch?.judgePassThreshold === undefined) return;
    try {
      const target = evals || require('./evals.cjs');
      target.recalculateReports(dataDir, patch.judgePassThreshold);
    } catch (err) {
      logger.warn?.('Recalcul des rapports d’évaluation impossible', {
        message: err?.message,
      });
    }
  };

  const maybeStartMagnitude = () => {
    if (!store || typeof store.getSettings !== 'function') return;
    if (!magnitude || typeof magnitude.ensureServe !== 'function') return;
    const settings = store.getSettings();
    if (!settings || settings.magnitudeAutoStart === false) return;
    if (!usesMagnitude(settings, isMagnitudeEndpoint)) return;
    try {
      void Promise.resolve(magnitude.ensureServe(settings)).catch((err) => {
        logger.warn?.('Démarrage Magnitude ignoré', { message: err?.message });
      });
    } catch (err) {
      logger.warn?.('Démarrage Magnitude ignoré', { message: err?.message });
    }
  };

  async function applyEvolutionSetting(key, value) {
    if (!evolution || typeof evolution.applySetting !== 'function') {
      throw new Error('Module d’auto-évolution indisponible.');
    }
    const result = await evolution.applySetting(dataDir, key, value);
    const changedKey = String(key || '').trim();
    if (changedKey === 'mcpServers' && typeof toolbox?.closeMcp === 'function') {
      toolbox.closeMcp();
    }
    if (EVAL_KEYS.has(changedKey)) {
      const threshold =
        result && typeof result === 'object' && 'value' in result ? result.value : value;
      syncEvalReports({ judgePassThreshold: threshold });
    }
    if (SYNC_MODEL_KEYS.has(changedKey) && typeof resolvedSyncModels === 'function') {
      try {
        void Promise.resolve(resolvedSyncModels()).catch((err) => {
          logger.warn?.('Synchronisation des modèles ignorée', { message: err?.message });
        });
      } catch (err) {
        logger.warn?.('Synchronisation des modèles ignorée', { message: err?.message });
      }
    }
    if (MAGNITUDE_KEYS.has(changedKey)) maybeStartMagnitude();
    return result;
  }

  applyEvolutionSetting.syncEvalReports = syncEvalReports;
  applyEvolutionSetting.maybeStartMagnitude = maybeStartMagnitude;
  return applyEvolutionSetting;
}

module.exports = {
  createEvolutionSettingApplier,
  SYNC_MODEL_KEYS,
  MAGNITUDE_KEYS,
  EVAL_KEYS,
};
