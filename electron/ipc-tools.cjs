/**
 * Canaux IPC de l'assistant d'installation des outils externes.
 * Le renderer ne fournit qu'un identifiant du catalogue fixe.
 */
const { ValidationError } = require('./errors.cjs');
const { createToolInstaller } = require('./tool-install.cjs');

function registerTools({ handle, dataDir, services = {} }) {
  const installer = services.toolInstaller || createToolInstaller({ dataDir });
  handle('tools:status', () => installer.status());
  handle('tools:install', (payload) => {
    const id = typeof payload?.id === 'string' ? payload.id.trim() : '';
    if (!id) throw new ValidationError('Identifiant d’outil externe invalide.');
    return installer.install(id);
  });
}

module.exports = { registerTools };
