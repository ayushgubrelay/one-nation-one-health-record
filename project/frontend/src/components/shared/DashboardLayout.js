import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import { FaExclamationTriangle } from 'react-icons/fa';
import { useAuth } from '../../context/AuthContext';
import Navbar from './Navbar';
import Sidebar from './Sidebar';

const PROVIDER_ROLES = ['doctor', 'pharmacy', 'laboratory'];

const DashboardLayout = ({ children }) => {
  const { user } = useAuth();
  const [sidebarOpen, setSidebarOpen] = useState(false);

  const isUnverifiedProvider =
    PROVIDER_ROLES.includes(user?.role) && !(user?.verified ?? user?.isVerified);

  return (
    <div className="min-h-screen flex flex-col bg-slate-50">
      <a
        href="#main-content"
        className="visually-hidden focus:fixed focus:top-3 focus:left-3 focus:z-50 focus:rounded-lg focus:bg-primary-600 focus:px-4 focus:py-2 focus:text-sm focus:font-semibold focus:text-white focus:shadow-lg"
      >
        Skip to main content
      </a>

      <Navbar
        sidebarOpen={sidebarOpen}
        onToggleSidebar={() => setSidebarOpen((prev) => !prev)}
      />

      <div className="flex flex-1 min-h-0">
        <Sidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <main
          id="main-content"
          tabIndex={-1}
          className="flex-1 min-w-0 p-4 sm:p-6 lg:p-8 animate-fade-in focus:outline-none"
        >
          <div className="mx-auto max-w-7xl space-y-6">
            {isUnverifiedProvider ? (
              <div
                role="alert"
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-2xl border border-amber-300 bg-amber-50 px-5 py-4 text-amber-900 shadow-sm"
              >
                <div className="flex items-start gap-3">
                  <FaExclamationTriangle className="mt-0.5 h-5 w-5 shrink-0 text-amber-600" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-bold">
                      Account Pending Administrator Verification (HPR / HFR KYC)
                    </p>
                    <p className="mt-0.5 text-xs text-amber-800 leading-relaxed">
                      Your provider account ({user?.email}) has not been verified yet. Clinical patient records,
                      appointments, prescriptions, and lab workflows remain restricted until an Administrator
                      verifies your account in <span className="font-semibold">Admin &rarr; Users</span>.
                    </p>
                  </div>
                </div>
                <Link
                  to={`/${user?.role}/profile`}
                  className="shrink-0 inline-flex items-center justify-center rounded-xl bg-amber-600 hover:bg-amber-700 px-4 py-2 text-xs font-bold text-white transition-colors"
                >
                  Review Profile KYC
                </Link>
              </div>
            ) : null}

            {children}
          </div>
        </main>
      </div>
    </div>
  );
};

export default DashboardLayout;
