const AuditLog = require('../models/AuditLog');

/**
 * Extracts client IP address safely from Express request.
 */
const getClientIp = (req) => {
  if (!req) return undefined;
  const forwarded = req.headers?.['x-forwarded-for'];
  if (typeof forwarded === 'string' && forwarded.length > 0) {
    return forwarded.split(',')[0].trim();
  }
  return req.ip || req.socket?.remoteAddress || undefined;
};

/**
 * Persists an immutable audit trail entry without interrupting main request flow.
 */
const createAuditLog = async (
  userId,
  action,
  resource,
  resourceId = null,
  details = {},
  req = null,
  status = 'success'
) => {
  try {
    await AuditLog.create({
      user: userId || undefined,
      action,
      resource,
      resourceId,
      details,
      ipAddress: getClientIp(req),
      userAgent: req?.headers?.['user-agent'],
      status,
      timestamp: new Date(),
    });
  } catch (error) {
    console.error('AuditLog write failure:', error.message);
  }
};

module.exports = {
  createAuditLog,
};
