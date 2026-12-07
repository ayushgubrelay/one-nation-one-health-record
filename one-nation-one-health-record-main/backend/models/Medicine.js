const mongoose = require('mongoose');
const { DOSAGE_FORMS } = require('../config/constants');

const medicineSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Medicine name is required'],
      trim: true,
    },
    genericName: {
      type: String,
      trim: true,
    },
    manufacturer: {
      type: String,
      trim: true,
    },
    category: {
      type: String,
      trim: true,
    },
    dosageForm: {
      type: String,
      enum: DOSAGE_FORMS,
      default: 'tablet',
    },
    strength: {
      type: String,
      trim: true,
    },
    batchNumber: {
      type: String,
      trim: true,
    },
    expiryDate: {
      type: Date,
    },
    quantity: {
      type: Number,
      default: 0,
      min: [0, 'Quantity cannot be negative'],
    },
    reorderLevel: {
      type: Number,
      default: 10,
      min: [0, 'Reorder level cannot be negative'],
    },
    price: {
      type: Number,
      default: 0,
      min: [0, 'Price cannot be negative'],
    },
    pharmacy: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'User',
      required: [true, 'Pharmacy reference is required'],
    },
    isActive: {
      type: Boolean,
      default: true,
    },
  },
  {
    timestamps: true,
  }
);

medicineSchema.index({ pharmacy: 1, name: 1 });
medicineSchema.index(
  { pharmacy: 1, name: 1, batchNumber: 1 },
  { unique: true, sparse: true }
);

module.exports = mongoose.model('Medicine', medicineSchema);
