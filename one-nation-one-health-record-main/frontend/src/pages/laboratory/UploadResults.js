import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaPlus, FaTrash, FaUpload, FaCheckCircle, FaFlask } from 'react-icons/fa';
import { laboratoryAPI } from '../../services/api';
import { MOCK_LAB_REQUESTS, isDemoSession } from '../../utils/mockData';
import LoadingSpinner from '../../components/shared/LoadingSpinner';

const EMPTY_PARAM = {
  name: '',
  value: '',
  unit: '',
  range: '',
  flag: 'normal',
};

const UploadResults = () => {
  const { requestId } = useParams();
  const navigate = useNavigate();

  const [requests, setRequests] = useState([]);
  const [selectedRequestId, setSelectedRequestId] = useState(requestId || '');
  const [parameters, setParameters] = useState([
    { name: 'Hemoglobin', value: '', unit: 'g/dL', range: '13.5 - 17.5', flag: 'normal' },
  ]);
  const [interpretation, setInterpretation] = useState('');
  const [isAbnormal, setIsAbnormal] = useState(false);
  const [reportFile, setReportFile] = useState(null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const loadRequests = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setRequests(MOCK_LAB_REQUESTS);
          const defaultReq =
            MOCK_LAB_REQUESTS.find((r) => r.id === requestId) || MOCK_LAB_REQUESTS[0];
          if (defaultReq) setSelectedRequestId(defaultReq.id);
        } else {
          const res = await laboratoryAPI.getTestRequests();
          const list = res?.data?.data || res?.data || [];
          setRequests(Array.isArray(list) ? list : []);
          if (requestId) {
            setSelectedRequestId(requestId);
          } else if (Array.isArray(list) && list.length > 0) {
            setSelectedRequestId(list[0].id);
          }
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to load test requisitions.');
        }
      } finally {
        setLoading(false);
      }
    };
    loadRequests();
  }, [requestId]);

  const currentRequest = useMemo(
    () => requests.find((r) => r.id === selectedRequestId) || null,
    [requests, selectedRequestId]
  );

  const handleParamChange = (idx, field, value) => {
    setParameters((prev) =>
      prev.map((row, i) => (i === idx ? { ...row, [field]: value } : row))
    );
  };

  const addParameterRow = () => {
    setParameters((prev) => [...prev, { ...EMPTY_PARAM }]);
  };

  const removeParameterRow = (idx) => {
    setParameters((prev) => prev.filter((_, i) => i !== idx));
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!selectedRequestId) {
      toast.error('Please select a test request first.');
      return;
    }

    const validParams = parameters.filter((p) => p.name.trim() && p.value.trim());
    if (validParams.length === 0) {
      toast.error('Enter at least one diagnostic parameter result.');
      return;
    }
    if (!interpretation.trim()) {
      toast.error('Please include clinical pathologist interpretation notes.');
      return;
    }

    setSubmitting(true);
    try {
      if (!isDemoSession()) {
        if (reportFile) {
          const formData = new FormData();
          formData.append('parameters', JSON.stringify(validParams));
          formData.append('interpretation', interpretation.trim());
          formData.append('isAbnormal', String(isAbnormal));
          formData.append('report', reportFile);
          await laboratoryAPI.uploadResults(selectedRequestId, formData);
        } else {
          await laboratoryAPI.uploadResults(selectedRequestId, {
            parameters: validParams,
            interpretation: interpretation.trim(),
            isAbnormal,
          });
        }
      }

      toast.success(`Diagnostic report published to ABHA locker for ${currentRequest?.patientName || selectedRequestId}.`);
      navigate('/laboratory/reports');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to upload diagnostic results.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <LoadingSpinner size="lg" text="Loading diagnostic requisitions..." />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Upload Diagnostic Test Results</h1>
        <p className="mt-1 text-sm text-slate-600">
          Enter structured quantitative assay values, add pathologist interpretation, and attach signed lab PDFs.
        </p>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {/* Select Test Requisition */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
            <FaFlask className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">1. Select Lab Order</h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-start">
            <div>
              <label htmlFor="upload-select-req" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Pending Requisition
              </label>
              <select
                id="upload-select-req"
                required
                value={selectedRequestId}
                onChange={(e) => setSelectedRequestId(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
              >
                <option value="">Choose test order...</option>
                {requests.map((req) => (
                  <option key={req.id} value={req.id}>
                    {req.id} — {req.testName} ({req.patientName})
                  </option>
                ))}
              </select>
            </div>

            {currentRequest ? (
              <div className="rounded-xl bg-slate-50 border border-slate-200 p-3.5 text-xs space-y-1">
                <p>
                  <span className="text-slate-400">Patient:</span>{' '}
                  <strong className="text-slate-900">{currentRequest.patientName}</strong> (
                  <span className="font-mono">{currentRequest.abhaId}</span>)
                </p>
                <p>
                  <span className="text-slate-400">Ordering Physician:</span>{' '}
                  <strong className="text-slate-800">{currentRequest.orderedBy}</strong> &bull;{' '}
                  <span>{currentRequest.category}</span>
                </p>
              </div>
            ) : null}
          </div>
        </section>

        {/* Quantitative Parameters */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
            <h2 className="text-lg font-bold text-slate-900">2. Test Parameter Values</h2>
            <button
              type="button"
              onClick={addParameterRow}
              className="inline-flex items-center gap-1.5 rounded-lg bg-primary-50 border border-primary-200 px-3 py-1.5 text-xs font-bold text-primary-700 hover:bg-primary-100"
            >
              <FaPlus className="h-3 w-3" aria-hidden="true" />
              Add Parameter
            </button>
          </div>

          <div className="space-y-3">
            {parameters.map((param, idx) => (
              <div
                key={idx}
                className="grid grid-cols-1 sm:grid-cols-12 gap-3 rounded-xl border border-slate-200 bg-slate-50/70 p-4 items-end"
              >
                <div className="sm:col-span-3">
                  <label htmlFor={`p-name-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Analyte / Parameter
                  </label>
                  <input
                    id={`p-name-${idx}`}
                    type="text"
                    required
                    value={param.name}
                    onChange={(e) => handleParamChange(idx, 'name', e.target.value)}
                    placeholder="e.g. TSH"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor={`p-val-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Observed Value
                  </label>
                  <input
                    id={`p-val-${idx}`}
                    type="text"
                    required
                    value={param.value}
                    onChange={(e) => handleParamChange(idx, 'value', e.target.value)}
                    placeholder="e.g. 3.12"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor={`p-unit-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Unit
                  </label>
                  <input
                    id={`p-unit-${idx}`}
                    type="text"
                    value={param.unit}
                    onChange={(e) => handleParamChange(idx, 'unit', e.target.value)}
                    placeholder="µIU/mL"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor={`p-range-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Reference Range
                  </label>
                  <input
                    id={`p-range-${idx}`}
                    type="text"
                    value={param.range}
                    onChange={(e) => handleParamChange(idx, 'range', e.target.value)}
                    placeholder="0.4 - 4.5"
                    className="w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs text-slate-900"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label htmlFor={`p-flag-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                    Flag
                  </label>
                  <select
                    id={`p-flag-${idx}`}
                    value={param.flag}
                    onChange={(e) => handleParamChange(idx, 'flag', e.target.value)}
                    className="w-full rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-xs text-slate-900"
                  >
                    <option value="normal">Normal</option>
                    <option value="high">High</option>
                    <option value="low">Low</option>
                    <option value="critical">Critical</option>
                  </select>
                </div>
                <div className="sm:col-span-1 flex justify-end">
                  {parameters.length > 1 ? (
                    <button
                      type="button"
                      onClick={() => removeParameterRow(idx)}
                      aria-label={`Remove parameter row ${idx + 1}`}
                      className="inline-flex h-9 w-9 items-center justify-center rounded-lg border border-red-200 bg-red-50 text-red-600 hover:bg-red-100"
                    >
                      <FaTrash className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ) : null}
                </div>
              </div>
            ))}
          </div>
        </section>

        {/* Interpretation & PDF Upload */}
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-4">
          <h2 className="text-lg font-bold text-slate-900 border-b border-slate-100 pb-3">
            3. Pathologist Interpretation &amp; Report Attachment
          </h2>

          <div>
            <label htmlFor="lab-interpretation" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Clinical Summary &amp; Remarks
            </label>
            <textarea
              id="lab-interpretation"
              rows={3}
              required
              value={interpretation}
              onChange={(e) => setInterpretation(e.target.value)}
              placeholder="Summarize assay findings, reference deviations, and follow-up testing guidance..."
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 items-center">
            <div>
              <label htmlFor="lab-report-file" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Signed Lab Report Document (PDF / Scan)
              </label>
              <div className="flex items-center rounded-lg border border-dashed border-slate-300 bg-slate-50 px-3.5 py-2">
                <FaUpload className="h-4 w-4 text-slate-400 mr-2 shrink-0" aria-hidden="true" />
                <input
                  id="lab-report-file"
                  type="file"
                  accept=".pdf,.png,.jpg,.jpeg"
                  onChange={(e) => setReportFile(e.target.files?.[0] || null)}
                  className="text-xs text-slate-600 file:mr-3 file:rounded-md file:border-0 file:bg-primary-50 file:px-3 file:py-1 file:text-xs file:font-semibold file:text-primary-700"
                />
              </div>
            </div>

            <label className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-3 text-xs font-semibold text-slate-800 cursor-pointer">
              <input
                type="checkbox"
                checked={isAbnormal}
                onChange={(e) => setIsAbnormal(e.target.checked)}
                className="rounded border-slate-300 text-red-600 focus:ring-red-500"
              />
              <span>Flag report with Critical / Abnormal findings alert</span>
            </label>
          </div>
        </section>

        <div className="flex justify-end gap-3">
          <button
            type="button"
            onClick={() => navigate('/laboratory/test-requests')}
            className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
          >
            Cancel
          </button>
          <button
            type="submit"
            disabled={submitting}
            className="inline-flex items-center gap-2 rounded-xl bg-healthcare-600 px-6 py-2.5 text-sm font-bold text-white shadow hover:bg-healthcare-700 disabled:opacity-50"
          >
            <FaCheckCircle className="h-4 w-4" aria-hidden="true" />
            {submitting ? 'Publishing Report...' : 'Publish FHIR Lab Report'}
          </button>
        </div>
      </form>
    </div>
  );
};

export default UploadResults;
