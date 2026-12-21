/**
 * Canaux IPC de la synchronisation manuelle Infisical → pools de clés API.
 * Aucun secret n’est renvoyé : seulement des compteurs et des indices masqués.
 */
const infisical = require('./infisical.cjs');

function registerInfisical({ handle, dataDir }) {
  const registerChannel = typeof handle === 'function' ? handle : () => {};

  registerChannel('infisical:status', () => infisical.status(dataDir));
  registerChannel('infisical:save', (payload) => infisical.saveConfig(dataDir, payload || {}));
  registerChannel('infisical:names', (payload) => infisical.listSecretNames(dataDir, payload || {}));
  registerChannel('infisical:list-secrets', (payload) => infisical.listSecretNames(dataDir, payload || {}));
  registerChannel('infisical:sync', (payload) => infisical.syncToPool(dataDir, payload || {}));
}

module.exports = { registerInfisical };
