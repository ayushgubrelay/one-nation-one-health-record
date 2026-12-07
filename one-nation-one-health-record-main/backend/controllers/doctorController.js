const { v4: uuidv4 } = require('uuid');
const User = require('../models/User');
const HealthRecord = require('../models/HealthRecord');
const Consent = require('../models/Consent');
const Appointment = require('../models/Appointment');
const Prescription = require('../models/Prescription');
const LabTest = require('../models/LabTest');
const {
  ROLES,
  CONSENT_STATUS,
  APPOINTMENT_STATUS,
} = require('../config/constants');
const { createAuditLog } = require('../middleware/auditLogger');
const abdmService = require('../utils/abdmService');
const {
  escapeRegex,
  parsePagination,
  resolvePatient,
  findActiveConsent,
  normalizeRecordTypes,
  isSafeDocumentUrl,
} = require('../utils/queryHelpers');
const {
  serializeUser,
  serializeHealthRecord,
  serializeAppointment,
  serializeConsent,
  serializePrescription,
  serializeLabTest,
} = require('../utils/serializers');

const hasDoctorClinicalAccess = async (patientId, doctorId, recordType = 'all') => {
  const activeConsent = await findActiveConsent(patientId, doctorId, recordType);
  if (activeConsent) {
    return { allowed: true, consent: activeConsent };
  }
  const hasAppointment = await Appointment.exists({
    patient: patientId,
    doctor: doctorId,
    status: { $ne: APPOINTMENT_STATUS.CANCELLED },
  });
  return { allowed: Boolean(hasAppointment), consent: null };
};

const enrichPatientsForDoctor = async (patients, doctorId) => {
  const patientIds = patients.map((p) => p._id);
  const [consents, latestAppointments] = await Promise.all([
    Consent.find({
      requester: doctorId,
      patient: { $in: patientIds },
    }).sort({ createdAt: -1 }),
    Appointment.find({
      doctor: doctorId,
      patient: { $in: patientIds },
      status: APPOINTMENT_STATUS.COMPLETED,
    }).sort({ dateTime: -1 }),
  ]);

  const consentMap = new Map();
  const now = new Date();
  consents.forEach((c) => {
    const pid = c.patient.toString();
    const isExpired = c.expiresAt && c.expiresAt <= now;
    const effectiveStatus =
      c.status === CONSENT_STATUS.GRANTED && !isExpired
        ? 'granted'
        : c.status === CONSENT_STATUS.PENDING
        ? 'pending'
        : 'none';

    const existing = consentMap.get(pid);
    if (!existing || effectiveStatus === 'granted' || (effectiveStatus === 'pending' && existing.status === 'none')) {
      consentMap.set(pid, {
        status: effectiveStatus,
        expiresAt: c.expiresAt || null,
      });
    }
  });

  const lastVisitMap = new Map();
  latestAppointments.forEach((a) => {
    const pid = a.patient.toString();
    if (!lastVisitMap.has(pid)) {
      lastVisitMap.set(pid, a.dateTime);
    }
  });

  return patients.map((p) => {
    const base = serializeUser(p);
    const consentInfo = consentMap.get(p._id.toString()) || { status: 'none', expiresAt: null };
    const hasActiveConsent = consentInfo.status === 'granted';

    if (!hasActiveConsent) {
      return {
        ...base,
        email: undefined,
        phone: undefined,
        dob: undefined,
        age: null,
        address: undefined,
        bloodGroup: undefined,
        allergies: [],
        emergencyContact: undefined,
        piiRedacted: true,
        hasActiveConsent: false,
        consentStatus: consentInfo.status,
        consentExpires: consentInfo.expiresAt,
        lastVisit: lastVisitMap.get(p._id.toString()) || '—',
      };
    }

    return {
      ...base,
      piiRedacted: false,
      hasActiveConsent: true,
      consentStatus: consentInfo.status,
      consentExpires: consentInfo.expiresAt,
      lastVisit: lastVisitMap.get(p._id.toString()) || '—',
      allergies: base.allergies || [],
    };
  });
};

/**
 * GET /api/doctors/dashboard & /api/doctors/overview
 */
const getDashboard = async (req, res, next) => {
  try {
    const doctorId = req.user._id;
    const now = new Date();
    const startOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const endOfToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

    const [
      todayAppointmentsCount,
      totalAppointments,
      distinctPatients,
      pendingConsents,
      grantedConsents,
      prescriptionsIssued,
      labTestsOrdered,
      totalConsultations,
      upcomingAppointmentsRaw,
      recentRecordsRaw,
      recentConsentsRaw,
    ] = await Promise.all([
      Appointment.countDocuments({
        doctor: doctorId,
        dateTime: { $gte: startOfToday, $lt: endOfToday },
      }),
      Appointment.countDocuments({ doctor: doctorId }),
      Appointment.distinct('patient', { doctor: doctorId }),
      Consent.countDocuments({ requester: doctorId, status: CONSENT_STATUS.PENDING }),
      Consent.countDocuments({ requester: doctorId, status: CONSENT_STATUS.GRANTED }),
      Prescription.countDocuments({ doctor: doctorId }),
      LabTest.countDocuments({ orderedBy: doctorId }),
      HealthRecord.countDocuments({ createdBy: doctorId }),
      Appointment.find({
        doctor: doctorId,
        dateTime: { $gte: now },
        status: { $in: [APPOINTMENT_STATUS.SCHEDULED, APPOINTMENT_STATUS.CONFIRMED] },
      })
        .sort({ dateTime: 1 })
        .limit(5)
        .populate('patient', 'name abhaId abhaAddress phone gender dob')
        .populate('doctor', 'name specialization institutionName')
        .populate('institution', 'name type'),
      HealthRecord.find({ createdBy: doctorId })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('patient', 'name abhaId abhaAddress')
        .populate('createdBy', 'name role specialization')
        .populate('institution', 'name type'),
      Consent.find({ requester: doctorId })
        .sort({ createdAt: -1 })
        .limit(5)
        .populate('patient', 'name abhaId abhaAddress')
        .populate('requester', 'name role institutionName'),
    ]);

    const stats = {
      todayAppointments: todayAppointmentsCount,
      totalAppointments,
      totalPatients: distinctPatients.length,
      authorizedPatients: grantedConsents,
      pendingConsents,
      grantedConsents,
      prescriptionsIssued,
      labTestsOrdered,
      totalConsultations,
    };

    return res.status(200).json({
      success: true,
      doctor: serializeUser(req.user),
      stats,
      data: stats,
      upcomingAppointments: upcomingAppointmentsRaw.map(serializeAppointment),
      recentRecordsCreated: recentRecordsRaw.map(serializeHealthRecord),
      recentConsentRequests: recentConsentsRaw.map(serializeConsent),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/doctors/patients & /api/doctors/patients/search
 */
const getPatients = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { role: ROLES.PATIENT, isActive: true };
    const searchVal = req.query.search || req.query.q;

    if (searchVal) {
      const regex = new RegExp(escapeRegex(searchVal), 'i');
      filter.$or = [
        { name: regex },
        { email: regex },
        { abhaId: regex },
        { abhaAddress: regex },
        { phone: regex },
      ];
    }

    const [patients, total] = await Promise.all([
      User.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
      User.countDocuments(filter),
    ]);

    const enrichedPatients = await enrichPatientsForDoctor(patients, req.user._id);

    return res.status(200).json({
      success: true,
      patients: enrichedPatients,
      data: enrichedPatients,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/doctors/patients/authorized
 */
const getAuthorizedPatients = async (req, res, next) => {
  try {
    const now = new Date();
    const grantedConsents = await Consent.find({
      requester: req.user._id,
      status: CONSENT_STATUS.GRANTED,
      $or: [{ expiresAt: null }, { expiresAt: { $gt: now } }],
    }).select('patient');

    const patientIds = Array.from(new Set(grantedConsents.map((c) => c.patient.toString())));
    const patients = patientIds.length
      ? await User.find({ _id: { $in: patientIds }, role: ROLES.PATIENT, isActive: true })
      : [];

    const enriched = await enrichPatientsForDoctor(patients, req.user._id);

    return res.status(200).json({
      success: true,
      patients: enriched,
      data: enriched,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/doctors/patients/abha/:abhaId
 */
const getPatientByAbha = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req.params.abhaId);
    if (!patient || patient.role !== ROLES.PATIENT) {
      return res.status(404).json({ success: false, message: 'Patient not found for ABHA ID.' });
    }
    const [enriched] = await enrichPatientsForDoctor([patient], req.user._id);
    return res.status(200).json({ success: true, patient: enriched, data: enriched });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/doctors/patient/:patientId/records & /api/doctors/patients/:patientId/records
 */
const getPatientRecords = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req.params.patientId);
    if (!patient || patient.role !== ROLES.PATIENT) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    const activeConsent = await findActiveConsent(patient._id, req.user._id);

    if (activeConsent) {
      const filter = { patient: patient._id };
      const normalizedTypes = normalizeRecordTypes(activeConsent.healthRecordTypes || []);
      if (normalizedTypes.length > 0 && !normalizedTypes.includes('all')) {
        filter.recordType = { $in: normalizedTypes };
      }

      const recordsRaw = await HealthRecord.find(filter)
        .sort({ createdAt: -1 })
        .populate('createdBy', 'name role specialization institutionName')
        .populate('institution', 'name type');

      activeConsent.accessLog.push({
        accessedBy: req.user._id,
        accessedAt: new Date(),
        action: 'VIEW_PATIENT_RECORDS',
      });
      await activeConsent.save();

      await createAuditLog(
        req.user._id,
        'VIEW_PATIENT_RECORDS',
        'HealthRecord',
        patient._id,
        { consentId: activeConsent._id, recordCount: recordsRaw.length },
        req
      );

      const records = recordsRaw.map(serializeHealthRecord);

      return res.status(200).json({
        success: true,
        hasConsent: true,
        consentId: activeConsent._id,
        patient: serializeUser(patient),
        records,
        data: records,
      });
    }

    const ownRecordsRaw = await HealthRecord.find({
      patient: patient._id,
      createdBy: req.user._id,
    })
      .sort({ createdAt: -1 })
      .populate('createdBy', 'name role specialization institutionName')
      .populate('institution', 'name type');

    if (ownRecordsRaw.length === 0) {
      return res.status(403).json({
        success: false,
        consentRequired: true,
        message: 'Active patient consent is required to access this patient’s health records.',
      });
    }

    const ownRecords = ownRecordsRaw.map(serializeHealthRecord);

    return res.status(200).json({
      success: true,
      hasConsent: false,
      message: 'Showing only records authored by you. Request patient consent for full medical history.',
      patient: serializeUser(patient),
      records: ownRecords,
      data: ownRecords,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/doctors/appointments
 */
const getAppointments = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = { doctor: req.user._id };

    if (req.query.status) filter.status = req.query.status;
    if (req.query.type) filter.type = req.query.type;

    if (req.query.date) {
      const target = new Date(req.query.date);
      if (!Number.isNaN(target.getTime())) {
        const start = new Date(target.getFullYear(), target.getMonth(), target.getDate());
        const end = new Date(target.getFullYear(), target.getMonth(), target.getDate() + 1);
        filter.dateTime = { $gte: start, $lt: end };
      }
    }

    const [appointmentsRaw, total] = await Promise.all([
      Appointment.find(filter)
        .sort({ dateTime: -1 })
        .skip(skip)
        .limit(limit)
        .populate('patient', 'name abhaId abhaAddress phone gender dob')
        .populate('doctor', 'name specialization institutionName')
        .populate('institution', 'name type')
        .populate('prescription'),
      Appointment.countDocuments(filter),
    ]);

    let appointments = appointmentsRaw.map(serializeAppointment);
    if (req.query.bucket) {
      appointments = appointments.filter((a) => a.bucket === req.query.bucket);
    }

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
 * PATCH /api/doctors/appointments/:id/status
 */
const updateAppointmentStatus = async (req, res, next) => {
  try {
    const { status, notes } = req.body;
    const appointment = await Appointment.findOne({
      _id: req.params.id,
      doctor: req.user._id,
    });
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found.' });
    }

    if (status) appointment.status = status;
    if (notes !== undefined) appointment.notes = notes;
    await appointment.save();

    await appointment.populate([
      { path: 'patient', select: 'name abhaId' },
      { path: 'doctor', select: 'name specialization institutionName' },
      { path: 'institution', select: 'name type' },
    ]);

    await createAuditLog(
      req.user._id,
      'UPDATE_APPOINTMENT_STATUS',
      'Appointment',
      appointment._id,
      { status: appointment.status },
      req
    );

    const serialized = serializeAppointment(appointment);
    return res.status(200).json({
      success: true,
      message: 'Appointment status updated',
      appointment: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/doctors/request-consent
 */
const requestConsent = async (req, res, next) => {
  try {
    const {
      patientId,
      patientAbhaId,
      purpose,
      healthRecordTypes,
      recordTypes,
      expiresAt,
      hipId,
      hiuId,
    } = req.body;

    const patient = await resolvePatient(patientId || patientAbhaId);
    if (!patient || patient.role !== ROLES.PATIENT) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    if (!purpose) {
      return res.status(400).json({ success: false, message: 'Purpose for consent request is required.' });
    }

    const normalizedTypes = normalizeRecordTypes(
      healthRecordTypes || recordTypes || ['consultation', 'prescription', 'lab_report', 'diagnosis']
    );

    const expiryDate = expiresAt
      ? new Date(expiresAt)
      : new Date(Date.now() + 30 * 24 * 60 * 60 * 1000);

    let consentArtifactId = `ART-${uuidv4().slice(0, 12)}`;
    if (patient.abhaId) {
      const abdmResp = await abdmService.requestConsent({
        patientAbhaId: patient.abhaId,
        hiuId: hiuId || 'HIU-PLATFORM-01',
        purpose,
        hiTypes: normalizedTypes,
        expiry: expiryDate.toISOString(),
      });
      if (abdmResp.consentArtifactId) {
        consentArtifactId = abdmResp.consentArtifactId;
      }
    }

    const consent = await Consent.create({
      patient: patient._id,
      requester: req.user._id,
      requesterRole: ROLES.DOCTOR,
      purpose,
      healthRecordTypes: normalizedTypes,
      status: CONSENT_STATUS.PENDING,
      expiresAt: expiryDate,
      hipId: hipId || 'HIP-PLATFORM-01',
      hiuId: hiuId || 'HIU-PLATFORM-01',
      consentArtifactId,
    });

    await consent.populate([
      { path: 'patient', select: 'name abhaId abhaAddress' },
      { path: 'requester', select: 'name role specialization institutionName' },
    ]);

    await createAuditLog(
      req.user._id,
      'REQUEST_CONSENT',
      'Consent',
      consent._id,
      { patientId: patient._id, purpose, healthRecordTypes: normalizedTypes },
      req
    );

    const serialized = serializeConsent(consent);

    return res.status(201).json({
      success: true,
      message: 'Consent request sent to patient',
      consent: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

const parseMaybeJsonArray = (val) => {
  if (Array.isArray(val)) return val;
  if (typeof val === 'string' && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      return Array.isArray(parsed) ? parsed : [];
    } catch {
      return [];
    }
  }
  return [];
};

/**
 * POST /api/doctors/diagnosis
 */
const createDiagnosis = async (req, res, next) => {
  try {
    const {
      patientId,
      patient: patientIdentifier,
      appointmentId,
      title,
      diagnosis,
      description,
      clinicalNotes,
      followUpDate,
      symptoms,
      vitals,
      icdCode,
      severity,
      notes,
      prescription: prescriptionInput,
      medicines: medicinesInput,
      labTests: labTestsInput,
      labOrders: labOrdersInput,
      tags = [],
      isConfidential = false,
    } = req.body;

    const patient = await resolvePatient(patientId || patientIdentifier);
    if (!patient || patient.role !== ROLES.PATIENT) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    const access = await hasDoctorClinicalAccess(patient._id, req.user._id, 'diagnosis');
    if (!access.allowed) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_CLINICAL_WRITE',
        'HealthRecord',
        patient._id,
        { action: 'CREATE_DIAGNOSIS' },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        consentRequired: true,
        message: 'Active patient consent or scheduled appointment is required to record a diagnosis.',
      });
    }

    const resolvedDiagnosis = diagnosis || title;
    const resolvedNotes = clinicalNotes || notes || description;
    if (!resolvedDiagnosis) {
      return res.status(400).json({ success: false, message: 'Diagnosis or record title is required.' });
    }

    const documents = [];
    if (req.file) {
      documents.push({
        fileName: req.file.originalname,
        fileUrl: `/api/documents/${req.file.filename}`,
        fileType: req.file.mimetype,
        uploadedAt: new Date(),
      });
    }

    const medsList = prescriptionInput?.medicines?.length
      ? prescriptionInput.medicines
      : parseMaybeJsonArray(medicinesInput);

    const labsList = parseMaybeJsonArray(labTestsInput).length
      ? parseMaybeJsonArray(labTestsInput)
      : parseMaybeJsonArray(labOrdersInput);

    const healthRecord = await HealthRecord.create({
      patient: patient._id,
      recordType: 'diagnosis',
      title: title || `Diagnosis: ${resolvedDiagnosis}`,
      description: resolvedNotes || resolvedDiagnosis,
      data: {
        diagnosis: resolvedDiagnosis,
        symptoms: parseMaybeJsonArray(symptoms),
        vitals: vitals || {},
        icdCode,
        severity,
        followUpDate,
        notes: resolvedNotes,
        medications: medsList.map((m) => `${m.name} ${m.dosage || ''}`.trim()),
      },
      fhirResourceType: 'Condition',
      fhirResourceId: `cond-${uuidv4().slice(0, 10)}`,
      createdBy: req.user._id,
      institution: req.user.institutionId,
      documents,
      isConfidential: Boolean(isConfidential),
      tags: Array.isArray(tags) ? tags : [],
    });

    let createdPrescription = null;
    if (Array.isArray(medsList) && medsList.length > 0) {
      createdPrescription = await Prescription.create({
        patient: patient._id,
        doctor: req.user._id,
        healthRecord: healthRecord._id,
        medicines: medsList,
        diagnosis: resolvedDiagnosis,
        notes: prescriptionInput?.notes || resolvedNotes,
        validUntil: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      });
    }

    const createdLabTests = [];
    if (Array.isArray(labsList) && labsList.length > 0) {
      for (const testItem of labsList) {
        if (!testItem.testName) continue;
        const labTest = await LabTest.create({
          patient: patient._id,
          orderedBy: req.user._id,
          institution: req.user.institutionId,
          testName: testItem.testName,
          testCode: testItem.testCode,
          category: String(testItem.category || 'other').toLowerCase(),
          priority: String(testItem.priority || 'routine').toLowerCase(),
          notes: testItem.notes,
          healthRecord: healthRecord._id,
        });
        createdLabTests.push(labTest);
      }
    }

    if (appointmentId) {
      const appointment = await Appointment.findOne({
        _id: appointmentId,
        doctor: req.user._id,
      });
      if (appointment) {
        if (createdPrescription) appointment.prescription = createdPrescription._id;
        if (resolvedNotes) appointment.notes = resolvedNotes;
        if (req.body.completeAppointment) appointment.status = APPOINTMENT_STATUS.COMPLETED;
        await appointment.save();
      }
    }

    await createAuditLog(
      req.user._id,
      'CREATE_DIAGNOSIS',
      'HealthRecord',
      healthRecord._id,
      {
        patientId: patient._id,
        hasPrescription: Boolean(createdPrescription),
        labTestsCount: createdLabTests.length,
      },
      req
    );

    return res.status(201).json({
      success: true,
      message: 'Diagnosis and clinical orders recorded successfully',
      healthRecord: serializeHealthRecord(healthRecord),
      prescription: createdPrescription ? serializePrescription(createdPrescription) : null,
      labTests: createdLabTests.map(serializeLabTest),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/doctors/prescriptions
 */
const createPrescription = async (req, res, next) => {
  try {
    const patient = await resolvePatient(req.body.patientId || req.body.patient);
    if (!patient || patient.role !== ROLES.PATIENT) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    const access = await hasDoctorClinicalAccess(patient._id, req.user._id, 'prescription');
    if (!access.allowed) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_CLINICAL_WRITE',
        'Prescription',
        patient._id,
        { action: 'CREATE_PRESCRIPTION' },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        consentRequired: true,
        message: 'Active patient consent or scheduled appointment is required to issue a prescription.',
      });
    }

    const rx = await Prescription.create({
      patient: patient._id,
      doctor: req.user._id,
      medicines: req.body.medicines || [],
      diagnosis: req.body.diagnosis || 'Clinical Prescription',
      notes: req.body.notes,
      validUntil: req.body.validUntil || new Date(Date.now() + 90 * 86400000),
    });

    await rx.populate([
      { path: 'patient', select: 'name abhaId' },
      { path: 'doctor', select: 'name specialization institutionName' },
    ]);

    await createAuditLog(req.user._id, 'CREATE_PRESCRIPTION', 'Prescription', rx._id, { patientId: patient._id }, req);
    const serialized = serializePrescription(rx);
    return res.status(201).json({ success: true, prescription: serialized, data: serialized });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/doctors/lab-orders
 */
const orderLabTest = async (req, res, next) => {
  try {
    const testName = String(req.body.testName || '').trim();
    if (!testName) {
      return res.status(400).json({ success: false, message: 'testName is required to order a lab test.' });
    }

    const patient = await resolvePatient(req.body.patientId || req.body.patient);
    if (!patient || patient.role !== ROLES.PATIENT) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    const access = await hasDoctorClinicalAccess(patient._id, req.user._id, 'lab_report');
    if (!access.allowed) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_CLINICAL_WRITE',
        'LabTest',
        patient._id,
        { action: 'ORDER_LAB_TEST' },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        consentRequired: true,
        message: 'Active patient consent or scheduled appointment is required to order lab tests.',
      });
    }

    const labTest = await LabTest.create({
      patient: patient._id,
      orderedBy: req.user._id,
      laboratory: req.body.laboratoryId || req.body.laboratory || undefined,
      institution: req.user.institutionId,
      testName: req.body.testName,
      testCode: req.body.testCode,
      category: String(req.body.category || 'other').toLowerCase(),
      priority: String(req.body.priority || 'routine').toLowerCase(),
      notes: req.body.notes,
    });

    await createAuditLog(req.user._id, 'ORDER_LAB_TEST', 'LabTest', labTest._id, { patientId: patient._id }, req);
    const serialized = serializeLabTest(labTest);
    return res.status(201).json({ success: true, labTest: serialized, data: serialized });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/doctors/upload-document & /api/doctors/documents
 */
const uploadDocument = async (req, res, next) => {
  try {
    const {
      patientId,
      patient: patientIdentifier,
      healthRecordId,
      title,
      recordType = 'consultation',
      description,
      tags,
      isConfidential = false,
      fileUrl,
      fileName,
      fileType,
    } = req.body;

    let docEntry = null;
    if (req.file) {
      docEntry = {
        fileName: req.file.originalname,
        fileUrl: `/api/documents/${req.file.filename}`,
        fileType: req.file.mimetype,
        uploadedAt: new Date(),
      };
    } else if (fileUrl) {
      if (!isSafeDocumentUrl(fileUrl)) {
        return res.status(400).json({
          success: false,
          message: 'Invalid fileUrl. Only http(s) URLs or /api/documents/ paths are permitted.',
        });
      }
      docEntry = {
        fileName: fileName || 'clinical-document',
        fileUrl: String(fileUrl).trim(),
        fileType: fileType || 'application/pdf',
        uploadedAt: new Date(),
      };
    } else {
      return res.status(400).json({ success: false, message: 'A document file or fileUrl is required.' });
    }

    if (healthRecordId) {
      const existingRecord = await HealthRecord.findById(healthRecordId);
      if (!existingRecord) {
        return res.status(404).json({ success: false, message: 'Health record not found.' });
      }
      const isAuthor = existingRecord.createdBy.equals(req.user._id);
      const consent = isAuthor
        ? null
        : await findActiveConsent(existingRecord.patient, req.user._id, existingRecord.recordType);
      if (!isAuthor && !consent) {
        await createAuditLog(
          req.user._id,
          'UNAUTHORIZED_DOCUMENT_UPLOAD',
          'HealthRecord',
          existingRecord._id,
          { patientId: existingRecord.patient },
          req,
          'denied'
        );
        return res.status(403).json({
          success: false,
          consentRequired: true,
          message: 'Active patient consent or record authorship is required to attach documents.',
        });
      }
      existingRecord.documents.push(docEntry);
      await existingRecord.save();

      await createAuditLog(
        req.user._id,
        'UPLOAD_DOCUMENT',
        'HealthRecord',
        existingRecord._id,
        { fileName: docEntry.fileName },
        req
      );

      return res.status(201).json({
        success: true,
        message: 'Document attached to health record',
        healthRecord: serializeHealthRecord(existingRecord),
        document: docEntry,
      });
    }

    const patient = await resolvePatient(patientId || patientIdentifier);
    if (!patient || patient.role !== ROLES.PATIENT) {
      return res.status(404).json({ success: false, message: 'Patient not found.' });
    }

    const access = await hasDoctorClinicalAccess(patient._id, req.user._id, recordType);
    if (!access.allowed) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_DOCUMENT_UPLOAD',
        'HealthRecord',
        patient._id,
        { action: 'CREATE_DOCUMENT_RECORD' },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        consentRequired: true,
        message: 'Active patient consent or scheduled appointment is required to upload clinical documents.',
      });
    }

    const parsedTags = Array.isArray(tags)
      ? tags
      : typeof tags === 'string' && tags.trim()
      ? tags.split(',').map((t) => t.trim())
      : [];

    const healthRecord = await HealthRecord.create({
      patient: patient._id,
      recordType,
      title: title || `Uploaded Document: ${docEntry.fileName}`,
      description: description || 'Clinical document uploaded by doctor',
      fhirResourceType: 'DocumentReference',
      fhirResourceId: `doc-${uuidv4().slice(0, 10)}`,
      createdBy: req.user._id,
      institution: req.user.institutionId,
      documents: [docEntry],
      isConfidential: Boolean(isConfidential),
      tags: parsedTags,
    });

    await createAuditLog(
      req.user._id,
      'UPLOAD_DOCUMENT',
      'HealthRecord',
      healthRecord._id,
      { patientId: patient._id, fileName: docEntry.fileName },
      req
    );

    return res.status(201).json({
      success: true,
      message: 'Document uploaded and health record created',
      healthRecord: serializeHealthRecord(healthRecord),
      document: docEntry,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getDashboard,
  getPatients,
  getAuthorizedPatients,
  getPatientByAbha,
  getPatientRecords,
  getAppointments,
  updateAppointmentStatus,
  requestConsent,
  createDiagnosis,
  createPrescription,
  orderLabTest,
  uploadDocument,
};
