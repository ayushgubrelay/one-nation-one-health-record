import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FaEye, FaDownload, FaFileMedicalAlt } from 'react-icons/fa';
import { laboratoryAPI, documentsAPI } from '../../services/api';
import {
  MOCK_LAB_REPORTS,
  formatDate,
  downloadBlobOrJson,
  isDemoSession,
} from '../../utils/mockData';
import DataTable from '../../components/shared/DataTable';
import StatusBadge from '../../components/shared/StatusBadge';
import Modal from '../../components/shared/Modal';

const LabReportsList = () => {
  const [reports, setReports] = useState([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedReport, setSelectedReport] = useState(null);

  useEffect(() => {
    const fetchReports = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setReports(MOCK_LAB_REPORTS);
        } else {
          const res = await laboratoryAPI.getReports();
          const list = res?.data?.data || res?.data || [];
          setReports(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to fetch lab reports.');
        }
      } finally {
        setLoading(false);
      }
    };
    fetchReports();
  }, []);

  const handleDownload = async (rep) => {
    try {
      if (!isDemoSession() && rep.reportUrl && String(rep.reportUrl).startsWith('/api/documents/')) {
        const docRes = await documentsAPI.downloadByUrl(rep.reportUrl);
        const blobUrl = URL.createObjectURL(docRes.data);
        const a = document.createElement('a');
        a.href = blobUrl;
        a.download = rep.reportUrl.split('/').pop() || `${rep.id}-report.pdf`;
        document.body.appendChild(a);
        a.click();
        a.remove();
        URL.revokeObjectURL(blobUrl);
        toast.success(`Downloaded attached report for ${rep.id}.`);
        return;
      }
      if (isDemoSession()) {
        downloadBlobOrJson(rep, `${rep.id}-${rep.testName.replace(/\s+/g, '_')}.json`, 'application/json');
      } else {
        const res = await laboratoryAPI.downloadReport(rep.id);
        const contentType = String(res.headers?.['content-type'] || 'application/json').toLowerCase();
        const isPdf = contentType.includes('application/pdf');
        downloadBlobOrJson(
          res.data,
          `${rep.id}-report.${isPdf ? 'pdf' : 'json'}`,
          isPdf ? 'application/pdf' : 'application/json'
        );
      }
      toast.success(`Downloaded ${rep.id}.`);
    } catch {
      downloadBlobOrJson(rep, `${rep.id}-summary.json`, 'application/json');
      toast.info('Downloaded structured report copy.');
    }
  };

  const filtered = reports.filter((r) => {
    const matchesCat =
      categoryFilter === 'all' || String(r.category).toLowerCase() === categoryFilter.toLowerCase();
    const matchesStat = statusFilter === 'all' || r.status === statusFilter;
    return matchesCat && matchesStat;
  });

  const columns = [
    {
      header: 'Report ID & Date',
      accessor: 'id',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-bold text-slate-900">{row.id}</p>
          <p className="text-[11px] text-slate-500">{formatDate(row.date)}</p>
        </div>
      ),
    },
    {
      header: 'Patient & ABHA',
      accessor: 'patientName',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.patientName}</p>
          <p className="text-xs font-mono text-slate-500">{row.abhaId}</p>
        </div>
      ),
    },
    {
      header: 'Test Name',
      accessor: 'testName',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.testName}</p>
          <p className="text-xs text-slate-500">Ordered by {row.orderedBy}</p>
        </div>
      ),
    },
    {
      header: 'Category',
      accessor: 'category',
      render: (row) => (
        <span className="rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
          {row.category}
        </span>
      ),
    },
    {
      header: 'Status',
      accessor: 'status',
      render: (row) => (
        <div className="flex items-center gap-1.5">
          <StatusBadge status={row.status} />
          {row.isAbnormal ? <StatusBadge status="abnormal" /> : null}
        </div>
      ),
    },
    {
      header: 'Actions',
      key: 'actions',
      sortable: false,
      render: (row) => (
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedReport(row)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FaEye className="h-3 w-3 text-primary-600" aria-hidden="true" />
            View
          </button>
          <button
            type="button"
            onClick={() => handleDownload(row)}
            className="inline-flex items-center gap-1 rounded-lg bg-primary-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-primary-700"
          >
            <FaDownload className="h-3 w-3" aria-hidden="true" />
            Export
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Published Diagnostic Reports</h1>
          <p className="mt-1 text-sm text-slate-600">
            Browse, inspect, and export generated laboratory reports shared with ABHA citizen lockers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="rep-cat-filter" className="visually-hidden">
              Filter by category
            </label>
            <select
              id="rep-cat-filter"
              value={categoryFilter}
              onChange={(e) => setCategoryFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value="all">All Categories</option>
              <option value="Biochemistry">Biochemistry</option>
              <option value="Hematology">Hematology</option>
              <option value="Pathology">Pathology</option>
              <option value="Microbiology">Microbiology</option>
            </select>
          </div>
          <div>
            <label htmlFor="rep-stat-filter" className="visually-hidden">
              Filter by status
            </label>
            <select
              id="rep-stat-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value="all">All Statuses</option>
              <option value="completed">Completed</option>
              <option value="in_progress">In Progress</option>
            </select>
          </div>
        </div>
      </div>

      <DataTable
        caption="Diagnostic laboratory reports repository"
        columns={columns}
        data={filtered}
        loading={loading}
        searchPlaceholder="Search by report ID, patient name, ABHA ID, or test..."
        emptyMessage="No diagnostic reports found"
        emptyIcon={<FaFileMedicalAlt className="h-6 w-6" aria-hidden="true" />}
      />

      {/* Detail Modal */}
      <Modal
        isOpen={Boolean(selectedReport)}
        onClose={() => setSelectedReport(null)}
        title={selectedReport?.testName || 'Diagnostic Report'}
        size="lg"
        actions={
          selectedReport
            ? [
                { label: 'Close', variant: 'secondary', onClick: () => setSelectedReport(null) },
                {
                  label: 'Download Report',
                  variant: 'primary',
                  onClick: () => handleDownload(selectedReport),
                },
              ]
            : []
        }
      >
        {selectedReport ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
              <div>
                <span className="text-slate-400">Patient:</span>{' '}
                <strong className="text-slate-900">{selectedReport.patientName}</strong>
              </div>
              <div>
                <span className="text-slate-400">ABHA ID:</span>{' '}
                <strong className="font-mono text-slate-900">{selectedReport.abhaId}</strong>
              </div>
              <div>
                <span className="text-slate-400">Ordered By:</span>{' '}
                <strong className="text-slate-900">{selectedReport.orderedBy}</strong>
              </div>
              <div>
                <span className="text-slate-400">Date:</span>{' '}
                <strong className="text-slate-900">{formatDate(selectedReport.date)}</strong>
              </div>
            </div>

            {selectedReport.parameters && selectedReport.parameters.length > 0 ? (
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full text-left text-xs">
                  <thead className="bg-slate-50 border-b border-slate-200 font-semibold text-slate-600">
                    <tr>
                      <th className="px-4 py-2.5">Analyte</th>
                      <th className="px-4 py-2.5">Result</th>
                      <th className="px-4 py-2.5">Reference Range</th>
                      <th className="px-4 py-2.5">Flag</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {selectedReport.parameters.map((param, idx) => (
                      <tr key={idx}>
                        <td className="px-4 py-2.5 font-semibold text-slate-900">{param.name}</td>
                        <td className="px-4 py-2.5 font-bold text-slate-900">
                          {param.value} {param.unit}
                        </td>
                        <td className="px-4 py-2.5 text-slate-500">{param.range}</td>
                        <td className="px-4 py-2.5">
                          <StatusBadge status={param.flag} />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <p className="text-xs text-slate-500 italic">Quantitative panel values are currently processing.</p>
            )}

            <div className="rounded-xl border border-slate-200 bg-white p-4">
              <p className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Pathologist Interpretation
              </p>
              <p className="text-sm text-slate-700">{selectedReport.interpretation}</p>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};

export default LabReportsList;
