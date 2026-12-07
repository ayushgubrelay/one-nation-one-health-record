import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import DashboardLayout from '../../components/shared/DashboardLayout';
import ProfileView from '../../components/shared/ProfileView';
import LabOverview from './LabOverview';
import TestRequests from './TestRequests';
import UploadResults from './UploadResults';
import LabReportsList from './LabReportsList';

const LaboratoryDashboard = () => {
  return (
    <DashboardLayout>
      <Routes>
        <Route index element={<LabOverview />} />
        <Route path="test-requests" element={<TestRequests />} />
        <Route path="upload-results" element={<UploadResults />} />
        <Route path="upload-results/:requestId" element={<UploadResults />} />
        <Route path="reports" element={<LabReportsList />} />
        <Route path="profile" element={<ProfileView roleTitle="Diagnostic Laboratory Profile & NABL ID" />} />
        <Route path="*" element={<Navigate to="/laboratory" replace />} />
      </Routes>
    </DashboardLayout>
  );
};

export default LaboratoryDashboard;
