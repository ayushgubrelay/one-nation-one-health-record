const { v4: uuidv4 } = require('uuid');
const User = require('../models/User');
const Institution = require('../models/Institution');
const HealthRecord = require('../models/HealthRecord');
const Prescription = require('../models/Prescription');
const LabTest = require('../models/LabTest');
const Appointment = require('../models/Appointment');
const Consent = require('../models/Consent');
const AuditLog = require('../models/AuditLog');
const PlatformSetting = require('../models/PlatformSetting');
const { ROLES, CONSENT_STATUS } = require('../config/constants');
const { createAuditLog } = require('../middleware/auditLogger');
const { escapeRegex, parsePagination } = require('../utils/queryHelpers');
const {
  serializeUser,
  serializeInstitution,
  serializeAuditLog,
  toTitleCase,
} = require('../utils/serializers');

const normalizeInstitutionType = (val = 'hospital') => {
  const lower = String(val).toLowerCase();
  if (lower.includes('lab')) return 'laboratory';
  if (lower.includes('pharm')) return 'pharmacy';
  if (lower.includes('clinic')) return 'clinic';
  if (lower.includes('diag')) return 'diagnostic_center';
  return 'hospital';
};

/**
 * GET /api/admin/dashboard & /api/admin/overview
 */
const getDashboard = async (req, res, next) => {
  try {
    const [
      roleCountsRaw,
      pendingUserVerifications,
      totalInstitutions,
      verifiedInstitutions,
      pendingInstitutionVerifications,
      totalHealthRecords,
      totalPrescriptions,
      totalLabTests,
      totalAppointments,
      totalConsents,
      recentAuditLogsRaw,
    ] = await Promise.all([
      User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
      User.countDocuments({
        role: { $in: [ROLES.DOCTOR, ROLES.PHARMACY, ROLES.LABORATORY] },
        isVerified: false,
      }),
      Institution.countDocuments(),
      Institution.countDocuments({ isVerified: true }),
      Institution.countDocuments({ isVerified: false }),
      HealthRecord.countDocuments(),
      Prescription.countDocuments(),
      LabTest.countDocuments(),
      Appointment.countDocuments(),
      Consent.countDocuments(),
      AuditLog.find()
        .sort({ timestamp: -1 })
        .limit(10)
        .populate('user', 'name email role'),
    ]);

    const usersByRole = Object.values(ROLES).reduce((acc, role) => {
      acc[role] = 0;
      return acc;
    }, {});

    let totalUsers = 0;
    roleCountsRaw.forEach((item) => {
      usersByRole[item._id] = item.count;
      totalUsers += item.count;
    });

    const stats = {
      totalUsers,
      usersByRole,
      pendingUserVerifications,
      pendingVerifications: pendingUserVerifications + pendingInstitutionVerifications,
      totalInstitutions,
      verifiedInstitutions,
      pendingInstitutionVerifications,
      totalHealthRecords,
      monthlyRecords: totalHealthRecords,
      totalPrescriptions,
      totalLabTests,
      totalAppointments,
      totalConsents,
    };

    return res.status(200).json({
      success: true,
      stats,
      data: stats,
      recentAuditLogs: recentAuditLogsRaw.map(serializeAuditLog),
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/admin/users
 */
const getUsers = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.role) filter.role = req.query.role;
    if (req.query.isVerified !== undefined) filter.isVerified = req.query.isVerified === 'true';
    if (req.query.isActive !== undefined) filter.isActive = req.query.isActive === 'true';
    if (req.query.search) {
      const regex = new RegExp(escapeRegex(req.query.search), 'i');
      filter.$or = [
        { name: regex },
        { email: regex },
        { abhaId: regex },
        { abhaAddress: regex },
        { institutionName: regex },
      ];
    }

    const [usersRaw, total] = await Promise.all([
      User.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('institutionId', 'name type registrationId'),
      User.countDocuments(filter),
    ]);

    const users = usersRaw.map(serializeUser);

    return res.status(200).json({
      success: true,
      users,
      data: users,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

const getUserById = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id).populate('institutionId', 'name type registrationId');
    if (!user) return res.status(404).json({ success: false, message: 'User not found.' });
    const serialized = serializeUser(user);
    return res.status(200).json({ success: true, user: serialized, data: serialized });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT/PATCH /api/admin/users/:id/verify
 */
const verifyUser = async (req, res, next) => {
  try {
    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    const nextVerified =
      req.body.isVerified !== undefined
        ? Boolean(req.body.isVerified)
        : req.body.verified !== undefined
        ? Boolean(req.body.verified)
        : true;

    user.isVerified = nextVerified;
    await user.save({ validateBeforeSave: false });

    await createAuditLog(
      req.user._id,
      'VERIFY_USER',
      'User',
      user._id,
      { targetEmail: user.email, isVerified: user.isVerified },
      req
    );

    const serialized = serializeUser(user);

    return res.status(200).json({
      success: true,
      message: `User ${user.isVerified ? 'verified' : 'unverified'} successfully`,
      user: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT/PATCH /api/admin/users/:id/status
 */
const updateUserStatus = async (req, res, next) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({
        success: false,
        message: 'Administrators cannot deactivate their own account.',
      });
    }

    const user = await User.findById(req.params.id);
    if (!user) {
      return res.status(404).json({ success: false, message: 'User not found.' });
    }

    user.isActive =
      req.body.isActive !== undefined ? Boolean(req.body.isActive) : !user.isActive;
    await user.save({ validateBeforeSave: false });

    await createAuditLog(
      req.user._id,
      'UPDATE_USER_STATUS',
      'User',
      user._id,
      { targetEmail: user.email, isActive: user.isActive },
      req
    );

    const serialized = serializeUser(user);

    return res.status(200).json({
      success: true,
      message: `User account ${user.isActive ? 'activated' : 'deactivated'} successfully`,
      user: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

const deleteUser = async (req, res, next) => {
  try {
    if (req.params.id === req.user._id.toString()) {
      return res.status(400).json({ success: false, message: 'Cannot delete own admin account.' });
    }
    const deleted = await User.findByIdAndDelete(req.params.id);
    if (!deleted) return res.status(404).json({ success: false, message: 'User not found.' });
    await createAuditLog(req.user._id, 'DELETE_USER', 'User', req.params.id, { email: deleted.email }, req);
    return res.status(200).json({ success: true, message: 'User deleted successfully' });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/admin/institutions
 */
const getInstitutions = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.type) filter.type = normalizeInstitutionType(req.query.type);
    if (req.query.isVerified !== undefined) filter.isVerified = req.query.isVerified === 'true';
    if (req.query.isActive !== undefined) filter.isActive = req.query.isActive === 'true';
    if (req.query.search) {
      const regex = new RegExp(escapeRegex(req.query.search), 'i');
      filter.$or = [
        { name: regex },
        { registrationId: regex },
        { hipId: regex },
        { hiuId: regex },
      ];
    }

    const [institutionsRaw, total] = await Promise.all([
      Institution.find(filter)
        .sort({ createdAt: -1 })
        .skip(skip)
        .limit(limit)
        .populate('administrators', 'name email role'),
      Institution.countDocuments(filter),
    ]);

    const institutions = institutionsRaw.map(serializeInstitution);

    return res.status(200).json({
      success: true,
      institutions,
      data: institutions,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/admin/institutions
 */
const createInstitution = async (req, res, next) => {
  try {
    const {
      name,
      type,
      registrationId,
      registrationNumber,
      hfrId,
      address,
      city,
      state,
      phone,
      email,
      contactEmail,
      hipId,
      hiuId,
      isVerified = false,
      administrators = [],
    } = req.body;

    const resolvedAddress =
      address && typeof address === 'object'
        ? address
        : {
            street: typeof address === 'string' ? address : '',
            city: city || '',
            state: state || '',
          };

    const institution = await Institution.create({
      name,
      type: normalizeInstitutionType(type),
      registrationId: registrationId || registrationNumber || hfrId || `REG-${uuidv4().slice(0, 8).toUpperCase()}`,
      address: resolvedAddress,
      phone,
      email: email || contactEmail,
      hipId: hipId || hfrId || `HIP-${uuidv4().slice(0, 8).toUpperCase()}`,
      hiuId: hiuId || `HIU-${uuidv4().slice(0, 8).toUpperCase()}`,
      isVerified: Boolean(isVerified),
      administrators,
    });

    await createAuditLog(
      req.user._id,
      'CREATE_INSTITUTION',
      'Institution',
      institution._id,
      { name: institution.name, type: institution.type, registrationId: institution.registrationId },
      req
    );

    const serialized = serializeInstitution(institution);

    return res.status(201).json({
      success: true,
      message: 'Institution registered successfully',
      institution: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

const updateInstitution = async (req, res, next) => {
  try {
    const institution = await Institution.findById(req.params.id);
    if (!institution) {
      return res.status(404).json({ success: false, message: 'Institution not found.' });
    }
    if (req.body.name) institution.name = req.body.name;
    if (req.body.type) institution.type = normalizeInstitutionType(req.body.type);
    if (req.body.phone) institution.phone = req.body.phone;
    if (req.body.email || req.body.contactEmail) institution.email = req.body.email || req.body.contactEmail;
    if (req.body.city || req.body.state) {
      institution.address = {
        ...(typeof institution.address === 'object' ? institution.address : {}),
        city: req.body.city || institution.address?.city,
        state: req.body.state || institution.address?.state,
      };
    }
    await institution.save();
    const serialized = serializeInstitution(institution);
    return res.status(200).json({ success: true, institution: serialized, data: serialized });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT/PATCH /api/admin/institutions/:id/verify
 */
const verifyInstitution = async (req, res, next) => {
  try {
    const institution = await Institution.findById(req.params.id);
    if (!institution) {
      return res.status(404).json({ success: false, message: 'Institution not found.' });
    }

    institution.isVerified =
      req.body.isVerified !== undefined
        ? Boolean(req.body.isVerified)
        : req.body.verified !== undefined
        ? Boolean(req.body.verified)
        : true;
    await institution.save();

    await createAuditLog(
      req.user._id,
      'VERIFY_INSTITUTION',
      'Institution',
      institution._id,
      { name: institution.name, isVerified: institution.isVerified },
      req
    );

    const serialized = serializeInstitution(institution);

    return res.status(200).json({
      success: true,
      message: `Institution ${institution.isVerified ? 'verified' : 'unverified'} successfully`,
      institution: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/admin/audit-logs
 */
const getAuditLogs = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.query.userId) filter.user = req.query.userId;
    if (req.query.action) filter.action = new RegExp(escapeRegex(req.query.action), 'i');
    if (req.query.resource) filter.resource = new RegExp(escapeRegex(req.query.resource), 'i');

    if (req.query.startDate || req.query.endDate) {
      filter.timestamp = {};
      if (req.query.startDate) filter.timestamp.$gte = new Date(req.query.startDate);
      if (req.query.endDate) filter.timestamp.$lte = new Date(req.query.endDate);
    }

    const [auditLogsRaw, total] = await Promise.all([
      AuditLog.find(filter)
        .sort({ timestamp: -1 })
        .skip(skip)
        .limit(limit)
        .populate('user', 'name email role'),
      AuditLog.countDocuments(filter),
    ]);

    const auditLogs = auditLogsRaw.map(serializeAuditLog);

    return res.status(200).json({
      success: true,
      auditLogs,
      data: auditLogs,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/admin/audit-logs/export
 */
const exportAuditLogs = async (req, res, next) => {
  try {
    const filter = {};
    if (req.query.action) filter.action = new RegExp(escapeRegex(req.query.action), 'i');
    if (req.query.startDate || req.query.endDate) {
      filter.timestamp = {};
      if (req.query.startDate) filter.timestamp.$gte = new Date(req.query.startDate);
      if (req.query.endDate) filter.timestamp.$lte = new Date(req.query.endDate);
    }

    const logsRaw = await AuditLog.find(filter)
      .sort({ timestamp: -1 })
      .limit(1000)
      .populate('user', 'name email role');
    const logs = logsRaw.map(serializeAuditLog);

    const header = 'ID,Timestamp,User,Role,Action,Resource,IPAddress,Status';
    const rows = logs.map((l) =>
      [
        l.id,
        l.timestamp ? new Date(l.timestamp).toISOString() : '',
        `"${String(l.user).replace(/"/g, '""')}"`,
        l.role,
        l.action,
        `"${String(l.resource).replace(/"/g, '""')}"`,
        l.ipAddress || '',
        l.status,
      ].join(',')
    );

    res.setHeader('Content-Type', 'text/csv');
    res.setHeader('Content-Disposition', 'attachment; filename="abha-audit-logs.csv"');
    return res.status(200).send([header, ...rows].join('\n'));
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/admin/analytics
 */
const getAnalytics = async (req, res, next) => {
  try {
    const sixMonthsAgo = new Date();
    sixMonthsAgo.setMonth(sixMonthsAgo.getMonth() - 5);
    sixMonthsAgo.setDate(1);
    sixMonthsAgo.setHours(0, 0, 0, 0);

    const [
      usersByRoleRaw,
      recordsByType,
      appointmentsByStatus,
      appointmentsByType,
      prescriptionsByStatus,
      labTestsByStatus,
      labTestsByCategory,
      consentsByStatusRaw,
      institutionsByType,
      allRecords,
      allAppointments,
      allLabTests,
      recentAudits,
    ] = await Promise.all([
      User.aggregate([{ $group: { _id: '$role', count: { $sum: 1 } } }]),
      HealthRecord.aggregate([{ $group: { _id: '$recordType', count: { $sum: 1 } } }]),
      Appointment.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Appointment.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
      Prescription.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      LabTest.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      LabTest.aggregate([{ $group: { _id: '$category', count: { $sum: 1 } } }]),
      Consent.aggregate([{ $group: { _id: '$status', count: { $sum: 1 } } }]),
      Institution.aggregate([{ $group: { _id: '$type', count: { $sum: 1 } } }]),
      HealthRecord.find({ createdAt: { $gte: sixMonthsAgo } }).select('createdAt recordType'),
      Appointment.find({ createdAt: { $gte: sixMonthsAgo } }).select('createdAt'),
      LabTest.find({ createdAt: { $gte: sixMonthsAgo } }).select('createdAt'),
      AuditLog.find({ timestamp: { $gte: new Date(Date.now() - 7 * 86400000) } }).select('timestamp user'),
    ]);

    const userDistribution = usersByRoleRaw.map((u) => ({
      role: `${toTitleCase(u._id)}s`,
      count: u.count,
    }));

    const months = [];
    const now = new Date();
    for (let i = 5; i >= 0; i -= 1) {
      const d = new Date(now.getFullYear(), now.getMonth() - i, 1);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      const label = d.toLocaleString('en-US', { month: 'short' });
      months.push({ key, month: label, records: 0, consultations: 0, labReports: 0 });
    }
    const monthMap = new Map(months.map((m) => [m.key, m]));
    allRecords.forEach((r) => {
      const d = new Date(r.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (monthMap.has(key)) monthMap.get(key).records += 1;
    });
    allAppointments.forEach((a) => {
      const d = new Date(a.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (monthMap.has(key)) monthMap.get(key).consultations += 1;
    });
    allLabTests.forEach((l) => {
      const d = new Date(l.createdAt);
      const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}`;
      if (monthMap.has(key)) monthMap.get(key).labReports += 1;
    });
    const recordsTrend = months.map(({ month, records, consultations, labReports }) => ({
      month,
      records,
      consultations,
      labReports,
    }));

    const consentStats = { granted: 0, pending: 0, denied: 0, revoked: 0 };
    consentsByStatusRaw.forEach((c) => {
      if (c._id && consentStats[c._id] !== undefined) {
        consentStats[c._id] = c.count;
      }
    });

    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const dayCounts = new Map(days.map((d) => [d, 0]));
    recentAudits.forEach((log) => {
      const dayName = days[new Date(log.timestamp).getDay()];
      dayCounts.set(dayName, (dayCounts.get(dayName) || 0) + 1);
    });
    const activeUsersByDay = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'].map((day) => ({
      day,
      active: dayCounts.get(day) || 0,
    }));

    const analyticsPayload = {
      userDistribution,
      recordsTrend,
      consentStats,
      activeUsersByDay,
      recordsByType,
      appointmentsByStatus,
      appointmentsByType,
      prescriptionsByStatus,
      labTestsByStatus,
      labTestsByCategory,
      consentsByStatus: consentsByStatusRaw,
      institutionsByType,
    };

    return res.status(200).json({
      success: true,
      analytics: analyticsPayload,
      data: analyticsPayload,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/admin/settings & PUT /api/admin/settings
 */
const getSettings = async (req, res, next) => {
  try {
    let settings = await PlatformSetting.findOne({ key: 'global' });
    if (!settings) {
      settings = await PlatformSetting.create({ key: 'global' });
    }
    return res.status(200).json({ success: true, settings, data: settings });
  } catch (error) {
    return next(error);
  }
};

const updateSettings = async (req, res, next) => {
  try {
    const allowed = [
      'abdmGatewayUrl',
      'defaultConsentExpiryDays',
      'requireHfrVerification',
      'requireHprKyc',
      'auditRetentionDays',
      'fhirStrictValidation',
    ];
    const updates = { updatedBy: req.user._id };
    allowed.forEach((k) => {
      if (req.body[k] !== undefined) updates[k] = req.body[k];
    });

    if (updates.abdmGatewayUrl !== undefined) {
      try {
        const gw = new URL(String(updates.abdmGatewayUrl));
        if (!['https:', 'http:'].includes(gw.protocol)) {
          return res.status(400).json({ success: false, message: 'abdmGatewayUrl must use http(s) scheme.' });
        }
      } catch {
        return res.status(400).json({ success: false, message: 'Invalid abdmGatewayUrl format.' });
      }
    }

    if (updates.defaultConsentExpiryDays !== undefined) {
      const days = Number(updates.defaultConsentExpiryDays);
      if (!Number.isFinite(days) || days < 1 || days > 730) {
        return res.status(400).json({
          success: false,
          message: 'defaultConsentExpiryDays must be between 1 and 730 days.',
        });
      }
      updates.defaultConsentExpiryDays = Math.round(days);
    }

    if (updates.auditRetentionDays !== undefined) {
      const retention = Number(updates.auditRetentionDays);
      if (!Number.isFinite(retention) || retention < 90 || retention > 3650) {
        return res.status(400).json({
          success: false,
          message: 'auditRetentionDays must be between 90 and 3650 days.',
        });
      }
      updates.auditRetentionDays = Math.round(retention);
    }

    const settings = await PlatformSetting.findOneAndUpdate(
      { key: 'global' },
      { $set: updates },
      { new: true, upsert: true }
    );

    await createAuditLog(req.user._id, 'UPDATE_SETTINGS', 'PlatformSetting', settings._id, updates, req);
    return res.status(200).json({ success: true, settings, data: settings });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getDashboard,
  getUsers,
  getUserById,
  verifyUser,
  updateUserStatus,
  deleteUser,
  getInstitutions,
  createInstitution,
  updateInstitution,
  verifyInstitution,
  getAuditLogs,
  exportAuditLogs,
  getAnalytics,
  getSettings,
  updateSettings,
};
