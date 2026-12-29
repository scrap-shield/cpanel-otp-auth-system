'use strict';

const crypto = require('crypto');
const bcrypt = require('bcryptjs');
const { config } = require('../config/env');

const BCRYPT_ROUNDS = 12;

function normalizeEmail(email) {
  return String(email || '').trim().toLowerCase();
}

/**
 * Generates a cryptographically secure 6-digit numeric OTP (000000-999999).
 */
function generateOtp() {
  return crypto.randomInt(0, 1_000_000).toString().padStart(6, '0');
}

/**
 * Hashes an OTP using HMAC-SHA256 bound to email and purpose so hashes
 * cannot be replayed across different accounts or workflows.
 */
function hashOtp(email, purpose, otp) {
  const payload = `${purpose}:${normalizeEmail(email)}:${String(otp)}`;
  return crypto.createHmac('sha256', config.secrets.otp).update(payload).digest('hex');
}

/**
 * Constant-time comparison of two hex hash strings.
 */
function safeEqualHex(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string') return false;
  if (a.length !== b.length || a.length === 0) return false;
  try {
    const bufA = Buffer.from(a, 'hex');
    const bufB = Buffer.from(b, 'hex');
    if (bufA.length !== bufB.length || bufA.length === 0) return false;
    return crypto.timingSafeEqual(bufA, bufB);
  } catch {
    return false;
  }
}

function generateOpaqueToken(byteLength = 32) {
  return crypto.randomBytes(byteLength).toString('base64url');
}

function hashSessionToken(token) {
  return crypto.createHash('sha256').update(String(token)).digest('hex');
}

function fingerprintPasswordHash(passwordHash) {
  return crypto.createHash('sha256').update(String(passwordHash)).digest('hex').slice(0, 16);
}

/**
 * Creates a short-lived HMAC-signed password reset token tied to the verified
 * OTP record and the user's current password hash fingerprint (single-use).
 */
function createPasswordResetToken({ otpId, userId, email, passwordHash, ttlMinutes }) {
  const exp = Date.now() + ttlMinutes * 60 * 1000;
  const payload = Buffer.from(
    JSON.stringify({
      otpId: Number(otpId),
      userId: Number(userId),
      email: normalizeEmail(email),
      exp,
      fp: fingerprintPasswordHash(passwordHash),
    }),
    'utf8'
  ).toString('base64url');

  const sig = crypto
    .createHmac('sha256', config.secrets.session)
    .update(`pwreset:${payload}`)
    .digest('base64url');

  return `${payload}.${sig}`;
}

function verifyPasswordResetToken(token) {
  if (typeof token !== 'string' || !token.includes('.')) return null;
  const parts = token.split('.');
  if (parts.length !== 2) return null;
  const [payload, sig] = parts;
  if (!payload || !sig) return null;

  const expectedSig = crypto
    .createHmac('sha256', config.secrets.session)
    .update(`pwreset:${payload}`)
    .digest('base64url');

  const sigBuf = Buffer.from(sig);
  const expectedBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expectedBuf.length || !crypto.timingSafeEqual(sigBuf, expectedBuf)) {
    return null;
  }

  try {
    const decoded = JSON.parse(Buffer.from(payload, 'base64url').toString('utf8'));
    if (!decoded || typeof decoded.exp !== 'number' || Date.now() > decoded.exp) {
      return null;
    }
    if (!decoded.otpId || !decoded.userId || !decoded.email || !decoded.fp) {
      return null;
    }
    return decoded;
  } catch {
    return null;
  }
}

async function hashPassword(plainPassword) {
  return bcrypt.hash(plainPassword, BCRYPT_ROUNDS);
}

async function verifyPassword(plainPassword, passwordHash) {
  if (typeof plainPassword !== 'string' || typeof passwordHash !== 'string') return false;
  return bcrypt.compare(plainPassword, passwordHash);
}

/**
 * Generates a dummy hash lazily so login timing stays consistent when an email
 * does not exist (mitigates timing-based user enumeration).
 */
let dummyHashPromise = null;
function getDummyPasswordHash() {
  if (!dummyHashPromise) {
    dummyHashPromise = bcrypt.hash(crypto.randomBytes(24).toString('hex'), BCRYPT_ROUNDS);
  }
  return dummyHashPromise;
}

module.exports = {
  normalizeEmail,
  generateOtp,
  hashOtp,
  safeEqualHex,
  generateOpaqueToken,
  hashSessionToken,
  fingerprintPasswordHash,
  createPasswordResetToken,
  verifyPasswordResetToken,
  hashPassword,
  verifyPassword,
  getDummyPasswordHash,
};
