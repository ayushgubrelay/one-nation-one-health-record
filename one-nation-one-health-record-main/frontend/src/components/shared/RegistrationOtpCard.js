import React, { useState, useEffect } from 'react';
import { toast } from 'react-toastify';
import { FaShieldAlt, FaArrowRight, FaArrowLeft, FaMobileAlt } from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import { authAPI } from '../../services/api';
import { extractApiErrorMessage } from '../../utils/passwordPolicy';

/**
 * Shared 6-digit phone OTP verification card used by RegisterPage and LoginPage.
 */
const RegistrationOtpCard = ({
  email,
  phone,
  maskedPhone = '',
  smsDispatched = false,
  otpChannel = '',
  statusMessage = '',
  role,
  onBack,
  onVerified,
}) => {
  const { verifyRegistrationOtp } = useAuth();
  const [otp, setOtp] = useState('');
  const [deliveryInfo, setDeliveryInfo] = useState({
    maskedPhone: maskedPhone || phone || 'your registered mobile number',
    smsDispatched: Boolean(smsDispatched),
    otpChannel: otpChannel || '',
    statusMessage: statusMessage || '',
  });
  const [resendTimer, setResendTimer] = useState(30);
  const [verifying, setVerifying] = useState(false);
  const [resending, setResending] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [successMsg, setSuccessMsg] = useState('');

  useEffect(() => {
    setDeliveryInfo({
      maskedPhone: maskedPhone || phone || 'your registered mobile number',
      smsDispatched: Boolean(smsDispatched),
      otpChannel: otpChannel || '',
      statusMessage: statusMessage || '',
    });
    setResendTimer(30);
  }, [email, phone, maskedPhone, smsDispatched, otpChannel, statusMessage]);

  useEffect(() => {
    if (resendTimer <= 0) return undefined;
    const id = setInterval(() => {
      setResendTimer((prev) => (prev > 0 ? prev - 1 : 0));
    }, 1000);
    return () => clearInterval(id);
  }, [resendTimer]);

  const handleResendOtp = async () => {
    setErrorMsg('');
    setSuccessMsg('');
    setResending(true);
    try {
      const payload = email ? { email } : { phone };
      const res = await authAPI.resendRegistrationOtp(payload);
      const nextDispatched = Boolean(res?.data?.smsDispatched);
      const nextMasked = res?.data?.maskedPhone || deliveryInfo.maskedPhone;
      const nextChannel = res?.data?.otpChannel || deliveryInfo.otpChannel;
      const serverMsg = res?.data?.message || '';
      setDeliveryInfo({
        maskedPhone: nextMasked,
        smsDispatched: nextDispatched,
        otpChannel: nextChannel,
        statusMessage: serverMsg,
      });
      setResendTimer(30);
      const feedback = nextDispatched
        ? `A fresh 6-digit OTP has been sent to ${nextMasked} (expires in 5 minutes).`
        : serverMsg || `New OTP generated for ${nextMasked} in local development demo mode (valid for 5 minutes).`;
      setSuccessMsg(feedback);
      toast.success(feedback);
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Failed to resend verification OTP.');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setResending(false);
    }
  };

  const handleVerifySubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSuccessMsg('');

    const cleanOtp = otp.replace(/\D/g, '');
    if (cleanOtp.length !== 6) {
      setErrorMsg('Please enter the 6-digit SMS verification OTP.');
      return;
    }

    setVerifying(true);
    try {
      const { user } = await verifyRegistrationOtp({ email, phone, otp: cleanOtp });
      const isProvider = ['doctor', 'pharmacy', 'laboratory'].includes(user?.role || role);
      const verifiedFeedback = isProvider
        ? 'Mobile OTP verified! Your login is active; clinical features unlock once an Administrator approves your KYC.'
        : 'Mobile OTP verified! Your ABHA Health Platform account is now active.';
      setSuccessMsg(verifiedFeedback);
      toast.success(verifiedFeedback);
      if (onVerified) onVerified(user);
    } catch (err) {
      const msg = extractApiErrorMessage(err, 'Invalid or expired OTP.');
      setErrorMsg(msg);
      toast.error(msg);
    } finally {
      setVerifying(false);
    }
  };

  const isProviderRole = ['doctor', 'pharmacy', 'laboratory'].includes(role);

  return (
    <form onSubmit={handleVerifySubmit} noValidate className="space-y-5">
      <div className="rounded-xl border border-primary-200 bg-primary-50/70 p-4 flex items-start gap-3">
        <FaMobileAlt className="h-5 w-5 text-primary-600 mt-0.5 shrink-0" aria-hidden="true" />
        <div className="text-xs text-slate-700 space-y-1">
          <p className="font-bold text-slate-900">Mobile Phone OTP Verification</p>
          <p>
            Target mobile number:{' '}
            <span className="font-mono font-semibold text-primary-700">
              {deliveryInfo.maskedPhone}
            </span>
            {email ? (
              <>
                {' '}
                (account: <span className="font-semibold">{email}</span>)
              </>
            ) : null}
          </p>
          {isProviderRole ? (
            <p className="text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5 mt-1">
              Note: Phone OTP confirms your contact ownership. Clinical access still requires Administrator KYC verification.
            </p>
          ) : null}
        </div>
      </div>

      {errorMsg ? (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
        >
          {errorMsg}
        </div>
      ) : null}

      {successMsg ? (
        <div
          role="status"
          className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
        >
          {successMsg}
        </div>
      ) : null}

      {deliveryInfo.smsDispatched ? (
        <div className="rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs text-emerald-900 space-y-1">
          <p className="font-bold">
            SMS Dispatched via {deliveryInfo.otpChannel === 'fast2sms' ? 'Fast2SMS' : 'SMS Gateway'}
          </p>
          <p>
            A 6-digit verification OTP has been sent to{' '}
            <strong className="font-mono">{deliveryInfo.maskedPhone}</strong>. This code expires in{' '}
            <strong>5 minutes</strong>.
          </p>
        </div>
      ) : (
        <div className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900 space-y-1">
          <p className="font-bold">Local Development Demo Mode (Fast2SMS API Key Not Set)</p>
          <p>
            OTPs are never exposed in browser responses for security. To deliver real 6-digit SMS OTPs
            to mobile numbers, set <code className="font-mono font-semibold">FAST2SMS_API_KEY</code> in{' '}
            <code className="font-mono font-semibold">backend/.env</code>. In local development demo
            mode, check the backend server terminal for the generated 6-digit OTP (expires in 5 minutes).
          </p>
        </div>
      )}

      <div>
        <label htmlFor="reg-otp-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
          6-Digit SMS Verification Code <span aria-hidden="true">*</span>
        </label>
        <input
          id="reg-otp-input"
          name="otp"
          type="text"
          inputMode="numeric"
          autoComplete="one-time-code"
          pattern="\d{6}"
          maxLength={6}
          value={otp}
          onChange={(e) => setOtp(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="••••••"
          required
          className="w-full rounded-xl border border-slate-300 px-4 py-3 text-center font-mono text-xl font-bold tracking-[0.45em] text-slate-900 focus:border-primary-500"
        />
      </div>

      <button
        type="submit"
        disabled={verifying}
        className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-healthcare-600 hover:bg-healthcare-700 px-5 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50 transition-colors"
      >
        <FaShieldAlt className="h-4 w-4" aria-hidden="true" />
        {verifying ? 'Verifying OTP...' : 'Verify OTP & Activate Account'}
        <FaArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
      </button>

      <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-3 text-xs">
        {onBack ? (
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-1.5 font-semibold text-slate-600 hover:text-slate-900"
          >
            <FaArrowLeft className="h-3 w-3" aria-hidden="true" />
            Back
          </button>
        ) : (
          <span />
        )}

        {resendTimer > 0 ? (
          <span className="text-slate-500">Resend OTP available in {resendTimer}s</span>
        ) : (
          <button
            type="button"
            onClick={handleResendOtp}
            disabled={resending}
            className="font-bold text-primary-600 hover:underline disabled:opacity-50"
          >
            {resending ? 'Sending SMS OTP...' : 'Resend OTP to Mobile'}
          </button>
        )}
      </div>
    </form>
  );
};

export default RegistrationOtpCard;
