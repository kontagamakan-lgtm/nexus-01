/**
 * Synchronisation Telegram automatique : une fois au démarrage de NEXUS
 * ou à intervalle régulier. Réutilise le service de synchronisation manuelle
 * pour garder les mêmes filtres, la limite du cerveau et le verrou occupé.
 */
const DEFAULT_CHECK_MS = 60000;
const DEFAULT_STARTUP_DELAY_MS = 8000;
const MINUTE_MS = 60000;

function createTelegramAutoSync(options = {}) {
  const service = options.service;
  if (!service || !service.brain || typeof service.syncNow !== 'function') {
    throw new Error('Service Telegram manquant.');
  }
  const isPaused = typeof options.isPaused === 'function' ? options.isPaused : () => false;
  const now = typeof options.now === 'function' ? options.now : () => Date.now();
  const log = options.log || { info: () => {}, warn: () => {} };
  const timers = options.timers || {
    setTimeout: (fn, ms) => setTimeout(fn, ms),
    clearTimeout: (handle) => clearTimeout(handle),
    setInterval: (fn, ms) => setInterval(fn, ms),
    clearInterval: (handle) => clearInterval(handle),
  };
  let handles = null;
  let running = false;
  let startupHandled = false;
  let lastAttemptAt = 0;
  const idleWaiters = [];

  async function run(reason) {
    if (running) return { skipped: 'busy' };
    running = true;
    try {
      const result = await service.syncNow({});
      log.info('Synchronisation Telegram automatique', {
        reason,
        downloaded: result.downloaded,
        skipped: result.skipped,
      });
      return result;
    } catch (err) {
      const message = String(err?.message || err || 'Erreur inconnue').slice(0, 200);
      log.warn('Synchronisation Telegram automatique en échec', { reason, message });
      return { error: message };
    } finally {
      running = false;
      while (idleWaiters.length > 0) {
        const resolve = idleWaiters.shift();
        resolve();
      }
    }
  }

  function waitForIdle() {
    if (!running) return Promise.resolve();
    return new Promise((resolve) => idleWaiters.push(resolve));
  }

  async function tick() {
    if (isPaused()) return { skipped: 'paused' };
    let status;
    try {
      status = service.brain.status();
    } catch {
      return { skipped: 'unavailable' };
    }
    const firstCheck = !startupHandled;
    startupHandled = true;
    if (!status.loggedIn || !status.channel) return { skipped: 'not-configured' };
    if (status.autoSync === 'startup') {
      if (!firstCheck) return { skipped: 'startup-done' };
      return run('startup');
    }
    if (status.autoSync === 'interval') {
      const intervalMs = Math.max(5, Math.round(Number(status.autoSyncInterval) || 60)) * MINUTE_MS;
      const lastSuccess = Date.parse(status.lastSyncAt || '');
      const lastActivity = Math.max(Number.isFinite(lastSuccess) ? lastSuccess : 0, lastAttemptAt);
      if (lastActivity > 0 && now() - lastActivity < intervalMs) return { skipped: 'not-due' };
      lastAttemptAt = now();
      return run('interval');
    }
    return { skipped: 'off' };
  }

  function start(config = {}) {
    if (handles) return;
    const initialDelayMs = Number.isFinite(Number(config.initialDelayMs))
      ? Math.max(0, Number(config.initialDelayMs))
      : DEFAULT_STARTUP_DELAY_MS;
    const checkMs = Number.isFinite(Number(config.intervalMs))
      ? Math.max(1000, Number(config.intervalMs))
      : DEFAULT_CHECK_MS;
    handles = {
      first: timers.setTimeout(() => { void tick(); }, initialDelayMs),
      repeating: timers.setInterval(() => { void tick(); }, checkMs),
    };
  }

  function stop() {
    if (!handles) return;
    timers.clearTimeout(handles.first);
    timers.clearInterval(handles.repeating);
    handles = null;
  }

  return { tick, start, stop, waitForIdle, isRunning: () => running };
}

module.exports = { createTelegramAutoSync };
