const mongoose = require('mongoose');

const DANGEROUS_KEYS = new Set(['__proto__', 'constructor', 'prototype']);

/**
 * Recursively strips MongoDB operator keys ($...) and prototype-pollution keys.
 */
const sanitizeValue = (value) => {
  if (Array.isArray(value)) {
    return value.map(sanitizeValue);
  }
  if (value && typeof value === 'object' && !(value instanceof Date)) {
    const clean = {};
    for (const [key, val] of Object.entries(value)) {
      if (DANGEROUS_KEYS.has(key) || key.startsWith('$') || key.includes('.')) {
        continue;
      }
      clean[key] = sanitizeValue(val);
    }
    return clean;
  }
  if (typeof value === 'string') {
    return value.replace(/\0/g, '').trim();
  }
  return value;
};

/**
 * Express middleware to sanitize req.body, req.query, and req.params against NoSQL injection.
 */
const sanitizeRequest = (req, _res, next) => {
  if (req.body && typeof req.body === 'object') {
    req.body = sanitizeValue(req.body);
  }
  if (req.query && typeof req.query === 'object') {
    req.query = sanitizeValue(req.query);
  }
  if (req.params && typeof req.params === 'object') {
    req.params = sanitizeValue(req.params);
  }
  next();
};

/**
 * Middleware factory to validate MongoDB ObjectId route parameters.
 */
const validateObjectIdParam = (paramName = 'id') => (req, res, next) => {
  const value = req.params?.[paramName];
  if (!value || !mongoose.Types.ObjectId.isValid(value)) {
    return res.status(400).json({
      success: false,
      message: `Invalid ${paramName} identifier format.`,
    });
  }
  return next();
};

module.exports = {
  sanitizeValue,
  sanitizeRequest,
  validateObjectIdParam,
};
