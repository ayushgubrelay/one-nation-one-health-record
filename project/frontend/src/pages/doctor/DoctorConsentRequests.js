import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaUserShield, FaSearch, FaFolderOpen } from 'react-icons/fa';
import { consentAPI } from '../../services/api';
import { MOCK_CONSENTS, formatDate, isDemoSession } from '../../utils/mockData';
import DataTable from '../../components/shared/DataTable';
import StatusBadge from '../../components/shared/StatusBadge';

const DoctorConsentRequests = () => {
  const [requests, setRequests] = useState([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const loadRequests = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setRequests(MOCK_CONSENTS);
        } else {
          const res = await consentAPI.getDoctorConsentRequests();
          const list = res?.data?.data || res?.data || [];
          setRequests(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to load consent request history.');
        }
      } finally {
        setLoading(false);
      }
    };
    loadRequests();
  }, []);

  const columns = [
    {
      header: 'Consent ID',
      accessor: 'id',
      render: (row) => <span className="font-mono text-xs font-semibold text-slate-700">{row.id}</span>,
    },
    {
      header: 'Patient & ABHA',
      accessor: 'patientName',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.patientName}</p>
          <p className="text-xs font-mono text-slate-500">{row.patientAbhaId}</p>
        </div>
      ),
    },
    {
      header: 'Purpose',
      accessor: 'purpose',
      render: (row) => <span className="text-xs text-slate-700">{row.purpose}</span>,
    },
    {
      header: 'HI Types',
      accessor: 'recordTypes',
      sortable: false,
      render: (row) => (
        <div className="flex flex-wrap gap-1">
          {(row.recordTypes || []).map((t) => (
            <span
              key={t}
              className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-medium text-slate-700"
            >
              {t}
            </span>
          ))}
        </div>
      ),
    },
    {
      header: 'Expiry',
      accessor: 'expiresAt',
      render: (row) => <span className="text-xs text-slate-600">{formatDate(row.expiresAt)}</span>,
    },
    {
      header: 'Status',
      accessor: 'status',
      render: (row) => <StatusBadge status={row.status} />,
    },
    {
      header: 'Action',
      key: 'action',
      sortable: false,
      render: (row) => {
        const targetPatientId =
          row.patientId || row.patient?._id || (typeof row.patient === 'string' ? row.patient : '');
        return row.status === 'granted' ? (
          <Link
            to={
              targetPatientId
                ? `/doctor/patient-records/${targetPatientId}`
                : '/doctor/patient-records'
            }
            className="inline-flex items-center gap-1 rounded-lg bg-primary-50 px-2.5 py-1.5 text-xs font-bold text-primary-700 hover:bg-primary-100"
          >
            <FaFolderOpen className="h-3 w-3" aria-hidden="true" />
            View Records
          </Link>
        ) : (
          <span className="text-xs text-slate-400">Awaiting patient</span>
        );
      },
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">ABDM Consent Requests</h1>
          <p className="mt-1 text-sm text-slate-600">
            Track outgoing health record consent requests and active HIU access artifacts.
          </p>
        </div>
        <Link
          to="/doctor/patients"
          className="inline-flex items-center gap-2 rounded-lg bg-primary-600 px-4 py-2 text-sm font-semibold text-white hover:bg-primary-700"
        >
          <FaSearch className="h-3.5 w-3.5" aria-hidden="true" />
          New Consent Request
        </Link>
      </div>

      <DataTable
        caption="Doctor consent request tracker"
        columns={columns}
        data={requests}
        loading={loading}
        searchPlaceholder="Search by patient, ABHA ID, or purpose..."
        emptyMessage="No consent requests sent yet"
        emptyIcon={<FaUserShield className="h-6 w-6" aria-hidden="true" />}
      />
    </div>
  );
};

export default DoctorConsentRequests;
