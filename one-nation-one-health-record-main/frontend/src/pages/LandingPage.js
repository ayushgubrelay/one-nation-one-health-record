import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import {
  FaHeartbeat,
  FaIdCard,
  FaUserShield,
  FaUsersCog,
  FaExchangeAlt,
  FaLock,
  FaLayerGroup,
  FaUserInjured,
  FaUserMd,
  FaPills,
  FaFlask,
  FaHospitalUser,
  FaArrowRight,
  FaCheckCircle,
  FaBars,
  FaTimes,
  FaShieldAlt,
} from 'react-icons/fa';
import { useAuth } from '../context/AuthContext';

const FEATURES = [
  {
    icon: FaLayerGroup,
    title: 'Unified Health Records',
    description:
      'Consolidate prescriptions, lab reports, immunizations, and clinical summaries into a single lifelong chronological timeline.',
    color: 'bg-primary-50 text-primary-600 border-primary-100',
  },
  {
    icon: FaIdCard,
    title: 'Seamless ABHA Integration',
    description:
      'Instant 14-digit Ayushman Bharat Health Account verification, ABHA address discovery, and federated care-context linking.',
    color: 'bg-abha-50 text-abha-600 border-abha-100',
  },
  {
    icon: FaUserShield,
    title: 'Consent-Driven Access',
    description:
      'Patients maintain absolute ownership over medical data with time-bound consent approvals, granular scopes, and one-click revocation.',
    color: 'bg-healthcare-50 text-healthcare-600 border-healthcare-100',
  },
  {
    icon: FaUsersCog,
    title: 'Multi-Role Ecosystem',
    description:
      'Purpose-built workflows connecting Patients, Doctors, Pharmacies, Diagnostic Laboratories, and Health Administrators.',
    color: 'bg-indigo-50 text-indigo-600 border-indigo-100',
  },
  {
    icon: FaExchangeAlt,
    title: 'HL7 FHIR R4 Interoperability',
    description:
      'Standards-compliant structured clinical documents ensure accurate machine-readable exchange across hospitals and clinics.',
    color: 'bg-cyan-50 text-cyan-700 border-cyan-100',
  },
  {
    icon: FaLock,
    title: 'Zero-Trust Security & Audit',
    description:
      'Every record view, prescription dispensation, and diagnostic upload is JWT-authenticated and permanently audit-logged.',
    color: 'bg-red-50 text-red-600 border-red-100',
  },
];

const STEPS = [
  {
    step: '01',
    title: 'Register or Link Your ABHA ID',
    description:
      'Sign up in seconds using your 14-digit ABHA number or email to activate your unified national health locker.',
    accent: 'border-primary-600 text-primary-600 bg-primary-50',
  },
  {
    step: '02',
    title: 'Connect Providers & Diagnostic Labs',
    description:
      'Visit any verified doctor, pharmacy, or NABL lab on the network. Records and FHIR reports link directly to your profile.',
    accent: 'border-healthcare-600 text-healthcare-600 bg-healthcare-50',
  },
  {
    step: '03',
    title: 'Approve Consent & Share Anywhere',
    description:
      'Grant time-limited access via ABHA OTP or consent artifact whenever seeking specialist care—revoke anytime.',
    accent: 'border-abha-600 text-abha-600 bg-abha-50',
  },
];

const STAKEHOLDERS = [
  {
    icon: FaUserInjured,
    role: 'Patients',
    tagline: 'Own your medical history',
    points: ['Lifelong digital records', 'Granular consent control', 'Instant tele/OPD booking'],
    badgeClass: 'bg-primary-50 text-primary-700',
  },
  {
    icon: FaUserMd,
    role: 'Doctors & Clinics',
    tagline: 'Informed clinical decisions',
    points: ['ABHA patient lookup', 'Consent-gated history', 'Digital Rx & lab orders'],
    badgeClass: 'bg-healthcare-50 text-healthcare-700',
  },
  {
    icon: FaPills,
    role: 'Pharmacies',
    tagline: 'Verified safe dispensing',
    points: ['E-Prescription validation', 'Live inventory & expiry', 'Batch dispense tracking'],
    badgeClass: 'bg-abha-50 text-abha-700',
  },
  {
    icon: FaFlask,
    role: 'Diagnostic Labs',
    tagline: 'Rapid FHIR reporting',
    points: ['Digital test queues', 'Structured parameter entry', 'Direct report publishing'],
    badgeClass: 'bg-indigo-50 text-indigo-700',
  },
  {
    icon: FaHospitalUser,
    role: 'Health Admins',
    tagline: 'Ecosystem governance',
    points: ['Provider verification', 'Immutable audit trails', 'Live network analytics'],
    badgeClass: 'bg-slate-100 text-slate-700',
  },
];

const LandingPage = () => {
  const { isAuthenticated, user } = useAuth();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="min-h-screen flex flex-col bg-white text-slate-900">
      {/* Header */}
      <header className="sticky top-0 z-30 border-b border-slate-200/80 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 sm:px-6 lg:px-8 h-16">
          <Link to="/" className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-600 text-white shadow-sm">
              <FaHeartbeat className="h-5 w-5" aria-hidden="true" />
            </div>
            <div>
              <span className="block text-base font-bold text-slate-900 leading-none">
                ABHA Health Platform
              </span>
              <span className="block text-[11px] font-medium text-primary-600 mt-0.5">
                One Nation, One Health Record
              </span>
            </div>
          </Link>

          <nav aria-label="Public navigation" className="hidden md:flex items-center gap-6 text-sm font-medium text-slate-600">
            <a href="#features" className="hover:text-primary-600 transition-colors">
              Features
            </a>
            <a href="#how-it-works" className="hover:text-primary-600 transition-colors">
              How It Works
            </a>
            <a href="#stakeholders" className="hover:text-primary-600 transition-colors">
              Stakeholders
            </a>
          </nav>

          <div className="hidden md:flex items-center gap-3">
            {isAuthenticated && user ? (
              <Link
                to={`/${user.role}`}
                className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 shadow-sm transition-colors"
              >
                Go to Dashboard
                <FaArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            ) : (
              <>
                <Link
                  to="/login"
                  className="rounded-xl border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                >
                  Sign In
                </Link>
                <Link
                  to="/register"
                  className="rounded-xl bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700 shadow-sm transition-colors"
                >
                  Register Now
                </Link>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle public menu"
            aria-expanded={mobileMenuOpen}
            className="md:hidden inline-flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-slate-100"
          >
            {mobileMenuOpen ? <FaTimes className="h-5 w-5" /> : <FaBars className="h-5 w-5" />}
          </button>
        </div>

        {mobileMenuOpen ? (
          <div className="md:hidden border-t border-slate-200 bg-white px-4 py-4 space-y-3">
            <a
              href="#features"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-1.5 text-sm font-medium text-slate-700"
            >
              Features
            </a>
            <a
              href="#how-it-works"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-1.5 text-sm font-medium text-slate-700"
            >
              How It Works
            </a>
            <a
              href="#stakeholders"
              onClick={() => setMobileMenuOpen(false)}
              className="block py-1.5 text-sm font-medium text-slate-700"
            >
              Stakeholders
            </a>
            <div className="pt-2 flex flex-col gap-2 border-t border-slate-100">
              <Link
                to="/login"
                className="w-full text-center rounded-xl border border-slate-300 py-2.5 text-sm font-semibold text-slate-700"
              >
                Sign In
              </Link>
              <Link
                to="/register"
                className="w-full text-center rounded-xl bg-primary-600 py-2.5 text-sm font-semibold text-white"
              >
                Register Now
              </Link>
            </div>
          </div>
        ) : null}
      </header>

      <main className="flex-1">
        {/* Hero Section */}
        <section className="relative overflow-hidden bg-gradient-to-br from-primary-800 via-primary-700 to-indigo-800 text-white">
          <div
            className="pointer-events-none absolute inset-0 opacity-10"
            style={{
              backgroundImage:
                'radial-gradient(circle at 20% 25%, #ffffff 1px, transparent 1px), radial-gradient(circle at 80% 70%, #ffffff 1px, transparent 1px)',
              backgroundSize: '36px 36px',
            }}
            aria-hidden="true"
          />

          <div className="relative mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-16 sm:py-24">
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-center">
              <div className="lg:col-span-7 space-y-6">
                <div className="inline-flex items-center gap-2 rounded-full bg-white/15 border border-white/20 px-4 py-1.5 text-xs font-semibold tracking-wide text-primary-100">
                  <FaShieldAlt className="h-3.5 w-3.5 text-abha-300" aria-hidden="true" />
                  <span>Powered by ABHA • Ayushman Bharat Digital Mission</span>
                </div>

                <h1 className="text-4xl sm:text-5xl lg:text-6xl font-extrabold tracking-tight leading-[1.1]">
                  One Nation, <span className="text-abha-300">One Health Record</span>
                </h1>

                <p className="text-base sm:text-lg font-medium text-primary-100">
                  Powered by ABHA — Unified, Consent-Driven &amp; Interoperable Healthcare Infrastructure
                </p>

                <p className="max-w-2xl text-sm sm:text-base text-primary-100/90 leading-relaxed">
                  Seamlessly connect citizens, physicians, pharmacies, and NABL diagnostic laboratories
                  on a single HL7 FHIR R4 compliant digital backbone. Carry your longitudinal medical
                  history everywhere while keeping 100% control over who accesses your health data.
                </p>

                <div className="flex flex-wrap items-center gap-4 pt-2">
                  <Link
                    to="/login?tab=abha"
                    className="inline-flex items-center gap-2.5 rounded-xl bg-abha-500 hover:bg-abha-600 px-6 py-3.5 text-sm font-bold text-white shadow-lg transition-all hover:-translate-y-0.5"
                  >
                    <FaIdCard className="h-4 w-4" aria-hidden="true" />
                    Login with ABHA
                  </Link>
                  <Link
                    to="/register"
                    className="inline-flex items-center gap-2.5 rounded-xl bg-white hover:bg-primary-50 px-6 py-3.5 text-sm font-bold text-primary-700 shadow-lg transition-all hover:-translate-y-0.5"
                  >
                    Register Now
                    <FaArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </Link>
                </div>

                <div className="flex flex-wrap items-center gap-x-6 gap-y-2 pt-3 text-xs font-medium text-primary-100">
                  <span className="inline-flex items-center gap-1.5">
                    <FaCheckCircle className="h-3.5 w-3.5 text-healthcare-300" aria-hidden="true" />
                    14-Digit ABHA Verification
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <FaCheckCircle className="h-3.5 w-3.5 text-healthcare-300" aria-hidden="true" />
                    Consent-First Privacy
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <FaCheckCircle className="h-3.5 w-3.5 text-healthcare-300" aria-hidden="true" />
                    HL7 FHIR R4 Native
                  </span>
                </div>
              </div>

              {/* Hero ABHA Digital Card Showcase */}
              <div className="lg:col-span-5">
                <div className="rounded-3xl bg-white/10 border border-white/20 p-5 sm:p-6 backdrop-blur-md shadow-2xl">
                  <div className="rounded-2xl bg-white text-slate-900 p-6 shadow-xl">
                    <div className="flex items-center justify-between border-b border-slate-100 pb-4">
                      <div className="flex items-center gap-2.5">
                        <div className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-600 text-white">
                          <FaIdCard className="h-4 w-4" aria-hidden="true" />
                        </div>
                        <div>
                          <p className="text-xs font-bold uppercase tracking-wider text-primary-600">
                            ABHA Digital Health ID
                          </p>
                          <p className="text-xs text-slate-500">National Health Authority</p>
                        </div>
                      </div>
                      <span className="rounded-full bg-healthcare-50 border border-healthcare-200 px-2.5 py-0.5 text-[11px] font-bold text-healthcare-700">
                        Verified
                      </span>
                    </div>

                    <div className="mt-5 space-y-3">
                      <div>
                        <p className="text-[11px] font-semibold uppercase text-slate-400">
                          ABHA Number
                        </p>
                        <p className="font-mono text-xl font-bold tracking-wider text-slate-900">
                          14-2839-4721-9053
                        </p>
                      </div>
                      <div className="grid grid-cols-2 gap-3 pt-1">
                        <div className="rounded-xl bg-slate-50 p-3">
                          <p className="text-[11px] text-slate-500">Linked Facilities</p>
                          <p className="mt-0.5 text-lg font-bold text-primary-600">12 Providers</p>
                        </div>
                        <div className="rounded-xl bg-slate-50 p-3">
                          <p className="text-[11px] text-slate-500">Active Consents</p>
                          <p className="mt-0.5 text-lg font-bold text-healthcare-600">3 Approved</p>
                        </div>
                      </div>
                    </div>

                    <div className="mt-5 flex items-center justify-between rounded-xl bg-abha-50 border border-abha-200 px-4 py-2.5 text-xs">
                      <span className="font-semibold text-abha-800">
                        Instant OTP Consent Exchange
                      </span>
                      <span className="font-mono font-bold text-abha-700">FHIR R4</span>
                    </div>
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* Features Section */}
        <section id="features" className="py-16 sm:py-24 bg-slate-50">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-bold uppercase tracking-widest text-primary-600">
                Platform Capabilities
              </span>
              <h2 className="mt-2 text-3xl sm:text-4xl font-bold text-slate-900">
                Built for Connected National Healthcare
              </h2>
              <p className="mt-3 text-base text-slate-600">
                Every clinical touchpoint unified under verifiable identity, explicit patient consent,
                and real-time interoperability.
              </p>
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {FEATURES.map((feat) => {
                const Icon = feat.icon;
                return (
                  <article
                    key={feat.title}
                    className="rounded-2xl border border-slate-200/80 bg-white p-6 shadow-card hover:shadow-card-hover transition-all duration-200 hover:-translate-y-0.5"
                  >
                    <div
                      className={`inline-flex h-12 w-12 items-center justify-center rounded-xl border ${feat.color}`}
                      aria-hidden="true"
                    >
                      <Icon className="h-5 w-5" />
                    </div>
                    <h3 className="mt-4 text-lg font-bold text-slate-900">{feat.title}</h3>
                    <p className="mt-2 text-sm text-slate-600 leading-relaxed">{feat.description}</p>
                  </article>
                );
              })}
            </div>
          </div>
        </section>

        {/* How It Works Section */}
        <section id="how-it-works" className="py-16 sm:py-24 bg-white">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="mx-auto max-w-2xl text-center">
              <span className="text-xs font-bold uppercase tracking-widest text-healthcare-600">
                Simple 3-Step Journey
              </span>
              <h2 className="mt-2 text-3xl sm:text-4xl font-bold text-slate-900">
                How ABHA Health Platform Works
              </h2>
            </div>

            <div className="mt-12 grid grid-cols-1 md:grid-cols-3 gap-8">
              {STEPS.map((item) => (
                <div
                  key={item.step}
                  className="relative rounded-2xl border border-slate-200 bg-slate-50/60 p-7"
                >
                  <span
                    className={`inline-flex h-12 w-12 items-center justify-center rounded-xl border-2 text-base font-extrabold ${item.accent}`}
                  >
                    {item.step}
                  </span>
                  <h3 className="mt-5 text-lg font-bold text-slate-900">{item.title}</h3>
                  <p className="mt-2 text-sm text-slate-600 leading-relaxed">{item.description}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Stakeholders Section */}
        <section id="stakeholders" className="py-16 sm:py-24 bg-slate-50 border-t border-slate-200/70">
          <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
            <div className="flex flex-col md:flex-row md:items-end justify-between gap-4">
              <div>
                <span className="text-xs font-bold uppercase tracking-widest text-abha-600">
                  Unified Ecosystem
                </span>
                <h2 className="mt-2 text-3xl sm:text-4xl font-bold text-slate-900">
                  Tailored Portals for Every Stakeholder
                </h2>
              </div>
              <Link
                to="/register"
                className="inline-flex items-center gap-2 text-sm font-bold text-primary-600 hover:text-primary-700"
              >
                Create an account for your role
                <FaArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </Link>
            </div>

            <div className="mt-10 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-5">
              {STAKEHOLDERS.map((st) => {
                const Icon = st.icon;
                return (
                  <div
                    key={st.role}
                    className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-card"
                  >
                    <div>
                      <div
                        className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ${st.badgeClass}`}
                        aria-hidden="true"
                      >
                        <Icon className="h-5 w-5" />
                      </div>
                      <h3 className="mt-4 text-base font-bold text-slate-900">{st.role}</h3>
                      <p className="text-xs font-medium text-slate-500">{st.tagline}</p>
                      <ul className="mt-4 space-y-2 text-xs text-slate-600">
                        {st.points.map((pt) => (
                          <li key={pt} className="flex items-start gap-2">
                            <FaCheckCircle
                              className="h-3.5 w-3.5 text-healthcare-600 shrink-0 mt-0.5"
                              aria-hidden="true"
                            />
                            <span>{pt}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>
      </main>

      {/* Footer */}
      <footer className="bg-slate-900 text-slate-300 border-t border-slate-800">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-12">
          <div className="grid grid-cols-1 md:grid-cols-4 gap-8">
            <div className="md:col-span-2">
              <div className="flex items-center gap-2.5 text-white">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary-600">
                  <FaHeartbeat className="h-5 w-5" aria-hidden="true" />
                </div>
                <span className="text-lg font-bold">ABHA Health Platform</span>
              </div>
              <p className="mt-3 max-w-md text-sm text-slate-400 leading-relaxed">
                One Nation, One Health Record — empowering seamless, consent-based digital health
                record exchange aligned with ABDM and HL7 FHIR R4 open standards.
              </p>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">Quick Links</h3>
              <ul className="mt-3 space-y-2 text-sm">
                <li>
                  <Link to="/login" className="hover:text-white transition-colors">
                    Portal Sign In
                  </Link>
                </li>
                <li>
                  <Link to="/login?tab=abha" className="hover:text-white transition-colors">
                    ABHA ID Login
                  </Link>
                </li>
                <li>
                  <Link to="/register" className="hover:text-white transition-colors">
                    Register Stakeholder
                  </Link>
                </li>
              </ul>
            </div>

            <div>
              <h3 className="text-xs font-bold uppercase tracking-wider text-white">Standards</h3>
              <ul className="mt-3 space-y-2 text-sm text-slate-400">
                <li>ABDM HIP / HIU Architecture</li>
                <li>HL7 FHIR R4 Clinical Bundles</li>
                <li>Consent Artifact ISO/IEC Privacy</li>
              </ul>
            </div>
          </div>

          <div className="mt-10 border-t border-slate-800 pt-6 flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-400">
            <p>&copy; {new Date().getFullYear()} ABHA Health Platform. All rights reserved.</p>
            <p>Digital Public Infrastructure for Healthcare</p>
          </div>
        </div>
      </footer>
    </div>
  );
};

export default LandingPage;
