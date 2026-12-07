const { v4: uuidv4 } = require('uuid');
const HealthRecord = require('../models/HealthRecord');
const Prescription = require('../models/Prescription');
const LabTest = require('../models/LabTest');
const Appointment = require('../models/Appointment');
const Consent = require('../models/Consent');
const AuditLog = require('../models/AuditLog');
const {
  APPOINTMENT_STATUS,
  CONSENT_STATUS,
  PRESCRIPTION_STATUS,
  TEST_STATUS,
} = require('../config/constants');
const { escapeRegex, parsePagination } = require('../utils/queryHelpers');
const {
  serializeUser,
  serializeHealthRecord,
  serializePrescription,
  serializeLabTest,
  serializeAppointment,
  serializeConsent,
  toTitleCase,
} = require('../utils/serializers');
const { healthRecordToFHIR, toFHIRPatient, toFHIRBundle } = require('../utils/fhirHelper');
const { createAuditLog } = require('../middleware/auditLogger');

const buildMonthlyActivity = (records, labTests) => {
  const months = [];
  const now = new Date();
  for (let i = 5; i >= 0; i -= 1) {
    const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    const label = d.toLocaleString('en-US', { month: 'short' });
    months.push({ key, month: label, visits: 0, labTests: 0 });
  }
  const map = new Map(months.map((m) => [m.key, m]));
  records.forEach((r) => {
    const d = new Date(r.createdAt || Date.now());
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (map.has(key)) map.get(key).visits += 1;
  });
  labTests.forEach((t) => {
    const d = new Date(t.createdAt || Date.now());
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
    if (map.has(key)) map.get(key).labTests += 1;
  });
  return months.map(({ month, visits, labTests: lt }) => ({ month, visits, labTests: lt }));
};

/**
 * GET /api/patients/dashboard & /api/patients/overview
 */
const getDashboard = async (req, res, next) => {
  try {
    const patientId = req.user._id;
    const now = new Date();

    const [
      allRecords,
      allLabTests,
      activePrescriptions,
      pendingLabTests,
      completedLabTests,
      upcomingAppointmentsCount,
      activeConsentsCount,
      pendingConsentsCount,
      recentRecordsRaw,
      upcomingAppointmentsRaw,
      pendingConsentRequestsRaw,
      recentPrescriptionsRaw,
    ] = await Promise.all([
      HealthRecord.find({ patient: patientId }).select('recordType createdAt'),
      LabTest.find({ patient: patientId }).select('createdAt status'),
      Prescription.countDocuments({
        patient: patientId,
        status: { $in: [PRESCRIPTION_STATUS.ACTIVE, PRESCRIPTION_STATUS.PENDING, PRESCRIPTION_STATUS.VERIFIED] },
      }),
      LabTest.countDocuments({
        patient: patientId,
        status: { $in: [TEST_STATUS.ORDERED, TEST_STATUS.REQUESTED, TEST_STATUS.SAMPLE_COLLECTED, TEST_STATUS.IN_PROGRESS] },
      }),
      LabTest.countDocuments({ patient: patientId, status: TEST_STATUS.COMPLETED }),
      Appointment.countDocuments({
        patient: patientId,
        dateTime: { $gte: now },
        status: { $in: [APPOINTMENT_STATUS.SCHEDULED, APPOINTMENT_STATUS.CONFIRMED] },
      }),
      Consent.countDocuments({ patient: patientId, status: CONSENT_STATUS.GRANTED }),
      Consent.countDocuments({ patient: patientId, status: CONSENT_STATUS.PENDING }),
      HealthRecord.find({ patient: patientId })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('createdBy', 'name role specialization institutionName')
        .populate('institution', 'name type'),
      Appointment.find({
        patient: patientId,
        dateTime: { $gte: now },
        status: { $in: [APPOINTMENT_STATUS.SCHEDULED, APPOINTMENT_STATUS.CONFIRMED] },
      })
        .sort({ dateTime: 1 })
        .limit(5)
        .populate('doctor', 'name specialization institutionName')
        .populate('institution', 'name type'),
      Consent.find({ patient: patientId, status: CONSENT_STATUS.PENDING })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('requester', 'name role specialization institutionName')
        .populate('patient', 'name abhaId'),
      Prescription.find({ patient: patientId })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('doctor', 'name specialization institutionName')
        .populate('patient', 'name abhaId'),
    ]);

    const categoryMap = new Map();
    allRecords.forEach((r) => {
      const label = toTitleCase(r.recordType || 'other');
      categoryMap.set(label, (categoryMap.get(label) || 0) + 1);
    });
    const recordsByCategory = Array.from(categoryMap.entries()).map(([label, count]) => ({
      label,
      count,
    }));

    const monthlyActivity = buildMonthlyActivity(allRecords, allLabTests);

    const payload = {
      patient: serializeUser(req.user),
      stats: {
        totalRecords: allRecords.length,
        activePrescriptions,
        pendingLabTests,
        completedLabTests,
        upcomingAppointments: upcomingAppointmentsCount,
        activeConsents: activeConsentsCount,
        pendingConsents: pendingConsentsCount,
      },
      recordsByCategory,
      monthlyActivity,
      recentRecords: recentRecordsRaw.map(serializeHealthRecord),
      upcomingAppointments: upcomingAppointmentsRaw.map(serializeAppointment),
      pendingConsentRequests: pendingConsentRequestsRaw.map(serializeConsent),
      recentPrescriptions: recentPrescriptionsRaw.map(serializePrescription),
    };

    return res.status(200).json({
      success: true,
      ...payload,
      data: payload,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/patients/medical-history
 */
const getMedicalHistory = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { patient: req.user._id };

    if (req.query.recordType) filter.recordType = req.query.recordType;

    if (req.query.startDate || req.query.endDate) {
      filter.createdAt = {};
      if (req.query.startDate) filter.createdAt.$gte = new Date(req.query.startDate);
      if (req.query.endDate) filter.createdAt.$lte = new Date(req.query.endDate);
    }

    if (req.query.search) {
      const regex = new RegExp(escapeRegex(req.query.search), 'i');
      filter.$or = [{ title: regex }, { description: regex }, { tags: regex }];
    }

    const [recordsRaw, total] = await Promise.all([
      HealthRecord.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('createdBy', 'name role specialization registrationNumber institutionName')
        .populate('institution', 'name type'),
      HealthRecord.countDocuments(filter),
    ]);

    const records = recordsRaw.map(serializeHealthRecord);

    return res.status(200).json({
      success: true,
      records,
      data: records,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/patients/records/:id
 */
const getRecordById = async (req, res, next) => {
  try {
    const record = await HealthRecord.findOne({
      _id: req.params.id,
      patient: req.user._id,
    })
      .populate('createdBy', 'name role specialization institutionName')
      .populate('institution', 'name type');

    if (!record) {
      return res.status(404).json({ success: false, message: 'Health record not found.' });
    }

    const serialized = serializeHealthRecord(record);
    return res.status(200).json({ success: true, record: serialized, data: serialized });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/patients/records
 */
const uploadPatientRecord = async (req, res, next) => {
  try {
    const documents = [];
    if (req.file) {
      documents.push({
        fileName: req.file.originalname,
        fileUrl: `/api/documents/${req.file.filename}`,
        fileType: req.file.mimetype,
        uploadedAt: new Date(),
      });
    }

    const record = await HealthRecord.create({
      patient: req.user._id,
      recordType: req.body.recordType || 'other',
      title: req.body.title || 'Self-Uploaded Health Record',
      description: req.body.description || '',
      fhirResourceType: 'DocumentReference',
      fhirResourceId: `doc-${uuidv4().slice(0, 10)}`,
      createdBy: req.user._id,
      documents,
      tags: Array.isArray(req.body.tags) ? req.body.tags : [],
    });

    await createAuditLog(req.user._id, 'UPLOAD_SELF_RECORD', 'HealthRecord', record._id, {}, req);
    const serialized = serializeHealthRecord(record);
    return res.status(201).json({ success: true, record: serialized, data: serialized });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/patients/records/:id/download
 */
const downloadRecord = async (req, res, next) => {
  try {
    const record = await HealthRecord.findOne({
      _id: req.params.id,
      patient: req.user._id,
    })
      .populate('patient', 'name abhaId abhaAddress gender dob phone email address updatedAt isActive')
      .populate('createdBy', 'name role specialization')
      .populate('institution', 'name type');

    if (!record) {
      return res.status(404).json({ success: false, message: 'Health record not found.' });
    }

    const fhirResource = healthRecordToFHIR(record);
    const fhirBundle = toFHIRBundle([toFHIRPatient(record.patient), fhirResource], 'document');

    res.setHeader('Content-Type', 'application/fhir+json');
    res.setHeader('Content-Disposition', `attachment; filename="abha-record-${record._id}.json"`);
    return res.status(200).send(JSON.stringify(fhirBundle, null, 2));
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/patients/prescriptions
 */
const getPrescriptions = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { patient: req.user._id };

    if (req.query.status) filter.status = req.query.status;

    const [prescriptionsRaw, total] = await Promise.all([
      Prescription.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('patient', 'name abhaId')
        .populate('doctor', 'name specialization registrationNumber institutionName')
        .populate('dispensedBy', 'name institutionName')
        .populate('verifiedBy', 'name institutionName')
        .populate('healthRecord', 'title recordType'),
      Prescription.countDocuments(filter),
    ]);

    const prescriptions = prescriptionsRaw.map(serializePrescription);

    return res.status(200).json({
      success: true,
      prescriptions,
      data: prescriptions,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/patients/prescriptions/:id
 */
const getPrescriptionById = async (req, res, next) => {
  try {
    const rx = await Prescription.findOne({ _id: req.params.id, patient: req.user._id })
      .populate('patient', 'name abhaId')
      .populate('doctor', 'name specialization registrationNumber institutionName');

    if (!rx) {
      return res.status(404).json({ success: false, message: 'Prescription not found.' });
    }

    const serialized = serializePrescription(rx);
    return res.status(200).json({ success: true, prescription: serialized, data: serialized });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/patients/lab-reports
 */
const getLabReports = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { patient: req.user._id };

    if (req.query.status) filter.status = req.query.status;
    if (req.query.category) filter.category = req.query.category;

    const [labTestsRaw, total] = await Promise.all([
      LabTest.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('patient', 'name abhaId')
        .populate('orderedBy', 'name specialization')
        .populate('laboratory', 'name institutionName')
        .populate('institution', 'name type')
        .populate('healthRecord', 'title recordType documents'),
      LabTest.countDocuments(filter),
    ]);

    const labTests = labTestsRaw.map(serializeLabTest);

    return res.status(200).json({
      success: true,
      labTests,
      reports: labTests,
      data: labTests,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/patients/lab-reports/:id
 */
const getLabReportById = async (req, res, next) => {
  try {
    const test = await LabTest.findOne({ _id: req.params.id, patient: req.user._id })
      .populate('patient', 'name abhaId')
      .populate('orderedBy', 'name specialization')
      .populate('laboratory', 'name institutionName')
      .populate('institution', 'name type');

    if (!test) {
      return res.status(404).json({ success: false, message: 'Lab report not found.' });
    }

    const serialized = serializeLabTest(test);
    return res.status(200).json({ success: true, report: serialized, data: serialized });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/patients/lab-reports/:id/download
 */
const downloadLabReport = async (req, res, next) => {
  try {
    const test = await LabTest.findOne({ _id: req.params.id, patient: req.user._id })
      .populate('patient', 'name abhaId')
      .populate('orderedBy', 'name specialization')
      .populate('laboratory', 'name institutionName')
      .populate('institution', 'name type');

    if (!test) {
      return res.status(404).json({ success: false, message: 'Lab report not found.' });
    }

    const serialized = serializeLabTest(test);
    res.setHeader('Content-Type', 'application/json');
    res.setHeader('Content-Disposition', `attachment; filename="lab-report-${test._id}.json"`);
    return res.status(200).send(JSON.stringify(serialized, null, 2));
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/patients/appointments
 */
const getAppointments = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { patient: req.user._id };

    if (req.query.status) filter.status = req.query.status;
    if (req.query.upcoming === 'true') {
      filter.dateTime = { $gte: new Date() };
    }

    const [appointmentsRaw, total] = await Promise.all([
      Appointment.find(filter)
        .sort({ dateTime: -1 })
        .skip(skip)
        .limit(limit)
        .populate('patient', 'name abhaId')
        .populate('doctor', 'name specialization phone institutionName')
        .populate('institution', 'name type address')
        .populate('prescription'),
      Appointment.countDocuments(filter),
    ]);

    const appointments = appointmentsRaw.map(serializeAppointment);

    return res.status(200).json({
      success: true,
      appointments,
      data: appointments,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/patients/consents
 */
const getConsents = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { patient: req.user._id };

    if (req.query.status) filter.status = req.query.status;

    const [consentsRaw, total] = await Promise.all([
      Consent.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('patient', 'name abhaId')
        .populate('requester', 'name role email specialization institutionName')
        .populate('accessLog.accessedBy', 'name role'),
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

/**
 * GET /api/patients/access-logs
 */
const getAccessLogs = async (req, res, next) => {
  try {
    const consents = await Consent.find({ patient: req.user._id })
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

    return res.status(200).json({
      success: true,
      logs,
      data: logs,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getDashboard,
  getMedicalHistory,
  getRecordById,
  uploadPatientRecord,
  downloadRecord,
  getPrescriptions,
  getPrescriptionById,
  getLabReports,
  getLabReportById,
  downloadLabReport,
  getAppointments,
  getConsents,
  getAccessLogs,
};
