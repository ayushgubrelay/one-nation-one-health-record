import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import DashboardLayout from '../../components/shared/DashboardLayout';
import ProfileView from '../../components/shared/ProfileView';
import PatientOverview from './PatientOverview';
import MedicalHistory from './MedicalHistory';
import Prescriptions from './Prescriptions';
import LabReports from './LabReports';
import PatientAppointments from './PatientAppointments';
import ConsentManagement from './ConsentManagement';

const PatientDashboard = () => {
  return (
    <DashboardLayout>
      <Routes>
        <Route index element={<PatientOverview />} />
        <Route path="medical-history" element={<MedicalHistory />} />
        <Route path="prescriptions" element={<Prescriptions />} />
        <Route path="lab-reports" element={<LabReports />} />
        <Route path="appointments" element={<PatientAppointments />} />
        <Route path="consent" element={<ConsentManagement />} />
        <Route path="profile" element={<ProfileView roleTitle="Patient Profile & ABHA Card" />} />
        <Route path="*" element={<Navigate to="/patient" replace />} />
      </Routes>
    </DashboardLayout>
  );
};

export default PatientDashboard;
