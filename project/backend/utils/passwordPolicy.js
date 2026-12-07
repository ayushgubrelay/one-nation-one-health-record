const { body } = require('express-validator');

const MIN_PASSWORD_LENGTH = 8;
const MAX_PASSWORD_LENGTH = 128;
const PASSWORD_SPECIAL_CHAR_REGEX = /[!@#$%^&*(),.?":{}|<>_\-+=~`[\]\\/;']/;

const PASSWORD_RULES = [
  {
    key: 'minLength',
    test: (val) => typeof val === 'string' && val.length >= MIN_PASSWORD_LENGTH,
    message: `Password must be at least ${MIN_PASSWORD_LENGTH} characters long`,
  },
  {
    key: 'maxLength',
    test: (val) => typeof val === 'string' && val.length <= MAX_PASSWORD_LENGTH,
    message: `Password cannot exceed ${MAX_PASSWORD_LENGTH} characters`,
  },
  {
    key: 'uppercase',
    test: (val) => /[A-Z]/.test(val),
    message: 'Password must contain at least one uppercase letter',
  },
  {
    key: 'lowercase',
    test: (val) => /[a-z]/.test(val),
    message: 'Password must contain at least one lowercase letter',
  },
  {
    key: 'digit',
    test: (val) => /\d/.test(val),
    message: 'Password must contain at least one digit',
  },
  {
    key: 'special',
    test: (val) => PASSWORD_SPECIAL_CHAR_REGEX.test(val),
    message: 'Password must contain at least one special character',
  },
];

/**
 * Validates plaintext password strength against the platform policy.
 */
const validatePasswordStrength = (password) => {
  if (typeof password !== 'string' || !password) {
    return {
      valid: false,
      errors: ['Password is required'],
      message: 'Password is required',
    };
  }

  const errors = PASSWORD_RULES.filter((rule) => !rule.test(password)).map((r) => r.message);
  return {
    valid: errors.length === 0,
    errors,
    message: errors[0] || null,
  };
};

/**
 * Reusable express-validator chain enforcing the platform password policy.
 */
const expressPasswordValidator = (fieldName = 'password', { optional = false } = {}) => {
  const chain = body(fieldName);
  if (optional) {
    chain.optional({ values: 'falsy' });
  }
  return chain.custom((value) => {
    const result = validatePasswordStrength(value);
    if (!result.valid) {
      throw new Error(result.message);
    }
    return true;
  });
};

module.exports = {
  MIN_PASSWORD_LENGTH,
  MAX_PASSWORD_LENGTH,
  PASSWORD_SPECIAL_CHAR_REGEX,
  PASSWORD_RULES,
  validatePasswordStrength,
  expressPasswordValidator,
};
