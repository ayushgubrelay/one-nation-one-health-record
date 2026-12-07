const express = require('express');
const {
  getHealthRecords,
  getHealthRecordById,
  getHealthRecordFHIR,
  createHealthRecord,
  updateHealthRecord,
} = require('../controllers/healthRecordController');
const { authenticate, authorize, requireVerifiedProvider } = require('../middleware/auth');
const { optionalMultipartUpload } = require('../middleware/upload');
const { validateObjectIdParam } = require('../middleware/sanitize');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(
  authenticate,
  authorize(ROLES.PATIENT, ROLES.DOCTOR, ROLES.ADMIN),
  requireVerifiedProvider
);

router.get('/', getHealthRecords);
router.get('/:id', validateObjectIdParam('id'), getHealthRecordById);
router.get('/:id/fhir', validateObjectIdParam('id'), getHealthRecordFHIR);
router.post('/', optionalMultipartUpload(['document', 'documents', 'file']), createHealthRecord);
router.put('/:id', validateObjectIdParam('id'), optionalMultipartUpload(['document', 'file']), updateHealthRecord);

module.exports = router;
