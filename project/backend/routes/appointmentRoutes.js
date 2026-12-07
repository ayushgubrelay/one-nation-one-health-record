const express = require('express');
const {
  getDoctors,
  getAvailableSlots,
  getAppointments,
  getAppointmentById,
  createAppointment,
  updateAppointment,
  cancelAppointment,
  completeAppointment,
} = require('../controllers/appointmentController');
const { authenticate, authorize, requireVerifiedProvider } = require('../middleware/auth');
const { validateObjectIdParam } = require('../middleware/sanitize');
const { ROLES } = require('../config/constants');

const router = express.Router();

router.use(authenticate, authorize(ROLES.PATIENT, ROLES.DOCTOR, ROLES.ADMIN), requireVerifiedProvider);

router.get('/doctors', getDoctors);
router.get('/slots', getAvailableSlots);
router.get('/', getAppointments);
router.get('/:id', validateObjectIdParam('id'), getAppointmentById);
router.post('/', createAppointment);
router.put('/:id', validateObjectIdParam('id'), updateAppointment);
router.put('/:id/cancel', validateObjectIdParam('id'), cancelAppointment);
router.patch('/:id/cancel', validateObjectIdParam('id'), cancelAppointment);
router.put('/:id/complete', validateObjectIdParam('id'), completeAppointment);
router.patch('/:id/complete', validateObjectIdParam('id'), completeAppointment);

module.exports = router;
