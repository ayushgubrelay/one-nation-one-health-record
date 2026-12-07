const fs = require('fs');
const path = require('path');
const HealthRecord = require('../models/HealthRecord');
const LabTest = require('../models/LabTest');
const { ROLES } = require('../config/constants');
const { uploadDir } = require('../middleware/upload');
const { findActiveConsent } = require('../utils/queryHelpers');
const { createAuditLog } = require('../middleware/auditLogger');

const resolveSafeUploadPath = (filename) => {
  const baseName = path.basename(String(filename || ''));
  if (!baseName || baseName === '.' || baseName === '..') return null;
  const fullPath = path.resolve(uploadDir, baseName);
  const resolvedRoot = path.resolve(uploadDir) + path.sep;
  if (!fullPath.startsWith(resolvedRoot)) return null;
  return { baseName, fullPath };
};

const canAccessDocumentRecord = async (user, record) => {
  if (user.role === ROLES.ADMIN) return { allowed: true };
  if (user.role === ROLES.PHARMACY) return { allowed: false, reason: 'Pharmacies cannot access raw clinical documents' };

  if (user.role === ROLES.PATIENT) {
    return { allowed: record.patient.equals(user._id) };
  }

  if (user.role === ROLES.DOCTOR) {
    if (record.createdBy.equals(user._id)) return { allowed: true };
    const consent = await findActiveConsent(record.patient, user._id, record.recordType);
    if (consent) {
      consent.accessLog.push({
        accessedBy: user._id,
        accessedAt: new Date(),
        action: 'DOWNLOAD_MEDICAL_DOCUMENT',
        resourceId: record._id,
      });
      await consent.save();
      return { allowed: true, consentId: consent._id };
    }
    return { allowed: false, reason: 'Active patient consent required' };
  }

  if (user.role === ROLES.LABORATORY) {
    if (record.createdBy.equals(user._id)) return { allowed: true };
    return { allowed: false, reason: 'Laboratory not authorized for external documents' };
  }

  return { allowed: false };
};

/**
 * GET /api/documents/:filename
 * Authenticated, consent-enforced retrieval for uploaded medical documents.
 */
const downloadDocumentByFilename = async (req, res, next) => {
  try {
    const resolved = resolveSafeUploadPath(req.params.filename);
    if (!resolved) {
      return res.status(400).json({ success: false, message: 'Invalid document filename.' });
    }

    const fileUrlVariants = [
      `/uploads/${resolved.baseName}`,
      `/api/documents/${resolved.baseName}`,
    ];

    const record = await HealthRecord.findOne({
      'documents.fileUrl': { $in: fileUrlVariants },
    });

    if (record) {
      const access = await canAccessDocumentRecord(req.user, record);
      if (!access.allowed) {
        await createAuditLog(
          req.user._id,
          'UNAUTHORIZED_DOCUMENT_ACCESS',
          'HealthRecord',
          record._id,
          { filename: resolved.baseName, reason: access.reason },
          req,
          'denied'
        );
        return res.status(403).json({
          success: false,
          message: 'Access denied. You are not authorized to access this medical document.',
        });
      }
    } else {
      const labTest = await LabTest.findOne({ reportUrl: { $in: fileUrlVariants } });
      if (!labTest) {
        return res.status(404).json({ success: false, message: 'Document record not found.' });
      }

      let labAllowed = false;
      if (req.user.role === ROLES.ADMIN) labAllowed = true;
      else if (req.user.role === ROLES.PATIENT && labTest.patient.equals(req.user._id)) labAllowed = true;
      else if (
        req.user.role === ROLES.LABORATORY &&
        ((labTest.laboratory && labTest.laboratory.equals(req.user._id)) ||
          (labTest.institution && req.user.institutionId && labTest.institution.equals(req.user.institutionId)))
      ) {
        labAllowed = true;
      } else if (req.user.role === ROLES.DOCTOR) {
        if (labTest.orderedBy.equals(req.user._id)) labAllowed = true;
        else {
          const consent = await findActiveConsent(labTest.patient, req.user._id, 'lab_report');
          labAllowed = Boolean(consent);
        }
      }

      if (!labAllowed) {
        await createAuditLog(
          req.user._id,
          'UNAUTHORIZED_DOCUMENT_ACCESS',
          'LabTest',
          labTest._id,
          { filename: resolved.baseName },
          req,
          'denied'
        );
        return res.status(403).json({
          success: false,
          message: 'Access denied to laboratory report document.',
        });
      }
    }

    if (!fs.existsSync(resolved.fullPath)) {
      return res.status(404).json({ success: false, message: 'Document file missing from storage.' });
    }

    await createAuditLog(
      req.user._id,
      'DOWNLOAD_DOCUMENT',
      'Document',
      record?._id || null,
      { filename: resolved.baseName },
      req
    );

    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Security-Policy', "default-src 'none'; sandbox");
    res.setHeader('Cache-Control', 'private, no-store');
    return res.sendFile(resolved.fullPath);
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  downloadDocumentByFilename,
  canAccessDocumentRecord,
};
