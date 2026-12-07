import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FaIdCard, FaCheckCircle, FaSave, FaKey, FaShieldAlt, FaSyncAlt } from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import { authAPI, abdmAPI } from '../../services/api';
import { isDemoSession } from '../../utils/mockData';
import { validatePassword, extractApiErrorMessage } from '../../utils/passwordPolicy';
import PasswordStrengthMeter from './PasswordStrengthMeter';
import StatusBadge from './StatusBadge';

const formatAddressValue = (addr) => {
  if (!addr) return '';
  if (typeof addr === 'string') return addr;
  return [addr.street, addr.city, addr.state, addr.pincode].filter(Boolean).join(', ');
};

const ProfileView = ({ roleTitle = 'Account Profile' }) => {
  const { user, updateUser } = useAuth();

  const [formData, setFormData] = useState({
    name: user?.name || '',
    email: user?.email || '',
    phone: user?.phone || '',
    abhaId: user?.abhaId || '',
    abhaAddress: user?.abhaAddress || '',
    address: formatAddressValue(user?.addressText || user?.address),
    bloodGroup: user?.bloodGroup || '',
    emergencyContact: user?.emergencyContact || '',
    specialization: user?.specialization || '',
    hospital: user?.hospital || user?.institutionName || '',
    registrationNumber: user?.registrationNumber || '',
    licenseNumber: user?.licenseNumber || '',
    nablId: user?.nablId || user?.licenseNumber || '',
  });

  const [passwords, setPasswords] = useState({
    currentPassword: '',
    newPassword: '',
    confirmPassword: '',
  });

  const [saving, setSaving] = useState(false);
  const [updatingPwd, setUpdatingPwd] = useState(false);
  const [abdmBusy, setAbdmBusy] = useState(false);
  const [abdmMode, setAbdmMode] = useState(null);

  useEffect(() => {
    if (isDemoSession()) {
      setAbdmMode({ isSimulated: true, mode: 'mock-simulation' });
      return;
    }
    abdmAPI
      .getStatus()
      .then((res) => {
        const st = res?.data?.data || res?.data;
        if (st) setAbdmMode(st);
      })
      .catch(() => {});
  }, []);

  const handleVerifyOrCreateAbha = async () => {
    setAbdmBusy(true);
    try {
      if (isDemoSession()) {
        toast.info('ABHA verification succeeded in Mock Simulation Preview.');
        return;
      }
      if (formData.abhaId) {
        const res = await abdmAPI.verifyAbhaId(formData.abhaId, formData.abhaAddress);
        const verified = res?.data?.verified;
        const simLabel = res?.data?.verification?.isSimulated ? 'Mock Simulation' : 'ABDM Sandbox';
        if (verified) {
          toast.success(`ABHA ID ${formData.abhaId} verified (${simLabel}).`);
        } else {
          toast.warning(`ABHA ID format did not pass verification (${simLabel}).`);
        }
      } else {
        const res = await abdmAPI.createAbha({
          name: formData.name,
          phone: formData.phone,
          email: formData.email,
        });
        const profile = res?.data?.abhaProfile;
        if (profile?.abhaId) {
          const simLabel = profile?.isSimulated ? 'Mock Simulation' : 'ABDM Sandbox';
          setFormData((p) => ({ ...p, abhaId: profile.abhaId, abhaAddress: profile.abhaAddress }));
          updateUser({ abhaId: profile.abhaId, abhaAddress: profile.abhaAddress });
          toast.success(`Generated ABHA ID ${profile.abhaId} (${simLabel}).`);
        }
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'ABDM Sandbox verification failed.');
    } finally {
      setAbdmBusy(false);
    }
  };

  const handleRegisterHpr = async () => {
    setAbdmBusy(true);
    try {
      if (isDemoSession()) {
        toast.info('Registered in ABDM HPR (Mock Simulation Preview).');
        return;
      }
      const res = await abdmAPI.registerHpr({
        name: formData.name,
        registrationNumber: formData.registrationNumber,
        specialization: formData.specialization,
      });
      const reg = res?.data?.registration;
      if (reg?.hprId) {
        const simLabel = reg?.isSimulated ? 'Mock Simulation' : 'ABDM Sandbox';
        updateUser({ hprId: reg.hprId });
        toast.success(`Registered in ABDM HPR Registry: ${reg.hprId} (${simLabel})`);
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'HPR registration failed.');
    } finally {
      setAbdmBusy(false);
    }
  };

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
  };

  const handleSaveProfile = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (!isDemoSession()) {
        await authAPI.updateProfile(formData);
      }
      updateUser(formData);
      toast.success('Profile updated successfully.');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to update profile.');
    } finally {
      setSaving(false);
    }
  };

  const handlePasswordSubmit = async (e) => {
    e.preventDefault();
    const pwdValidation = validatePassword(passwords.newPassword);
    if (!pwdValidation.valid) {
      toast.error(pwdValidation.message);
      return;
    }
    if (passwords.newPassword !== passwords.confirmPassword) {
      toast.error('New passwords do not match.');
      return;
    }
    if (passwords.currentPassword && passwords.newPassword === passwords.currentPassword) {
      toast.error('New password must be different from your current password.');
      return;
    }
    setUpdatingPwd(true);
    try {
      if (!isDemoSession()) {
        await authAPI.changePassword({
          currentPassword: passwords.currentPassword,
          newPassword: passwords.newPassword,
        });
      }
      toast.success('Password changed successfully.');
      setPasswords({ currentPassword: '', newPassword: '', confirmPassword: '' });
    } catch (err) {
      toast.error(extractApiErrorMessage(err, 'Failed to change password.'));
    } finally {
      setUpdatingPwd(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">{roleTitle}</h1>
          <p className="mt-1 text-sm text-slate-600">
            Manage your ABHA health identity, institutional credentials, and account security.
          </p>
        </div>
        <div className="flex items-center gap-2">
          {abdmMode ? (
            <span
              className={`rounded-full px-2.5 py-1 text-[11px] font-semibold ${
                abdmMode.isSimulated
                  ? 'bg-amber-50 text-amber-800 border border-amber-200'
                  : 'bg-emerald-50 text-emerald-800 border border-emerald-200'
              }`}
            >
              {abdmMode.isSimulated ? 'ABDM: Mock Simulation' : 'ABDM: Live Sandbox'}
            </span>
          ) : null}
          <StatusBadge status={user?.verified ? 'verified' : 'pending'} size="md" />
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Digital ABHA Card */}
        <div className="rounded-2xl bg-gradient-to-br from-primary-700 via-primary-600 to-indigo-700 p-6 text-white shadow-lg flex flex-col justify-between">
          <div>
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-2">
                <FaIdCard className="h-5 w-5 text-abha-300" aria-hidden="true" />
                <span className="text-xs font-bold uppercase tracking-wider text-primary-100">
                  Ayushman Bharat Health Account
                </span>
              </div>
              <span className="inline-flex items-center gap-1 rounded-full bg-white/15 px-2.5 py-0.5 text-[11px] font-semibold">
                <FaCheckCircle className="h-3 w-3 text-healthcare-300" aria-hidden="true" />
                ABDM Linked
              </span>
            </div>

            <div className="mt-6">
              <p className="text-xs text-primary-100">Account Holder</p>
              <p className="mt-0.5 text-xl font-bold">{user?.name || 'ABHA User'}</p>
              <p className="mt-1 text-xs uppercase tracking-wide text-primary-200">
                Role: {user?.role}
              </p>
            </div>

            <div className="mt-6 rounded-xl bg-white/10 p-4 backdrop-blur-sm">
              <p className="text-[11px] uppercase tracking-wider text-primary-200">14-Digit ABHA Number</p>
              <p className="mt-1 font-mono text-lg font-bold tracking-wider">
                {user?.abhaId || 'Not Linked Yet'}
              </p>
              {user?.abhaAddress ? (
                <p className="mt-2 text-xs text-primary-100">
                  ABHA Address: <span className="font-semibold">{user.abhaAddress}</span>
                </p>
              ) : null}
            </div>
          </div>

          <div className="mt-6 space-y-3 border-t border-white/15 pt-4">
            <div className="flex items-center gap-2 text-xs text-primary-100">
              <FaShieldAlt className="h-4 w-4 text-healthcare-300 shrink-0" aria-hidden="true" />
              <span>Protected by National Digital Health Ecosystem consent framework</span>
            </div>
            {user?.role === 'patient' ? (
              <button
                type="button"
                disabled={abdmBusy}
                onClick={handleVerifyOrCreateAbha}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-bold text-white transition-colors disabled:opacity-50"
              >
                <FaSyncAlt className={abdmBusy ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} aria-hidden="true" />
                {formData.abhaId ? 'Verify ABHA via ABDM Sandbox' : 'Generate ABHA via ABDM'}
              </button>
            ) : user?.role === 'doctor' ? (
              <button
                type="button"
                disabled={abdmBusy}
                onClick={handleRegisterHpr}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-white/15 hover:bg-white/25 px-3.5 py-2 text-xs font-bold text-white transition-colors disabled:opacity-50"
              >
                <FaSyncAlt className={abdmBusy ? 'h-3.5 w-3.5 animate-spin' : 'h-3.5 w-3.5'} aria-hidden="true" />
                {user?.hprId ? `HPR Linked: ${user.hprId}` : 'Register in ABDM HPR'}
              </button>
            ) : null}
          </div>
        </div>

        {/* Profile Form */}
        <form
          onSubmit={handleSaveProfile}
          className="lg:col-span-2 rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-5"
        >
          <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-3">
            Personal & Professional Information
          </h2>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="profile-name" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Full / Organization Name
              </label>
              <input
                id="profile-name"
                name="name"
                type="text"
                value={formData.name}
                onChange={handleChange}
                required
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary-500"
              />
            </div>

            <div>
              <label htmlFor="profile-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Email Address
              </label>
              <input
                id="profile-email"
                name="email"
                type="email"
                value={formData.email}
                onChange={handleChange}
                required
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary-500"
              />
            </div>

            <div>
              <label htmlFor="profile-phone" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Phone Number
              </label>
              <input
                id="profile-phone"
                name="phone"
                type="tel"
                value={formData.phone}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary-500"
              />
            </div>

            <div>
              <label htmlFor="profile-abha" className="block text-xs font-semibold text-slate-700 mb-1.5">
                ABHA ID
              </label>
              <input
                id="profile-abha"
                name="abhaId"
                type="text"
                value={formData.abhaId}
                onChange={handleChange}
                placeholder="XX-XXXX-XXXX-XXXX"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900 focus:border-primary-500"
              />
            </div>

            {user?.role === 'patient' && (
              <>
                <div>
                  <label htmlFor="profile-blood" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Blood Group
                  </label>
                  <select
                    id="profile-blood"
                    name="bloodGroup"
                    value={formData.bloodGroup}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary-500"
                  >
                    <option value="">Select Blood Group</option>
                    {['A+', 'A-', 'B+', 'B-', 'AB+', 'AB-', 'O+', 'O-'].map((bg) => (
                      <option key={bg} value={bg}>
                        {bg}
                      </option>
                    ))}
                  </select>
                </div>

                <div>
                  <label htmlFor="profile-emergency" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Emergency Contact
                  </label>
                  <input
                    id="profile-emergency"
                    name="emergencyContact"
                    type="text"
                    value={formData.emergencyContact}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary-500"
                  />
                </div>
              </>
            )}

            {user?.role === 'doctor' && (
              <>
                <div>
                  <label htmlFor="profile-reg" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Medical Registration Number
                  </label>
                  <input
                    id="profile-reg"
                    name="registrationNumber"
                    type="text"
                    value={formData.registrationNumber}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary-500"
                  />
                </div>

                <div>
                  <label htmlFor="profile-spec" className="block text-xs font-semibold text-slate-700 mb-1.5">
                    Specialization
                  </label>
                  <input
                    id="profile-spec"
                    name="specialization"
                    type="text"
                    value={formData.specialization}
                    onChange={handleChange}
                    className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary-500"
                  />
                </div>
              </>
            )}

            {user?.role === 'pharmacy' && (
              <div>
                <label htmlFor="profile-license" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Drug License Number
                </label>
                <input
                  id="profile-license"
                  name="licenseNumber"
                  type="text"
                  value={formData.licenseNumber}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary-500"
                />
              </div>
            )}

            {user?.role === 'laboratory' && (
              <div>
                <label htmlFor="profile-nabl" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  NABL Accreditation ID
                </label>
                <input
                  id="profile-nabl"
                  name="nablId"
                  type="text"
                  value={formData.nablId}
                  onChange={handleChange}
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary-500"
                />
              </div>
            )}

            <div className="sm:col-span-2">
              <label htmlFor="profile-address" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Address / Facility Location
              </label>
              <textarea
                id="profile-address"
                name="address"
                rows={2}
                value={formData.address}
                onChange={handleChange}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900 focus:border-primary-500"
              />
            </div>
          </div>

          <div className="flex justify-end pt-2">
            <button
              type="submit"
              disabled={saving}
              className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50 transition-colors"
            >
              <FaSave className="h-4 w-4" aria-hidden="true" />
              {saving ? 'Saving...' : 'Save Changes'}
            </button>
          </div>
        </form>
      </div>

      {/* Password Update */}
      <form
        onSubmit={handlePasswordSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-4"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <FaKey className="h-4 w-4 text-primary-600" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">Change Security Password</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          <div>
            <label htmlFor="cur-pwd" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Current Password
            </label>
            <input
              id="cur-pwd"
              type="password"
              autoComplete="current-password"
              value={passwords.currentPassword}
              onChange={(e) => setPasswords((p) => ({ ...p, currentPassword: e.target.value }))}
              required
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="new-pwd" className="block text-xs font-semibold text-slate-700 mb-1.5">
              New Password
            </label>
            <input
              id="new-pwd"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={passwords.newPassword}
              onChange={(e) => setPasswords((p) => ({ ...p, newPassword: e.target.value }))}
              required
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
          <div>
            <label htmlFor="conf-pwd" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Confirm New Password
            </label>
            <input
              id="conf-pwd"
              type="password"
              autoComplete="new-password"
              minLength={8}
              value={passwords.confirmPassword}
              onChange={(e) => setPasswords((p) => ({ ...p, confirmPassword: e.target.value }))}
              required
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        {passwords.newPassword ? <PasswordStrengthMeter password={passwords.newPassword} /> : null}

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={updatingPwd}
            className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
          >
            {updatingPwd ? 'Updating...' : 'Update Password'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default ProfileView;
