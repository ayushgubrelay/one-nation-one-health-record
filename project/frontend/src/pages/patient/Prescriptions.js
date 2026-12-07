import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
  FaPrescriptionBottleAlt,
  FaSearch,
  FaEye,
  FaDownload,
  FaUserMd,
  FaCalendarAlt,
} from 'react-icons/fa';
import { patientAPI } from '../../services/api';
import {
  MOCK_PRESCRIPTIONS,
  downloadBlobOrJson,
  formatDate,
  isDemoSession,
} from '../../utils/mockData';
import LoadingSpinner from '../../components/shared/LoadingSpinner';
import StatusBadge from '../../components/shared/StatusBadge';
import Modal from '../../components/shared/Modal';

const STATUS_FILTERS = ['All', 'Active', 'Dispensed', 'Pending', 'Expired'];

const Prescriptions = () => {
  const [prescriptions, setPrescriptions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [statusFilter, setStatusFilter] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedRx, setSelectedRx] = useState(null);

  useEffect(() => {
    const loadPrescriptions = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setPrescriptions(MOCK_PRESCRIPTIONS.filter((p) => p.patientId === 'pat-101'));
        } else {
          const res = await patientAPI.getPrescriptions();
          const list = res?.data?.data || res?.data?.prescriptions || res?.data || [];
          setPrescriptions(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        toast.error(err?.response?.data?.message || 'Unable to fetch prescriptions.');
        setPrescriptions([]);
      } finally {
        setLoading(false);
      }
    };
    loadPrescriptions();
  }, []);

  const filtered = useMemo(() => {
    return prescriptions.filter((rx) => {
      const matchesStatus =
        statusFilter === 'All' ||
        String(rx.status || '').toLowerCase() === statusFilter.toLowerCase();
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        String(rx.id || '').toLowerCase().includes(q) ||
        String(rx.doctorName || '').toLowerCase().includes(q) ||
        String(rx.diagnosis || '').toLowerCase().includes(q) ||
        (rx.medicines || []).some((m) => String(m.name || '').toLowerCase().includes(q));
      return matchesStatus && matchesSearch;
    });
  }, [prescriptions, statusFilter, searchQuery]);

  const handleDownloadRx = (rx) => {
    downloadBlobOrJson(rx, `${rx.id}-prescription.json`, 'application/json');
    toast.success(`Exported prescription ${rx.id}`);
  };

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">My Prescriptions</h1>
        <p className="mt-1 text-sm text-slate-600">
          View digital prescriptions issued by ABHA-registered doctors and track pharmacy dispensation.
        </p>
      </div>

      {/* Filters */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card flex flex-col md:flex-row md:items-center justify-between gap-4">
        <div className="flex flex-wrap gap-2">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              onClick={() => setStatusFilter(st)}
              className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                statusFilter === st
                  ? 'bg-primary-600 text-white shadow-sm'
                  : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
              }`}
            >
              {st}
            </button>
          ))}
        </div>

        <div className="relative w-full md:w-72">
          <FaSearch
            className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-3.5 w-3.5 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search Rx ID, doctor, medicine..."
            aria-label="Search prescriptions"
            className="w-full rounded-xl border border-slate-300 pl-9 pr-3.5 py-2 text-sm text-slate-900 focus:border-primary-500"
          />
        </div>
      </div>

      {/* Prescription Cards */}
      {loading ? (
        <div className="py-16 flex justify-center">
          <LoadingSpinner size="lg" text="Loading prescriptions..." />
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 px-6 text-center">
          <FaPrescriptionBottleAlt className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
          <h2 className="mt-3 text-base font-bold text-slate-900">No prescriptions found</h2>
          <p className="mt-1 text-sm text-slate-500">
            No prescriptions match your current status filter or search query.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {filtered.map((rx) => (
            <article
              key={rx.id}
              className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card hover:shadow-card-hover transition-all flex flex-col justify-between"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <span className="font-mono text-xs font-bold text-primary-600">{rx.id}</span>
                    <h2 className="mt-1 text-lg font-bold text-slate-900">{rx.diagnosis}</h2>
                  </div>
                  <StatusBadge status={rx.status} size="md" />
                </div>

                <div className="mt-3 flex flex-wrap gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <FaUserMd className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    {rx.doctorName} ({rx.hospital})
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <FaCalendarAlt className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                    Issued {formatDate(rx.date)}
                  </span>
                </div>

                <div className="mt-4 rounded-xl bg-slate-50 p-3.5 border border-slate-100">
                  <p className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">
                    Prescribed Medicines ({rx.medicines?.length || 0})
                  </p>
                  <ul className="space-y-1.5 text-xs text-slate-700">
                    {(rx.medicines || []).slice(0, 3).map((med, i) => (
                      <li key={i} className="flex items-center justify-between gap-2">
                        <span className="font-semibold text-slate-800">{med.name}</span>
                        <span className="text-slate-500">{med.frequency}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>

              <div className="mt-5 flex items-center justify-between gap-3 border-t border-slate-100 pt-4">
                <span className="text-xs text-slate-500">
                  Valid until <strong className="text-slate-700">{formatDate(rx.validUntil)}</strong>
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => handleDownloadRx(rx)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                  >
                    <FaDownload className="h-3 w-3" aria-hidden="true" />
                    Export
                  </button>
                  <button
                    type="button"
                    onClick={() => setSelectedRx(rx)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-primary-700"
                  >
                    <FaEye className="h-3 w-3" aria-hidden="true" />
                    View Details
                  </button>
                </div>
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      <Modal
        isOpen={Boolean(selectedRx)}
        onClose={() => setSelectedRx(null)}
        title={`Prescription ${selectedRx?.id || ''}`}
        size="lg"
        actions={
          selectedRx
            ? [
                {
                  label: 'Download JSON',
                  variant: 'primary',
                  onClick: () => handleDownloadRx(selectedRx),
                },
                { label: 'Close', variant: 'secondary', onClick: () => setSelectedRx(null) },
              ]
            : []
        }
      >
        {selectedRx ? (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl bg-slate-50 p-4 border border-slate-200">
              <div>
                <p className="text-xs text-slate-500">Diagnosis</p>
                <p className="text-base font-bold text-slate-900">{selectedRx.diagnosis}</p>
                <p className="mt-1 text-xs text-slate-600">
                  Prescribed by {selectedRx.doctorName} &bull; {selectedRx.hospital}
                </p>
              </div>
              <StatusBadge status={selectedRx.status} size="md" />
            </div>

            <div className="overflow-x-auto rounded-xl border border-slate-200">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 text-slate-600 border-b border-slate-200">
                  <tr>
                    <th scope="col" className="px-4 py-3 font-semibold">Medicine</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Dosage</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Frequency</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Duration</th>
                    <th scope="col" className="px-4 py-3 font-semibold">Instructions</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {(selectedRx.medicines || []).map((m, idx) => (
                    <tr key={idx}>
                      <td className="px-4 py-3 font-bold text-slate-900">{m.name}</td>
                      <td className="px-4 py-3">{m.dosage}</td>
                      <td className="px-4 py-3">{m.frequency}</td>
                      <td className="px-4 py-3">{m.duration}</td>
                      <td className="px-4 py-3 text-slate-600">{m.instructions || '—'}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        ) : null}
      </Modal>
    </div>
  );
};

export default Prescriptions;
