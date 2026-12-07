const express = require('express');
const {
  getDashboard,
  getTestRequests,
  getTestRequestById,
  updateTestStatus,
  submitTestResults,
  uploadTestReport,
  getReports,
  getReportById,
  downloadReport,
} = require('../controllers/laboratoryController');
const { getMe, updateProfile } = require('../controllers/authController');
const { authenticate, authorize, requireVerifiedProvider } = require('../middleware/auth');
const { optionalMultipartUpload } = require('../middleware/upload');
const { validateObjectIdParam } = require('../middleware/sanitize');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(authenticate, authorize(ROLES.LABORATORY), requireVerifiedProvider);

router.get('/dashboard', getDashboard);
router.get('/overview', getDashboard);
router.get('/profile', getMe);
router.put('/profile', updateProfile);
router.get('/test-requests', getTestRequests);
router.get('/test-requests/:id', validateObjectIdParam('id'), getTestRequestById);
router.put('/test/:id/status', validateObjectIdParam('id'), updateTestStatus);
router.patch('/test-requests/:id/status', validateObjectIdParam('id'), updateTestStatus);
router.post(
  '/test/:id/results',
  validateObjectIdParam('id'),
  optionalMultipartUpload(['report', 'document', 'file']),
  submitTestResults
);
router.post(
  '/test-requests/:id/results',
  validateObjectIdParam('id'),
  optionalMultipartUpload(['report', 'document', 'file']),
  submitTestResults
);
router.post(
  '/test/:id/report',
  validateObjectIdParam('id'),
  optionalMultipartUpload(['report', 'document', 'file']),
  uploadTestReport
);
router.get('/reports', getReports);
router.get('/reports/:id', validateObjectIdParam('id'), getReportById);
router.get('/reports/:id/download', validateObjectIdParam('id'), downloadReport);

module.exports = router;
