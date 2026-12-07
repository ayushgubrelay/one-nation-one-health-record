import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FaClipboardList, FaDownload } from 'react-icons/fa';
import { adminAPI } from '../../services/api';
import {
  MOCK_AUDIT_LOGS,
  formatDate,
  downloadBlobOrJson,
  isDemoSession,
} from '../../utils/mockData';
import DataTable from '../../components/shared/DataTable';
import StatusBadge from '../../components/shared/StatusBadge';

const AuditLogs = () => {
  const [logs, setLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [actionFilter, setActionFilter] = useState('all');
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');

  useEffect(() => {
    const loadLogs = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setLogs(MOCK_AUDIT_LOGS);
        } else {
          const res = await adminAPI.getAuditLogs();
          const list = res?.data?.data || res?.data || [];
          setLogs(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to load security audit logs.');
        }
      } finally {
        setLoading(false);
      }
    };
    loadLogs();
  }, []);

  const filteredLogs = logs.filter((log) => {
    const matchesAction = actionFilter === 'all' || log.action === actionFilter;
    const logDay = String(log.timestamp || '').slice(0, 10);
    const matchesStart = !startDate || logDay >= startDate;
    const matchesEnd = !endDate || logDay <= endDate;
    return matchesAction && matchesStart && matchesEnd;
  });

  const handleExport = async () => {
    try {
      if (!isDemoSession()) {
        const res = await adminAPI.exportAuditLogs({
          action: actionFilter !== 'all' ? actionFilter : undefined,
          startDate: startDate || undefined,
          endDate: endDate || undefined,
        });
        downloadBlobOrJson(
          res.data,
          `abha-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
          'text/csv'
        );
      } else {
        const header = 'ID,Timestamp,User,Role,Action,Resource,IPAddress,Status';
        const rows = filteredLogs.map((l) =>
          [l.id, l.timestamp, `"${l.user}"`, l.role, l.action, `"${l.resource}"`, l.ipAddress, l.status].join(',')
        );
        downloadBlobOrJson(
          [header, ...rows].join('\n'),
          `abha-audit-logs-${new Date().toISOString().slice(0, 10)}.csv`,
          'text/csv'
        );
      }
      toast.success('Audit trail exported successfully.');
    } catch {
      toast.error('Failed to export audit logs.');
    }
  };

  const uniqueActions = Array.from(new Set(logs.map((l) => l.action).filter(Boolean)));

  const columns = [
    {
      header: 'Audit ID',
      accessor: 'id',
      render: (row) => <span className="font-mono text-xs font-bold text-slate-800">{row.id}</span>,
    },
    {
      header: 'Timestamp',
      accessor: 'timestamp',
      render: (row) => (
        <span className="text-xs text-slate-600">{formatDate(row.timestamp, 'dd MMM yyyy, HH:mm')}</span>
      ),
    },
    {
      header: 'Actor & Role',
      accessor: 'user',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.user}</p>
          <StatusBadge status={row.role} className="mt-1" />
        </div>
      ),
    },
    {
      header: 'Action',
      accessor: 'action',
      render: (row) => (
        <span className="rounded-md bg-primary-50 px-2 py-0.5 font-mono text-[11px] font-semibold text-primary-700">
          {row.action}
        </span>
      ),
    },
    {
      header: 'Resource Accessed',
      accessor: 'resource',
      render: (row) => <span className="text-xs text-slate-700">{row.resource}</span>,
    },
    {
      header: 'Source IP & Result',
      accessor: 'ipAddress',
      render: (row) => (
        <div className="flex items-center gap-2">
          <span className="font-mono text-xs text-slate-500">{row.ipAddress}</span>
          <StatusBadge status={row.status} />
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Compliance &amp; Audit Logs</h1>
          <p className="mt-1 text-sm text-slate-600">
            Inspect tamper-evident ABDM access events, consent transitions, and user verification actions.
          </p>
        </div>

        <button
          type="button"
          onClick={handleExport}
          className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-bold text-white shadow hover:bg-primary-700 transition-colors"
        >
          <FaDownload className="h-3.5 w-3.5" aria-hidden="true" />
          Export CSV
        </button>
      </div>

      {/* Filters */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-card">
        <div>
          <label htmlFor="audit-action-filter" className="block text-xs font-semibold text-slate-700 mb-1.5">
            Action Event Type
          </label>
          <select
            id="audit-action-filter"
            value={actionFilter}
            onChange={(e) => setActionFilter(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          >
            <option value="all">All Event Types</option>
            {uniqueActions.map((act) => (
              <option key={act} value={act}>
                {act}
              </option>
            ))}
          </select>
        </div>

        <div>
          <label htmlFor="audit-start-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
            From Date
          </label>
          <input
            id="audit-start-date"
            type="date"
            value={startDate}
            onChange={(e) => setStartDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>

        <div>
          <label htmlFor="audit-end-date" className="block text-xs font-semibold text-slate-700 mb-1.5">
            To Date
          </label>
          <input
            id="audit-end-date"
            type="date"
            value={endDate}
            onChange={(e) => setEndDate(e.target.value)}
            className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900"
          />
        </div>
      </div>

      <DataTable
        caption="Platform audit log events"
        columns={columns}
        data={filteredLogs}
        loading={loading}
        searchPlaceholder="Search by user, action, resource, or IP..."
        emptyMessage="No audit logs match the selected criteria"
        emptyIcon={<FaClipboardList className="h-6 w-6" aria-hidden="true" />}
      />
    </div>
  );
};

export default AuditLogs;
