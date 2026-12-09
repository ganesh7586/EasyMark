/**
 * Cross-Service AES-256-GCM Credential Encryption Utility.
 * Produces payloads identical to and interoperable with ai-service/app/core/crypto.py.
 */

const crypto = require('crypto');
const config = require('./environment');

function deriveAesKey(secretOverride = null) {
  const raw = secretOverride || config.integrationEncryptionKey;
  if (!raw) {
    throw new Error('Missing integration encryption key.');
  }
  return crypto.createHash('sha256').update(String(raw), 'utf8').digest();
}

function encryptSecret(plaintext, secretOverride = null) {
  if (plaintext === null || plaintext === undefined) {
    throw new Error('Cannot encrypt null or undefined secret.');
  }
  const key = deriveAesKey(secretOverride);
  const iv = crypto.randomBytes(12);
  const cipher = crypto.createCipheriv('aes-256-gcm', key, iv);
  const encrypted = Buffer.concat([
    cipher.update(String(plaintext), 'utf8'),
    cipher.final(),
  ]);
  const tag = cipher.getAuthTag();

  return {
    v: 1,
    iv: iv.toString('base64'),
    tag: tag.toString('base64'),
    ciphertext: encrypted.toString('base64'),
  };
}

function decryptSecret(payload, secretOverride = null) {
  if (!payload || !payload.iv || !payload.tag || !payload.ciphertext) {
    throw new Error('Invalid encrypted secret payload structure.');
  }
  const key = deriveAesKey(secretOverride);
  const iv = Buffer.from(payload.iv, 'base64');
  const tag = Buffer.from(payload.tag, 'base64');
  const ciphertext = Buffer.from(payload.ciphertext, 'base64');

  const decipher = crypto.createDecipheriv('aes-256-gcm', key, iv);
  decipher.setAuthTag(tag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]);
  return decrypted.toString('utf8');
}

module.exports = {
  deriveAesKey,
  encryptSecret,
  decryptSecret,
};
