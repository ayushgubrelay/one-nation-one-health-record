const express = require('express');
const {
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
} = require('../controllers/doctorController');
const { getMe, updateProfile } = require('../controllers/authController');
const { authenticate, authorize, requireVerifiedProvider } = require('../middleware/auth');
const { optionalMultipartUpload } = require('../middleware/upload');
const { validateObjectIdParam } = require('../middleware/sanitize');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(authenticate, authorize(ROLES.DOCTOR), requireVerifiedProvider);

router.get('/dashboard', getDashboard);
router.get('/overview', getDashboard);
router.get('/profile', getMe);
router.put('/profile', updateProfile);
router.get('/patients', getPatients);
router.get('/patients/search', getPatients);
router.get('/patients/authorized', getAuthorizedPatients);
router.get('/patients/abha/:abhaId', getPatientByAbha);
router.get('/patient/:patientId/records', getPatientRecords);
router.get('/patients/:patientId/records', getPatientRecords);
router.get('/appointments', getAppointments);
router.patch('/appointments/:id/status', validateObjectIdParam('id'), updateAppointmentStatus);
router.post('/request-consent', requestConsent);
router.post('/diagnosis', optionalMultipartUpload(['document', 'file']), createDiagnosis);
router.post('/prescriptions', createPrescription);
router.post('/lab-orders', orderLabTest);
router.post('/upload-document', optionalMultipartUpload(['document', 'file']), uploadDocument);
router.post('/documents', optionalMultipartUpload(['document', 'file']), uploadDocument);

module.exports = router;
