const { v4: uuidv4 } = require('uuid');
const Consent = require('../models/Consent');
const User = require('../models/User');
const { ROLES, CONSENT_STATUS } = require('../config/constants');
const { createAuditLog } = require('../middleware/auditLogger');
const { parsePagination, resolvePatient, normalizeRecordTypes } = require('../utils/queryHelpers');
const { serializeConsent, toTitleCase } = require('../utils/serializers');

/**
 * GET /api/consent & /api/consents
 */
const getConsents = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.user.role === ROLES.PATIENT) {
      filter.patient = req.user._id;
    } else if (req.user.role !== ROLES.ADMIN) {
      filter.requester = req.user._id;
    }

    if (req.query.status) {
      filter.status = req.query.status;
    }

    const [consentsRaw, total] = await Promise.all([
      Consent.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('patient', 'name abhaId abhaAddress phone')
        .populate('requester', 'name role email specialization institutionName'),
      Consent.countDocuments(filter),
    ]);

    const consents = consentsRaw.map(serializeConsent);

    return res.status(200).json({
      success: true,
      consents,
      data: consents,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

const getPendingConsents = async (req, res, next) => {
  req.query.status = CONSENT_STATUS.PENDING;
  return getConsents(req, res, next);
};

const getActiveConsents = async (req, res, next) => {
  req.query.status = CONSENT_STATUS.GRANTED;
  return getConsents(req, res, next);
};

const getDoctorConsentRequests = async (req, res, next) => {
  return getConsents(req, res, next);
};

const getAccessLogs = async (req, res, next) => {
  try {
    const filter =
      req.user.role === ROLES.PATIENT
        ? { patient: req.user._id }
        : req.user.role === ROLES.ADMIN
        ? {}
        : { requester: req.user._id };

    const consents = await Consent.find(filter)
      .populate('accessLog.accessedBy', 'name role institutionName')
      .populate('requester', 'name role institutionName');

    const logs = [];
    consents.forEach((c) => {
      (c.accessLog || []).forEach((entry, idx) => {
        const actor = entry.accessedBy || c.requester;
        logs.push({
          id: `${c._id.toString()}-${idx}`,
          accessorName: actor?.name || 'Healthcare Provider',
          accessorRole: actor?.role || c.requesterRole || 'doctor',
          institution: actor?.institutionName || 'ABDM Network Facility',
          recordType: (c.healthRecordTypes || []).map(toTitleCase).join(', ') || 'Health Records',
          action: entry.action,
          consentId: c.consentArtifactId || c._id.toString(),
          timestamp: entry.accessedAt || c.updatedAt,
        });
      });
    });

    logs.sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp));

    return res.status(200).json({ success: true, logs, data: logs });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/consent/:id/access-log
 */
const getConsentAccessLog = async (req, res, next) => {
  try {
    const consent = await Consent.findById(req.params.id)
      .populate('patient', 'name abhaId abhaAddress')
      .populate('requester', 'name role institutionName')
      .populate('accessLog.accessedBy', 'name role email institutionName');

    if (!consent) {
      return res.status(404).json({ success: false, message: 'Consent record not found.' });
    }

    const canView =
      req.user.role === ROLES.ADMIN ||
      consent.patient._id.equals(req.user._id) ||
      consent.requester._id.equals(req.user._id);

    if (!canView) {
      return res.status(403).json({ success: false, message: 'Not authorized to view this consent access log.' });
    }

    return res.status(200).json({
      success: true,
      consentId: consent._id,
      status: consent.status,
      accessLog: consent.accessLog,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/consent & /api/consents/request
 */
const createConsent = async (req, res, next) => {
  try {
    const {
      patientId,
      patientAbhaId,
      requesterId,
      purpose,
      healthRecordTypes,
      recordTypes,
      expiresAt,
      hipId,
      hiuId,
    } = req.body;

    if (!purpose) {
      return res.status(400).json({ success: false, message: 'Consent purpose is required.' });
    }

    const rawTypes = healthRecordTypes || recordTypes || ['consultation', 'prescription', 'lab_report', 'diagnosis'];
    const normalizedTypes = normalizeRecordTypes(rawTypes);

    let patientDoc = null;
    let requesterDoc = null;

    if (req.user.role === ROLES.PATIENT) {
      patientDoc = req.user;
      if (!requesterId) {
        return res.status(400).json({ success: false, message: 'requesterId is required when patient creates consent.' });
      }
      requesterDoc = await User.findById(requesterId);
      if (!requesterDoc) {
        return res.status(404).json({ success: false, message: 'Requester provider not found.' });
      }
    } else {
      requesterDoc = req.user;
      patientDoc = await resolvePatient(patientId || patientAbhaId);
      if (!patientDoc || patientDoc.role !== ROLES.PATIENT) {
        return res.status(404).json({ success: false, message: 'Patient not found.' });
      }
    }

    const expiryDate = expiresAt
      ? new Date(expiresAt)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    if (Number.isNaN(expiryDate.getTime()) || expiryDate <= new Date()) {
      return res.status(400).json({
        success: false,
        message: 'Consent expiresAt must be a valid future date/time.',
      });
    }

    const consent = await Consent.create({
      patient: patientDoc._id,
      requester: requesterDoc._id,
      requesterRole: requesterDoc.role,
      purpose,
      healthRecordTypes: normalizedTypes.length ? normalizedTypes : ['consultation', 'prescription', 'lab_report'],
      status: CONSENT_STATUS.PENDING,
      expiresAt: expiryDate,
      hipId: hipId || 'HIP-PLATFORM-01',
      hiuId: hiuId || 'HIU-PLATFORM-01',
      consentArtifactId: `ART-${uuidv4().slice(0, 12)}`,
    });

    await consent.populate([
      { path: 'patient', select: 'name abhaId abhaAddress' },
      { path: 'requester', select: 'name role email specialization institutionName' },
    ]);

    await createAuditLog(
      req.user._id,
      'CREATE_CONSENT_REQUEST',
      'Consent',
      consent._id,
      { patientId: patientDoc._id, requesterId: requesterDoc._id, purpose },
      req
    );

    const serialized = serializeConsent(consent);

    return res.status(201).json({
      success: true,
      message: 'Consent request created successfully',
      consent: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT/PATCH /api/consent/:id/grant
 */
const grantConsent = async (req, res, next) => {
  try {
    const consent = await Consent.findById(req.params.id);
    if (!consent) {
      return res.status(404).json({ success: false, message: 'Consent request not found.' });
    }

    if (req.user.role !== ROLES.ADMIN && !consent.patient.equals(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Only the patient can grant this consent.' });
    }

    if (consent.status === CONSENT_STATUS.REVOKED) {
      return res.status(400).json({
        success: false,
        message: 'Revoked consent cannot be re-granted. Please create a new consent request.',
      });
    }

    consent.status = CONSENT_STATUS.GRANTED;
    consent.grantedAt = new Date();
    if (req.body.expiresAt) {
      consent.expiresAt = new Date(req.body.expiresAt);
    } else if (!consent.expiresAt) {
      consent.expiresAt = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);
    }
    const requestedTypes = req.body.healthRecordTypes || req.body.recordTypes;
    if (Array.isArray(requestedTypes) && requestedTypes.length > 0) {
      consent.healthRecordTypes = normalizeRecordTypes(requestedTypes);
    }
    if (!consent.consentArtifactId) {
      consent.consentArtifactId = `ART-${uuidv4().slice(0, 12)}`;
    }

    consent.accessLog.push({
      accessedBy: req.user._id,
      accessedAt: new Date(),
      action: 'CONSENT_GRANTED',
    });

    await consent.save();
    await consent.populate([
      { path: 'patient', select: 'name abhaId abhaAddress' },
      { path: 'requester', select: 'name role specialization institutionName' },
    ]);

    await createAuditLog(
      req.user._id,
      'GRANT_CONSENT',
      'Consent',
      consent._id,
      { consentArtifactId: consent.consentArtifactId, expiresAt: consent.expiresAt },
      req
    );

    const serialized = serializeConsent(consent);

    return res.status(200).json({
      success: true,
      message: 'Consent granted successfully',
      consent: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT/PATCH /api/consent/:id/revoke
 */
const revokeConsent = async (req, res, next) => {
  try {
    const consent = await Consent.findById(req.params.id);
    if (!consent) {
      return res.status(404).json({ success: false, message: 'Consent record not found.' });
    }

    if (req.user.role !== ROLES.ADMIN && !consent.patient.equals(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Only the patient can revoke this consent.' });
    }

    consent.status = CONSENT_STATUS.REVOKED;
    consent.revokedAt = new Date();
    consent.accessLog.push({
      accessedBy: req.user._id,
      accessedAt: new Date(),
      action: 'CONSENT_REVOKED',
    });

    await consent.save();
    await consent.populate([
      { path: 'patient', select: 'name abhaId abhaAddress' },
      { path: 'requester', select: 'name role specialization institutionName' },
    ]);

    await createAuditLog(
      req.user._id,
      'REVOKE_CONSENT',
      'Consent',
      consent._id,
      { reason: req.body.reason || 'Revoked by patient' },
      req
    );

    const serialized = serializeConsent(consent);

    return res.status(200).json({
      success: true,
      message: 'Consent revoked successfully',
      consent: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT/PATCH /api/consent/:id/deny
 */
const denyConsent = async (req, res, next) => {
  try {
    const consent = await Consent.findById(req.params.id);
    if (!consent) {
      return res.status(404).json({ success: false, message: 'Consent request not found.' });
    }

    if (req.user.role !== ROLES.ADMIN && !consent.patient.equals(req.user._id)) {
      return res.status(403).json({ success: false, message: 'Only the patient can deny this consent request.' });
    }

    consent.status = CONSENT_STATUS.DENIED;
    consent.deniedAt = new Date();
    consent.accessLog.push({
      accessedBy: req.user._id,
      accessedAt: new Date(),
      action: 'CONSENT_DENIED',
    });

    await consent.save();
    await consent.populate([
      { path: 'patient', select: 'name abhaId abhaAddress' },
      { path: 'requester', select: 'name role specialization institutionName' },
    ]);

    await createAuditLog(
      req.user._id,
      'DENY_CONSENT',
      'Consent',
      consent._id,
      { reason: req.body.reason || 'Denied by patient' },
      req
    );

    const serialized = serializeConsent(consent);

    return res.status(200).json({
      success: true,
      message: 'Consent request denied',
      consent: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getConsents,
  getPendingConsents,
  getActiveConsents,
  getDoctorConsentRequests,
  getAccessLogs,
  getConsentAccessLog,
  createConsent,
  grantConsent,
  revokeConsent,
  denyConsent,
};
