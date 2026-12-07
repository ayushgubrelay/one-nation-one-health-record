const crypto = require('crypto');

let ephemeralTestSecrets = null;

const getTestSecrets = () => {
  if (!ephemeralTestSecrets) {
    ephemeralTestSecrets = {
      jwt: crypto.randomBytes(32).toString('hex'),
      encryption: crypto.randomBytes(32).toString('hex'),
    };
  }
  return ephemeralTestSecrets;
};

const getJwtSecret = () => {
  const secret = process.env.JWT_SECRET;
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === 'test') {
    return getTestSecrets().jwt;
  }
  throw new Error(
    'FATAL SECURITY CONFIG: JWT_SECRET environment variable must be set (minimum 16 characters).'
  );
};

const getDataEncryptionSecret = () => {
  const secret = process.env.DATA_ENCRYPTION_KEY;
  if (secret && secret.length >= 16) {
    return secret;
  }
  if (process.env.NODE_ENV === 'test') {
    return getTestSecrets().encryption;
  }
  throw new Error(
    'FATAL SECURITY CONFIG: DATA_ENCRYPTION_KEY environment variable must be set (minimum 16 characters).'
  );
};

const validateSecurityConfig = () => {
  getJwtSecret();
  getDataEncryptionSecret();
};

const isDemoOtpAllowed = () =>
  process.env.NODE_ENV !== 'production' && process.env.ALLOW_DEMO_OTP === 'true';

module.exports = {
  getJwtSecret,
  getDataEncryptionSecret,
  validateSecurityConfig,
  isDemoOtpAllowed,
};
