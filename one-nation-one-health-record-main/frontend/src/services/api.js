import axios from 'axios';

// Uses REACT_APP_API_URL from frontend/.env; defaults to the local backend on port 5001.
const API_BASE_URL = process.env.REACT_APP_API_URL || 'http://localhost:5001/api';

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 15000,
  headers: {
    'Content-Type': 'application/json',
  },
});

// Attach JWT token to every outgoing request
api.interceptors.request.use(
  (config) => {
    const token = localStorage.getItem('token');
    if (token) {
      config.headers.Authorization = `Bearer ${token}`;
    }
    return config;
  },
  (error) => Promise.reject(error)
);

// Handle 401 Unauthorized responses globally
api.interceptors.response.use(
  (response) => response,
  (error) => {
    const isDemoMode = localStorage.getItem('abha_demo_mode') === 'true';
    if (error.response && error.response.status === 401 && !isDemoMode) {
      localStorage.removeItem('token');
      localStorage.removeItem('user');
      localStorage.removeItem('abha_demo_mode');
      window.dispatchEvent(new CustomEvent('abha:unauthorized'));
      const currentPath = window.location.pathname;
      if (currentPath !== '/login' && currentPath !== '/register' && currentPath !== '/') {
        window.location.assign('/login');
      }
    }
    return Promise.reject(error);
  }
);

export const authAPI = {
  login: (credentials) => api.post('/auth/login', credentials),
  register: (userData) => api.post('/auth/register', userData),
  verifyRegistrationOtp: (data) => api.post('/auth/verify-registration-otp', data),
  resendRegistrationOtp: (data) => api.post('/auth/resend-registration-otp', data),
  logout: () => api.post('/auth/logout'),
  getProfile: () => api.get('/auth/me'),
  updateProfile: (data) => api.put('/auth/profile', data),
  changePassword: (data) => api.put('/auth/change-password', data),
  abhaSendOtp: (abhaId) => api.post('/auth/abha/send-otp', { abhaId }),
  abhaLogin: (abhaId, credentialOrOtp, txnId) =>
    api.post(
      '/auth/abha/verify-otp',
      typeof credentialOrOtp === 'object' && credentialOrOtp !== null
        ? { abhaId, ...credentialOrOtp }
        : { abhaId, otp: credentialOrOtp, txnId }
    ),
  verifyToken: () => api.get('/auth/verify'),
};

export const patientAPI = {
  getOverview: () => api.get('/patients/overview'),
  getProfile: () => api.get('/patients/profile'),
  updateProfile: (data) => api.put('/patients/profile', data),
  getMedicalHistory: (params) => api.get('/patients/medical-history', { params }),
  getRecordById: (id) => api.get(`/patients/records/${id}`),
  uploadRecord: (formData) =>
    api.post('/patients/records', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  downloadRecord: (id) =>
    api.get(`/patients/records/${id}/download`, { responseType: 'blob' }),
  getPrescriptions: (params) => api.get('/patients/prescriptions', { params }),
  getPrescriptionById: (id) => api.get(`/patients/prescriptions/${id}`),
  getLabReports: (params) => api.get('/patients/lab-reports', { params }),
  getLabReportById: (id) => api.get(`/patients/lab-reports/${id}`),
  downloadLabReport: (id) =>
    api.get(`/patients/lab-reports/${id}/download`, { responseType: 'blob' }),
  getAppointments: (params) => api.get('/patients/appointments', { params }),
  getAccessLogs: (params) => api.get('/patients/access-logs', { params }),
};

export const doctorAPI = {
  getOverview: () => api.get('/doctors/overview'),
  getProfile: () => api.get('/doctors/profile'),
  updateProfile: (data) => api.put('/doctors/profile', data),
  searchPatients: (query) => api.get('/doctors/patients/search', { params: { q: query } }),
  getPatientByAbha: (abhaId) => api.get(`/doctors/patients/abha/${encodeURIComponent(abhaId)}`),
  getAuthorizedPatients: () => api.get('/doctors/patients/authorized'),
  getPatientRecords: (patientId, params) =>
    api.get(`/doctors/patients/${patientId}/records`, { params }),
  addDiagnosis: (data) =>
    data instanceof FormData
      ? api.post('/doctors/diagnosis', data, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      : api.post('/doctors/diagnosis', data),
  createPrescription: (data) => api.post('/doctors/prescriptions', data),
  orderLabTest: (data) => api.post('/doctors/lab-orders', data),
  uploadDocument: (formData) =>
    api.post('/doctors/documents', formData, {
      headers: { 'Content-Type': 'multipart/form-data' },
    }),
  getAppointments: (params) => api.get('/doctors/appointments', { params }),
  updateAppointmentStatus: (id, status, notes) =>
    api.patch(`/doctors/appointments/${id}/status`, { status, notes }),
};

export const pharmacyAPI = {
  getOverview: () => api.get('/pharmacy/overview'),
  getProfile: () => api.get('/pharmacy/profile'),
  updateProfile: (data) => api.put('/pharmacy/profile', data),
  getPrescriptions: (params) => api.get('/pharmacy/prescriptions', { params }),
  getPrescriptionById: (id) => api.get(`/pharmacy/prescriptions/${id}`),
  verifyPrescription: (id, data = {}) => api.patch(`/pharmacy/prescriptions/${id}/verify`, data),
  dispenseMedicine: (id, data) => api.post(`/pharmacy/prescriptions/${id}/dispense`, data),
  getDispenseHistory: (params) => api.get('/pharmacy/dispenses', { params }),
  getInventory: (params) => api.get('/pharmacy/inventory', { params }),
  addMedicine: (data) => api.post('/pharmacy/inventory', data),
  updateStock: (id, data) => api.patch(`/pharmacy/inventory/${id}`, data),
  deleteMedicine: (id) => api.delete(`/pharmacy/inventory/${id}`),
  getLowStockAlerts: () => api.get('/pharmacy/inventory/low-stock'),
};

export const laboratoryAPI = {
  getOverview: () => api.get('/laboratory/overview'),
  getProfile: () => api.get('/laboratory/profile'),
  updateProfile: (data) => api.put('/laboratory/profile', data),
  getTestRequests: (params) => api.get('/laboratory/test-requests', { params }),
  getTestRequestById: (id) => api.get(`/laboratory/test-requests/${id}`),
  updateTestStatus: (id, status, notes = '') =>
    api.patch(`/laboratory/test-requests/${id}/status`, { status, notes }),
  uploadResults: (id, data) =>
    data instanceof FormData
      ? api.post(`/laboratory/test-requests/${id}/results`, data, {
          headers: { 'Content-Type': 'multipart/form-data' },
        })
      : api.post(`/laboratory/test-requests/${id}/results`, data),
  getReports: (params) => api.get('/laboratory/reports', { params }),
  getReportById: (id) => api.get(`/laboratory/reports/${id}`),
  downloadReport: (id) =>
    api.get(`/laboratory/reports/${id}/download`, { responseType: 'blob' }),
};

export const adminAPI = {
  getOverview: () => api.get('/admin/overview'),
  getUsers: (params) => api.get('/admin/users', { params }),
  getUserById: (id) => api.get(`/admin/users/${id}`),
  verifyUser: (id, data = { verified: true }) => api.patch(`/admin/users/${id}/verify`, data),
  toggleUserStatus: (id, isActive) => api.patch(`/admin/users/${id}/status`, { isActive }),
  deleteUser: (id) => api.delete(`/admin/users/${id}`),
  getInstitutions: (params) => api.get('/admin/institutions', { params }),
  addInstitution: (data) => api.post('/admin/institutions', data),
  updateInstitution: (id, data) => api.put(`/admin/institutions/${id}`, data),
  verifyInstitution: (id, data = { verified: true }) =>
    api.patch(`/admin/institutions/${id}/verify`, data),
  getAuditLogs: (params) => api.get('/admin/audit-logs', { params }),
  exportAuditLogs: (params) =>
    api.get('/admin/audit-logs/export', { params, responseType: 'blob' }),
  getAnalytics: (params) => api.get('/admin/analytics', { params }),
  getSettings: () => api.get('/admin/settings'),
  updateSettings: (data) => api.put('/admin/settings', data),
};

export const consentAPI = {
  getConsents: (params) => api.get('/consents', { params }),
  getPendingRequests: () => api.get('/consents/pending'),
  getActiveConsents: () => api.get('/consents/active'),
  requestConsent: (data) => api.post('/consents/request', data),
  grantConsent: (id, data = {}) => api.patch(`/consents/${id}/grant`, data),
  denyConsent: (id, reason = '') => api.patch(`/consents/${id}/deny`, { reason }),
  revokeConsent: (id, reason = '') => api.patch(`/consents/${id}/revoke`, { reason }),
  getDoctorConsentRequests: (params) => api.get('/consents/doctor-requests', { params }),
  getAccessLogs: (params) => api.get('/consents/access-logs', { params }),
};

export const appointmentAPI = {
  getAppointments: (params) => api.get('/appointments', { params }),
  getById: (id) => api.get(`/appointments/${id}`),
  bookAppointment: (data) => api.post('/appointments', data),
  updateAppointment: (id, data) => api.put(`/appointments/${id}`, data),
  cancelAppointment: (id, reason = '') => api.patch(`/appointments/${id}/cancel`, { reason }),
  completeAppointment: (id, notes = '') => api.patch(`/appointments/${id}/complete`, { notes }),
  getDoctors: (params) => api.get('/appointments/doctors', { params }),
  getAvailableSlots: (doctorId, date) =>
    api.get('/appointments/slots', { params: { doctorId, date } }),
};

export const abdmAPI = {
  getStatus: () => api.get('/abdm/status'),
  createSession: () => api.post('/abdm/session'),
  createAbha: (data) => api.post('/abdm/abha/create', data),
  verifyAbhaId: (abhaId, abhaAddress, otp) => api.post('/abdm/abha/verify', { abhaId, abhaAddress, otp }),
  searchAbha: (query) => api.post('/abdm/abha/search', query),
  sendOtp: (abhaId) => api.post('/abdm/auth/send-otp', { abhaId }),
  verifyOtp: (abhaId, otp, txnId) => api.post('/abdm/auth/verify-otp', { abhaId, otp, txnId }),
  linkAbha: (data) => api.post('/abdm/link', data),
  getHealthIdProfile: (abhaId) => api.get(`/abdm/profile/${encodeURIComponent(abhaId)}`),
  registerHip: (data) => api.post('/abdm/hip/register', data),
  registerHpr: (data) => api.post('/abdm/hpr/register', data),
  requestConsent: (data) => api.post('/abdm/hiu/consent/request', data),
  getConsentStatus: (data) => api.post('/abdm/hiu/consent/status', data),
  requestHealthInfo: (data) => api.post('/abdm/hip/health-info/request', data),
  transferHealthInfo: (data) => api.post('/abdm/hip/health-info/transfer', data),
  fetchCareContexts: (patientId) => api.get(`/abdm/care-contexts/${patientId}`),
  getFhirBundle: (recordId) => api.get(`/abdm/fhir/${recordId}`),
  pushHealthInfo: (data) => api.post('/abdm/health-info/push', data),
  syncRecords: (abhaId) => api.post('/abdm/sync', { abhaId }),
};

export const documentsAPI = {
  downloadByUrl: (fileUrl) => {
    const filename = String(fileUrl || '').split('/').pop();
    return api.get(`/documents/${encodeURIComponent(filename)}`, { responseType: 'blob' });
  },
};

export default api;
