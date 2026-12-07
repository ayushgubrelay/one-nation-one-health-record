import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaSearch,
  FaUserShield,
  FaFolderOpen,
  FaNotesMedical,
  FaIdCard,
  FaAllergies,
} from 'react-icons/fa';
import { doctorAPI, consentAPI } from '../../services/api';
import { MOCK_DOCTOR_PATIENTS, formatAbhaId, formatDate, isDemoSession } from '../../utils/mockData';
import StatusBadge from '../../components/shared/StatusBadge';
import Modal from '../../components/shared/Modal';
import LoadingSpinner from '../../components/shared/LoadingSpinner';

const RECORD_TYPE_OPTIONS = [
  'Consultations',
  'Prescriptions',
  'Lab Reports',
  'Immunizations',
  'Discharge Summaries',
];

const PatientSearch = () => {
  const [patients, setPatients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [searchTerm, setSearchTerm] = useState('');
  const [consentFilter, setConsentFilter] = useState('all');

  // Consent modal state
  const [selectedPatient, setSelectedPatient] = useState(null);
  const [purpose, setPurpose] = useState('Clinical Care Management & Treatment Review');
  const [recordTypes, setRecordTypes] = useState(['Consultations', 'Prescriptions', 'Lab Reports']);
  const [expiryDate, setExpiryDate] = useState('2027-06-30');
  const [submittingConsent, setSubmittingConsent] = useState(false);

  const loadPatients = async (query = '') => {
    setLoading(true);
    try {
      if (isDemoSession()) {
        const q = query.trim().toLowerCase();
        const filtered = q
          ? MOCK_DOCTOR_PATIENTS.filter(
              (p) =>
                p.name.toLowerCase().includes(q) ||
                p.abhaId.replace(/-/g, '').includes(q.replace(/-/g, '')) ||
                (p.abhaAddress || '').toLowerCase().includes(q)
            )
          : MOCK_DOCTOR_PATIENTS;
        setPatients(filtered);
      } else {
        const res = query.trim()
          ? await doctorAPI.searchPatients(query.trim())
          : await doctorAPI.getAuthorizedPatients();
        const list = res?.data?.data || res?.data || [];
        setPatients(Array.isArray(list) ? list : []);
      }
    } catch (err) {
      if (!isDemoSession()) {
        toast.error(err?.response?.data?.message || 'Failed to search patients.');
      }
      setPatients([]);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadPatients('');
  }, []);

  const handleSearchSubmit = (e) => {
    e.preventDefault();
    loadPatients(searchTerm);
  };

  const toggleRecordType = (type) => {
    setRecordTypes((prev) =>
      prev.includes(type) ? prev.filter((item) => item !== type) : [...prev, type]
    );
  };

  const openConsentModal = (patient) => {
    setSelectedPatient(patient);
    setPurpose('Clinical Care Management & Diagnostic Review');
    setRecordTypes(['Consultations', 'Prescriptions', 'Lab Reports']);
  };

  const handleRequestConsent = async (e) => {
    e.preventDefault();
    if (!selectedPatient) return;
    if (recordTypes.length === 0) {
      toast.error('Select at least one record category to request.');
      return;
    }

    setSubmittingConsent(true);
    try {
      const payload = {
        patientId: selectedPatient.id,
        patientAbhaId: selectedPatient.abhaId,
        purpose,
        recordTypes,
        expiresAt: expiryDate,
      };
      if (!isDemoSession()) {
        await consentAPI.requestConsent(payload);
      }
      setPatients((prev) =>
        prev.map((p) => (p.id === selectedPatient.id ? { ...p, consentStatus: 'pending' } : p))
      );
      toast.success(`ABDM consent request sent to ${selectedPatient.name}.`);
      setSelectedPatient(null);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to send consent request.');
    } finally {
      setSubmittingConsent(false);
    }
  };

  const visiblePatients = patients.filter((p) =>
    consentFilter === 'all' ? true : p.consentStatus === consentFilter
  );

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Patient Search &amp; Consent Discovery</h1>
          <p className="mt-1 text-sm text-slate-600">
            Look up citizens by 14-digit ABHA Number, ABHA Address, or Name and request ABDM data consent.
          </p>
        </div>
        <Link
          to="/doctor/consent-requests"
          className="inline-flex items-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-bold text-slate-700 hover:bg-slate-50"
        >
          <FaUserShield className="h-3.5 w-3.5 text-abha-600" aria-hidden="true" />
          View Sent Requests
        </Link>
      </div>

      {/* Search & Filter Card */}
      <form
        onSubmit={handleSearchSubmit}
        className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card space-y-4"
      >
        <div className="flex flex-col md:flex-row gap-3">
          <div className="flex-1">
            <label htmlFor="patient-abha-search" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Search by ABHA ID (XX-XXXX-XXXX-XXXX) or Patient Name
            </label>
            <div className="relative">
              <FaSearch
                className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 h-4 w-4 text-slate-400"
                aria-hidden="true"
              />
              <input
                id="patient-abha-search"
                type="search"
                value={searchTerm}
                onChange={(e) => {
                  const val = e.target.value;
                  setSearchTerm(/^\d[\d-]*$/.test(val) ? formatAbhaId(val) : val);
                }}
                placeholder="e.g. 14-2839-4721-9053 or Aarav Mehta"
                className="w-full rounded-lg border border-slate-300 pl-10 pr-4 py-2.5 text-sm text-slate-900 focus:border-primary-500"
              />
            </div>
          </div>

          <div className="w-full md:w-52">
            <label htmlFor="consent-filter" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Consent Status
            </label>
            <select
              id="consent-filter"
              value={consentFilter}
              onChange={(e) => setConsentFilter(e.target.value)}
              className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 focus:border-primary-500"
            >
              <option value="all">All Patients</option>
              <option value="granted">Consent Granted</option>
              <option value="pending">Pending Approval</option>
              <option value="none">Not Requested</option>
            </select>
          </div>

          <div className="flex items-end">
            <button
              type="submit"
              className="w-full md:w-auto inline-flex items-center justify-center gap-2 rounded-lg bg-primary-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-primary-700 transition-colors"
            >
              <FaSearch className="h-3.5 w-3.5" aria-hidden="true" />
              Search ABDM
            </button>
          </div>
        </div>
      </form>

      {/* Results */}
      {loading ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner size="lg" text="Searching ABDM Health Registry..." />
        </div>
      ) : visiblePatients.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-semibold text-slate-800">No matching patients found</p>
          <p className="mt-1 text-xs text-slate-500">
            Verify the 14-digit ABHA number or clear your filter to inspect all patients.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          {visiblePatients.map((pat) => (
            <article
              key={pat.id}
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card hover:shadow-card-hover transition-all flex flex-col justify-between gap-4"
            >
              <div>
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <h2 className="text-lg font-bold text-slate-900">{pat.name}</h2>
                    <p className="mt-0.5 inline-flex items-center gap-1.5 text-xs font-mono text-primary-700 bg-primary-50 px-2 py-0.5 rounded">
                      <FaIdCard className="h-3 w-3" aria-hidden="true" />
                      {pat.abhaId}
                    </p>
                  </div>
                  <StatusBadge
                    status={pat.consentStatus === 'none' ? 'requested' : pat.consentStatus}
                    label={
                      pat.consentStatus === 'none'
                        ? 'Consent Required'
                        : pat.consentStatus === 'granted'
                          ? 'Authorized'
                          : 'Pending Approval'
                    }
                  />
                </div>

                <dl className="mt-4 grid grid-cols-3 gap-2 rounded-xl bg-slate-50 p-3 text-xs">
                  <div>
                    <dt className="text-slate-400">Age / Gender</dt>
                    <dd className="font-semibold text-slate-800">
                      {pat.age} yrs &bull; {pat.gender}
                    </dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Blood Group</dt>
                    <dd className="font-semibold text-red-700">{pat.bloodGroup || '—'}</dd>
                  </div>
                  <div>
                    <dt className="text-slate-400">Last Visit</dt>
                    <dd className="font-semibold text-slate-800">
                      {pat.lastVisit && pat.lastVisit !== '—' ? formatDate(pat.lastVisit) : '—'}
                    </dd>
                  </div>
                </dl>

                {Array.isArray(pat.allergies) && pat.allergies.length > 0 ? (
                  <p className="mt-3 inline-flex items-center gap-1.5 text-xs text-slate-600">
                    <FaAllergies className="h-3.5 w-3.5 text-abha-600 shrink-0" aria-hidden="true" />
                    <span>
                      <strong className="text-slate-700">Allergies:</strong> {pat.allergies.join(', ')}
                    </span>
                  </p>
                ) : null}
              </div>

              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-slate-100 pt-3">
                {pat.consentStatus === 'granted' ? (
                  <>
                    <Link
                      to={`/doctor/patient-records/${pat.id}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-primary-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-primary-700 transition-colors"
                    >
                      <FaFolderOpen className="h-3.5 w-3.5" aria-hidden="true" />
                      View Health Records
                    </Link>
                    <Link
                      to={`/doctor/add-diagnosis?patientId=${encodeURIComponent(pat.id)}`}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-healthcare-600 px-3.5 py-2 text-xs font-semibold text-white hover:bg-healthcare-700 transition-colors"
                    >
                      <FaNotesMedical className="h-3.5 w-3.5" aria-hidden="true" />
                      Add Diagnosis
                    </Link>
                  </>
                ) : (
                  <button
                    type="button"
                    onClick={() => openConsentModal(pat)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-abha-600 px-4 py-2 text-xs font-semibold text-white hover:bg-abha-700 transition-colors"
                  >
                    <FaUserShield className="h-3.5 w-3.5" aria-hidden="true" />
                    {pat.consentStatus === 'pending' ? 'Resend Consent Request' : 'Request ABDM Consent'}
                  </button>
                )}
              </div>
            </article>
          ))}
        </div>
      )}

      {/* Request Consent Modal */}
      <Modal
        isOpen={Boolean(selectedPatient)}
        onClose={() => setSelectedPatient(null)}
        title={`Request Consent from ${selectedPatient?.name || 'Patient'}`}
        size="md"
      >
        {selectedPatient ? (
          <form onSubmit={handleRequestConsent} className="space-y-4">
            <div className="rounded-xl bg-primary-50/70 border border-primary-100 p-3.5 text-xs">
              <p className="font-semibold text-primary-900">{selectedPatient.name}</p>
              <p className="font-mono text-primary-700 mt-0.5">ABHA ID: {selectedPatient.abhaId}</p>
            </div>

            <div>
              <label htmlFor="consent-purpose" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Purpose of Clinical Access
              </label>
              <input
                id="consent-purpose"
                type="text"
                required
                value={purpose}
                onChange={(e) => setPurpose(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <span className="block text-xs font-semibold text-slate-700 mb-2">
                Health Information Types (HI Types)
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {RECORD_TYPE_OPTIONS.map((item) => {
                  const checked = recordTypes.includes(item);
                  return (
                    <label
                      key={item}
                      className={`flex items-center gap-2 rounded-lg border px-3 py-2 text-xs font-medium cursor-pointer transition-colors ${
                        checked
                          ? 'border-primary-500 bg-primary-50 text-primary-800'
                          : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                      }`}
                    >
                      <input
                        type="checkbox"
                        checked={checked}
                        onChange={() => toggleRecordType(item)}
                        className="rounded border-slate-300 text-primary-600 focus:ring-primary-500"
                      />
                      <span>{item}</span>
                    </label>
                  );
                })}
              </div>
            </div>

            <div>
              <label htmlFor="consent-expiry" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Consent Expiry Date
              </label>
              <input
                id="consent-expiry"
                type="date"
                required
                value={expiryDate}
                onChange={(e) => setExpiryDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setSelectedPatient(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={submittingConsent}
                className="rounded-lg bg-primary-600 px-5 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
              >
                {submittingConsent ? 'Sending...' : 'Send Consent Request'}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
};

export default PatientSearch;
