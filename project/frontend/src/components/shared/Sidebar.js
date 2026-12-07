import React, { useState } from 'react';
import { NavLink } from 'react-router-dom';
import {
  FaTachometerAlt,
  FaHistory,
  FaPrescriptionBottleAlt,
  FaFlask,
  FaCalendarAlt,
  FaUserShield,
  FaUserCircle,
  FaUsers,
  FaNotesMedical,
  FaClipboardCheck,
  FaPills,
  FaBoxes,
  FaVials,
  FaFileMedicalAlt,
  FaUpload,
  FaHospital,
  FaClipboardList,
  FaChartLine,
  FaCog,
  FaTimes,
  FaChevronLeft,
  FaChevronRight,
  FaShieldAlt,
} from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';

const ROLE_MENU_ITEMS = {
  patient: [
    { label: 'Dashboard', to: '/patient', icon: FaTachometerAlt, end: true },
    { label: 'Medical History', to: '/patient/medical-history', icon: FaHistory },
    { label: 'Prescriptions', to: '/patient/prescriptions', icon: FaPrescriptionBottleAlt },
    { label: 'Lab Reports', to: '/patient/lab-reports', icon: FaFlask },
    { label: 'Appointments', to: '/patient/appointments', icon: FaCalendarAlt },
    { label: 'Consent', to: '/patient/consent', icon: FaUserShield },
    { label: 'Profile', to: '/patient/profile', icon: FaUserCircle },
  ],
  doctor: [
    { label: 'Dashboard', to: '/doctor', icon: FaTachometerAlt, end: true },
    { label: 'My Patients', to: '/doctor/patients', icon: FaUsers },
    { label: 'Appointments', to: '/doctor/appointments', icon: FaCalendarAlt },
    { label: 'Add Diagnosis', to: '/doctor/add-diagnosis', icon: FaNotesMedical },
    { label: 'Consent Requests', to: '/doctor/consent-requests', icon: FaClipboardCheck },
    { label: 'Profile', to: '/doctor/profile', icon: FaUserCircle },
  ],
  pharmacy: [
    { label: 'Dashboard', to: '/pharmacy', icon: FaTachometerAlt, end: true },
    { label: 'Prescriptions', to: '/pharmacy/prescriptions', icon: FaPrescriptionBottleAlt },
    { label: 'Dispense', to: '/pharmacy/dispense', icon: FaPills },
    { label: 'Inventory', to: '/pharmacy/inventory', icon: FaBoxes },
    { label: 'Profile', to: '/pharmacy/profile', icon: FaUserCircle },
  ],
  laboratory: [
    { label: 'Dashboard', to: '/laboratory', icon: FaTachometerAlt, end: true },
    { label: 'Test Requests', to: '/laboratory/test-requests', icon: FaVials },
    { label: 'Upload Results', to: '/laboratory/upload-results', icon: FaUpload },
    { label: 'Reports', to: '/laboratory/reports', icon: FaFileMedicalAlt },
    { label: 'Profile', to: '/laboratory/profile', icon: FaUserCircle },
  ],
  admin: [
    { label: 'Dashboard', to: '/admin', icon: FaTachometerAlt, end: true },
    { label: 'Users', to: '/admin/users', icon: FaUsers },
    { label: 'Institutions', to: '/admin/institutions', icon: FaHospital },
    { label: 'Audit Logs', to: '/admin/audit-logs', icon: FaClipboardList },
    { label: 'Analytics', to: '/admin/analytics', icon: FaChartLine },
    { label: 'Settings', to: '/admin/settings', icon: FaCog },
  ],
};

const Sidebar = ({ isOpen, onClose }) => {
  const { user } = useAuth();
  const [collapsed, setCollapsed] = useState(false);

  const items = ROLE_MENU_ITEMS[user?.role] || ROLE_MENU_ITEMS.patient;

  return (
    <>
      {/* Mobile backdrop */}
      {isOpen ? (
        <div
          onClick={onClose}
          className="fixed inset-0 z-30 bg-slate-900/50 backdrop-blur-sm lg:hidden animate-fade-in"
          aria-hidden="true"
        />
      ) : null}

      <aside
        id="dashboard-sidebar"
        className={`fixed lg:sticky top-0 lg:top-16 left-0 z-40 lg:z-20 flex h-screen lg:h-[calc(100vh-4rem)] flex-col border-r border-slate-200 bg-white transition-all duration-200 ${
          isOpen ? 'translate-x-0' : '-translate-x-full lg:translate-x-0'
        } ${collapsed ? 'lg:w-20 w-64' : 'w-64'}`}
      >
        {/* Mobile Header */}
        <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3.5 lg:hidden">
          <span className="text-sm font-bold text-primary-700 capitalize">
            {user?.role || 'Portal'} Menu
          </span>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close navigation menu"
            className="inline-flex h-9 w-9 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100"
          >
            <FaTimes className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        {/* Desktop Collapse Toggle */}
        <div className="hidden lg:flex items-center justify-between px-4 pt-4 pb-2">
          {!collapsed ? (
            <span className="text-[11px] font-bold uppercase tracking-wider text-slate-400">
              {user?.role || 'Portal'} Navigation
            </span>
          ) : (
            <span className="mx-auto text-[11px] font-bold text-slate-400">NAV</span>
          )}
          <button
            type="button"
            onClick={() => setCollapsed((c) => !c)}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            {collapsed ? (
              <FaChevronRight className="h-3 w-3" aria-hidden="true" />
            ) : (
              <FaChevronLeft className="h-3 w-3" aria-hidden="true" />
            )}
          </button>
        </div>

        {/* Navigation Links */}
        <nav aria-label="Sidebar navigation" className="flex-1 overflow-y-auto custom-scrollbar px-3 py-2">
          <ul className="space-y-1">
            {items.map((item) => {
              const Icon = item.icon;
              return (
                <li key={item.to}>
                  <NavLink
                    to={item.to}
                    end={item.end}
                    onClick={onClose}
                    title={collapsed ? item.label : undefined}
                    className={({ isActive }) =>
                      `flex items-center gap-3 rounded-xl px-3.5 py-2.5 text-sm font-medium transition-all ${
                        isActive
                          ? 'bg-primary-600 text-white shadow-sm'
                          : 'text-slate-600 hover:bg-primary-50/70 hover:text-primary-700'
                      } ${collapsed ? 'lg:justify-center lg:px-2' : ''}`
                    }
                  >
                    <Icon className="h-4 w-4 shrink-0" aria-hidden="true" />
                    <span className={collapsed ? 'lg:hidden' : ''}>{item.label}</span>
                  </NavLink>
                </li>
              );
            })}
          </ul>
        </nav>

        {/* ABDM Compliance Badge */}
        {!collapsed ? (
          ['doctor', 'pharmacy', 'laboratory'].includes(user?.role) &&
          !(user?.verified ?? user?.isVerified) ? (
            <div className="m-3 rounded-xl border border-amber-200 bg-amber-50 p-3.5">
              <div className="flex items-center gap-2 text-amber-800">
                <FaShieldAlt className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold">KYC Verification Pending</span>
              </div>
              <p className="mt-1 text-[11px] text-amber-700 leading-relaxed">
                Awaiting Administrator HPR/HFR approval before clinical APIs unlock.
              </p>
            </div>
          ) : (
            <div className="m-3 rounded-xl border border-healthcare-200 bg-gradient-to-br from-healthcare-50 to-primary-50 p-3.5">
              <div className="flex items-center gap-2 text-healthcare-700">
                <FaShieldAlt className="h-4 w-4 shrink-0" aria-hidden="true" />
                <span className="text-xs font-bold">ABDM Verified Node</span>
              </div>
              <p className="mt-1 text-[11px] text-slate-600 leading-relaxed">
                FHIR R4 encrypted exchange with consent-governed access.
              </p>
            </div>
          )
        ) : null}
      </aside>
    </>
  );
};

export default Sidebar;
