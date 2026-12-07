const mongoose = require('mongoose');
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { ROLES } = require('../config/constants');
const { getJwtSecret } = require('../config/security');
const { validatePasswordStrength } = require('../utils/passwordPolicy');

const addressSchema = new mongoose.Schema(
  {
    street: { type: String, trim: true },
    city: { type: String, trim: true },
    state: { type: String, trim: true },
    pincode: { type: String, trim: true },
  },
  { _id: false }
);

const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: [true, 'Name is required'],
      trim: true,
      maxlength: [120, 'Name cannot exceed 120 characters'],
    },
    email: {
      type: String,
      required: [true, 'Email is required'],
      unique: true,
      lowercase: true,
      trim: true,
      match: [/^\S+@\S+\.\S+$/, 'Please provide a valid email address'],
    },
    password: {
      type: String,
      required: [true, 'Password is required'],
      minlength: [8, 'Password must be at least 8 characters'],
      validate: {
        validator: function (v) {
          // Skip strength check on already-hashed bcrypt digests stored in MongoDB
          if (typeof v === 'string' && v.startsWith('$2')) return true;
          return validatePasswordStrength(v).valid;
        },
        message:
          'Password must be 8-128 characters and include uppercase, lowercase, digit, and special character.',
      },
      select: false,
    },
    isEmailVerified: {
      type: Boolean,
      default: true,
    },
    role: {
      type: String,
      enum: Object.values(ROLES),
      default: ROLES.PATIENT,
      required: true,
    },
    abhaId: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      set: (v) => (v === '' || v === null || v === undefined ? undefined : String(v).trim()),
    },
    abhaAddress: {
      type: String,
      unique: true,
      sparse: true,
      trim: true,
      lowercase: true,
      set: (v) =>
        v === '' || v === null || v === undefined ? undefined : String(v).trim().toLowerCase(),
    },
    phone: {
      type: String,
      trim: true,
    },
    dob: {
      type: Date,
    },
    gender: {
      type: String,
      enum: ['male', 'female', 'other'],
      lowercase: true,
      set: (v) =>
        v === '' || v === null || v === undefined ? undefined : String(v).trim().toLowerCase(),
    },
    address: {
      type: mongoose.Schema.Types.Mixed,
      default: () => ({}),
    },
    bloodGroup: {
      type: String,
      trim: true,
    },
    emergencyContact: {
      type: String,
      trim: true,
    },
    specialization: {
      type: String,
      trim: true,
    },
    qualification: {
      type: String,
      trim: true,
    },
    experienceYears: {
      type: Number,
      default: 0,
    },
    registrationNumber: {
      type: String,
      trim: true,
    },
    hprId: {
      type: String,
      trim: true,
    },
    licenseNumber: {
      type: String,
      trim: true,
    },
    institutionName: {
      type: String,
      trim: true,
    },
    institutionId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: 'Institution',
    },
    isVerified: {
      type: Boolean,
      default: false,
    },
    isActive: {
      type: Boolean,
      default: true,
    },
    lastLogin: {
      type: Date,
    },
    otpCode: {
      type: String,
      select: false,
    },
    otpExpires: {
      type: Date,
      select: false,
    },
    otpAttempts: {
      type: Number,
      default: 0,
      select: false,
    },
    otpLastSentAt: {
      type: Date,
      select: false,
    },
  },
  {
    timestamps: true,
    toJSON: {
      transform(_doc, ret) {
        delete ret.password;
        delete ret.otpCode;
        delete ret.otpExpires;
        delete ret.otpAttempts;
        delete ret.otpLastSentAt;
        delete ret.__v;
        return ret;
      },
    },
  }
);

userSchema.pre('save', async function hashPassword() {
  if (!this.isModified('password')) return;
  const salt = await bcrypt.genSalt(12);
  this.password = await bcrypt.hash(this.password, salt);
});

userSchema.methods.comparePassword = async function comparePassword(candidatePassword) {
  return bcrypt.compare(candidatePassword, this.password);
};

userSchema.methods.generateAuthToken = function generateAuthToken() {
  return jwt.sign(
    {
      id: this._id,
      role: this.role,
      email: this.email,
      abhaId: this.abhaId,
    },
    getJwtSecret(),
    { expiresIn: process.env.JWT_EXPIRE || '24h' }
  );
};

module.exports = mongoose.model('User', userSchema);
