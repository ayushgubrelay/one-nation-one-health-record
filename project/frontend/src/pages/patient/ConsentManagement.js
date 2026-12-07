import React, { useEffect, useMemo, useState } from 'react';
import { toast } from 'react-toastify';
import {
  FaUserShield,
  FaCheck,
  FaTimes,
  FaBan,
  FaHistory,
  FaShieldAlt,
} from 'react-icons/fa';
import { consentAPI, patientAPI } from '../../services/api';
import {
  MOCK_ACCESS_LOGS,
  MOCK_CONSENTS,
  formatDate,
  isDemoSession,
} from '../../utils/mockData';
import LoadingSpinner from '../../components/shared/LoadingSpinner';
import StatusBadge from '../../components/shared/StatusBadge';
import DataTable from '../../components/shared/DataTable';
import Modal from '../../components/shared/Modal';

const ConsentManagement = () => {
  const [consents, setConsents] = useState([]);
  const [accessLogs, setAccessLogs] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('pending');
  const [revokeTarget, setRevokeTarget] = useState(null);
  const [processingId, setProcessingId] = useState(null);

  useEffect(() => {
    const fetchConsents = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setConsents(MOCK_CONSENTS);
          setAccessLogs(MOCK_ACCESS_LOGS);
        } else {
          const [cRes, lRes] = await Promise.all([
            consentAPI.getConsents(),
            patientAPI.getAccessLogs(),
          ]);
          const cList = cRes?.data?.data || cRes?.data?.consents || cRes?.data || [];
          const lList = lRes?.data?.data || lRes?.data?.logs || lRes?.data || [];
          setConsents(Array.isArray(cList) ? cList : []);
          setAccessLogs(Array.isArray(lList) ? lList : []);
        }
      } catch (err) {
        toast.error(err?.response?.data?.message || 'Unable to load consent records.');
      } finally {
        setLoading(false);
      }
    };
    fetchConsents();
  }, []);

  const pendingConsents = useMemo(
    () => consents.filter((c) => String(c.status).toLowerCase() === 'pending'),
    [consents]
  );

  const activeConsents = useMemo(
    () =>
      consents.filter((c) => {
        const isActiveStatus = ['granted', 'approved', 'active'].includes(
          String(c.status).toLowerCase()
        );
        const notExpired = !c.expiresAt || new Date(c.expiresAt) > new Date();
        return isActiveStatus && notExpired;
      }),
    [consents]
  );

  const handleGrant = async (consent) => {
    setProcessingId(consent.id);
    try {
      if (!isDemoSession()) {
        await consentAPI.grantConsent(consent.id);
      }
      setConsents((prev) =>
        prev.map((c) =>
          c.id === consent.id
            ? { ...c, status: 'granted', grantedAt: new Date().toISOString() }
            : c
        )
      );
      toast.success(`Consent granted to ${consent.requesterName}`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to grant consent.');
    } finally {
      setProcessingId(null);
    }
  };

  const handleDeny = async (consent) => {
    setProcessingId(consent.id);
    try {
      if (!isDemoSession()) {
        await consentAPI.denyConsent(consent.id, 'Denied by patient');
      }
      setConsents((prev) =>
        prev.map((c) => (c.id === consent.id ? { ...c, status: 'denied' } : c))
      );
      toast.info(`Consent request from ${consent.requesterName} denied.`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to deny consent.');
    } finally {
      setProcessingId(null);
    }
  };

  const confirmRevoke = async () => {
    if (!revokeTarget) return;
    setProcessingId(revokeTarget.id);
    try {
      if (!isDemoSession()) {
        await consentAPI.revokeConsent(revokeTarget.id, 'Revoked by patient');
      }
      setConsents((prev) =>
        prev.map((c) => (c.id === revokeTarget.id ? { ...c, status: 'revoked' } : c))
      );
      toast.success(`Consent revoked for ${revokeTarget.requesterName}`);
      setRevokeTarget(null);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to revoke consent.');
    } finally {
      setProcessingId(null);
    }
  };

  const logColumns = [
    {
      header: 'Timestamp',
      accessor: 'timestamp',
      render: (row) => (
        <span className="text-xs font-medium text-slate-600">
          {formatDate(row.timestamp, 'dd MMM yyyy, hh:mm a')}
        </span>
      ),
    },
    {
      header: 'Accessor',
      accessor: 'accessorName',
      render: (row) => (
        <div>
          <p className="font-semibold text-slate-900">{row.accessorName}</p>
          <p className="text-xs text-slate-500">{row.institution}</p>
        </div>
      ),
    },
    {
      header: 'Role',
      accessor: 'accessorRole',
      render: (row) => <StatusBadge status={row.accessorRole} />,
    },
    {
      header: 'Record Accessed',
      accessor: 'recordType',
    },
    {
      header: 'Action',
      accessor: 'action',
      render: (row) => (
        <span className="font-mono text-xs font-semibold text-primary-700">{row.action}</span>
      ),
    },
    {
      header: 'Consent ID',
      accessor: 'consentId',
      render: (row) => <span className="font-mono text-xs text-slate-500">{row.consentId}</span>,
    },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">Consent Management</h1>
          <p className="mt-1 text-sm text-slate-600">
            Review ABDM consent artifacts, approve or deny data requests, and audit every access event.
          </p>
        </div>
        <div className="inline-flex items-center gap-2 rounded-xl bg-healthcare-50 border border-healthcare-200 px-3.5 py-2 text-xs font-bold text-healthcare-700">
          <FaShieldAlt className="h-4 w-4" aria-hidden="true" />
          Patient-Controlled Privacy Active
        </div>
      </div>

      {/* Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-slate-200">
        <button
          type="button"
          onClick={() => setActiveTab('pending')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'pending'
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Pending Requests
          <span className="rounded-full bg-abha-100 text-abha-800 px-2 py-0.5 text-xs font-bold">
            {pendingConsents.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('active')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'active'
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          Active Consents
          <span className="rounded-full bg-healthcare-100 text-healthcare-800 px-2 py-0.5 text-xs font-bold">
            {activeConsents.length}
          </span>
        </button>

        <button
          type="button"
          onClick={() => setActiveTab('logs')}
          className={`inline-flex items-center gap-2 px-4 py-2.5 text-sm font-semibold border-b-2 transition-colors ${
            activeTab === 'logs'
              ? 'border-primary-600 text-primary-700'
              : 'border-transparent text-slate-500 hover:text-slate-800'
          }`}
        >
          <FaHistory className="h-3.5 w-3.5" aria-hidden="true" />
          Access Audit Log
        </button>
      </div>

      {loading ? (
        <div className="py-16 flex justify-center">
          <LoadingSpinner size="lg" text="Loading consent artifacts..." />
        </div>
      ) : activeTab === 'pending' ? (
        pendingConsents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
            <FaUserShield className="mx-auto h-10 w-10 text-slate-300" aria-hidden="true" />
            <h2 className="mt-3 text-base font-bold text-slate-900">No pending consent requests</h2>
            <p className="mt-1 text-sm text-slate-500">
              All incoming healthcare data requests have been processed.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {pendingConsents.map((c) => (
              <article
                key={c.id}
                className="rounded-2xl border border-abha-200 bg-white p-6 shadow-card"
              >
                <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                  <div className="space-y-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-xs font-bold text-slate-500">{c.id}</span>
                      <StatusBadge status={c.requesterRole} />
                      <StatusBadge status="pending" />
                    </div>
                    <h2 className="text-lg font-bold text-slate-900">
                      {c.requesterName}{' '}
                      <span className="text-sm font-normal text-slate-500">({c.institution})</span>
                    </h2>
                    <p className="text-sm text-slate-700">
                      <strong>Purpose:</strong> {c.purpose}
                    </p>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600">
                      <span className="font-semibold">Requested Scope:</span>
                      {(c.recordTypes || []).map((rt) => (
                        <span
                          key={rt}
                          className="rounded-md bg-primary-50 border border-primary-100 px-2 py-0.5 font-medium text-primary-700"
                        >
                          {rt}
                        </span>
                      ))}
                      <span>&bull; Valid until {formatDate(c.expiresAt)}</span>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 shrink-0">
                    <button
                      type="button"
                      disabled={processingId === c.id}
                      onClick={() => handleDeny(c)}
                      className="inline-flex items-center gap-1.5 rounded-xl border border-red-200 bg-red-50 hover:bg-red-100 px-4 py-2.5 text-xs font-bold text-red-700 disabled:opacity-50"
                    >
                      <FaTimes className="h-3.5 w-3.5" aria-hidden="true" />
                      Deny
                    </button>
                    <button
                      type="button"
                      disabled={processingId === c.id}
                      onClick={() => handleGrant(c)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-healthcare-600 hover:bg-healthcare-700 px-5 py-2.5 text-xs font-bold text-white shadow-sm disabled:opacity-50"
                    >
                      <FaCheck className="h-3.5 w-3.5" aria-hidden="true" />
                      Grant Consent
                    </button>
                  </div>
                </div>
              </article>
            ))}
          </div>
        )
      ) : activeTab === 'active' ? (
        activeConsents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white py-16 text-center">
            <p className="text-sm font-semibold text-slate-600">No active consents granted.</p>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
            {activeConsents.map((c) => (
              <article
                key={c.id}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-card flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="font-mono text-xs text-slate-400">{c.id}</span>
                      <h2 className="mt-1 text-base font-bold text-slate-900">{c.requesterName}</h2>
                      <p className="text-xs text-slate-500">{c.institution}</p>
                    </div>
                    <StatusBadge status="granted" />
                  </div>
                  <p className="mt-3 text-xs text-slate-700">
                    <strong>Purpose:</strong> {c.purpose}
                  </p>
                  <div className="mt-3 flex flex-wrap gap-1.5">
                    {(c.recordTypes || []).map((rt) => (
                      <span
                        key={rt}
                        className="rounded-md bg-slate-100 px-2 py-0.5 text-[11px] font-medium text-slate-700"
                      >
                        {rt}
                      </span>
                    ))}
                  </div>
                </div>

                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-500">
                    Expires {formatDate(c.expiresAt)}
                  </span>
                  <button
                    type="button"
                    onClick={() => setRevokeTarget(c)}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-red-200 bg-red-50 hover:bg-red-100 px-3 py-1.5 text-xs font-bold text-red-700"
                  >
                    <FaBan className="h-3 w-3" aria-hidden="true" />
                    Revoke Access
                  </button>
                </div>
              </article>
            ))}
          </div>
        )
      ) : (
        <DataTable
          columns={logColumns}
          data={accessLogs}
          caption="Patient health record access audit log"
          searchPlaceholder="Search accessor, record, or action..."
          emptyMessage="No access events recorded yet"
        />
      )}

      {/* Revoke Confirmation Modal */}
      <Modal
        isOpen={Boolean(revokeTarget)}
        onClose={() => setRevokeTarget(null)}
        title="Revoke Data Access Consent?"
        size="sm"
        actions={[
          { label: 'Keep Active', variant: 'secondary', onClick: () => setRevokeTarget(null) },
          {
            label: 'Revoke Consent',
            variant: 'danger',
            loading: processingId === revokeTarget?.id,
            onClick: confirmRevoke,
          },
        ]}
      >
        <p className="text-sm text-slate-600">
          Revoking consent will immediately block{' '}
          <strong className="text-slate-900">{revokeTarget?.requesterName}</strong> from viewing any
          future or historical records under artifact <span className="font-mono">{revokeTarget?.id}</span>.
        </p>
      </Modal>
    </div>
  );
};

export default ConsentManagement;
