import React, { useState, useEffect } from 'react';
import { Link, useNavigate, useLocation, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaHeartbeat,
  FaEnvelope,
  FaLock,
  FaEye,
  FaEyeSlash,
  FaIdCard,
  FaShieldAlt,
  FaArrowRight,
  FaUserInjured,
  FaUserMd,
  FaPills,
  FaFlask,
  FaUserShield,
} from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import { formatAbhaId } from '../../utils/mockData';
import { extractApiErrorMessage } from '../../utils/passwordPolicy';

const DEMO_ROLES = [
  { role: 'patient', label: 'Patient', icon: FaUserInjured },
  { role: 'doctor', label: 'Doctor', icon: FaUserMd },
  { role: 'pharmacy', label: 'Pharmacy', icon: FaPills },
  { role: 'laboratory', label: 'Lab', icon: FaFlask },
  { role: 'admin', label: 'Admin', icon: FaUserShield },
];

const LoginPage = () => {
  const [searchParams] = useSearchParams();
  const initialTab = searchParams.get('tab') === 'abha' ? 'abha' : 'email';

  const [activeTab, setActiveTab] = useState(initialTab);
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  // ABHA Login flow state
  const [abhaId, setAbhaId] = useState('');
  const [abhaPassword, setAbhaPassword] = useState('');
  const [showAbhaPassword, setShowAbhaPassword] = useState(false);

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const { login, abhaLogin, demoLogin, isAuthenticated, user } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    if (location.state?.prefillEmail) {
      setActiveTab('email');
      setEmail(location.state.prefillEmail);
      setPassword('');
    }
  }, [location.state]);

  useEffect(() => {
    if (isAuthenticated && user?.role) {
      const target = location.state?.from?.pathname || `/${user.role}`;
      navigate(target, { replace: true });
    }
  }, [isAuthenticated, user, navigate, location.state]);

  const redirectForUser = (loggedInUser) => {
    const role = loggedInUser?.role || 'patient';
    const target = location.state?.from?.pathname || `/${role}`;
    navigate(target, { replace: true });
  };

  const handleEmailLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    try {
      const { user: loggedInUser } = await login(email.trim(), password);
      toast.success(`Welcome back, ${loggedInUser.name}!`);
      redirectForUser(loggedInUser);
    } catch (err) {
      const message =
        err?.code === 'ERR_NETWORK'
          ? 'Backend server unreachable at localhost:5001. Use Quick Demo Access below to preview.'
          : extractApiErrorMessage(err, 'Invalid email or password.');
      setErrorMsg(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAbhaPasswordLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');

    const cleanAbha = abhaId.replace(/\D/g, '');
    if (cleanAbha.length !== 14) {
      setErrorMsg('Please enter a valid 14-digit ABHA number (e.g., 12-3456-7890-1234).');
      return;
    }
    if (!abhaPassword) {
      setErrorMsg('Please enter your account password.');
      return;
    }

    setSubmitting(true);
    try {
      const { user: loggedInUser } = await abhaLogin(formatAbhaId(cleanAbha), {
        password: abhaPassword,
      });
      toast.success(`Welcome back, ${loggedInUser.name}!`);
      redirectForUser(loggedInUser);
    } catch (err) {
      const message =
        err?.code === 'ERR_NETWORK'
          ? 'Backend server unreachable at localhost:5001. Use Quick Demo Access below to preview.'
          : extractApiErrorMessage(err, 'Invalid ABHA ID or password.');
      setErrorMsg(message);
      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDemoLogin = (role) => {
    const { user: demoUser } = demoLogin(role);
    toast.info(`Signed into ${role.toUpperCase()} interactive preview as ${demoUser.name}`);
    navigate(`/${role}`, { replace: true });
  };

  return (
    <div className="min-h-screen flex flex-col justify-center bg-gradient-to-br from-slate-50 via-primary-50/40 to-slate-100 py-10 px-4 sm:px-6 lg:px-8">
      <div className="mx-auto w-full max-w-md space-y-6">
        {/* Brand Header */}
        <div className="text-center">
          <Link to="/" className="inline-flex items-center gap-2.5 group">
            <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary-600 text-white shadow-md">
              <FaHeartbeat className="h-6 w-6" aria-hidden="true" />
            </div>
            <div className="text-left">
              <span className="block text-lg font-extrabold text-slate-900 leading-none">
                ABHA Health Platform
              </span>
              <span className="block text-xs font-medium text-primary-600 mt-0.5">
                One Nation, One Health Record
              </span>
            </div>
          </Link>
          <h1 className="mt-6 text-2xl font-bold text-slate-900">Sign in to Your Portal</h1>
          <p className="mt-1.5 text-sm text-slate-600">
            Access your unified medical records, prescriptions, or clinical workspace
          </p>
        </div>

        {/* Auth Card */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 sm:p-8 shadow-xl">
          {/* Two Tabs */}
          <div
            role="tablist"
            aria-label="Login method"
            className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 mb-6"
          >
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'email'}
              onClick={() => {
                setActiveTab('email');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs sm:text-sm font-semibold transition-all ${
                activeTab === 'email'
                  ? 'bg-white text-primary-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FaEnvelope className="h-3.5 w-3.5" aria-hidden="true" />
              Email / Password
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={activeTab === 'abha'}
              onClick={() => {
                setActiveTab('abha');
                setErrorMsg('');
              }}
              className={`flex items-center justify-center gap-2 rounded-lg py-2.5 text-xs sm:text-sm font-semibold transition-all ${
                activeTab === 'abha'
                  ? 'bg-white text-abha-700 shadow-sm'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              <FaIdCard className="h-3.5 w-3.5" aria-hidden="true" />
              ABHA Login
            </button>
          </div>

          {errorMsg ? (
            <div
              role="alert"
              className="mb-5 rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-700"
            >
              {errorMsg}
            </div>
          ) : null}

          {activeTab === 'email' ? (
            <form onSubmit={handleEmailLogin} className="space-y-4" noValidate>
              <div>
                <label htmlFor="login-email" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Email Address
                </label>
                <div className="relative">
                  <FaEnvelope
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="login-email"
                    name="email"
                    type="email"
                    autoComplete="email"
                    autoCapitalize="none"
                    spellCheck={false}
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="name@hospital.org"
                    className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <FaLock
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="login-password"
                    name="password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-300 pl-10 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-primary-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-pressed={showPassword}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700"
                  >
                    {showPassword ? <FaEyeSlash className="h-4 w-4" /> : <FaEye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-primary-600 hover:bg-primary-700 px-5 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50 transition-colors"
              >
                {submitting ? 'Signing In...' : 'Sign In'}
                <FaArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          ) : (
            <form onSubmit={handleAbhaPasswordLogin} className="space-y-4" noValidate>
              <div>
                <label htmlFor="abha-id-input" className="block text-xs font-semibold text-slate-700 mb-1">
                  14-Digit ABHA Number
                </label>
                <p id="abha-id-hint" className="text-xs text-slate-500 mb-1.5">
                  Format: XX-XXXX-XXXX-XXXX (Seeded Patient ABHA: <span className="font-mono font-semibold">12-3456-7890-1234</span>)
                </p>
                <div className="relative">
                  <FaIdCard
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-abha-600"
                    aria-hidden="true"
                  />
                  <input
                    id="abha-id-input"
                    name="abhaId"
                    type="text"
                    inputMode="numeric"
                    aria-describedby="abha-id-hint"
                    value={abhaId}
                    onChange={(e) => setAbhaId(formatAbhaId(e.target.value))}
                    placeholder="12-3456-7890-1234"
                    maxLength={17}
                    required
                    className="w-full rounded-xl border border-slate-300 pl-10 pr-4 py-2.5 text-sm font-mono tracking-wider text-slate-900 placeholder:text-slate-400 focus:border-abha-500"
                  />
                </div>
              </div>

              <div>
                <label htmlFor="abha-login-password" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Password
                </label>
                <div className="relative">
                  <FaLock
                    className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                    aria-hidden="true"
                  />
                  <input
                    id="abha-login-password"
                    name="abhaPassword"
                    type={showAbhaPassword ? 'text' : 'password'}
                    autoComplete="current-password"
                    required
                    value={abhaPassword}
                    onChange={(e) => setAbhaPassword(e.target.value)}
                    placeholder="Enter your password"
                    className="w-full rounded-xl border border-slate-300 pl-10 pr-11 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-abha-500"
                  />
                  <button
                    type="button"
                    onClick={() => setShowAbhaPassword((prev) => !prev)}
                    aria-pressed={showAbhaPassword}
                    aria-label={showAbhaPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-2 top-1/2 -translate-y-1/2 inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:text-slate-700"
                  >
                    {showAbhaPassword ? <FaEyeSlash className="h-4 w-4" /> : <FaEye className="h-4 w-4" />}
                  </button>
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-abha-600 hover:bg-abha-700 px-5 py-3 text-sm font-bold text-white shadow-sm disabled:opacity-50 transition-colors"
              >
                {submitting ? 'Signing In...' : 'Sign In with ABHA ID'}
                <FaArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </form>
          )}

          <p className="mt-6 text-center text-xs text-slate-600">
            New to ABHA Health Platform?{' '}
            <Link to="/register" className="font-bold text-primary-600 hover:underline">
              Create an account
            </Link>
          </p>
        </div>

        {/* Live Seeded Logins First, Offline Preview Secondary */}
        <div className="rounded-2xl border border-slate-200 bg-white/90 p-5 shadow-card space-y-4">
          <div>
            <div className="flex items-center gap-2 text-xs font-bold uppercase tracking-wider text-primary-700 mb-2">
              <FaShieldAlt className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
              <span>Live Database Accounts (1-Click Sign In)</span>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {[
                { label: 'Patient', email: 'patient@demo.com', pwd: 'Patient@123' },
                { label: 'Doctor', email: 'doctor@demo.com', pwd: 'Doctor@123' },
                { label: 'Pharmacy', email: 'pharmacy@demo.com', pwd: 'Pharmacy@123' },
                { label: 'Lab', email: 'lab@demo.com', pwd: 'Lab@1234' },
                { label: 'Admin', email: 'admin@abha.gov.in', pwd: 'Admin@123' },
              ].map((cred) => (
                <button
                  key={cred.email}
                  type="button"
                  disabled={submitting}
                  onClick={async () => {
                    setActiveTab('email');
                    setEmail(cred.email);
                    setPassword(cred.pwd);
                    setErrorMsg('');
                    setSubmitting(true);
                    try {
                      const { user: loggedInUser } = await login(cred.email, cred.pwd);
                      toast.success(`Welcome back, ${loggedInUser.name}!`);
                      redirectForUser(loggedInUser);
                    } catch (err) {
                      const message = extractApiErrorMessage(
                        err,
                        `Unable to sign in as ${cred.label}.`
                      );
                      setErrorMsg(message);
                      toast.error(message);
                    } finally {
                      setSubmitting(false);
                    }
                  }}
                  className="rounded-lg border border-primary-200 bg-primary-50/70 px-3 py-1.5 text-xs font-semibold text-primary-700 hover:bg-primary-100 disabled:opacity-50 transition-colors"
                >
                  {cred.label}
                </button>
              ))}
            </div>
            <p className="mt-2 text-[11px] text-slate-500">
              Live DB passwords: <code className="font-mono">Admin@123</code>,{' '}
              <code className="font-mono">Doctor@123</code>,{' '}
              <code className="font-mono">Patient@123</code>,{' '}
              <code className="font-mono">Pharmacy@123</code>,{' '}
              <code className="font-mono">Lab@1234</code>
            </p>
          </div>

          <div className="border-t border-slate-100 pt-3">
            <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
              Offline UI Preview Only (Static Mock Data — No Database)
            </p>
            <div className="grid grid-cols-5 gap-2">
              {DEMO_ROLES.map((item) => {
                const Icon = item.icon;
                return (
                  <button
                    key={item.role}
                    type="button"
                    onClick={() => handleDemoLogin(item.role)}
                    className="flex flex-col items-center justify-center gap-1 rounded-xl border border-slate-200 bg-slate-50 hover:border-slate-300 hover:bg-slate-100 py-2 px-1 text-[11px] font-semibold text-slate-600 transition-colors"
                  >
                    <Icon className="h-3.5 w-3.5" aria-hidden="true" />
                    <span>{item.label}</span>
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

export default LoginPage;
