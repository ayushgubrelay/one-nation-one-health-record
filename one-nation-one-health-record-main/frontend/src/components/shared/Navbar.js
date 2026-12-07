import React, { useState, useRef, useEffect } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  FaHeartbeat,
  FaBars,
  FaBell,
  FaChevronDown,
  FaSignOutAlt,
  FaUserCircle,
  FaCheckDouble,
  FaShieldAlt,
} from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import StatusBadge from './StatusBadge';

const ROLE_QUICK_LINKS = {
  patient: [
    { label: 'Overview', to: '/patient' },
    { label: 'Records', to: '/patient/medical-history' },
    { label: 'Consents', to: '/patient/consent' },
  ],
  doctor: [
    { label: 'Overview', to: '/doctor' },
    { label: 'Search Patient', to: '/doctor/patients' },
    { label: 'Add Diagnosis', to: '/doctor/add-diagnosis' },
  ],
  pharmacy: [
    { label: 'Overview', to: '/pharmacy' },
    { label: 'Prescriptions', to: '/pharmacy/prescriptions' },
    { label: 'Inventory', to: '/pharmacy/inventory' },
  ],
  laboratory: [
    { label: 'Overview', to: '/laboratory' },
    { label: 'Test Requests', to: '/laboratory/test-requests' },
    { label: 'Upload Results', to: '/laboratory/upload-results' },
  ],
  admin: [
    { label: 'Overview', to: '/admin' },
    { label: 'Users', to: '/admin/users' },
    { label: 'Analytics', to: '/admin/analytics' },
  ],
};

const INITIAL_NOTIFICATIONS = [
  {
    id: 'n1',
    title: 'ABDM Gateway Sync Complete',
    message: 'All FHIR R4 bundles verified with national health registry.',
    time: '5m ago',
    read: false,
  },
  {
    id: 'n2',
    title: 'New Consent Activity',
    message: 'Check pending consent requests and access audit logs.',
    time: '1h ago',
    read: false,
  },
  {
    id: 'n3',
    title: 'Security Notice',
    message: 'Your session is protected via end-to-end ABHA JWT encryption.',
    time: 'Today',
    read: true,
  },
];

const Navbar = ({ onToggleSidebar, sidebarOpen }) => {
  const { user, logout, isDemoMode } = useAuth();
  const navigate = useNavigate();

  const [profileOpen, setProfileOpen] = useState(false);
  const [notifOpen, setNotifOpen] = useState(false);
  const [notifications, setNotifications] = useState(INITIAL_NOTIFICATIONS);

  const profileRef = useRef(null);
  const notifRef = useRef(null);

  useEffect(() => {
    const handleClickOutside = (e) => {
      if (profileRef.current && !profileRef.current.contains(e.target)) {
        setProfileOpen(false);
      }
      if (notifRef.current && !notifRef.current.contains(e.target)) {
        setNotifOpen(false);
      }
    };
    const handleEsc = (e) => {
      if (e.key === 'Escape') {
        setProfileOpen(false);
        setNotifOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleEsc);
    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleEsc);
    };
  }, []);

  const unreadCount = notifications.filter((n) => !n.read).length;
  const roleLinks = ROLE_QUICK_LINKS[user?.role] || [];
  const profilePath = user?.role === 'admin' ? '/admin/settings' : `/${user?.role || 'patient'}/profile`;

  const initials = (user?.name || 'ABHA')
    .split(' ')
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0].toUpperCase())
    .join('');

  const handleLogout = async () => {
    setProfileOpen(false);
    await logout();
    navigate('/login');
  };

  const markAllRead = () => {
    setNotifications((prev) => prev.map((n) => ({ ...n, read: true })));
  };

  return (
    <header className="sticky top-0 z-30 h-16 bg-white/95 backdrop-blur border-b border-slate-200 shadow-sm">
      <div className="flex h-full items-center justify-between px-4 sm:px-6">
        {/* Left: Hamburger + Brand */}
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={onToggleSidebar}
            aria-label="Toggle navigation sidebar"
            aria-expanded={sidebarOpen}
            aria-controls="dashboard-sidebar"
            className="inline-flex lg:hidden h-10 w-10 items-center justify-center rounded-lg text-slate-600 hover:bg-primary-50 hover:text-primary-600 transition-colors"
          >
            <FaBars className="h-5 w-5" aria-hidden="true" />
          </button>

          <Link
            to={`/${user?.role || ''}`}
            className="flex items-center gap-2.5 group"
          >
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-gradient-to-br from-primary-600 to-primary-700 text-white shadow-sm group-hover:shadow transition-shadow">
              <FaHeartbeat className="h-5 w-5" aria-hidden="true" />
            </div>
            <div className="leading-tight">
              <span className="block text-sm sm:text-base font-bold text-slate-900 tracking-tight">
                ABHA Health Platform
              </span>
              <span className="hidden sm:block text-[11px] font-medium text-primary-600">
                One Nation, One Health Record
              </span>
            </div>
          </Link>

          {isDemoMode ? (
            <span className="hidden md:inline-flex items-center gap-1 rounded-full bg-abha-50 border border-abha-200 px-2.5 py-0.5 text-[11px] font-semibold text-abha-700">
              <FaShieldAlt className="h-3 w-3" aria-hidden="true" />
              Interactive Demo
            </span>
          ) : null}
        </div>

        {/* Center: Role-Based Quick Links */}
        <nav aria-label="Quick portal navigation" className="hidden lg:flex items-center gap-1">
          {roleLinks.map((link) => (
            <Link
              key={link.to}
              to={link.to}
              className="rounded-lg px-3 py-1.5 text-sm font-medium text-slate-600 hover:bg-primary-50 hover:text-primary-700 transition-colors"
            >
              {link.label}
            </Link>
          ))}
        </nav>

        {/* Right: Notifications & Profile */}
        <div className="flex items-center gap-2 sm:gap-3">
          {/* Notifications Bell */}
          <div className="relative" ref={notifRef}>
            <button
              type="button"
              onClick={() => {
                setNotifOpen((prev) => !prev);
                setProfileOpen(false);
              }}
              aria-label={`Notifications (${unreadCount} unread)`}
              aria-expanded={notifOpen}
              className="relative inline-flex h-10 w-10 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 hover:bg-primary-50 hover:text-primary-600 transition-colors"
            >
              <FaBell className="h-4 w-4" aria-hidden="true" />
              {unreadCount > 0 ? (
                <span className="absolute -top-1 -right-1 flex h-5 min-w-[1.25rem] items-center justify-center rounded-full bg-abha-600 px-1 text-[10px] font-bold text-white shadow">
                  {unreadCount}
                </span>
              ) : null}
            </button>

            {notifOpen ? (
              <div className="absolute right-0 mt-2 w-80 rounded-xl border border-slate-200 bg-white shadow-xl z-40 animate-slide-up overflow-hidden">
                <div className="flex items-center justify-between border-b border-slate-100 px-4 py-3 bg-slate-50/80">
                  <span className="text-sm font-bold text-slate-900">Notifications</span>
                  {unreadCount > 0 ? (
                    <button
                      type="button"
                      onClick={markAllRead}
                      className="inline-flex items-center gap-1 text-xs font-semibold text-primary-600 hover:text-primary-700"
                    >
                      <FaCheckDouble className="h-3 w-3" aria-hidden="true" />
                      Mark all read
                    </button>
                  ) : null}
                </div>
                <ul className="max-h-72 overflow-y-auto divide-y divide-slate-100 custom-scrollbar">
                  {notifications.map((n) => (
                    <li
                      key={n.id}
                      className={`px-4 py-3 transition-colors hover:bg-slate-50 ${
                        !n.read ? 'bg-primary-50/40' : ''
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900">{n.title}</p>
                        <span className="text-[11px] text-slate-400 shrink-0">{n.time}</span>
                      </div>
                      <p className="mt-1 text-xs text-slate-600 leading-relaxed">{n.message}</p>
                    </li>
                  ))}
                </ul>
              </div>
            ) : null}
          </div>

          {/* Profile Dropdown */}
          <div className="relative" ref={profileRef}>
            <button
              type="button"
              onClick={() => {
                setProfileOpen((prev) => !prev);
                setNotifOpen(false);
              }}
              aria-expanded={profileOpen}
              className="flex items-center gap-2.5 rounded-xl border border-slate-200 bg-white px-2.5 py-1.5 hover:border-primary-300 hover:bg-primary-50/40 transition-colors"
            >
              <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-primary-600 text-xs font-bold text-white">
                {initials}
              </div>
              <div className="hidden md:block text-left leading-tight">
                <p className="text-xs font-semibold text-slate-900 max-w-[140px] truncate">
                  {user?.name || 'ABHA User'}
                </p>
                <p className="text-[11px] text-slate-500 capitalize">{user?.role || 'Member'}</p>
              </div>
              <FaChevronDown className="hidden sm:block h-3 w-3 text-slate-400" aria-hidden="true" />
            </button>

            {profileOpen ? (
              <div className="absolute right-0 mt-2 w-64 rounded-xl border border-slate-200 bg-white shadow-xl z-40 animate-slide-up overflow-hidden">
                <div className="border-b border-slate-100 bg-slate-50/80 px-4 py-3">
                  <p className="text-sm font-bold text-slate-900 truncate">{user?.name}</p>
                  <p className="text-xs text-slate-500 truncate mt-0.5">{user?.email}</p>
                  <div className="mt-2 flex items-center justify-between gap-2">
                    <StatusBadge status={user?.role} />
                    {user?.abhaId ? (
                      <span className="text-[11px] font-mono text-slate-500">{user.abhaId}</span>
                    ) : null}
                  </div>
                </div>
                <div className="p-1.5">
                  <Link
                    to={profilePath}
                    onClick={() => setProfileOpen(false)}
                    className="flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-slate-700 hover:bg-primary-50 hover:text-primary-700 transition-colors"
                  >
                    <FaUserCircle className="h-4 w-4 text-slate-400" aria-hidden="true" />
                    <span>{user?.role === 'admin' ? 'Platform Settings' : 'My Profile & ABHA'}</span>
                  </Link>
                  <button
                    type="button"
                    onClick={handleLogout}
                    className="w-full flex items-center gap-2.5 rounded-lg px-3 py-2 text-sm font-medium text-red-600 hover:bg-red-50 transition-colors"
                  >
                    <FaSignOutAlt className="h-4 w-4" aria-hidden="true" />
                    <span>Sign Out</span>
                  </button>
                </div>
              </div>
            ) : null}
          </div>
        </div>
      </div>
    </header>
  );
};

export default Navbar;
