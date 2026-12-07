import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import DashboardLayout from '../../components/shared/DashboardLayout';
import AdminOverview from './AdminOverview';
import UserManagement from './UserManagement';
import InstitutionManagement from './InstitutionManagement';
import AuditLogs from './AuditLogs';
import Analytics from './Analytics';
import AdminSettings from './AdminSettings';

const AdminDashboard = () => {
  return (
    <DashboardLayout>
      <Routes>
        <Route index element={<AdminOverview />} />
        <Route path="users" element={<UserManagement />} />
        <Route path="institutions" element={<InstitutionManagement />} />
        <Route path="audit-logs" element={<AuditLogs />} />
        <Route path="analytics" element={<Analytics />} />
        <Route path="settings" element={<AdminSettings />} />
        <Route path="*" element={<Navigate to="/admin" replace />} />
      </Routes>
    </DashboardLayout>
  );
};

export default AdminDashboard;
