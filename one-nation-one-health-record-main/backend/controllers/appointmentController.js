const Appointment = require('../models/Appointment');
const User = require('../models/User');
const { ROLES, APPOINTMENT_STATUS, APPOINTMENT_TYPES } = require('../config/constants');
const { createAuditLog } = require('../middleware/auditLogger');
const { parsePagination, resolvePatient } = require('../utils/queryHelpers');
const { serializeAppointment, serializeUser } = require('../utils/serializers');

const parseAppointmentDateTime = ({ dateTime, date, time }) => {
  if (dateTime) {
    const dt = new Date(dateTime);
    return Number.isNaN(dt.getTime()) ? null : dt;
  }
  if (!date) return null;

  const base = new Date(date);
  if (Number.isNaN(base.getTime())) return null;

  if (time) {
    const match = String(time).trim().match(/^(\d{1,2}):(\d{2})\s*(AM|PM)?$/i);
    if (match) {
      let hours = parseInt(match[1], 10);
      const mins = parseInt(match[2], 10);
      const meridian = match[3] ? match[3].toUpperCase() : null;
      if (meridian === 'PM' && hours < 12) hours += 12;
      if (meridian === 'AM' && hours === 12) hours = 0;
      base.setHours(hours, mins, 0, 0);
    }
  }
  return base;
};

const normalizeAppointmentType = (typeVal) => {
  const lower = String(typeVal || '').toLowerCase();
  if (lower.includes('tele')) return APPOINTMENT_TYPES.TELECONSULTATION;
  return APPOINTMENT_TYPES.IN_PERSON;
};

/**
 * GET /api/appointments/doctors
 */
const getDoctors = async (req, res, next) => {
  try {
    const doctorsRaw = await User.find({
      role: ROLES.DOCTOR,
      isActive: true,
      isVerified: true,
    })
      .sort({ name: 1 })
      .populate('institutionId', 'name type');
    const doctors = doctorsRaw.map(serializeUser);
    return res.status(200).json({ success: true, doctors, data: doctors });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/appointments/slots
 */
const getAvailableSlots = async (req, res, next) => {
  try {
    const { doctorId, date } = req.query;
    const allSlots = ['09:30 AM', '10:30 AM', '11:30 AM', '02:00 PM', '04:00 PM', '05:30 PM'];
    if (!doctorId || !date) {
      return res.status(200).json({ success: true, slots: allSlots, data: allSlots });
    }

    const target = new Date(date);
    const start = new Date(target.getFullYear(), target.getMonth(), target.getDate());
    const end = new Date(target.getFullYear(), target.getMonth(), target.getDate() + 1);

    const booked = await Appointment.find({
      doctor: doctorId,
      dateTime: { $gte: start, $lt: end },
      status: { $ne: APPOINTMENT_STATUS.CANCELLED },
    });

    const bookedTimes = new Set(booked.map((b) => serializeAppointment(b).time));
    const available = allSlots.filter((s) => !bookedTimes.has(s));
    return res.status(200).json({ success: true, slots: available, data: available });
  } catch (error) {
    return next(error);
  }
};

/**
 * GET /api/appointments
 */
const getAppointments = async (req, res, next) => {
  try {
    const { page, limit, skip } = parsePagination(req.query);
    const filter = {};

    if (req.user.role === ROLES.PATIENT) {
      filter.patient = req.user._id;
    } else if (req.user.role === ROLES.DOCTOR) {
      filter.doctor = req.user._id;
    } else if (req.user.role !== ROLES.ADMIN) {
      return res.status(403).json({ success: false, message: 'Access forbidden for your role.' });
    }

    if (req.query.status) filter.status = req.query.status;
    if (req.query.type) filter.type = normalizeAppointmentType(req.query.type);
    if (req.query.doctorId && req.user.role === ROLES.ADMIN) filter.doctor = req.query.doctorId;
    if (req.query.patientId && req.user.role !== ROLES.PATIENT) filter.patient = req.query.patientId;

    if (req.query.date) {
      const target = new Date(req.query.date);
      if (!Number.isNaN(target.getTime())) {
        const start = new Date(target.getFullYear(), target.getMonth(), target.getDate());
        const end = new Date(target.getFullYear(), target.getMonth(), target.getDate() + 1);
        filter.dateTime = { $gte: start, $lt: end };
      }
    }

    const [appointmentsRaw, total] = await Promise.all([
      Appointment.find(filter)
        .sort({ dateTime: -1 })
        .skip(skip)
        .limit(limit)
        .populate('patient', 'name abhaId abhaAddress phone gender dob')
        .populate('doctor', 'name specialization institutionName phone')
        .populate('institution', 'name type address')
        .populate('prescription'),
      Appointment.countDocuments(filter),
    ]);

    const appointments = appointmentsRaw.map(serializeAppointment);

    return res.status(200).json({
      success: true,
      appointments,
      data: appointments,
      pagination: { page, limit, total, pages: Math.ceil(total / limit) },
    });
  } catch (error) {
    return next(error);
  }
};

const getAppointmentById = async (req, res, next) => {
  try {
    const apt = await Appointment.findById(req.params.id)
      .populate('patient', 'name abhaId')
      .populate('doctor', 'name specialization institutionName')
      .populate('institution', 'name type');
    if (!apt) {
      return res.status(404).json({ success: false, message: 'Appointment not found.' });
    }
    const isAuthorized =
      req.user.role === ROLES.ADMIN ||
      apt.patient._id.equals(req.user._id) ||
      apt.doctor._id.equals(req.user._id);
    if (!isAuthorized) {
      await createAuditLog(
        req.user._id,
        'UNAUTHORIZED_APPOINTMENT_ACCESS',
        'Appointment',
        apt._id,
        {},
        req,
        'denied'
      );
      return res.status(403).json({
        success: false,
        message: 'Not authorized to view this appointment.',
      });
    }
    const serialized = serializeAppointment(apt);
    return res.status(200).json({ success: true, appointment: serialized, data: serialized });
  } catch (error) {
    return next(error);
  }
};

/**
 * POST /api/appointments
 */
const createAppointment = async (req, res, next) => {
  try {
    const {
      patientId,
      patient: patientInput,
      doctorId,
      doctor: doctorInput,
      institution,
      dateTime,
      date,
      time,
      duration = 30,
      type = 'in_person',
      reason,
      notes,
    } = req.body;

    const requestedStart = parseAppointmentDateTime({ dateTime, date, time });
    if (!requestedStart) {
      return res.status(400).json({
        success: false,
        message: 'Valid appointment dateTime (or date & time) is required.',
      });
    }

    let resolvedPatientId = null;
    let resolvedDoctorId = null;

    if (req.user.role === ROLES.PATIENT) {
      resolvedPatientId = req.user._id;
      resolvedDoctorId = doctorId || doctorInput;
    } else if (req.user.role === ROLES.DOCTOR) {
      resolvedDoctorId = req.user._id;
      const patientDoc = await resolvePatient(patientId || patientInput);
      if (!patientDoc) {
        return res.status(404).json({ success: false, message: 'Patient not found.' });
      }
      resolvedPatientId = patientDoc._id;
    } else if (req.user.role === ROLES.ADMIN) {
      const patientDoc = await resolvePatient(patientId || patientInput);
      if (!patientDoc) {
        return res.status(404).json({ success: false, message: 'Patient not found.' });
      }
      resolvedPatientId = patientDoc._id;
      resolvedDoctorId = doctorId || doctorInput;
    } else {
      return res.status(403).json({ success: false, message: 'Your role cannot schedule appointments.' });
    }

    const doctorDoc = await User.findOne({
      _id: resolvedDoctorId,
      role: ROLES.DOCTOR,
      isActive: true,
    });
    if (!doctorDoc) {
      return res.status(404).json({ success: false, message: 'Selected doctor not found or inactive.' });
    }

    const slotDurationMs = (Number(duration) || 30) * 60 * 1000;
    const requestedEnd = new Date(requestedStart.getTime() + slotDurationMs);

    const doctorActiveAppointments = await Appointment.find({
      doctor: doctorDoc._id,
      status: {
        $in: [
          APPOINTMENT_STATUS.SCHEDULED,
          APPOINTMENT_STATUS.CONFIRMED,
          APPOINTMENT_STATUS.IN_PROGRESS,
        ],
      },
      dateTime: {
        $gte: new Date(requestedStart.getTime() - 4 * 60 * 60 * 1000),
        $lte: requestedEnd,
      },
    });

    const hasConflict = doctorActiveAppointments.some((existing) => {
      const existingStart = new Date(existing.dateTime);
      const existingEnd = new Date(existingStart.getTime() + (existing.duration || 30) * 60 * 1000);
      return requestedStart < existingEnd && requestedEnd > existingStart;
    });

    if (hasConflict) {
      return res.status(409).json({
        success: false,
        message: 'Doctor already has an appointment during this time slot.',
      });
    }

    const appointment = await Appointment.create({
      patient: resolvedPatientId,
      doctor: doctorDoc._id,
      institution: institution || doctorDoc.institutionId,
      dateTime: requestedStart,
      duration: Number(duration) || 30,
      type: normalizeAppointmentType(type),
      status: APPOINTMENT_STATUS.SCHEDULED,
      reason,
      notes,
    });

    await appointment.populate([
      { path: 'patient', select: 'name abhaId abhaAddress phone' },
      { path: 'doctor', select: 'name specialization institutionName' },
      { path: 'institution', select: 'name type' },
    ]);

    await createAuditLog(
      req.user._id,
      'CREATE_APPOINTMENT',
      'Appointment',
      appointment._id,
      { doctorId: doctorDoc._id, patientId: resolvedPatientId, dateTime: requestedStart },
      req
    );

    const serialized = serializeAppointment(appointment);

    return res.status(201).json({
      success: true,
      message: 'Appointment scheduled successfully',
      appointment: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT /api/appointments/:id
 */
const updateAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found.' });
    }

    const isParticipant =
      req.user.role === ROLES.ADMIN ||
      appointment.patient.equals(req.user._id) ||
      appointment.doctor.equals(req.user._id);

    if (!isParticipant) {
      return res.status(403).json({ success: false, message: 'Not authorized to update this appointment.' });
    }

    const updatableFields = ['dateTime', 'duration', 'reason', 'notes', 'status'];
    updatableFields.forEach((field) => {
      if (req.body[field] !== undefined) {
        appointment[field] = req.body[field];
      }
    });
    if (req.body.type !== undefined) {
      appointment.type = normalizeAppointmentType(req.body.type);
    }

    await appointment.save();
    await appointment.populate([
      { path: 'patient', select: 'name abhaId abhaAddress' },
      { path: 'doctor', select: 'name specialization institutionName' },
      { path: 'institution', select: 'name type' },
    ]);

    await createAuditLog(
      req.user._id,
      'UPDATE_APPOINTMENT',
      'Appointment',
      appointment._id,
      { status: appointment.status },
      req
    );

    const serialized = serializeAppointment(appointment);

    return res.status(200).json({
      success: true,
      message: 'Appointment updated successfully',
      appointment: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT/PATCH /api/appointments/:id/cancel
 */
const cancelAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found.' });
    }

    const isParticipant =
      req.user.role === ROLES.ADMIN ||
      appointment.patient.equals(req.user._id) ||
      appointment.doctor.equals(req.user._id);

    if (!isParticipant) {
      return res.status(403).json({ success: false, message: 'Not authorized to cancel this appointment.' });
    }

    if (appointment.status === APPOINTMENT_STATUS.COMPLETED) {
      return res.status(400).json({ success: false, message: 'Completed appointments cannot be cancelled.' });
    }

    appointment.status = APPOINTMENT_STATUS.CANCELLED;
    if (req.body.reason) {
      appointment.notes = appointment.notes
        ? `${appointment.notes}\nCancellation reason: ${req.body.reason}`
        : `Cancellation reason: ${req.body.reason}`;
    }

    await appointment.save();

    await createAuditLog(
      req.user._id,
      'CANCEL_APPOINTMENT',
      'Appointment',
      appointment._id,
      { reason: req.body.reason },
      req
    );

    const serialized = serializeAppointment(appointment);

    return res.status(200).json({
      success: true,
      message: 'Appointment cancelled successfully',
      appointment: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

/**
 * PUT/PATCH /api/appointments/:id/complete
 */
const completeAppointment = async (req, res, next) => {
  try {
    const appointment = await Appointment.findById(req.params.id);
    if (!appointment) {
      return res.status(404).json({ success: false, message: 'Appointment not found.' });
    }

    if (req.user.role !== ROLES.ADMIN && !appointment.doctor.equals(req.user._id)) {
      return res.status(403).json({
        success: false,
        message: 'Only the assigned doctor or administrator can complete an appointment.',
      });
    }

    if (appointment.status === APPOINTMENT_STATUS.CANCELLED) {
      return res.status(400).json({
        success: false,
        message: 'Cancelled appointments cannot be marked as completed.',
      });
    }

    appointment.status = APPOINTMENT_STATUS.COMPLETED;
    if (req.body.notes !== undefined) appointment.notes = req.body.notes;
    if (req.body.prescription !== undefined) appointment.prescription = req.body.prescription;

    await appointment.save();

    await createAuditLog(
      req.user._id,
      'COMPLETE_APPOINTMENT',
      'Appointment',
      appointment._id,
      { prescription: appointment.prescription },
      req
    );

    const serialized = serializeAppointment(appointment);

    return res.status(200).json({
      success: true,
      message: 'Appointment marked as completed',
      appointment: serialized,
      data: serialized,
    });
  } catch (error) {
    return next(error);
  }
};

module.exports = {
  getDoctors,
  getAvailableSlots,
  getAppointments,
  getAppointmentById,
  createAppointment,
  updateAppointment,
  cancelAppointment,
  completeAppointment,
};
