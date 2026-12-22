/**
 * Canaux IPC et service de synchronisation Telegram → cerveau Obsidian.
 * Aucun secret Telegram n’est renvoyé à l’interface.
 */
const { ValidationError } = require('./errors.cjs');
const memory = require('./memory.cjs');
const { createTelegramBrain } = require('./telegram-brain.cjs');

function createTelegramService({ dataDir, store, app, memoryImpl = memory, brain = null }) {
  const telegramBrain = brain || createTelegramBrain({ dataDir });

  async function syncNow(payload = {}) {
    const settings = store.getSettings();
    if (!settings.obsidianEnabled || !settings.obsidianVault) {
      throw new ValidationError('Activez d’abord le cerveau Obsidian.');
    }
    const documents = typeof app?.getPath === 'function' ? app.getPath('documents') : '';
    const current = await memoryImpl.status(settings, documents);
    if (!current.enabled || !current.vault) {
      throw new ValidationError('Activez d’abord le cerveau Obsidian.');
    }
    return telegramBrain.sync({
      vault: current.vault,
      usedBytes: current.usedBytes,
      limitBytes: current.limitBytes,
      full: payload?.full === true,
    });
  }

  return { brain: telegramBrain, syncNow };
}

function registerTelegram({ handle, dataDir, store, app, service = null }) {
  const registerChannel = typeof handle === 'function' ? handle : () => {};
  const telegram = service || createTelegramService({ dataDir, store, app });
  const { brain } = telegram;

  registerChannel('telegram:status', () => brain.status());
  registerChannel('telegram:login-start', (payload) => brain.loginStart(payload || {}));
  registerChannel('telegram:login-code', (payload) => brain.loginCode(payload || {}));
  registerChannel('telegram:logout', () => brain.logout());
  registerChannel('telegram:save', (payload) => brain.saveSettings(payload || {}));
  registerChannel('telegram:ignore', (payload) => brain.ignore(payload || {}));
  registerChannel('telegram:sync', (payload) => telegram.syncNow(payload || {}));
}

module.exports = { createTelegramService, registerTelegram };
