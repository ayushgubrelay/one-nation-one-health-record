import React, { useEffect, useState } from 'react';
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
  BarElement,
  Filler,
} from 'chart.js';
import { Pie, Line, Bar } from 'react-chartjs-2';
import { adminAPI } from '../../services/api';
import { MOCK_ANALYTICS, isDemoSession } from '../../utils/mockData';
import LoadingSpinner from '../../components/shared/LoadingSpinner';

ChartJS.register(
  ArcElement,
  Tooltip,
  Legend,
  CategoryScale,
  LinearScale,
  PointElement,
  LineElement,
  BarElement,
  Filler
);

const EMPTY_ANALYTICS = {
  userDistribution: [],
  recordsTrend: [],
  consentStats: { granted: 0, pending: 0, denied: 0, revoked: 0 },
  activeUsersByDay: [],
};

const Analytics = () => {
  const [data, setData] = useState(EMPTY_ANALYTICS);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadAnalytics = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setData(MOCK_ANALYTICS);
        } else {
          const res = await adminAPI.getAnalytics();
          setData(res?.data?.data || res?.data || EMPTY_ANALYTICS);
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to load analytics metrics.');
        }
      } finally {
        setLoading(false);
      }
    };
    loadAnalytics();
  }, []);

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <LoadingSpinner size="lg" text="Aggregating ecosystem analytics..." />
      </div>
    );
  }

  const userDist = data?.userDistribution || [];
  const trend = data?.recordsTrend || [];
  const consents = data?.consentStats || { granted: 0, pending: 0, denied: 0, revoked: 0 };
  const activeDays = data?.activeUsersByDay || [];

  const userPieData = {
    labels: userDist.map((u) => u.role),
    datasets: [
      {
        data: userDist.map((u) => u.count),
        backgroundColor: ['#2563eb', '#16a34a', '#d97706', '#6366f1', '#7c3aed'],
        borderColor: '#ffffff',
        borderWidth: 2,
      },
    ],
  };

  const trendLineData = {
    labels: trend.map((t) => t.month),
    datasets: [
      {
        label: 'Total Records',
        data: trend.map((t) => t.records),
        borderColor: '#2563eb',
        backgroundColor: 'rgba(37, 99, 235, 0.14)',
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
      {
        label: 'Lab Reports',
        data: trend.map((t) => t.labReports),
        borderColor: '#d97706',
        backgroundColor: 'rgba(217, 119, 6, 0.06)',
        fill: false,
        tension: 0.35,
      },
    ],
  };

  const consentBarData = {
    labels: ['Granted', 'Pending', 'Denied', 'Revoked'],
    datasets: [
      {
        label: 'ABDM Consent Artifacts',
        data: [consents.granted, consents.pending, consents.denied, consents.revoked],
        backgroundColor: ['#16a34a', '#d97706', '#dc2626', '#64748b'],
        borderRadius: 8,
      },
    ],
  };

  const activeUsersBarData = {
    labels: activeDays.map((d) => d.day),
    datasets: [
      {
        label: 'Daily Active Users',
        data: activeDays.map((d) => d.active),
        backgroundColor: '#2563eb',
        borderRadius: 6,
      },
    ],
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Ecosystem Analytics &amp; Insights</h1>
        <p className="mt-1 text-sm text-slate-600">
          Visualize stakeholder adoption, FHIR health record velocity, consent governance, and daily platform engagement.
        </p>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* User Distribution Pie */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <h2 className="text-base font-bold text-slate-900">User Distribution by Role</h2>
          <p className="text-xs text-slate-500 mb-4">Registered ABHA citizens &amp; healthcare providers</p>
          <div className="h-72 flex items-center justify-center">
            <Pie
              data={userPieData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom', labels: { boxWidth: 12 } } },
              }}
            />
          </div>
        </section>

        {/* Records Trend Line */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <h2 className="text-base font-bold text-slate-900">Health Records Trend</h2>
          <p className="text-xs text-slate-500 mb-4">6-month FHIR record ingestion across clinical modules</p>
          <div className="h-72">
            <Line
              data={trendLineData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { position: 'bottom' } },
                scales: { y: { beginAtZero: true } },
              }}
            />
          </div>
        </section>

        {/* Consent Statistics Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <h2 className="text-base font-bold text-slate-900">Consent Artifacts Lifecycle</h2>
          <p className="text-xs text-slate-500 mb-4">Distribution across Granted, Pending, Denied &amp; Revoked states</p>
          <div className="h-72">
            <Bar
              data={consentBarData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { y: { beginAtZero: true } },
              }}
            />
          </div>
        </section>

        {/* Active Users Bar */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <h2 className="text-base font-bold text-slate-900">Weekly Active Users</h2>
          <p className="text-xs text-slate-500 mb-4">Authenticated sessions per day across all portals</p>
          <div className="h-72">
            <Bar
              data={activeUsersBarData}
              options={{
                responsive: true,
                maintainAspectRatio: false,
                plugins: { legend: { display: false } },
                scales: { y: { beginAtZero: true } },
              }}
            />
          </div>
        </section>
      </div>
    </div>
  );
};

export default Analytics;
