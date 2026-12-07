const { decryptHealthRecord, decryptLabTest } = require('./encryption');

const toId = (doc) => {
  if (!doc) return undefined;
  if (typeof doc === 'string') return doc;
  return doc._id ? doc._id.toString() : doc.id ? String(doc.id) : undefined;
};

const formatAddressText = (addr) => {
  if (!addr) return '';
  if (typeof addr === 'string') return addr;
  return [addr.street, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ');
};

const computeAge = (dob) => {
  if (!dob) return null;
  const birth = new Date(dob);
  if (Number.isNaN(birth.getTime())) return null;
  const now = new Date();
  let age = now.getFullYear() - birth.getFullYear();
  const m = now.getMonth() - birth.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birth.getDate())) age -= 1;
  return age;
};

const toTitleCase = (val = '') =>
  String(val)
    .replace(/[_-]+/g, ' ')
    .replace(/\b\w/g, (c) => c.toUpperCase());

const formatTimeLabel = (dateVal) => {
  if (!dateVal) return '10:00 AM';
  const d = new Date(dateVal);
  if (Number.isNaN(d.getTime())) return '10:00 AM';
  let hours = d.getHours();
  const mins = String(d.getMinutes()).padStart(2, '0');
  const ampm = hours >= 12 ? 'PM' : 'AM';
  hours = hours % 12 || 12;
  return `${String(hours).padStart(2, '0')}:${mins} ${ampm}`;
};

const serializeUser = (user) => {
  if (!user) return null;
  const obj = typeof user.toJSON === 'function' ? user.toJSON() : { ...user };
  const id = toId(obj);
  const instName =
    obj.institutionName ||
    (obj.institutionId && typeof obj.institutionId === 'object' ? obj.institutionId.name : '') ||
    '';

  return {
    ...obj,
    id,
    _id: id,
    verified: Boolean(obj.isVerified),
    isEmailVerified: Boolean(obj.isEmailVerified),
    status: obj.isActive === false ? 'disabled' : 'active',
    age: computeAge(obj.dob),
    addressText: formatAddressText(obj.address),
    hospital: obj.role === 'doctor' ? instName : obj.hospital || instName,
    pharmacyName: obj.role === 'pharmacy' ? instName || obj.name : obj.pharmacyName,
    labName: obj.role === 'laboratory' ? instName || obj.name : obj.labName,
    nablId: obj.role === 'laboratory' ? obj.licenseNumber : obj.nablId,
  };
};

const serializeHealthRecord = (rec) => {
  if (!rec) return null;
  const obj = decryptHealthRecord(rec);
  const id = toId(obj);
  const data = obj.data || {};

  const vitals =
    data.vitals && typeof data.vitals === 'object' ? data.vitals : {};
  const medications = Array.isArray(data.medications)
    ? data.medications
    : Array.isArray(data.medicines)
    ? data.medicines.map((m) => (typeof m === 'string' ? m : `${m.name} ${m.dosage || ''}`.trim()))
    : [];

  return {
    ...obj,
    id,
    _id: id,
    type: toTitleCase(obj.recordType || 'Consultation'),
    date: obj.createdAt || new Date(),
    doctorName: obj.createdBy?.name || 'ABDM Registered Provider',
    facility: obj.institution?.name || obj.createdBy?.institutionName || 'ABDM Network Facility',
    summary: obj.description || data.notes || obj.title,
    clinicalNotes: data.notes || obj.description || obj.title,
    icdCode: data.icdCode || '',
    vitals,
    medications,
    status: 'verified',
  };
};

const serializePrescription = (rx) => {
  if (!rx) return null;
  const obj = typeof rx.toObject === 'function' ? rx.toObject() : { ...rx };
  const id = toId(obj);
  return {
    ...obj,
    id,
    _id: id,
    patientId: toId(obj.patient),
    patientName: obj.patient?.name || 'Patient',
    abhaId: obj.patient?.abhaId || '—',
    doctorName: obj.doctor?.name || 'Prescribing Doctor',
    hospital: obj.doctor?.institutionName || 'ABDM Network Clinic',
    date: obj.createdAt,
    validUntil:
      obj.validUntil ||
      new Date(new Date(obj.createdAt || Date.now()).getTime() + 90 * 86400000).toISOString(),
    verifiedByPharmacy: Boolean(obj.isVerified),
  };
};

const serializeLabTest = (test) => {
  if (!test) return null;
  const obj = decryptLabTest(test);
  const id = toId(obj);

  let parameters = Array.isArray(obj.parameters) ? obj.parameters : [];
  if (parameters.length === 0 && obj.results && typeof obj.results === 'object' && !Array.isArray(obj.results)) {
    parameters = Object.entries(obj.results).map(([name, val]) => {
      if (val && typeof val === 'object') {
        return {
          name,
          value: String(val.value ?? ''),
          unit: val.unit || '',
          range: val.range || obj.normalRange || '—',
          flag: val.flag || 'normal',
        };
      }
      const strVal = String(val ?? '');
      const parts = strVal.split(/\s+/);
      return {
        name,
        value: parts[0] || strVal,
        unit: parts.slice(1).join(' '),
        range: obj.normalRange || '—',
        flag: 'normal',
      };
    });
  }

  return {
    ...obj,
    id,
    _id: id,
    patientId: toId(obj.patient),
    patientName: obj.patient?.name || 'Patient',
    abhaId: obj.patient?.abhaId || '—',
    orderedBy: obj.orderedBy?.name || 'Attending Physician',
    orderedById: toId(obj.orderedBy),
    labName: obj.laboratory?.institutionName || obj.institution?.name || obj.laboratory?.name || 'ABDM Diagnostic Lab',
    category: toTitleCase(obj.category || 'other'),
    priority: toTitleCase(obj.priority || 'routine'),
    date: obj.updatedAt || obj.createdAt,
    requestedDate: obj.createdAt,
    parameters,
    isAbnormal: Boolean(obj.isAbnormal) || parameters.some((p) => ['high', 'low', 'critical'].includes(p.flag)),
  };
};

const serializeAppointment = (apt) => {
  if (!apt) return null;
  const obj = typeof apt.toObject === 'function' ? apt.toObject() : { ...apt };
  const id = toId(obj);
  const dt = new Date(obj.dateTime || Date.now());
  const now = new Date();
  const startToday = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const endToday = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);

  let bucket = 'upcoming';
  if (['completed', 'cancelled', 'no_show'].includes(obj.status) || dt < startToday) {
    bucket = 'past';
  } else if (dt >= startToday && dt < endToday) {
    bucket = 'today';
  }

  return {
    ...obj,
    id,
    _id: id,
    patientId: toId(obj.patient),
    patientName: obj.patient?.name || 'Patient',
    abhaId: obj.patient?.abhaId || '—',
    doctorId: toId(obj.doctor),
    doctorName: obj.doctor?.name || 'Doctor',
    specialization: obj.doctor?.specialization || 'General Consultation',
    hospital: obj.institution?.name || obj.doctor?.institutionName || 'ABDM Health Facility',
    date: dt.toISOString(),
    time: formatTimeLabel(dt),
    type: obj.type === 'teleconsultation' ? 'Teleconsultation' : 'In-Person',
    bucket,
  };
};

const serializeConsent = (c) => {
  if (!c) return null;
  const obj = typeof c.toObject === 'function' ? c.toObject() : { ...c };
  const id = toId(obj);
  return {
    ...obj,
    id,
    _id: id,
    patientId: toId(obj.patient),
    patientName: obj.patient?.name || 'Patient',
    patientAbhaId: obj.patient?.abhaId || '—',
    requesterId: toId(obj.requester),
    requesterName: obj.requester?.name || 'Healthcare Provider',
    institution: obj.requester?.institutionName || 'ABDM Participating Institution',
    recordTypes: (obj.healthRecordTypes || []).map(toTitleCase),
    requestedAt: obj.createdAt,
  };
};

const serializeMedicine = (med) => {
  if (!med) return null;
  const obj = typeof med.toObject === 'function' ? med.toObject() : { ...med };
  const id = toId(obj);
  return {
    ...obj,
    id,
    _id: id,
    batchNo: obj.batchNumber || 'N/A',
    stock: obj.quantity ?? 0,
    unitPrice: obj.price ?? 0,
  };
};

const serializeInstitution = (inst) => {
  if (!inst) return null;
  const obj = typeof inst.toObject === 'function' ? inst.toObject() : { ...inst };
  const id = toId(obj);
  const addr = obj.address && typeof obj.address === 'object' ? obj.address : {};
  return {
    ...obj,
    id,
    _id: id,
    type: toTitleCase(obj.type || 'hospital'),
    hfrId: obj.hipId || obj.registrationId,
    registrationNumber: obj.registrationId,
    city: addr.city || '—',
    state: addr.state || '—',
    contactEmail: obj.email || '—',
    verified: Boolean(obj.isVerified),
    status: obj.isVerified ? 'verified' : 'pending',
  };
};

const serializeAuditLog = (log) => {
  if (!log) return null;
  const obj = typeof log.toObject === 'function' ? log.toObject() : { ...log };
  const id = toId(obj);
  const userObj = obj.user && typeof obj.user === 'object' ? obj.user : null;
  return {
    ...obj,
    id,
    _id: id,
    user: userObj ? userObj.name : obj.user ? String(obj.user) : 'System',
    userEmail: userObj?.email || '',
    role: userObj?.role || 'admin',
    status: obj.status || 'success',
  };
};

module.exports = {
  toId,
  formatAddressText,
  computeAge,
  toTitleCase,
  formatTimeLabel,
  serializeUser,
  serializeHealthRecord,
  serializePrescription,
  serializeLabTest,
  serializeAppointment,
  serializeConsent,
  serializeMedicine,
  serializeInstitution,
  serializeAuditLog,
};
