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
  PointElement,
  LineElement,
  Filler,
} from 'chart.js';
import { Line, Pie } from 'react-chartjs-2';
import {
  FaUsers,
  FaHospital,
  FaShieldAlt,
  FaFileMedicalAlt,
  FaArrowRight,
  FaUserShield,
  FaCog,
} from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import { adminAPI } from '../../services/api';
import {
  MOCK_ANALYTICS,
  MOCK_AUDIT_LOGS,
  MOCK_ADMIN_USERS,
  MOCK_INSTITUTIONS,
  formatDate,
  isDemoSession,
} from '../../utils/mockData';
import StatCard from '../../components/shared/StatCard';
import StatusBadge from '../../components/shared/StatusBadge';
import LoadingSpinner from '../../components/shared/LoadingSpinner';

ChartJS.register(
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  Filler
);

const EMPTY_ANALYTICS = {
  userDistribution: [],
  recordsTrend: [],
  consentStats: { granted: 0, pending: 0, denied: 0, revoked: 0 },
  activeUsersByDay: [],
};

const AdminOverview = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [analytics, setAnalytics] = useState(EMPTY_ANALYTICS);
  const [auditLogs, setAuditLogs] = useState([]);
  const [stats, setStats] = useState({
    totalUsers: 0,
    verifiedInstitutions: 0,
    pendingVerifications: 0,
    monthlyRecords: 0,
  });

  useEffect(() => {
    const loadAdminOverview = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          const totalUsers = MOCK_ANALYTICS.userDistribution.reduce((sum, u) => sum + u.count, 0);
          const pendingVer =
            MOCK_ADMIN_USERS.filter((u) => !u.verified).length +
            MOCK_INSTITUTIONS.filter((i) => !i.verified).length;
          setAnalytics(MOCK_ANALYTICS);
          setAuditLogs(MOCK_AUDIT_LOGS);
          setStats({
            totalUsers,
            verifiedInstitutions: MOCK_INSTITUTIONS.filter((i) => i.verified).length,
            pendingVerifications: pendingVer,
            monthlyRecords: 8910,
          });
        } else {
          const [ovRes, anRes, logRes] = await Promise.allSettled([
            adminAPI.getOverview(),
            adminAPI.getAnalytics(),
            adminAPI.getAuditLogs({ limit: 5 }),
          ]);

          const ov = ovRes.status === 'fulfilled' ? ovRes.value?.data?.data || ovRes.value?.data : {};
          const an = anRes.status === 'fulfilled' ? anRes.value?.data?.data || anRes.value?.data : EMPTY_ANALYTICS;
          const logs = logRes.status === 'fulfilled' ? logRes.value?.data?.data || logRes.value?.data || [] : [];

          setAnalytics(an || EMPTY_ANALYTICS);
          setAuditLogs(Array.isArray(logs) ? logs : []);
          setStats({
            totalUsers: ov?.totalUsers ?? 0,
            verifiedInstitutions: ov?.verifiedInstitutions ?? 0,
            pendingVerifications: ov?.pendingVerifications ?? 0,
            monthlyRecords: ov?.monthlyRecords ?? 0,
          });
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to load governance dashboard.');
        }
      } finally {
        setLoading(false);
      }
    };
    loadAdminOverview();
  }, []);

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <LoadingSpinner size="lg" text="Loading ABDM Governance Command..." />
      </div>
    );
  }

  const trend = analytics?.recordsTrend || [];
  const distribution = analytics?.userDistribution || [];

  const lineData = {
    labels: trend.map((t) => t.month),
    datasets: [
      {
        label: 'Health Records Shared',
        data: trend.map((t) => t.records),
        borderColor: '#2563eb',
        backgroundColor: 'rgba(37, 99, 235, 0.12)',
        fill: true,
        tension: 0.35,
      },
      {
        label: 'Consultations',
        data: trend.map((t) => t.consultations),
        borderColor: '#16a34a',
        backgroundColor: 'rgba(22, 163, 74, 0.08)',
        fill: true,
        tension: 0.35,
      },
    ],
  };

  const pieData = {
    labels: distribution.map((d) => d.role),
    datasets: [
      {
        data: distribution.map((d) => d.count),
        backgroundColor: ['#2563eb', '#16a34a', '#d97706', '#6366f1', '#7c3aed'],
        borderColor: '#ffffff',
        borderWidth: 2,
      },
    ],
  };

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-slate-900 via-primary-900 to-indigo-900 p-6 sm:p-8 text-white shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-primary-100">
              <FaUserShield className="h-3.5 w-3.5 text-abha-300" aria-hidden="true" />
              <span>{user?.department || 'National Digital Health Ecosystem Governance'}</span>
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold">
              Nodal Health Authority Overview
            </h1>
            <p className="mt-1 text-sm text-slate-200 max-w-2xl">
              Monitor HPR/HFR institutional verifications, consent compliance, FHIR record exchange volumes, and live security audit trails.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/admin/users"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-slate-900 hover:bg-slate-100 shadow transition-colors"
            >
              Verify Users
            </Link>
            <Link
              to="/admin/settings"
              className="inline-flex items-center gap-2 rounded-xl bg-primary-600 hover:bg-primary-500 px-4 py-2.5 text-sm font-bold text-white shadow transition-colors"
            >
              <FaCog className="h-4 w-4" aria-hidden="true" />
              ABDM Settings
            </Link>
          </div>
        </div>
      </section>

      {/* StatCards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          title="Registered Identities"
          value={stats.totalUsers.toLocaleString()}
          icon={<FaUsers />}
          color="blue"
          subtitle="Citizens, Doctors, Labs, Pharmacies"
        />
        <StatCard
          title="Verified Facilities"
          value={stats.verifiedInstitutions}
          icon={<FaHospital />}
          color="green"
          subtitle="Active HFR accredited nodes"
        />
        <StatCard
          title="Pending Verifications"
          value={stats.pendingVerifications}
          icon={<FaShieldAlt />}
          color="orange"
          subtitle="Users & facilities awaiting KYC"
        />
        <StatCard
          title="Monthly Health Records"
          value={stats.monthlyRecords.toLocaleString()}
          icon={<FaFileMedicalAlt />}
          color="indigo"
          subtitle="FHIR R4 bundles exchanged"
        />
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <div className="flex items-center justify-between mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">FHIR Record Exchange Trend</h2>
              <p className="text-xs text-slate-500">Monthly volumes across ABDM gateway</p>
            </div>
            <Link
              to="/admin/analytics"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 hover:text-primary-700"
            >
              Deep Analytics <FaArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>
          <div className="h-72">
            <Line
              data={lineData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } },
                scales: { y: { beginAtZero: true } },
              }}
            />
          </div>
        </div>

        <div className="lg:col-span-5 rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <h2 className="text-base font-bold text-slate-900">Stakeholder Distribution</h2>
          <p className="text-xs text-slate-500 mb-4">Verified ABHA platform accounts by role</p>
          <div className="h-72 flex items-center justify-center">
            <Pie
              data={pieData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } } },
              }}
            />
          </div>
        </div>
      </div>

      {/* Recent Audit Entries */}
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
        <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
          <div>
            <h2 className="text-base font-bold text-slate-900">Recent Governance Audit Trail</h2>
            <p className="text-xs text-slate-500">Immutable operational events recorded across portals</p>
          </div>
          <Link
            to="/admin/audit-logs"
            className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 hover:text-primary-700"
          >
            Full Audit Log <FaArrowRight className="h-3 w-3" aria-hidden="true" />
          </Link>
        </div>

        {auditLogs.length === 0 ? (
          <p className="py-8 text-center text-sm text-slate-500">No recent audit entries.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 text-slate-600 uppercase">
                <tr>
                  <th className="px-4 py-2.5">Audit ID</th>
                  <th className="px-4 py-2.5">Actor</th>
                  <th className="px-4 py-2.5">Action</th>
                  <th className="px-4 py-2.5">Target Resource</th>
                  <th className="px-4 py-2.5">Timestamp</th>
                  <th className="px-4 py-2.5">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {auditLogs.slice(0, 5).map((log) => (
                  <tr key={log.id} className="hover:bg-slate-50">
                    <td className="px-4 py-3 font-mono font-semibold text-slate-700">{log.id}</td>
                    <td className="px-4 py-3">
                      <span className="font-semibold text-slate-900">{log.user}</span>{' '}
                      <span className="capitalize text-slate-500">({log.role})</span>
                    </td>
                    <td className="px-4 py-3 font-mono text-primary-700">{log.action}</td>
                    <td className="px-4 py-3 text-slate-600">{log.resource}</td>
                    <td className="px-4 py-3 text-slate-500">
                      {formatDate(log.timestamp, 'dd MMM yyyy HH:mm')}
                    </td>
                    <td className="px-4 py-3">
                      <StatusBadge status={log.status} />
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
};

export default AdminOverview;
