const { validationResult } = require('express-validator');
const Consent = require('../models/Consent');
const User = require('../models/User');
const { CONSENT_STATUS } = require('../config/constants');

/**
 * Escapes special regex characters for safe case-insensitive substring queries.
 */
const escapeRegex = (str = '') => String(str).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/**
 * Parses standard page/limit pagination params safely.
 */
const parsePagination = (query = {}) => {
  const page = Math.max(1, parseInt(query.page, 10) || 1);
  const limit = Math.min(100, Math.max(1, parseInt(query.limit, 10) || 20));
  const skip = (page - 1) * limit;
  return { page, limit, skip };
};

/**
 * Validates express-validator results and sends structured 400 response if invalid.
 */
const handleValidation = (req, res) => {
  const result = validationResult(req);
  if (!result.isEmpty()) {
    const errors = result.array().map((e) => ({
      field: e.path || e.param,
      message: e.msg,
    }));
    res.status(400).json({
      success: false,
      message: errors[0]?.message || 'Validation failed',
      errors,
    });
    return false;
  }
  return true;
};

/**
 * Resolves a patient User by ObjectId, email, abhaId, or abhaAddress.
 */
const resolvePatient = async (identifier) => {
  if (!identifier) return null;
  const val = String(identifier).trim();
  if (/^[0-9a-fA-F]{24}$/.test(val)) {
    const byId = await User.findById(val);
    if (byId) return byId;
  }
  return User.findOne({
    $or: [{ abhaId: val }, { abhaAddress: val.toLowerCase() }, { email: val.toLowerCase() }],
  });
};

const RECORD_TYPE_ALIASES = {
  consultations: 'consultation',
  consultation: 'consultation',
  opconsultation: 'consultation',
  diagnoses: 'diagnosis',
  diagnosis: 'diagnosis',
  condition: 'diagnosis',
  prescriptions: 'prescription',
  prescription: 'prescription',
  'lab reports': 'lab_report',
  lab_reports: 'lab_report',
  lab_report: 'lab_report',
  diagnosticreport: 'lab_report',
  diagnostic: 'diagnostic',
  immunizations: 'immunization',
  immunization: 'immunization',
  'discharge summaries': 'discharge_summary',
  discharge_summary: 'discharge_summary',
  dischargesummary: 'discharge_summary',
};

const normalizeRecordTypes = (types = []) => {
  if (!Array.isArray(types)) return [];
  const mapped = types
    .map((t) => {
      const key = String(t || '').trim().toLowerCase();
      return RECORD_TYPE_ALIASES[key] || key.replace(/\s+/g, '_');
    })
    .filter(Boolean);
  return Array.from(new Set(mapped));
};

/**
 * Finds an active, non-expired GRANTED consent between patient and requester.
 */
const findActiveConsent = async (patientId, requesterId, recordType = null) => {
  const now = new Date();
  const query = {
    patient: patientId,
    requester: requesterId,
    status: CONSENT_STATUS.GRANTED,
    $or: [{ expiresAt: { $exists: false } }, { expiresAt: null }, { expiresAt: { $gt: now } }],
  };

  const consents = await Consent.find(query).sort({ grantedAt: -1 });
  if (!consents.length) return null;

  if (!recordType) return consents[0];

  const normalizedTarget = RECORD_TYPE_ALIASES[String(recordType).toLowerCase()] || String(recordType).toLowerCase();

  return (
    consents.find((c) => {
      const types = normalizeRecordTypes(c.healthRecordTypes);
      return (
        types.length === 0 ||
        types.includes('all') ||
        types.includes(normalizedTarget)
      );
    }) || null
  );
};

/**
 * Validates that a document/report URL uses a safe relative API path or http(s) scheme (blocks javascript:/data: XSS vectors).
 */
const isSafeDocumentUrl = (value) => {
  if (!value || typeof value !== 'string') return false;
  const trimmed = value.trim();
  if (!trimmed) return false;
  if (trimmed.startsWith('/api/documents/')) {
    return /^\/api\/documents\/[A-Za-z0-9._-]+$/.test(trimmed);
  }
  try {
    const parsed = new URL(trimmed);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
};

module.exports = {
  escapeRegex,
  parsePagination,
  handleValidation,
  resolvePatient,
  normalizeRecordTypes,
  findActiveConsent,
  isSafeDocumentUrl,
};
