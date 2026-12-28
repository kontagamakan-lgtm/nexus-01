/**
 * Mise à jour automatique NEXUS-01 avec electron-updater.
 * - Vérifie latest.yml au démarrage (et à la demande).
 * - Ne télécharge rien sans accord de l'utilisateur.
 * - N'installe rien sans accord explicite : l'installation redémarre l'application.
 */
const { AppError } = require('./errors.cjs');

const DEFAULT_STARTUP_DELAY_MS = 5000;
const STARTUP_DELAY_MAX_MS = 60000;

function clampPercent(value) {
  const number = Number(value);
  if (!Number.isFinite(number)) return 0;
  return Math.min(100, Math.max(0, number));
}

function toPositiveInt(value) {
  const number = Number(value);
  if (!Number.isFinite(number) || number < 0) return 0;
  return Math.round(number);
}

function friendlyError(err) {
  const raw = String(err?.message || err?.code || err || '').trim();
  const lower = raw.toLowerCase();
  if (
    raw.includes('404') ||
    lower.includes('err_updater_channel_file_not_found') ||
    lower.includes('err_updater_latest_version_not_found') ||
    lower.includes('no published versions')
  ) {
    return 'Serveur de mise à jour introuvable (latest.yml absent).';
  }
  if (
    lower.includes('sha512') ||
    lower.includes('checksum') ||
    lower.includes('err_updater_sha') ||
    lower.includes('err_updater_download_checksum')
  ) {
    return 'Fichier de mise à jour invalide (empreinte sha512 incorrecte).';
  }
  if (
    lower.includes('enotfound') ||
    lower.includes('etimedout') ||
    lower.includes('econnrefused') ||
    lower.includes('econnreset') ||
    lower.includes('err_internet_disconnected') ||
    lower.includes('net::err') ||
    lower.includes('socket hang up')
  ) {
    return 'Serveur de mise à jour injoignable. Vérifiez la connexion Internet.';
  }
  if (lower.includes('error: 0') || lower.includes('installer')) {
    return 'Installation de la mise à jour impossible.';
  }
  return `Échec de la mise à jour : ${(raw || 'erreur inconnue').slice(0, 200)}`;
}

function cleanNotes(notes) {
  if (typeof notes !== 'string') return '';
  return notes.replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 600);
}

function createUpdater(options = {}) {
  const {
    app,
    log,
    broadcast,
    onBeforeInstall,
    autoUpdater: injectedUpdater = null,
    loadAutoUpdater,
    startupDelayMs,
    forceDevUpdateConfig,
    disableDifferentialDownload = true,
  } = options;
  const forceDev =
    forceDevUpdateConfig === true || process.env.NEXUS_UPDATER_FORCE_DEV === '1';
  const delayFromEnv = Number(process.env.NEXUS_UPDATE_CHECK_DELAY_MS);
  const startupDelay = Number.isFinite(startupDelayMs)
    ? Math.max(0, Math.min(STARTUP_DELAY_MAX_MS, Number(startupDelayMs)))
    : Number.isFinite(delayFromEnv)
      ? Math.max(0, Math.min(STARTUP_DELAY_MAX_MS, delayFromEnv))
      : DEFAULT_STARTUP_DELAY_MS;

  let updater = injectedUpdater;
  let listening = false;
  let startTimer = null;

  function currentVersion() {
    try {
      return typeof app?.getVersion === 'function' ? String(app.getVersion() || '') : '';
    } catch {
      return '';
    }
  }

  function isPackagedApp() {
    try {
      return app?.isPackaged === true;
    } catch {
      return false;
    }
  }

  const enabled = Boolean(injectedUpdater) || isPackagedApp() || forceDev;

  const state = {
    state: enabled ? 'idle' : 'disabled',
    currentVersion: currentVersion(),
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
    canCheck: enabled,
    canDownload: false,
    canInstall: false,
  };

  function snapshot() {
    const version = currentVersion();
    if (version) state.currentVersion = version;
    return { ...state };
  }

  function refreshFlags() {
    state.canCheck =
      enabled &&
      !['checking', 'downloading', 'downloaded', 'installing'].includes(state.state);
    state.canDownload = enabled && state.state === 'available';
    state.canInstall = enabled && state.state === 'downloaded';
  }

  function setState(patch) {
    const previous = state.state;
    Object.assign(state, patch);
    refreshFlags();
    const next = snapshot();
    if (previous !== next.state) {
      log?.info?.('Mise à jour : état', {
        state: next.state,
        availableVersion: next.availableVersion || '',
        error: next.lastError || '',
      });
    }
    try {
      broadcast?.('updater:state', next);
    } catch {
      // Diffusion impossible : l'état reste lisible par updater:status.
    }
    return next;
  }

  function loadUpdater() {
    if (updater) return updater;
    if (!enabled) return null;
    try {
      if (typeof loadAutoUpdater === 'function') updater = loadAutoUpdater();
      else updater = require('electron-updater').autoUpdater;
    } catch (err) {
      log?.warn?.('Module de mise à jour indisponible', { message: String(err?.message || err).slice(0, 200) });
      updater = null;
      setState({
        state: 'disabled',
        lastError: 'Mise à jour automatique indisponible dans cette version.',
      });
      return null;
    }
    if (!updater) {
      setState({
        state: 'disabled',
        lastError: 'Mise à jour automatique indisponible dans cette version.',
      });
      return null;
    }
    return updater;
  }

  function attach() {
    if (listening) return true;
    const target = loadUpdater();
    if (!target) return false;
    listening = true;
    try {
      target.autoDownload = false;
      target.autoInstallOnAppQuit = false;
      target.allowPrerelease = false;
      target.disableDifferentialDownload = disableDifferentialDownload === true;
      if (forceDev) target.forceDevUpdateConfig = true;
      target.logger = {
        info: (...args) => log?.info?.('Mise à jour (electron-updater)', { message: args.join(' ').slice(0, 300) }),
        warn: (...args) => log?.warn?.('Mise à jour (electron-updater)', { message: args.join(' ').slice(0, 300) }),
        error: (...args) => log?.warn?.('Mise à jour (electron-updater)', { message: args.join(' ').slice(0, 300) }),
        debug: () => {},
      };
    } catch {
      // Options non modifiables sur un adaptateur de test : les valeurs par défaut restent sûres.
    }
    target.on('checking-for-update', () => {
      setState({ state: 'checking', lastError: '' });
    });
    target.on('update-available', (info) => {
      setState({
        state: 'available',
        availableVersion: String(info?.version || ''),
        releaseName: String(info?.releaseName || ''),
        releaseDate: String(info?.releaseDate || ''),
        releaseNotes: cleanNotes(info?.releaseNotes),
        percent: 0,
        transferred: 0,
        total: 0,
        bytesPerSecond: 0,
        lastError: '',
        lastCheckAt: new Date().toISOString(),
      });
    });
    target.on('update-not-available', () => {
      setState({
        state: 'not-available',
        availableVersion: '',
        releaseName: '',
        releaseDate: '',
        releaseNotes: '',
        lastError: '',
        lastCheckAt: new Date().toISOString(),
      });
    });
    target.on('download-progress', (progress) => {
      setState({
        state: 'downloading',
        percent: clampPercent(progress?.percent),
        transferred: toPositiveInt(progress?.transferred),
        total: toPositiveInt(progress?.total),
        bytesPerSecond: toPositiveInt(progress?.bytesPerSecond),
        lastError: '',
      });
    });
    target.on('update-downloaded', (info) => {
      setState({
        state: 'downloaded',
        availableVersion: String(info?.version || state.availableVersion || ''),
        percent: 100,
        lastError: '',
      });
    });
    target.on('error', (err) => {
      setState({ state: 'error', lastError: friendlyError(err) });
      try {
        log?.warn?.('Mise à jour en échec', { message: String(err?.message || err).slice(0, 300) });
      } catch {
        // Journal indisponible.
      }
    });
    return true;
  }

  async function check(checkOptions = {}) {
    if (!enabled) return snapshot();
    if (!attach()) return snapshot();
    if (['checking', 'downloading', 'downloaded', 'installing'].includes(state.state)) {
      return snapshot();
    }
    const manual = checkOptions.manual === true;
    setState({ state: 'checking', lastError: '' });
    try {
      await updater.checkForUpdates();
    } catch (err) {
      if (state.state !== 'error') {
        setState({ state: 'error', lastError: friendlyError(err), lastCheckAt: new Date().toISOString() });
      }
      log?.warn?.('Vérification de mise à jour en échec', {
        manual,
        message: String(err?.message || err).slice(0, 300),
      });
    }
    if (state.state === 'checking') {
      // Certains adaptateurs ne diffusent aucun événement final : on évite un état bloqué.
      setState({ state: 'not-available', availableVersion: '', lastError: '', lastCheckAt: new Date().toISOString() });
    }
    return snapshot();
  }

  async function download() {
    if (!enabled) return snapshot();
    if (!attach()) return snapshot();
    if (state.state !== 'available') {
      return snapshot();
    }
    setState({
      state: 'downloading',
      percent: 0,
      transferred: 0,
      total: 0,
      bytesPerSecond: 0,
      lastError: '',
    });
    log?.info?.('Téléchargement de la mise à jour accepté', { version: state.availableVersion || '' });
    try {
      await updater.downloadUpdate();
    } catch (err) {
      if (state.state !== 'error') {
        setState({ state: 'error', lastError: friendlyError(err) });
      }
      log?.warn?.('Téléchargement de la mise à jour en échec', {
        message: String(err?.message || err).slice(0, 300),
      });
    }
    return snapshot();
  }

  async function install() {
    if (!enabled) {
      throw new AppError('UPDATE_DISABLED', 'Mise à jour automatique indisponible dans cette version.');
    }
    if (!attach()) {
      throw new AppError('UPDATE_DISABLED', 'Mise à jour automatique indisponible dans cette version.');
    }
    if (state.state !== 'downloaded') {
      throw new AppError('UPDATE_NOT_READY', 'Aucune mise à jour téléchargée n’est prête à installer.');
    }
    setState({ state: 'installing', lastError: '' });
    log?.info?.('Installation de la mise à jour acceptée', { version: state.availableVersion || '' });
    try {
      if (typeof onBeforeInstall === 'function') await onBeforeInstall();
    } catch (err) {
      log?.warn?.('Préparation avant installation incomplète', { message: String(err?.message || err).slice(0, 200) });
    }
    try {
      updater.quitAndInstall(true, true);
    } catch (err) {
      setState({ state: 'downloaded', lastError: friendlyError(err) });
      throw err;
    }
    return snapshot();
  }

  function start() {
    if (!enabled) return snapshot();
    if (!attach()) return snapshot();
    if (startTimer) clearTimeout(startTimer);
    startTimer = setTimeout(() => {
      startTimer = null;
      void check({ manual: false });
    }, startupDelay);
    if (typeof startTimer.unref === 'function') startTimer.unref();
    log?.info?.('Vérification des mises à jour planifiée au démarrage', { delayMs: startupDelay });
    return snapshot();
  }

  function dispose() {
    if (startTimer) {
      clearTimeout(startTimer);
      startTimer = null;
    }
  }

  return {
    status: snapshot,
    start,
    check,
    download,
    install,
    dispose,
  };
}

module.exports = { createUpdater, friendlyError };
