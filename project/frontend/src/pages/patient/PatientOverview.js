import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  Chart as ChartJS,
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  BarElement,
} from 'chart.js';
import { Pie, Bar } from 'react-chartjs-2';
import {
  FaFileMedical,
  FaPrescriptionBottleAlt,
  FaCalendarCheck,
  FaUserShield,
  FaIdCard,
  FaArrowRight,
  FaClock,
  FaHospital,
} from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import { patientAPI } from '../../services/api';
import { MOCK_PATIENT_OVERVIEW, formatDate, isDemoSession } from '../../utils/mockData';
import StatCard from '../../components/shared/StatCard';
import StatusBadge from '../../components/shared/StatusBadge';
import LoadingSpinner from '../../components/shared/LoadingSpinner';

ChartJS.register(ArcElement, Tooltip, Legend, CategoryScale, LinearScale, BarElement);

const EMPTY_PATIENT_OVERVIEW = {
  stats: { totalRecords: 0, activePrescriptions: 0, upcomingAppointments: 0, pendingConsents: 0 },
  recordsByCategory: [],
  monthlyActivity: [],
  recentRecords: [],
  upcomingAppointments: [],
};

const PatientOverview = () => {
  const { user } = useAuth();
  const [overview, setOverview] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchOverview = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setOverview(MOCK_PATIENT_OVERVIEW);
        } else {
          const res = await patientAPI.getOverview();
          setOverview(res?.data?.data || res?.data || EMPTY_PATIENT_OVERVIEW);
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to load dashboard overview.');
        }
        setOverview(EMPTY_PATIENT_OVERVIEW);
      } finally {
        setLoading(false);
      }
    };

    fetchOverview();
  }, []);

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <LoadingSpinner size="lg" text="Loading your ABHA health summary..." />
      </div>
    );
  }

  const stats = overview?.stats || {};
  const categories = overview?.recordsByCategory || [];
  const monthly = overview?.monthlyActivity || [];
  const recentRecords = overview?.recentRecords || [];
  const upcomingAppointments = overview?.upcomingAppointments || [];

  const pieData = {
    labels: categories.length ? categories.map((c) => c.label) : ['No Records'],
    datasets: [
      {
        data: categories.length ? categories.map((c) => c.count) : [1],
        backgroundColor: ['#2563eb', '#16a34a', '#d97706', '#6366f1', '#0891b2'],
        borderColor: '#ffffff',
        borderWidth: 2,
      },
    ],
  };

  const barData = {
    labels: monthly.map((m) => m.month),
    datasets: [
      {
        label: 'Consultations',
        data: monthly.map((m) => m.visits),
        backgroundColor: '#2563eb',
        borderRadius: 6,
      },
      {
        label: 'Lab Tests',
        data: monthly.map((m) => m.labTests),
        backgroundColor: '#16a34a',
        borderRadius: 6,
      },
    ],
  };

  return (
    <div className="space-y-6">
      {/* Welcome Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-primary-700 via-primary-600 to-indigo-700 p-6 sm:p-8 text-white shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-primary-100">
              <FaIdCard className="h-3.5 w-3.5 text-abha-300" aria-hidden="true" />
              <span>ABHA ID: {user?.abhaId || 'Not Linked'}</span>
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold">
              Welcome back, {user?.name || 'Patient'}
            </h1>
            <p className="mt-1 text-sm text-primary-100 max-w-2xl">
              Your longitudinal health records, prescriptions, and consent permissions are synchronized
              across all ABDM-verified providers.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              to="/patient/appointments"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-primary-700 hover:bg-primary-50 shadow transition-colors"
            >
              Book Appointment
            </Link>
            <Link
              to="/patient/consent"
              className="inline-flex items-center gap-2 rounded-xl bg-abha-500 hover:bg-abha-600 px-4 py-2.5 text-sm font-bold text-white shadow transition-colors"
            >
              Manage Consents
            </Link>
          </div>
        </div>
      </section>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          title="Total Records"
          value={stats.totalRecords ?? 0}
          icon={<FaFileMedical />}
          color="blue"
          subtitle="FHIR R4 verified entries"
        />
        <StatCard
          title="Active Prescriptions"
          value={stats.activePrescriptions ?? 0}
          icon={<FaPrescriptionBottleAlt />}
          color="green"
          subtitle="Ready for pharmacy dispense"
        />
        <StatCard
          title="Upcoming Appointments"
          value={stats.upcomingAppointments ?? 0}
          icon={<FaCalendarCheck />}
          color="indigo"
          subtitle="OPD & Teleconsultation"
        />
        <StatCard
          title="Pending Consents"
          value={stats.pendingConsents ?? 0}
          icon={<FaUserShield />}
          color="orange"
          subtitle="Awaiting your approval"
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <h2 className="text-base font-bold text-slate-900">Records by Category</h2>
          <p className="text-xs text-slate-500 mb-4">Distribution across clinical document types</p>
          <div className="h-64 flex items-center justify-center">
            <Pie
              data={pieData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: {
                  legend: { position: 'bottom', labels: { boxWidth: 12, padding: 14 } },
                },
              }}
            />
          </div>
        </div>

        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <h2 className="text-base font-bold text-slate-900">Healthcare Activity (Last 6 Months)</h2>
          <p className="text-xs text-slate-500 mb-4">Monthly consultations and diagnostic tests</p>
          <div className="h-64">
            <Bar
              data={barData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                scales: {
                  y: { beginAtZero: true, ticks: { stepSize: 1 } },
                },
                plugins: {
                  legend: { position: 'bottom' },
                },
              }}
            />
          </div>
        </div>
      </div>

      {/* Recent Records & Upcoming Appointments */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Records */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Recent Health Records</h2>
              <p className="text-xs text-slate-500">Latest clinical encounters &amp; reports</p>
            </div>
            <Link
              to="/patient/medical-history"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 hover:text-primary-700"
            >
              View All <FaArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {recentRecords.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No recent records found.</p>
          ) : (
            <ul className="space-y-3">
              {recentRecords.map((rec) => (
                <li
                  key={rec.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 hover:border-primary-200 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{rec.title}</p>
                      <p className="mt-0.5 text-xs text-slate-600">
                        {rec.doctorName} &bull; {rec.facility}
                      </p>
                    </div>
                    <StatusBadge status={rec.type} />
                  </div>
                  <p className="mt-2 text-xs text-slate-600 line-clamp-2">{rec.summary}</p>
                  <p className="mt-2 text-[11px] font-medium text-slate-400">
                    Recorded on {formatDate(rec.date)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Upcoming Appointments */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Upcoming Appointments</h2>
              <p className="text-xs text-slate-500">Scheduled OPD and teleconsultations</p>
            </div>
            <Link
              to="/patient/appointments"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 hover:text-primary-700"
            >
              Manage <FaArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {upcomingAppointments.length === 0 ? (
            <div className="py-8 text-center">
              <p className="text-sm text-slate-500">No upcoming appointments scheduled.</p>
              <Link
                to="/patient/appointments"
                className="mt-3 inline-flex items-center gap-1.5 rounded-lg bg-primary-50 px-3.5 py-2 text-xs font-bold text-primary-700 hover:bg-primary-100"
              >
                Schedule a Visit
              </Link>
            </div>
          ) : (
            <ul className="space-y-3">
              {upcomingAppointments.map((apt) => (
                <li
                  key={apt.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 hover:border-primary-200 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{apt.doctorName}</p>
                      <p className="text-xs text-primary-700 font-medium">{apt.specialization}</p>
                    </div>
                    <StatusBadge status={apt.type} />
                  </div>
                  <div className="mt-3 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                    <span className="inline-flex items-center gap-1.5">
                      <FaClock className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {formatDate(apt.date)} at {apt.time}
                    </span>
                    <span className="inline-flex items-center gap-1.5">
                      <FaHospital className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                      {apt.hospital}
                    </span>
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

export default PatientOverview;
