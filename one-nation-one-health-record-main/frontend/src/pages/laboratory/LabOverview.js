import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaVials,
  FaFlask,
  FaCheckCircle,
  FaExclamationCircle,
  FaUpload,
  FaArrowRight,
  FaMicroscope,
} from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import { laboratoryAPI } from '../../services/api';
import {
  MOCK_LAB_REQUESTS,
  MOCK_LAB_REPORTS,
  formatDate,
  isDemoSession,
} from '../../utils/mockData';
import StatCard from '../../components/shared/StatCard';
import StatusBadge from '../../components/shared/StatusBadge';
import LoadingSpinner from '../../components/shared/LoadingSpinner';

const LabOverview = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [requests, setRequests] = useState([]);
  const [reports, setReports] = useState([]);
  const [stats, setStats] = useState({
    pendingTests: 0,
    inProgress: 0,
    completedReports: 0,
    urgentCases: 0,
  });

  useEffect(() => {
    const loadLabOverview = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setRequests(MOCK_LAB_REQUESTS);
          setReports(MOCK_LAB_REPORTS);
          setStats({
            pendingTests: MOCK_LAB_REQUESTS.filter((r) => r.status !== 'completed').length,
            inProgress: MOCK_LAB_REQUESTS.filter((r) => r.status === 'in_progress').length,
            completedReports: MOCK_LAB_REPORTS.filter((r) => r.status === 'completed').length,
            urgentCases: MOCK_LAB_REQUESTS.filter((r) => r.priority === 'Urgent' || r.priority === 'STAT').length,
          });
        } else {
          const [ovRes, reqRes, repRes] = await Promise.allSettled([
            laboratoryAPI.getOverview(),
            laboratoryAPI.getTestRequests(),
            laboratoryAPI.getReports(),
          ]);

          const ov = ovRes.status === 'fulfilled' ? ovRes.value?.data?.data || ovRes.value?.data : {};
          const reqList = reqRes.status === 'fulfilled' ? reqRes.value?.data?.data || reqRes.value?.data || [] : [];
          const repList = repRes.status === 'fulfilled' ? repRes.value?.data?.data || repRes.value?.data || [] : [];

          setRequests(Array.isArray(reqList) ? reqList : []);
          setReports(Array.isArray(repList) ? repList : []);
          setStats({
            pendingTests: ov?.pendingTests ?? (Array.isArray(reqList) ? reqList.filter((r) => r.status !== 'completed').length : 0),
            inProgress: ov?.inProgress ?? (Array.isArray(reqList) ? reqList.filter((r) => r.status === 'in_progress').length : 0),
            completedReports: ov?.completedReports ?? (Array.isArray(repList) ? repList.length : 0),
            urgentCases: ov?.urgentCases ?? 0,
          });
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to load laboratory dashboard.');
        }
      } finally {
        setLoading(false);
      }
    };

    loadLabOverview();
  }, []);

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <LoadingSpinner size="lg" text="Loading Diagnostic Lab Console..." />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-indigo-700 via-primary-700 to-primary-600 p-6 sm:p-8 text-white shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-indigo-100">
              <FaMicroscope className="h-3.5 w-3.5" aria-hidden="true" />
              <span>NABL Accreditation: {user?.nablId || user?.licenseNumber || 'Pending Accreditation'}</span>
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold">
              {user?.labName || user?.name || 'ABDM Diagnostic Center'}
            </h1>
            <p className="mt-1 text-sm text-indigo-100 max-w-2xl">
              Manage incoming physician test requisitions, track specimen workflow, and publish FHIR DiagnosticReports directly to ABHA lockers.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/laboratory/test-requests"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-indigo-700 hover:bg-indigo-50 shadow transition-colors"
            >
              View Test Queue
            </Link>
            <Link
              to="/laboratory/upload-results"
              className="inline-flex items-center gap-2 rounded-xl bg-healthcare-500 hover:bg-healthcare-600 px-4 py-2.5 text-sm font-bold text-white shadow transition-colors"
            >
              <FaUpload className="h-4 w-4" aria-hidden="true" />
              Upload Results
            </Link>
          </div>
        </div>
      </section>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          title="Pending Test Requests"
          value={stats.pendingTests}
          icon={<FaVials />}
          color="orange"
          subtitle="Awaiting completion"
        />
        <StatCard
          title="In Analysis"
          value={stats.inProgress}
          icon={<FaFlask />}
          color="indigo"
          subtitle="Samples under testing"
        />
        <StatCard
          title="Completed Reports"
          value={stats.completedReports}
          icon={<FaCheckCircle />}
          color="green"
          subtitle="Verified & ABDM pushed"
        />
        <StatCard
          title="Urgent / STAT Orders"
          value={stats.urgentCases}
          icon={<FaExclamationCircle />}
          color="red"
          subtitle="Priority clinical turnaround"
        />
      </div>

      {/* Main Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pending Test Queue */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Active Specimen Queue</h2>
              <p className="text-xs text-slate-500">Incoming orders awaiting processing or report entry</p>
            </div>
            <Link
              to="/laboratory/test-requests"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 hover:text-primary-700"
            >
              Manage Queue <FaArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {requests.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No pending lab test requisitions.</p>
          ) : (
            <ul className="space-y-3">
              {requests.slice(0, 4).map((req) => (
                <li
                  key={req.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 hover:border-primary-200 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{req.testName}</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Patient: {req.patientName} ({req.abhaId})
                      </p>
                      <p className="text-[11px] text-slate-500 mt-0.5">
                        Ordered by {req.orderedBy} &bull; {formatDate(req.requestedDate)}
                      </p>
                    </div>
                    <div className="flex flex-col items-end gap-1">
                      <StatusBadge status={req.status} />
                      <StatusBadge status={req.priority} />
                    </div>
                  </div>
                  <div className="mt-3 flex justify-end">
                    <Link
                      to={`/laboratory/upload-results/${req.id}`}
                      className="text-xs font-bold text-primary-600 hover:text-primary-700"
                    >
                      Enter &amp; Upload Results &rarr;
                    </Link>
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Recent Completions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Recent Completed Reports</h2>
              <p className="text-xs text-slate-500">Signed reports synchronized with citizen ABHA lockers</p>
            </div>
            <Link
              to="/laboratory/reports"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 hover:text-primary-700"
            >
              All Reports <FaArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {reports.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No published reports yet.</p>
          ) : (
            <ul className="space-y-3">
              {reports.slice(0, 4).map((rep) => (
                <li
                  key={rep.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 hover:border-primary-200 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">{rep.testName}</p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        {rep.patientName} &bull; {rep.category}
                      </p>
                    </div>
                    <StatusBadge status={rep.status} />
                  </div>
                  <p className="mt-2 text-xs text-slate-600 line-clamp-2">{rep.interpretation}</p>
                  <p className="mt-2 text-[11px] text-slate-400">
                    Report ID: <span className="font-mono">{rep.id}</span> &bull; {formatDate(rep.date)}
                  </p>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export default LabOverview;
