import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import DashboardLayout from '../../components/shared/DashboardLayout';
import ProfileView from '../../components/shared/ProfileView';
import DoctorOverview from './DoctorOverview';
import PatientSearch from './PatientSearch';
import PatientRecords from './PatientRecords';
import AddDiagnosis from './AddDiagnosis';
import DoctorAppointments from './DoctorAppointments';
import DoctorConsentRequests from './DoctorConsentRequests';

const DoctorDashboard = () => {
  return (
    <DashboardLayout>
      <Routes>
        <Route index element={<DoctorOverview />} />
        <Route path="patients" element={<PatientSearch />} />
        <Route path="patient-records" element={<PatientRecords />} />
        <Route path="patient-records/:patientId" element={<PatientRecords />} />
        <Route path="add-diagnosis" element={<AddDiagnosis />} />
        <Route path="appointments" element={<DoctorAppointments />} />
        <Route path="consent-requests" element={<DoctorConsentRequests />} />
        <Route path="profile" element={<ProfileView roleTitle="Doctor Profile & HPR Identity" />} />
        <Route path="*" element={<Navigate to="/doctor" replace />} />
      </Routes>
    </DashboardLayout>
  );
};

export default DoctorDashboard;
