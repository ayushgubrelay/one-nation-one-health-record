import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaCheckDouble,
  FaPills,
  FaPrescriptionBottleAlt,
  FaEye,
} from 'react-icons/fa';
import { pharmacyAPI } from '../../services/api';
import { MOCK_PRESCRIPTIONS, formatDate, isDemoSession } from '../../utils/mockData';
import DataTable from '../../components/shared/DataTable';
import StatusBadge from '../../components/shared/StatusBadge';
import Modal from '../../components/shared/Modal';

const PrescriptionList = () => {
  const navigate = useNavigate();
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('all');
  const [verifyingId, setVerifyingId] = useState('');
  const [selectedRx, setSelectedRx] = useState(null);

  useEffect(() => {
    const fetchPrescriptions = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setPrescriptions(MOCK_PRESCRIPTIONS);
        } else {
          const res = await pharmacyAPI.getPrescriptions();
          const list = res?.data?.data || res?.data || [];
          setPrescriptions(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to load authorized prescriptions.');
        }
      } finally {
        setLoading(false);
      }
    };

    fetchPrescriptions();
  }, []);

  const handleVerify = async (rx) => {
    setVerifyingId(rx.id);
    try {
      if (!isDemoSession()) {
        await pharmacyAPI.verifyPrescription(rx.id, { verifiedByPharmacy: true });
      }
      setPrescriptions((prev) =>
        prev.map((item) =>
          item.id === rx.id
            ? {
                ...item,
                verifiedByPharmacy: true,
                status: item.status === 'pending' ? 'active' : item.status,
              }
            : item
        )
      );
      toast.success(`Prescription ${rx.id} signature and ABHA consent verified.`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Prescription verification failed.');
    } finally {
      setVerifyingId('');
    }
  };

  const filtered = prescriptions.filter((rx) =>
    statusFilter === 'all' ? true : rx.status === statusFilter
  );

  const columns = [
    {
      header: 'Rx ID & Date',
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
      header: 'Prescriber',
      accessor: 'doctorName',
      render: (row) => (
        <div>
          <p className="text-xs font-semibold text-slate-800">{row.doctorName}</p>
          <p className="text-[11px] text-slate-500">{row.hospital}</p>
        </div>
      ),
    },
    {
      header: 'Medicines',
      accessor: 'medicines',
      sortable: false,
      render: (row) => (
        <span className="text-xs font-semibold text-slate-700">
          {row.medicines?.length || 0} prescribed
        </span>
      ),
    },
    {
      header: 'Status',
      accessor: 'status',
      render: (row) => (
        <div className="flex flex-col items-start gap-1">
          <StatusBadge status={row.status} />
          {row.verifiedByPharmacy ? (
            <span className="text-[10px] font-semibold text-healthcare-700">Pharmacist Verified</span>
          ) : null}
        </div>
      ),
    },
    {
      header: 'Actions',
      key: 'actions',
      sortable: false,
      render: (row) => (
        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setSelectedRx(row)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FaEye className="h-3 w-3" aria-hidden="true" />
            View
          </button>

          {!row.verifiedByPharmacy && row.status !== 'dispensed' ? (
            <button
              type="button"
              disabled={verifyingId === row.id}
              onClick={() => handleVerify(row)}
              className="inline-flex items-center gap-1 rounded-lg bg-primary-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
            >
              <FaCheckDouble className="h-3 w-3" aria-hidden="true" />
              {verifyingId === row.id ? 'Verifying...' : 'Verify'}
            </button>
          ) : null}

          {row.status !== 'dispensed' ? (
            <Link
              to={`/pharmacy/dispense/${row.id}`}
              className="inline-flex items-center gap-1 rounded-lg bg-healthcare-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-healthcare-700"
            >
              <FaPills className="h-3 w-3" aria-hidden="true" />
              Dispense
            </Link>
          ) : null}
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Authorized Prescriptions Queue</h1>
          <p className="mt-1 text-sm text-slate-600">
            Verify doctor signatures on consented ABDM prescriptions and initiate dispensation.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <label htmlFor="rx-status-filter" className="text-xs font-semibold text-slate-600">
            Filter:
          </label>
          <select
            id="rx-status-filter"
            value={statusFilter}
            onChange={(e) => setStatusFilter(e.target.value)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
          >
            <option value="all">All Statuses</option>
            <option value="pending">Pending Verification</option>
            <option value="active">Verified / Active</option>
            <option value="dispensed">Dispensed</option>
          </select>
        </div>
      </div>

      <DataTable
        caption="Authorized pharmacy prescriptions"
        columns={columns}
        data={filtered}
        loading={loading}
        searchPlaceholder="Search by Rx ID, patient name, ABHA ID, or doctor..."
        emptyMessage="No authorized prescriptions match your filter"
        emptyIcon={<FaPrescriptionBottleAlt className="h-6 w-6" aria-hidden="true" />}
      />

      {/* Detail Modal */}
      <Modal
        isOpen={Boolean(selectedRx)}
        onClose={() => setSelectedRx(null)}
        title={`Prescription Details — ${selectedRx?.id || ''}`}
        size="lg"
        actions={
          selectedRx
            ? [
                { label: 'Close', variant: 'secondary', onClick: () => setSelectedRx(null) },
                ...(selectedRx.status !== 'dispensed'
                  ? [
                      {
                        label: 'Proceed to Dispense',
                        variant: 'success',
                        onClick: () => {
                          const targetId = selectedRx.id;
                          setSelectedRx(null);
                          navigate(`/pharmacy/dispense/${targetId}`);
                        },
                      },
                    ]
                  : []),
              ]
            : []
        }
      >
        {selectedRx ? (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
              <div>
                <span className="text-slate-400">Patient:</span>{' '}
                <strong className="text-slate-900">{selectedRx.patientName}</strong>
              </div>
              <div>
                <span className="text-slate-400">ABHA ID:</span>{' '}
                <strong className="font-mono text-slate-900">{selectedRx.abhaId}</strong>
              </div>
              <div>
                <span className="text-slate-400">Doctor:</span>{' '}
                <strong className="text-slate-900">{selectedRx.doctorName}</strong>
              </div>
              <div>
                <span className="text-slate-400">Diagnosis:</span>{' '}
                <strong className="text-slate-900">{selectedRx.diagnosis}</strong>
              </div>
            </div>

            <div className="space-y-2">
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500">
                Prescribed Medicines
              </h2>
              {(selectedRx.medicines || []).map((med, i) => (
                <div
                  key={i}
                  className="rounded-xl border border-slate-200 bg-white p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">{med.name}</p>
                    <p className="text-xs text-slate-600">
                      {med.dosage} &bull; {med.frequency} &bull; {med.duration}
                    </p>
                  </div>
                  <span className="rounded-lg bg-primary-50 px-2.5 py-1 text-xs font-bold text-primary-700">
                    Qty: {med.quantity}
                  </span>
                </div>
              ))}
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};

export default PrescriptionList;
