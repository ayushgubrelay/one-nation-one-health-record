export const MIN_PASSWORD_LENGTH = 8;
export const MAX_PASSWORD_LENGTH = 128;
export const PASSWORD_SPECIAL_CHAR_REGEX = /[!@#$%^&*(),.?":{}|<>_\-+=~`[\]\\/;']/;

export const PASSWORD_RULES = [
  {
    key: 'minLength',
    label: `At least ${MIN_PASSWORD_LENGTH} characters`,
    test: (val = '') => typeof val === 'string' && val.length >= MIN_PASSWORD_LENGTH && val.length <= MAX_PASSWORD_LENGTH,
    message: `Password must be between ${MIN_PASSWORD_LENGTH} and ${MAX_PASSWORD_LENGTH} characters.`,
  },
  {
    key: 'uppercase',
    label: 'One uppercase letter (A-Z)',
    test: (val = '') => /[A-Z]/.test(val),
    message: 'Password must include at least one uppercase letter.',
  },
  {
    key: 'lowercase',
    label: 'One lowercase letter (a-z)',
    test: (val = '') => /[a-z]/.test(val),
    message: 'Password must include at least one lowercase letter.',
  },
  {
    key: 'digit',
    label: 'One number (0-9)',
    test: (val = '') => /\d/.test(val),
    message: 'Password must include at least one digit.',
  },
  {
    key: 'special',
    label: 'One special character (!@#$%^&*...)',
    test: (val = '') => PASSWORD_SPECIAL_CHAR_REGEX.test(val),
    message: 'Password must include at least one special character.',
  },
];

/**
 * Evaluates password rules and returns validation error message if invalid.
 */
export const validatePassword = (password = '') => {
  if (!password) {
    return { valid: false, message: 'Password is required.', checks: PASSWORD_RULES.map((r) => ({ ...r, passed: false })) };
  }
  const checks = PASSWORD_RULES.map((rule) => ({
    ...rule,
    passed: rule.test(password),
  }));
  const firstFailed = checks.find((c) => !c.passed);
  return {
    valid: !firstFailed,
    message: firstFailed ? firstFailed.message : '',
    checks,
  };
};

/**
 * Returns password strength summary (0-5 score and label).
 */
export const getPasswordStrength = (password = '') => {
  const { checks } = validatePassword(password);
  const passedCount = checks.filter((c) => c.passed).length;

  let label = 'Too Short';
  let barClass = 'bg-slate-200';
  let textClass = 'text-slate-500';

  if (passedCount === 5) {
    label = 'Strong';
    barClass = 'bg-emerald-500';
    textClass = 'text-emerald-700';
  } else if (passedCount >= 3) {
    label = 'Fair';
    barClass = 'bg-amber-500';
    textClass = 'text-amber-700';
  } else if (passedCount >= 1) {
    label = 'Weak';
    barClass = 'bg-red-500';
    textClass = 'text-red-700';
  }

  return { passedCount, total: PASSWORD_RULES.length, label, barClass, textClass, checks };
};

/**
 * Extracts a descriptive message from Axios API error payloads (including express-validator errors).
 */
export const extractApiErrorMessage = (err, fallback = 'Operation failed.') => {
  const data = err?.response?.data;
  if (Array.isArray(data?.errors) && data.errors.length > 0 && data.errors[0]?.message) {
    return data.errors[0].message;
  }
  if (data?.message) return data.message;
  return fallback;
};
