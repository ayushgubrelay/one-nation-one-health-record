const ROLES = {
  PATIENT: 'patient',
  DOCTOR: 'doctor',
  PHARMACY: 'pharmacy',
  LABORATORY: 'laboratory',
  ADMIN: 'admin',
};

const CONSENT_STATUS = {
  PENDING: 'pending',
  GRANTED: 'granted',
  DENIED: 'denied',
  REVOKED: 'revoked',
  EXPIRED: 'expired',
};

const APPOINTMENT_STATUS = {
  SCHEDULED: 'scheduled',
  CONFIRMED: 'confirmed',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  CANCELLED: 'cancelled',
  NO_SHOW: 'no_show',
};

const APPOINTMENT_TYPES = {
  IN_PERSON: 'in_person',
  TELECONSULTATION: 'teleconsultation',
};

const PRESCRIPTION_STATUS = {
  ACTIVE: 'active',
  PENDING: 'pending',
  VERIFIED: 'verified',
  DISPENSED: 'dispensed',
  PARTIALLY_DISPENSED: 'partially_dispensed',
  CANCELLED: 'cancelled',
  EXPIRED: 'expired',
};

const TEST_STATUS = {
  ORDERED: 'ordered',
  REQUESTED: 'requested',
  SAMPLE_COLLECTED: 'sample_collected',
  IN_PROGRESS: 'in_progress',
  COMPLETED: 'completed',
  DELIVERED: 'delivered',
  CANCELLED: 'cancelled',
};

const TEST_PRIORITY = {
  ROUTINE: 'routine',
  URGENT: 'urgent',
  STAT: 'stat',
};

const LAB_TEST_CATEGORIES = [
  'hematology',
  'biochemistry',
  'microbiology',
  'pathology',
  'radiology',
  'immunology',
  'molecular',
  'cardiology',
  'urinalysis',
  'other',
];

const RECORD_TYPES = [
  'consultation',
  'diagnosis',
  'prescription',
  'lab_report',
  'diagnostic',
  'discharge_summary',
  'immunization',
  'imaging',
  'vital_signs',
  'allergy',
  'procedure',
  'wellness',
  'other',
];

const INSTITUTION_TYPES = [
  'hospital',
  'clinic',
  'pharmacy',
  'laboratory',
  'diagnostic_center',
];

const DOSAGE_FORMS = [
  'tablet',
  'capsule',
  'syrup',
  'injection',
  'ointment',
  'drops',
  'inhaler',
  'powder',
  'suspension',
  'patch',
  'other',
];

module.exports = {
  ROLES,
  CONSENT_STATUS,
  APPOINTMENT_STATUS,
  APPOINTMENT_TYPES,
  PRESCRIPTION_STATUS,
  TEST_STATUS,
  TEST_PRIORITY,
  LAB_TEST_CATEGORIES,
  RECORD_TYPES,
  INSTITUTION_TYPES,
  DOSAGE_FORMS,
};
