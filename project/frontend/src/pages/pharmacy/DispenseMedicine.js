import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaPills,
  FaCheckCircle,
  FaExclamationCircle,
  FaUserCheck,
  FaIdCard,
} from 'react-icons/fa';
import { pharmacyAPI } from '../../services/api';
import {
  MOCK_PRESCRIPTIONS,
  MOCK_INVENTORY,
  formatDate,
  isDemoSession,
} from '../../utils/mockData';
import StatusBadge from '../../components/shared/StatusBadge';
import LoadingSpinner from '../../components/shared/LoadingSpinner';

const DispenseMedicine = () => {
  const { prescriptionId } = useParams();
  const navigate = useNavigate();

  const [prescriptions, setPrescriptions] = useState([]);
  const [inventory, setInventory] = useState([]);
  const [selectedRxId, setSelectedRxId] = useState(prescriptionId || '');
  const [dispenseQty, setDispenseQty] = useState({});
  const [counselingNotes, setCounselingNotes] = useState('');
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    const loadData = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setPrescriptions(MOCK_PRESCRIPTIONS);
          setInventory(MOCK_INVENTORY);
          const defaultRx =
            MOCK_PRESCRIPTIONS.find((r) => r.id === prescriptionId) ||
            MOCK_PRESCRIPTIONS.find((r) => r.status !== 'dispensed') ||
            MOCK_PRESCRIPTIONS[0];
          if (defaultRx) setSelectedRxId(defaultRx.id);
        } else {
          const [rxRes, invRes] = await Promise.all([
            pharmacyAPI.getPrescriptions(),
            pharmacyAPI.getInventory(),
          ]);
          const rxList = rxRes?.data?.data || rxRes?.data || [];
          const invList = invRes?.data?.data || invRes?.data || [];
          setPrescriptions(Array.isArray(rxList) ? rxList : []);
          setInventory(Array.isArray(invList) ? invList : []);
          if (prescriptionId) {
            setSelectedRxId(prescriptionId);
          } else if (Array.isArray(rxList) && rxList.length > 0) {
            const firstPending = rxList.find((r) => r.status !== 'dispensed') || rxList[0];
            setSelectedRxId(firstPending.id);
          }
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Failed to load prescription or stock data.');
        }
      } finally {
        setLoading(false);
      }
    };
    loadData();
  }, [prescriptionId]);

  const currentRx = useMemo(
    () => prescriptions.find((r) => r.id === selectedRxId) || null,
    [prescriptions, selectedRxId]
  );

  // Sync default dispense quantities when selected Rx changes
  useEffect(() => {
    if (!currentRx) return;
    const defaults = {};
    (currentRx.medicines || []).forEach((med, idx) => {
      defaults[idx] = med.quantity || 1;
    });
    setDispenseQty(defaults);
  }, [currentRx]);

  const lineItems = useMemo(() => {
    if (!currentRx) return [];
    const findInventoryMatch = (medName) => {
      const lower = String(medName || '').toLowerCase();
      return inventory.find(
        (item) =>
          item.name.toLowerCase() === lower ||
          item.name.toLowerCase().includes(lower.split(' ')[0]) ||
          lower.includes(item.genericName?.toLowerCase() || '')
      );
    };

    return (currentRx.medicines || []).map((med, idx) => {
      const stockItem = findInventoryMatch(med.name);
      const requested = Number(dispenseQty[idx] ?? med.quantity ?? 1);
      const available = stockItem?.stock ?? 0;
      const sufficient = Boolean(stockItem) && available >= requested && requested > 0;
      const subtotal = stockItem ? (stockItem.unitPrice * requested).toFixed(2) : '0.00';
      return {
        idx,
        med,
        stockItem,
        requested,
        available,
        sufficient,
        subtotal,
      };
    });
  }, [currentRx, inventory, dispenseQty]);

  const totalCost = lineItems.reduce((sum, item) => sum + Number(item.subtotal), 0).toFixed(2);
  const canDispense =
    currentRx &&
    currentRx.status !== 'dispensed' &&
    lineItems.length > 0 &&
    lineItems.some((item) => item.sufficient && item.requested > 0);

  const handleConfirmDispense = async (e) => {
    e.preventDefault();
    if (!currentRx) return;
    if (!canDispense) {
      toast.error('No in-stock medicines selected to dispense.');
      return;
    }

    setSubmitting(true);
    try {
      const dispensedItems = lineItems
        .filter((i) => i.requested > 0 && i.stockItem)
        .map((i) => ({
          medicineId: i.stockItem.id,
          name: i.med.name,
          quantity: i.requested,
        }));

      if (!isDemoSession()) {
        await pharmacyAPI.dispenseMedicine(currentRx.id, {
          items: dispensedItems,
          counselingNotes,
        });
      }

      setPrescriptions((prev) =>
        prev.map((rx) =>
          rx.id === currentRx.id
            ? { ...rx, status: 'dispensed', verifiedByPharmacy: true }
            : rx
        )
      );
      toast.success(`Medications dispensed for ${currentRx.patientName} (${currentRx.id}).`);
      navigate('/pharmacy/prescriptions');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Dispensation failed.');
    } finally {
      setSubmitting(false);
    }
  };

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <LoadingSpinner size="lg" text="Checking e-prescription and pharmacy inventory..." />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Dispense Medication</h1>
          <p className="mt-1 text-sm text-slate-600">
            Cross-check prescribed formulations against live batch stock and record ABDM dispensation.
          </p>
        </div>

        <div className="w-full sm:w-80">
          <label htmlFor="select-dispense-rx" className="block text-xs font-semibold text-slate-700 mb-1">
            Active Prescription
          </label>
          <select
            id="select-dispense-rx"
            value={selectedRxId}
            onChange={(e) => setSelectedRxId(e.target.value)}
            className="w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900"
          >
            {prescriptions.map((rx) => (
              <option key={rx.id} value={rx.id}>
                {rx.id} — {rx.patientName} ({rx.status})
              </option>
            ))}
          </select>
        </div>
      </div>

      {!currentRx ? (
        <div className="rounded-2xl border border-dashed border-slate-300 bg-white p-12 text-center">
          <p className="text-sm font-semibold text-slate-800">Select a prescription to begin dispensing.</p>
        </div>
      ) : (
        <form onSubmit={handleConfirmDispense} className="space-y-6">
          {/* Patient & Doctor Summary */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
            <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-lg font-bold text-slate-900">{currentRx.patientName}</h2>
                  <StatusBadge status={currentRx.status} />
                </div>
                <div className="mt-1 flex flex-wrap items-center gap-4 text-xs text-slate-600">
                  <span className="inline-flex items-center gap-1 font-mono text-primary-700">
                    <FaIdCard className="h-3.5 w-3.5" aria-hidden="true" />
                    ABHA: {currentRx.abhaId}
                  </span>
                  <span>
                    <FaUserCheck className="inline h-3.5 w-3.5 mr-1 text-healthcare-600" aria-hidden="true" />
                    Prescriber: {currentRx.doctorName} ({currentRx.hospital})
                  </span>
                </div>
              </div>
              <div className="text-right text-xs text-slate-500">
                <p>
                  Rx ID: <strong className="font-mono text-slate-800">{currentRx.id}</strong>
                </p>
                <p>Valid Until: {formatDate(currentRx.validUntil)}</p>
              </div>
            </div>

            <p className="mt-3 text-xs text-slate-600">
              <strong className="text-slate-800">Diagnosis:</strong> {currentRx.diagnosis}
            </p>
          </div>

          {/* Availability Check & Quantities */}
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-4">
            <h2 className="text-base font-bold text-slate-900 flex items-center gap-2">
              <FaPills className="h-4 w-4 text-healthcare-600" aria-hidden="true" />
              Medicine Availability &amp; Batch Fulfillment
            </h2>

            <div className="space-y-3">
              {lineItems.map(({ idx, med, stockItem, requested, available, sufficient, subtotal }) => (
                <div
                  key={idx}
                  className={`rounded-xl border p-4 flex flex-col lg:flex-row lg:items-center justify-between gap-4 ${
                    sufficient
                      ? 'border-slate-200 bg-slate-50/60'
                      : 'border-red-200 bg-red-50/40'
                  }`}
                >
                  <div className="space-y-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <p className="text-sm font-bold text-slate-900">{med.name}</p>
                      {sufficient ? (
                        <span className="inline-flex items-center gap-1 rounded-full bg-healthcare-100 px-2 py-0.5 text-[11px] font-semibold text-healthcare-800">
                          <FaCheckCircle className="h-3 w-3" aria-hidden="true" />
                          In Stock ({available} units)
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-semibold text-red-800">
                          <FaExclamationCircle className="h-3 w-3" aria-hidden="true" />
                          {stockItem ? `Insufficient Stock (${available} avail.)` : 'Not in Inventory'}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-600">
                      {med.dosage} &bull; {med.frequency} &bull; {med.duration}
                      {med.instructions ? ` — ${med.instructions}` : ''}
                    </p>
                    {stockItem ? (
                      <p className="text-[11px] text-slate-500">
                        Batch: {stockItem.batchNo} &bull; Exp: {formatDate(stockItem.expiryDate)} &bull; Rate: ₹
                        {stockItem.unitPrice.toFixed(2)}/unit
                      </p>
                    ) : null}
                  </div>

                  <div className="flex items-center gap-4">
                    <div>
                      <label htmlFor={`disp-qty-${idx}`} className="block text-[11px] font-semibold text-slate-600 mb-1">
                        Dispense Qty
                      </label>
                      <input
                        id={`disp-qty-${idx}`}
                        type="number"
                        min={0}
                        max={available || med.quantity}
                        disabled={currentRx.status === 'dispensed'}
                        value={requested}
                        onChange={(e) =>
                          setDispenseQty((prev) => ({
                            ...prev,
                            [idx]: Math.max(0, Number(e.target.value)),
                          }))
                        }
                        className="w-24 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-900"
                      />
                    </div>
                    <div className="text-right min-w-[80px]">
                      <p className="text-[11px] text-slate-400">Subtotal</p>
                      <p className="text-sm font-bold text-slate-900">₹{subtotal}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-3 border-t border-slate-100">
              <div>
                <label htmlFor="counseling-notes" className="block text-xs font-semibold text-slate-700 mb-1.5">
                  Pharmacist Counseling / Dispense Notes
                </label>
                <input
                  id="counseling-notes"
                  type="text"
                  value={counselingNotes}
                  onChange={(e) => setCounselingNotes(e.target.value)}
                  placeholder="e.g. Patient counseled on after-meal administration"
                  className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
                />
              </div>

              <div className="flex items-center justify-between rounded-xl bg-slate-50 border border-slate-200 px-5 py-3">
                <span className="text-sm font-semibold text-slate-700">Estimated Total Payable</span>
                <span className="text-2xl font-bold text-primary-700 tabular-nums">₹{totalCost}</span>
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                type="button"
                onClick={() => navigate('/pharmacy/prescriptions')}
                className="rounded-xl border border-slate-300 bg-white px-5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Back to List
              </button>
              <button
                type="submit"
                disabled={!canDispense || submitting}
                className="inline-flex items-center gap-2 rounded-xl bg-healthcare-600 px-6 py-2.5 text-sm font-bold text-white shadow hover:bg-healthcare-700 disabled:opacity-50 disabled:cursor-not-allowed"
              >
                <FaCheckCircle className="h-4 w-4" aria-hidden="true" />
                {currentRx.status === 'dispensed'
                  ? 'Already Dispensed'
                  : submitting
                    ? 'Recording Dispense...'
                    : 'Confirm & Dispense Medicines'}
              </button>
            </div>
          </div>
        </form>
      )}
    </div>
  );
};

export default DispenseMedicine;
