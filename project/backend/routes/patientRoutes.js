const express = require('express');
const {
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
} = require('../controllers/patientController');
const { getMe, updateProfile } = require('../controllers/authController');
const { authenticate, authorize } = require('../middleware/auth');
const { optionalMultipartUpload } = require('../middleware/upload');
const { validateObjectIdParam } = require('../middleware/sanitize');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(authenticate, authorize(ROLES.PATIENT));

router.get('/dashboard', getDashboard);
router.get('/overview', getDashboard);
router.get('/profile', getMe);
router.put('/profile', updateProfile);
router.get('/medical-history', getMedicalHistory);
router.get('/records/:id', validateObjectIdParam('id'), getRecordById);
router.post('/records', optionalMultipartUpload(['document', 'file']), uploadPatientRecord);
router.get('/records/:id/download', validateObjectIdParam('id'), downloadRecord);
router.get('/prescriptions', getPrescriptions);
router.get('/prescriptions/:id', validateObjectIdParam('id'), getPrescriptionById);
router.get('/lab-reports', getLabReports);
router.get('/lab-reports/:id', validateObjectIdParam('id'), getLabReportById);
router.get('/lab-reports/:id/download', validateObjectIdParam('id'), downloadLabReport);
router.get('/appointments', getAppointments);
router.get('/consents', getConsents);
router.get('/access-logs', getAccessLogs);

module.exports = router;
