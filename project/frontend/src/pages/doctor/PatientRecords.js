import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaNotesMedical,
  FaEye,
  FaCalendarAlt,
  FaHospital,
  FaShieldAlt,
  FaIdCard,
  FaStethoscope,
} from 'react-icons/fa';
import { doctorAPI, abdmAPI } from '../../services/api';
import {
  MOCK_DOCTOR_PATIENTS,
  MOCK_MEDICAL_HISTORY,
  formatDate,
  isDemoSession,
} from '../../utils/mockData';
import StatusBadge from '../../components/shared/StatusBadge';
import Modal from '../../components/shared/Modal';
import LoadingSpinner from '../../components/shared/LoadingSpinner';

const CATEGORIES = ['All', 'Consultation', 'Lab Report', 'Prescription', 'Diagnosis', 'Immunization'];

const PatientRecords = () => {
  const { patientId } = useParams();
  const navigate = useNavigate();

  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState(patientId || '');
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [categoryFilter, setCategoryFilter] = useState('All');
  const [activeRecord, setActiveRecord] = useState(null);
  const [showFhir, setShowFhir] = useState(false);
  const [fhirBundle, setFhirBundle] = useState(null);
  const [loadingFhir, setLoadingFhir] = useState(false);

  const openRecord = (rec) => {
    setActiveRecord(rec);
    setShowFhir(false);
    setFhirBundle(null);
  };

  const handleToggleFhir = async (rec) => {
    if (showFhir) {
      setShowFhir(false);
      return;
    }
    setShowFhir(true);
    if (fhirBundle) return;
    setLoadingFhir(true);
    try {
      if (isDemoSession()) {
        setFhirBundle({
          resourceType: 'Bundle',
          type: 'document',
          entry: [
            {
              resource: {
                resourceType: rec.fhirResourceType || 'Condition',
                id: rec.id,
                code: { text: rec.title },
                recordedDate: rec.date,
                note: [{ text: rec.clinicalNotes }],
              },
            },
          ],
        });
      } else {
        const res = await abdmAPI.getFhirBundle(rec.id);
        setFhirBundle(res?.data?.fhirBundle || res?.data?.data || res?.data);
      }
    } catch {
      toast.error('Unable to fetch FHIR R4 bundle.');
    } finally {
      setLoadingFhir(false);
    }
  };

  useEffect(() => {
    const loadPatients = async () => {
      try {
        if (isDemoSession()) {
          const authorized = MOCK_DOCTOR_PATIENTS.filter((p) => p.consentStatus === 'granted');
          setPatients(authorized);
          if (!patientId && authorized.length > 0) {
            setSelectedPatientId(authorized[0].id);
          }
        } else {
          const res = await doctorAPI.getAuthorizedPatients();
          const list = res?.data?.data || res?.data || [];
          setPatients(Array.isArray(list) ? list : []);
          if (!patientId && Array.isArray(list) && list.length > 0) {
            setSelectedPatientId(list[0].id);
          }
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error('Failed to load authorized patient list.');
        }
      }
    };
    loadPatients();
  }, [patientId]);

  useEffect(() => {
    if (patientId) {
      setSelectedPatientId(patientId);
    }
  }, [patientId]);

  useEffect(() => {
    const fetchPatientRecords = async () => {
      if (!selectedPatientId) {
        setRecords([]);
        setLoading(false);
        return;
      }
      setLoading(true);
      try {
        if (isDemoSession()) {
          setRecords(MOCK_MEDICAL_HISTORY);
        } else {
          const res = await doctorAPI.getPatientRecords(selectedPatientId);
          const list = res?.data?.data || res?.data || [];
          setRecords(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Consent required or unable to load records.');
        }
        setRecords([]);
      } finally {
        setLoading(false);
      }
    };

    fetchPatientRecords();
  }, [selectedPatientId]);

  const currentPatient = useMemo(
    () =>
      patients.find((p) => p.id === selectedPatientId) ||
      (isDemoSession() ? MOCK_DOCTOR_PATIENTS.find((p) => p.id === selectedPatientId) : null),
    [patients, selectedPatientId]
  );

  const filteredRecords = useMemo(() => {
    if (categoryFilter === 'All') return records;
    return records.filter((rec) => rec.type?.toLowerCase() === categoryFilter.toLowerCase());
  }, [records, categoryFilter]);

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Authorized Patient Records</h1>
          <p className="mt-1 text-sm text-slate-600">
            Review patient health timeline unlocked via active ABDM consent artifacts.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="select-authorized-patient" className="visually-hidden">
              Select consented patient
            </label>
            <select
              id="select-authorized-patient"
              value={selectedPatientId}
              onChange={(e) => {
                setSelectedPatientId(e.target.value);
                navigate(`/doctor/patient-records/${e.target.value}`);
              }}
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-900"
            >
              {patients.length === 0 ? (
                <option value="">No consented patients</option>
              ) : (
                patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} ({p.abhaId})
                  </option>
                ))
              )}
            </select>
          </div>
          {selectedPatientId ? (
            <Link
              to={`/doctor/add-diagnosis?patientId=${encodeURIComponent(selectedPatientId)}`}
              className="inline-flex items-center gap-2 rounded-lg bg-healthcare-600 px-4 py-2 text-sm font-semibold text-white hover:bg-healthcare-700"
            >
              <FaNotesMedical className="h-4 w-4" aria-hidden="true" />
              Add Diagnosis
            </Link>
          ) : null}
        </div>
      </div>

      {/* Patient Banner */}
      {currentPatient ? (
        <div className="rounded-2xl border border-primary-200 bg-gradient-to-r from-primary-50 via-white to-healthcare-50 p-5 shadow-card">
          <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div className="flex items-start gap-4">
              <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-primary-600 text-lg font-bold text-white">
                {currentPatient.name.charAt(0)}
              </div>
              <div>
                <div className="flex flex-wrap items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">{currentPatient.name}</h2>
                  <StatusBadge status="granted" label="ABDM Consent Active" />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 font-mono">
                    <FaIdCard className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                    {currentPatient.abhaId}
                  </span>
                  <span>
                    {currentPatient.age} yrs &bull; {currentPatient.gender} &bull; Blood:{' '}
                    <strong className="text-red-700">{currentPatient.bloodGroup}</strong>
                  </span>
                  {currentPatient.consentExpires ? (
                    <span className="inline-flex items-center gap-1 text-healthcare-700 font-medium">
                      <FaShieldAlt className="h-3.5 w-3.5" aria-hidden="true" />
                      Valid until {formatDate(currentPatient.consentExpires)}
                    </span>
                  ) : null}
                </div>
              </div>
            </div>

            {Array.isArray(currentPatient.allergies) && currentPatient.allergies.length > 0 ? (
              <div className="rounded-xl bg-red-50 border border-red-200 px-3.5 py-2 text-xs text-red-800">
                <span className="font-bold">Known Allergies:</span> {currentPatient.allergies.join(', ')}
              </div>
            ) : null}
          </div>
        </div>
      ) : null}

      {/* Category Filter Tabs */}
      <div className="flex flex-wrap gap-2">
        {CATEGORIES.map((cat) => (
          <button
            key={cat}
            type="button"
            onClick={() => setCategoryFilter(cat)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              categoryFilter === cat
                ? 'bg-primary-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {cat}
          </button>
        ))}
      </div>

      {/* Timeline */}
      {loading ? (
        <div className="py-12 flex justify-center">
          <LoadingSpinner size="lg" text="Fetching FHIR health timeline..." />
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-semibold text-slate-800">No records in this category</p>
          <p className="mt-1 text-xs text-slate-500">Select another category or patient above.</p>
        </div>
      ) : (
        <div className="relative space-y-5 pl-6 before:absolute before:left-2.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-primary-200">
          {filteredRecords.map((rec) => (
            <div
              key={rec.id}
              className="relative rounded-2xl border border-slate-200 bg-white p-5 shadow-card hover:shadow-card-hover transition-all"
            >
              <span
                className="absolute -left-[22px] top-6 h-3.5 w-3.5 rounded-full border-2 border-white bg-primary-600 shadow"
                aria-hidden="true"
              />
              <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <StatusBadge status={rec.type} />
                    <StatusBadge status={rec.status} />
                    <span className="text-xs font-mono text-slate-400">{rec.id}</span>
                  </div>
                  <h3 className="mt-2 text-base font-bold text-slate-900">{rec.title}</h3>
                  <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-slate-500">
                    <span className="inline-flex items-center gap-1">
                      <FaCalendarAlt className="h-3.5 w-3.5" aria-hidden="true" />
                      {formatDate(rec.date)}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FaStethoscope className="h-3.5 w-3.5" aria-hidden="true" />
                      {rec.doctorName}
                    </span>
                    <span className="inline-flex items-center gap-1">
                      <FaHospital className="h-3.5 w-3.5" aria-hidden="true" />
                      {rec.facility}
                    </span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => openRecord(rec)}
                  className="inline-flex items-center gap-1.5 self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
                >
                  <FaEye className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                  Inspect Record
                </button>
              </div>

              <p className="mt-3 text-sm text-slate-700 leading-relaxed">{rec.clinicalNotes}</p>

              {rec.medications && rec.medications.length > 0 ? (
                <div className="mt-3 flex flex-wrap gap-1.5">
                  {rec.medications.map((med) => (
                    <span
                      key={med}
                      className="rounded-md bg-healthcare-50 border border-healthcare-200 px-2 py-0.5 text-[11px] font-medium text-healthcare-800"
                    >
                      {med}
                    </span>
                  ))}
                </div>
              ) : null}
            </div>
          ))}
        </div>
      )}

      {/* Detail Modal */}
      <Modal
        isOpen={Boolean(activeRecord)}
        onClose={() => setActiveRecord(null)}
        title={activeRecord?.title || 'Clinical Record Details'}
        size="lg"
        actions={
          activeRecord
            ? [
                {
                  label: showFhir ? 'Clinical View' : 'View FHIR R4',
                  variant: 'warning',
                  onClick: () => handleToggleFhir(activeRecord),
                },
                { label: 'Close', variant: 'secondary', onClick: () => setActiveRecord(null) },
              ]
            : []
        }
      >
        {activeRecord ? (
          showFhir ? (
            <div className="space-y-3">
              <p className="text-xs font-semibold text-slate-600">
                HL7 FHIR R4 Bundle (NRCeS India Profile)
              </p>
              {loadingFhir ? (
                <LoadingSpinner size="sm" text="Generating FHIR R4 bundle..." />
              ) : (
                <pre className="max-h-96 overflow-auto rounded-xl bg-slate-900 p-4 text-[11px] font-mono text-emerald-300 custom-scrollbar">
                  {JSON.stringify(fhirBundle, null, 2)}
                </pre>
              )}
            </div>
          ) : (
          <div className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 text-xs">
              <div>
                <span className="text-slate-400">Record ID:</span>{' '}
                <strong className="font-mono text-slate-800">{activeRecord.id}</strong>
              </div>
              <div>
                <span className="text-slate-400">FHIR Type:</span>{' '}
                <strong className="text-slate-800">{activeRecord.fhirResourceType || activeRecord.type}</strong>
              </div>
              <div>
                <span className="text-slate-400">ICD-10:</span>{' '}
                <strong className="text-slate-800">{activeRecord.icdCode || '—'}</strong>
              </div>
              <div>
                <span className="text-slate-400">Date:</span>{' '}
                <strong className="text-slate-800">{formatDate(activeRecord.date)}</strong>
              </div>
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1">
                Clinical Notes
              </h2>
              <p className="rounded-xl border border-slate-200 bg-white p-4 text-sm text-slate-700">
                {activeRecord.clinicalNotes}
              </p>
            </div>

            {activeRecord.vitals && Object.keys(activeRecord.vitals).length > 0 ? (
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Recorded Vitals &amp; Key Metrics
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                  {Object.entries(activeRecord.vitals).map(([k, v]) => (
                    <div key={k} className="rounded-lg border border-slate-200 bg-slate-50 p-3">
                      <p className="text-[11px] uppercase text-slate-500">{k}</p>
                      <p className="text-sm font-bold text-slate-900 mt-0.5">{v}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          )
        ) : null}
      </Modal>
    </div>
  );
};

export default PatientRecords;
