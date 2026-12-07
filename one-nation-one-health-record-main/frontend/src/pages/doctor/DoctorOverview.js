import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaCalendarDay,
  FaUsers,
  FaUserShield,
  FaNotesMedical,
  FaSearch,
  FaPlusCircle,
  FaArrowRight,
  FaClock,
  FaStethoscope,
  FaFolderOpen,
} from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import { doctorAPI, consentAPI } from '../../services/api';
import {
  MOCK_DOCTOR_APPOINTMENTS,
  MOCK_DOCTOR_PATIENTS,
  MOCK_CONSENTS,
  formatDate,
  isDemoSession,
} from '../../utils/mockData';
import StatCard from '../../components/shared/StatCard';
import StatusBadge from '../../components/shared/StatusBadge';
import LoadingSpinner from '../../components/shared/LoadingSpinner';

const DoctorOverview = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [stats, setStats] = useState({
    todayAppointments: 0,
    authorizedPatients: 0,
    pendingConsents: 0,
    totalConsultations: 0,
  });
  const [todayAppointments, setTodayAppointments] = useState([]);
  const [recentPatients, setRecentPatients] = useState([]);

  useEffect(() => {
    const fetchDoctorOverview = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          const todayApts = MOCK_DOCTOR_APPOINTMENTS.filter((a) => a.bucket === 'today');
          const pendingReq = MOCK_CONSENTS.filter((c) => c.status === 'pending').length;
          setStats({
            todayAppointments: todayApts.length,
            authorizedPatients: MOCK_DOCTOR_PATIENTS.filter((p) => p.consentStatus === 'granted').length,
            pendingConsents: pendingReq,
            totalConsultations: 148,
          });
          setTodayAppointments(todayApts);
          setRecentPatients(MOCK_DOCTOR_PATIENTS.slice(0, 4));
        } else {
          const [ovRes, aptRes, patRes, cnsRes] = await Promise.allSettled([
            doctorAPI.getOverview(),
            doctorAPI.getAppointments({ bucket: 'today' }),
            doctorAPI.getAuthorizedPatients(),
            consentAPI.getDoctorConsentRequests(),
          ]);

          const ovData = ovRes.status === 'fulfilled' ? ovRes.value?.data?.data || ovRes.value?.data : {};
          const aptList =
            aptRes.status === 'fulfilled'
              ? aptRes.value?.data?.data || aptRes.value?.data || []
              : [];
          const patList =
            patRes.status === 'fulfilled'
              ? patRes.value?.data?.data || patRes.value?.data || []
              : [];
          const cnsList =
            cnsRes.status === 'fulfilled'
              ? cnsRes.value?.data?.data || cnsRes.value?.data || []
              : [];

          setStats({
            todayAppointments: ovData?.todayAppointments ?? (Array.isArray(aptList) ? aptList.length : 0),
            authorizedPatients: ovData?.authorizedPatients ?? (Array.isArray(patList) ? patList.length : 0),
            pendingConsents:
              ovData?.pendingConsents ??
              (Array.isArray(cnsList) ? cnsList.filter((c) => c.status === 'pending').length : 0),
            totalConsultations: ovData?.totalConsultations ?? 0,
          });
          setTodayAppointments(Array.isArray(aptList) ? aptList.slice(0, 5) : []);
          setRecentPatients(Array.isArray(patList) ? patList.slice(0, 5) : []);
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to load doctor dashboard.');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchDoctorOverview();
  }, []);

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <LoadingSpinner size="lg" text="Loading Clinical Workstation..." />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Header Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-primary-700 via-primary-600 to-healthcare-700 p-6 sm:p-8 text-white shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-primary-100">
              <FaStethoscope className="h-3.5 w-3.5 text-healthcare-300" aria-hidden="true" />
              <span>HPR ID: {user?.registrationNumber || 'Pending Verification'}</span>
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold">
              Welcome, {user?.name || 'Doctor'}
            </h1>
            <p className="mt-1 text-sm text-primary-100 max-w-2xl">
              {user?.specialization || 'Clinical Consultation & ABDM Practitioner Portal'} &bull;{' '}
              {user?.hospital || user?.institutionName || 'ABDM Participating Health Facility'}
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to="/doctor/patients"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-primary-700 hover:bg-primary-50 shadow transition-colors"
            >
              <FaSearch className="h-4 w-4" aria-hidden="true" />
              Search ABHA Patient
            </Link>
            <Link
              to="/doctor/add-diagnosis"
              className="inline-flex items-center gap-2 rounded-xl bg-healthcare-500 hover:bg-healthcare-600 px-4 py-2.5 text-sm font-bold text-white shadow transition-colors"
            >
              <FaPlusCircle className="h-4 w-4" aria-hidden="true" />
              New Diagnosis &amp; Rx
            </Link>
          </div>
        </div>
      </section>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          title="Today's Appointments"
          value={stats.todayAppointments}
          icon={<FaCalendarDay />}
          color="blue"
          subtitle="Scheduled OPD & televisits"
        />
        <StatCard
          title="Consented Patients"
          value={stats.authorizedPatients}
          icon={<FaUsers />}
          color="green"
          subtitle="Active ABDM record access"
        />
        <StatCard
          title="Pending Consents"
          value={stats.pendingConsents}
          icon={<FaUserShield />}
          color="orange"
          subtitle="Awaiting patient approval"
        />
        <StatCard
          title="Consultations Logged"
          value={stats.totalConsultations}
          icon={<FaNotesMedical />}
          color="indigo"
          subtitle="Signed FHIR clinical notes"
        />
      </div>

      {/* Quick Actions Bar */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <Link
          to="/doctor/patients"
          className="group rounded-xl border border-slate-200 bg-white p-4 shadow-card hover:shadow-card-hover hover:border-primary-300 transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-primary-50 text-primary-600">
              <FaSearch className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-900">Find Patient via ABHA</p>
              <p className="text-xs text-slate-500">Search &amp; request record consent</p>
            </div>
          </div>
          <FaArrowRight className="h-4 w-4 text-slate-400 group-hover:text-primary-600 transition-colors" aria-hidden="true" />
        </Link>

        <Link
          to="/doctor/add-diagnosis"
          className="group rounded-xl border border-slate-200 bg-white p-4 shadow-card hover:shadow-card-hover hover:border-healthcare-300 transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-healthcare-50 text-healthcare-600">
              <FaNotesMedical className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-900">Add Diagnosis &amp; e-Rx</p>
              <p className="text-xs text-slate-500">Write clinical note &amp; lab orders</p>
            </div>
          </div>
          <FaArrowRight className="h-4 w-4 text-slate-400 group-hover:text-healthcare-600 transition-colors" aria-hidden="true" />
        </Link>

        <Link
          to="/doctor/consent-requests"
          className="group rounded-xl border border-slate-200 bg-white p-4 shadow-card hover:shadow-card-hover hover:border-abha-300 transition-all flex items-center justify-between"
        >
          <div className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-lg bg-abha-50 text-abha-600">
              <FaUserShield className="h-4 w-4" aria-hidden="true" />
            </span>
            <div>
              <p className="text-sm font-bold text-slate-900">Consent Trackers</p>
              <p className="text-xs text-slate-500">Monitor granted HIU artifacts</p>
            </div>
          </div>
          <FaArrowRight className="h-4 w-4 text-slate-400 group-hover:text-abha-600 transition-colors" aria-hidden="true" />
        </Link>
      </div>

      {/* Main Content Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Today's Appointments */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Today&apos;s Consultation Queue</h2>
              <p className="text-xs text-slate-500">Scheduled patient visits for today</p>
            </div>
            <Link
              to="/doctor/appointments"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 hover:text-primary-700"
            >
              Full Schedule <FaArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {todayAppointments.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No appointments scheduled for today.</p>
          ) : (
            <ul className="space-y-3">
              {todayAppointments.map((apt) => (
                <li
                  key={apt.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 hover:border-primary-200 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{apt.patientName}</p>
                      <p className="text-xs font-mono text-slate-500">ABHA: {apt.abhaId}</p>
                    </div>
                    <StatusBadge status={apt.type} />
                  </div>
                  <p className="mt-2 text-xs text-slate-600">{apt.reason}</p>
                  <div className="mt-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="inline-flex items-center gap-1.5 font-medium text-slate-600">
                      <FaClock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {apt.time}
                    </span>
                    <div className="flex items-center gap-2">
                      <Link
                        to={`/doctor/patient-records/${apt.patientId}`}
                        className="font-semibold text-primary-600 hover:text-primary-700"
                      >
                        View Records
                      </Link>
                      <span className="text-slate-300">|</span>
                      <Link
                        to="/doctor/add-diagnosis"
                        className="font-semibold text-healthcare-600 hover:text-healthcare-700"
                      >
                        Diagnose
                      </Link>
                    </div>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Patients */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Recent Patients Directory</h2>
              <p className="text-xs text-slate-500">Consent status &amp; longitudinal history access</p>
            </div>
            <Link
              to="/doctor/patients"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 hover:text-primary-700"
            >
              Search All <FaArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {recentPatients.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No recent patients available.</p>
          ) : (
            <ul className="space-y-3">
              {recentPatients.map((pat) => (
                <li
                  key={pat.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-slate-100 bg-slate-50/70 p-4 hover:border-primary-200 transition-colors"
                >
                  <div>
                    <div className="flex items-center gap-2">
                      <p className="text-sm font-bold text-slate-900">{pat.name}</p>
                      <span className="rounded bg-slate-200/70 px-1.5 py-0.5 text-[11px] font-semibold text-slate-700">
                        {pat.age}y &bull; {pat.gender} &bull; {pat.bloodGroup}
                      </span>
                    </div>
                    <p className="mt-1 text-xs font-mono text-slate-500">ABHA: {pat.abhaId}</p>
                    <p className="mt-0.5 text-[11px] text-slate-500">
                      Last Visit: {pat.lastVisit && pat.lastVisit !== '—' ? formatDate(pat.lastVisit) : 'New Inquiry'}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    <StatusBadge
                      status={pat.consentStatus === 'none' ? 'pending' : pat.consentStatus}
                      label={pat.consentStatus === 'none' ? 'No Consent' : undefined}
                    />
                    {pat.consentStatus === 'granted' ? (
                      <Link
                        to={`/doctor/patient-records/${pat.id}`}
                        className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-primary-700 transition-colors"
                      >
                        <FaFolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        Records
                      </Link>
                    ) : null}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export default DoctorOverview;
