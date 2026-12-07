import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaVials, FaUpload } from 'react-icons/fa';
import { laboratoryAPI } from '../../services/api';
import { MOCK_LAB_REQUESTS, formatDate, isDemoSession } from '../../utils/mockData';
import DataTable from '../../components/shared/DataTable';
import StatusBadge from '../../components/shared/StatusBadge';

const STATUS_OPTIONS = [
  { value: 'ordered', label: 'Ordered' },
  { value: 'requested', label: 'Requested' },
  { value: 'sample_collected', label: 'Sample Collected' },
  { value: 'in_progress', label: 'In Progress' },
  { value: 'completed', label: 'Completed' },
];

const TestRequests = () => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [priorityFilter, setPriorityFilter] = useState('all');
  const [updatingId, setUpdatingId] = useState('');

  useEffect(() => {
    const loadRequests = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setRequests(MOCK_LAB_REQUESTS);
        } else {
          const res = await laboratoryAPI.getTestRequests();
          const list = res?.data?.data || res?.data || [];
          setRequests(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to load lab test requests.');
        }
      } finally {
        setLoading(false);
      }
    };
    loadRequests();
  }, []);

  const handleStatusChange = async (reqId, newStatus) => {
    setUpdatingId(reqId);
    try {
      if (!isDemoSession()) {
        await laboratoryAPI.updateTestStatus(reqId, newStatus);
      }
      setRequests((prev) =>
        prev.map((item) => (item.id === reqId ? { ...item, status: newStatus } : item))
      );
      toast.success(`Test requisition ${reqId} moved to "${newStatus.replace(/_/g, ' ')}".`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update test status.');
    } finally {
      setUpdatingId('');
    }
  };

  const filtered = requests.filter((r) => {
    const matchesStatus = statusFilter === 'all' || r.status === statusFilter;
    const matchesPriority =
      priorityFilter === 'all' || String(r.priority).toLowerCase() === priorityFilter.toLowerCase();
    return matchesStatus && matchesPriority;
  });

  const columns = [
    {
      header: 'Order ID & Date',
      accessor: 'id',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-bold text-slate-900">{row.id}</p>
          <p className="text-[11px] text-slate-500">{formatDate(row.requestedDate)}</p>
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
      header: 'Diagnostic Test',
      accessor: 'testName',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.testName}</p>
          <p className="text-xs text-slate-500">
            {row.category} &bull; Ordered by {row.orderedBy}
          </p>
        </div>
      ),
    },
    {
      header: 'Priority',
      accessor: 'priority',
      render: (row) => <StatusBadge status={row.priority} />,
    },
    {
      header: 'Workflow Status',
      accessor: 'status',
      render: (row) => (
        <div className="flex items-center gap-2">
          <StatusBadge status={row.status} />
        </div>
      ),
    },
    {
      header: 'Update / Upload',
      key: 'actions',
      sortable: false,
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor={`status-select-${row.id}`} className="visually-hidden">
            Update status for {row.id}
          </label>
          <select
            id={`status-select-${row.id}`}
            disabled={updatingId === row.id}
            value={row.status}
            onChange={(e) => handleStatusChange(row.id, e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-2 py-1 text-xs font-medium text-slate-800"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>

          <Link
            to={`/laboratory/upload-results/${row.id}`}
            className="inline-flex items-center gap-1 rounded-lg bg-primary-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-primary-700"
          >
            <FaUpload className="h-3 w-3" aria-hidden="true" />
            Results
          </Link>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Diagnostic Test Requests</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track incoming test orders, update sample processing status, and publish patient reports.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="req-status-filter" className="visually-hidden">
              Filter by workflow status
            </label>
            <select
              id="req-status-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value="all">All Statuses</option>
              {STATUS_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {opt.label}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="req-priority-filter" className="visually-hidden">
              Filter by priority
            </label>
            <select
              id="req-priority-filter"
              value={priorityFilter}
              onChange={(e) => setPriorityFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value="all">All Priorities</option>
              <option value="Routine">Routine</option>
              <option value="Urgent">Urgent</option>
              <option value="STAT">STAT</option>
            </select>
          </div>
        </div>
      </div>

      <DataTable
        caption="Laboratory test requisitions"
        columns={columns}
        data={filtered}
        loading={loading}
        searchPlaceholder="Search by test ID, patient, ABHA, or ordered physician..."
        emptyMessage="No incoming test requests match your filters"
        emptyIcon={<FaVials className="h-6 w-6" aria-hidden="true" />}
      />
    </div>
  );
};

export default TestRequests;
