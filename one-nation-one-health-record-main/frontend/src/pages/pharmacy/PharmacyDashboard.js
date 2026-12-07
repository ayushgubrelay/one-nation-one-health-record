import React from 'react';
import { Routes, Route, Navigate } from 'react-router-dom';
import DashboardLayout from '../../components/shared/DashboardLayout';
import ProfileView from '../../components/shared/ProfileView';
import PharmacyOverview from './PharmacyOverview';
import PrescriptionList from './PrescriptionList';
import DispenseMedicine from './DispenseMedicine';
import Inventory from './Inventory';

const PharmacyDashboard = () => {
  return (
    <DashboardLayout>
      <Routes>
        <Route index element={<PharmacyOverview />} />
        <Route path="prescriptions" element={<PrescriptionList />} />
        <Route path="dispense" element={<DispenseMedicine />} />
        <Route path="dispense/:prescriptionId" element={<DispenseMedicine />} />
        <Route path="inventory" element={<Inventory />} />
        <Route path="profile" element={<ProfileView roleTitle="Pharmacy Profile & License Details" />} />
        <Route path="*" element={<Navigate to="/pharmacy" replace />} />
      </Routes>
    </DashboardLayout>
  );
};

export default PharmacyDashboard;
