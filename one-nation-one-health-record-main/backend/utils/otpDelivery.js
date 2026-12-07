const fs = require('fs');
const path = require('path');
const axios = require('axios');

const ENV_FILE_PATH = path.resolve(__dirname, '..', '.env');

/**
 * Formats a mobile number to E.164 format using DEFAULT_COUNTRY_CODE (defaults to +91).
 */
const normalizePhoneToE164 = (phone = '') => {
  const raw = String(phone || '').trim();
  if (!raw) return '';
  if (raw.startsWith('+')) {
    return `+${raw.replace(/\D/g, '')}`;
  }
  const digits = raw.replace(/\D/g, '');
  if (!digits) return '';
  if (digits.length === 10) {
    const cc = process.env.DEFAULT_COUNTRY_CODE || '+91';
    return `${cc.startsWith('+') ? cc : `+${cc}`}${digits}`;
  }
  if (digits.length === 11 && digits.startsWith('0')) {
    const cc = process.env.DEFAULT_COUNTRY_CODE || '+91';
    return `${cc.startsWith('+') ? cc : `+${cc}`}${digits.slice(1)}`;
  }
  return `+${digits}`;
};

/**
 * Masks a phone number for safe UI/API display (e.g. +91 ******7898).
 */
const maskPhoneNumber = (phone = '') => {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits) return '';
  const visible = digits.slice(-4);
  if (digits.length > 10) {
    const cc = digits.slice(0, digits.length - 10);
    return `+${cc} ******${visible}`;
  }
  return `******${visible}`;
};

const getOtpExpiryMinutes = () => {
  const mins = Number(process.env.OTP_EXPIRY_MINUTES);
  return Number.isFinite(mins) && mins > 0 ? mins : 5;
};

const getCleanEnv = (key) => {
  let val = String(process.env[key] || '').trim();
  if (
    (val.startsWith('"') && val.endsWith('"')) ||
    (val.startsWith("'") && val.endsWith("'"))
  ) {
    val = val.slice(1, -1).trim();
  }
  if (!val || /^your_|^replace_with_/i.test(val)) return '';
  return val;
};

/**
 * Resolves the active SMS provider from environment variables.
 * Whenever FAST2SMS_API_KEY is present and no other live gateway is explicitly forced,
 * Fast2SMS is always selected instead of local demo mode.
 */
const resolveSmsProvider = () => {
  const hasFast2Sms = Boolean(getCleanEnv('FAST2SMS_API_KEY'));
  const explicit = String(process.env.SMS_PROVIDER || '')
    .trim()
    .replace(/^['"]|['"]$/g, '')
    .toLowerCase();

  if (explicit && !['auto', 'none', 'demo', 'local'].includes(explicit)) {
    return explicit;
  }

  if (hasFast2Sms) {
    return 'fast2sms';
  }
  if (
    getCleanEnv('TWILIO_ACCOUNT_SID') &&
    getCleanEnv('TWILIO_AUTH_TOKEN') &&
    (getCleanEnv('TWILIO_PHONE_NUMBER') || getCleanEnv('TWILIO_MESSAGING_SERVICE_SID'))
  ) {
    return 'twilio';
  }
  if (getCleanEnv('MSG91_AUTH_KEY') && getCleanEnv('MSG91_TEMPLATE_ID')) {
    return 'msg91';
  }
  if (getCleanEnv('SMS_WEBHOOK_URL')) {
    return 'webhook';
  }
  return 'none';
};

const isFast2SmsConfigured = () => Boolean(getCleanEnv('FAST2SMS_API_KEY'));
const isSmsGatewayConfigured = () => resolveSmsProvider() !== 'none';

/**
 * Returns non-secret SMS/Fast2SMS readiness diagnostics for startup logs and /api/health.
 */
const getSmsConfigStatus = () => {
  const provider = resolveSmsProvider();
  return {
    envFilePath: ENV_FILE_PATH,
    envFileExists: fs.existsSync(ENV_FILE_PATH),
    provider,
    fast2SmsConfigured: isFast2SmsConfigured(),
    fast2SmsRoute: getCleanEnv('FAST2SMS_ROUTE') || 'otp',
    smsGatewayConfigured: provider !== 'none',
    otpExpiryMinutes: getOtpExpiryMinutes(),
  };
};

/**
 * Prints a safe startup check indicating whether Fast2SMS is configured without exposing secrets.
 */
const logSmsStartupStatus = () => {
  const status = getSmsConfigStatus();
  if (status.fast2SmsConfigured && status.provider === 'fast2sms') {
    console.info(
      `[SMS Startup Check] FAST2SMS_API_KEY: CONFIGURED | provider=fast2sms | route=${status.fast2SmsRoute} | expiry=${status.otpExpiryMinutes}m | env=${status.envFilePath}`
    );
  } else if (status.smsGatewayConfigured) {
    console.info(
      `[SMS Startup Check] SMS Gateway: CONFIGURED | provider=${status.provider} | expiry=${status.otpExpiryMinutes}m | env=${status.envFilePath}`
    );
  } else {
    console.warn(
      `[SMS Startup Check] FAST2SMS_API_KEY: NOT SET in ${status.envFilePath} (envExists=${status.envFileExists}). OTPs are using local dev demo mode (terminal-only) until FAST2SMS_API_KEY is added and server restarts.`
    );
  }
  return status;
};

const sendViaTwilio = async (toE164, message) => {
  const sid = process.env.TWILIO_ACCOUNT_SID;
  const token = process.env.TWILIO_AUTH_TOKEN;
  const auth = Buffer.from(`${sid}:${token}`).toString('base64');

  const params = new URLSearchParams();
  params.append('To', toE164);
  if (process.env.TWILIO_MESSAGING_SERVICE_SID) {
    params.append('MessagingServiceSid', process.env.TWILIO_MESSAGING_SERVICE_SID);
  } else {
    params.append('From', process.env.TWILIO_PHONE_NUMBER);
  }
  params.append('Body', message);

  await axios.post(
    `https://api.twilio.com/2010-04-01/Accounts/${encodeURIComponent(sid)}/Messages.json`,
    params.toString(),
    {
      headers: {
        Authorization: `Basic ${auth}`,
        'Content-Type': 'application/x-www-form-urlencoded',
      },
      timeout: 10000,
    }
  );
};

const sendViaFast2Sms = async (toE164, otp, message) => {
  const apiKey = getCleanEnv('FAST2SMS_API_KEY');
  if (!apiKey) {
    const err = new Error('FAST2SMS_API_KEY is not configured in backend/.env.');
    err.statusCode = 503;
    throw err;
  }

  const digits = String(toE164 || '').replace(/\D/g, '');
  const localTenDigits = digits.slice(-10);
  if (!/^\d{10}$/.test(localTenDigits)) {
    const err = new Error('Fast2SMS requires a valid 10-digit Indian mobile number.');
    err.statusCode = 400;
    throw err;
  }

  const route = String(getCleanEnv('FAST2SMS_ROUTE') || 'otp').toLowerCase();
  let payload;
  if (route === 'otp') {
    payload = {
      variables_values: String(otp),
      route: 'otp',
      numbers: localTenDigits,
    };
  } else if (route === 'dlt') {
    payload = {
      route: 'dlt',
      sender_id: getCleanEnv('FAST2SMS_SENDER_ID'),
      message: getCleanEnv('FAST2SMS_TEMPLATE_ID') || message,
      variables_values: String(otp),
      flash: 0,
      numbers: localTenDigits,
    };
  } else {
    payload = {
      route: 'q',
      message,
      language: 'english',
      flash: 0,
      numbers: localTenDigits,
    };
  }

  const endpoint = getCleanEnv('FAST2SMS_API_URL') || 'https://www.fast2sms.com/dev/bulkV2';
  const res = await axios.post(endpoint, payload, {
    headers: {
      authorization: apiKey,
      'Content-Type': 'application/json',
    },
    timeout: 10000,
  });

  if (!res?.data || res.data.return !== true) {
    const rawDetail = res?.data?.message;
    const detail =
      (Array.isArray(rawDetail) ? rawDetail.join(', ') : rawDetail) ||
      'Fast2SMS did not confirm SMS delivery (return !== true).';
    const err = new Error(detail);
    err.statusCode = 502;
    throw err;
  }

  return res.data;
};

const sendViaMsg91 = async (toE164, otp) => {
  const mobile = toE164.replace(/\D/g, '');
  await axios.post(
    'https://control.msg91.com/api/v5/otp',
    {
      template_id: process.env.MSG91_TEMPLATE_ID,
      mobile,
      otp,
    },
    {
      headers: {
        authkey: process.env.MSG91_AUTH_KEY,
        'Content-Type': 'application/json',
      },
      timeout: 10000,
    }
  );
};

const sendViaWebhook = async (toE164, otp, message, purpose) => {
  const headers = { 'Content-Type': 'application/json' };
  if (process.env.SMS_WEBHOOK_SECRET) {
    headers['x-sms-webhook-secret'] = process.env.SMS_WEBHOOK_SECRET;
  }
  await axios.post(
    process.env.SMS_WEBHOOK_URL,
    { phone: toE164, otp, message, purpose },
    { headers, timeout: 10000 }
  );
};

/**
 * Dispatches an OTP SMS to the user's phone number using the configured SMS provider.
 * Never returns the plaintext OTP to API callers; fails closed in production if unconfigured.
 */
const sendOtpToPhone = async ({ phone, otp, purpose = 'verification' }) => {
  const toE164 = normalizePhoneToE164(phone);
  const maskedPhone = maskPhoneNumber(toE164 || phone);

  if (!toE164) {
    const err = new Error('A valid mobile phone number is required for OTP verification.');
    err.statusCode = 400;
    throw err;
  }

  const expiryMinutes = getOtpExpiryMinutes();
  const message = `Your ABHA Health Platform ${purpose} OTP is ${otp}. Valid for ${expiryMinutes} minutes. Do not share this code with anyone.`;
  const provider = resolveSmsProvider();

  if (provider === 'none') {
    if (process.env.NODE_ENV === 'production') {
      const err = new Error(
        'Fast2SMS gateway is not configured in backend/.env. Set FAST2SMS_API_KEY before enabling production registration.'
      );
      err.statusCode = 503;
      throw err;
    }

    // In local development demo mode without Fast2SMS credentials, log only to the
    // local development server terminal (never in production logs or API responses).
    if (process.env.NODE_ENV === 'development') {
      console.info(
        `[SMS-DEV-DEMO] Fast2SMS key not set. Local dev OTP for ${toE164} (${purpose}): ${otp}`
      );
    }

    return {
      dispatched: false,
      channel: 'demo-local',
      maskedPhone,
      recipientPhone: toE164,
    };
  }

  try {
    let providerMeta = null;
    if (provider === 'twilio') {
      await sendViaTwilio(toE164, message);
    } else if (provider === 'fast2sms') {
      providerMeta = await sendViaFast2Sms(toE164, otp, message);
    } else if (provider === 'msg91') {
      await sendViaMsg91(toE164, otp);
    } else if (provider === 'webhook') {
      await sendViaWebhook(toE164, otp, message, purpose);
    } else {
      const err = new Error(`Unsupported SMS_PROVIDER: ${provider}`);
      err.statusCode = 500;
      throw err;
    }

    return {
      dispatched: true,
      channel: provider,
      maskedPhone,
      recipientPhone: toE164,
      requestId: providerMeta?.request_id || undefined,
    };
  } catch (upstreamError) {
    if (upstreamError.statusCode) throw upstreamError;
    const rawMsg = upstreamError?.response?.data?.message;
    const providerDetail =
      (Array.isArray(rawMsg) ? rawMsg.join(', ') : rawMsg) ||
      upstreamError?.response?.data?.error_message ||
      upstreamError?.message ||
      'Upstream SMS gateway rejected the request.';
    const err = new Error(`Failed to send SMS OTP to ${maskedPhone}: ${providerDetail}`);
    err.statusCode = 502;
    throw err;
  }
};

module.exports = {
  normalizePhoneToE164,
  maskPhoneNumber,
  resolveSmsProvider,
  isFast2SmsConfigured,
  isSmsGatewayConfigured,
  getSmsConfigStatus,
  logSmsStartupStatus,
  getOtpExpiryMinutes,
  sendOtpToPhone,
};
