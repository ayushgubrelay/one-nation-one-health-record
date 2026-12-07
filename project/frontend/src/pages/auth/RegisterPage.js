import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaHeartbeat,
  FaUserInjured,
  FaUserMd,
  FaPills,
  FaFlask,
  FaEye,
  FaEyeSlash,
  FaArrowRight,
  FaCheckCircle,
} from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import { formatAbhaId } from '../../utils/mockData';
import { validatePassword, extractApiErrorMessage } from '../../utils/passwordPolicy';
import PasswordStrengthMeter from '../../components/shared/PasswordStrengthMeter';

const ROLE_OPTIONS = [
  {
    id: 'patient',
    label: 'Patient',
    description: 'Manage personal records & consents',
    icon: FaUserInjured,
    activeClass: 'border-primary-600 bg-primary-50/70 text-primary-700',
  },
  {
    id: 'doctor',
    label: 'Doctor',
    description: 'Consultations, diagnosis & Rx',
    icon: FaUserMd,
    activeClass: 'border-healthcare-600 bg-healthcare-50/70 text-healthcare-700',
  },
  {
    id: 'pharmacy',
    label: 'Pharmacy',
    description: 'Verify & dispense prescriptions',
    icon: FaPills,
    activeClass: 'border-abha-600 bg-abha-50/70 text-abha-700',
  },
  {
    id: 'laboratory',
    label: 'Laboratory',
    description: 'Test requests & FHIR reports',
    icon: FaFlask,
    activeClass: 'border-indigo-600 bg-indigo-50/70 text-indigo-700',
  },
];

const INITIAL_FORM = {
  name: '',
  email: '',
  phone: '',
  abhaId: '',
  password: '',
  confirmPassword: '',
  // Patient
  dob: '',
  gender: 'Male',
  bloodGroup: '',
  address: '',
  emergencyContact: '',
  // Doctor
  registrationNumber: '',
  specialization: '',
  qualification: '',
  hospital: '',
  experienceYears: '',
  // Pharmacy
  pharmacyName: '',
  licenseNumber: '',
  gstin: '',
  operatingHours: '08:00 AM - 10:00 PM',
  // Laboratory
  labName: '',
  nablId: '',
  labType: '',
};

const RegisterPage = () => {
  const [role, setRole] = useState('patient');
  const [formData, setFormData] = useState(INITIAL_FORM);
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState('');

  const { register } = useAuth();
  const navigate = useNavigate();

  const handleChange = (e) => {
    const { name, value } = e.target;
    const nextValue = name === 'abhaId' ? formatAbhaId(value) : value;
    setFormData((prev) => ({ ...prev, [name]: nextValue }));
    if (errors[name]) {
      setErrors((prev) => ({ ...prev, [name]: '' }));
    }
  };

  const validate = () => {
    const nextErrors = {};

    if (!formData.name.trim()) nextErrors.name = 'Full name is required.';
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(formData.email.trim())) {
      nextErrors.email = 'Please enter a valid email address.';
    }
    if (!/^\d{10}$/.test(formData.phone.replace(/\D/g, '').slice(-10))) {
      nextErrors.phone = 'Enter a valid 10-digit mobile number.';
    }
    if (formData.abhaId && formData.abhaId.replace(/\D/g, '').length !== 14) {
      nextErrors.abhaId = 'ABHA ID must contain 14 digits if provided.';
    }
    const passwordCheck = validatePassword(formData.password);
    if (!passwordCheck.valid) {
      nextErrors.password = passwordCheck.message;
    }
    if (formData.password !== formData.confirmPassword) {
      nextErrors.confirmPassword = 'Passwords do not match.';
    }

    if (role === 'patient') {
      if (!formData.dob) nextErrors.dob = 'Date of birth is required.';
      if (!formData.address.trim()) nextErrors.address = 'Address is required.';
    }
    if (role === 'doctor') {
      if (!formData.registrationNumber.trim()) {
        nextErrors.registrationNumber = 'Medical registration number is required.';
      }
      if (!formData.specialization.trim()) {
        nextErrors.specialization = 'Specialization is required.';
      }
      if (!formData.hospital.trim()) {
        nextErrors.hospital = 'Hospital or clinic affiliation is required.';
      }
    }
    if (role === 'pharmacy') {
      if (!formData.pharmacyName.trim()) nextErrors.pharmacyName = 'Pharmacy name is required.';
      if (!formData.licenseNumber.trim()) nextErrors.licenseNumber = 'Drug license number is required.';
      if (!formData.address.trim()) nextErrors.address = 'Pharmacy address is required.';
    }
    if (role === 'laboratory') {
      if (!formData.labName.trim()) nextErrors.labName = 'Laboratory name is required.';
      if (!formData.nablId.trim()) nextErrors.nablId = 'NABL / registration ID is required.';
      if (!formData.address.trim()) nextErrors.address = 'Laboratory address is required.';
    }

    setErrors(nextErrors);
    return nextErrors;
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const nextErrors = validate();
    const errorKeys = Object.keys(nextErrors);
    if (errorKeys.length > 0) {
      const firstInput = document.querySelector(`[name="${errorKeys[0]}"]`);
      firstInput?.focus();
      toast.error('Please review the highlighted fields before submitting.');
      return;
    }

    setSubmitting(true);
    setSubmitError('');
    try {
      const payload = {
        role,
        name: formData.name.trim(),
        email: formData.email.trim(),
        phone: formData.phone.trim(),
        abhaId: formData.abhaId || undefined,
        password: formData.password,
        ...(role === 'patient' && {
          dob: formData.dob,
          gender: formData.gender,
          bloodGroup: formData.bloodGroup,
          address: formData.address,
          emergencyContact: formData.emergencyContact,
        }),
        ...(role === 'doctor' && {
          registrationNumber: formData.registrationNumber,
          specialization: formData.specialization,
          qualification: formData.qualification,
          hospital: formData.hospital,
          experienceYears: Number(formData.experienceYears || 0),
        }),
        ...(role === 'pharmacy' && {
          pharmacyName: formData.pharmacyName,
          licenseNumber: formData.licenseNumber,
          gstin: formData.gstin,
          address: formData.address,
          operatingHours: formData.operatingHours,
        }),
        ...(role === 'laboratory' && {
          labName: formData.labName,
          nablId: formData.nablId,
          labType: formData.labType,
          address: formData.address,
        }),
      };

      const res = await register(payload);
      const createdUser = res?.user || res?.data?.user || {};
      const nextRole = createdUser.role || role;
      toast.success(
        nextRole === 'patient'
          ? 'Registration successful! Welcome to ABHA Health Platform.'
          : 'Account created! Your login is active; clinical features unlock once an Admin approves your KYC.'
      );
      navigate(`/${nextRole}`, { replace: true });
    } catch (err) {
      const message =
        err?.code === 'ERR_NETWORK'
          ? 'Backend server unavailable at localhost:5001. Try Quick Demo Preview on the login page.'
          : extractApiErrorMessage(err, 'Registration failed. Please check your details.');
      setSubmitError(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const renderFieldError = (field) =>
    errors[field] ? (
      <p id={`${field}-err`} className="mt-1 text-xs font-medium text-red-600">
        {errors[field]}
      </p>
    ) : null;

  return (
    <div className="min-h-screen bg-gradient-to-br from-slate-50 via-primary-50/30 to-slate-100 py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto max-w-3xl space-y-6">
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary-600 text-white shadow">
              <FaHeartbeat className="h-5 w-5" aria-hidden="true" />
            </div>
            <span className="text-lg font-extrabold text-slate-900">ABHA Health Platform</span>
          </Link>
          <h1 className="mt-4 text-2xl sm:text-3xl font-bold text-slate-900">
            Register on the National Health Network
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Select your stakeholder role and complete ABDM-aligned onboarding
          </p>
        </div>

        <form
          onSubmit={handleSubmit}
          noValidate
          className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xl space-y-6"
        >
          {submitError ? (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
            >
              {submitError}
            </div>
          ) : null}
          {/* Role Selector */}
          <fieldset>
            <legend className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">
              1. Select Stakeholder Role
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {ROLE_OPTIONS.map((opt) => {
                const Icon = opt.icon;
                const selected = role === opt.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => {
                      setRole(opt.id);
                      setErrors({});
                    }}
                    aria-pressed={selected}
                    className={`relative flex flex-col items-start rounded-xl border-2 p-3.5 text-left transition-all ${
                      selected
                        ? `${opt.activeClass} shadow-sm`
                        : 'border-slate-200 bg-white text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    {selected ? (
                      <FaCheckCircle className="absolute top-3 right-3 h-4 w-4" aria-hidden="true" />
                    ) : null}
                    <Icon className="h-5 w-5 mb-2" aria-hidden="true" />
                    <span className="text-sm font-bold">{opt.label}</span>
                    <span className="mt-0.5 text-[11px] opacity-80 leading-tight">
                      {opt.description}
                    </span>
                  </button>
                );
              })}
            </div>
          </fieldset>

          {/* Common Account Information */}
          <fieldset className="space-y-4 border-t border-slate-100 pt-5">
            <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
              2. Account &amp; ABHA Details
            </legend>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Full Name / Primary Contact <span aria-hidden="true">*</span>
                </label>
                <input
                  id="reg-name"
                  name="name"
                  type="text"
                  autoComplete="name"
                  value={formData.name}
                  onChange={handleChange}
                  aria-invalid={Boolean(errors.name)}
                  aria-describedby={errors.name ? 'name-err' : undefined}
                  placeholder={role === 'doctor' ? 'Dr. Ananya Sharma' : 'Aarav Mehta'}
                  required
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                {renderFieldError('name')}
              </div>

              <div>
                <label htmlFor="reg-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email Address <span aria-hidden="true">*</span>
                </label>
                <input
                  id="reg-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  value={formData.email}
                  onChange={handleChange}
                  aria-invalid={Boolean(errors.email)}
                  aria-describedby={errors.email ? 'email-err' : undefined}
                  placeholder="user@example.com"
                  required
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                {renderFieldError('email')}
              </div>

              <div>
                <label htmlFor="reg-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Mobile Number <span aria-hidden="true">*</span>
                </label>
                <input
                  id="reg-phone"
                  name="phone"
                  type="tel"
                  autoComplete="tel"
                  value={formData.phone}
                  onChange={handleChange}
                  aria-invalid={Boolean(errors.phone)}
                  aria-describedby={errors.phone ? 'phone-err' : undefined}
                  placeholder="9876543210"
                  required
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                {renderFieldError('phone')}
              </div>

              <div>
                <label htmlFor="reg-abha" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  14-Digit ABHA ID (Optional)
                </label>
                <input
                  id="reg-abha"
                  name="abhaId"
                  type="text"
                  inputMode="numeric"
                  value={formData.abhaId}
                  onChange={handleChange}
                  aria-invalid={Boolean(errors.abhaId)}
                  aria-describedby={errors.abhaId ? 'abhaId-err' : undefined}
                  placeholder="14-2839-4721-9053"
                  maxLength={17}
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm font-mono"
                />
                {renderFieldError('abhaId')}
              </div>
            </div>
          </fieldset>

          {/* Role-Specific Dynamic Fields */}
          <fieldset className="space-y-4 border-t border-slate-100 pt-5">
            <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
              3. {ROLE_OPTIONS.find((r) => r.id === role)?.label} Verification Details
            </legend>

            {role === 'patient' && (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div>
                  <label htmlFor="reg-dob" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Date of Birth <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-dob"
                    name="dob"
                    type="date"
                    value={formData.dob}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.dob)}
                    aria-describedby={errors.dob ? 'dob-err' : undefined}
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {renderFieldError('dob')}
                </div>

                <div>
                  <label htmlFor="reg-gender" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Gender
                  </label>
                  <select
                    id="reg-gender"
                    name="gender"
                    value={formData.gender}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  >
                    <option value="Male">Male</option>
                    <option value="Female">Female</option>
                    <option value="Other">Other</option>
                  </select>
                </div>

                <div>
                  <label htmlFor="reg-blood" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Blood Group
                  </label>
                  <select
                    id="reg-blood"
                    name="bloodGroup"
                    value={formData.bloodGroup}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  >
                    <option value="">Select</option>
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="reg-address" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Residential Address <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-address"
                    name="address"
                    type="text"
                    autoComplete="street-address"
                    value={formData.address}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.address)}
                    aria-describedby={errors.address ? 'address-err' : undefined}
                    placeholder="House No, Street, City, PIN"
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {renderFieldError('address')}
                </div>

                <div>
                  <label htmlFor="reg-emergency" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Emergency Contact
                  </label>
                  <input
                    id="reg-emergency"
                    name="emergencyContact"
                    type="text"
                    value={formData.emergencyContact}
                    onChange={handleChange}
                    placeholder="Name & Phone"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>
              </div>
            )}

            {role === 'doctor' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-nmc" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    NMC / State Medical Reg. No <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-nmc"
                    name="registrationNumber"
                    type="text"
                    value={formData.registrationNumber}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.registrationNumber)}
                    aria-describedby={errors.registrationNumber ? 'registrationNumber-err' : undefined}
                    placeholder="NMC-DL-482910"
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {renderFieldError('registrationNumber')}
                </div>

                <div>
                  <label htmlFor="reg-spec" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Specialization <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-spec"
                    name="specialization"
                    type="text"
                    value={formData.specialization}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.specialization)}
                    aria-describedby={errors.specialization ? 'specialization-err' : undefined}
                    placeholder="Internal Medicine, Cardiology..."
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {renderFieldError('specialization')}
                </div>

                <div>
                  <label htmlFor="reg-qual" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Qualification
                  </label>
                  <input
                    id="reg-qual"
                    name="qualification"
                    type="text"
                    value={formData.qualification}
                    onChange={handleChange}
                    placeholder="MBBS, MD"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="reg-exp" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Experience (Years)
                  </label>
                  <input
                    id="reg-exp"
                    name="experienceYears"
                    type="number"
                    min="0"
                    max="70"
                    value={formData.experienceYears}
                    onChange={handleChange}
                    placeholder="8"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="reg-hosp" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Hospital / Clinic Affiliation <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-hosp"
                    name="hospital"
                    type="text"
                    value={formData.hospital}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.hospital)}
                    aria-describedby={errors.hospital ? 'hospital-err' : undefined}
                    placeholder="AIIMS New Delhi / City Health Clinic"
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {renderFieldError('hospital')}
                </div>
              </div>
            )}

            {role === 'pharmacy' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-phr-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Pharmacy Name <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-phr-name"
                    name="pharmacyName"
                    type="text"
                    value={formData.pharmacyName}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.pharmacyName)}
                    aria-describedby={errors.pharmacyName ? 'pharmacyName-err' : undefined}
                    placeholder="Apollo MedPlus Pharmacy"
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {renderFieldError('pharmacyName')}
                </div>

                <div>
                  <label htmlFor="reg-dl" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Drug License Number <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-dl"
                    name="licenseNumber"
                    type="text"
                    value={formData.licenseNumber}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.licenseNumber)}
                    aria-describedby={errors.licenseNumber ? 'licenseNumber-err' : undefined}
                    placeholder="DL-KA-BLR-2026-102"
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {renderFieldError('licenseNumber')}
                </div>

                <div>
                  <label htmlFor="reg-gstin" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    GSTIN
                  </label>
                  <input
                    id="reg-gstin"
                    name="gstin"
                    type="text"
                    value={formData.gstin}
                    onChange={handleChange}
                    placeholder="29AABCA1234F1Z5"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm uppercase"
                  />
                </div>

                <div>
                  <label htmlFor="reg-hours" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Operating Hours
                  </label>
                  <input
                    id="reg-hours"
                    name="operatingHours"
                    type="text"
                    value={formData.operatingHours}
                    onChange={handleChange}
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div className="sm:col-span-2">
                  <label htmlFor="reg-phr-addr" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Store Address <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-phr-addr"
                    name="address"
                    type="text"
                    value={formData.address}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.address)}
                    aria-describedby={errors.address ? 'address-err' : undefined}
                    placeholder="Shop No, Main Road, City"
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {renderFieldError('address')}
                </div>
              </div>
            )}

            {role === 'laboratory' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div>
                  <label htmlFor="reg-lab-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Diagnostic Lab Name <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-lab-name"
                    name="labName"
                    type="text"
                    value={formData.labName}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.labName)}
                    aria-describedby={errors.labName ? 'labName-err' : undefined}
                    placeholder="SRL Precision Diagnostics"
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {renderFieldError('labName')}
                </div>

                <div>
                  <label htmlFor="reg-nabl" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    NABL / Clinical Reg. ID <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-nabl"
                    name="nablId"
                    type="text"
                    value={formData.nablId}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.nablId)}
                    aria-describedby={errors.nablId ? 'nablId-err' : undefined}
                    placeholder="MC-2847-NABL"
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {renderFieldError('nablId')}
                </div>

                <div>
                  <label htmlFor="reg-lab-type" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Lab Specialization / Type
                  </label>
                  <input
                    id="reg-lab-type"
                    name="labType"
                    type="text"
                    value={formData.labType}
                    onChange={handleChange}
                    placeholder="Pathology, Hematology, Radiology"
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label htmlFor="reg-lab-addr" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Laboratory Address <span aria-hidden="true">*</span>
                  </label>
                  <input
                    id="reg-lab-addr"
                    name="address"
                    type="text"
                    value={formData.address}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.address)}
                    aria-describedby={errors.address ? 'address-err' : undefined}
                    placeholder="Medical Plaza, City"
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                  />
                  {renderFieldError('address')}
                </div>
              </div>
            )}
          </fieldset>

          {/* Security Credentials */}
          <fieldset className="space-y-4 border-t border-slate-100 pt-5">
            <legend className="text-xs font-bold uppercase tracking-wider text-slate-500">
              4. Account Security
            </legend>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label htmlFor="reg-pwd" className="block text-xs font-semibold text-slate-700 mb-1">
                  Password <span aria-hidden="true">*</span>
                </label>
                <p id="reg-pwd-hint" className="text-[11px] text-slate-500 mb-1.5">
                  8+ chars with uppercase, lowercase, number, and special character.
                </p>
                <div className="relative">
                  <input
                    id="reg-pwd"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="new-password"
                    value={formData.password}
                    onChange={handleChange}
                    aria-invalid={Boolean(errors.password)}
                    aria-describedby={
                      errors.password ? 'reg-pwd-hint password-err' : 'reg-pwd-hint'
                    }
                    required
                    className="w-full rounded-xl border border-slate-300 px-3.5 pr-10 py-2.5 text-sm"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <FaEyeSlash className="h-4 w-4" /> : <FaEye className="h-4 w-4" />}
                  </button>
                </div>
                <PasswordStrengthMeter password={formData.password} />
                {renderFieldError('password')}
              </div>

              <div>
                <label htmlFor="reg-conf-pwd" className="block text-xs font-semibold text-slate-700 mb-1">
                  Confirm Password <span aria-hidden="true">*</span>
                </label>
                <p className="text-[11px] text-slate-500 mb-1.5">Re-enter password to verify.</p>
                <input
                  id="reg-conf-pwd"
                  name="confirmPassword"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="new-password"
                  value={formData.confirmPassword}
                  onChange={handleChange}
                  aria-invalid={Boolean(errors.confirmPassword)}
                  aria-describedby={errors.confirmPassword ? 'confirmPassword-err' : undefined}
                  required
                  className="w-full rounded-xl border border-slate-300 px-3.5 py-2.5 text-sm"
                />
                {renderFieldError('confirmPassword')}
              </div>
            </div>
          </fieldset>

          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 border-t border-slate-100 pt-5">
            <p className="text-xs text-slate-600">
              Already registered?{' '}
              <Link to="/login" className="font-bold text-primary-600 hover:underline">
                Sign in here
              </Link>
            </p>
            <button
              type="submit"
              disabled={submitting}
              className="w-full sm:w-auto inline-flex items-center justify-center gap-2 rounded-xl bg-primary-600 hover:bg-primary-700 px-6 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50 transition-colors"
            >
              {submitting ? 'Creating Account...' : 'Complete Registration'}
              <FaArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};

export default RegisterPage;
