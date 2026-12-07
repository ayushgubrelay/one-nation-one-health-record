const crypto = require('crypto');
const { getDataEncryptionSecret } = require('../config/security');

const ALGORITHM = 'aes-256-gcm';

const getEncryptionKey = () => {
  const secret = getDataEncryptionSecret();
  return crypto.createHash('sha256').update(String(secret)).digest();
};

/**
 * Encrypts a string or JSON-serializable object with AES-256-GCM.
 */
const encryptPayload = (data) => {
  const key = getEncryptionKey();
  const iv = crypto.randomBytes(12);
  const plaintext = typeof data === 'string' ? data : JSON.stringify(data);

  const cipher = crypto.createCipheriv(ALGORITHM, key, iv);
  const encrypted = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()]);
  const authTag = cipher.getAuthTag();

  return {
    algorithm: 'AES-256-GCM',
    iv: iv.toString('hex'),
    authTag: authTag.toString('hex'),
    ciphertext: encrypted.toString('base64'),
    checksum: crypto.createHash('sha256').update(plaintext).digest('hex'),
  };
};

/**
 * Decrypts an AES-256-GCM encrypted payload envelope.
 */
const decryptPayload = (envelope) => {
  if (!envelope || !envelope.ciphertext || !envelope.iv || !envelope.authTag) {
    throw new Error('Invalid encrypted payload envelope.');
  }

  const key = getEncryptionKey();
  const iv = Buffer.from(envelope.iv, 'hex');
  const authTag = Buffer.from(envelope.authTag, 'hex');
  const ciphertext = Buffer.from(envelope.ciphertext, 'base64');

  const decipher = crypto.createDecipheriv(ALGORITHM, key, iv);
  decipher.setAuthTag(authTag);

  const decrypted = Buffer.concat([decipher.update(ciphertext), decipher.final()]).toString('utf8');
  try {
    return JSON.parse(decrypted);
  } catch {
    return decrypted;
  }
};

/**
 * Computes a SHA-256 integrity hash for health record verification.
 */
const computeIntegrityHash = (data) => {
  const serialized = typeof data === 'string' ? data : JSON.stringify(data);
  return crypto.createHash('sha256').update(serialized).digest('hex');
};

/**
 * Checks whether a value is an AES-256-GCM field envelope persisted in MongoDB.
 */
const isEncryptedEnvelope = (value) =>
  Boolean(
    value &&
      typeof value === 'object' &&
      !Array.isArray(value) &&
      value.__encrypted === true &&
      value.algorithm === 'AES-256-GCM' &&
      typeof value.ciphertext === 'string' &&
      typeof value.iv === 'string' &&
      typeof value.authTag === 'string'
  );

/**
 * Encrypts a sensitive clinical field into an AES-256-GCM envelope.
 */
const encryptField = (value) => {
  if (value === undefined || value === null) return value;
  if (isEncryptedEnvelope(value)) return value;
  return {
    __encrypted: true,
    version: 1,
    ...encryptPayload(value),
  };
};

/**
 * Decrypts a persisted AES-256-GCM field envelope; passes through legacy plaintext safely.
 */
const decryptField = (value) => {
  if (!isEncryptedEnvelope(value)) return value;
  try {
    return decryptPayload(value);
  } catch (err) {
    const error = new Error('Unable to decrypt protected clinical data payload.');
    error.statusCode = 500;
    error.cause = err;
    throw error;
  }
};

/**
 * Clones and decrypts a HealthRecord document strictly after authorization succeeds.
 */
const decryptHealthRecord = (record) => {
  if (!record) return record;
  const obj = typeof record.toObject === 'function' ? record.toObject() : { ...record };
  if (isEncryptedEnvelope(obj.data)) {
    obj.data = decryptField(obj.data) || {};
  }
  return obj;
};

/**
 * Clones and decrypts a LabTest document strictly after authorization succeeds.
 */
const decryptLabTest = (labTest) => {
  if (!labTest) return labTest;
  const obj = typeof labTest.toObject === 'function' ? labTest.toObject() : { ...labTest };
  if (isEncryptedEnvelope(obj.encryptedClinicalData)) {
    const clinical = decryptField(obj.encryptedClinicalData) || {};
    if (clinical.results !== undefined && obj.results === undefined) {
      obj.results = clinical.results;
    }
    if (
      Array.isArray(clinical.parameters) &&
      clinical.parameters.length > 0 &&
      (!Array.isArray(obj.parameters) || obj.parameters.length === 0)
    ) {
      obj.parameters = clinical.parameters;
    }
    if (clinical.interpretation !== undefined && obj.interpretation === undefined) {
      obj.interpretation = clinical.interpretation;
    }
  }
  delete obj.encryptedClinicalData;
  return obj;
};

module.exports = {
  encryptPayload,
  decryptPayload,
  computeIntegrityHash,
  isEncryptedEnvelope,
  encryptField,
  decryptField,
  decryptHealthRecord,
  decryptLabTest,
};
