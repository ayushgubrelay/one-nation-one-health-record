import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FaHospital, FaPlus, FaCheckCircle } from 'react-icons/fa';
import { adminAPI } from '../../services/api';
import { MOCK_INSTITUTIONS, isDemoSession } from '../../utils/mockData';
import DataTable from '../../components/shared/DataTable';
import StatusBadge from '../../components/shared/StatusBadge';
import Modal from '../../components/shared/Modal';

const EMPTY_INST = {
  name: '',
  type: 'Hospital',
  hfrId: '',
  registrationNumber: '',
  city: '',
  state: '',
  contactEmail: '',
  phone: '',
};

const InstitutionManagement = () => {
  const [institutions, setInstitutions] = useState([]);
  const [loading, setLoading] = useState(true);
  const [addModalOpen, setAddModalOpen] = useState(false);
  const [formData, setFormData] = useState(EMPTY_INST);
  const [saving, setSaving] = useState(false);
  const [verifyingId, setVerifyingId] = useState('');

  useEffect(() => {
    const loadInstitutions = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setInstitutions(MOCK_INSTITUTIONS);
        } else {
          const res = await adminAPI.getInstitutions();
          const list = res?.data?.data || res?.data || [];
          setInstitutions(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to load healthcare institutions.');
        }
      } finally {
        setLoading(false);
      }
    };
    loadInstitutions();
  }, []);

  const handleAddInstitution = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      let created = {
        ...formData,
        id: `INST-${Math.floor(10 + Math.random() * 89)}`,
        verified: false,
        status: 'pending',
      };
      if (!isDemoSession()) {
        const res = await adminAPI.addInstitution(formData);
        created = res?.data?.data || res?.data || created;
      }
      setInstitutions((prev) => [created, ...prev]);
      toast.success(`${created.name} onboarded to HFR directory.`);
      setFormData(EMPTY_INST);
      setAddModalOpen(false);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to register institution.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyInstitution = async (inst) => {
    setVerifyingId(inst.id);
    try {
      if (!isDemoSession()) {
        await adminAPI.verifyInstitution(inst.id, { verified: true });
      }
      setInstitutions((prev) =>
        prev.map((item) =>
          item.id === inst.id ? { ...item, verified: true, status: 'verified' } : item
        )
      );
      toast.success(`${inst.name} verified as ABDM HIP/HIU facility.`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to verify institution.');
    } finally {
      setVerifyingId('');
    }
  };

  const columns = [
    {
      header: 'Institution Name',
      accessor: 'name',
      render: (row) => (
        <div>
          <p className="font-bold text-slate-900">{row.name}</p>
          <p className="text-xs text-slate-500">
            {row.type} &bull; {row.city}, {row.state}
          </p>
        </div>
      ),
    },
    {
      header: 'HFR Facility ID',
      accessor: 'hfrId',
      render: (row) => (
        <div>
          <p className="font-mono text-xs font-semibold text-primary-700">{row.hfrId}</p>
          <p className="font-mono text-[11px] text-slate-500">{row.registrationNumber}</p>
        </div>
      ),
    },
    {
      header: 'Contact Details',
      accessor: 'contactEmail',
      render: (row) => (
        <div>
          <p className="text-xs text-slate-800">{row.contactEmail}</p>
          <p className="text-[11px] text-slate-500">{row.phone}</p>
        </div>
      ),
    },
    {
      header: 'Status',
      accessor: 'status',
      render: (row) => <StatusBadge status={row.verified ? 'verified' : 'pending'} />,
    },
    {
      header: 'Action',
      key: 'actions',
      sortable: false,
      render: (row) =>
        !row.verified ? (
          <button
            type="button"
            disabled={verifyingId === row.id}
            onClick={() => handleVerifyInstitution(row)}
            className="inline-flex items-center gap-1 rounded-lg bg-healthcare-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-healthcare-700 disabled:opacity-50"
          >
            <FaCheckCircle className="h-3 w-3" aria-hidden="true" />
            {verifyingId === row.id ? 'Verifying...' : 'Verify HFR'}
          </button>
        ) : (
          <span className="text-xs font-semibold text-healthcare-700">Accredited Node</span>
        ),
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Health Facility Registry (HFR)</h1>
          <p className="mt-1 text-sm text-slate-600">
            Onboard hospitals, clinics, pharmacies, and diagnostic labs participating in ABDM data exchange.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setAddModalOpen(true)}
          className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-4 py-2.5 text-sm font-bold text-white shadow hover:bg-primary-700 transition-colors"
        >
          <FaPlus className="h-3.5 w-3.5" aria-hidden="true" />
          Add Healthcare Facility
        </button>
      </div>

      <DataTable
        caption="ABDM Health Facility Registry"
        columns={columns}
        data={institutions}
        loading={loading}
        searchPlaceholder="Search by institution name, HFR ID, city, or email..."
        emptyMessage="No registered institutions found"
        emptyIcon={<FaHospital className="h-6 w-6" aria-hidden="true" />}
      />

      {/* Add Institution Modal */}
      <Modal
        isOpen={addModalOpen}
        onClose={() => setAddModalOpen(false)}
        title="Register New Healthcare Institution"
        size="lg"
      >
        <form onSubmit={handleAddInstitution} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label htmlFor="inst-name" className="block text-xs font-semibold text-slate-700 mb-1">
                Facility / Institution Name
              </label>
              <input
                id="inst-name"
                type="text"
                required
                value={formData.name}
                onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                placeholder="e.g. Narayana Health City"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="inst-type" className="block text-xs font-semibold text-slate-700 mb-1">
                Facility Type
              </label>
              <select
                id="inst-type"
                value={formData.type}
                onChange={(e) => setFormData((p) => ({ ...p, type: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              >
                <option value="Hospital">Hospital</option>
                <option value="Clinic">Clinic</option>
                <option value="Pharmacy">Pharmacy</option>
                <option value="Diagnostic Lab">Diagnostic Lab</option>
              </select>
            </div>
            <div>
              <label htmlFor="inst-hfr" className="block text-xs font-semibold text-slate-700 mb-1">
                HFR ID
              </label>
              <input
                id="inst-hfr"
                type="text"
                required
                value={formData.hfrId}
                onChange={(e) => setFormData((p) => ({ ...p, hfrId: e.target.value }))}
                placeholder="e.g. IN-KA-HFR-10942"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="inst-reg" className="block text-xs font-semibold text-slate-700 mb-1">
                Clinical Establishment Registration
              </label>
              <input
                id="inst-reg"
                type="text"
                required
                value={formData.registrationNumber}
                onChange={(e) => setFormData((p) => ({ ...p, registrationNumber: e.target.value }))}
                placeholder="e.g. CEA-KA-2026-4412"
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm font-mono text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="inst-city" className="block text-xs font-semibold text-slate-700 mb-1">
                City
              </label>
              <input
                id="inst-city"
                type="text"
                required
                value={formData.city}
                onChange={(e) => setFormData((p) => ({ ...p, city: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="inst-state" className="block text-xs font-semibold text-slate-700 mb-1">
                State
              </label>
              <input
                id="inst-state"
                type="text"
                required
                value={formData.state}
                onChange={(e) => setFormData((p) => ({ ...p, state: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="inst-email" className="block text-xs font-semibold text-slate-700 mb-1">
                Nodal Officer Email
              </label>
              <input
                id="inst-email"
                type="email"
                required
                value={formData.contactEmail}
                onChange={(e) => setFormData((p) => ({ ...p, contactEmail: e.target.value }))}
                className="w-full rounded-lg border border-slate-300 px-3.5 py-2 text-sm text-slate-900"
              />
            </div>
            <div>
              <label htmlFor="inst-phone" className="block text-xs font-semibold text-slate-700 mb-1">
                Contact Phone
              </label>
              <input
                id="inst-phone"
                type="tel"
                required
                value={formData.phone}
                onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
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
              disabled={saving}
              className="rounded-lg bg-primary-600 px-5 py-2 text-sm font-semibold text-white hover:bg-primary-700 disabled:opacity-50"
            >
              {saving ? 'Registering...' : 'Add Facility'}
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
};

export default InstitutionManagement;
