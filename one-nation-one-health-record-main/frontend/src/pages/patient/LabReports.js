import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import { FaFlask, FaSearch, FaEye, FaDownload, FaExclamationTriangle } from 'react-icons/fa';
import { patientAPI, documentsAPI } from '../../services/api';
import {
  MOCK_LAB_REPORTS,
  downloadBlobOrJson,
  formatDate,
  isDemoSession,
} from '../../utils/mockData';
import LoadingSpinner from '../../components/shared/LoadingSpinner';
import StatusBadge from '../../components/shared/StatusBadge';
import Modal from '../../components/shared/Modal';

const CATEGORIES = ['All', 'Biochemistry', 'Hematology', 'Pathology', 'Microbiology', 'Radiology'];
const STATUSES = ['All', 'Completed', 'In Progress', 'Pending'];

const LabReports = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [category, setCategory] = useState('All');
  const [status, setStatus] = useState('All');
  const [search, setSearch] = useState('');
  const [activeReport, setActiveReport] = useState(null);

  useEffect(() => {
    const loadReports = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setReports(MOCK_LAB_REPORTS.filter((r) => r.patientId === 'pat-101'));
        } else {
          const res = await patientAPI.getLabReports();
          const list = res?.data?.data || res?.data?.reports || res?.data || [];
          setReports(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        toast.error(err?.response?.data?.message || 'Failed to load lab reports.');
        setReports([]);
      } finally {
        setLoading(false);
      }
    };
    loadReports();
  }, []);

  const filteredReports = useMemo(() => {
    return reports.filter((rep) => {
      const catOk =
        category === 'All' ||
        String(rep.category || '').toLowerCase() === category.toLowerCase();
      const normalizedStatus = String(rep.status || '').replace('_', ' ').toLowerCase();
      const statusOk =
        status === 'All' || normalizedStatus === status.toLowerCase();
      const q = search.trim().toLowerCase();
      const searchOk =
        !q ||
        String(rep.testName || '').toLowerCase().includes(q) ||
        String(rep.labName || '').toLowerCase().includes(q) ||
        String(rep.orderedBy || '').toLowerCase().includes(q) ||
        String(rep.id || '').toLowerCase().includes(q);
      return catOk && statusOk && searchOk;
    });
  }, [reports, category, status, search]);

  const handleDownload = async (report) => {
    try {
      if (!isDemoSession() && report.reportUrl && String(report.reportUrl).startsWith('/api/documents/')) {
        const docRes = await documentsAPI.downloadByUrl(report.reportUrl);
        const blobUrl = URL.createObjectURL(docRes.data);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = report.reportUrl.split('/').pop() || `${report.id}-report.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(blobUrl);
        toast.success(`Downloaded lab attachment for ${report.id}`);
        return;
      }
      if (!isDemoSession()) {
        const res = await patientAPI.downloadLabReport(report.id);
        downloadBlobOrJson(res.data, `${report.id}-diagnostic-report.json`, 'application/json');
      } else {
        downloadBlobOrJson(report, `${report.id}-diagnostic-report.json`, 'application/json');
      }
      toast.success(`Downloaded lab report ${report.id}`);
    } catch {
      downloadBlobOrJson(report, `${report.id}-diagnostic-report.json`, 'application/json');
    }
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Laboratory &amp; Diagnostic Reports</h1>
        <p className="mt-1 text-sm text-slate-600">
          Review NABL-accredited diagnostic results, reference ranges, and clinical interpretations.
        </p>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card grid grid-cols-1 md:grid-cols-12 gap-3">
        <div className="md:col-span-5 relative">
          <FaSearch
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search test name, lab, or doctor..."
            aria-label="Search lab reports"
            className="w-full rounded-xl border border-slate-300 pl-9 pr-3.5 py-2 text-sm"
          />
        </div>

        <div className="md:col-span-4">
          <select
            value={category}
            onChange={(e) => setCategory(e.target.value)}
            aria-label="Filter by category"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          >
            {CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                Category: {cat}
              </option>
            ))}
          </select>
        </div>

        <div className="md:col-span-3">
          <select
            value={status}
            onChange={(e) => setStatus(e.target.value)}
            aria-label="Filter by status"
            className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm"
          >
            {STATUSES.map((st) => (
              <option key={st} value={st}>
                Status: {st}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Reports List */}
      {loading ? (
        <div className="py-16 flex justify-center">
          <LoadingSpinner size="lg" text="Loading diagnostic reports..." />
        </div>
      ) : filteredReports.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
          <FaFlask className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
          <h2 className="mt-3 text-base font-bold text-slate-900">No lab reports found</h2>
          <p className="mt-1 text-sm text-slate-500">Try adjusting your category or status filter.</p>
        </div>
      ) : (
        <div className="space-y-4">
          {filteredReports.map((rep) => (
            <article
              key={rep.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-card hover:shadow-card-hover transition-all"
            >
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-bold text-primary-600">{rep.id}</span>
                    <StatusBadge status={rep.status} />
                    <span className="rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700">
                      {rep.category}
                    </span>
                    {rep.isAbnormal ? (
                      <span className="inline-flex items-center gap-1 rounded-full bg-red-50 border border-red-200 px-2.5 py-0.5 text-[11px] font-bold text-red-700">
                        <FaExclamationTriangle className="h-3 w-3" aria-hidden="true" />
                        Attention Required
                      </span>
                    ) : null}
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-slate-900">{rep.testName}</h2>
                  <p className="mt-1 text-xs text-slate-600">
                    {rep.labName} &bull; Ordered by {rep.orderedBy} &bull; {formatDate(rep.date)}
                  </p>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setActiveReport(rep)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-700"
                  >
                    <FaEye className="h-3.5 w-3.5" aria-hidden="true" />
                    View Report
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(rep)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FaDownload className="h-3.5 w-3.5" aria-hidden="true" />
                    Download
                  </button>
                </div>
              </div>

              {rep.interpretation ? (
                <p className="mt-3 rounded-xl bg-slate-50 px-4 py-2.5 text-xs text-slate-700 border border-slate-100">
                  <strong className="text-slate-900">Interpretation:</strong> {rep.interpretation}
                </p>
              ) : null}
            </article>
          ))}
        </div>
      )}

      {/* Report Detail Modal */}
      <Modal
        isOpen={Boolean(activeReport)}
        onClose={() => setActiveReport(null)}
        title={activeReport?.testName || 'Lab Report Details'}
        size="lg"
        actions={
          activeReport
            ? [
                {
                  label: 'Download Report',
                  variant: 'primary',
                  onClick: () => handleDownload(activeReport),
                },
                { label: 'Close', variant: 'secondary', onClick: () => setActiveReport(null) },
              ]
            : []
        }
      >
        {activeReport ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-200 text-xs">
              <div>
                <p className="text-slate-400 font-semibold uppercase">Report ID</p>
                <p className="mt-0.5 font-mono font-bold text-slate-900">{activeReport.id}</p>
              </div>
              <div>
                <p className="text-slate-400 font-semibold uppercase">Diagnostic Lab</p>
                <p className="mt-0.5 font-semibold text-slate-900">{activeReport.labName}</p>
              </div>
              <div>
                <p className="text-slate-400 font-semibold uppercase">Report Date</p>
                <p className="mt-0.5 font-semibold text-slate-900">{formatDate(activeReport.date)}</p>
              </div>
            </div>

            {activeReport.parameters && activeReport.parameters.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                    <tr>
                      <th scope="col" className="px-4 py-3 font-semibold">Parameter</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Observed Value</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Reference Range</th>
                      <th scope="col" className="px-4 py-3 font-semibold">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {activeReport.parameters.map((param, i) => (
                      <tr key={i}>
                        <td className="px-4 py-3 font-semibold text-slate-900">{param.name}</td>
                        <td className="px-4 py-3 font-mono font-bold text-slate-900">
                          {param.value} {param.unit}
                        </td>
                        <td className="px-4 py-3 text-slate-600">{param.range}</td>
                        <td className="px-4 py-3">
                          <StatusBadge status={param.flag || 'normal'} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-sm text-slate-500 py-4 text-center">
                Detailed parameter breakdown is currently processing.
              </p>
            )}

            {activeReport.interpretation ? (
              <div className="rounded-xl border border-primary-100 bg-primary-50/50 p-4 text-xs text-slate-700">
                <p className="font-bold text-primary-900 mb-1">Pathologist Interpretation</p>
                <p>{activeReport.interpretation}</p>
              </div>
            ) : null}
          </div>
        ) : null}
      </Modal>
    </div>
  );
};

export default LabReports;
