const mongoose = require('mongoose');
const { CONSENT_STATUS, ROLES } = require('../config/constants');

const accessLogSchema = new mongoose.Schema(
  {
    accessedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: true,
    },
    accessedAt: {
      type: Date,
      default: Date.now,
    },
    action: {
      type: String,
      required: true,
      trim: true,
    },
    resourceId: {
      type: mongoose.Schema.Types.Mixed,
    },
  },
  { _id: false }
);

const consentSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient reference is required'],
    },
    requester: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Requester reference is required'],
    },
    requesterRole: {
      type: String,
      enum: [...Object.values(ROLES), 'hospital', 'hiu'],
      required: true,
    },
    purpose: {
      type: String,
      required: [true, 'Consent purpose is required'],
      trim: true,
    },
    healthRecordTypes: [
      {
        type: String,
        trim: true,
      },
    ],
    status: {
      type: String,
      enum: Object.values(CONSENT_STATUS),
      default: CONSENT_STATUS.PENDING,
    },
    grantedAt: {
      type: Date,
    },
    expiresAt: {
      type: Date,
    },
    revokedAt: {
      type: Date,
    },
    deniedAt: {
      type: Date,
    },
    accessLog: [accessLogSchema],
    hipId: {
      type: String,
      trim: true,
    },
    hiuId: {
      type: String,
      trim: true,
    },
    consentArtifactId: {
      type: String,
      trim: true,
    },
  },
  {
    timestamps: true,
  }
);

consentSchema.index({ patient: 1, requester: 1, status: 1 });
consentSchema.index({ patient: 1, status: 1, expiresAt: 1 });
consentSchema.index({ requester: 1, status: 1 });

module.exports = mongoose.model('Consent', consentSchema);
