const { v4: uuidv4 } = require('uuid');
const HealthRecord = require('../models/HealthRecord');
const Consent = require('../models/Consent');
const Prescription = require('../models/Prescription');
const LabTest = require('../models/LabTest');
const PlatformSetting = require('../models/PlatformSetting');
const { ROLES, CONSENT_STATUS } = require('../config/constants');
const { createAuditLog } = require('../middleware/auditLogger');
const { decryptHealthRecord, decryptLabTest } = require('../utils/encryption');
const {
  healthRecordToFHIR,
  toFHIRPatient,
  toFHIRBundle,
  validateFHIRBundle,
} = require('../utils/fhirHelper');
const {
  escapeRegex,
  parsePagination,
  resolvePatient,
  findActiveConsent,
} = require('../utils/queryHelpers');

const DEFAULT_FHIR_TYPE_MAP = {
  consultation: 'Condition',
  diagnosis: 'Condition',
  prescription: 'MedicationRequest',
  lab_report: 'DiagnosticReport',
  diagnostic: 'DiagnosticReport',
  imaging: 'DiagnosticReport',
  discharge_summary: 'DocumentReference',
  immunization: 'DocumentReference',
  vital_signs: 'Observation',
  allergy: 'Condition',
  procedure: 'DocumentReference',
  wellness: 'DocumentReference',
  other: 'DocumentReference',
};

const verifyRecordReadAccess = async (user, record, actionLabel) => {
  if (user.role === ROLES.ADMIN) return { allowed: true };
  if (record.patient._id.equals(user._id)) return { allowed: true };
  if (record.createdBy._id.equals(user._id)) return { allowed: true };

  const activeConsent = await findActiveConsent(
    record.patient._id,
    user._id,
    record.recordType
  );
  if (activeConsent) {
    activeConsent.accessLog.push({
      accessedBy: user._id,
      accessedAt: new Date(),
      action: actionLabel,
      resourceId: record._id,
    });
    await activeConsent.save();
    return { allowed: true, consentId: activeConsent._id };
  }

  return { allowed: false };
};

/**
 * GET /api/health-records
 */
const getHealthRecords = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.user.role === ROLES.PATIENT) {
      filter.patient = req.user._id;
    } else if (req.user.role === ROLES.ADMIN) {
      if (req.query.patientId) filter.patient = req.query.patientId;
    } else {
      // Provider role: show records created by this user or authorized via active consent
      const activeConsents = await Consent.find({
        requester: req.user._id,
        status: CONSENT_STATUS.GRANTED,
        $or: [{ expiresAt: null }, { expiresAt: { $gt: new Date() } }],
      }).select('patient healthRecordTypes');

      const consentedConditions = activeConsents.map((c) => {
        const cond = { patient: c.patient };
        if (
          Array.isArray(c.healthRecordTypes) &&
          c.healthRecordTypes.length > 0 &&
          !c.healthRecordTypes.includes('all')
        ) {
          cond.recordType = { $in: c.healthRecordTypes };
        }
        return cond;
      });

      const accessBranches = [{ createdBy: req.user._id }, ...consentedConditions];
      if (req.query.patientId) {
        filter.$and = [{ patient: req.query.patientId }, { $or: accessBranches }];
      } else {
        filter.$or = accessBranches;
      }
    }

    if (req.query.recordType) filter.recordType = req.query.recordType;
    if (req.query.tag) filter.tags = req.query.tag;
    if (req.query.search) {
      const regex = new RegExp(escapeRegex(req.query.search), 'i');
      filter.$and = filter.$and || [];
      filter.$and.push({ $or: [{ title: regex }, { description: regex }, { tags: regex }] });
    }

    const [records, total] = await Promise.all([
      HealthRecord.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('patient', 'name abhaId abhaAddress gender dob')
        .populate('createdBy', 'name role specialization')
        .populate('institution', 'name type'),
      HealthRecord.countDocuments(filter),
    ]);

    const decryptedRecords = records.map(decryptHealthRecord);

    return res.status(200).json({
      success: true,
      records: decryptedRecords,
      pagination: {
        page,
        limit,
        total,
        pages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/health-records/:id
 */
const getHealthRecordById = async (req, res, next) => {
  try {
    const record = await HealthRecord.findById(req.params.id)
      .populate('patient', 'name abhaId abhaAddress email phone gender dob address')
      .populate('createdBy', 'name role specialization registrationNumber')
      .populate('institution', 'name type registrationId hipId');

    if (!record) {
      return res.status(404).json({
        success: false,
        message: 'Health record not found.',
      });
    }

    const access = await verifyRecordReadAccess(req.user, record, 'VIEW_HEALTH_RECORD');
    if (!access.allowed) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Valid patient consent is required to view this record.',
      });
    }

    await createAuditLog(
      req.user._id,
      'VIEW_HEALTH_RECORD',
      'HealthRecord',
      record._id,
      { consentId: access.consentId || null },
      req
    );

    const decryptedRecord = decryptHealthRecord(record);

    return res.status(200).json({
      success: true,
      record: decryptedRecord,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/health-records/:id/fhir
 */
const getHealthRecordFHIR = async (req, res, next) => {
  try {
    const record = await HealthRecord.findById(req.params.id)
      .populate('patient', 'name abhaId abhaAddress email phone gender dob address updatedAt isActive')
      .populate('createdBy', 'name role specialization registrationNumber')
      .populate('institution', 'name type registrationId hipId');

    if (!record) {
      return res.status(404).json({
        success: false,
        message: 'Health record not found.',
      });
    }

    const access = await verifyRecordReadAccess(req.user, record, 'EXPORT_FHIR_RECORD');
    if (!access.allowed) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. Valid patient consent is required to export FHIR data.',
      });
    }

    const [linkedPrescription, linkedLabTest] = await Promise.all([
      Prescription.findOne({ healthRecord: record._id })
        .populate('patient', 'name abhaId abhaAddress')
        .populate('doctor', 'name specialization'),
      LabTest.findOne({ healthRecord: record._id })
        .populate('patient', 'name abhaId abhaAddress')
        .populate('laboratory', 'name institutionName')
        .populate('institution', 'name type'),
    ]);

    const decryptedRecord = decryptHealthRecord(record);
    const decryptedLab = linkedLabTest ? decryptLabTest(linkedLabTest) : null;

    const fhirResource = healthRecordToFHIR(decryptedRecord, {
      prescription: linkedPrescription,
      labTest: decryptedLab,
    });
    const fhirPatient = toFHIRPatient(record.patient);
    const fhirBundle = toFHIRBundle([fhirPatient, fhirResource], 'collection');
    const fhirValidation = validateFHIRBundle(fhirBundle);

    if (!fhirValidation.valid) {
      const settings = await PlatformSetting.findOne({ key: 'global' }).lean();
      if (settings?.fhirStrictValidation !== false) {
        return res.status(422).json({
          success: false,
          message: 'FHIR R4 validation failed for generated bundle.',
          fhirValidation,
        });
      }
    }

    await createAuditLog(
      req.user._id,
      'EXPORT_FHIR_RECORD',
      'HealthRecord',
      record._id,
      { fhirResourceType: fhirResource.resourceType, valid: fhirValidation.valid },
      req
    );

    return res.status(200).json({
      success: true,
      resourceType: fhirResource.resourceType,
      fhirResource,
      fhirBundle,
      fhirValidation,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/health-records
 */
const createHealthRecord = async (req, res, next) => {
  try {
    const {
      patientId,
      patient: patientIdentifier,
      recordType,
      title,
      description,
      data,
      fhirResourceType,
      institution,
      isConfidential = false,
      tags,
      documents: bodyDocuments,
    } = req.body;

    let targetPatientId = req.user._id;
    if (req.user.role !== ROLES.PATIENT) {
      const patient = await resolvePatient(patientId || patientIdentifier);
      if (!patient || patient.role !== ROLES.PATIENT) {
        return res.status(404).json({
          success: false,
          message: 'Valid patient reference is required.',
        });
      }
      if (req.user.role === ROLES.DOCTOR) {
        const activeConsent = await findActiveConsent(patient._id, req.user._id, recordType);
        if (!activeConsent) {
          await createAuditLog(
            req.user._id,
            'UNAUTHORIZED_CLINICAL_WRITE',
            'HealthRecord',
            patient._id,
            { action: 'CREATE_HEALTH_RECORD' },
            req,
            'denied'
          );
          return res.status(403).json({
            success: false,
            consentRequired: true,
            message: 'Active patient consent is required to create clinical health records.',
          });
        }
      }
      targetPatientId = patient._id;
    }

    let parsedData = data || {};
    if (typeof parsedData === 'string') {
      try {
        parsedData = JSON.parse(parsedData);
      } catch (_err) {
        parsedData = { raw: parsedData };
      }
    }

    const parsedTags = Array.isArray(tags)
      ? tags
      : typeof tags === 'string' && tags.trim()
      ? tags.split(',').map((t) => t.trim())
      : [];

    const documents = Array.isArray(bodyDocuments) ? [...bodyDocuments] : [];
    if (req.file) {
      documents.push({
        fileName: req.file.originalname,
        fileUrl: `/api/documents/${req.file.filename}`,
        fileType: req.file.mimetype,
        uploadedAt: new Date(),
      });
    } else if (req.files && typeof req.files === 'object') {
      Object.values(req.files)
        .flat()
        .forEach((f) => {
          documents.push({
            fileName: f.originalname,
            fileUrl: `/api/documents/${f.filename}`,
            fileType: f.mimetype,
            uploadedAt: new Date(),
          });
        });
    }

    const resolvedFhirType = fhirResourceType || DEFAULT_FHIR_TYPE_MAP[recordType] || 'DocumentReference';

    const record = await HealthRecord.create({
      patient: targetPatientId,
      recordType,
      title,
      description,
      data: parsedData,
      fhirResourceType: resolvedFhirType,
      fhirResourceId: `rec-${uuidv4().slice(0, 10)}`,
      createdBy: req.user._id,
      institution: institution || req.user.institutionId,
      documents,
      isConfidential: isConfidential === true || isConfidential === 'true',
      tags: parsedTags,
    });

    await record.populate([
      { path: 'patient', select: 'name abhaId abhaAddress' },
      { path: 'createdBy', select: 'name role specialization' },
      { path: 'institution', select: 'name type' },
    ]);

    await createAuditLog(
      req.user._id,
      'CREATE_HEALTH_RECORD',
      'HealthRecord',
      record._id,
      { patientId: targetPatientId, recordType: record.recordType },
      req
    );

    return res.status(201).json({
      success: true,
      message: 'Health record created successfully',
      record: decryptHealthRecord(record),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/health-records/:id
 */
const updateHealthRecord = async (req, res, next) => {
  try {
    const record = await HealthRecord.findById(req.params.id);
    if (!record) {
      return res.status(404).json({
        success: false,
        message: 'Health record not found.',
      });
    }

    const isAuthorOrAdmin =
      req.user.role === ROLES.ADMIN ||
      record.createdBy.equals(req.user._id);

    if (!isAuthorOrAdmin) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_RECORD_MODIFICATION',
        'HealthRecord',
        record._id,
        { reason: 'Only the record author or administrator may modify this record' },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        message: 'Not authorized to modify this clinical health record.',
      });
    }

    const updatableFields = [
      'title',
      'description',
      'data',
      'recordType',
      'fhirResourceType',
      'isConfidential',
      'tags',
      'documents',
    ];

    updatableFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        record[field] = req.body[field];
      }
    });

    if (req.file) {
      record.documents.push({
        fileName: req.file.originalname,
        fileUrl: `/api/documents/${req.file.filename}`,
        fileType: req.file.mimetype,
        uploadedAt: new Date(),
      });
    }

    await record.save();

    await createAuditLog(
      req.user._id,
      'UPDATE_HEALTH_RECORD',
      'HealthRecord',
      record._id,
      { title: record.title },
      req
    );

    return res.status(200).json({
      success: true,
      message: 'Health record updated successfully',
      record: decryptHealthRecord(record),
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getHealthRecords,
  getHealthRecordById,
  getHealthRecordFHIR,
  createHealthRecord,
  updateHealthRecord,
};
