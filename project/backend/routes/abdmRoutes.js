const express = require('express');
const {
  getGatewayStatus,
  createSession,
  createAbha,
  verifyAbha,
  searchAbha,
  registerHip,
  registerHpr,
  requestHiuConsent,
  getConsentStatus,
  requestHealthInfo,
  transferHealthInfo,
  getCareContexts,
  getFhirBundleByRecord,
} = require('../controllers/abdmController');
const { abhaSendOtp, abhaLogin } = require('../controllers/authController');
const {
  optionalAuth,
  authenticate,
  authorize,
  requireVerifiedProvider,
} = require('../middleware/auth');
const { validateObjectIdParam } = require('../middleware/sanitize');
const { authLimiter } = require('../middleware/rateLimiter');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(optionalAuth);

router.get('/status', getGatewayStatus);
router.post('/session', createSession);
router.post('/abha/create', createAbha);
router.post('/link', createAbha);
router.post('/abha/verify', verifyAbha);
router.post('/verify-abha', verifyAbha);
router.post('/abha/search', authenticate, searchAbha);
router.get('/profile/:abhaId', authenticate, searchAbha);
router.post('/auth/send-otp', authLimiter, abhaSendOtp);
router.post('/auth/verify-otp', authLimiter, abhaLogin);

router.post('/hip/register', authenticate, authorize(ROLES.ADMIN), registerHip);
router.post('/hfr/register', authenticate, authorize(ROLES.ADMIN), registerHip);
router.post(
  '/hpr/register',
  authenticate,
  authorize(ROLES.ADMIN, ROLES.DOCTOR, ROLES.PHARMACY, ROLES.LABORATORY),
  registerHpr
);
router.post(
  '/hiu/consent/request',
  authenticate,
  authorize(ROLES.DOCTOR, ROLES.PHARMACY, ROLES.LABORATORY, ROLES.ADMIN),
  requireVerifiedProvider,
  requestHiuConsent
);
router.post('/hiu/consent/status', authenticate, requireVerifiedProvider, getConsentStatus);
router.post(
  '/hip/health-info/request',
  authenticate,
  requireVerifiedProvider,
  requestHealthInfo
);
router.post(
  '/hip/health-info/transfer',
  authenticate,
  requireVerifiedProvider,
  transferHealthInfo
);
router.post('/health-info/push', authenticate, requireVerifiedProvider, transferHealthInfo);
router.post('/sync', authenticate, requireVerifiedProvider, transferHealthInfo);
router.get(
  '/care-contexts/:patientId',
  authenticate,
  requireVerifiedProvider,
  validateObjectIdParam('patientId'),
  getCareContexts
);
router.get(
  '/fhir/:recordId',
  authenticate,
  requireVerifiedProvider,
  validateObjectIdParam('recordId'),
  getFhirBundleByRecord
);

module.exports = router;
