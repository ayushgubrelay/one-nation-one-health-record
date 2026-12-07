import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { toast } from 'react-toastify';
import {
  FaPrescriptionBottleAlt,
  FaPills,
  FaExclamationTriangle,
  FaBoxes,
  FaArrowRight,
  FaClock,
  FaClinicMedical,
} from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import { pharmacyAPI } from '../../services/api';
import {
  MOCK_PRESCRIPTIONS,
  MOCK_INVENTORY,
  formatDate,
  isDemoSession,
} from '../../utils/mockData';
import StatCard from '../../components/shared/StatCard';
import StatusBadge from '../../components/shared/StatusBadge';
import LoadingSpinner from '../../components/shared/LoadingSpinner';

const PharmacyOverview = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(true);
  const [prescriptions, setPrescriptions] = useState([]);
  const [lowStockItems, setLowStockItems] = useState([]);
  const [stats, setStats] = useState({
    authorizedPrescriptions: 0,
    dispensedCount: 0,
    lowStockCount: 0,
    totalSkus: 0,
  });

  useEffect(() => {
    const loadPharmacyOverview = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          const alerts = MOCK_INVENTORY.filter((item) => item.stock <= item.reorderLevel);
          setPrescriptions(MOCK_PRESCRIPTIONS);
          setLowStockItems(alerts);
          setStats({
            authorizedPrescriptions: MOCK_PRESCRIPTIONS.length,
            dispensedCount: MOCK_PRESCRIPTIONS.filter((p) => p.status === 'dispensed').length,
            lowStockCount: alerts.length,
            totalSkus: MOCK_INVENTORY.length,
          });
        } else {
          const [ovRes, rxRes, alertRes] = await Promise.allSettled([
            pharmacyAPI.getOverview(),
            pharmacyAPI.getPrescriptions(),
            pharmacyAPI.getLowStockAlerts(),
          ]);

          const ov = ovRes.status === 'fulfilled' ? ovRes.value?.data?.data || ovRes.value?.data : {};
          const rxList = rxRes.status === 'fulfilled' ? rxRes.value?.data?.data || rxRes.value?.data || [] : [];
          const alerts =
            alertRes.status === 'fulfilled' ? alertRes.value?.data?.data || alertRes.value?.data || [] : [];

          setPrescriptions(Array.isArray(rxList) ? rxList : []);
          setLowStockItems(Array.isArray(alerts) ? alerts : []);
          setStats({
            authorizedPrescriptions: ov?.authorizedPrescriptions ?? (Array.isArray(rxList) ? rxList.length : 0),
            dispensedCount: ov?.dispensedCount ?? 0,
            lowStockCount: ov?.lowStockCount ?? (Array.isArray(alerts) ? alerts.length : 0),
            totalSkus: ov?.totalSkus ?? 0,
          });
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to fetch pharmacy overview.');
        }
      } finally {
        setLoading(false);
      }
    };

    loadPharmacyOverview();
  }, []);

  if (loading) {
    return (
      <div className="py-16 flex justify-center">
        <LoadingSpinner size="lg" text="Loading Pharmacy Dispensary..." />
      </div>
    );
  }

  return (
    <div className="space-y-6 animate-fade-in">
      {/* Banner */}
      <section className="rounded-2xl bg-gradient-to-r from-abha-700 via-abha-600 to-primary-700 p-6 sm:p-8 text-white shadow-lg">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-6">
          <div>
            <div className="inline-flex items-center gap-2 rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-amber-100">
              <FaClinicMedical className="h-3.5 w-3.5" aria-hidden="true" />
              <span>Drug License: {user?.licenseNumber || 'Pending License Verification'}</span>
            </div>
            <h1 className="mt-3 text-2xl sm:text-3xl font-bold">
              {user?.pharmacyName || user?.name || 'ABDM Pharmacy Portal'}
            </h1>
            <p className="mt-1 text-sm text-amber-50/90 max-w-2xl">
              Verify ABDM-consented e-prescriptions, check real-time inventory availability, and dispense medications cleanly.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link
              to="/pharmacy/prescriptions"
              className="inline-flex items-center gap-2 rounded-xl bg-white px-4 py-2.5 text-sm font-bold text-abha-700 hover:bg-amber-50 shadow transition-colors"
            >
              Verify e-Prescriptions
            </Link>
            <Link
              to="/pharmacy/inventory"
              className="inline-flex items-center gap-2 rounded-xl bg-primary-600 hover:bg-primary-700 px-4 py-2.5 text-sm font-bold text-white shadow transition-colors"
            >
              Manage Inventory
            </Link>
          </div>
        </div>
      </section>

      {/* Stat Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-4 gap-5">
        <StatCard
          title="Authorized Prescriptions"
          value={stats.authorizedPrescriptions}
          icon={<FaPrescriptionBottleAlt />}
          color="blue"
          subtitle="Active patient ABDM shares"
        />
        <StatCard
          title="Prescriptions Dispensed"
          value={stats.dispensedCount}
          icon={<FaPills />}
          color="green"
          subtitle="Fulfilled & audited"
        />
        <StatCard
          title="Low Stock Alerts"
          value={stats.lowStockCount}
          icon={<FaExclamationTriangle />}
          color="red"
          subtitle="Below reorder threshold"
        />
        <StatCard
          title="Tracked Medicine SKUs"
          value={stats.totalSkus}
          icon={<FaBoxes />}
          color="orange"
          subtitle="Active batch catalogue"
        />
      </div>

      {/* Main Split */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Recent Prescriptions */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Incoming e-Prescriptions</h2>
              <p className="text-xs text-slate-500">Consented ABDM prescriptions queued for fulfillment</p>
            </div>
            <Link
              to="/pharmacy/prescriptions"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 hover:text-primary-700"
            >
              View All <FaArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {prescriptions.length === 0 ? (
            <p className="py-8 text-center text-sm text-slate-500">No consented prescriptions available.</p>
          ) : (
            <ul className="space-y-3">
              {prescriptions.slice(0, 4).map((rx) => (
                <li
                  key={rx.id}
                  className="rounded-xl border border-slate-100 bg-slate-50/70 p-4 hover:border-primary-200 transition-colors"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <p className="text-sm font-bold text-slate-900">
                        {rx.patientName} <span className="font-mono text-xs text-slate-400">({rx.id})</span>
                      </p>
                      <p className="text-xs text-slate-600 mt-0.5">
                        Prescribed by {rx.doctorName} &bull; {rx.medicines?.length || 0} item(s)
                      </p>
                    </div>
                    <StatusBadge status={rx.status} />
                  </div>
                  <div className="mt-3 flex items-center justify-between text-xs">
                    <span className="inline-flex items-center gap-1 text-slate-500">
                      <FaClock className="h-3 w-3" aria-hidden="true" />
                      Issued {formatDate(rx.date)}
                    </span>
                    {rx.status !== 'dispensed' ? (
                      <Link
                        to={`/pharmacy/dispense/${rx.id}`}
                        className="font-bold text-healthcare-700 hover:text-healthcare-800"
                      >
                        Dispense Now &rarr;
                      </Link>
                    ) : (
                      <span className="text-healthcare-600 font-semibold">Fulfilled</span>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* Low Stock Alerts */}
        <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card">
          <div className="flex items-center justify-between border-b border-slate-100 pb-3 mb-4">
            <div>
              <h2 className="text-base font-bold text-slate-900">Inventory Reorder Alerts</h2>
              <p className="text-xs text-slate-500">SKUs at or below safety threshold &amp; near expiry</p>
            </div>
            <Link
              to="/pharmacy/inventory"
              className="inline-flex items-center gap-1 text-xs font-bold text-primary-600 hover:text-primary-700"
            >
              Manage Stock <FaArrowRight className="h-3 w-3" aria-hidden="true" />
            </Link>
          </div>

          {lowStockItems.length === 0 ? (
            <div className="py-8 text-center text-sm text-healthcare-700 font-medium">
              All inventory items are adequately stocked.
            </div>
          ) : (
            <ul className="space-y-3">
              {lowStockItems.map((item) => (
                <li
                  key={item.id}
                  className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-red-100 bg-red-50/50 p-4"
                >
                  <div>
                    <p className="text-sm font-bold text-slate-900">{item.name}</p>
                    <p className="text-xs text-slate-600">
                      Batch {item.batchNo} &bull; Expires {formatDate(item.expiryDate)}
                    </p>
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="text-right">
                      <p className="text-sm font-bold text-red-700 tabular-nums">{item.stock} units</p>
                      <p className="text-[11px] text-slate-500">Min: {item.reorderLevel}</p>
                    </div>
                    <StatusBadge status={item.stock === 0 ? 'out_of_stock' : 'low_stock'} />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </div>
  );
};

export default PharmacyOverview;
