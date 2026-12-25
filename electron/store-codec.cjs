const fs = require('node:fs');
const { randomUUID } = require('node:crypto');

function dayKey() {
  return new Date().toISOString().slice(0, 10);
}

let tempSeq = 0;

function nextTempFile(file) {
  tempSeq += 1;
  return `${file}.tmp-${process.pid}-${tempSeq}`;
}

const TRANSIENT_RENAME_CODES = new Set(['EPERM', 'EACCES', 'EBUSY']);
const RENAME_RETRY_DELAYS_MS = [15, 30, 60, 120, 200];

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

function removeTemp(file) {
  try {
    fs.unlinkSync(file);
  } catch {
    /* temporaire deja supprime */
  }
}

/** Renomme le fichier temporaire, avec de courtes reprises pour les verrous Windows transitoires. */
async function replaceFile(tmp, target, stillCurrent) {
  for (let attempt = 0; attempt <= RENAME_RETRY_DELAYS_MS.length; attempt += 1) {
    if (stillCurrent && !stillCurrent()) {
      removeTemp(tmp);
      return false;
    }
    try {
      await fs.promises.rename(tmp, target);
      return true;
    } catch (err) {
      const retryable = TRANSIENT_RENAME_CODES.has(err?.code);
      if (!retryable || attempt === RENAME_RETRY_DELAYS_MS.length) throw err;
      await wait(RENAME_RETRY_DELAYS_MS[attempt]);
    }
  }
  removeTemp(tmp);
  return false;
}

function createStoreCodec({ getState, canEncrypt, encrypt, log, ValidationError, DB_VERSION }) {
  function encodedSecret(value) {
    if (typeof value === 'string') return value;
    if (Buffer.isBuffer(value)) return value.toString('base64');
    return String(value ?? '');
  }

  async function encryptSecret(value) {
    if (!value) return '';
    if (!canEncrypt()) throw new Error('Chiffrement indisponible.');
    const secret = encodedSecret(await encrypt(value));
    if (!secret) throw new Error('Chiffrement vide.');
    return secret;
  }

  async function snapshotForDisk() {
    const source = structuredClone(getState());
    const mainKey = source.settings.apiKey || '';
    const mainCipher = source.settings.apiKeyCipher || '';
    const providers = Array.isArray(source.settings.providers) ? source.settings.providers : [];
    source.settings.apiKey = '';
    source.settings.apiKeyCipher = mainKey ? await encryptSecret(mainKey) : mainCipher;
    const magnitudeKey = source.settings.magnitudeRemoteKey || '';
    const magnitudeCipher = source.settings.magnitudeRemoteKeyCipher || '';
    source.settings.magnitudeRemoteKey = '';
    source.settings.magnitudeRemoteKeyCipher = magnitudeKey
      ? await encryptSecret(magnitudeKey)
      : magnitudeCipher;
    const rows = [];
    for (const provider of providers) {
      const key = provider.apiKey || '';
      const cipher = key ? await encryptSecret(key) : provider.apiKeyCipher || '';
      rows.push({
        id: provider.id || randomUUID(),
        name: provider.name || 'Fournisseur',
        baseUrl: provider.baseUrl || '',
        model: provider.model || '',
        enabled: provider.enabled !== false,
        ...(provider.allowNoKey === true ? { allowNoKey: true } : {}),
        ...(provider.local === true ? { local: true } : {}),
        ...(provider.priceInputPerM !== undefined ? { priceInputPerM: provider.priceInputPerM } : {}),
        ...(provider.priceOutputPerM !== undefined ? { priceOutputPerM: provider.priceOutputPerM } : {}),
        apiKeyCipher: cipher,
      });
    }
    source.settings.providers = rows;
    return source;
  }

  async function serializeState() {
    if (!canEncrypt()) {
      throw new ValidationError('Chiffrement des données indisponible : aucune écriture en clair.');
    }
    let copy;
    try {
      copy = await snapshotForDisk();
    } catch (err) {
      log.warn('Chiffrement des clés impossible, écriture annulée.', { message: err?.message });
      throw new ValidationError('Chiffrement des données impossible : aucune écriture en clair.');
    }
    const json = JSON.stringify(copy);
    try {
      // Tout le fichier est chiffre : taches et messages ne restent pas en clair sur le disque.
      const payload = encodedSecret(await encrypt(json));
      if (!payload) throw new Error('Chiffrement vide.');
      return JSON.stringify({ format: 'nexus-enc', version: DB_VERSION, payload });
    } catch (err) {
      log.warn('Chiffrement du fichier impossible, écriture annulée, aucune donnée en clair.', { message: err?.message });
      throw new ValidationError('Chiffrement des données impossible : aucune écriture en clair.');
    }
  }

  return { encodedSecret, encryptSecret, snapshotForDisk, serializeState };
}

module.exports = { createStoreCodec, dayKey, nextTempFile, replaceFile };
