const express = require('express');
const {
  getConsents,
  getPendingConsents,
  getActiveConsents,
  getDoctorConsentRequests,
  getAccessLogs,
  getConsentAccessLog,
  createConsent,
  grantConsent,
  revokeConsent,
  denyConsent,
} = require('../controllers/consentController');
const { authenticate, requireVerifiedProvider } = require('../middleware/auth');
const { validateObjectIdParam } = require('../middleware/sanitize');

const router = express.Router();

router.use(authenticate, requireVerifiedProvider);

router.get('/', getConsents);
router.get('/pending', getPendingConsents);
router.get('/active', getActiveConsents);
router.get('/doctor-requests', getDoctorConsentRequests);
router.get('/access-logs', getAccessLogs);
router.get('/:id/access-log', validateObjectIdParam('id'), getConsentAccessLog);

router.post('/', createConsent);
router.post('/request', createConsent);

router.put('/:id/grant', validateObjectIdParam('id'), grantConsent);
router.patch('/:id/grant', validateObjectIdParam('id'), grantConsent);
router.put('/:id/revoke', validateObjectIdParam('id'), revokeConsent);
router.patch('/:id/revoke', validateObjectIdParam('id'), revokeConsent);
router.put('/:id/deny', validateObjectIdParam('id'), denyConsent);
router.patch('/:id/deny', validateObjectIdParam('id'), denyConsent);

module.exports = router;
