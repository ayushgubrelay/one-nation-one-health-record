const User = require('../models/User');
const Institution = require('../models/Institution');
const Consent = require('../models/Consent');
const HealthRecord = require('../models/HealthRecord');
const Prescription = require('../models/Prescription');
const LabTest = require('../models/LabTest');
const PlatformSetting = require('../models/PlatformSetting');
const { CONSENT_STATUS, ROLES } = require('../config/constants');
const { createAuditLog } = require('../middleware/auditLogger');
const abdmService = require('../utils/abdmService');
const { decryptHealthRecord, decryptLabTest } = require('../utils/encryption');
const {
  toFHIRPatient,
  toFHIRBundle,
  healthRecordToFHIR,
  validateFHIRBundle,
} = require('../utils/fhirHelper');
const { findActiveConsent } = require('../utils/queryHelpers');
const { serializeUser, serializeInstitution, serializeConsent } = require('../utils/serializers');

/**
 * GET /api/abdm/status
 */
const getGatewayStatus = async (req, res, next) => {
  try {
    const status = abdmService.getGatewayStatus();
    return res.status(200).json({
      success: true,
      ...status,
      data: status,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/abdm/session
 */
const createSession = async (req, res, next) => {
  try {
    const session = await abdmService.getSessionToken();

    await createAuditLog(
      req.user?._id,
      'ABDM_SESSION',
      'ABDMGateway',
      null,
      { mode: session.mode },
      req
    );

    return res.status(200).json({
      success: true,
      data: session,
      session,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/abdm/abha/create & /api/abdm/link
 */
const createAbha = async (req, res, next) => {
  try {
    const { name, phone, aadhaarNumber, dob, gender, email, userId } = req.body;
    const abhaProfile = await abdmService.createAbha({
      name: name || req.user?.name,
      phone: phone || req.user?.phone,
      aadhaarNumber,
      dob: dob || req.user?.dob,
      gender: gender || req.user?.gender,
      email: email || req.user?.email,
    });

    const targetUserId =
      req.user && req.user.role === ROLES.ADMIN && userId
        ? userId
        : req.user?._id || null;
    let linkedUser = null;
    if (targetUserId) {
      const user = await User.findById(targetUserId);
      if (user && !user.abhaId) {
        user.abhaId = abhaProfile.abhaId;
        user.abhaAddress = abhaProfile.abhaAddress;
        await user.save({ validateBeforeSave: false });
        linkedUser = serializeUser(user);
      }
    }

    await createAuditLog(
      req.user?._id,
      'ABDM_CREATE_ABHA',
      'User',
      linkedUser?._id || targetUserId || null,
      { abhaId: abhaProfile.abhaId, abhaAddress: abhaProfile.abhaAddress, mode: abhaProfile.mode },
      req
    );

    return res.status(201).json({
      success: true,
      message: 'ABHA profile created successfully',
      abhaProfile,
      linkedUser,
      data: { abhaProfile, linkedUser },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/abdm/abha/verify & /api/abdm/verify-abha
 */
const verifyAbha = async (req, res, next) => {
  try {
    const { abhaId, abhaAddress, otp } = req.body;
    if (!abhaId && !abhaAddress) {
      return res.status(400).json({ success: false, message: 'abhaId or abhaAddress is required.' });
    }

    const query = [];
    if (abhaId) query.push({ abhaId: String(abhaId).trim() });
    if (abhaAddress) query.push({ abhaAddress: String(abhaAddress).trim().toLowerCase() });

    const localUser = await User.findOne({ $or: query });
    const gatewayVerification = await abdmService.verifyAbha({ abhaId, abhaAddress, otp });

    const verified = Boolean(localUser || gatewayVerification.verified);

    await createAuditLog(
      req.user?._id || localUser?._id,
      'ABDM_VERIFY_ABHA',
      'User',
      localUser?._id || null,
      { abhaId, abhaAddress, verified },
      req
    );

    const verification = {
      ...gatewayVerification,
      verified,
      name: localUser?.name || gatewayVerification.name,
      abhaId: localUser?.abhaId || gatewayVerification.abhaId,
      abhaAddress: localUser?.abhaAddress || gatewayVerification.abhaAddress,
    };

    return res.status(200).json({
      success: true,
      verified,
      localUser: localUser ? serializeUser(localUser) : null,
      verification,
      data: verification,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/abdm/abha/search & GET /api/abdm/profile/:abhaId
 */
const searchAbha = async (req, res, next) => {
  try {
    const abhaId = req.body.abhaId || req.params.abhaId;
    const { abhaAddress, phone } = req.body;
    if (!abhaId && !abhaAddress && !phone) {
      return res.status(400).json({ success: false, message: 'Provide abhaId, abhaAddress, or phone to search.' });
    }

    const query = [];
    if (abhaId) query.push({ abhaId: String(abhaId).trim() });
    if (abhaAddress) query.push({ abhaAddress: String(abhaAddress).trim().toLowerCase() });
    if (phone) query.push({ phone: String(phone).trim() });

    const localUser = await User.findOne({ $or: query, role: ROLES.PATIENT });
    const abdmSearch = await abdmService.searchAbha({ abhaId, abhaAddress, phone });

    const found = Boolean(localUser || abdmSearch.found);
    const profile = localUser
      ? {
          id: localUser._id.toString(),
          name: localUser.name,
          abhaId: localUser.abhaId,
          abhaAddress: localUser.abhaAddress,
          gender: localUser.gender,
          dob: localUser.dob,
          phone: localUser.phone,
          isVerified: localUser.isVerified,
          source: 'local_registry',
        }
      : abdmSearch.profile;

    await createAuditLog(
      req.user?._id,
      'ABDM_SEARCH_ABHA',
      'User',
      localUser?._id || null,
      { abhaId, abhaAddress, found },
      req
    );

    return res.status(200).json({
      success: true,
      found,
      profile,
      data: profile,
      gatewayResponse: abdmSearch,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/abdm/hip/register & /api/abdm/hfr/register
 */
const registerHip = async (req, res, next) => {
  try {
    const { institutionId, name, hipId, facilityType, address } = req.body;
    let institution = null;
    if (institutionId) {
      institution = await Institution.findById(institutionId);
    }

    const registration = await abdmService.registerHip({
      institutionId,
      name: name || institution?.name,
      hipId: hipId || institution?.hipId,
      facilityType: facilityType || institution?.type,
      address: address || institution?.address,
    });

    if (institution) {
      institution.hipId = registration.hipId;
      await institution.save();
    }

    await createAuditLog(
      req.user?._id,
      'ABDM_REGISTER_HIP',
      'Institution',
      institution?._id || null,
      { hipId: registration.hipId, mode: registration.mode },
      req
    );

    return res.status(201).json({
      success: true,
      message: 'HIP / HFR facility registered with ABDM Bridge',
      registration,
      institution: institution ? serializeInstitution(institution) : null,
      data: registration,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/abdm/hpr/register
 */
const registerHpr = async (req, res, next) => {
  try {
    const targetUserId = req.body.userId || req.user?._id;
    const userDoc = targetUserId ? await User.findById(targetUserId) : null;

    const registration = await abdmService.registerHpr({
      userId: targetUserId,
      name: req.body.name || userDoc?.name,
      registrationNumber: req.body.registrationNumber || userDoc?.registrationNumber,
      specialization: req.body.specialization || userDoc?.specialization,
      category: req.body.category || userDoc?.role || 'Doctor',
    });

    if (userDoc) {
      userDoc.hprId = registration.hprId;
      await userDoc.save({ validateBeforeSave: false });
    }

    await createAuditLog(
      req.user?._id,
      'ABDM_REGISTER_HPR',
      'User',
      userDoc?._id || null,
      { hprId: registration.hprId },
      req
    );

    return res.status(201).json({
      success: true,
      message: 'Healthcare professional registered in ABDM HPR',
      registration,
      data: registration,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/abdm/hiu/consent/request
 */
const requestHiuConsent = async (req, res, next) => {
  try {
    const {
      patientAbhaId,
      patientId,
      hiuId,
      purpose,
      hiTypes = ['DiagnosticReport', 'Prescription', 'OPConsultation'],
      dateRange,
      expiry,
    } = req.body;

    let patient = null;
    if (patientId) {
      patient = await User.findById(patientId);
    } else if (patientAbhaId) {
      patient = await User.findOne({
        $or: [{ abhaId: patientAbhaId }, { abhaAddress: patientAbhaId.toLowerCase() }],
      });
    }

    const abhaIdentifier = patient?.abhaId || patientAbhaId;
    if (!abhaIdentifier) {
      return res.status(400).json({
        success: false,
        message: 'patientAbhaId or valid patientId with ABHA ID is required.',
      });
    }

    const abdmConsent = await abdmService.requestConsent({
      patientAbhaId: abhaIdentifier,
      hiuId,
      purpose,
      hiTypes,
      dateRange,
      expiry,
    });

    let localConsent = null;
    if (patient && req.user) {
      localConsent = await Consent.create({
        patient: patient._id,
        requester: req.user._id,
        requesterRole: req.user.role,
        purpose: purpose || 'Care Management',
        healthRecordTypes: hiTypes,
        status: CONSENT_STATUS.PENDING,
        expiresAt: new Date(abdmConsent.expiresAt),
        hiuId: abdmConsent.hiuId,
        consentArtifactId: abdmConsent.consentArtifactId,
      });
    }

    await createAuditLog(
      req.user?._id,
      'ABDM_HIU_CONSENT_REQUEST',
      'Consent',
      localConsent?._id || null,
      { patientAbhaId: abhaIdentifier, consentRequestId: abdmConsent.consentRequestId },
      req
    );

    return res.status(201).json({
      success: true,
      message: 'ABDM HIU consent request initiated',
      abdmConsent,
      localConsent: localConsent ? serializeConsent(localConsent) : null,
      data: { abdmConsent, localConsent },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/abdm/hiu/consent/status
 */
const getConsentStatus = async (req, res, next) => {
  try {
    const { requestId, consentRequestId, consentArtifactId, consentId } = req.body;

    let localConsent = null;
    if (consentId) {
      localConsent = await Consent.findById(consentId);
    } else if (consentArtifactId) {
      localConsent = await Consent.findOne({ consentArtifactId });
    }

    const gatewayStatus = await abdmService.getConsentStatus({
      requestId,
      consentRequestId: consentRequestId || consentArtifactId,
    });

    return res.status(200).json({
      success: true,
      status: localConsent ? localConsent.status.toUpperCase() : gatewayStatus.status,
      localConsent: localConsent ? serializeConsent(localConsent) : null,
      gatewayStatus,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/abdm/hip/health-info/request
 */
const requestHealthInfo = async (req, res, next) => {
  try {
    const { consentId, consentArtifactId, dateRange, dataPushUrl } = req.body;
    const id = consentId || consentArtifactId;
    if (!id) {
      return res.status(400).json({ success: false, message: 'consentId or consentArtifactId is required.' });
    }

    const hiRequest = await abdmService.requestHealthInfo({
      consentId: id,
      dateRange,
      dataPushUrl,
    });

    await createAuditLog(
      req.user?._id,
      'ABDM_HIP_HEALTH_INFO_REQUEST',
      'ABDMGateway',
      id,
      { transactionId: hiRequest.transactionId },
      req
    );

    return res.status(202).json({
      success: true,
      message: 'Health information request acknowledged',
      hiRequest,
      data: hiRequest,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/abdm/hip/health-info/transfer & /api/abdm/health-info/push
 */
const transferHealthInfo = async (req, res, next) => {
  try {
    const { transactionId, consentId, consentArtifactId, patientId, patientAbhaId } = req.body;

    let consent = null;
    if (consentId && /^[0-9a-fA-F]{24}$/.test(String(consentId))) {
      consent = await Consent.findById(consentId);
    } else if (consentArtifactId || consentId) {
      consent = await Consent.findOne({ consentArtifactId: consentArtifactId || consentId });
    }

    let targetPatientId = consent?.patient || patientId;
    if (!targetPatientId && patientAbhaId) {
      const p = await User.findOne({
        $or: [{ abhaId: patientAbhaId }, { abhaAddress: patientAbhaId.toLowerCase() }],
      });
      targetPatientId = p?._id;
    }

    const isSelfPatient =
      req.user.role === ROLES.PATIENT &&
      (!targetPatientId || String(targetPatientId) === String(req.user._id));
    if (isSelfPatient && !targetPatientId) {
      targetPatientId = req.user._id;
    }

    const isAdmin = req.user.role === ROLES.ADMIN;
    let hasValidConsent = false;
    if (consent) {
      const notExpired = !consent.expiresAt || consent.expiresAt > new Date();
      hasValidConsent =
        consent.status === CONSENT_STATUS.GRANTED &&
        notExpired &&
        consent.requester.equals(req.user._id);
    } else if (targetPatientId && !isAdmin && !isSelfPatient) {
      const activeConsent = await findActiveConsent(targetPatientId, req.user._id);
      if (activeConsent) {
        consent = activeConsent;
        hasValidConsent = true;
      }
    }

    if (!isAdmin && !isSelfPatient && !hasValidConsent) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_ABDM_TRANSFER',
        'HealthRecord',
        targetPatientId || null,
        { consentId, consentArtifactId },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        consentRequired: true,
        message: 'Valid granted non-expired patient consent is required for ABDM health information transfer.',
      });
    }

    const resources = [];
    if (targetPatientId) {
      const patientDoc = await User.findById(targetPatientId);
      if (patientDoc) resources.push(toFHIRPatient(patientDoc));

      const recordFilter = { patient: targetPatientId };
      if (
        consent &&
        Array.isArray(consent.healthRecordTypes) &&
        consent.healthRecordTypes.length > 0 &&
        !consent.healthRecordTypes.includes('all')
      ) {
        recordFilter.recordType = { $in: consent.healthRecordTypes };
      }

      const records = await HealthRecord.find(recordFilter)
        .sort({ createdAt: -1 })
        .limit(20)
        .populate('patient', 'name abhaId abhaAddress gender dob phone email address updatedAt isActive')
        .populate('createdBy', 'name role specialization')
        .populate('institution', 'name type');

      for (const rec of records) {
        const [rx, lab] = await Promise.all([
          Prescription.findOne({ healthRecord: rec._id }).populate('patient doctor'),
          LabTest.findOne({ healthRecord: rec._id }).populate('patient laboratory institution'),
        ]);
        const decryptedRec = decryptHealthRecord(rec);
        const decryptedLab = lab ? decryptLabTest(lab) : null;
        resources.push(healthRecordToFHIR(decryptedRec, { prescription: rx, labTest: decryptedLab }));
      }
    }

    const fhirBundle = toFHIRBundle(resources, 'collection');
    const fhirValidation = validateFHIRBundle(fhirBundle);
    if (!fhirValidation.valid) {
      const settings = await PlatformSetting.findOne({ key: 'global' }).lean();
      if (settings?.fhirStrictValidation !== false) {
        return res.status(422).json({
          success: false,
          message: 'FHIR R4 validation failed for transfer bundle.',
          fhirValidation,
        });
      }
    }

    const transfer = await abdmService.transferHealthInfo({
      transactionId,
      consentId: consentArtifactId || consentId || 'DEMO-CONSENT',
      fhirBundle,
    });

    if (consent && req.user) {
      consent.accessLog.push({
        accessedBy: req.user._id,
        accessedAt: new Date(),
        action: 'ABDM_HEALTH_INFO_TRANSFER',
      });
      await consent.save();
    }

    await createAuditLog(
      req.user?._id,
      'ABDM_HIP_HEALTH_INFO_TRANSFER',
      'HealthRecord',
      targetPatientId || null,
      { transactionId: transfer.transactionId, bundleCount: fhirBundle.total },
      req
    );

    return res.status(200).json({
      success: true,
      message: 'Encrypted FHIR health information bundle transferred successfully',
      transfer,
      data: transfer,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/abdm/care-contexts/:patientId
 */
const getCareContexts = async (req, res, next) => {
  try {
    const isSelf = req.user._id.equals(req.params.patientId);
    const isAdmin = req.user.role === ROLES.ADMIN;
    if (!isAdmin && !isSelf) {
      if (req.user.role !== ROLES.DOCTOR) {
        await createAuditLog(
          req.user._id,
          'UNAUTHORIZED_CARE_CONTEXT_ACCESS',
          'HealthRecord',
          req.params.patientId,
          {},
          req,
          'denied'
        );
        return res.status(403).json({
          success: false,
          message: 'Access denied. Only the patient, administrator, or consented doctor may view care contexts.',
        });
      }
      const activeConsent = await findActiveConsent(req.params.patientId, req.user._id);
      if (!activeConsent) {
        await createAuditLog(
          req.user._id,
          'UNAUTHORIZED_CARE_CONTEXT_ACCESS',
          'HealthRecord',
          req.params.patientId,
          {},
          req,
          'denied'
        );
        return res.status(403).json({
          success: false,
          consentRequired: true,
          message: 'Active patient consent is required to access care contexts.',
        });
      }
    }

    const records = await HealthRecord.find({ patient: req.params.patientId })
      .sort({ createdAt: -1 })
      .select('title recordType fhirResourceType fhirResourceId createdAt');

    const careContexts = records.map((r) => ({
      referenceNumber: r._id.toString(),
      display: r.title,
      hiType: r.fhirResourceType || r.recordType,
      createdAt: r.createdAt,
    }));

    return res.status(200).json({ success: true, careContexts, data: careContexts });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/abdm/fhir/:recordId
 */
const getFhirBundleByRecord = async (req, res, next) => {
  try {
    if (req.user.role === ROLES.PHARMACY) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_FHIR_ACCESS',
        'HealthRecord',
        req.params.recordId,
        { reason: 'Pharmacy role cannot export clinical health records' },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        message: 'Pharmacies are not permitted to access full clinical FHIR bundles.',
      });
    }

    const record = await HealthRecord.findById(req.params.recordId)
      .populate('patient', 'name abhaId abhaAddress gender dob phone email address updatedAt isActive')
      .populate('createdBy', 'name role specialization')
      .populate('institution', 'name type');

    if (!record) {
      return res.status(404).json({ success: false, message: 'Health record not found.' });
    }

    const isAllowed =
      req.user.role === ROLES.ADMIN ||
      record.patient._id.equals(req.user._id) ||
      record.createdBy._id.equals(req.user._id) ||
      Boolean(await findActiveConsent(record.patient._id, req.user._id, record.recordType));

    if (!isAllowed) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_FHIR_ACCESS',
        'HealthRecord',
        record._id,
        { patientId: record.patient._id },
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        consentRequired: true,
        message: 'Access denied. Valid patient consent is required to export this FHIR bundle.',
      });
    }

    const [rx, lab] = await Promise.all([
      Prescription.findOne({ healthRecord: record._id }).populate('patient doctor'),
      LabTest.findOne({ healthRecord: record._id }).populate('patient laboratory institution'),
    ]);

    const decryptedRecord = decryptHealthRecord(record);
    const decryptedLab = lab ? decryptLabTest(lab) : null;
    const fhirResource = healthRecordToFHIR(decryptedRecord, {
      prescription: rx,
      labTest: decryptedLab,
    });
    const fhirBundle = toFHIRBundle([toFHIRPatient(record.patient), fhirResource], 'document');
    const fhirValidation = validateFHIRBundle(fhirBundle);

    if (!fhirValidation.valid) {
      const settings = await PlatformSetting.findOne({ key: 'global' }).lean();
      if (settings?.fhirStrictValidation !== false) {
        return res.status(422).json({
          success: false,
          message: 'FHIR R4 validation failed for health record bundle.',
          fhirValidation,
        });
      }
    }

    return res.status(200).json({
      success: true,
      fhirBundle,
      fhirValidation,
      data: fhirBundle,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getGatewayStatus,
  createSession,
  createAbha,
  verifyAbha,
  searchAbha,
  registerHip,
  registerHpr,
  requestHiuConsent,
  getConsentStatus,
  requestHealthInfo,
  transferHealthInfo,
  getCareContexts,
  getFhirBundleByRecord,
};
