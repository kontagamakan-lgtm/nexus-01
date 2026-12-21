const fs = require('node:fs');

function exportPayload(state) {
  const copy = structuredClone(state);
  copy.settings.apiKey = '';
  copy.settings.apiKeyCipher = '';
  copy.settings.magnitudeRemoteKey = '';
  copy.settings.magnitudeRemoteKeyCipher = '';
  copy.settings.providers = (Array.isArray(copy.settings.providers) ? copy.settings.providers : []).map((provider) => ({
    id: provider.id,
    name: provider.name,
    baseUrl: provider.baseUrl,
    model: provider.model,
    enabled: provider.enabled !== false,
    ...(provider.allowNoKey === true ? { allowNoKey: true } : {}),
    ...(provider.local === true ? { local: true } : {}),
    ...(provider.priceInputPerM !== undefined ? { priceInputPerM: provider.priceInputPerM } : {}),
    ...(provider.priceOutputPerM !== undefined ? { priceOutputPerM: provider.priceOutputPerM } : {}),
    apiKeyCipher: '',
  }));
  return copy;
}

/** Prepare l'export JSON chiffre. Aucun export en clair n'est produit. */
async function serializeExport({ state, encryptEnabled, encrypt, encodedSecret, log, ValidationError, DB_VERSION }) {
  if (!encryptEnabled) {
    throw new ValidationError('Chiffrement de l’export indisponible : aucun export en clair.');
  }
  const json = JSON.stringify(exportPayload(state), null, 2);
  try {
    const payload = encodedSecret(await encrypt(json));
    if (!payload) throw new Error('Chiffrement vide.');
    return JSON.stringify({ format: 'nexus-enc', version: DB_VERSION, payload });
  } catch (err) {
    log.warn('Chiffrement de l’export impossible', { message: err?.message });
    throw new ValidationError('Chiffrement de l’export impossible : aucun export en clair.');
  }
}

/** Ecrit l'export de facon atomique : fichier temporaire voisin puis renommage. */
async function writeExport({ target, serializeExport, nextTempFile, ValidationError }) {
  if (typeof target !== 'string' || !target.trim()) {
    throw new ValidationError('Chemin d’export invalide.');
  }
  const payload = await serializeExport();
  const tmp = nextTempFile(target);
  try {
    await fs.promises.writeFile(tmp, payload, 'utf8');
    fs.renameSync(tmp, target);
  } catch (err) {
    try {
      fs.unlinkSync(tmp);
    } catch {
      /* temporaire deja absent */
    }
    throw err;
  }
  return { file: target, encrypted: true };
}

module.exports = { exportPayload, serializeExport, writeExport };
