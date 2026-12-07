const { v4: uuidv4 } = require('uuid');
const { decryptHealthRecord, decryptLabTest } = require('./encryption');

const ABHA_SYSTEM_URL = 'https://healthid.abdm.gov.in';
const ABDM_PROFILE_BASE = 'https://nrces.in/ndhm/fhir/r4/StructureDefinition';

const toIsoDate = (value) => {
  if (!value) return undefined;
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString().split('T')[0];
};

const toIsoDateTime = (value) => {
  const d = value ? new Date(value) : new Date();
  return Number.isNaN(d.getTime()) ? new Date().toISOString() : d.toISOString();
};

const getRefId = (entity) => {
  if (!entity) return undefined;
  if (typeof entity === 'string') return entity;
  return entity._id ? entity._id.toString() : entity.id ? String(entity.id) : undefined;
};

/**
 * Converts a platform User (patient) document to an HL7 FHIR R4 Patient resource.
 */
const toFHIRPatient = (user) => {
  const id = getRefId(user) || uuidv4();
  const identifiers = [
    {
      use: 'official',
      type: {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/v2-0203',
            code: 'MR',
            display: 'Medical Record Number',
          },
        ],
      },
      system: 'urn:abha-platform:patient-id',
      value: id,
    },
  ];

  if (user?.abhaId) {
    identifiers.unshift({
      use: 'official',
      type: {
        coding: [
          {
            system: 'https://nrces.in/ndhm/fhir/r4/CodeSystem/ndhm-identifier-type-code',
            code: 'ABHA',
            display: 'Ayushman Bharat Health Account (ABHA) ID',
          },
        ],
      },
      system: ABHA_SYSTEM_URL,
      value: user.abhaId,
    });
  }

  if (user?.abhaAddress) {
    identifiers.push({
      use: 'secondary',
      system: 'https://phr.abdm.gov.in',
      value: user.abhaAddress,
    });
  }

  const telecom = [];
  if (user?.phone) {
    telecom.push({ system: 'phone', value: user.phone, use: 'mobile' });
  }
  if (user?.email) {
    telecom.push({ system: 'email', value: user.email, use: 'home' });
  }

  const address = [];
  if (typeof user?.address === 'string' && user.address.trim()) {
    address.push({
      use: 'home',
      type: 'both',
      text: user.address.trim(),
      country: 'IN',
    });
  } else if (user?.address && (user.address.street || user.address.city || user.address.state || user.address.pincode)) {
    address.push({
      use: 'home',
      type: 'both',
      line: user.address.street ? [user.address.street] : undefined,
      city: user.address.city || undefined,
      state: user.address.state || undefined,
      postalCode: user.address.pincode || undefined,
      country: 'IN',
    });
  }

  const resource = {
    resourceType: 'Patient',
    id,
    meta: {
      versionId: '1',
      lastUpdated: toIsoDateTime(user?.updatedAt),
      profile: [`${ABDM_PROFILE_BASE}/Patient`],
    },
    identifier: identifiers,
    active: user?.isActive !== false,
    name: [
      {
        use: 'official',
        text: user?.name || 'Unknown Patient',
      },
    ],
    telecom: telecom.length ? telecom : undefined,
    gender: ['male', 'female', 'other'].includes(user?.gender) ? user.gender : 'unknown',
    birthDate: toIsoDate(user?.dob),
    address: address.length ? address : undefined,
  };

  return JSON.parse(JSON.stringify(resource));
};

/**
 * Converts a HealthRecord (diagnosis/consultation/condition) to an HL7 FHIR R4 Condition resource.
 */
const toFHIRCondition = (rawRecord, patient = null) => {
  const record = decryptHealthRecord(rawRecord);
  const id = record?.fhirResourceId || getRefId(record) || uuidv4();
  const patientObj = patient || record?.patient;
  const patientId = getRefId(patientObj);
  const recorderId = getRefId(record?.createdBy);
  const data = record?.data || {};

  const coding = [];
  if (data.icdCode) {
    coding.push({
      system: 'http://hl7.org/fhir/sid/icd-10',
      code: data.icdCode,
      display: data.diagnosis || record?.title,
    });
  } else {
    coding.push({
      system: 'http://snomed.info/sct',
      code: '404684003',
      display: data.diagnosis || record?.title || 'Clinical finding',
    });
  }

  const notes = [];
  if (record?.description) notes.push({ text: record.description });
  if (data.notes) notes.push({ text: data.notes });

  const resource = {
    resourceType: 'Condition',
    id,
    meta: {
      lastUpdated: toIsoDateTime(record?.updatedAt),
      profile: [`${ABDM_PROFILE_BASE}/Condition`],
    },
    clinicalStatus: {
      coding: [
        {
          system: 'http://terminology.hl7.org/CodeSystem/condition-clinical',
          code: data.clinicalStatus || 'active',
          display: 'Active',
        },
      ],
    },
    verificationStatus: {
      coding: [
        {
          system: 'http://terminology.hl7.org/CodeSystem/condition-ver-status',
          code: 'confirmed',
          display: 'Confirmed',
        },
      ],
    },
    category: [
      {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/condition-category',
            code: 'encounter-diagnosis',
            display: 'Encounter Diagnosis',
          },
        ],
      },
    ],
    severity: data.severity
      ? {
          text: String(data.severity),
        }
      : undefined,
    code: {
      coding,
      text: data.diagnosis || record?.title || 'Condition',
    },
    subject: {
      reference: patientId ? `Patient/${patientId}` : undefined,
      display: patientObj?.name || undefined,
    },
    recordedDate: toIsoDateTime(record?.createdAt),
    recorder: recorderId
      ? {
          reference: `Practitioner/${recorderId}`,
          display: record?.createdBy?.name || undefined,
        }
      : undefined,
    note: notes.length ? notes : undefined,
  };

  return JSON.parse(JSON.stringify(resource));
};

/**
 * Converts a Prescription (or medication HealthRecord) to an HL7 FHIR R4 MedicationRequest resource.
 */
const toFHIRMedicationRequest = (rawPrescription, patient = null, doctor = null) => {
  const prescription = decryptHealthRecord(rawPrescription);
  const id = getRefId(prescription) || uuidv4();
  const patientObj = patient || prescription?.patient;
  const doctorObj = doctor || prescription?.doctor || prescription?.createdBy;
  const patientId = getRefId(patientObj);
  const doctorId = getRefId(doctorObj);

  const medicines = Array.isArray(prescription?.medicines)
    ? prescription.medicines
    : Array.isArray(prescription?.data?.medicines)
    ? prescription.data.medicines
    : [];

  const statusMap = {
    active: 'active',
    pending: 'active',
    verified: 'active',
    dispensed: 'completed',
    partially_dispensed: 'active',
    cancelled: 'cancelled',
    expired: 'stopped',
  };

  const primaryMedicine = medicines[0]?.name || prescription?.title || 'Prescribed Medication';

  const dosageInstruction = medicines.map((med, index) => ({
    sequence: index + 1,
    text: [med.name, med.dosage, med.frequency, med.duration, med.instructions]
      .filter(Boolean)
      .join(' - '),
    additionalInstruction: med.instructions ? [{ text: med.instructions }] : undefined,
    timing: med.frequency ? { code: { text: med.frequency } } : undefined,
    doseAndRate: med.dosage
      ? [
          {
            doseQuantity: {
              unit: med.dosage,
            },
          },
        ]
      : undefined,
  }));

  const resource = {
    resourceType: 'MedicationRequest',
    id,
    meta: {
      lastUpdated: toIsoDateTime(prescription?.updatedAt),
      profile: [`${ABDM_PROFILE_BASE}/MedicationRequest`],
    },
    status: statusMap[prescription?.status] || 'active',
    intent: 'order',
    medicationCodeableConcept: {
      text:
        medicines.length > 1
          ? medicines.map((m) => m.name).join(', ')
          : primaryMedicine,
    },
    subject: {
      reference: patientId ? `Patient/${patientId}` : undefined,
      display: patientObj?.name || undefined,
    },
    authoredOn: toIsoDateTime(prescription?.createdAt),
    requester: doctorId
      ? {
          reference: `Practitioner/${doctorId}`,
          display: doctorObj?.name || undefined,
        }
      : undefined,
    reasonCode: prescription?.diagnosis
      ? [{ text: prescription.diagnosis }]
      : undefined,
    dosageInstruction: dosageInstruction.length ? dosageInstruction : undefined,
    dispenseRequest: {
      quantity: {
        value: medicines.reduce((sum, m) => sum + (Number(m.quantity) || 1), 0),
        unit: 'units',
      },
    },
    note: prescription?.notes ? [{ text: prescription.notes }] : undefined,
  };

  return JSON.parse(JSON.stringify(resource));
};

/**
 * Converts a LabTest or diagnostic HealthRecord into an HL7 FHIR R4 DiagnosticReport resource.
 */
const toFHIRDiagnosticReport = (rawReportInput, patient = null, performer = null) => {
  const reportInput = decryptHealthRecord(decryptLabTest(rawReportInput));
  const id = reportInput?.fhirResourceId || getRefId(reportInput) || uuidv4();
  const patientObj = patient || reportInput?.patient;
  const performerObj =
    performer || reportInput?.laboratory || reportInput?.institution || reportInput?.createdBy;
  const patientId = getRefId(patientObj);
  const performerId = getRefId(performerObj);
  const data = reportInput?.data || {};

  const statusMap = {
    ordered: 'registered',
    sample_collected: 'preliminary',
    in_progress: 'preliminary',
    completed: 'final',
    cancelled: 'cancelled',
  };

  const resultsObj = reportInput?.results || data.results;
  const contained = [];
  const resultRefs = [];

  if (resultsObj && typeof resultsObj === 'object' && !Array.isArray(resultsObj)) {
    Object.entries(resultsObj).forEach(([key, val], idx) => {
      const obsId = `obs-${id}-${idx + 1}`;
      const obs = {
        resourceType: 'Observation',
        id: obsId,
        status: 'final',
        code: { text: key },
        subject: patientId ? { reference: `Patient/${patientId}` } : undefined,
        valueString: typeof val === 'object' ? JSON.stringify(val) : String(val),
      };
      contained.push(obs);
      resultRefs.push({ reference: `#${obsId}`, display: `${key}: ${obs.valueString}` });
    });
  }

  const presentedForm = [];
  if (reportInput?.reportUrl) {
    presentedForm.push({
      contentType: 'application/pdf',
      url: reportInput.reportUrl,
      title: `${reportInput.testName || reportInput.title || 'Diagnostic'} Report`,
    });
  }
  if (Array.isArray(reportInput?.documents)) {
    reportInput.documents.forEach((doc) => {
      presentedForm.push({
        contentType: doc.fileType || 'application/octet-stream',
        url: doc.fileUrl,
        title: doc.fileName,
      });
    });
  }

  const resource = {
    resourceType: 'DiagnosticReport',
    id,
    meta: {
      lastUpdated: toIsoDateTime(reportInput?.updatedAt),
      profile: [`${ABDM_PROFILE_BASE}/DiagnosticReportLab`],
    },
    contained: contained.length ? contained : undefined,
    status: statusMap[reportInput?.status] || 'final',
    category: [
      {
        coding: [
          {
            system: 'http://terminology.hl7.org/CodeSystem/v2-0074',
            code: 'LAB',
            display: reportInput?.category || data.category || 'Laboratory',
          },
        ],
      },
    ],
    code: {
      coding: reportInput?.testCode || data.testCode
        ? [
            {
              system: 'http://loinc.org',
              code: reportInput?.testCode || data.testCode,
              display: reportInput?.testName || reportInput?.title,
            },
          ]
        : undefined,
      text: reportInput?.testName || reportInput?.title || 'Diagnostic Report',
    },
    subject: {
      reference: patientId ? `Patient/${patientId}` : undefined,
      display: patientObj?.name || undefined,
    },
    effectiveDateTime: toIsoDateTime(
      reportInput?.sampleCollectedAt || reportInput?.createdAt
    ),
    issued: toIsoDateTime(reportInput?.updatedAt || reportInput?.createdAt),
    performer: performerId
      ? [
          {
            reference: `Organization/${performerId}`,
            display: performerObj?.name || undefined,
          },
        ]
      : undefined,
    result: resultRefs.length ? resultRefs : undefined,
    conclusion:
      reportInput?.interpretation || data.interpretation || reportInput?.description || undefined,
    presentedForm: presentedForm.length ? presentedForm : undefined,
  };

  return JSON.parse(JSON.stringify(resource));
};

/**
 * Wraps an array of FHIR R4 resources into a FHIR R4 Bundle.
 */
const toFHIRBundle = (resources = [], type = 'collection') => {
  const validResources = Array.isArray(resources) ? resources.filter(Boolean) : [resources].filter(Boolean);
  const bundleId = uuidv4();

  const bundle = {
    resourceType: 'Bundle',
    id: bundleId,
    meta: {
      lastUpdated: new Date().toISOString(),
      profile: [`${ABDM_PROFILE_BASE}/DocumentBundle`],
    },
    type,
    timestamp: new Date().toISOString(),
    total: validResources.length,
    entry: validResources.map((res) => ({
      fullUrl: `urn:uuid:${res.id || uuidv4()}`,
      resource: res,
    })),
  };

  return bundle;
};

/**
 * Converts a HealthRecord (and optional linked Prescription/LabTest) into its FHIR R4 representation.
 */
const healthRecordToFHIR = (rawRecord, { prescription = null, labTest = null } = {}) => {
  const record = decryptHealthRecord(rawRecord);
  const unwrappedLab = labTest ? decryptLabTest(labTest) : null;
  const typeHint = (record?.fhirResourceType || record?.recordType || '').toLowerCase();

  if (typeHint === 'medicationrequest' || typeHint === 'prescription') {
    return toFHIRMedicationRequest(prescription || record, record?.patient, record?.createdBy);
  }

  if (
    typeHint === 'diagnosticreport' ||
    typeHint === 'lab_report' ||
    typeHint === 'diagnostic' ||
    typeHint === 'imaging'
  ) {
    return toFHIRDiagnosticReport(unwrappedLab || record, record?.patient, record?.institution || record?.createdBy);
  }

  if (typeHint === 'condition' || typeHint === 'diagnosis' || typeHint === 'consultation') {
    return toFHIRCondition(record, record?.patient);
  }

  // Fallback generic DocumentReference for immunization, discharge_summary, etc.
  const id = record?.fhirResourceId || getRefId(record) || uuidv4();
  const patientId = getRefId(record?.patient);
  const authorId = getRefId(record?.createdBy);

  return JSON.parse(
    JSON.stringify({
      resourceType: 'DocumentReference',
      id,
      meta: {
        lastUpdated: toIsoDateTime(record?.updatedAt),
      },
      status: 'current',
      type: {
        text: record?.recordType || 'health_record',
      },
      subject: patientId
        ? {
            reference: `Patient/${patientId}`,
            display: record?.patient?.name,
          }
        : undefined,
      date: toIsoDateTime(record?.createdAt),
      author: authorId
        ? [
            {
              reference: `Practitioner/${authorId}`,
              display: record?.createdBy?.name,
            },
          ]
        : undefined,
      description: record?.description || record?.title,
      content: (record?.documents || []).map((doc) => ({
        attachment: {
          contentType: doc.fileType || 'application/octet-stream',
          url: doc.fileUrl,
          title: doc.fileName,
          creation: toIsoDateTime(doc.uploadedAt),
        },
      })),
    })
  );
};

/**
 * Validates an individual HL7 FHIR R4 resource against core NRCeS / ABDM structural rules.
 */
const validateFHIRResource = (resource) => {
  const errors = [];
  if (!resource || typeof resource !== 'object' || Array.isArray(resource)) {
    return { valid: false, resourceType: null, errors: ['FHIR resource must be a JSON object.'] };
  }

  const { resourceType, id } = resource;
  if (!resourceType || typeof resourceType !== 'string') {
    errors.push('Missing required field: resourceType.');
  }
  if (!id || typeof id !== 'string') {
    errors.push(`${resourceType || 'Resource'}: missing required string id.`);
  }

  switch (resourceType) {
    case 'Patient':
      if (!Array.isArray(resource.name) || resource.name.length === 0) {
        errors.push('Patient: at least one name entry is required.');
      }
      if (!Array.isArray(resource.identifier) || resource.identifier.length === 0) {
        errors.push('Patient: at least one identifier (ABHA or MRN) is required.');
      }
      if (
        resource.gender &&
        !['male', 'female', 'other', 'unknown'].includes(resource.gender)
      ) {
        errors.push(`Patient: invalid FHIR AdministrativeGender "${resource.gender}".`);
      }
      break;

    case 'Condition':
      if (!resource.subject || !resource.subject.reference) {
        errors.push('Condition: subject.reference is required.');
      }
      if (!resource.code || (!Array.isArray(resource.code.coding) && !resource.code.text)) {
        errors.push('Condition: code (coding or text) is required.');
      }
      break;

    case 'MedicationRequest':
      if (!resource.status || !resource.intent) {
        errors.push('MedicationRequest: status and intent are required.');
      }
      if (!resource.subject || !resource.subject.reference) {
        errors.push('MedicationRequest: subject.reference is required.');
      }
      if (!resource.medicationCodeableConcept) {
        errors.push('MedicationRequest: medicationCodeableConcept is required.');
      }
      break;

    case 'DiagnosticReport':
      if (!resource.status) {
        errors.push('DiagnosticReport: status is required.');
      }
      if (!resource.code || (!Array.isArray(resource.code.coding) && !resource.code.text)) {
        errors.push('DiagnosticReport: code is required.');
      }
      if (!resource.subject || !resource.subject.reference) {
        errors.push('DiagnosticReport: subject.reference is required.');
      }
      break;

    case 'DocumentReference':
      if (!resource.status) {
        errors.push('DocumentReference: status is required.');
      }
      if (!resource.type) {
        errors.push('DocumentReference: type is required.');
      }
      break;

    case 'Bundle': {
      const bundleResult = validateFHIRBundle(resource);
      return bundleResult;
    }

    default:
      break;
  }

  return {
    valid: errors.length === 0,
    resourceType: resourceType || null,
    errors,
  };
};

/**
 * Validates an HL7 FHIR R4 Bundle and every embedded resource entry.
 */
const validateFHIRBundle = (bundle) => {
  const errors = [];
  if (!bundle || typeof bundle !== 'object' || bundle.resourceType !== 'Bundle') {
    return { valid: false, resourceType: 'Bundle', errors: ['Expected resourceType "Bundle".'] };
  }
  if (!['document', 'message', 'transaction', 'collection', 'searchset'].includes(bundle.type)) {
    errors.push(`Bundle: unsupported Bundle.type "${bundle.type}".`);
  }
  if (!Array.isArray(bundle.entry)) {
    errors.push('Bundle: entry must be an array.');
  } else {
    bundle.entry.forEach((item, index) => {
      if (!item || !item.fullUrl || !item.resource) {
        errors.push(`Bundle.entry[${index}]: fullUrl and resource are required.`);
        return;
      }
      const resCheck = validateFHIRResource(item.resource);
      if (!resCheck.valid) {
        resCheck.errors.forEach((msg) => errors.push(`Bundle.entry[${index}].${msg}`));
      }
    });
  }

  return {
    valid: errors.length === 0,
    resourceType: 'Bundle',
    entryCount: Array.isArray(bundle.entry) ? bundle.entry.length : 0,
    errors,
  };
};

module.exports = {
  toFHIRPatient,
  toFHIRCondition,
  toFHIRMedicationRequest,
  toFHIRDiagnosticReport,
  toFHIRBundle,
  healthRecordToFHIR,
  validateFHIRResource,
  validateFHIRBundle,
};
