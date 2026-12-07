const mongoose = require('mongoose');
const { INSTITUTION_TYPES } = require('../config/constants');

const institutionSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Institution name is required'],
      trim: true,
    },
    type: {
      type: String,
      enum: INSTITUTION_TYPES,
      required: [true, 'Institution type is required'],
    },
    registrationId: {
      type: String,
      required: [true, 'Registration ID is required'],
      unique: true,
      trim: true,
    },
    address: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    phone: {
      type: String,
      trim: true,
    },
    email: {
      type: String,
      trim: true,
      lowercase: true,
    },
    hipId: {
      type: String,
      trim: true,
    },
    hiuId: {
      type: String,
      trim: true,
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    administrators: [
      {
        type: mongoose.Schema.Types.ObjectId,
        ref: 'User',
      },
    ],
  },
  {
    timestamps: true,
  }
);

module.exports = mongoose.model('Institution', institutionSchema);
