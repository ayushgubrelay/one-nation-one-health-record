const express = require('express');
const {
  getDashboard,
  getPrescriptions,
  getPrescriptionById,
  verifyPrescription,
  dispensePrescription,
  getDispenseHistory,
  getInventory,
  getLowStockAlerts,
  addInventoryItem,
  updateInventoryItem,
  deleteInventoryItem,
} = require('../controllers/pharmacyController');
const { getMe, updateProfile } = require('../controllers/authController');
const { authenticate, authorize, requireVerifiedProvider } = require('../middleware/auth');
const { validateObjectIdParam } = require('../middleware/sanitize');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(authenticate, authorize(ROLES.PHARMACY), requireVerifiedProvider);

router.get('/dashboard', getDashboard);
router.get('/overview', getDashboard);
router.get('/profile', getMe);
router.put('/profile', updateProfile);
router.get('/prescriptions', getPrescriptions);
router.get('/prescriptions/:id', validateObjectIdParam('id'), getPrescriptionById);
router.post('/verify-prescription/:id', validateObjectIdParam('id'), verifyPrescription);
router.patch('/prescriptions/:id/verify', validateObjectIdParam('id'), verifyPrescription);
router.post('/dispense/:id', validateObjectIdParam('id'), dispensePrescription);
router.post('/prescriptions/:id/dispense', validateObjectIdParam('id'), dispensePrescription);
router.get('/dispenses', getDispenseHistory);
router.get('/inventory', getInventory);
router.get('/inventory/low-stock', getLowStockAlerts);
router.post('/inventory', addInventoryItem);
router.put('/inventory/:id', validateObjectIdParam('id'), updateInventoryItem);
router.patch('/inventory/:id', validateObjectIdParam('id'), updateInventoryItem);
router.delete('/inventory/:id', validateObjectIdParam('id'), deleteInventoryItem);

module.exports = router;
