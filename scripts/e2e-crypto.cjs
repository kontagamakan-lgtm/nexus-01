const crypto = require('node:crypto');

/** Chiffrement AES-256-GCM réel pour les parcours Electron locaux. */
function createRealCrypto(format = 'e2e') {
  const key = crypto.randomBytes(32);
  return {
    key,
    async encrypt(value) {
      const iv = crypto.randomBytes(12);
      const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
      const ciphertext = Buffer.concat([cipher.update(String(value), 'utf8'), cipher.final()]);
      const tag = cipher.getAuthTag();
      return `${format}.${iv.toString('base64')}.${tag.toString('base64')}.${ciphertext.toString('base64')}`;
    },
    async decrypt(value) {
      const parts = String(value).split('.');
      if (parts.length !== 4 || parts[0] !== format) throw new Error('Format chiffré inconnu.');
      const iv = Buffer.from(parts[1], 'base64');
      const tag = Buffer.from(parts[2], 'base64');
      const ciphertext = Buffer.from(parts[3], 'base64');
      if (iv.length !== 12 || tag.length !== 16) throw new Error('Enveloppe chiffrée invalide.');
      const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
      decipher.setAuthTag(tag);
      return Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
    },
  };
}

module.exports = { createRealCrypto };
