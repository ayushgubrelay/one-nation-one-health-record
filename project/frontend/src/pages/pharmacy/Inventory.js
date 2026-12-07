import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FaPlus, FaBoxes, FaEdit, FaExclamationTriangle } from 'react-icons/fa';
import { differenceInDays, parseISO } from 'date-fns';
import { pharmacyAPI } from '../../services/api';
import { MOCK_INVENTORY, formatDate, isDemoSession } from '../../utils/mockData';
import DataTable from '../../components/shared/DataTable';
import StatusBadge from '../../components/shared/StatusBadge';
import Modal from '../../components/shared/Modal';

const EMPTY_MED_FORM = {
  name: '',
  genericName: '',
  category: 'Antibiotic',
  batchNo: '',
  stock: 50,
  reorderLevel: 30,
  expiryDate: '2027-12-31',
  unitPrice: 10,
};

const getStockStatus = (item) => {
  if (item.stock <= 0) return 'out_of_stock';
  if (item.stock <= item.reorderLevel) return 'low_stock';
  try {
    const daysLeft = differenceInDays(parseISO(item.expiryDate), new Date());
    if (daysLeft < 0) return 'expired';
    if (daysLeft <= 60) return 'expiring_soon';
  } catch {
    // ignore invalid date
  }
  return 'in_stock';
};

const Inventory = () => {
  const [items, setItems] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filterMode, setFilterMode] = useState('all');

  const [addModalOpen, setAddModalOpen] = useState(false);
  const [newMed, setNewMed] = useState(EMPTY_MED_FORM);
  const [savingNew, setSavingNew] = useState(false);

  const [stockTarget, setStockTarget] = useState(null);
  const [updatedStock, setUpdatedStock] = useState(0);
  const [updatingStock, setUpdatingStock] = useState(false);

  useEffect(() => {
    const loadInventory = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setItems(MOCK_INVENTORY);
        } else {
          const res = await pharmacyAPI.getInventory();
          const list = res?.data?.data || res?.data || [];
          setItems(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to fetch pharmacy inventory.');
        }
      } finally {
        setLoading(false);
      }
    };
    loadInventory();
  }, []);

  const handleAddMedicine = async (e) => {
    e.preventDefault();
    setSavingNew(true);
    try {
      let created = {
        ...newMed,
        id: `MED-${Math.floor(10 + Math.random() * 89)}`,
        stock: Number(newMed.stock),
        reorderLevel: Number(newMed.reorderLevel),
        unitPrice: Number(newMed.unitPrice),
      };
      if (!isDemoSession()) {
        const res = await pharmacyAPI.addMedicine(created);
        created = res?.data?.data || res?.data || created;
      }
      setItems((prev) => [created, ...prev]);
      toast.success(`${created.name} added to inventory.`);
      setNewMed(EMPTY_MED_FORM);
      setAddModalOpen(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to add medicine.');
    } finally {
      setSavingNew(false);
    }
  };

  const handleUpdateStock = async (e) => {
    e.preventDefault();
    if (!stockTarget) return;
    setUpdatingStock(true);
    try {
      if (!isDemoSession()) {
        await pharmacyAPI.updateStock(stockTarget.id, { stock: Number(updatedStock) });
      }
      setItems((prev) =>
        prev.map((m) =>
          m.id === stockTarget.id ? { ...m, stock: Math.max(0, Number(updatedStock)) } : m
        )
      );
      toast.success(`Updated stock for ${stockTarget.name}.`);
      setStockTarget(null);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update stock.');
    } finally {
      setUpdatingStock(false);
    }
  };

  const filteredItems = items.filter((item) => {
    const status = getStockStatus(item);
    if (filterMode === 'low') return status === 'low_stock' || status === 'out_of_stock';
    if (filterMode === 'expiring') return status === 'expiring_soon' || status === 'expired';
    return true;
  });

  const columns = [
    {
      header: 'Medicine & Generic',
      accessor: 'name',
      render: (row) => (
        <div>
          <p className="font-bold text-slate-900">{row.name}</p>
          <p className="text-xs text-slate-500">
            {row.genericName} &bull; {row.category}
          </p>
        </div>
      ),
    },
    {
      header: 'Batch No.',
      accessor: 'batchNo',
      render: (row) => <span className="font-mono text-xs text-slate-700">{row.batchNo}</span>,
    },
    {
      header: 'Stock Qty',
      accessor: 'stock',
      render: (row) => {
        const isLow = row.stock <= row.reorderLevel;
        return (
          <div className="flex items-center gap-1.5">
            {isLow ? (
              <FaExclamationTriangle className="h-3.5 w-3.5 text-red-600" aria-hidden="true" />
            ) : null}
            <span className={`font-bold tabular-nums ${isLow ? 'text-red-700' : 'text-slate-900'}`}>
              {row.stock}
            </span>
            <span className="text-[11px] text-slate-400">/ min {row.reorderLevel}</span>
          </div>
        );
      },
    },
    {
      header: 'Expiry Date',
      accessor: 'expiryDate',
      render: (row) => <span className="text-xs text-slate-700">{formatDate(row.expiryDate)}</span>,
    },
    {
      header: 'Unit Price',
      accessor: 'unitPrice',
      render: (row) => <span className="font-semibold text-slate-800">₹{Number(row.unitPrice).toFixed(2)}</span>,
    },
    {
      header: 'Status',
      key: 'status',
      sortable: false,
      render: (row) => <StatusBadge status={getStockStatus(row)} />,
    },
    {
      header: 'Update',
      key: 'actions',
      sortable: false,
      render: (row) => (
        <button
          type="button"
          onClick={() => {
            setStockTarget(row);
            setUpdatedStock(row.stock);
          }}
          className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
        >
          <FaEdit className="h-3 w-3 text-primary-600" aria-hidden="true" />
          Stock
        </button>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Pharmacy Inventory &amp; Batch Control</h1>
          <p className="mt-1 text-sm text-slate-600">
            Monitor medicine stock thresholds, expiration dates, and replenish low-inventory batches.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-bold text-white shadow hover:bg-primary-700 transition-colors"
        >
          <FaPlus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Medicine Batch
        </button>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap gap-2">
        {[
          { id: 'all', label: `All Batches (${items.length})` },
          {
            id: 'low',
            label: `Low / Out of Stock (${items.filter((i) => i.stock <= i.reorderLevel).length})`,
          },
          { id: 'expiring', label: 'Expiring Soon / Expired' },
        ].map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => setFilterMode(tab.id)}
            className={`rounded-full px-4 py-1.5 text-xs font-semibold transition-colors ${
              filterMode === tab.id
                ? 'bg-primary-600 text-white shadow-sm'
                : 'bg-white border border-slate-200 text-slate-600 hover:bg-slate-50'
            }`}
          >
            {tab.label}
          </button>
        ))}
      </div>

      <DataTable
        caption="Pharmacy medicine inventory table"
        columns={columns}
        data={filteredItems}
        loading={loading}
        searchPlaceholder="Search medicine name, generic, category, or batch..."
        emptyMessage="No inventory items found"
        emptyIcon={<FaBoxes className="h-6 w-6" aria-hidden="true" />}
      />

      {/* Add Medicine Modal */}
      <Modal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Add New Medicine Batch"
        size="lg"
      >
        <form onSubmit={handleAddMedicine} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="med-add-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Brand / Medicine Name
              </label>
              <input
                id="med-add-name"
                type="text"
                required
                value={newMed.name}
                onChange={(e) => setNewMed((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Amoxicillin 500mg"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="med-add-generic" className="block text-xs font-semibold text-slate-700 mb-1">
                Generic Composition
              </label>
              <input
                id="med-add-generic"
                type="text"
                required
                value={newMed.genericName}
                onChange={(e) => setNewMed((p) => ({ ...p, genericName: e.target.value }))}
                placeholder="e.g. Amoxicillin Trihydrate"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="med-add-cat" className="block text-xs font-semibold text-slate-700 mb-1">
                Therapeutic Category
              </label>
              <select
                id="med-add-cat"
                value={newMed.category}
                onChange={(e) => setNewMed((p) => ({ ...p, category: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              >
                <option value="Antibiotic">Antibiotic</option>
                <option value="Antidiabetic">Antidiabetic</option>
                <option value="Antihypertensive">Antihypertensive</option>
                <option value="Cardiovascular">Cardiovascular</option>
                <option value="Analgesic">Analgesic</option>
                <option value="Supplement">Supplement</option>
              </select>
            </div>
            <div>
              <label htmlFor="med-add-batch" className="block text-xs font-semibold text-slate-700 mb-1">
                Batch Number
              </label>
              <input
                id="med-add-batch"
                type="text"
                required
                value={newMed.batchNo}
                onChange={(e) => setNewMed((p) => ({ ...p, batchNo: e.target.value }))}
                placeholder="e.g. B-AMX-502"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="med-add-stock" className="block text-xs font-semibold text-slate-700 mb-1">
                Initial Stock Quantity
              </label>
              <input
                id="med-add-stock"
                type="number"
                min={0}
                required
                value={newMed.stock}
                onChange={(e) => setNewMed((p) => ({ ...p, stock: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="med-add-reorder" className="block text-xs font-semibold text-slate-700 mb-1">
                Reorder Threshold
              </label>
              <input
                id="med-add-reorder"
                type="number"
                min={1}
                required
                value={newMed.reorderLevel}
                onChange={(e) => setNewMed((p) => ({ ...p, reorderLevel: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="med-add-exp" className="block text-xs font-semibold text-slate-700 mb-1">
                Expiry Date
              </label>
              <input
                id="med-add-exp"
                type="date"
                required
                value={newMed.expiryDate}
                onChange={(e) => setNewMed((p) => ({ ...p, expiryDate: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="med-add-price" className="block text-xs font-semibold text-slate-700 mb-1">
                Unit Price (INR)
              </label>
              <input
                id="med-add-price"
                type="number"
                step="0.01"
                min={0}
                required
                value={newMed.unitPrice}
                onChange={(e) => setNewMed((p) => ({ ...p, unitPrice: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
          </div>

          <div className="flex justify-end gap-3 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick={() => setAddModalOpen(false)}
              className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={savingNew}
              className="rounded-lg bg-primary-600 px-5 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
            >
              {savingNew ? 'Adding...' : 'Add Medicine'}
            </button>
          </div>
        </form>
      </Modal>

      {/* Update Stock Modal */}
      <Modal
        isOpen={Boolean(stockTarget)}
        onClose={() => setStockTarget(null)}
        title={`Update Stock — ${stockTarget?.name || ''}`}
        size="sm"
      >
        {stockTarget ? (
          <form onSubmit={handleUpdateStock} className="space-y-4">
            <p className="text-xs text-slate-600">
              Batch <strong className="font-mono">{stockTarget.batchNo}</strong> &bull; Reorder Level:{' '}
              <strong>{stockTarget.reorderLevel}</strong> units
            </p>
            <div>
              <label htmlFor="stock-qty-input" className="block text-xs font-semibold text-slate-700 mb-1.5">
                Available Units in Stock
              </label>
              <input
                id="stock-qty-input"
                type="number"
                min={0}
                required
                value={updatedStock}
                onChange={(e) => setUpdatedStock(e.target.value)}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-bold text-slate-900"
              />
            </div>

            <div className="flex justify-end gap-3 pt-2 border-t border-slate-100">
              <button
                type="button"
                onClick={() => setStockTarget(null)}
                className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={updatingStock}
                className="rounded-lg bg-primary-600 px-5 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
              >
                {updatingStock ? 'Saving...' : 'Update Stock'}
              </button>
            </div>
          </form>
        ) : null}
      </Modal>
    </div>
  );
};

export default Inventory;
