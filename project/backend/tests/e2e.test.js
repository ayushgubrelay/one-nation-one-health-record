const { describe, it, before, after } = require('node:test');
const assert = require('node:assert/strict');
const http = require('node:http');
const mongoose = require('mongoose');
const dotenv = require('dotenv');
const path = require('path');

dotenv.config({ path: path.join(__dirname, '..', '.env') });
process.env.NODE_ENV = 'test';
process.env.ALLOW_DEMO_OTP = 'true';
// Ensure offline E2E tests never invoke external SMS carriers unless a test binds a local mock URL.
process.env.FAST2SMS_API_KEY = '';
process.env.TWILIO_ACCOUNT_SID = '';
process.env.TWILIO_AUTH_TOKEN = '';
process.env.MSG91_AUTH_KEY = '';
process.env.SMS_WEBHOOK_URL = '';
process.env.SMS_PROVIDER = 'none';
// Isolate automated E2E runs into a dedicated test database so local dev accounts remain intact.
const rawUri = process.env.MONGODB_URI || 'mongodb://localhost:27017/abha_health_platform';
process.env.MONGODB_URI = /_test(\?|$)/.test(rawUri)
  ? rawUri
  : rawUri.replace(/\/([^/?]+)(\?|$)/, '/$1_test$2');

const fs = require('fs');
const { app } = require('../server');
const { seedDatabase } = require('../seed/seedData');
const { encryptPayload, decryptPayload } = require('../utils/encryption');
const { toFHIRPatient, validateFHIRResource, validateFHIRBundle } = require('../utils/fhirHelper');
const User = require('../models/User');
const Consent = require('../models/Consent');

let server;
let baseUrl;

const apiRequest = async (method, urlPath, { token, body } = {}) => {
  const headers = { 'Content-Type': 'application/json' };
  if (token) headers.Authorization = `Bearer ${token}`;

  const res = await fetch(`${baseUrl}${urlPath}`, {
    method,
    headers,
    body: body ? JSON.stringify(body) : undefined,
  });

  const text = await res.text();
  let json;
  try {
    json = JSON.parse(text);
  } catch {
    json = text;
  }
  return { status: res.status, data: json, headers: res.headers };
};

describe('One Nation One Health Record - Full Stack API & Workflow E2E', () => {
  const tokens = {};
  let patientId;
  let doctorId;
  let secondaryDoctorToken;
  let createdRecordId;
  let createdConsentId;
  let createdPrescriptionId;
  let createdLabTestId;
  let createdMedicineId;
  let createdAppointmentId;
  let createdInstitutionId;

  before(async () => {
    await seedDatabase();
    await new Promise((resolve) => {
      server = http.createServer(app);
      server.listen(0, () => {
        const { port } = server.address();
        baseUrl = `http://127.0.0.1:${port}/api`;
        resolve();
      });
    });
  });

  after(async () => {
    if (server) {
      await new Promise((resolve) => server.close(resolve));
    }
    await mongoose.connection.close();
  });

  it('GET /api/health confirms connected DB and security settings', async () => {
    const res = await apiRequest('GET', '/health');
    assert.equal(res.status, 200);
    assert.equal(res.data.success, true);
    assert.equal(res.data.database, 'connected');
    assert.equal(res.data.security.rbac, true);
    assert.equal(res.data.security.encryption, 'AES-256-GCM');
  });

  it('AES-256-GCM encryption/decryption roundtrip works for FHIR health payloads', () => {
    const sample = { resourceType: 'Patient', abhaId: '12-3456-7890-1234', diagnosis: 'Controlled' };
    const encrypted = encryptPayload(sample);
    assert.equal(encrypted.algorithm, 'AES-256-GCM');
    assert.ok(encrypted.ciphertext);
    const decrypted = decryptPayload(encrypted);
    assert.deepEqual(decrypted, sample);
  });

  it('Logs in all 5 stakeholder roles + secondary doctor via JWT', async () => {
    const credentials = [
      ['patient', 'patient@demo.com', 'Patient@123'],
      ['doctor', 'doctor@demo.com', 'Doctor@123'],
      ['pharmacy', 'pharmacy@demo.com', 'Pharmacy@123'],
      ['laboratory', 'lab@demo.com', 'Lab@1234'],
      ['admin', 'admin@abha.gov.in', 'Admin@123'],
    ];

    for (const [role, email, password] of credentials) {
      const res = await apiRequest('POST', '/auth/login', { body: { email, password } });
      assert.equal(res.status, 200, `Login failed for ${role}`);
      assert.ok(res.data.token);
      assert.equal(res.data.user.role, role);
      tokens[role] = res.data.token;
      if (role === 'patient') patientId = res.data.user.id;
      if (role === 'doctor') doctorId = res.data.user.id;
    }

    const secRes = await apiRequest('POST', '/auth/login', {
      body: { email: 'dr.meera@demo.com', password: 'Doctor@123' },
    });
    assert.equal(secRes.status, 200);
    secondaryDoctorToken = secRes.data.token;
  });

  it('Authenticates patient via ABHA ID + OTP flow', async () => {
    const otpRes = await apiRequest('POST', '/auth/abha/send-otp', {
      body: { abhaId: '12-3456-7890-1234' },
    });
    assert.equal(otpRes.status, 200);
    assert.equal(otpRes.data.otpSent, true);
    const otp = otpRes.data.demoOtp || '123456';

    const verifyRes = await apiRequest('POST', '/auth/abha/verify-otp', {
      body: { abhaId: '12-3456-7890-1234', otp },
    });
    assert.equal(verifyRes.status, 200);
    assert.ok(verifyRes.data.token);
    assert.equal(verifyRes.data.user.abhaId, '12-3456-7890-1234');
  });

  it('Enforces strict RBAC across protected dashboards', async () => {
    const unauth = await apiRequest('GET', '/patients/overview');
    assert.equal(unauth.status, 401);

    const wrongRole1 = await apiRequest('GET', '/admin/overview', { token: tokens.patient });
    assert.equal(wrongRole1.status, 403);

    const wrongRole2 = await apiRequest('GET', '/doctors/overview', { token: tokens.pharmacy });
    assert.equal(wrongRole2.status, 403);

    const wrongRole3 = await apiRequest('GET', '/laboratory/overview', { token: tokens.doctor });
    assert.equal(wrongRole3.status, 403);
  });

  it('Patient dashboard, medical history, prescriptions, lab reports, and appointments work', async () => {
    const ov = await apiRequest('GET', '/patients/overview', { token: tokens.patient });
    assert.equal(ov.status, 200);
    assert.ok(ov.data.stats.totalRecords >= 3);
    assert.ok(Array.isArray(ov.data.recordsByCategory));
    assert.ok(Array.isArray(ov.data.monthlyActivity));

    const hist = await apiRequest('GET', '/patients/medical-history', { token: tokens.patient });
    assert.equal(hist.status, 200);
    assert.ok(hist.data.records.length >= 3);

    const doctorsList = await apiRequest('GET', '/appointments/doctors', { token: tokens.patient });
    assert.equal(doctorsList.status, 200);
    assert.ok(doctorsList.data.doctors.length >= 1);

    const bookRes = await apiRequest('POST', '/appointments', {
      token: tokens.patient,
      body: {
        doctorId,
        date: new Date(Date.now() + 3 * 86400000).toISOString().split('T')[0],
        time: '04:00 PM',
        type: 'Teleconsultation',
        reason: 'E2E automated follow-up appointment',
      },
    });
    assert.equal(bookRes.status, 201);
    createdAppointmentId = bookRes.data.appointment.id;

    const cancelRes = await apiRequest('PATCH', `/appointments/${createdAppointmentId}/cancel`, {
      token: tokens.patient,
      body: { reason: 'E2E test cleanup' },
    });
    assert.equal(cancelRes.status, 200);
    assert.equal(cancelRes.data.appointment.status, 'cancelled');
  });

  it('Enforces Consent-Based Access Control between Doctor & Patient (ABDM HIU/HIP)', async () => {
    // 1. Secondary doctor (Dr. Meera) has NO granted consent yet -> must receive 403
    const blockedRes = await apiRequest('GET', `/doctors/patients/${patientId}/records`, {
      token: secondaryDoctorToken,
    });
    assert.equal(blockedRes.status, 403);
    assert.equal(blockedRes.data.consentRequired, true);

    // 2. Dr. Meera requests consent
    const reqRes = await apiRequest('POST', '/consents/request', {
      token: secondaryDoctorToken,
      body: {
        patientId,
        purpose: 'E2E Cardiac Assessment',
        recordTypes: ['Consultations', 'Lab Reports', 'Diagnoses'],
      },
    });
    assert.equal(reqRes.status, 201);
    createdConsentId = reqRes.data.consent.id;
    assert.equal(reqRes.data.consent.status, 'pending');

    // 3. Patient grants consent
    const grantRes = await apiRequest('PATCH', `/consents/${createdConsentId}/grant`, {
      token: tokens.patient,
    });
    assert.equal(grantRes.status, 200);
    assert.equal(grantRes.data.consent.status, 'granted');

    // 4. Dr. Meera can now access records
    const allowedRes = await apiRequest('GET', `/doctors/patients/${patientId}/records`, {
      token: secondaryDoctorToken,
    });
    assert.equal(allowedRes.status, 200);
    assert.equal(allowedRes.data.hasConsent, true);
    assert.ok(allowedRes.data.records.length >= 1);

    // 5. Patient revokes consent -> Dr. Meera is blocked again
    const revokeRes = await apiRequest('PATCH', `/consents/${createdConsentId}/revoke`, {
      token: tokens.patient,
      body: { reason: 'Assessment finished' },
    });
    assert.equal(revokeRes.status, 200);
    assert.equal(revokeRes.data.consent.status, 'revoked');

    const reblockedRes = await apiRequest('GET', `/doctors/patients/${patientId}/records`, {
      token: secondaryDoctorToken,
    });
    assert.equal(reblockedRes.status, 403);
  });

  it('Doctor creates Diagnosis + Prescription + Lab Order, and exports HL7 FHIR R4 Bundle', async () => {
    const diagRes = await apiRequest('POST', '/doctors/diagnosis', {
      token: tokens.doctor,
      body: {
        patientId,
        title: 'Hyperlipidemia Screening',
        icdCode: 'E78.5',
        clinicalNotes: 'E2E automated diagnosis with Rx and lab order.',
        medicines: [
          {
            name: 'Metformin Hydrochloride',
            dosage: '500 mg',
            frequency: 'Once daily',
            duration: '15 days',
            quantity: 5,
          },
        ],
        labOrders: [
          {
            testName: 'Renal Function Test (RFT)',
            category: 'Biochemistry',
            priority: 'Routine',
          },
        ],
      },
    });
    assert.equal(diagRes.status, 201);
    createdRecordId = diagRes.data.healthRecord.id;
    createdPrescriptionId = diagRes.data.prescription.id;
    createdLabTestId = diagRes.data.labTests[0].id;

    const fhirRes = await apiRequest('GET', `/abdm/fhir/${createdRecordId}`, {
      token: tokens.patient,
    });
    assert.equal(fhirRes.status, 200);
    assert.equal(fhirRes.data.fhirBundle.resourceType, 'Bundle');
    assert.ok(fhirRes.data.fhirBundle.entry.length >= 2);
  });

  it('Pharmacy verifies & dispenses prescription and updates inventory stock', async () => {
    const addMed = await apiRequest('POST', '/pharmacy/inventory', {
      token: tokens.pharmacy,
      body: {
        name: 'Vitamin B12 Methylcobalamin',
        genericName: 'Methylcobalamin',
        category: 'Supplement',
        batchNo: 'B-E2E-001',
        stock: 100,
        reorderLevel: 20,
        expiryDate: '2028-01-01',
        unitPrice: 12.5,
      },
    });
    assert.equal(addMed.status, 201);
    createdMedicineId = addMed.data.medicine.id;

    const verifyRx = await apiRequest('PATCH', `/pharmacy/prescriptions/${createdPrescriptionId}/verify`, {
      token: tokens.pharmacy,
    });
    assert.equal(verifyRx.status, 200);
    assert.equal(verifyRx.data.prescription.verifiedByPharmacy, true);

    const dispenseRx = await apiRequest('POST', `/pharmacy/prescriptions/${createdPrescriptionId}/dispense`, {
      token: tokens.pharmacy,
      body: { counselingNotes: 'Take after meals' },
    });
    assert.equal(dispenseRx.status, 200);
    assert.equal(dispenseRx.data.prescription.status, 'dispensed');

    const updStock = await apiRequest('PATCH', `/pharmacy/inventory/${createdMedicineId}`, {
      token: tokens.pharmacy,
      body: { stock: 125 },
    });
    assert.equal(updStock.status, 200);
    assert.equal(updStock.data.medicine.stock, 125);
  });

  it('Laboratory updates test status, submits structured results, and links FHIR report to patient record', async () => {
    const statusRes = await apiRequest('PATCH', `/laboratory/test-requests/${createdLabTestId}/status`, {
      token: tokens.laboratory,
      body: { status: 'sample_collected' },
    });
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.labTest.status, 'sample_collected');

    const resultsRes = await apiRequest('POST', `/laboratory/test-requests/${createdLabTestId}/results`, {
      token: tokens.laboratory,
      body: {
        parameters: [
          { name: 'Serum Creatinine', value: '0.95', unit: 'mg/dL', range: '0.7 - 1.3', flag: 'normal' },
          { name: 'Blood Urea', value: '24', unit: 'mg/dL', range: '15 - 40', flag: 'normal' },
        ],
        interpretation: 'Normal renal function parameters.',
        isAbnormal: false,
      },
    });
    assert.equal(resultsRes.status, 200);
    assert.equal(resultsRes.data.labTest.status, 'completed');
    assert.ok(resultsRes.data.healthRecord.id);
  });

  it('Admin verifies providers, manages HFR institutions, views audit logs, analytics, and settings', async () => {
    const instRes = await apiRequest('POST', '/admin/institutions', {
      token: tokens.admin,
      body: {
        name: 'E2E Apollo Hub',
        type: 'Hospital',
        hfrId: 'IN-DL-HFR-99999',
        registrationNumber: 'CEA-E2E-99999',
        city: 'New Delhi',
        state: 'Delhi',
        contactEmail: 'hub@e2e.org',
        phone: '+91-11-99998888',
      },
    });
    assert.equal(instRes.status, 201);
    createdInstitutionId = instRes.data.institution.id;

    const verifyInst = await apiRequest('PATCH', `/admin/institutions/${createdInstitutionId}/verify`, {
      token: tokens.admin,
      body: { verified: true },
    });
    assert.equal(verifyInst.status, 200);
    assert.equal(verifyInst.data.institution.verified, true);

    const logsRes = await apiRequest('GET', '/admin/audit-logs', { token: tokens.admin });
    assert.equal(logsRes.status, 200);
    assert.ok(logsRes.data.auditLogs.length > 0);
    assert.equal(typeof logsRes.data.auditLogs[0].user, 'string');

    const analyticsRes = await apiRequest('GET', '/admin/analytics', { token: tokens.admin });
    assert.equal(analyticsRes.status, 200);
    assert.ok(Array.isArray(analyticsRes.data.data.userDistribution));
    assert.ok(Array.isArray(analyticsRes.data.data.recordsTrend));
    assert.ok(analyticsRes.data.data.consentStats);

    const settingsRes = await apiRequest('GET', '/admin/settings', { token: tokens.admin });
    assert.equal(settingsRes.status, 200);
    assert.ok(settingsRes.data.settings.abdmGatewayUrl);
  });

  it('ABDM Sandbox end-to-end workflow: Session, ABHA Create/Verify, HPR/HIP Registration, HIU Consent & Encrypted Transfer', async () => {
    const sess = await apiRequest('POST', '/abdm/session');
    assert.equal(sess.status, 200);
    assert.ok(sess.data.data.accessToken);

    const abhaCreate = await apiRequest('POST', '/abdm/abha/create', {
      body: { name: 'Rohan Das', phone: '9876543210', gender: 'male' },
    });
    assert.equal(abhaCreate.status, 201);
    assert.match(abhaCreate.data.abhaProfile.abhaId, /^\d{2}-\d{4}-\d{4}-\d{4}$/);

    const abhaVerify = await apiRequest('POST', '/abdm/abha/verify', {
      body: { abhaId: '12-3456-7890-1234', otp: '123456' },
    });
    assert.equal(abhaVerify.status, 200);
    assert.equal(abhaVerify.data.verified, true);

    const hpr = await apiRequest('POST', '/abdm/hpr/register', {
      token: tokens.doctor,
      body: { name: 'Dr. Vikram Mehta', registrationNumber: 'MCI-DL-2018-45120' },
    });
    assert.equal(hpr.status, 201);
    assert.ok(hpr.data.registration.hprId);

    const hip = await apiRequest('POST', '/abdm/hip/register', {
      token: tokens.admin,
      body: { institutionId: createdInstitutionId, name: 'E2E Apollo Hub' },
    });
    assert.equal(hip.status, 201);
    assert.ok(hip.data.registration.hipId);

    const hiuConsent = await apiRequest('POST', '/abdm/hiu/consent/request', {
      token: tokens.doctor,
      body: { patientId, purpose: 'ABDM Sandbox E2E Transfer Test' },
    });
    assert.equal(hiuConsent.status, 201);

    const hiReq = await apiRequest('POST', '/abdm/hip/health-info/request', {
      token: tokens.doctor,
      body: { consentArtifactId: hiuConsent.data.abdmConsent.consentArtifactId },
    });
    assert.equal(hiReq.status, 202);

    const transfer = await apiRequest('POST', '/abdm/hip/health-info/transfer', {
      token: tokens.doctor,
      body: {
        transactionId: hiReq.data.hiRequest.transactionId,
        patientId,
      },
    });
    assert.equal(transfer.status, 200);
    assert.equal(transfer.data.transfer.transferStatus, 'DELIVERED');
    assert.equal(transfer.data.transfer.encryptionAlgorithm, 'AES-256-GCM');
    assert.ok(transfer.data.transfer.encryptedEnvelope.ciphertext);
    const decryptedBundle = decryptPayload(transfer.data.transfer.encryptedEnvelope);
    assert.equal(decryptedBundle.resourceType, 'Bundle');
  });

  it('GET /api/abdm/status reports explicit mock-simulation mode and enforces ABDM transfer consent', async () => {
    const statusRes = await apiRequest('GET', '/abdm/status');
    assert.equal(statusRes.status, 200);
    assert.equal(statusRes.data.isSimulated, true);
    assert.equal(statusRes.data.mode, 'mock-simulation');

    const unauthTransfer = await apiRequest('POST', '/abdm/hip/health-info/transfer', {
      token: secondaryDoctorToken,
      body: { patientId },
    });
    assert.equal(unauthTransfer.status, 403);
    assert.equal(unauthTransfer.data.consentRequired, true);
  });

  it('Enforces verified provider gate, NoSQL sanitization, ObjectId validation, and demo OTP disabling', async () => {
    // 1. NoSQL injection attempt must fail
    const nosqlLogin = await apiRequest('POST', '/auth/login', {
      body: { email: { $gt: '' }, password: { $gt: '' } },
    });
    assert.ok([400, 401, 422].includes(nosqlLogin.status));

    // 2. Invalid ObjectId must return 400
    const badId = await apiRequest('GET', `/health-records/not-an-object-id`, {
      token: tokens.patient,
    });
    assert.equal(badId.status, 400);

    // 3. Newly registered doctor is blocked (403) until admin verifies them
    const regDoc = await apiRequest('POST', '/auth/register', {
      body: {
        name: 'Dr. Unverified E2E',
        email: 'unverified.doc@e2e.org',
        phone: '9876543211',
        password: 'Passw0rd!E2E',
        role: 'doctor',
        registrationNumber: 'NMC-E2E-UNVER-01',
        specialization: 'General Medicine',
      },
    });
    assert.equal(regDoc.status, 201);
    assert.equal(regDoc.data.requiresOtpVerification, false);
    assert.ok(regDoc.data.token);
    const unverifiedToken = regDoc.data.token;
    const unverifiedDocId = regDoc.data.user.id;

    const blockedPortal = await apiRequest('GET', '/doctors/overview', { token: unverifiedToken });
    assert.equal(blockedPortal.status, 403);
    assert.equal(blockedPortal.data.verificationRequired, true);

    const verifyDoc = await apiRequest('PATCH', `/admin/users/${unverifiedDocId}/verify`, {
      token: tokens.admin,
      body: { verified: true },
    });
    assert.equal(verifyDoc.status, 200);

    const verifiedPortal = await apiRequest('GET', '/doctors/overview', { token: unverifiedToken });
    assert.equal(verifiedPortal.status, 200);

    // 4. Verified doctor still cannot write diagnosis for unrelated patient without consent or appointment
    const unconsentedWrite = await apiRequest('POST', '/doctors/diagnosis', {
      token: unverifiedToken,
      body: {
        patientId,
        title: 'Unauthorized Diagnosis Attempt',
        clinicalNotes: 'Should fail without consent or appointment',
      },
    });
    assert.equal(unconsentedWrite.status, 403);

    // 5. Disabling ALLOW_DEMO_OTP rejects static '123456' bypass
    const prevDemoOtp = process.env.ALLOW_DEMO_OTP;
    process.env.ALLOW_DEMO_OTP = 'false';
    try {
      await apiRequest('POST', '/auth/abha/send-otp', {
        body: { abhaId: '12-3456-7890-1234' },
      });
      const badOtp = await apiRequest('POST', '/auth/abha/verify-otp', {
        body: { abhaId: '12-3456-7890-1234', otp: '123456' },
      });
      assert.equal(badOtp.status, 401);
    } finally {
      process.env.ALLOW_DEMO_OTP = prevDemoOtp;
    }
  });

  it('Enforces Pharmacy & Laboratory cross-patient / cross-lab isolation and prevents patient clinical record tampering', async () => {
    // 1. Patient cannot modify a doctor-authored HealthRecord
    const tamperRes = await apiRequest('PUT', `/health-records/${createdRecordId}`, {
      token: tokens.patient,
      body: { title: 'Tampered Diagnosis Title' },
    });
    assert.equal(tamperRes.status, 403);

    // 2. Secondary patient (Priya Patel) receives a prescription from Dr. Meera (via appointment)
    const secPatientLogin = await apiRequest('POST', '/auth/login', {
      body: { email: 'priya.patel@demo.com', password: 'Patient@123' },
    });
    assert.equal(secPatientLogin.status, 200);
    const secPatientId = secPatientLogin.data.user.id;
    const secPatientToken = secPatientLogin.data.token;

    const secDoctorUser = await User.findOne({ email: 'dr.meera@demo.com' });
    const secAppt = await apiRequest('POST', '/appointments', {
      token: secPatientToken,
      body: {
        doctorId: secDoctorUser._id.toString(),
        date: new Date(Date.now() + 5 * 86400000).toISOString().split('T')[0],
        time: '11:00 AM',
        type: 'In-Person',
        reason: 'Pharmacy isolation test',
      },
    });
    assert.equal(secAppt.status, 201);

    const priyaRx = await apiRequest('POST', '/doctors/prescriptions', {
      token: secondaryDoctorToken,
      body: {
        patientId: secPatientId,
        diagnosis: 'Seasonal Rhinitis',
        medicines: [{ name: 'Cetirizine 10mg', dosage: '10mg', frequency: 'OD', duration: '5 days', quantity: 5 }],
      },
    });
    assert.equal(priyaRx.status, 201);
    const unconsentedRxId = priyaRx.data.prescription.id;

    // 3. Pharmacy (without Priya's consent) gets 403 on Priya's prescription & 403 on clinical endpoints
    const pharmBlockedRx = await apiRequest('GET', `/pharmacy/prescriptions/${unconsentedRxId}`, {
      token: tokens.pharmacy,
    });
    assert.equal(pharmBlockedRx.status, 403);
    assert.equal(pharmBlockedRx.data.consentRequired, true);

    const pharmBlockedVerify = await apiRequest('PATCH', `/pharmacy/prescriptions/${unconsentedRxId}/verify`, {
      token: tokens.pharmacy,
    });
    assert.equal(pharmBlockedVerify.status, 403);

    const pharmBlockedRecords = await apiRequest('GET', '/health-records', { token: tokens.pharmacy });
    assert.equal(pharmBlockedRecords.status, 403);

    const pharmBlockedFhir = await apiRequest('GET', `/abdm/fhir/${createdRecordId}`, { token: tokens.pharmacy });
    assert.equal(pharmBlockedFhir.status, 403);

    // 4. Register + verify a second laboratory -> blocked (403) from accessing first lab's assigned test
    const regLab2 = await apiRequest('POST', '/auth/register', {
      body: {
        name: 'Second Diagnostics Lab E2E',
        email: 'lab2@e2e.org',
        phone: '9876543212',
        password: 'Passw0rd!Lab2',
        role: 'laboratory',
        licenseNumber: 'NABL-E2E-002',
      },
    });
    assert.equal(regLab2.status, 201);
    assert.ok(regLab2.data.token);
    const lab2Token = regLab2.data.token;
    await apiRequest('PATCH', `/admin/users/${regLab2.data.user.id}/verify`, {
      token: tokens.admin,
      body: { verified: true },
    });

    const crossLabBlocked = await apiRequest('GET', `/laboratory/test-requests/${createdLabTestId}`, {
      token: lab2Token,
    });
    assert.equal(crossLabBlocked.status, 403);

    // 5. Expired consent must block secondaryDoctor
    const secDoctorDoc = await User.findOne({ email: 'dr.meera@demo.com' });
    await Consent.create({
      patient: patientId,
      requester: secDoctorDoc._id,
      requesterRole: 'doctor',
      purpose: 'Expired consent check',
      healthRecordTypes: ['all'],
      status: 'granted',
      expiresAt: new Date(Date.now() - 60000),
      consentArtifactId: `ART-EXP-${Date.now()}`,
    });
    const expiredBlocked = await apiRequest('GET', `/doctors/patients/${patientId}/records`, {
      token: secondaryDoctorToken,
    });
    assert.equal(expiredBlocked.status, 403);
  });

  it('Secures medical document uploads under authenticated /api/documents and blocks public /uploads & unauthorized access', async () => {
    const form = new FormData();
    form.append('patientId', patientId);
    form.append('title', 'Confidential Echo PDF');
    form.append('recordType', 'imaging');
    const pdfBlob = new Blob([Buffer.from('%PDF-1.4\n1 0 obj\n<<>>\nendobj\ntrailer\n<<>>\n%%EOF\n')], {
      type: 'application/pdf',
    });
    form.append('document', pdfBlob, 'echo-report.pdf');

    const uploadRes = await fetch(`${baseUrl}/doctors/documents`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokens.doctor}` },
      body: form,
    });
    const uploadJson = await uploadRes.json();
    assert.equal(uploadRes.status, 201);
    assert.match(uploadJson.document.fileUrl, /^\/api\/documents\/.+/);

    const filename = path.basename(uploadJson.document.fileUrl);
    const serverRoot = baseUrl.replace(/\/api$/, '');

    // Public /uploads static serving must NOT work
    const publicUploadsRes = await fetch(`${serverRoot}/uploads/${filename}`);
    assert.equal(publicUploadsRes.status, 404);

    // Unauthenticated /api/documents must return 401
    const unauthDocRes = await fetch(`${serverRoot}${uploadJson.document.fileUrl}`);
    assert.equal(unauthDocRes.status, 401);

    // Pharmacy must be blocked (403) from clinical documents
    const pharmDocRes = await fetch(`${serverRoot}${uploadJson.document.fileUrl}`, {
      headers: { Authorization: `Bearer ${tokens.pharmacy}` },
    });
    assert.equal(pharmDocRes.status, 403);

    // Secondary doctor (no active consent) must be blocked (403)
    const doc2BlockedRes = await fetch(`${serverRoot}${uploadJson.document.fileUrl}`, {
      headers: { Authorization: `Bearer ${secondaryDoctorToken}` },
    });
    assert.equal(doc2BlockedRes.status, 403);

    // Path traversal attempt must fail (400 or 404)
    const traversalRes = await fetch(`${baseUrl}/documents/..%2F..%2Fpackage.json`, {
      headers: { Authorization: `Bearer ${tokens.admin}` },
    });
    assert.ok([400, 404].includes(traversalRes.status));

    // Patient owner downloads successfully with nosniff + private no-store headers
    const ownerDocRes = await fetch(`${serverRoot}${uploadJson.document.fileUrl}`, {
      headers: { Authorization: `Bearer ${tokens.patient}` },
    });
    assert.equal(ownerDocRes.status, 200);
    assert.equal(ownerDocRes.headers.get('x-content-type-options'), 'nosniff');
    assert.equal(ownerDocRes.headers.get('cache-control'), 'private, no-store');

    // Clean up test file from uploads folder
    const diskPath = path.join(__dirname, '..', 'uploads', filename);
    if (fs.existsSync(diskPath)) fs.unlinkSync(diskPath);

    // Verify denied access attempts were logged in AuditLog
    const deniedLogs = await apiRequest('GET', '/admin/audit-logs?action=UNAUTHORIZED_DOCUMENT_ACCESS', {
      token: tokens.admin,
    });
    assert.equal(deniedLogs.status, 200);
    assert.ok(deniedLogs.data.auditLogs.length >= 1);
  });

  it('Enforces strong password validation and immediate registration without OTP while keeping Admin KYC separation', async () => {
    // 1. Reject weak passwords on registration
    const weakPasswords = [
      'Short1!',          // < 8 chars
      'nouppercase1!',    // no uppercase
      'NOLOWERCASE1!',    // no lowercase
      'NoDigitHere!',     // no digit
      'NoSpecialChar12',  // no special character
    ];
    for (const badPassword of weakPasswords) {
      const res = await apiRequest('POST', '/auth/register', {
        body: {
          name: 'Weak Pwd Test',
          email: 'weak.test@e2e.org',
          phone: '9876543210',
          password: badPassword,
          role: 'patient',
        },
      });
      assert.equal(res.status, 400, `Weak password "${badPassword}" should be rejected`);
      assert.equal(res.data.success, false);
    }

    // 2. Register doctor with strong password & ABHA ID -> immediate token without OTP, KYC remains pending
    const docEmail = 'direct.flow.doc@e2e.org';
    const docAbha = '88-1122-3344-5566';
    const regRes = await apiRequest('POST', '/auth/register', {
      body: {
        name: 'Dr. Direct Auth',
        email: docEmail,
        phone: '9876543213',
        password: 'Strong@Pass123',
        role: 'doctor',
        abhaId: docAbha,
        registrationNumber: 'NMC-DIRECT-E2E-01',
        specialization: 'Cardiology',
      },
    });
    assert.equal(regRes.status, 201);
    assert.equal(regRes.data.requiresOtpVerification, false);
    assert.ok(regRes.data.token);
    assert.equal(regRes.data.user.verified, false);

    // 3. Direct email login succeeds immediately with password (no OTP block)
    const loginRes = await apiRequest('POST', '/auth/login', {
      body: { email: docEmail, password: 'Strong@Pass123' },
    });
    assert.equal(loginRes.status, 200);
    assert.ok(loginRes.data.token);
    assert.equal(loginRes.data.user.verified, false);

    // 4. ABHA OTP login lockout after 5 wrong guesses & verified remains false for unverified doctor
    const abhaOtpReq = await apiRequest('POST', '/auth/abha/send-otp', {
      body: { abhaId: docAbha },
    });
    assert.equal(abhaOtpReq.status, 200);
    for (let i = 0; i < 4; i += 1) {
      const badOtpRes = await apiRequest('POST', '/auth/abha/verify-otp', {
        body: { abhaId: docAbha, otp: '000000' },
      });
      assert.equal(badOtpRes.status, 401);
    }
    const fifthFail = await apiRequest('POST', '/auth/abha/verify-otp', {
      body: { abhaId: docAbha, otp: '000000' },
    });
    assert.equal(fifthFail.status, 429);

    const freshAbhaOtp = await apiRequest('POST', '/auth/abha/send-otp', {
      body: { abhaId: docAbha },
    });
    assert.equal(freshAbhaOtp.status, 200);
    const abhaLoginRes = await apiRequest('POST', '/auth/abha/verify-otp', {
      body: { abhaId: docAbha, otp: freshAbhaOtp.data.demoOtp },
    });
    assert.equal(abhaLoginRes.status, 200);
    assert.equal(abhaLoginRes.data.user.verified, false);

    // 5. Password validation also enforced on /auth/change-password
    const docToken = regRes.data.token;
    const weakChange = await apiRequest('PUT', '/auth/change-password', {
      token: docToken,
      body: { currentPassword: 'Strong@Pass123', newPassword: 'weak' },
    });
    assert.equal(weakChange.status, 400);

    const sameChange = await apiRequest('PUT', '/auth/change-password', {
      token: docToken,
      body: { currentPassword: 'Strong@Pass123', newPassword: 'Strong@Pass123' },
    });
    assert.equal(sameChange.status, 400);

    const validChange = await apiRequest('PUT', '/auth/change-password', {
      token: docToken,
      body: { currentPassword: 'Strong@Pass123', newPassword: 'Stronger@Pass456' },
    });
    assert.equal(validChange.status, 200);

    const loginNewPwd = await apiRequest('POST', '/auth/login', {
      body: { email: docEmail, password: 'Stronger@Pass456' },
    });
    assert.equal(loginNewPwd.status, 200);
  });

  it('Dispatches OTP via configured phone SMS gateway without pre-showing demoOtp when ALLOW_DEMO_OTP=false', async () => {
    const receivedSms = [];
    const smsServer = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', () => {
        try {
          receivedSms.push({
            secret: req.headers['x-sms-webhook-secret'],
            body: JSON.parse(raw),
          });
        } catch {
          // ignore
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(JSON.stringify({ ok: true }));
      });
    });

    await new Promise((resolve) => smsServer.listen(0, resolve));
    const smsPort = smsServer.address().port;

    const prevDemoOtp = process.env.ALLOW_DEMO_OTP;
    const prevWebhookUrl = process.env.SMS_WEBHOOK_URL;
    const prevWebhookSecret = process.env.SMS_WEBHOOK_SECRET;
    const prevSmsProvider = process.env.SMS_PROVIDER;

    process.env.ALLOW_DEMO_OTP = 'false';
    process.env.SMS_PROVIDER = 'webhook';
    process.env.SMS_WEBHOOK_URL = `http://127.0.0.1:${smsPort}/sms`;
    process.env.SMS_WEBHOOK_SECRET = 'test-sms-secret';

    try {
      const regRes = await apiRequest('POST', '/auth/register', {
        body: {
          name: 'Phone OTP Patient',
          email: 'phone.otp.patient@e2e.org',
          phone: '9876549999',
          abhaId: '77-1122-3344-5566',
          password: 'Phone@Otp123',
          role: 'patient',
        },
      });
      assert.equal(regRes.status, 201);
      assert.ok(regRes.data.token);

      const sendAbhaOtp = await apiRequest('POST', '/auth/abha/send-otp', {
        body: { abhaId: '77-1122-3344-5566' },
      });
      assert.equal(sendAbhaOtp.status, 200);
      assert.equal(sendAbhaOtp.data.demoOtp, undefined, 'OTP must NEVER be leaked in HTTP response');
      assert.equal(sendAbhaOtp.data.smsDispatched, true);
      assert.equal(sendAbhaOtp.data.otpChannel, 'webhook');
      assert.equal(sendAbhaOtp.data.maskedPhone, '+91 ******9999');

      assert.equal(receivedSms.length, 1);
      assert.equal(receivedSms[0].secret, 'test-sms-secret');
      assert.equal(receivedSms[0].body.phone, '+919876549999');
      assert.match(receivedSms[0].body.otp, /^\d{6}$/);

      // Verify ABHA OTP login using SMS-received OTP
      const verifyPhoneOtp = await apiRequest('POST', '/auth/abha/verify-otp', {
        body: { abhaId: '77-1122-3344-5566', otp: receivedSms[0].body.otp },
      });
      assert.equal(verifyPhoneOtp.status, 200);
      assert.ok(verifyPhoneOtp.data.token);
    } finally {
      process.env.ALLOW_DEMO_OTP = prevDemoOtp;
      process.env.SMS_WEBHOOK_URL = prevWebhookUrl;
      process.env.SMS_WEBHOOK_SECRET = prevWebhookSecret;
      process.env.SMS_PROVIDER = prevSmsProvider;
      await new Promise((resolve) => smsServer.close(resolve));
    }
  });

  it('Encrypts HealthRecord & LabTest payloads at rest in MongoDB and decrypts only after authorization', async () => {
    const rawHealthRecord = await mongoose.connection.db
      .collection('healthrecords')
      .findOne({ _id: new mongoose.Types.ObjectId(createdRecordId) });

    assert.ok(rawHealthRecord);
    assert.equal(rawHealthRecord.data.__encrypted, true);
    assert.equal(rawHealthRecord.data.algorithm, 'AES-256-GCM');
    assert.ok(rawHealthRecord.data.ciphertext);
    assert.equal(rawHealthRecord.data.diagnosis, undefined, 'Plaintext diagnosis must not persist in MongoDB');

    const rawLabTest = await mongoose.connection.db
      .collection('labtests')
      .findOne({ _id: new mongoose.Types.ObjectId(createdLabTestId) });

    assert.ok(rawLabTest);
    assert.equal(rawLabTest.encryptedClinicalData.__encrypted, true);
    assert.equal(rawLabTest.encryptedClinicalData.algorithm, 'AES-256-GCM');
    assert.equal(rawLabTest.results, undefined, 'Plaintext lab results must not persist in MongoDB');
    assert.equal(rawLabTest.interpretation, undefined, 'Plaintext lab interpretation must not persist in MongoDB');
    assert.deepEqual(rawLabTest.parameters || [], []);

    // Authorized patient fetches decrypted records cleanly
    const patientRecRes = await apiRequest('GET', `/health-records/${createdRecordId}`, {
      token: tokens.patient,
    });
    assert.equal(patientRecRes.status, 200);
    assert.equal(patientRecRes.data.record.data.icdCode, 'E78.5');

    const patientLabRes = await apiRequest('GET', `/patients/lab-reports/${createdLabTestId}`, {
      token: tokens.patient,
    });
    assert.equal(patientLabRes.status, 200);
    assert.equal(patientLabRes.data.report.parameters[0].name, 'Serum Creatinine');
    assert.equal(patientLabRes.data.report.parameters[0].value, '0.95');
    assert.equal(patientLabRes.data.report.interpretation, 'Normal renal function parameters.');

    // Secondary doctor without consent is denied (403) before any decryption is returned
    const blockedRecRes = await apiRequest('GET', `/health-records/${createdRecordId}`, {
      token: secondaryDoctorToken,
    });
    assert.equal(blockedRecRes.status, 403);
  });

  it('Validates HL7 FHIR R4 resources/bundles and handles string addresses accurately', async () => {
    const fhirPatient = toFHIRPatient({
      _id: patientId,
      name: 'String Addr Patient',
      abhaId: '14-9999-8888-7777',
      address: '221B MG Road, Bengaluru, Karnataka',
      gender: 'female',
    });
    assert.equal(fhirPatient.address[0].text, '221B MG Road, Bengaluru, Karnataka');
    assert.equal(validateFHIRResource(fhirPatient).valid, true);

    const invalidCondition = validateFHIRResource({ resourceType: 'Condition', id: 'c-1' });
    assert.equal(invalidCondition.valid, false);
    assert.ok(invalidCondition.errors.length >= 2);

    const fhirRes = await apiRequest('GET', `/health-records/${createdRecordId}/fhir`, {
      token: tokens.patient,
    });
    assert.equal(fhirRes.status, 200);
    assert.equal(fhirRes.data.fhirValidation.valid, true);
    assert.equal(validateFHIRBundle(fhirRes.data.fhirBundle).valid, true);
  });

  it('Enforces MIME checks, safe URLs, consent date bounds, PII masking, verified doctor filtering, and patient uploads', async () => {
    // 1. Patient can upload their own medical record
    const form = new FormData();
    form.append('title', 'Self Uploaded Prescription');
    form.append('recordType', 'prescription');
    form.append('description', 'Outside clinic follow-up');
    const txtBlob = new Blob([Buffer.from('Rx Summary Line 1')], { type: 'text/plain' });
    form.append('document', txtBlob, 'self-rx.txt');

    const selfUpload = await fetch(`${baseUrl}/patients/records`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokens.patient}` },
      body: form,
    });
    const selfUploadJson = await selfUpload.json();
    assert.equal(selfUpload.status, 201);
    assert.ok(selfUploadJson.record.documents[0].fileUrl.startsWith('/api/documents/'));
    const uploadedFilename = path.basename(selfUploadJson.record.documents[0].fileUrl);
    const uploadedDiskPath = path.join(__dirname, '..', 'uploads', uploadedFilename);
    if (fs.existsSync(uploadedDiskPath)) fs.unlinkSync(uploadedDiskPath);

    // 2. Reject spoofed HTML MIME type with .pdf extension
    const badForm = new FormData();
    badForm.append('title', 'Bad File');
    badForm.append('document', new Blob(['<script>alert(1)</script>'], { type: 'text/html' }), 'fake.pdf');
    const badUploadRes = await fetch(`${baseUrl}/patients/records`, {
      method: 'POST',
      headers: { Authorization: `Bearer ${tokens.patient}` },
      body: badForm,
    });
    assert.equal(badUploadRes.status, 400);

    // 3. Reject javascript: XSS document URL
    const xssUrlRes = await apiRequest('POST', '/doctors/documents', {
      token: tokens.doctor,
      body: {
        patientId,
        title: 'XSS Link Attempt',
        fileUrl: 'javascript:alert(1)',
      },
    });
    assert.equal(xssUrlRes.status, 400);

    // 4. Doctor patient search masks PII when doctor has no active consent
    const searchRes = await apiRequest('GET', '/doctors/patients/search?q=Aarav', {
      token: secondaryDoctorToken,
    });
    assert.equal(searchRes.status, 200);
    const searchedPatient = searchRes.data.patients.find((p) => p.id === patientId);
    assert.ok(searchedPatient);
    assert.equal(searchedPatient.piiRedacted, true);
    assert.equal(searchedPatient.phone, undefined);
    assert.equal(searchedPatient.email, undefined);

    // 5. Appointment booking doctor directory excludes unverified doctors
    const docsRes = await apiRequest('GET', '/appointments/doctors', { token: tokens.patient });
    assert.equal(docsRes.status, 200);
    assert.ok(docsRes.data.doctors.every((d) => d.verified === true));
    assert.ok(!docsRes.data.doctors.some((d) => d.email === 'direct.flow.doc@e2e.org'));

    // 6. Reject past consent expiresAt & out-of-bounds admin settings
    const pastConsentRes = await apiRequest('POST', '/consents/request', {
      token: tokens.doctor,
      body: {
        patientId,
        purpose: 'Backdated Consent Check',
        expiresAt: '2020-01-01T00:00:00.000Z',
      },
    });
    assert.equal(pastConsentRes.status, 400);

    const badSettingsRes = await apiRequest('PUT', '/admin/settings', {
      token: tokens.admin,
      body: { defaultConsentExpiryDays: 99999 },
    });
    assert.equal(badSettingsRes.status, 400);
  });

  it('Integrates Fast2SMS OTP delivery with 5-minute expiry, SHA-256 hashing, resend cooldown, and failure rollback', async () => {
    const dispatched = [];
    let simulateFailure = false;

    const fast2smsMock = http.createServer((req, res) => {
      let raw = '';
      req.on('data', (chunk) => {
        raw += chunk;
      });
      req.on('end', () => {
        const parsed = JSON.parse(raw || '{}');
        dispatched.push({
          authorization: req.headers.authorization,
          body: parsed,
        });
        if (simulateFailure) {
          res.writeHead(200, { 'Content-Type': 'application/json' });
          res.end(JSON.stringify({ return: false, status_code: 411, message: 'Invalid Authentication' }));
          return;
        }
        res.writeHead(200, { 'Content-Type': 'application/json' });
        res.end(
          JSON.stringify({
            return: true,
            request_id: `fast2sms-req-${dispatched.length}`,
            message: ['SMS sent successfully.'],
          })
        );
      });
    });

    await new Promise((resolve) => fast2smsMock.listen(0, resolve));
    const mockPort = fast2smsMock.address().port;

    const prevEnv = {
      ALLOW_DEMO_OTP: process.env.ALLOW_DEMO_OTP,
      SMS_PROVIDER: process.env.SMS_PROVIDER,
      FAST2SMS_API_KEY: process.env.FAST2SMS_API_KEY,
      FAST2SMS_API_URL: process.env.FAST2SMS_API_URL,
      FAST2SMS_ROUTE: process.env.FAST2SMS_ROUTE,
      OTP_EXPIRY_MINUTES: process.env.OTP_EXPIRY_MINUTES,
      OTP_RESEND_COOLDOWN_SECONDS: process.env.OTP_RESEND_COOLDOWN_SECONDS,
    };

    process.env.ALLOW_DEMO_OTP = 'false';
    process.env.SMS_PROVIDER = 'auto';
    process.env.FAST2SMS_API_KEY = 'test_fast2sms_secret_key_123';
    process.env.FAST2SMS_API_URL = `http://127.0.0.1:${mockPort}/dev/bulkV2`;
    process.env.FAST2SMS_ROUTE = 'otp';
    process.env.OTP_EXPIRY_MINUTES = '5';
    process.env.OTP_RESEND_COOLDOWN_SECONDS = '30';

    try {
      const targetEmail = 'fast2sms.user@e2e.org';
      const targetPhone = '9876501234';
      const targetAbha = '66-1122-3344-5566';

      // 1. Direct registration succeeds immediately without OTP
      const regRes = await apiRequest('POST', '/auth/register', {
        body: {
          name: 'Fast2SMS Patient',
          email: targetEmail,
          phone: targetPhone,
          abhaId: targetAbha,
          password: 'Fast2Sms@User123',
          role: 'patient',
        },
      });
      assert.equal(regRes.status, 201);
      assert.ok(regRes.data.token);
      assert.equal(dispatched.length, 0);

      // 2. ABHA OTP send dispatches via Fast2SMS with 5-min expiry and SHA-256 hash
      const otpSendRes = await apiRequest('POST', '/auth/abha/send-otp', {
        body: { abhaId: targetAbha },
      });
      assert.equal(otpSendRes.status, 200);
      assert.equal(otpSendRes.data.smsDispatched, true);
      assert.equal(otpSendRes.data.otpChannel, 'fast2sms');
      assert.equal(otpSendRes.data.demoOtp, undefined, 'OTP must never be leaked in HTTP responses');
      assert.equal(dispatched.length, 1);
      assert.equal(dispatched[0].authorization, 'test_fast2sms_secret_key_123');
      assert.equal(dispatched[0].body.route, 'otp');
      assert.equal(dispatched[0].body.numbers, '9876501234');
      assert.match(dispatched[0].body.variables_values, /^\d{6}$/);

      const firstOtp = dispatched[0].body.variables_values;

      // 3. Stored OTP in MongoDB must be a SHA-256 hash (never plaintext) with ~5-min expiry
      const storedUser = await User.findOne({ email: targetEmail }).select('+otpCode +otpExpires');
      assert.ok(storedUser.otpCode);
      assert.notEqual(storedUser.otpCode, firstOtp);
      assert.equal(storedUser.otpCode.length, 64);
      const ttlMs = storedUser.otpExpires.getTime() - Date.now();
      assert.ok(ttlMs > 0 && ttlMs <= 5 * 60 * 1000 + 2000);

      // 4. Immediate resend blocked by 30-second cooldown (429)
      const cooldownRes = await apiRequest('POST', '/auth/abha/send-otp', {
        body: { abhaId: targetAbha },
      });
      assert.equal(cooldownRes.status, 429);

      // 5. After cooldown window elapses, resend dispatches fresh OTP via Fast2SMS
      await User.updateOne(
        { _id: storedUser._id },
        { $set: { otpLastSentAt: new Date(Date.now() - 35 * 1000) } }
      );
      const resendRes = await apiRequest('POST', '/auth/abha/send-otp', {
        body: { abhaId: targetAbha },
      });
      assert.equal(resendRes.status, 200);
      assert.equal(resendRes.data.smsDispatched, true);
      assert.equal(resendRes.data.otpChannel, 'fast2sms');
      assert.equal(resendRes.data.demoOtp, undefined);
      assert.equal(dispatched.length, 2);

      const secondOtp = dispatched[1].body.variables_values;

      // 6. Old OTP is invalidated & new OTP verifies login cleanly
      const staleVerify = await apiRequest('POST', '/auth/abha/verify-otp', {
        body: { abhaId: targetAbha, otp: firstOtp === secondOtp ? '000000' : firstOtp },
      });
      assert.equal(staleVerify.status, 401);

      const validVerify = await apiRequest('POST', '/auth/abha/verify-otp', {
        body: { abhaId: targetAbha, otp: secondOtp },
      });
      assert.equal(validVerify.status, 200);
      assert.ok(validVerify.data.token);

      // Verify /api/health reports safe Fast2SMS readiness without leaking the key
      const healthWithKey = await apiRequest('GET', '/health');
      assert.equal(healthWithKey.status, 200);
      assert.equal(healthWithKey.data.smsOtp.configured, true);
      assert.equal(healthWithKey.data.smsOtp.fast2SmsConfigured, true);
      assert.equal(healthWithKey.data.smsOtp.provider, 'fast2sms');
      assert.equal(JSON.stringify(healthWithKey.data).includes('test_fast2sms_secret_key_123'), false);

      // Quoted key and stale SMS_PROVIDER=none must still route through Fast2SMS instead of demo mode
      await User.updateOne(
        { _id: storedUser._id },
        { $set: { otpLastSentAt: new Date(Date.now() - 35 * 1000) } }
      );
      process.env.SMS_PROVIDER = 'none';
      process.env.FAST2SMS_API_KEY = '"test_fast2sms_secret_key_123"';
      const quotedRes = await apiRequest('POST', '/auth/abha/send-otp', {
        body: { abhaId: targetAbha },
      });
      assert.equal(quotedRes.status, 200);
      assert.equal(quotedRes.data.smsDispatched, true);
      assert.equal(quotedRes.data.otpChannel, 'fast2sms');
      assert.equal(dispatched[dispatched.length - 1].authorization, 'test_fast2sms_secret_key_123');

      // 7. Fast2SMS error ({ return: false }) fails closed (502) without falling back to demo mode
      await User.updateOne(
        { _id: storedUser._id },
        { $set: { otpLastSentAt: new Date(Date.now() - 35 * 1000) } }
      );
      simulateFailure = true;
      const failedOtp = await apiRequest('POST', '/auth/abha/send-otp', {
        body: { abhaId: targetAbha },
      });
      assert.equal(failedOtp.status, 502);
    } finally {
      Object.entries(prevEnv).forEach(([k, v]) => {
        if (v === undefined) delete process.env[k];
        else process.env[k] = v;
      });
      await new Promise((resolve) => fast2smsMock.close(resolve));
    }
  });
});
