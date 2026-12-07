const path = require('path');
const dotenv = require('dotenv');
const mongoose = require('mongoose');
const { v4: uuidv4 } = require('uuid');

dotenv.config({ path: path.join(__dirname, '..', '.env') });

const connectDB = require('../config/db');
const User = require('../models/User');
const Institution = require('../models/Institution');
const HealthRecord = require('../models/HealthRecord');
const Consent = require('../models/Consent');
const Appointment = require('../models/Appointment');
const Prescription = require('../models/Prescription');
const LabTest = require('../models/LabTest');
const Medicine = require('../models/Medicine');
const AuditLog = require('../models/AuditLog');
const PlatformSetting = require('../models/PlatformSetting');
const {
  ROLES,
  CONSENT_STATUS,
  APPOINTMENT_STATUS,
  APPOINTMENT_TYPES,
  PRESCRIPTION_STATUS,
  TEST_STATUS,
  TEST_PRIORITY,
} = require('../config/constants');

const seedDatabase = async () => {
  await connectDB();

  console.log('Clearing existing database collections...');
  await Promise.all([
    PlatformSetting.deleteMany({}),
    AuditLog.deleteMany({}),
    Medicine.deleteMany({}),
    LabTest.deleteMany({}),
    Prescription.deleteMany({}),
    Appointment.deleteMany({}),
    Consent.deleteMany({}),
    HealthRecord.deleteMany({}),
    Institution.deleteMany({}),
    User.deleteMany({}),
  ]);

  console.log('Seeding institutions...');
  const [hospitalInst, pharmacyInst, labInst] = await Institution.create([
    {
      name: 'National Integrated Medical Center (AIIMS Annex)',
      type: 'hospital',
      registrationId: 'HOSP-DL-2024-001',
      address: {
        street: 'Ansari Nagar East',
        city: 'New Delhi',
        state: 'Delhi',
        pincode: '110029',
      },
      phone: '+91-11-26588500',
      email: 'contact@nimc-abha.gov.in',
      hipId: 'HIP-NIMC-001',
      hiuId: 'HIU-NIMC-001',
      isVerified: true,
      isActive: true,
    },
    {
      name: 'Jan Aushadhi Digital Pharmacy',
      type: 'pharmacy',
      registrationId: 'PHARM-DL-2024-002',
      address: {
        street: '14 Connaught Place',
        city: 'New Delhi',
        state: 'Delhi',
        pincode: '110001',
      },
      phone: '+91-11-23415678',
      email: 'pharmacy@janaushadhi-demo.in',
      hipId: 'HIP-JADP-002',
      hiuId: 'HIU-JADP-002',
      isVerified: true,
      isActive: true,
    },
    {
      name: 'Metro Reference Diagnostic Laboratory',
      type: 'laboratory',
      registrationId: 'LAB-DL-2024-003',
      address: {
        street: '82 Nehru Place',
        city: 'New Delhi',
        state: 'Delhi',
        pincode: '110019',
      },
      phone: '+91-11-26449900',
      email: 'diagnostics@metrolab-demo.in',
      hipId: 'HIP-MRDL-003',
      hiuId: 'HIU-MRDL-003',
      isVerified: true,
      isActive: true,
    },
  ]);

  console.log('Seeding demo users...');
  const adminUser = await User.create({
    name: 'ABHA Platform Administrator',
    email: 'admin@abha.gov.in',
    password: 'Admin@123',
    role: ROLES.ADMIN,
    phone: '+91-9810000001',
    gender: 'other',
    address: {
      street: 'NHA Bhawan, Janpath',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110001',
    },
    institutionName: hospitalInst.name,
    institutionId: hospitalInst._id,
    isVerified: true,
    isEmailVerified: true,
    isActive: true,
  });

  const patientUser = await User.create({
    name: 'Aarav Sharma',
    email: 'patient@demo.com',
    password: 'Patient@123',
    role: ROLES.PATIENT,
    abhaId: '12-3456-7890-1234',
    abhaAddress: 'aarav.sharma@abdm',
    phone: '+91-9811122233',
    dob: new Date('1992-06-15'),
    gender: 'male',
    bloodGroup: 'B+',
    emergencyContact: 'Priya Sharma (+91-9811122999)',
    address: {
      street: '45 Lajpat Nagar II',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110024',
    },
    isVerified: true,
    isEmailVerified: true,
    isActive: true,
  });

  const secondaryPatient = await User.create({
    name: 'Priya Patel',
    email: 'priya.patel@demo.com',
    password: 'Patient@123',
    role: ROLES.PATIENT,
    abhaId: '91-4567-8901-2345',
    abhaAddress: 'priya.patel@abdm',
    phone: '+91-9822233344',
    dob: new Date('1988-11-03'),
    gender: 'female',
    bloodGroup: 'O+',
    address: {
      street: '19 Satellite Road',
      city: 'Ahmedabad',
      state: 'Gujarat',
      pincode: '380015',
    },
    isVerified: true,
    isEmailVerified: true,
    isActive: true,
  });

  const doctorUser = await User.create({
    name: 'Dr. Vikram Mehta',
    email: 'doctor@demo.com',
    password: 'Doctor@123',
    role: ROLES.DOCTOR,
    phone: '+91-9833344455',
    gender: 'male',
    specialization: 'Internal Medicine & Diabetology',
    qualification: 'MBBS, MD (Internal Medicine)',
    experienceYears: 12,
    registrationNumber: 'MCI-DL-2018-45120',
    hprId: 'HPR-DL-2018-001',
    institutionName: hospitalInst.name,
    institutionId: hospitalInst._id,
    address: {
      street: 'Ansari Nagar East',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110029',
    },
    isVerified: true,
    isEmailVerified: true,
    isActive: true,
  });

  const secondaryDoctor = await User.create({
    name: 'Dr. Meera Nair',
    email: 'dr.meera@demo.com',
    password: 'Doctor@123',
    role: ROLES.DOCTOR,
    phone: '+91-9833344499',
    gender: 'female',
    specialization: 'Cardiology',
    registrationNumber: 'MCI-DL-2020-78214',
    institutionName: hospitalInst.name,
    institutionId: hospitalInst._id,
    isVerified: true,
    isEmailVerified: true,
    isActive: true,
  });

  const pharmacyUser = await User.create({
    name: 'Rajesh Verma (Chief Pharmacist)',
    email: 'pharmacy@demo.com',
    password: 'Pharmacy@123',
    role: ROLES.PHARMACY,
    phone: '+91-9844455566',
    licenseNumber: 'DL-PHARM-2021-8891',
    institutionName: pharmacyInst.name,
    institutionId: pharmacyInst._id,
    address: {
      street: '14 Connaught Place',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110001',
    },
    isVerified: true,
    isEmailVerified: true,
    isActive: true,
  });

  const labUser = await User.create({
    name: 'Dr. Ananya Roy (Pathology Director)',
    email: 'lab@demo.com',
    password: 'Lab@1234',
    role: ROLES.LABORATORY,
    phone: '+91-9855566677',
    licenseNumber: 'NABL-LAB-2022-3314',
    institutionName: labInst.name,
    institutionId: labInst._id,
    address: {
      street: '82 Nehru Place',
      city: 'New Delhi',
      state: 'Delhi',
      pincode: '110019',
    },
    isVerified: true,
    isEmailVerified: true,
    isActive: true,
  });

  // Link administrators to institutions
  hospitalInst.administrators = [adminUser._id, doctorUser._id];
  pharmacyInst.administrators = [pharmacyUser._id];
  labInst.administrators = [labUser._id];
  await Promise.all([hospitalInst.save(), pharmacyInst.save(), labInst.save()]);

  console.log('Seeding health records...');
  const [consultRecord, labRecord, immunizationRecord] = await HealthRecord.create([
    {
      patient: patientUser._id,
      recordType: 'diagnosis',
      title: 'Type 2 Diabetes Mellitus - Routine Review',
      description: 'Annual glycemic assessment and blood pressure evaluation.',
      data: {
        diagnosis: 'Type 2 Diabetes Mellitus without complications',
        icdCode: 'E11.9',
        severity: 'moderate',
        symptoms: ['Mild fatigue', 'Increased thirst'],
        vitals: {
          bloodPressure: '128/82 mmHg',
          heartRate: '76 bpm',
          temperature: '98.4 F',
          bmi: '25.4',
        },
        notes: 'Continue lifestyle modifications, low-glycemic diet, and 30 min daily walk.',
      },
      fhirResourceType: 'Condition',
      fhirResourceId: `cond-${uuidv4().slice(0, 10)}`,
      createdBy: doctorUser._id,
      institution: hospitalInst._id,
      tags: ['diabetes', 'chronic_care', 'opd'],
    },
    {
      patient: patientUser._id,
      recordType: 'lab_report',
      title: 'Lab Report: HbA1c & Lipid Profile',
      description: 'Glycated hemoglobin slightly elevated; lipid panel within target range.',
      data: {
        testName: 'HbA1c & Lipid Profile',
        testCode: 'LOINC-4548-4',
        category: 'biochemistry',
        results: {
          HbA1c: '6.8 %',
          FastingGlucose: '118 mg/dL',
          TotalCholesterol: '178 mg/dL',
          LDL: '96 mg/dL',
          HDL: '48 mg/dL',
          Triglycerides: '142 mg/dL',
        },
        normalRange: 'HbA1c < 5.7% (Normal), < 7.0% (Target Diabetic Control)',
        interpretation: 'Fair glycemic control. Repeat HbA1c in 3 months.',
      },
      fhirResourceType: 'DiagnosticReport',
      fhirResourceId: `diag-${uuidv4().slice(0, 10)}`,
      createdBy: labUser._id,
      institution: labInst._id,
      tags: ['biochemistry', 'hba1c', 'lab_report'],
    },
    {
      patient: patientUser._id,
      recordType: 'immunization',
      title: 'Annual Influenza & Booster Vaccination',
      description: 'Quadrivalent influenza vaccine administered in left deltoid.',
      data: {
        vaccineName: 'Quadrivalent Influenza Vaccine',
        lotNumber: 'FLU-2025-882',
        site: 'Left Deltoid',
        dose: '0.5 mL',
      },
      fhirResourceType: 'DocumentReference',
      fhirResourceId: `imm-${uuidv4().slice(0, 10)}`,
      createdBy: doctorUser._id,
      institution: hospitalInst._id,
      tags: ['immunization', 'preventive'],
    },
  ]);

  console.log('Seeding prescriptions...');
  const [activePrescription, dispensedPrescription] = await Prescription.create([
    {
      patient: patientUser._id,
      doctor: doctorUser._id,
      healthRecord: consultRecord._id,
      diagnosis: 'Type 2 Diabetes Mellitus & Mild Hypertension',
      notes: 'Take medications regularly after meals and monitor fasting blood glucose weekly.',
      status: PRESCRIPTION_STATUS.ACTIVE,
      medicines: [
        {
          name: 'Metformin Hydrochloride',
          dosage: '500 mg',
          frequency: 'Twice daily',
          duration: '30 days',
          instructions: 'Take after breakfast and dinner',
          quantity: 60,
        },
        {
          name: 'Atorvastatin',
          dosage: '10 mg',
          frequency: 'Once daily',
          duration: '30 days',
          instructions: 'Take at bedtime',
          quantity: 30,
        },
      ],
    },
    {
      patient: patientUser._id,
      doctor: doctorUser._id,
      healthRecord: consultRecord._id,
      diagnosis: 'Acute Viral Upper Respiratory Infection',
      notes: 'Hydration and rest advised.',
      status: PRESCRIPTION_STATUS.DISPENSED,
      isVerified: true,
      verifiedBy: pharmacyUser._id,
      verifiedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
      dispensedBy: pharmacyUser._id,
      dispensedAt: new Date(Date.now() - 10 * 24 * 60 * 60 * 1000),
      medicines: [
        {
          name: 'Paracetamol',
          dosage: '650 mg',
          frequency: 'Every 8 hours as needed',
          duration: '5 days',
          instructions: 'Take after food for fever or body ache',
          quantity: 15,
        },
      ],
    },
  ]);

  console.log('Seeding lab tests...');
  await LabTest.create([
    {
      patient: patientUser._id,
      orderedBy: doctorUser._id,
      laboratory: labUser._id,
      institution: labInst._id,
      testName: 'HbA1c & Lipid Profile',
      testCode: '4548-4',
      category: 'biochemistry',
      status: TEST_STATUS.COMPLETED,
      sampleCollectedAt: new Date(Date.now() - 4 * 24 * 60 * 60 * 1000),
      results: {
        HbA1c: '6.8 %',
        FastingGlucose: '118 mg/dL',
        TotalCholesterol: '178 mg/dL',
        LDL: '96 mg/dL',
        HDL: '48 mg/dL',
      },
      normalRange: 'HbA1c < 5.7% | Fasting Glucose 70-100 mg/dL',
      interpretation: 'Controlled Type 2 Diabetes on oral therapy.',
      healthRecord: labRecord._id,
      priority: TEST_PRIORITY.ROUTINE,
    },
    {
      patient: patientUser._id,
      orderedBy: doctorUser._id,
      laboratory: labUser._id,
      institution: labInst._id,
      testName: 'Complete Blood Count (CBC)',
      testCode: '58410-2',
      category: 'hematology',
      status: TEST_STATUS.ORDERED,
      priority: TEST_PRIORITY.ROUTINE,
    },
    {
      patient: secondaryPatient._id,
      orderedBy: secondaryDoctor._id,
      institution: labInst._id,
      testName: 'Troponin-I & ECG Panel',
      testCode: '10839-9',
      category: 'cardiology',
      status: TEST_STATUS.SAMPLE_COLLECTED,
      sampleCollectedAt: new Date(Date.now() - 2 * 60 * 60 * 1000),
      priority: TEST_PRIORITY.URGENT,
    },
  ]);

  console.log('Seeding appointments...');
  const todaySlot = new Date();
  todaySlot.setHours(Math.min(22, todaySlot.getHours() + 2), 0, 0, 0);

  const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000);
  tomorrow.setHours(10, 30, 0, 0);

  const nextWeek = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
  nextWeek.setHours(15, 0, 0, 0);

  const lastWeek = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000);
  lastWeek.setHours(11, 0, 0, 0);

  await Appointment.create([
    {
      patient: patientUser._id,
      doctor: doctorUser._id,
      institution: hospitalInst._id,
      dateTime: todaySlot,
      duration: 30,
      type: APPOINTMENT_TYPES.IN_PERSON,
      status: APPOINTMENT_STATUS.SCHEDULED,
      reason: 'Blood pressure & fasting glucose check-in',
      notes: 'Same-day OPD slot',
    },
    {
      patient: patientUser._id,
      doctor: doctorUser._id,
      institution: hospitalInst._id,
      dateTime: tomorrow,
      duration: 30,
      type: APPOINTMENT_TYPES.IN_PERSON,
      status: APPOINTMENT_STATUS.CONFIRMED,
      reason: 'Quarterly diabetes follow-up & HbA1c review',
      notes: 'Bring home glucometer log.',
    },
    {
      patient: patientUser._id,
      doctor: secondaryDoctor._id,
      institution: hospitalInst._id,
      dateTime: nextWeek,
      duration: 30,
      type: APPOINTMENT_TYPES.TELECONSULTATION,
      status: APPOINTMENT_STATUS.SCHEDULED,
      reason: 'Preventive cardiac wellness consultation',
    },
    {
      patient: patientUser._id,
      doctor: doctorUser._id,
      institution: hospitalInst._id,
      dateTime: lastWeek,
      duration: 30,
      type: APPOINTMENT_TYPES.IN_PERSON,
      status: APPOINTMENT_STATUS.COMPLETED,
      reason: 'Initial metabolic panel & medication review',
      notes: 'Prescribed Metformin 500mg BD and Atorvastatin 10mg HS.',
      prescription: activePrescription._id,
    },
  ]);

  console.log('Seeding ABDM consents...');
  await Consent.create([
    {
      patient: patientUser._id,
      requester: doctorUser._id,
      requesterRole: ROLES.DOCTOR,
      purpose: 'Longitudinal diabetes care & clinical decision support',
      healthRecordTypes: ['consultation', 'diagnosis', 'prescription', 'lab_report', 'immunization'],
      status: CONSENT_STATUS.GRANTED,
      grantedAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
      expiresAt: new Date(Date.now() + 90 * 24 * 60 * 60 * 1000),
      hipId: hospitalInst.hipId,
      hiuId: hospitalInst.hiuId,
      consentArtifactId: `ART-${uuidv4().slice(0, 12)}`,
      accessLog: [
        {
          accessedBy: patientUser._id,
          accessedAt: new Date(Date.now() - 15 * 24 * 60 * 60 * 1000),
          action: 'CONSENT_GRANTED',
        },
        {
          accessedBy: doctorUser._id,
          accessedAt: new Date(Date.now() - 7 * 24 * 60 * 60 * 1000),
          action: 'VIEW_PATIENT_RECORDS',
          resourceId: consultRecord._id,
        },
      ],
    },
    {
      patient: patientUser._id,
      requester: secondaryDoctor._id,
      requesterRole: ROLES.DOCTOR,
      purpose: 'Cardiology specialist consultation review',
      healthRecordTypes: ['lab_report', 'diagnosis', 'diagnostic'],
      status: CONSENT_STATUS.PENDING,
      expiresAt: new Date(Date.now() + 30 * 24 * 60 * 60 * 1000),
      hipId: hospitalInst.hipId,
      hiuId: hospitalInst.hiuId,
      consentArtifactId: `ART-${uuidv4().slice(0, 12)}`,
    },
    {
      patient: patientUser._id,
      requester: pharmacyUser._id,
      requesterRole: ROLES.PHARMACY,
      purpose: 'Authorized e-Prescription verification and medicine dispensing',
      healthRecordTypes: ['prescription'],
      status: CONSENT_STATUS.GRANTED,
      grantedAt: new Date(Date.now() - 5 * 24 * 60 * 60 * 1000),
      expiresAt: new Date(Date.now() + 60 * 24 * 60 * 60 * 1000),
      hipId: hospitalInst.hipId,
      hiuId: pharmacyInst.hiuId,
      consentArtifactId: `ART-${uuidv4().slice(0, 12)}`,
    },
  ]);

  await PlatformSetting.create({ key: 'global', updatedBy: adminUser._id });

  console.log('Seeding pharmacy medicine inventory...');
  await Medicine.create([
    {
      name: 'Metformin Hydrochloride',
      genericName: 'Metformin',
      manufacturer: 'Sun Pharma',
      category: 'Antidiabetic',
      dosageForm: 'tablet',
      strength: '500 mg',
      batchNumber: 'MET-2026-A1',
      expiryDate: new Date('2027-12-31'),
      quantity: 450,
      reorderLevel: 50,
      price: 35.0,
      pharmacy: pharmacyUser._id,
      isActive: true,
    },
    {
      name: 'Atorvastatin',
      genericName: 'Atorvastatin Calcium',
      manufacturer: 'Cipla',
      category: 'Cardiovascular',
      dosageForm: 'tablet',
      strength: '10 mg',
      batchNumber: 'ATV-2026-B4',
      expiryDate: new Date('2027-10-15'),
      quantity: 240,
      reorderLevel: 40,
      price: 68.5,
      pharmacy: pharmacyUser._id,
      isActive: true,
    },
    {
      name: 'Paracetamol',
      genericName: 'Acetaminophen',
      manufacturer: 'GSK',
      category: 'Analgesic / Antipyretic',
      dosageForm: 'tablet',
      strength: '650 mg',
      batchNumber: 'PCM-2026-C9',
      expiryDate: new Date('2028-03-20'),
      quantity: 600,
      reorderLevel: 100,
      price: 22.0,
      pharmacy: pharmacyUser._id,
      isActive: true,
    },
    {
      name: 'Amoxicillin + Clavulanate',
      genericName: 'Co-amoxiclav',
      manufacturer: 'Dr. Reddy’s',
      category: 'Antibiotic',
      dosageForm: 'tablet',
      strength: '625 mg',
      batchNumber: 'AMX-2026-D2',
      expiryDate: new Date('2027-06-30'),
      quantity: 8,
      reorderLevel: 25,
      price: 185.0,
      pharmacy: pharmacyUser._id,
      isActive: true,
    },
    {
      name: 'Omeprazole',
      genericName: 'Omeprazole Magnesium',
      manufacturer: 'Torrent Pharma',
      category: 'Gastrointestinal',
      dosageForm: 'capsule',
      strength: '20 mg',
      batchNumber: 'OMP-2026-E7',
      expiryDate: new Date('2027-09-01'),
      quantity: 180,
      reorderLevel: 30,
      price: 45.0,
      pharmacy: pharmacyUser._id,
      isActive: true,
    },
    {
      name: 'Insulin Glargine',
      genericName: 'Insulin Glargine (rDNA)',
      manufacturer: 'Biocon',
      category: 'Antidiabetic',
      dosageForm: 'injection',
      strength: '100 IU/mL',
      batchNumber: 'INS-2026-F3',
      expiryDate: new Date(Date.now() + 20 * 24 * 60 * 60 * 1000),
      quantity: 15,
      reorderLevel: 10,
      price: 620.0,
      pharmacy: pharmacyUser._id,
      isActive: true,
    },
  ]);

  console.log('Seeding initial audit logs...');
  await AuditLog.create([
    {
      user: adminUser._id,
      action: 'SEED_PLATFORM',
      resource: 'System',
      details: { message: 'Demo environment initialized for One Nation One Health Record' },
      ipAddress: '127.0.0.1',
    },
    {
      user: doctorUser._id,
      action: 'CREATE_DIAGNOSIS',
      resource: 'HealthRecord',
      resourceId: consultRecord._id,
      details: { patientAbhaId: patientUser.abhaId },
      ipAddress: '127.0.0.1',
    },
    {
      user: pharmacyUser._id,
      action: 'DISPENSE_PRESCRIPTION',
      resource: 'Prescription',
      resourceId: dispensedPrescription._id,
      details: { patientAbhaId: patientUser.abhaId },
      ipAddress: '127.0.0.1',
    },
  ]);

  console.log('Database seeded successfully!');
  console.log('Demo Credentials:');
  console.log('  Admin:      admin@abha.gov.in / Admin@123');
  console.log('  Patient:    patient@demo.com / Patient@123 (ABHA: 12-3456-7890-1234)');
  console.log('  Doctor:     doctor@demo.com / Doctor@123');
  console.log('  Pharmacy:   pharmacy@demo.com / Pharmacy@123');
  console.log('  Laboratory: lab@demo.com / Lab@1234');
};

if (require.main === module) {
  seedDatabase()
    .then(() => mongoose.connection.close())
    .then(() => process.exit(0))
    .catch((err) => {
      console.error('Seed error:', err);
      process.exit(1);
    });
}

module.exports = { seedDatabase };
