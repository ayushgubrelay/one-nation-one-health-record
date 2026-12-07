const fs = require('fs');
const path = require('path');
const http = require('http');
const https = require('https');
const express = require('express');
const dotenv = require('dotenv');
const helmet = require('helmet');
const cors = require('cors');
const morgan = require('morgan');
const mongoose = require('mongoose');

const ENV_FILE_PATH = path.join(__dirname, '.env');
dotenv.config({
  path: ENV_FILE_PATH,
  ...(require.main === module && process.env.NODE_ENV !== 'test' ? { override: true } : {}),
});

const connectDB = require('./config/db');
const { validateSecurityConfig } = require('./config/security');
const { getSmsConfigStatus, logSmsStartupStatus } = require('./utils/otpDelivery');
const errorHandler = require('./middleware/errorHandler');
const { generalLimiter } = require('./middleware/rateLimiter');
const { sanitizeRequest } = require('./middleware/sanitize');

const authRoutes = require('./routes/authRoutes');
const patientRoutes = require('./routes/patientRoutes');
const doctorRoutes = require('./routes/doctorRoutes');
const pharmacyRoutes = require('./routes/pharmacyRoutes');
const laboratoryRoutes = require('./routes/laboratoryRoutes');
const adminRoutes = require('./routes/adminRoutes');
const healthRecordRoutes = require('./routes/healthRecordRoutes');
const consentRoutes = require('./routes/consentRoutes');
const appointmentRoutes = require('./routes/appointmentRoutes');
const abdmRoutes = require('./routes/abdmRoutes');
const documentRoutes = require('./routes/documentRoutes');

validateSecurityConfig();

const app = express();

// Security & middleware
app.use(
  helmet({
    crossOriginResourcePolicy: { policy: 'cross-origin' },
  })
);
const allowedOrigins = (
  process.env.CORS_ORIGIN || 'http://localhost:3000,http://127.0.0.1:3000'
)
  .split(',')
  .map((o) => o.trim())
  .filter(Boolean);
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow non-browser tools (curl/Postman) and whitelisted origins
      if (!origin || allowedOrigins.includes(origin)) return callback(null, true);
      return callback(new Error(`CORS blocked for origin: ${origin}`));
    },
    credentials: true,
  })
);
if (process.env.NODE_ENV !== 'test') {
  app.use(morgan('dev'));
}
app.use(express.json({ limit: '10mb' }));
app.use(express.urlencoded({ extended: true, limit: '10mb' }));
app.use(sanitizeRequest);

// Apply general rate limiter to API routes
app.use('/api', generalLimiter);

// Health check endpoint
app.get('/api/health', (_req, res) => {
  const dbStates = {
    0: 'disconnected',
    1: 'connected',
    2: 'connecting',
    3: 'disconnecting',
  };

  const smsStatus = getSmsConfigStatus();

  return res.status(200).json({
    success: true,
    status: 'OK',
    service: 'One Nation One Health Record - ABHA Integrated Platform',
    environment: process.env.NODE_ENV || 'development',
    database: dbStates[mongoose.connection.readyState] || 'unknown',
    security: {
      rbac: true,
      encryption: 'AES-256-GCM',
      publicUploadsDisabled: true,
      nosqlSanitization: true,
      httpsConfigured: Boolean(
        process.env.HTTPS_ENABLED === 'true' && process.env.SSL_KEY_PATH && process.env.SSL_CERT_PATH
      ),
    },
    smsOtp: {
      configured: smsStatus.smsGatewayConfigured,
      fast2SmsConfigured: smsStatus.fast2SmsConfigured,
      provider: smsStatus.provider,
      otpExpiryMinutes: smsStatus.otpExpiryMinutes,
    },
    timestamp: new Date().toISOString(),
  });
});

// Mount API routes
app.use('/api/auth', authRoutes);
app.use('/api/patients', patientRoutes);
app.use('/api/doctors', doctorRoutes);
app.use('/api/pharmacy', pharmacyRoutes);
app.use('/api/laboratory', laboratoryRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/health-records', healthRecordRoutes);
app.use('/api/consent', consentRoutes);
app.use('/api/consents', consentRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/abdm', abdmRoutes);
app.use('/api/documents', documentRoutes);

// 404 handler for unmatched routes
app.use((req, res) => {
  return res.status(404).json({
    success: false,
    message: `Route not found: ${req.method} ${req.originalUrl}`,
  });
});

// Centralized error handler
app.use(errorHandler);

const PORT = process.env.PORT || 5001;

const startServer = async () => {
  validateSecurityConfig();
  logSmsStartupStatus();
  await connectDB();

  const useHttps =
    process.env.HTTPS_ENABLED === 'true' &&
    process.env.SSL_KEY_PATH &&
    process.env.SSL_CERT_PATH &&
    fs.existsSync(process.env.SSL_KEY_PATH) &&
    fs.existsSync(process.env.SSL_CERT_PATH);

  const server = useHttps
    ? https.createServer(
        {
          key: fs.readFileSync(process.env.SSL_KEY_PATH),
          cert: fs.readFileSync(process.env.SSL_CERT_PATH),
        },
        app
      )
    : http.createServer(app);

   server.listen(PORT, '0.0.0.0', () => {
    console.log(
        `ABHA Health Platform backend running over ${useHttps ? 'HTTPS' : 'HTTP'} in ${
          process.env.NODE_ENV || 'development'
        } mode on port ${PORT}`
      );
    });

  return server;
};

if (require.main === module) {
  startServer();
}

module.exports = { app, startServer };
