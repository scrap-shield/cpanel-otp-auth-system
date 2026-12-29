'use strict';

const dotenv = require('dotenv');
const path = require('path');

// Load .env from backend root without overriding host-provided env vars (e.g. cPanel Node.js App UI)
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

function toInt(value, fallback) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toBool(value, fallback) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const normalized = value.trim().toLowerCase();
    if (normalized === 'true' || normalized === '1' || normalized === 'yes') return true;
    if (normalized === 'false' || normalized === '0' || normalized === 'no') return false;
  }
  return fallback;
}

function parseList(value, fallback = []) {
  if (!value || typeof value !== 'string') return fallback;
  return value
    .split(',')
    .map((item) => item.trim().replace(/\/+$/, ''))
    .filter(Boolean);
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';

const config = {
  nodeEnv,
  isProduction,
  port: toInt(process.env.PORT, 3001),
  appName: process.env.APP_NAME || 'Example',
  trustProxy: toInt(process.env.TRUST_PROXY, isProduction ? 1 : 0),
  frontendUrl: (process.env.FRONTEND_URL || 'http://localhost:3000').replace(/\/+$/, ''),
  corsOrigins: parseList(
    process.env.CORS_ORIGINS,
    isProduction ? [] : ['http://localhost:3000', 'http://127.0.0.1:3000']
  ),

  db: {
    host: process.env.DB_HOST || 'localhost',
    port: toInt(process.env.DB_PORT, 3306),
    name: process.env.DB_NAME || '',
    user: process.env.DB_USER || '',
    password: process.env.DB_PASSWORD || '',
    connectionLimit: Math.max(1, Math.min(toInt(process.env.DB_CONNECTION_LIMIT, 5), 20)),
  },

  secrets: {
    otp: process.env.OTP_SECRET || '',
    session: process.env.SESSION_SECRET || '',
  },

  otp: {
    expiryMinutes: Math.max(1, toInt(process.env.OTP_EXPIRY_MINUTES, 5)),
    resendCooldownSeconds: Math.max(15, toInt(process.env.OTP_RESEND_COOLDOWN_SECONDS, 60)),
    maxAttempts: Math.max(1, Math.min(toInt(process.env.OTP_MAX_ATTEMPTS, 5), 10)),
    attemptWindowMinutes: Math.max(5, toInt(process.env.OTP_ATTEMPT_WINDOW_MINUTES, 15)),
    maxSendsPerHour: Math.max(1, toInt(process.env.OTP_MAX_SENDS_PER_HOUR, 5)),
    resetTokenTtlMinutes: Math.max(5, toInt(process.env.RESET_TOKEN_TTL_MINUTES, 10)),
  },

  session: {
    cookieName: process.env.SESSION_COOKIE_NAME || 'auth_session',
    csrfCookieName: process.env.CSRF_COOKIE_NAME || 'csrf_token',
    ttlHours: Math.max(1, toInt(process.env.SESSION_TTL_HOURS, 24)),
    cookieDomain: (process.env.COOKIE_DOMAIN || '').trim() || undefined,
    cookieSecure: toBool(process.env.COOKIE_SECURE, isProduction),
    cookieSameSite: (process.env.COOKIE_SAME_SITE || 'lax').trim().toLowerCase(),
  },

  smtp: {
    host: process.env.SMTP_HOST || '',
    port: toInt(process.env.SMTP_PORT, 465),
    secure: toBool(process.env.SMTP_SECURE, true),
    user: process.env.SMTP_USER || '',
    password: process.env.SMTP_PASSWORD || '',
    fromName: process.env.SMTP_FROM_NAME || process.env.APP_NAME || 'Example',
    fromEmail: process.env.SMTP_FROM_EMAIL || process.env.SMTP_USER || '',
    verifyOnStartup: toBool(process.env.SMTP_VERIFY_ON_STARTUP, true),
  },

  cleanup: {
    intervalMinutes: Math.max(5, toInt(process.env.CLEANUP_INTERVAL_MINUTES, 30)),
    otpRetentionHours: Math.max(1, toInt(process.env.OTP_RETENTION_HOURS, 24)),
  },
};

function validateConfig() {
  const errors = [];

  if (!config.db.name) errors.push('DB_NAME is required');
  if (!config.db.user) errors.push('DB_USER is required');

  if (!config.secrets.otp || config.secrets.otp.length < 32) {
    errors.push('OTP_SECRET must be set and at least 32 characters long');
  }
  if (!config.secrets.session || config.secrets.session.length < 32) {
    errors.push('SESSION_SECRET must be set and at least 32 characters long');
  }
  if (isProduction && config.corsOrigins.length === 0) {
    errors.push('CORS_ORIGINS must specify at least one allowed origin in production');
  }
  if (!['lax', 'strict', 'none'].includes(config.session.cookieSameSite)) {
    errors.push('COOKIE_SAME_SITE must be one of: lax, strict, none');
  }
  if (config.session.cookieSameSite === 'none' && !config.session.cookieSecure) {
    errors.push('COOKIE_SECURE must be true when COOKIE_SAME_SITE is none');
  }
  if (isProduction) {
    if (!config.smtp.host) errors.push('SMTP_HOST is required in production');
    if (!config.smtp.user) errors.push('SMTP_USER is required in production');
    if (!config.smtp.password) errors.push('SMTP_PASSWORD is required in production');
    if (!config.smtp.fromEmail) errors.push('SMTP_FROM_EMAIL is required in production');
  }

  if (errors.length > 0) {
    const err = new Error(`Invalid environment configuration:\n- ${errors.join('\n- ')}`);
    err.code = 'CONFIG_ERROR';
    throw err;
  }
}

module.exports = { config, validateConfig };
