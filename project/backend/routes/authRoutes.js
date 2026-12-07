const express = require('express');
const { body } = require('express-validator');
const {
  register,
  login,
  logout,
  verifyOtp,
  abhaSendOtp,
  abhaLogin,
  getMe,
  updateProfile,
  changePassword,
  verifyRegistrationOtp,
  resendRegistrationOtp,
} = require('../controllers/authController');
const { authenticate, optionalAuth } = require('../middleware/auth');
const { authLimiter, otpSendLimiter, otpVerifyLimiter } = require('../middleware/rateLimiter');
const { ROLES } = require('../config/constants');
const { expressPasswordValidator } = require('../utils/passwordPolicy');

const router = express.Router();

const emailValidator = (field = 'email', { optional = false } = {}) => {
  const chain = body(field);
  if (optional) chain.optional({ values: 'falsy' });
  return chain
    .trim()
    .isEmail()
    .withMessage('Valid email is required')
    .customSanitizer((val) => String(val).trim().toLowerCase());
};

const phoneValidator = (field = 'phone', { optional = false } = {}) => {
  const chain = body(field);
  if (optional) chain.optional({ values: 'falsy' });
  return chain
    .trim()
    .notEmpty()
    .withMessage('Mobile phone number is required for OTP verification')
    .custom((val) => {
      const digits = String(val).replace(/\D/g, '');
      if (digits.length < 10 || digits.length > 15) {
        throw new Error('Enter a valid 10 to 15 digit mobile phone number');
      }
      return true;
    });
};

router.post(
  '/register',
  authLimiter,
  otpSendLimiter,
  [
    body('name').trim().notEmpty().withMessage('Name is required'),
    emailValidator('email'),
    phoneValidator('phone'),
    expressPasswordValidator('password'),
    body('role')
      .optional()
      .isIn(Object.values(ROLES))
      .withMessage('Invalid user role'),
  ],
  register
);

router.post(
  '/login',
  authLimiter,
  [
    emailValidator('email'),
    body('password').notEmpty().withMessage('Password is required'),
  ],
  login
);

router.post('/logout', optionalAuth, logout);
router.post('/verify-otp', otpVerifyLimiter, verifyOtp);
router.post(
  '/verify-registration-otp',
  otpVerifyLimiter,
  [
    emailValidator('email', { optional: true }),
    phoneValidator('phone', { optional: true }),
    body('otp')
      .trim()
      .matches(/^\d{6}$/)
      .withMessage('A valid 6-digit OTP is required'),
  ],
  verifyRegistrationOtp
);
router.post(
  '/resend-registration-otp',
  otpSendLimiter,
  [
    emailValidator('email', { optional: true }),
    phoneValidator('phone', { optional: true }),
  ],
  resendRegistrationOtp
);
router.post('/abha-login', otpVerifyLimiter, abhaLogin);
router.post('/abha/send-otp', otpSendLimiter, abhaSendOtp);
router.post('/abha/verify-otp', otpVerifyLimiter, abhaLogin);

router.get('/me', authenticate, getMe);
router.get('/verify', authenticate, getMe);
router.put(
  '/update-profile',
  authenticate,
  [expressPasswordValidator('newPassword', { optional: true })],
  updateProfile
);
router.put(
  '/profile',
  authenticate,
  [expressPasswordValidator('newPassword', { optional: true })],
  updateProfile
);
router.put(
  '/change-password',
  authenticate,
  [
    body('currentPassword').notEmpty().withMessage('Current password is required'),
    expressPasswordValidator('newPassword'),
  ],
  changePassword
);

module.exports = router;
