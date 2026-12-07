const crypto = require('crypto');
const { v4: uuidv4 } = require('uuid');
const User = require('../models/User');
const { ROLES } = require('../config/constants');
const { isDemoOtpAllowed } = require('../config/security');
const { createAuditLog } = require('../middleware/auditLogger');
const { handleValidation } = require('../utils/queryHelpers');
const { validatePasswordStrength } = require('../utils/passwordPolicy');
const {
  sendOtpToPhone,
  normalizePhoneToE164,
  maskPhoneNumber,
  getOtpExpiryMinutes,
} = require('../utils/otpDelivery');
const { serializeUser } = require('../utils/serializers');

const getOtpExpiryMs = () => getOtpExpiryMinutes() * 60 * 1000;
const getResendCooldownMs = () => {
  if (process.env.OTP_RESEND_COOLDOWN_SECONDS !== undefined) {
    const secs = Number(process.env.OTP_RESEND_COOLDOWN_SECONDS);
    return Number.isFinite(secs) && secs >= 0 ? secs * 1000 : 0;
  }
  return process.env.NODE_ENV === 'test' ? 0 : 30 * 1000;
};
const MAX_OTP_ATTEMPTS = 5;

const canIncludeTestOtp = () => process.env.NODE_ENV === 'test' && isDemoOtpAllowed();

const generateOtp = () => String(crypto.randomInt(100000, 1000000));

/**
 * Hashes an OTP with SHA-256 so plaintext OTPs are never persisted at rest.
 */
const hashOtp = (otp) =>
  crypto.createHash('sha256').update(String(otp).trim(), 'utf8').digest('hex');

const verifyOtpTimingSafe = (expected, provided) => {
  if (!expected || !provided) return false;
  const a = Buffer.from(String(expected).trim(), 'utf8');
  const b = Buffer.from(String(provided).trim(), 'utf8');
  if (a.length !== b.length) return false;
  return crypto.timingSafeEqual(a, b);
};

const verifyStoredOtp = (stored, provided) => {
  if (!stored || !provided) return false;
  const candidate = stored.length === 64 ? hashOtp(provided) : String(provided).trim();
  return verifyOtpTimingSafe(stored, candidate);
};

/**
 * Generates and stores a new hashed OTP with a fresh expiry and attempt counter.
 */
const issueOtpToUser = async (user) => {
  const otpCode = generateOtp();
  user.otpCode = hashOtp(otpCode);
  user.otpExpires = new Date(Date.now() + getOtpExpiryMs());
  user.otpAttempts = 0;
  user.otpLastSentAt = new Date();
  await user.save({ validateBeforeSave: false });
  return otpCode;
};

const checkOtpResendCooldown = (user) => {
  const cooldownMs = getResendCooldownMs();
  if (cooldownMs <= 0 || !user?.otpLastSentAt) return { allowed: true, retryAfterSeconds: 0 };
  const elapsed = Date.now() - new Date(user.otpLastSentAt).getTime();
  if (elapsed < cooldownMs) {
    const retryAfterSeconds = Math.ceil((cooldownMs - elapsed) / 1000);
    return { allowed: false, retryAfterSeconds };
  }
  return { allowed: true, retryAfterSeconds: 0 };
};

/**
 * Validates a provided OTP against stored/demo OTP while enforcing attempt lockouts.
 */
const validateUserOtp = async (user, providedOtp, failureStatus = 400) => {
  if ((user.otpAttempts || 0) >= MAX_OTP_ATTEMPTS) {
    user.otpCode = undefined;
    user.otpExpires = undefined;
    user.otpAttempts = 0;
    await user.save({ validateBeforeSave: false });
    return {
      valid: false,
      status: 429,
      message: 'Too many failed OTP attempts. Please request a new OTP.',
    };
  }

  const hasUnexpiredWindow = Boolean(user.otpExpires && user.otpExpires > new Date());
  const isStoredValid = Boolean(
    hasUnexpiredWindow && user.otpCode && verifyStoredOtp(user.otpCode, providedOtp)
  );
  const isDemoValid = Boolean(
    hasUnexpiredWindow && isDemoOtpAllowed() && verifyOtpTimingSafe('123456', providedOtp)
  );

  if (!isStoredValid && !isDemoValid) {
    const nextAttempts = (user.otpAttempts || 0) + 1;
    user.otpAttempts = nextAttempts;
    if (nextAttempts >= MAX_OTP_ATTEMPTS) {
      user.otpCode = undefined;
      user.otpExpires = undefined;
    }
    await user.save({ validateBeforeSave: false });
    return {
      valid: false,
      status: nextAttempts >= MAX_OTP_ATTEMPTS ? 429 : failureStatus,
      message:
        nextAttempts >= MAX_OTP_ATTEMPTS
          ? 'Too many failed OTP attempts. Please request a new OTP.'
          : 'Invalid or expired OTP.',
    };
  }

  user.otpCode = undefined;
  user.otpExpires = undefined;
  user.otpAttempts = 0;
  user.otpLastSentAt = undefined;
  return { valid: true };
};

const generateRandomAbhaId = () => {
  const seg = () => String(Math.floor(Math.random() * 10000)).padStart(4, '0');
  const prefix = String(Math.floor(10 + Math.random() * 89));
  return `${prefix}-${seg()}-${seg()}-${seg()}`;
};

const register = async (req, res, next) => {
  try {
    if (!handleValidation(req, res)) return;

    const {
      name,
      email,
      password,
      role = ROLES.PATIENT,
      abhaId,
      abhaAddress,
      phone,
      dob,
      gender,
      address,
      bloodGroup,
      emergencyContact,
      specialization,
      qualification,
      experienceYears,
      registrationNumber,
      licenseNumber,
      nablId,
      institutionName,
      hospital,
      pharmacyName,
      labName,
      institutionId,
    } = req.body;

    if (role === ROLES.ADMIN) {
      return res.status(403).json({
        success: false,
        message: 'Admin self-registration is restricted. Contact system administrator.',
      });
    }

    const existingEmail = await User.findOne({ email: String(email).toLowerCase() });
    if (existingEmail) {
      return res.status(409).json({
        success: false,
        message: 'An account with this email already exists.',
      });
    }

    let finalAbhaId = abhaId ? String(abhaId).trim() : undefined;
    let finalAbhaAddress = abhaAddress ? String(abhaAddress).trim().toLowerCase() : undefined;

    if (role === ROLES.PATIENT && !finalAbhaId) {
      finalAbhaId = generateRandomAbhaId();
    }

    if (finalAbhaId) {
      const existingAbha = await User.findOne({ abhaId: finalAbhaId });
      if (existingAbha) {
        return res.status(409).json({
          success: false,
          message: 'This ABHA ID is already linked to an existing account.',
        });
      }
      if (!finalAbhaAddress) {
        const slug = name
          .toLowerCase()
          .replace(/[^a-z0-9]+/g, '.')
          .replace(/^\.+|\.+$/g, '')
          .slice(0, 18);
        finalAbhaAddress = `${slug || 'patient'}.${finalAbhaId.slice(-4)}@abdm`;
      }
    }

    const resolvedInstitutionName = institutionName || hospital || pharmacyName || labName;
    const resolvedLicense = licenseNumber || nablId;
    const normalizedPhone = normalizePhoneToE164(phone) || String(phone || '').trim();

    const user = await User.create({
      name,
      email,
      password,
      role,
      abhaId: finalAbhaId,
      abhaAddress: finalAbhaAddress,
      phone: normalizedPhone,
      dob,
      gender,
      address,
      bloodGroup,
      emergencyContact,
      specialization,
      qualification,
      experienceYears: experienceYears ? Number(experienceYears) : undefined,
      registrationNumber,
      licenseNumber: resolvedLicense,
      institutionName: resolvedInstitutionName,
      institutionId,
      isVerified: role === ROLES.PATIENT,
      isEmailVerified: true,
      lastLogin: new Date(),
    });

    const token = user.generateAuthToken();
    const serialized = serializeUser(user);

    await createAuditLog(
      user._id,
      'REGISTER',
      'User',
      user._id,
      { role: user.role, email: user.email },
      req
    );

    return res.status(201).json({
      success: true,
      message:
        role === ROLES.PATIENT
          ? 'Registration successful'
          : 'Registration successful. Login is active; clinical features unlock once an Administrator verifies your KYC.',
      requiresOtpVerification: false,
      token,
      user: serialized,
      data: { token, user: serialized },
    });
  } catch (error) {
    return next(error);
  }
};

const login = async (req, res, next) => {
  try {
    if (!handleValidation(req, res)) return;

    const { email, password } = req.body;
    const user = await User.findOne({ email: String(email).toLowerCase() }).select('+password');

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    // Check password before disclosing deactivation or OTP verification state
    const isMatch = await user.comparePassword(password);
    if (!isMatch) {
      return res.status(401).json({
        success: false,
        message: 'Invalid email or password.',
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account is deactivated. Please contact administrator.',
      });
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = user.generateAuthToken();
    const serialized = serializeUser(user);

    await createAuditLog(
      user._id,
      'LOGIN',
      'User',
      user._id,
      { role: user.role, method: 'password' },
      req
    );

    return res.status(200).json({
      success: true,
      message: 'Login successful',
      token,
      user: serialized,
      data: { token, user: serialized },
    });
  } catch (error) {
    return next(error);
  }
};

const logout = async (req, res, next) => {
  try {
    if (req.user) {
      await createAuditLog(req.user._id, 'LOGOUT', 'User', req.user._id, {}, req);
    }
    return res.status(200).json({ success: true, message: 'Logged out successfully' });
  } catch (error) {
    return next(error);
  }
};

const verifyOtp = async (req, res, next) => {
  try {
    const { email, abhaId, phone, otp } = req.body;

    if (!otp) {
      return res.status(400).json({
        success: false,
        message: 'OTP is required.',
      });
    }

    const lookup = [];
    if (email) lookup.push({ email: String(email).toLowerCase() });
    if (abhaId) lookup.push({ abhaId: String(abhaId).trim() });
    if (phone) lookup.push({ phone: String(phone).trim() });

    if (lookup.length === 0) {
      return res.status(400).json({
        success: false,
        message: 'Email, ABHA ID, or phone number is required.',
      });
    }

    const user = await User.findOne({ $or: lookup }).select(
      '+otpCode +otpExpires +otpAttempts'
    );
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.',
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account is deactivated. Please contact administrator.',
      });
    }

    const otpCheck = await validateUserOtp(user, otp, 400);
    if (!otpCheck.valid) {
      return res.status(otpCheck.status).json({
        success: false,
        message: otpCheck.message,
      });
    }

    // OTP proves email/phone ownership, never bypasses Admin provider KYC (`isVerified`).
    user.isEmailVerified = true;
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = user.generateAuthToken();
    const serialized = serializeUser(user);

    await createAuditLog(
      user._id,
      'VERIFY_OTP',
      'User',
      user._id,
      { emailVerified: true },
      req
    );

    return res.status(200).json({
      success: true,
      message: 'OTP verified successfully',
      token,
      user: serialized,
      data: { token, user: serialized },
    });
  } catch (error) {
    return next(error);
  }
};

const abhaSendOtp = async (req, res, next) => {
  try {
    const { abhaId, abhaAddress } = req.body;
    if (!abhaId && !abhaAddress) {
      return res.status(400).json({
        success: false,
        message: 'ABHA ID or ABHA address is required.',
      });
    }

    const query = [];
    if (abhaId) query.push({ abhaId: String(abhaId).trim() });
    if (abhaAddress) query.push({ abhaAddress: String(abhaAddress).trim().toLowerCase() });

    const user = await User.findOne({ $or: query }).select(
      '+otpCode +otpExpires +otpAttempts +otpLastSentAt'
    );
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No account found with the provided ABHA ID or address.',
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account is deactivated. Please contact administrator.',
      });
    }

    const cooldown = checkOtpResendCooldown(user);
    if (!cooldown.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: cooldown.retryAfterSeconds,
        message: `Please wait ${cooldown.retryAfterSeconds}s before requesting another OTP.`,
      });
    }

    const otpCode = await issueOtpToUser(user);
    const txnId = uuidv4();
    const expiryMinutes = getOtpExpiryMinutes();
    const delivery = await sendOtpToPhone({
      phone: user.phone,
      otp: otpCode,
      purpose: 'ABHA login',
    });

    return res.status(200).json({
      success: true,
      otpSent: true,
      txnId,
      maskedPhone: delivery.maskedPhone,
      smsDispatched: delivery.dispatched,
      demoMode: !delivery.dispatched,
      otpChannel: delivery.channel,
      expiresInSeconds: Math.round(getOtpExpiryMs() / 1000),
      message: delivery.dispatched
        ? `ABHA login OTP sent via SMS to ${delivery.maskedPhone} (valid for ${expiryMinutes} minutes).`
        : `ABHA login OTP generated for ${delivery.maskedPhone} in local demo mode (valid for ${expiryMinutes} minutes).`,
      abhaId: user.abhaId,
      abhaAddress: user.abhaAddress,
      data: {
        txnId,
        abhaId: user.abhaId,
        maskedPhone: delivery.maskedPhone,
        smsDispatched: delivery.dispatched,
        demoMode: !delivery.dispatched,
        otpChannel: delivery.channel,
        ...(canIncludeTestOtp() ? { demoOtp: otpCode } : {}),
      },
      ...(canIncludeTestOtp() ? { demoOtp: otpCode } : {}),
    });
  } catch (error) {
    return next(error);
  }
};

const abhaLogin = async (req, res, next) => {
  try {
    const { abhaId, abhaAddress, otp, password } = req.body;

    if (!abhaId && !abhaAddress) {
      return res.status(400).json({
        success: false,
        message: 'ABHA ID or ABHA address is required.',
      });
    }

    if (!otp && !password) {
      return abhaSendOtp(req, res, next);
    }

    const query = [];
    if (abhaId) query.push({ abhaId: String(abhaId).trim() });
    if (abhaAddress) query.push({ abhaAddress: String(abhaAddress).trim().toLowerCase() });

    const user = await User.findOne({ $or: query }).select(
      '+password +otpCode +otpExpires +otpAttempts'
    );
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'No account found with the provided ABHA ID or address.',
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account is deactivated. Please contact administrator.',
      });
    }

    if (password) {
      const isMatch = await user.comparePassword(password);
      if (!isMatch) {
        return res.status(401).json({
          success: false,
          message: 'Invalid ABHA credentials.',
        });
      }
    } else {
      const otpCheck = await validateUserOtp(user, otp, 401);
      if (!otpCheck.valid) {
        return res.status(otpCheck.status).json({
          success: false,
          message: otpCheck.status === 429 ? otpCheck.message : 'Invalid or expired ABHA OTP.',
        });
      }
      user.isEmailVerified = true;
    }

    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = user.generateAuthToken();
    const serialized = serializeUser(user);

    await createAuditLog(
      user._id,
      'ABHA_LOGIN',
      'User',
      user._id,
      { abhaId: user.abhaId, abhaAddress: user.abhaAddress },
      req
    );

    return res.status(200).json({
      success: true,
      message: 'ABHA login successful',
      token,
      user: serialized,
      data: { token, user: serialized },
    });
  } catch (error) {
    return next(error);
  }
};

const getMe = async (req, res, next) => {
  try {
    const user = await User.findById(req.user._id).populate(
      'institutionId',
      'name type registrationId hipId hiuId isVerified'
    );
    const serialized = serializeUser(user);

    return res.status(200).json({
      success: true,
      user: serialized,
      data: { user: serialized },
    });
  } catch (error) {
    return next(error);
  }
};

const updateProfile = async (req, res, next) => {
  try {
    if (!handleValidation(req, res)) return;

    const allowedFields = [
      'name',
      'phone',
      'dob',
      'gender',
      'address',
      'bloodGroup',
      'emergencyContact',
      'specialization',
      'qualification',
      'experienceYears',
      'registrationNumber',
      'licenseNumber',
      'institutionName',
      'abhaAddress',
    ];

    const user = await User.findById(req.user._id).select('+password');
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User not found.',
      });
    }

    allowedFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        user[field] = req.body[field];
      }
    });

    if (req.body.hospital !== undefined) user.institutionName = req.body.hospital;
    if (req.body.nablId !== undefined) user.licenseNumber = req.body.nablId;

    if (req.body.newPassword) {
      if (!req.body.currentPassword) {
        return res.status(400).json({
          success: false,
          message: 'Current password is required to set a new password.',
        });
      }
      const pwdCheck = validatePasswordStrength(req.body.newPassword);
      if (!pwdCheck.valid) {
        return res.status(400).json({
          success: false,
          message: pwdCheck.message,
          errors: pwdCheck.errors.map((msg) => ({ field: 'newPassword', message: msg })),
        });
      }
      if (req.body.newPassword === req.body.currentPassword) {
        return res.status(400).json({
          success: false,
          message: 'New password must be different from your current password.',
        });
      }
      const matches = await user.comparePassword(req.body.currentPassword);
      if (!matches) {
        return res.status(400).json({
          success: false,
          message: 'Current password is incorrect.',
        });
      }
      user.password = req.body.newPassword;
    }

    await user.save();
    const serialized = serializeUser(user);

    await createAuditLog(
      user._id,
      'UPDATE_PROFILE',
      'User',
      user._id,
      {
        updatedFields: Object.keys(req.body).filter(
          (k) => allowedFields.includes(k) || k === 'newPassword'
        ),
      },
      req
    );

    return res.status(200).json({
      success: true,
      message: req.body.newPassword
        ? 'Password updated successfully'
        : 'Profile updated successfully',
      user: serialized,
      data: { user: serialized },
    });
  } catch (error) {
    return next(error);
  }
};

const changePassword = async (req, res, next) => {
  if (!handleValidation(req, res)) return;

  req.body = {
    currentPassword: req.body.currentPassword,
    newPassword: req.body.newPassword,
  };
  return updateProfile(req, res, next);
};

const buildUserContactQuery = (email, phone) => {
  const lookup = [];
  if (email) lookup.push({ email: String(email).trim().toLowerCase() });
  if (phone) {
    const raw = String(phone).trim();
    const e164 = normalizePhoneToE164(raw);
    const digits10 = raw.replace(/\D/g, '').slice(-10);
    if (raw) lookup.push({ phone: raw });
    if (e164 && e164 !== raw) lookup.push({ phone: e164 });
    if (digits10.length === 10 && digits10 !== raw) lookup.push({ phone: digits10 });
  }
  return lookup;
};

/**
 * POST /api/auth/verify-registration-otp
 * Verifies the OTP delivered to the user's phone number to activate the account.
 */
const verifyRegistrationOtp = async (req, res, next) => {
  try {
    if (!handleValidation(req, res)) return;

    const { email, phone, otp } = req.body;

    if ((!email && !phone) || !otp) {
      return res.status(400).json({
        success: false,
        message: 'Email or mobile phone number and 6-digit OTP are required.',
      });
    }

    const lookup = buildUserContactQuery(email, phone);
    const user = await User.findOne({ $or: lookup }).select(
      '+otpCode +otpExpires +otpAttempts'
    );
    if (!user) {
      return res.status(404).json({
        success: false,
        message: 'User account not found.',
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account is deactivated. Please contact administrator.',
      });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message: 'This account has already been verified. Please log in.',
      });
    }

    const otpCheck = await validateUserOtp(user, otp, 400);
    if (!otpCheck.valid) {
      return res.status(otpCheck.status).json({
        success: false,
        message:
          otpCheck.status === 429
            ? otpCheck.message
            : 'Invalid or expired OTP. Please request a new one.',
      });
    }

    user.isEmailVerified = true;
    user.lastLogin = new Date();
    await user.save({ validateBeforeSave: false });

    const token = user.generateAuthToken();
    const serialized = serializeUser(user);

    await createAuditLog(
      user._id,
      'VERIFY_REGISTRATION_OTP',
      'User',
      user._id,
      { email: user.email, phone: maskPhoneNumber(user.phone), verified: true },
      req
    );

    return res.status(200).json({
      success: true,
      message: 'Mobile OTP verified successfully. Welcome to ABHA Health Platform!',
      token,
      user: serialized,
      data: { token, user: serialized },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/auth/resend-registration-otp
 * Generates and dispatches a fresh OTP to the registered user's phone number.
 */
const resendRegistrationOtp = async (req, res, next) => {
  try {
    if (!handleValidation(req, res)) return;

    const { email, phone } = req.body;

    if (!email && !phone) {
      return res.status(400).json({
        success: false,
        message: 'Email or mobile phone number is required.',
      });
    }

    const lookup = buildUserContactQuery(email, phone);
    const user = await User.findOne({ $or: lookup }).select(
      '+otpCode +otpExpires +otpAttempts +otpLastSentAt'
    );
    if (!user || !user.isActive) {
      // Do not enumerate unverified/inactive accounts
      return res.status(200).json({
        success: true,
        smsDispatched: false,
        message: 'If this account is registered and awaiting verification, a new OTP has been dispatched to its registered mobile number.',
      });
    }

    if (user.isEmailVerified) {
      return res.status(400).json({
        success: false,
        message: 'This account is already verified. Please log in.',
      });
    }

    const cooldown = checkOtpResendCooldown(user);
    if (!cooldown.allowed) {
      return res.status(429).json({
        success: false,
        retryAfterSeconds: cooldown.retryAfterSeconds,
        message: `Please wait ${cooldown.retryAfterSeconds} seconds before requesting another OTP.`,
      });
    }

    const otpCode = await issueOtpToUser(user);
    const expiryMinutes = getOtpExpiryMinutes();
    const delivery = await sendOtpToPhone({
      phone: user.phone,
      otp: otpCode,
      purpose: 'registration verification',
    });

    await createAuditLog(
      user._id,
      'RESEND_REGISTRATION_OTP',
      'User',
      user._id,
      { email: user.email, otpChannel: delivery.channel },
      req
    );

    const response = {
      success: true,
      maskedPhone: delivery.maskedPhone,
      smsDispatched: delivery.dispatched,
      demoMode: !delivery.dispatched,
      otpChannel: delivery.channel,
      otpExpiresAt: user.otpExpires?.toISOString(),
      expiresInSeconds: Math.round(getOtpExpiryMs() / 1000),
      message: delivery.dispatched
        ? `A new 6-digit OTP has been sent via SMS to ${delivery.maskedPhone}. Valid for ${expiryMinutes} minutes.`
        : `Generated new OTP for ${delivery.maskedPhone} in local demo mode. Valid for ${expiryMinutes} minutes.`,
    };

    if (canIncludeTestOtp()) {
      response.demoOtp = otpCode;
    }

    return res.status(200).json(response);
  } catch (error) {
    return next(error);
  }
};

module.exports = {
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
};
