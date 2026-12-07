import React, { useEffect, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'react-toastify';
import { FaUsers, FaCheckCircle, FaBan, FaUnlock, FaEye } from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import { adminAPI } from '../../services/api';
import { MOCK_ADMIN_USERS, formatDate, isDemoSession } from '../../utils/mockData';
import DataTable from '../../components/shared/DataTable';
import StatusBadge from '../../components/shared/StatusBadge';
import Modal from '../../components/shared/Modal';

const UserManagement = () => {
  const navigate = useNavigate();
  const { logout } = useAuth();
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [roleFilter, setRoleFilter] = useState('all');
  const [statusFilter, setStatusFilter] = useState('all');
  const [selectedUser, setSelectedUser] = useState(null);
  const [actionId, setActionId] = useState('');

  useEffect(() => {
    const loadUsers = async () => {
      setLoading(true);
      try {
        if (isDemoSession()) {
          setUsers(MOCK_ADMIN_USERS);
        } else {
          const res = await adminAPI.getUsers({ limit: 100 });
          const list = res?.data?.data || res?.data || [];
          setUsers(Array.isArray(list) ? list : []);
        }
      } catch (err) {
        if (!isDemoSession()) {
          toast.error(err?.response?.data?.message || 'Unable to fetch platform users.');
        }
      } finally {
        setLoading(false);
      }
    };
    loadUsers();
  }, []);

  const handleVerifyUser = async (target) => {
    setActionId(target.id);
    try {
      if (!isDemoSession()) {
        await adminAPI.verifyUser(target.id, { verified: true });
      }
      setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, verified: true } : u)));
      if (selectedUser?.id === target.id) {
        setSelectedUser((prev) => ({ ...prev, verified: true }));
      }
      toast.success(`${target.name} verified on HPR/ABDM registry.`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Verification failed.');
    } finally {
      setActionId('');
    }
  };

  const handleToggleActive = async (target) => {
    const nextState = !target.isActive;
    setActionId(target.id);
    try {
      if (!isDemoSession()) {
        await adminAPI.toggleUserStatus(target.id, nextState);
      }
      setUsers((prev) => prev.map((u) => (u.id === target.id ? { ...u, isActive: nextState } : u)));
      if (selectedUser?.id === target.id) {
        setSelectedUser((prev) => ({ ...prev, isActive: nextState }));
      }
      toast.success(`${target.name} ${nextState ? 'enabled' : 'disabled'}.`);
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Failed to update account state.');
    } finally {
      setActionId('');
    }
  };

  const filtered = users.filter((u) => {
    const matchRole = roleFilter === 'all' || u.role === roleFilter;
    const matchStatus =
      statusFilter === 'all' ||
      (statusFilter === 'verified' && u.verified && u.isActive) ||
      (statusFilter === 'pending' && !u.verified) ||
      (statusFilter === 'disabled' && !u.isActive);
    return matchRole && matchStatus;
  });

  const columns = [
    {
      header: 'User / Identity',
      accessor: 'name',
      render: (row) => (
        <div>
          <p className="font-bold text-slate-900">{row.name}</p>
          <p className="text-xs text-slate-500">{row.email}</p>
        </div>
      ),
    },
    {
      header: 'Role',
      accessor: 'role',
      render: (row) => <StatusBadge status={row.role} />,
    },
    {
      header: 'ABHA / Reg ID',
      accessor: 'abhaId',
      render: (row) => (
        <div>
          <p className="font-mono text-xs text-slate-800">{row.abhaId}</p>
          {row.registrationNumber ? (
            <p className="font-mono text-[11px] text-slate-500">{row.registrationNumber}</p>
          ) : null}
        </div>
      ),
    },
    {
      header: 'Verification',
      accessor: 'verified',
      render: (row) => <StatusBadge status={row.verified ? 'verified' : 'pending'} />,
    },
    {
      header: 'Account',
      accessor: 'isActive',
      render: (row) => <StatusBadge status={row.isActive ? 'active' : 'disabled'} />,
    },
    {
      header: 'Actions',
      key: 'actions',
      sortable: false,
      render: (row) => (
        <div className="flex flex-wrap items-center gap-1.5">
          <button
            type="button"
            onClick={() => setSelectedUser(row)}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50"
          >
            <FaEye className="h-3 w-3 text-primary-600" aria-hidden="true" />
            Details
          </button>

          {!row.verified ? (
            <button
              type="button"
              disabled={actionId === row.id}
              onClick={() => handleVerifyUser(row)}
              className="inline-flex items-center gap-1 rounded-lg bg-healthcare-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-healthcare-700 disabled:opacity-50"
            >
              <FaCheckCircle className="h-3 w-3" aria-hidden="true" />
              Verify
            </button>
          ) : null}

          <button
            type="button"
            disabled={actionId === row.id}
            onClick={() => handleToggleActive(row)}
            className={`inline-flex items-center gap-1 rounded-lg px-2.5 py-1.5 text-xs font-semibold transition-colors disabled:opacity-50 ${
              row.isActive
                ? 'border border-red-200 bg-red-50 text-red-700 hover:bg-red-100'
                : 'border border-healthcare-200 bg-healthcare-50 text-healthcare-700 hover:bg-healthcare-100'
            }`}
          >
            {row.isActive ? (
              <>
                <FaBan className="h-3 w-3" aria-hidden="true" />
                Disable
              </>
            ) : (
              <>
                <FaUnlock className="h-3 w-3" aria-hidden="true" />
                Enable
              </>
            )}
          </button>
        </div>
      ),
    },
  ];

  return (
    <div className="space-y-6 animate-fade-in">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-slate-900">User Registry &amp; KYC Verification</h1>
          <p className="mt-1 text-sm text-slate-600">
            Verify healthcare professionals, diagnostic centers, and manage account access across the platform.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div>
            <label htmlFor="usr-role-filter" className="visually-hidden">
              Filter by role
            </label>
            <select
              id="usr-role-filter"
              value={roleFilter}
              onChange={(e) => setRoleFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value="all">All Roles</option>
              <option value="patient">Patients</option>
              <option value="doctor">Doctors</option>
              <option value="pharmacy">Pharmacies</option>
              <option value="laboratory">Laboratories</option>
            </select>
          </div>
          <div>
            <label htmlFor="usr-stat-filter" className="visually-hidden">
              Filter by verification status
            </label>
            <select
              id="usr-stat-filter"
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-semibold text-slate-800"
            >
              <option value="all">All Statuses</option>
              <option value="verified">Verified &amp; Active</option>
              <option value="pending">Pending Verification</option>
              <option value="disabled">Disabled</option>
            </select>
          </div>
        </div>
      </div>

      {isDemoSession() ? (
        <div
          role="status"
          className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-xs text-amber-900"
        >
          <div>
            <span className="font-bold">Offline Interactive Demo Mode:</span> You are viewing static sample users.
            To view and verify newly registered MongoDB accounts (such as newly signed-up doctors), log out and sign
            in using the real Administrator account (<code className="font-mono font-semibold">admin@abha.gov.in</code> /{' '}
            <code className="font-mono font-semibold">Admin@123</code>).
          </div>
          <button
            type="button"
            onClick={async () => {
              await logout();
              navigate('/login', { replace: true, state: { prefillEmail: 'admin@abha.gov.in' } });
            }}
            className="shrink-0 rounded-lg bg-amber-600 hover:bg-amber-700 px-3.5 py-2 text-xs font-bold text-white shadow-sm transition-colors"
          >
            Switch to Live Admin Login
          </button>
        </div>
      ) : null}

      <DataTable
        caption="ABDM platform user registry"
        columns={columns}
        data={filtered}
        loading={loading}
        searchPlaceholder="Search by user name, email, ABHA ID, or license..."
        emptyMessage="No users match your filters"
        emptyIcon={<FaUsers className="h-6 w-6" aria-hidden="true" />}
      />

      {/* User Details Modal */}
      <Modal
        isOpen={Boolean(selectedUser)}
        onClose={() => setSelectedUser(null)}
        title={`Account Details — ${selectedUser?.name || ''}`}
        size="md"
        actions={
          selectedUser
            ? [
                { label: 'Close', variant: 'secondary', onClick: () => setSelectedUser(null) },
                ...(!selectedUser.verified
                  ? [
                      {
                        label: 'Approve Verification',
                        variant: 'success',
                        onClick: () => handleVerifyUser(selectedUser),
                      },
                    ]
                  : []),
              ]
            : []
        }
      >
        {selectedUser ? (
          <dl className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-slate-400">User ID</dt>
              <dd className="font-mono font-bold text-slate-900 mt-0.5">{selectedUser.id}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-slate-400">Role</dt>
              <dd className="mt-1">
                <StatusBadge status={selectedUser.role} />
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-slate-400">Email</dt>
              <dd className="font-semibold text-slate-900 mt-0.5">{selectedUser.email}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-slate-400">ABHA ID</dt>
              <dd className="font-mono font-semibold text-slate-900 mt-0.5">{selectedUser.abhaId}</dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-slate-400">Registration / License</dt>
              <dd className="font-mono font-semibold text-slate-900 mt-0.5">
                {selectedUser.registrationNumber || 'Citizen Account'}
              </dd>
            </div>
            <div className="rounded-xl bg-slate-50 p-3">
              <dt className="text-slate-400">Joined On</dt>
              <dd className="font-semibold text-slate-900 mt-0.5">{formatDate(selectedUser.createdAt)}</dd>
            </div>
          </dl>
        ) : null}
      </Modal>
    </div>
  );
};

export default UserManagement;
