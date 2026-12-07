const axios = require('axios');
const { v4: uuidv4 } = require('uuid');
const { encryptPayload } = require('./encryption');
const { isDemoOtpAllowed } = require('../config/security');

const DEMO_NOTICE =
  'Simulated ABDM Gateway response (mock mode). Configure ABDM_CLIENT_ID and ABDM_CLIENT_SECRET with ABDM_DEMO_MODE=false for live ABDM Sandbox calls.';

const demoStore = {
  abhaProfiles: new Map(),
  consentRequests: new Map(),
  healthInfoTransactions: new Map(),
  registeredHips: new Map(),
  registeredHprs: new Map(),
};

const getConfig = () => ({
  baseUrl: process.env.ABDM_BASE_URL || 'https://dev.abdm.gov.in/gateway',
  clientId: process.env.ABDM_CLIENT_ID || '',
  clientSecret: process.env.ABDM_CLIENT_SECRET || '',
});

const hasSandboxCredentials = () => {
  const { clientId, clientSecret } = getConfig();
  return Boolean(
    clientId &&
      clientSecret &&
      clientId !== 'your_abdm_client_id' &&
      clientSecret !== 'your_abdm_client_secret'
  );
};

const isDemoMode = () => process.env.ABDM_DEMO_MODE === 'true' || !hasSandboxCredentials();

const getGatewayStatus = () => {
  const { baseUrl } = getConfig();
  const simulated = isDemoMode();
  return {
    mode: simulated ? 'mock-simulation' : 'sandbox',
    isSimulated: simulated,
    sandboxConfigured: hasSandboxCredentials(),
    baseUrl,
  };
};

const createAbdmGatewayError = (operation, error) => {
  const msg = error?.response?.data?.message || error?.message || 'ABDM Gateway request failed';
  const err = new Error(`ABDM Sandbox ${operation} failed: ${msg}`);
  err.statusCode = 502;
  err.isAbdmGatewayError = true;
  return err;
};

const buildAbdmHeaders = (accessToken = null) => {
  const headers = {
    'Content-Type': 'application/json',
    'REQUEST-ID': uuidv4(),
    TIMESTAMP: new Date().toISOString(),
    'X-CM-ID': 'sbx',
  };
  if (accessToken) {
    headers.Authorization = `Bearer ${accessToken}`;
  }
  return headers;
};

const generateAbhaNumber = () => {
  const rand = (digits) =>
    String(Math.floor(Math.random() * 10 ** digits)).padStart(digits, '0');
  const firstTwo = String(Math.floor(10 + Math.random() * 89));
  return `${firstTwo}-${rand(4)}-${rand(4)}-${rand(4)}`;
};

const getSessionToken = async () => {
  const { baseUrl, clientId, clientSecret } = getConfig();

  if (isDemoMode()) {
    return {
      mode: 'mock-simulation',
      isSimulated: true,
      notice: DEMO_NOTICE,
      accessToken: `abdm-sim-token-${uuidv4()}`,
      expiresIn: 1200,
      refreshExpiresIn: 1800,
      tokenType: 'bearer',
      issuedAt: new Date().toISOString(),
    };
  }

  try {
    const response = await axios.post(
      `${baseUrl}/v0.5/sessions`,
      { clientId, clientSecret },
      { headers: buildAbdmHeaders(), timeout: 10000 }
    );
    return { mode: 'sandbox', isSimulated: false, ...response.data };
  } catch (error) {
    throw createAbdmGatewayError('session creation', error);
  }
};

const createAbha = async ({ name, phone, aadhaarNumber, dob, gender, email }) => {
  const abhaId = generateAbhaNumber();
  const slug = (name || 'citizen')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '.')
    .replace(/^\.+|\.+$/g, '')
    .slice(0, 20);
  const suffix = abhaId.replace(/-/g, '').slice(-4);
  const abhaAddress = `${slug || 'user'}.${suffix}@sbx`;

  if (!isDemoMode()) {
    try {
      const session = await getSessionToken();
      const { baseUrl } = getConfig();
      const response = await axios.post(
        `${baseUrl}/v1/registration/aadhaar/createHealthIdWithPreVerified`,
        { name, phone, aadhaar: aadhaarNumber, dob, gender, email },
        { headers: buildAbdmHeaders(session.accessToken), timeout: 10000 }
      );
      return { mode: 'sandbox', isSimulated: false, ...response.data };
    } catch (error) {
      throw createAbdmGatewayError('createAbha', error);
    }
  }

  const profile = {
    mode: 'mock-simulation',
    isSimulated: true,
    notice: DEMO_NOTICE,
    txnId: uuidv4(),
    abhaId,
    healthIdNumber: abhaId,
    abhaAddress,
    healthId: abhaAddress,
    name: name || 'ABHA Citizen',
    phone,
    dob,
    gender,
    email,
    kycVerified: true,
    status: 'ACTIVE',
    createdAt: new Date().toISOString(),
  };

  demoStore.abhaProfiles.set(abhaId, profile);
  demoStore.abhaProfiles.set(abhaAddress, profile);
  return profile;
};

const verifyAbha = async ({ abhaId, abhaAddress, otp }) => {
  const lookupKey = abhaId || abhaAddress;

  if (!isDemoMode()) {
    try {
      const session = await getSessionToken();
      const { baseUrl } = getConfig();
      const response = await axios.post(
        `${baseUrl}/v1/search/searchByHealthId`,
        { healthId: lookupKey },
        { headers: buildAbdmHeaders(session.accessToken), timeout: 10000 }
      );
      return { mode: 'sandbox', isSimulated: false, verified: true, ...response.data };
    } catch (error) {
      throw createAbdmGatewayError('verifyAbha', error);
    }
  }

  const stored = demoStore.abhaProfiles.get(lookupKey);
  const validFormat =
    /^\d{2}-\d{4}-\d{4}-\d{4}$/.test(String(abhaId || '')) ||
    /@(abdm|sbx|ndhm)$/i.test(String(abhaAddress || ''));

  return {
    mode: 'mock-simulation',
    isSimulated: true,
    notice: DEMO_NOTICE,
    verified: Boolean(stored || validFormat),
    abhaId: stored?.abhaId || abhaId || null,
    abhaAddress: stored?.abhaAddress || abhaAddress || null,
    name: stored?.name || null,
    authMethods: ['AADHAAR_OTP', 'MOBILE_OTP', 'DEMOGRAPHICS'],
    otpValidated: otp
      ? (isDemoOtpAllowed() && String(otp).trim() === '123456') || String(otp).trim().length === 6
      : true,
    verifiedAt: new Date().toISOString(),
  };
};

const searchAbha = async ({ abhaId, abhaAddress, phone }) => {
  const key = abhaId || abhaAddress;

  if (!isDemoMode()) {
    try {
      const session = await getSessionToken();
      const { baseUrl } = getConfig();
      const response = await axios.post(
        `${baseUrl}/v1/search/searchByHealthId`,
        { healthId: key, mobile: phone },
        { headers: buildAbdmHeaders(session.accessToken), timeout: 10000 }
      );
      return { mode: 'sandbox', isSimulated: false, ...response.data };
    } catch (error) {
      throw createAbdmGatewayError('searchAbha', error);
    }
  }

  const found =
    demoStore.abhaProfiles.get(key) ||
    Array.from(demoStore.abhaProfiles.values()).find((p) => phone && p.phone === phone);

  return {
    mode: 'mock-simulation',
    isSimulated: true,
    notice: DEMO_NOTICE,
    found: Boolean(found),
    profile: found || null,
  };
};

const registerHip = async ({ institutionId, name, hipId, facilityType, address }) => {
  const assignedHipId = hipId || `HIP-${uuidv4().slice(0, 8).toUpperCase()}`;

  if (!isDemoMode()) {
    try {
      const session = await getSessionToken();
      const { baseUrl } = getConfig();
      const response = await axios.post(
        `${baseUrl}/v1/bridges/services`,
        { id: assignedHipId, name, type: 'HIP', active: true },
        { headers: buildAbdmHeaders(session.accessToken), timeout: 10000 }
      );
      return { mode: 'sandbox', isSimulated: false, hipId: assignedHipId, ...response.data };
    } catch (error) {
      throw createAbdmGatewayError('registerHip', error);
    }
  }

  const record = {
    mode: 'mock-simulation',
    isSimulated: true,
    notice: DEMO_NOTICE,
    hipId: assignedHipId,
    hfrId: assignedHipId,
    institutionId: institutionId || null,
    name: name || 'Registered Healthcare Facility',
    facilityType: facilityType || 'hospital',
    address: address || {},
    active: true,
    registeredAt: new Date().toISOString(),
  };
  demoStore.registeredHips.set(assignedHipId, record);
  return record;
};

const registerHpr = async ({ userId, name, registrationNumber, specialization, category = 'Doctor' }) => {
  const assignedHprId = `HPR-${uuidv4().slice(0, 8).toUpperCase()}`;

  if (!isDemoMode()) {
    try {
      const session = await getSessionToken();
      const { baseUrl } = getConfig();
      const response = await axios.post(
        `${baseUrl}/v1/hpr/professionals/register`,
        { id: assignedHprId, name, registrationNumber, specialization, category },
        { headers: buildAbdmHeaders(session.accessToken), timeout: 10000 }
      );
      return { mode: 'sandbox', isSimulated: false, hprId: assignedHprId, ...response.data };
    } catch (error) {
      throw createAbdmGatewayError('registerHpr', error);
    }
  }

  const record = {
    mode: 'mock-simulation',
    isSimulated: true,
    notice: DEMO_NOTICE,
    hprId: assignedHprId,
    userId: userId || null,
    name: name || 'Healthcare Professional',
    registrationNumber,
    specialization,
    category,
    verified: true,
    registeredAt: new Date().toISOString(),
  };
  demoStore.registeredHprs.set(assignedHprId, record);
  return record;
};

const requestConsent = async ({
  patientAbhaId,
  hiuId,
  purpose,
  hiTypes = ['DiagnosticReport', 'Prescription', 'OPConsultation'],
  dateRange,
  expiry,
}) => {
  const requestId = uuidv4();
  const consentRequestId = uuidv4();

  if (!isDemoMode()) {
    try {
      const session = await getSessionToken();
      const { baseUrl } = getConfig();
      const response = await axios.post(
        `${baseUrl}/v0.5/consent-requests/init`,
        {
          requestId,
          timestamp: new Date().toISOString(),
          consent: {
            purpose: { text: purpose || 'Care Management', code: 'CAREMGT' },
            patient: { id: patientAbhaId },
            hiu: { id: hiuId || 'HIU-PLATFORM-01' },
            hiTypes,
            permission: {
              accessMode: 'VIEW',
              dateRange: dateRange || {
                from: new Date(Date.now() - 365 * 86400000).toISOString(),
                to: new Date().toISOString(),
              },
              dataEraseAt: expiry || new Date(Date.now() + 30 * 86400000).toISOString(),
            },
          },
        },
        { headers: buildAbdmHeaders(session.accessToken), timeout: 10000 }
      );
      return { mode: 'sandbox', isSimulated: false, requestId, consentRequestId, ...response.data };
    } catch (error) {
      throw createAbdmGatewayError('requestConsent', error);
    }
  }

  const consentReq = {
    mode: 'mock-simulation',
    isSimulated: true,
    notice: DEMO_NOTICE,
    requestId,
    consentRequestId,
    consentArtifactId: `ART-${uuidv4().slice(0, 12)}`,
    patientAbhaId,
    hiuId: hiuId || 'HIU-ABHA-001',
    purpose: purpose || 'Care Management',
    hiTypes,
    status: 'REQUESTED',
    createdAt: new Date().toISOString(),
    expiresAt: expiry || new Date(Date.now() + 30 * 86400000).toISOString(),
  };
  demoStore.consentRequests.set(consentRequestId, consentReq);
  demoStore.consentRequests.set(requestId, consentReq);
  return consentReq;
};

const getConsentStatus = async ({ requestId, consentRequestId }) => {
  const id = consentRequestId || requestId;

  if (!isDemoMode()) {
    try {
      const session = await getSessionToken();
      const { baseUrl } = getConfig();
      const response = await axios.post(
        `${baseUrl}/v0.5/consent-requests/status`,
        { requestId: uuidv4(), timestamp: new Date().toISOString(), consentRequestId: id },
        { headers: buildAbdmHeaders(session.accessToken), timeout: 10000 }
      );
      return { mode: 'sandbox', isSimulated: false, ...response.data };
    } catch (error) {
      throw createAbdmGatewayError('getConsentStatus', error);
    }
  }

  const stored = demoStore.consentRequests.get(id);
  return {
    mode: 'mock-simulation',
    isSimulated: true,
    notice: DEMO_NOTICE,
    consentRequestId: id,
    status: stored?.status || 'REQUESTED',
    consentArtefacts: stored ? [{ id: stored.consentArtifactId }] : [],
    checkedAt: new Date().toISOString(),
  };
};

const requestHealthInfo = async ({ consentId, dateRange, dataPushUrl }) => {
  const transactionId = uuidv4();

  if (!isDemoMode()) {
    try {
      const session = await getSessionToken();
      const { baseUrl } = getConfig();
      const response = await axios.post(
        `${baseUrl}/v0.5/health-information/cm/request`,
        {
          requestId: uuidv4(),
          timestamp: new Date().toISOString(),
          hiRequest: {
            consent: { id: consentId },
            dateRange: dateRange || {
              from: new Date(Date.now() - 365 * 86400000).toISOString(),
              to: new Date().toISOString(),
            },
            dataPushUrl: dataPushUrl || 'http://localhost:5001/api/abdm/hip/health-info/transfer',
          },
        },
        { headers: buildAbdmHeaders(session.accessToken), timeout: 10000 }
      );
      return { mode: 'sandbox', isSimulated: false, transactionId, ...response.data };
    } catch (error) {
      throw createAbdmGatewayError('requestHealthInfo', error);
    }
  }

  const txn = {
    mode: 'mock-simulation',
    isSimulated: true,
    notice: DEMO_NOTICE,
    transactionId,
    consentId,
    status: 'ACKNOWLEDGED',
    requestedAt: new Date().toISOString(),
  };
  demoStore.healthInfoTransactions.set(transactionId, txn);
  return txn;
};

const transferHealthInfo = async ({ transactionId, consentId, fhirBundle }) => {
  const txnId = transactionId || uuidv4();
  const encryptedEnvelope = encryptPayload(fhirBundle || {});
  const simulated = isDemoMode();

  return {
    mode: simulated ? 'mock-simulation' : 'sandbox-bridge',
    isSimulated: simulated,
    ...(simulated ? { notice: DEMO_NOTICE } : {}),
    transactionId: txnId,
    consentId,
    transferStatus: 'DELIVERED',
    encryptionAlgorithm: 'AES-256-GCM',
    encryptedEnvelope,
    bundleCount: fhirBundle?.total || 0,
    fhirBundle,
    transferredAt: new Date().toISOString(),
  };
};

module.exports = {
  isDemoMode,
  getGatewayStatus,
  getSessionToken,
  createAbha,
  verifyAbha,
  searchAbha,
  registerHip,
  registerHpr,
  requestConsent,
  getConsentStatus,
  requestHealthInfo,
  transferHealthInfo,
};
