/**
 * Canaux IPC de l'assistant d'installation des outils externes.
 * Le renderer ne fournit qu'un identifiant du catalogue fixe.
 */
const { ValidationError } = require('./errors.cjs');
const { log } = require('./logger.cjs');
const audit = require('./audit.cjs');
const { createToolInstaller } = require('./tool-install.cjs');

function registerTools({ handle, dataDir, services = {} }) {
  const installer = services.toolInstaller || createToolInstaller({ dataDir });
  handle('tools:status', () => installer.status());
  handle('tools:install', (payload) => {
    const id = typeof payload?.id === 'string' ? payload.id.trim() : '';
    if (!id) throw new ValidationError('Identifiant d’outil externe invalide.');
    return installer.install(id);
  });
  // Mise à jour manuelle vérifiée SHA-256 (yt-dlp uniquement), toujours confirmée par l’utilisateur.
  handle('tools:update', async (payload) => {
    const id = typeof payload?.id === 'string' ? payload.id.trim() : '';
    if (id !== 'yt-dlp') throw new ValidationError('Mise à jour manuelle disponible uniquement pour yt-dlp.');
    if (payload?.confirm !== true) throw new ValidationError('Confirmez la mise à jour manuelle de yt-dlp.');
    if (typeof installer.update !== 'function') throw new ValidationError('Mise à jour indisponible.');
    const result = await installer.update(id);
    audit.logEvent(dataDir, 'tool_update', {
      tool: id === 'yt-dlp' ? 'ytdlp' : id,
      ok: Boolean(result?.ok),
      installed: Boolean(result?.installed),
      message: String(result?.message || '').slice(0, 240),
    });
    log.info('Mise à jour outil externe demandée', { id, ok: Boolean(result?.ok) });
    return result;
  });
}

module.exports = { registerTools };
