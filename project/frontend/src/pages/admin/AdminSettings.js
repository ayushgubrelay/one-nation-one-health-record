import React, { useEffect, useState } from 'react';
import { toast } from 'react-toastify';
import { FaCog, FaSave, FaShieldAlt, FaExchangeAlt } from 'react-icons/fa';
import { adminAPI, abdmAPI } from '../../services/api';
import { isDemoSession } from '../../utils/mockData';

const AdminSettings = () => {
  const [settings, setSettings] = useState({
    abdmGatewayUrl: 'https://dev.abdm.gov.in/gateway/v0.5',
    defaultConsentExpiryDays: 180,
    requireHfrVerification: true,
    requireHprKyc: true,
    auditRetentionDays: 365,
    fhirStrictValidation: true,
  });
  const [saving, setSaving] = useState(false);
  const [abdmStatus, setAbdmStatus] = useState(null);
  const [gatewayModeInfo, setGatewayModeInfo] = useState(null);
  const [testingAbdm, setTestingAbdm] = useState(false);

  const handleTestAbdmSession = async () => {
    setTestingAbdm(true);
    try {
      if (isDemoSession()) {
        setAbdmStatus({
          mode: 'mock-simulation',
          isSimulated: true,
          tokenType: 'bearer',
          issuedAt: new Date().toISOString(),
        });
        toast.info('ABDM Gateway ran in Mock Simulation Mode (Demo Session).');
      } else {
        const res = await abdmAPI.createSession();
        const data = res?.data?.data || res?.data?.session || res?.data;
        setAbdmStatus(data);
        toast.success(
          data?.isSimulated
            ? 'ABDM Gateway handshake responded in Mock Simulation Mode.'
            : `ABDM Live Sandbox Session active (${data?.mode || 'sandbox'})`
        );
      }
    } catch (err) {
      toast.error(err?.response?.data?.message || 'ABDM Gateway handshake failed.');
    } finally {
      setTestingAbdm(false);
    }
  };

  useEffect(() => {
    const loadSettings = async () => {
      if (isDemoSession()) {
        setGatewayModeInfo({ mode: 'mock-simulation', isSimulated: true, sandboxConfigured: false });
        return;
      }
      try {
        const [settingsRes, statusRes] = await Promise.allSettled([
          adminAPI.getSettings(),
          abdmAPI.getStatus(),
        ]);
        if (settingsRes.status === 'fulfilled') {
          const loaded = settingsRes.value?.data?.data || settingsRes.value?.data;
          if (loaded) setSettings((prev) => ({ ...prev, ...loaded }));
        }
        if (statusRes.status === 'fulfilled') {
          const st = statusRes.value?.data?.data || statusRes.value?.data;
          if (st) setGatewayModeInfo(st);
        }
      } catch {
        // Keep defaults cleanly
      }
    };
    loadSettings();
  }, []);

  const handleSave = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      if (!isDemoSession()) {
        await adminAPI.updateSettings(settings);
      }
      toast.success('ABDM Gateway & Governance settings saved.');
    } catch (err) {
      toast.error(err?.response?.data?.message || 'Unable to save settings.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-in">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">ABDM Platform Settings</h1>
        <p className="mt-1 text-sm text-slate-600">
          Configure ABDM Sandbox/Production gateway endpoints, consent TTL policies, and KYC guardrails.
        </p>
      </div>

      <form
        onSubmit={handleSave}
        className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-6"
      >
        <div className="flex items-center gap-2 border-b border-slate-100 pb-3">
          <FaCog className="h-4 w-4 text-primary-600" aria-hidden="true" />
          <h2 className="text-lg font-bold text-slate-900">Gateway &amp; Compliance Policies</h2>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 gap-5">
          <div className="md:col-span-2">
            <label htmlFor="abdm-gw-url" className="block text-xs font-semibold text-slate-700 mb-1.5">
              ABDM HIE-CM Gateway Endpoint
            </label>
            <input
              id="abdm-gw-url"
              type="url"
              required
              value={settings.abdmGatewayUrl}
              onChange={(e) => setSettings((p) => ({ ...p, abdmGatewayUrl: e.target.value }))}
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-mono text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="consent-ttl" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Default Consent Validity Window (Days)
            </label>
            <input
              id="consent-ttl"
              type="number"
              min={1}
              max={730}
              value={settings.defaultConsentExpiryDays}
              onChange={(e) =>
                setSettings((p) => ({ ...p, defaultConsentExpiryDays: Number(e.target.value) }))
              }
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
          </div>

          <div>
            <label htmlFor="audit-retention" className="block text-xs font-semibold text-slate-700 mb-1.5">
              Immutable Audit Log Retention (Days)
            </label>
            <input
              id="audit-retention"
              type="number"
              min={90}
              max={3650}
              value={settings.auditRetentionDays}
              onChange={(e) =>
                setSettings((p) => ({ ...p, auditRetentionDays: Number(e.target.value) }))
              }
              className="w-full rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm text-slate-900"
            />
          </div>
        </div>

        <div className="space-y-3 rounded-xl bg-slate-50 border border-slate-200 p-4">
          <p className="text-xs font-bold uppercase tracking-wider text-slate-600 flex items-center gap-1.5">
            <FaShieldAlt className="h-3.5 w-3.5 text-healthcare-600" aria-hidden="true" />
            Security &amp; Verification Enforcement
          </p>

          <label className="flex items-center gap-3 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.requireHfrVerification}
              onChange={(e) =>
                setSettings((p) => ({ ...p, requireHfrVerification: e.target.checked }))
              }
              className="rounded border-slate-300 text-primary-600"
            />
            <span>Require HFR Facility Verification before publishing patient clinical records</span>
          </label>

          <label className="flex items-center gap-3 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.requireHprKyc}
              onChange={(e) => setSettings((p) => ({ ...p, requireHprKyc: e.target.checked }))}
              className="rounded border-slate-300 text-primary-600"
            />
            <span>Require HPR Registration KYC approval for Doctor portal access</span>
          </label>

          <label className="flex items-center gap-3 text-sm text-slate-800 cursor-pointer">
            <input
              type="checkbox"
              checked={settings.fhirStrictValidation}
              onChange={(e) =>
                setSettings((p) => ({ ...p, fhirStrictValidation: e.target.checked }))
              }
              className="rounded border-slate-300 text-primary-600"
            />
            <span>Enforce NRCeS FHIR R4 India Profile validation on incoming payloads</span>
          </label>
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={saving}
            className="inline-flex items-center gap-2 rounded-xl bg-primary-600 px-6 py-2.5 text-sm font-bold text-white shadow hover:bg-primary-700 disabled:opacity-50"
          >
            <FaSave className="h-4 w-4" aria-hidden="true" />
            {saving ? 'Saving...' : 'Save Platform Settings'}
          </button>
        </div>
      </form>

      {/* ABDM Sandbox Gateway Connectivity Test */}
      <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-card space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 pb-3">
          <div className="flex items-center gap-2.5">
            <FaExchangeAlt className="h-4 w-4 text-abha-600" aria-hidden="true" />
            <h2 className="text-lg font-bold text-slate-900">ABDM Sandbox Bridge Diagnostics</h2>
            {gatewayModeInfo ? (
              <span
                className={`rounded-full px-2.5 py-0.5 text-[11px] font-bold ${
                  gatewayModeInfo.isSimulated
                    ? 'bg-amber-100 text-amber-800 border border-amber-200'
                    : 'bg-emerald-100 text-emerald-800 border border-emerald-200'
                }`}
              >
                {gatewayModeInfo.isSimulated ? 'Mock Simulation Mode' : 'Live ABDM Sandbox'}
              </span>
            ) : null}
          </div>
          <button
            type="button"
            disabled={testingAbdm}
            onClick={handleTestAbdmSession}
            className="inline-flex items-center gap-2 rounded-lg bg-abha-600 hover:bg-abha-700 px-4 py-2 text-xs font-bold text-white disabled:opacity-50"
          >
            {testingAbdm ? 'Testing Handshake...' : 'Test ABDM Session Handshake'}
          </button>
        </div>

        <p className="text-xs text-slate-600">
          {gatewayModeInfo?.isSimulated
            ? 'Currently running in offline Mock Simulation mode (no live NHA ABDM credentials configured). Configure ABDM_CLIENT_ID, ABDM_CLIENT_SECRET, and ABDM_DEMO_MODE=false on the server for live ABDM Sandbox calls.'
            : 'Verify Gateway session token issuance, HIP/HIU bridge availability, and AES-256-GCM FHIR exchange readiness.'}
        </p>

        {abdmStatus ? (
          <pre className="rounded-xl bg-slate-900 p-4 text-[11px] font-mono text-emerald-300 overflow-x-auto">
            {JSON.stringify(abdmStatus, null, 2)}
          </pre>
        ) : null}
      </section>
    </div>
  );
};

export default AdminSettings;
