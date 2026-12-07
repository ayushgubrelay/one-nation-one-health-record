const jwt = require('jsonwebtoken');
const User = require('../models/User');
const { getJwtSecret } = require('../config/security');
const { ROLES } = require('../config/constants');

/**
 * Extracts Bearer token from Authorization header.
 */
const extractToken = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    return authHeader.split(' ')[1];
  }
  return null;
};

/**
 * Verifies JWT Bearer token and attaches active user to req.user.
 */
const authenticate = async (req, res, next) => {
  try {
    const token = extractToken(req);
    if (!token) {
      return res.status(401).json({
        success: false,
        message: 'Access denied. Authentication token is required.',
      });
    }

    const decoded = jwt.verify(token, getJwtSecret());
    const user = await User.findById(decoded.id);

    if (!user) {
      return res.status(401).json({
        success: false,
        message: 'Invalid token. User account not found.',
      });
    }

    if (!user.isActive) {
      return res.status(401).json({
        success: false,
        message: 'Account has been deactivated. Please contact an administrator.',
      });
    }

    req.user = user;
    next();
  } catch (error) {
    if (error.name === 'TokenExpiredError') {
      return res.status(401).json({
        success: false,
        message: 'Authentication token has expired.',
      });
    }
    return res.status(401).json({
      success: false,
      message: 'Invalid authentication token.',
    });
  }
};

/**
 * Attaches req.user when a valid Bearer token is present, without failing if absent.
 */
const optionalAuth = async (req, _res, next) => {
  try {
    const token = extractToken(req);
    if (token) {
      const decoded = jwt.verify(token, getJwtSecret());
      const user = await User.findById(decoded.id);
      if (user && user.isActive) {
        req.user = user;
      }
    }
  } catch (_err) {
    // Ignore invalid/expired token for optional auth endpoints
  }
  next();
};

/**
 * Role-based authorization middleware factory.
 */
const authorize = (...roles) => {
  return (req, res, next) => {
    if (!req.user) {
      return res.status(401).json({
        success: false,
        message: 'Authentication required.',
      });
    }

    if (!roles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Access forbidden. Required role: ${roles.join(' or ')}.`,
      });
    }

    next();
  };
};

/**
 * Ensures healthcare providers (doctor, pharmacy, laboratory) are admin-verified before
 * accessing clinical, dispensing, or diagnostic operations.
 */
const requireVerifiedProvider = (req, res, next) => {
  if (!req.user) {
    return res.status(401).json({ success: false, message: 'Authentication required.' });
  }
  const providerRoles = [ROLES.DOCTOR, ROLES.PHARMACY, ROLES.LABORATORY];
  if (providerRoles.includes(req.user.role) && !req.user.isVerified) {
    return res.status(403).json({
      success: false,
      verificationRequired: true,
      message:
        'Your healthcare provider account is pending administrator verification (HPR/HFR KYC).',
    });
  }
  return next();
};

module.exports = {
  authenticate,
  optionalAuth,
  authorize,
  requireVerifiedProvider,
};
