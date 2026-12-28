const { AppError } = require('./errors.cjs');

function disabledStatus(app) {
  return {
    state: 'disabled',
    currentVersion: typeof app?.getVersion === 'function' ? app.getVersion() : '',
    availableVersion: '',
    releaseName: '',
    releaseDate: '',
    releaseNotes: '',
    percent: 0,
    transferred: 0,
    total: 0,
    bytesPerSecond: 0,
    lastCheckAt: '',
    lastError: '',
    canCheck: false,
    canDownload: false,
    canInstall: false,
  };
}

/**
 * Canaux de mise à jour automatique.
 * Le téléchargement et l'installation restent soumis à l'accord de l'utilisateur.
 */
function registerUpdater({ handle, updater, app }) {
  const service = updater || null;
  const disabled = () => disabledStatus(app);
  handle('updater:status', () => (service ? service.status() : disabled()));
  handle('updater:check', async () => (service ? service.check({ manual: true }) : disabled()));
  handle('updater:download', async () => {
    if (!service) {
      throw new AppError('UPDATE_DISABLED', 'Mise à jour automatique indisponible dans cette version.');
    }
    return service.download();
  });
  handle('updater:install', async () => {
    if (!service) {
      throw new AppError('UPDATE_DISABLED', 'Mise à jour automatique indisponible dans cette version.');
    }
    return service.install();
  });
}

module.exports = { registerUpdater, disabledStatus };
