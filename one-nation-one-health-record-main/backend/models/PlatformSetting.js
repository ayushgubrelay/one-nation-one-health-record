const mongoose = require('mongoose');

const platformSettingSchema = new mongoose.Schema(
  {
    key: {
      type: String,
      default: 'global',
      unique: true,
    },
    abdmGatewayUrl: {
      type: String,
      default: 'https://dev.abdm.gov.in/gateway/v0.5',
      trim: true,
    },
    defaultConsentExpiryDays: {
      type: Number,
      default: 180,
      min: 1,
      max: 730,
    },
    requireHfrVerification: {
      type: Boolean,
      default: true,
    },
    requireHprKyc: {
      type: Boolean,
      default: true,
    },
    auditRetentionDays: {
      type: Number,
      default: 365,
      min: 30,
      max: 3650,
    },
    fhirStrictValidation: {
      type: Boolean,
      default: true,
    },
    updatedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
  },
  { timestamps: true }
);

module.exports = mongoose.model('PlatformSetting', platformSettingSchema);
