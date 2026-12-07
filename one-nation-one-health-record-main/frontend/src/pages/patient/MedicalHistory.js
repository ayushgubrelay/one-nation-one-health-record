import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
  FaSearch,
  FaDownload,
  FaEye,
  FaCalendarAlt,
  FaUserMd,
  FaHospital,
  FaStethoscope,
  FaFileMedicalAlt,
  FaUpload,
} from 'react-icons/fa';
import { patientAPI, abdmAPI, documentsAPI } from '../../services/api';
import {
  MOCK_MEDICAL_HISTORY,
  downloadBlobOrJson,
  formatDate,
  isDemoSession,
} from '../../utils/mockData';
import LoadingSpinner from '../../components/shared/LoadingSpinner';
import StatusBadge from '../../components/shared/StatusBadge';
import Modal from '../../components/shared/Modal';

const RECORD_TYPES = ['All', 'Consultation', 'Diagnosis', 'Prescription', 'Lab Report', 'Immunization'];

const MedicalHistory = () => {
  const [records, setRecords] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedType, setSelectedType] = useState('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [activeRecord, setActiveRecord] = useState(null);
  const [fhirBundle, setFhirBundle] = useState(null);
  const [showFhir, setShowFhir] = useState(false);
  const [loadingFhir, setLoadingFhir] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [uploadingRecord, setUploadingRecord] = useState(false);
  const [uploadForm, setUploadForm] = useState({
    title: '',
    recordType: 'lab_report',
    description: '',
    file: null,
  });

  useEffect(() => {
    const fetchHistory = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setRecords(MOCK_MEDICAL_HISTORY);
        } else {
          const res = await patientAPI.getMedicalHistory();
          const list = res?.data?.data || res?.data?.records || res?.data || [];
          setRecords(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        toast.error(err?.response?.data?.message || 'Unable to load medical history.');
        setRecords([]);
      } finally {
        setLoading(false);
      }
    };
    fetchHistory();
  }, []);

  const filteredRecords = useMemo(() => {
    return records.filter((rec) => {
      const matchesType =
        selectedType === 'All' ||
        String(rec.type || '').toLowerCase() === selectedType.toLowerCase();
      const q = searchQuery.trim().toLowerCase();
      const matchesSearch =
        !q ||
        String(rec.title || '').toLowerCase().includes(q) ||
        String(rec.doctorName || '').toLowerCase().includes(q) ||
        String(rec.facility || '').toLowerCase().includes(q) ||
        String(rec.clinicalNotes || '').toLowerCase().includes(q);
      return matchesType && matchesSearch;
    });
  }, [records, selectedType, searchQuery]);

  const openRecordModal = (rec) => {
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
          meta: { profile: ['https://nrces.in/ndhm/fhir/r4/StructureDefinition/DocumentBundle'] },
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
      toast.error('Unable to load FHIR R4 Bundle.');
    } finally {
      setLoadingFhir(false);
    }
  };

  const handleDownload = async (rec) => {
    try {
      if (!isDemoSession()) {
        const res = await patientAPI.downloadRecord(rec.id);
        downloadBlobOrJson(res.data, `${rec.id}-fhir-record.json`, 'application/fhir+json');
      } else {
        downloadBlobOrJson(rec, `${rec.id}-fhir-record.json`, 'application/json');
      }
      toast.success(`Downloaded FHIR record ${rec.id}`);
    } catch {
      downloadBlobOrJson(rec, `${rec.id}-record-summary.json`, 'application/json');
      toast.info(`Exported record summary ${rec.id}`);
    }
  };

  const handleDownloadDocument = async (doc) => {
    try {
      const res = await documentsAPI.downloadByUrl(doc.fileUrl);
      const blob = new Blob([res.data], { type: doc.fileType || 'application/octet-stream' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = doc.fileName || 'medical-document';
      a.click();
      URL.revokeObjectURL(url);
      toast.success(`Downloaded ${doc.fileName || 'document'}`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to download attached document.');
    }
  };

  const handleUploadSubmit = async (e) => {
    e.preventDefault();
    if (!uploadForm.title.trim()) {
      toast.error('Please provide a document title.');
      return;
    }
    setUploadingRecord(true);
    try {
      if (isDemoSession()) {
        const mockDoc = {
          id: `REC-DEMO-${Date.now().toString().slice(-4)}`,
          title: uploadForm.title.trim(),
          type: uploadForm.recordType,
          recordType: uploadForm.recordType,
          date: new Date().toISOString(),
          doctorName: 'Self Uploaded',
          facility: 'Patient PHR Locker',
          clinicalNotes: uploadForm.description.trim() || 'Patient-uploaded health document.',
          documents: uploadForm.file
            ? [{ fileName: uploadForm.file.name, fileType: uploadForm.file.type }]
            : [],
        };
        setRecords((prev) => [mockDoc, ...prev]);
      } else {
        const formData = new FormData();
        formData.append('title', uploadForm.title.trim());
        formData.append('recordType', uploadForm.recordType);
        formData.append('description', uploadForm.description.trim());
        if (uploadForm.file) {
          formData.append('document', uploadForm.file);
        }
        const res = await patientAPI.uploadRecord(formData);
        const created = res?.data?.record || res?.data?.data;
        if (created) {
          setRecords((prev) => [created, ...prev]);
        }
      }
      toast.success('Medical document uploaded to your health locker.');
      setUploadForm({ title: '', recordType: 'lab_report', description: '', file: null });
      setUploadModalOpen(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to upload medical document.');
    } finally {
      setUploadingRecord(false);
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Medical History Timeline</h1>
          <p className="mt-1 text-sm text-slate-600">
            Chronological view of your ABDM-linked consultations, diagnoses, lab results, and immunizations.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setUploadModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary-600 hover:bg-primary-700 px-4 py-2.5 text-sm font-bold text-white shadow-sm transition-colors self-start sm:self-auto"
        >
          <FaUpload className="h-3.5 w-3.5" aria-hidden="true" />
          Upload Medical Document
        </button>
      </div>

      {/* Filters & Search */}
      <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-card space-y-4">
        <div className="flex flex-col md:flex-row md:items-center justify-between gap-4">
          <div className="flex flex-wrap gap-2" role="group" aria-label="Filter by record type">
            {RECORD_TYPES.map((type) => (
              <button
                key={type}
                type="button"
                onClick={() => setSelectedType(type)}
                className={`rounded-lg px-3.5 py-1.5 text-xs font-semibold transition-colors ${
                  selectedType === type
                    ? 'bg-primary-600 text-white shadow-sm'
                    : 'bg-slate-100 text-slate-600 hover:bg-slate-200'
                }`}
              >
                {type}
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
              placeholder="Search condition, doctor, hospital..."
              aria-label="Search medical history"
              className="w-full rounded-xl border border-slate-300 pl-9 pr-3.5 py-2 text-sm text-slate-900 focus:border-primary-500"
            />
          </div>
        </div>
      </div>

      {/* Timeline Content */}
      {loading ? (
        <div className="py-16 flex justify-center">
          <LoadingSpinner size="lg" text="Loading medical history timeline..." />
        </div>
      ) : filteredRecords.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 px-6 text-center">
          <FaFileMedicalAlt className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
          <h2 className="mt-3 text-base font-bold text-slate-900">No medical records match</h2>
          <p className="mt-1 text-sm text-slate-500">
            Try selecting a different category or clearing your search filter.
          </p>
        </div>
      ) : (
        <div className="relative pl-6 sm:pl-8 before:absolute before:left-2.5 sm:before:left-3.5 before:top-2 before:bottom-2 before:w-0.5 before:bg-primary-200 space-y-5">
          {filteredRecords.map((rec) => (
            <article
              key={rec.id}
              className="relative rounded-2xl border border-slate-200 bg-white p-5 sm:p-6 shadow-card hover:shadow-card-hover transition-all"
            >
              <span
                className="absolute -left-[22px] sm:-left-[26px] top-6 flex h-4 w-4 items-center justify-center rounded-full bg-primary-600 ring-4 ring-primary-50"
                aria-hidden="true"
              />

              <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-slate-400">{rec.id}</span>
                    <StatusBadge status={rec.type} />
                    {rec.fhirResourceType ? (
                      <span className="rounded bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-600">
                        {rec.fhirResourceType}
                      </span>
                    ) : null}
                  </div>
                  <h2 className="mt-2 text-lg font-bold text-slate-900">{rec.title}</h2>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openRecordModal(rec)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-primary-200 bg-primary-50 px-3 py-1.5 text-xs font-semibold text-primary-700 hover:bg-primary-100 transition-colors"
                  >
                    <FaEye className="h-3.5 w-3.5" aria-hidden="true" />
                    Details
                  </button>
                  <button
                    type="button"
                    onClick={() => handleDownload(rec)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <FaDownload className="h-3.5 w-3.5" aria-hidden="true" />
                    Download
                  </button>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-x-5 gap-y-2 text-xs text-slate-600">
                <span className="inline-flex items-center gap-1.5">
                  <FaCalendarAlt className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  {formatDate(rec.date)}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FaUserMd className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  {rec.doctorName}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <FaHospital className="h-3.5 w-3.5 text-slate-400" aria-hidden="true" />
                  {rec.facility}
                </span>
              </div>

              <p className="mt-3 text-sm text-slate-700 leading-relaxed">{rec.clinicalNotes}</p>
            </article>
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
                  label: showFhir ? 'Clinical Summary' : 'View FHIR R4',
                  variant: 'warning',
                  onClick: () => handleToggleFhir(activeRecord),
                },
                {
                  label: 'Download Record',
                  variant: 'primary',
                  onClick: () => handleDownload(activeRecord),
                },
                {
                  label: 'Close',
                  variant: 'secondary',
                  onClick: () => setActiveRecord(null),
                },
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
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 rounded-xl bg-slate-50 p-4 border border-slate-200">
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-400">Record ID &amp; Date</p>
                <p className="mt-0.5 text-sm font-bold text-slate-900">
                  {activeRecord.id} &bull; {formatDate(activeRecord.date)}
                </p>
              </div>
              <div>
                <p className="text-[11px] font-semibold uppercase text-slate-400">Provider</p>
                <p className="mt-0.5 text-sm font-semibold text-slate-800">
                  {activeRecord.doctorName}
                </p>
                <p className="text-xs text-slate-500">{activeRecord.facility}</p>
              </div>
              {activeRecord.icdCode ? (
                <div className="sm:col-span-2">
                  <p className="text-[11px] font-semibold uppercase text-slate-400">ICD-10 Classification</p>
                  <p className="mt-0.5 text-xs font-semibold text-primary-700">{activeRecord.icdCode}</p>
                </div>
              ) : null}
            </div>

            <div>
              <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-1.5 flex items-center gap-1.5">
                <FaStethoscope className="h-3.5 w-3.5 text-primary-600" aria-hidden="true" />
                Clinical Summary
              </h2>
              <p className="rounded-xl border border-slate-200 p-4 text-sm text-slate-700 leading-relaxed">
                {activeRecord.clinicalNotes}
              </p>
            </div>

            {activeRecord.vitals && Object.keys(activeRecord.vitals).length > 0 ? (
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Recorded Vitals &amp; Observations
                </h2>
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                  {Object.entries(activeRecord.vitals).map(([k, v]) => (
                    <div key={k} className="rounded-lg bg-primary-50/60 border border-primary-100 p-2.5">
                      <p className="text-[10px] uppercase font-bold text-primary-700">{k}</p>
                      <p className="mt-0.5 text-sm font-bold text-slate-900">{v}</p>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}

            {activeRecord.medications && activeRecord.medications.length > 0 ? (
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Medications Mentioned
                </h2>
                <ul className="list-disc pl-5 space-y-1 text-sm text-slate-700">
                  {activeRecord.medications.map((med, i) => (
                    <li key={i}>{med}</li>
                  ))}
                </ul>
              </div>
            ) : null}

            {Array.isArray(activeRecord.documents) && activeRecord.documents.length > 0 ? (
              <div>
                <h2 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
                  Attached Clinical Documents
                </h2>
                <div className="space-y-2">
                  {activeRecord.documents.map((doc, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between rounded-lg border border-slate-200 bg-slate-50 px-3 py-2 text-xs"
                    >
                      <span className="font-semibold text-slate-700 truncate">
                        {doc.fileName || `Document ${idx + 1}`}
                      </span>
                      <button
                        type="button"
                        onClick={() => handleDownloadDocument(doc)}
                        className="rounded-md bg-primary-600 px-2.5 py-1 text-[11px] font-bold text-white hover:bg-primary-700"
                      >
                        Secure Download
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            ) : null}
          </div>
          )
        ) : null}
      </Modal>

      {/* Upload Medical Document Modal */}
      <Modal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        title="Upload Medical Document"
        size="md"
      >
        <form onSubmit={handleUploadSubmit} className="space-y-4">
          <div>
            <label htmlFor="phr-doc-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Document Title
            </label>
            <input
              id="phr-doc-title"
              type="text"
              required
              value={uploadForm.title}
              onChange={(e) => setUploadForm((p) => ({ ...p, title: e.target.value }))}
              placeholder="e.g. Cardiology Follow-Up Report"
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="phr-doc-type" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Record Category
            </label>
            <select
              id="phr-doc-type"
              value={uploadForm.recordType}
              onChange={(e) => setUploadForm((p) => ({ ...p, recordType: e.target.value }))}
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
            >
              <option value="lab_report">Lab Report</option>
              <option value="prescription">Prescription</option>
              <option value="discharge_summary">Discharge Summary</option>
              <option value="diagnosis">Diagnosis / Consultation</option>
              <option value="immunization">Immunization Record</option>
              <option value="imaging">Imaging / Scan</option>
              <option value="other">Other Medical Document</option>
            </select>
          </div>

          <div>
            <label htmlFor="phr-doc-desc" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Clinical Notes / Summary
            </label>
            <textarea
              id="phr-doc-desc"
              rows={3}
              value={uploadForm.description}
              onChange={(e) => setUploadForm((p) => ({ ...p, description: e.target.value }))}
              placeholder="Optional summary, hospital name, or key observations..."
              className="w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="phr-doc-file" className="block text-xs font-semibold text-slate-700 mb-1.5">
              File Attachment (PDF, PNG, JPG)
            </label>
            <input
              id="phr-doc-file"
              type="file"
              accept=".pdf,.png,.jpg,.jpeg,.webp,.txt,.csv,.json"
              onChange={(e) => setUploadForm((p) => ({ ...p, file: e.target.files?.[0] || null }))}
              className="w-full rounded-xl border border-dashed border-slate-300 bg-slate-50 px-3 py-2 text-xs text-slate-600"
            />
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setUploadModalOpen(false)}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={uploadingRecord}
              className="rounded-lg bg-primary-600 hover:bg-primary-700 px-5 py-2 text-sm font-bold text-white disabled:opacity-50"
            >
              {uploadingRecord ? 'Uploading...' : 'Save to Locker'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default MedicalHistory;
