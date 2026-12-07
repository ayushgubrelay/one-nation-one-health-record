const mongoose = require('mongoose');
const { APPOINTMENT_STATUS, APPOINTMENT_TYPES } = require('../config/constants');

const appointmentSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient reference is required'],
    },
    doctor: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Doctor reference is required'],
    },
    institution: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
    },
    dateTime: {
      type: Date,
      required: [true, 'Appointment date and time are required'],
    },
    duration: {
      type: Number,
      default: 30,
      min: [5, 'Duration must be at least 5 minutes'],
    },
    type: {
      type: String,
      enum: Object.values(APPOINTMENT_TYPES),
      default: APPOINTMENT_TYPES.IN_PERSON,
    },
    status: {
      type: String,
      enum: Object.values(APPOINTMENT_STATUS),
      default: APPOINTMENT_STATUS.SCHEDULED,
    },
    reason: {
      type: String,
      trim: true,
    },
    notes: {
      type: String,
      trim: true,
    },
    prescription: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Prescription',
    },
  },
  {
    timestamps: true,
  }
);

appointmentSchema.index({ doctor: 1, dateTime: 1 });
appointmentSchema.index({ patient: 1, dateTime: -1 });

module.exports = mongoose.model('Appointment', appointmentSchema);
