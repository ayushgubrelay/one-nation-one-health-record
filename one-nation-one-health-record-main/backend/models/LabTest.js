const mongoose = require('mongoose');
const { LAB_TEST_CATEGORIES, TEST_STATUS, TEST_PRIORITY } = require('../config/constants');
const { encryptField } = require('../utils/encryption');

const labTestSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient reference is required'],
    },
    orderedBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Ordering doctor reference is required'],
    },
    laboratory: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
    },
    institution: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
    },
    testName: {
      type: String,
      required: [true, 'Test name is required'],
      trim: true,
    },
    testCode: {
      type: String,
      trim: true,
    },
    category: {
      type: String,
      enum: LAB_TEST_CATEGORIES,
      default: 'other',
    },
    status: {
      type: String,
      enum: Object.values(TEST_STATUS),
      default: TEST_STATUS.ORDERED,
    },
    sampleCollectedAt: {
      type: Date,
    },
    results: {
      type: mongoose.Schema.Types.Mixed,
    },
    parameters: [
      {
        name: { type: String, trim: true },
        value: { type: String, trim: true },
        unit: { type: String, trim: true },
        range: { type: String, trim: true },
        flag: { type: String, trim: true, default: 'normal' },
      },
    ],
    isAbnormal: {
      type: Boolean,
      default: false,
    },
    notes: {
      type: String,
      trim: true,
    },
    normalRange: {
      type: String,
      trim: true,
    },
    interpretation: {
      type: String,
      trim: true,
    },
    encryptedClinicalData: {
      type: mongoose.Schema.Types.Mixed,
    },
    reportUrl: {
      type: String,
      trim: true,
    },
    healthRecord: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'HealthRecord',
    },
    priority: {
      type: String,
      enum: Object.values(TEST_PRIORITY),
      default: TEST_PRIORITY.ROUTINE,
    },
  },
  {
    timestamps: true,
  }
);

labTestSchema.index({ patient: 1, status: 1 });
labTestSchema.index({ laboratory: 1, status: 1 });
labTestSchema.index({ orderedBy: 1, createdAt: -1 });

// Encrypt sensitive assay results, parameter tables, and clinical interpretation at rest.
labTestSchema.pre('save', function encryptLabResultsAtRest(next) {
  const hasPlainResults = this.results !== undefined && this.results !== null;
  const hasPlainParams = Array.isArray(this.parameters) && this.parameters.length > 0;
  const hasPlainInterp = typeof this.interpretation === 'string' && this.interpretation.length > 0;

  if (hasPlainResults || hasPlainParams || hasPlainInterp) {
    const cleanParams = hasPlainParams
      ? this.parameters.map((p) => (typeof p.toObject === 'function' ? p.toObject() : { ...p }))
      : [];
    this.encryptedClinicalData = encryptField({
      results: this.results,
      parameters: cleanParams,
      interpretation: this.interpretation,
    });
    this.results = undefined;
    this.parameters = [];
    this.interpretation = undefined;
  }
  next();
});

module.exports = mongoose.model('LabTest', labTestSchema);
