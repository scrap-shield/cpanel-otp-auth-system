'use strict';

const REDACTED_KEYS = new Set([
  'password',
  'password_hash',
  'newPassword',
  'confirmPassword',
  'otp',
  'otp_hash',
  'code',
  'token',
  'resetToken',
  'authorization',
  'cookie',
  'set-cookie',
  'SMTP_PASSWORD',
  'DB_PASSWORD',
  'OTP_SECRET',
  'SESSION_SECRET',
]);

function sanitize(value, depth = 0) {
  if (depth > 4) return '[MaxDepth]';
  if (value === null || value === undefined) return value;
  if (typeof value !== 'object') return value;
  if (value instanceof Error) {
    return {
      name: value.name,
      message: value.message,
      code: value.code || undefined,
    };
  }
  if (Array.isArray(value)) {
    return value.map((item) => sanitize(item, depth + 1));
  }

  const out = {};
  for (const [key, val] of Object.entries(value)) {
    if (REDACTED_KEYS.has(key) || REDACTED_KEYS.has(key.toLowerCase())) {
      out[key] = '[REDACTED]';
    } else {
      out[key] = sanitize(val, depth + 1);
    }
  }
  return out;
}

function log(level, message, meta) {
  const entry = {
    time: new Date().toISOString(),
    level,
    message,
    ...(meta !== undefined ? { meta: sanitize(meta) } : {}),
  };
  const line = JSON.stringify(entry);
  if (level === 'error') {
    console.error(line);
  } else if (level === 'warn') {
    console.warn(line);
  } else {
    console.log(line);
  }
}

module.exports = {
  info: (message, meta) => log('info', message, meta),
  warn: (message, meta) => log('warn', message, meta),
  error: (message, meta) => log('error', message, meta),
};
