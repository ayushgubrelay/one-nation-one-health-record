const rateLimit = require('express-rate-limit');

const generalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 200 : 1000,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many requests from this IP, please try again after 15 minutes.',
  },
});

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: process.env.NODE_ENV === 'production' ? 20 : 150,
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many authentication attempts, please try again after 15 minutes.',
  },
});

const otpSendLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: () => {
    const customMax = Number(process.env.OTP_SEND_RATE_LIMIT);
    if (Number.isFinite(customMax) && customMax > 0) return customMax;
    return process.env.NODE_ENV === 'production' ? 5 : 25;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many OTP requests. Please wait 5 minutes before requesting another OTP.',
  },
});

const otpVerifyLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  max: () => {
    const customMax = Number(process.env.OTP_VERIFY_RATE_LIMIT);
    if (Number.isFinite(customMax) && customMax > 0) return customMax;
    return process.env.NODE_ENV === 'production' ? 10 : 50;
  },
  standardHeaders: true,
  legacyHeaders: false,
  message: {
    success: false,
    message: 'Too many OTP verification attempts. Please wait a few minutes and try again.',
  },
});

module.exports = {
  generalLimiter,
  authLimiter,
  otpSendLimiter,
  otpVerifyLimiter,
};
