const mongoose = require('mongoose');
const { RECORD_TYPES } = require('../config/constants');
const { encryptField } = require('../utils/encryption');

const documentSchema = new mongoose.Schema(
  {
    fileName: { type: String, required: true, trim: true },
    fileUrl: { type: String, required: true, trim: true },
    fileType: { type: String, trim: true },
    uploadedAt: { type: Date, default: Date.now },
  },
  { _id: false }
);

const healthRecordSchema = new mongoose.Schema(
  {
    patient: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Patient reference is required'],
    },
    recordType: {
      type: String,
      enum: RECORD_TYPES,
      required: [true, 'Record type is required'],
    },
    title: {
      type: String,
      required: [true, 'Record title is required'],
      trim: true,
    },
    description: {
      type: String,
      trim: true,
    },
    data: {
      type: mongoose.Schema.Types.Mixed,
      default: {},
    },
    fhirResourceType: {
      type: String,
      trim: true,
    },
    fhirResourceId: {
      type: String,
      trim: true,
    },
    createdBy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Creator reference is required'],
    },
    institution: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
    },
    documents: [documentSchema],
    isConfidential: {
      type: Boolean,
      default: false,
    },
    tags: [
      {
        type: String,
        trim: true,
      },
    ],
  },
  {
    timestamps: true,
  }
);

healthRecordSchema.index({ patient: 1, recordType: 1 });
healthRecordSchema.index({ patient: 1, createdAt: -1 });
healthRecordSchema.index({ createdBy: 1, createdAt: -1 });

// Encrypt clinical payload at rest before writing to MongoDB.
// Decryption never runs automatically on reads; controllers decrypt only after authorization passes.
healthRecordSchema.pre('save', function encryptClinicalPayload(next) {
  if (this.data !== undefined && this.data !== null) {
    this.data = encryptField(this.data);
  }
  next();
});

module.exports = mongoose.model('HealthRecord', healthRecordSchema);
