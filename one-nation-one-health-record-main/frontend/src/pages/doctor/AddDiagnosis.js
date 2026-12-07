import React, { useEffect, useState } from 'react';
import { useNavigate, useSearchParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaNotesMedical,
  FaPills,
  FaFlask,
  FaUpload,
  FaPlus,
  FaTrash,
  FaCheckCircle,
} from 'react-icons/fa';
import { doctorAPI } from '../../services/api';
import { MOCK_DOCTOR_PATIENTS, isDemoSession } from '../../utils/mockData';

const EMPTY_MEDICINE = {
  name: '',
  dosage: '',
  frequency: 'Once daily',
  duration: '7 days',
  quantity: 7,
  instructions: '',
};

const EMPTY_LAB_ORDER = {
  testName: '',
  category: 'Biochemistry',
  priority: 'Routine',
  notes: '',
};

const AddDiagnosis = () => {
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();

  const [patients, setPatients] = useState([]);
  const [selectedPatientId, setSelectedPatientId] = useState(searchParams.get('patientId') || '');
  const [title, setTitle] = useState('');
  const [icdCode, setIcdCode] = useState('');
  const [clinicalNotes, setClinicalNotes] = useState('');
  const [followUpDate, setFollowUpDate] = useState('');
  const [medicines, setMedicines] = useState([{ ...EMPTY_MEDICINE }]);
  const [labOrders, setLabOrders] = useState([]);
  const [attachment, setAttachment] = useState(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const loadPatients = async () => {
      try {
        if (isDemoSession()) {
          const consented = MOCK_DOCTOR_PATIENTS.filter((p) => p.consentStatus === 'granted');
          setPatients(consented);
          if (!searchParams.get('patientId') && consented.length > 0) {
            setSelectedPatientId(consented[0].id);
          }
        } else {
          const res = await doctorAPI.getAuthorizedPatients();
          const list = res?.data?.data || res?.data || [];
          setPatients(Array.isArray(list) ? list : []);
          if (!searchParams.get('patientId') && Array.isArray(list) && list.length > 0) {
            setSelectedPatientId(list[0].id);
          }
        }
      } catch {
        // Fallback silently
      }
    };
    loadPatients();
  }, [searchParams]);

  const handleMedicineChange = (idx, field, value) => {
    setMedicines((prev) =>
      prev.map((med, i) => (i === idx ? { ...med, [field]: value } : med))
    );
  };

  const addMedicineRow = () => {
    setMedicines((prev) => [...prev, { ...EMPTY_MEDICINE }]);
  };

  const removeMedicineRow = (idx) => {
    setMedicines((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleLabChange = (idx, field, value) => {
    setLabOrders((prev) =>
      prev.map((order, i) => (i === idx ? { ...order, [field]: value } : order))
    );
  };

  const addLabRow = () => {
    setLabOrders((prev) => [...prev, { ...EMPTY_LAB_ORDER }]);
  };

  const removeLabRow = (idx) => {
    setLabOrders((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedPatientId) {
      toast.error('Please select a patient.');
      return;
    }
    if (!title.trim() || !clinicalNotes.trim()) {
      toast.error('Diagnosis summary and clinical notes are required.');
      return;
    }

    const validMedicines = medicines.filter((m) => m.name.trim());
    const validLabOrders = labOrders.filter((l) => l.testName.trim());

    setSubmitting(true);
    try {
      if (!isDemoSession()) {
        if (attachment) {
          const formData = new FormData();
          formData.append('patientId', selectedPatientId);
          formData.append('title', title.trim());
          formData.append('icdCode', icdCode.trim());
          formData.append('clinicalNotes', clinicalNotes.trim());
          formData.append('followUpDate', followUpDate);
          formData.append('medicines', JSON.stringify(validMedicines));
          formData.append('labOrders', JSON.stringify(validLabOrders));
          formData.append('document', attachment);
          await doctorAPI.addDiagnosis(formData);
        } else {
          await doctorAPI.addDiagnosis({
            patientId: selectedPatientId,
            title: title.trim(),
            icdCode: icdCode.trim(),
            clinicalNotes: clinicalNotes.trim(),
            followUpDate,
            medicines: validMedicines,
            labOrders: validLabOrders,
          });
        }
      }

      toast.success('Diagnosis, e-Prescription, and lab orders published to patient ABHA locker.');
      navigate(`/doctor/patient-records/${selectedPatientId}`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to save clinical diagnosis.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Record Clinical Diagnosis &amp; e-Prescription</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create a FHIR-structured encounter note, prescribe medications, and order diagnostic tests.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Patient & Clinical Assessment */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <FaNotesMedical className="h-4 w-4 text-primary-600" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">1. Patient &amp; Diagnosis Assessment</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            <div>
              <label htmlFor="diag-patient" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Select Patient (Consented)
              </label>
              <select
                id="diag-patient"
                value={selectedPatientId}
                onChange={(e) => setSelectedPatientId(e.target.value)}
                required
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              >
                <option value="">Choose a patient...</option>
                {patients.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} — ABHA: {p.abhaId}
                  </option>
                ))}
              </select>
            </div>

            <div>
              <label htmlFor="diag-icd" className="block text-xs font-semibold text-slate-700 mb-1.5">
                ICD-10 Code (Optional)
              </label>
              <input
                id="diag-icd"
                type="text"
                value={icdCode}
                onChange={(e) => setIcdCode(e.target.value)}
                placeholder="e.g. E11.9 - Type 2 Diabetes Mellitus"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="diag-title" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Primary Diagnosis / Chief Complaint
              </label>
              <input
                id="diag-title"
                type="text"
                required
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="e.g. Essential Hypertension Follow-up & Glycemic Evaluation"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div className="md:col-span-2">
              <label htmlFor="diag-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Clinical Observations, Vitals &amp; Care Plan
              </label>
              <textarea
                id="diag-notes"
                rows={4}
                required
                value={clinicalNotes}
                onChange={(e) => setClinicalNotes(e.target.value)}
                placeholder="Document presenting symptoms, physical examination, vitals, and dietary/lifestyle advice..."
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="diag-followup" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Recommended Follow-Up Date
              </label>
              <input
                id="diag-followup"
                type="date"
                value={followUpDate}
                onChange={(e) => setFollowUpDate(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              />
            </div>

            <div>
              <label htmlFor="diag-file" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Attach Clinical Document / Scan (PDF/Image)
              </label>
              <div className="relative flex items-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2">
                <FaUpload className="h-4 w-4 text-slate-400 mr-2 shrink-0" aria-hidden="true" />
                <input
                  id="diag-file"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(e) => setAttachment(e.target.files?.[0] || null)}
                  className="text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-primary-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-primary-700"
                />
              </div>
            </div>
          </div>
        </section>

        {/* Dynamic Medicines Section */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FaPills className="h-4 w-4 text-healthcare-600" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900">2. e-Prescription Medications</h2>
            </div>
            <button
              type="button"
              onClick={addMedicineRow}
              className="inline-flex items-center gap-1.5 rounded-lg bg-healthcare-50 border border-healthcare-200 px-3 py-1.5 text-xs font-bold text-healthcare-700 hover:bg-healthcare-100"
            >
              <FaPlus className="h-3 w-3" aria-hidden="true" />
              Add Medicine
            </button>
          </div>

          {medicines.length === 0 ? (
            <p className="text-xs text-slate-500 py-2">
              No medications added. Click &ldquo;Add Medicine&rdquo; if writing a prescription.
            </p>
          ) : (
            <div className="space-y-3">
              {medicines.map((med, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 items-end"
                >
                  <div className="sm:col-span-3">
                    <label htmlFor={`med-name-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Medicine Name
                    </label>
                    <input
                      id={`med-name-${idx}`}
                      type="text"
                      value={med.name}
                      onChange={(e) => handleMedicineChange(idx, 'name', e.target.value)}
                      placeholder="e.g. Metformin SR"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor={`med-dose-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Dosage
                    </label>
                    <input
                      id={`med-dose-${idx}`}
                      type="text"
                      value={med.dosage}
                      onChange={(e) => handleMedicineChange(idx, 'dosage', e.target.value)}
                      placeholder="500mg"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor={`med-freq-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Frequency
                    </label>
                    <select
                      id={`med-freq-${idx}`}
                      value={med.frequency}
                      onChange={(e) => handleMedicineChange(idx, 'frequency', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                    >
                      <option value="Once daily">Once daily</option>
                      <option value="Twice daily">Twice daily</option>
                      <option value="Thrice daily">Thrice daily</option>
                      <option value="At bedtime">At bedtime</option>
                      <option value="SOS">SOS (As needed)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor={`med-dur-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Duration
                    </label>
                    <input
                      id={`med-dur-${idx}`}
                      type="text"
                      value={med.duration}
                      onChange={(e) => handleMedicineChange(idx, 'duration', e.target.value)}
                      placeholder="30 days"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-2">
                    <label htmlFor={`med-qty-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Quantity
                    </label>
                    <input
                      id={`med-qty-${idx}`}
                      type="number"
                      min={1}
                      value={med.quantity}
                      onChange={(e) => handleMedicineChange(idx, 'quantity', Number(e.target.value))}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeMedicineRow(idx)}
                      aria-label={`Remove medicine row ${idx + 1}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                    >
                      <FaTrash className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Dynamic Lab Test Orders */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <div className="flex items-center gap-2">
              <FaFlask className="h-4 w-4 text-indigo-600" aria-hidden="true" />
              <h2 className="text-lg font-bold text-slate-900">3. Diagnostic Lab Orders (Optional)</h2>
            </div>
            <button
              type="button"
              onClick={addLabRow}
              className="inline-flex items-center gap-1.5 rounded-lg bg-indigo-50 border border-indigo-200 px-3 py-1.5 text-xs font-bold text-indigo-700 hover:bg-indigo-100"
            >
              <FaPlus className="h-3 w-3" aria-hidden="true" />
              Order Lab Test
            </button>
          </div>

          {labOrders.length === 0 ? (
            <p className="text-xs text-slate-500 py-1">
              No diagnostic tests ordered for this encounter. Click &ldquo;Order Lab Test&rdquo; to request pathology or imaging.
            </p>
          ) : (
            <div className="space-y-3">
              {labOrders.map((order, idx) => (
                <div
                  key={idx}
                  className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 items-end"
                >
                  <div className="sm:col-span-5">
                    <label htmlFor={`lab-name-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Test / Panel Name
                    </label>
                    <input
                      id={`lab-name-${idx}`}
                      type="text"
                      value={order.testName}
                      onChange={(e) => handleLabChange(idx, 'testName', e.target.value)}
                      placeholder="e.g. HbA1c & Fasting Lipid Profile"
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    />
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor={`lab-cat-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Category
                    </label>
                    <select
                      id={`lab-cat-${idx}`}
                      value={order.category}
                      onChange={(e) => handleLabChange(idx, 'category', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="Biochemistry">Biochemistry</option>
                      <option value="Hematology">Hematology</option>
                      <option value="Microbiology">Microbiology</option>
                      <option value="Pathology">Pathology</option>
                      <option value="Radiology">Radiology</option>
                    </select>
                  </div>
                  <div className="sm:col-span-3">
                    <label htmlFor={`lab-pri-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                      Priority
                    </label>
                    <select
                      id={`lab-pri-${idx}`}
                      value={order.priority}
                      onChange={(e) => handleLabChange(idx, 'priority', e.target.value)}
                      className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                    >
                      <option value="Routine">Routine</option>
                      <option value="Urgent">Urgent</option>
                      <option value="STAT">STAT (Emergency)</option>
                    </select>
                  </div>
                  <div className="sm:col-span-1 flex justify-end">
                    <button
                      type="button"
                      onClick={() => removeLabRow(idx)}
                      aria-label={`Remove lab order row ${idx + 1}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                    >
                      <FaTrash className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Submit Bar */}
        <div className="flex flex-wrap items-center justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate('/doctor')}
            className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-6 py-2.5 text-sm font-bold text-white shadow hover:bg-primary-700 disabled:opacity-50"
          >
            <FaCheckCircle className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Publishing FHIR Record...' : 'Sign & Publish Record'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default AddDiagnosis;
