const express = require('express');
const {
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
} = require('../controllers/adminController');
const { authenticate, authorize } = require('../middleware/auth');
const { validateObjectIdParam } = require('../middleware/sanitize');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(authenticate, authorize(ROLES.ADMIN));

router.get('/dashboard', getDashboard);
router.get('/overview', getDashboard);
router.get('/users', getUsers);
router.get('/users/:id', validateObjectIdParam('id'), getUserById);
router.put('/users/:id/verify', validateObjectIdParam('id'), verifyUser);
router.patch('/users/:id/verify', validateObjectIdParam('id'), verifyUser);
router.put('/users/:id/status', validateObjectIdParam('id'), updateUserStatus);
router.patch('/users/:id/status', validateObjectIdParam('id'), updateUserStatus);
router.delete('/users/:id', validateObjectIdParam('id'), deleteUser);

router.get('/institutions', getInstitutions);
router.post('/institutions', createInstitution);
router.put('/institutions/:id', validateObjectIdParam('id'), updateInstitution);
router.put('/institutions/:id/verify', validateObjectIdParam('id'), verifyInstitution);
router.patch('/institutions/:id/verify', validateObjectIdParam('id'), verifyInstitution);

router.get('/audit-logs', getAuditLogs);
router.get('/audit-logs/export', exportAuditLogs);
router.get('/analytics', getAnalytics);
router.get('/settings', getSettings);
router.put('/settings', updateSettings);

module.exports = router;
