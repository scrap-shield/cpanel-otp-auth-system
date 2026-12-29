'use strict';

const { withTransaction, query } = require('../config/database');
const { config } = require('../config/env');
const { ApiError } = require('../utils/apiError');
const { normalizeEmail, generateOtp, hashOtp, safeEqualHex } = require('../utils/crypto');
const { maybeRunCleanup } = require('./cleanup.service');

const VALID_PURPOSES = new Set(['email_verification', 'password_reset']);

function assertValidPurpose(purpose) {
  if (!VALID_PURPOSES.has(purpose)) {
    throw new ApiError(400, 'Invalid OTP purpose', 'INVALID_OTP_PURPOSE');
  }
}

/**
 * Checks resend cooldown, hourly send cap, and rolling brute-force attempt
 * budget, then invalidates prior active OTPs and stores a new hashed OTP.
 *
 * Returns { otp, otpId, expiresInSeconds, resendAfterSeconds }.
 * Caller is responsible for sending the email; if SMTP fails, call revokeOtpById().
 */
async function issueOtp({ email, purpose }) {
  assertValidPurpose(purpose);
  const normalizedEmail = normalizeEmail(email);
  maybeRunCleanup();

  const {
    expiryMinutes,
    resendCooldownSeconds,
    maxAttempts,
    attemptWindowMinutes,
    maxSendsPerHour,
  } = config.otp;

  const otp = generateOtp();
  const otpHash = hashOtp(normalizedEmail, purpose, otp);

  const otpId = await withTransaction(async (conn) => {
    // 1. Check rolling failed-attempt budget so resending cannot reset brute-force limits
    const [attemptRows] = await conn.execute(
      `SELECT COALESCE(SUM(attempts), 0) AS total_attempts
       FROM email_otps
       WHERE email = ?
         AND purpose = ?
         AND created_at >= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL ? MINUTE)`,
      [normalizedEmail, purpose, attemptWindowMinutes]
    );
    const totalAttempts = Number(attemptRows[0]?.total_attempts || 0);
    if (totalAttempts >= maxAttempts) {
      throw new ApiError(
        429,
        `Too many failed verification attempts. Please wait ${attemptWindowMinutes} minutes and try again.`,
        'OTP_LOCKED'
      );
    }

    // 2. Enforce resend cooldown (database-backed so it persists across Passenger restarts)
    const [latestRows] = await conn.execute(
      `SELECT TIMESTAMPDIFF(SECOND, created_at, UTC_TIMESTAMP(3)) AS elapsed_seconds
       FROM email_otps
       WHERE email = ?
         AND purpose = ?
       ORDER BY id DESC
       LIMIT 1
       FOR UPDATE`,
      [normalizedEmail, purpose]
    );

    if (latestRows.length > 0) {
      const elapsed = Number(latestRows[0].elapsed_seconds);
      if (Number.isFinite(elapsed) && elapsed < resendCooldownSeconds) {
        const retryAfter = Math.max(1, resendCooldownSeconds - elapsed);
        throw new ApiError(
          429,
          `Please wait ${retryAfter} seconds before requesting another verification code.`,
          'OTP_COOLDOWN',
          { retryAfterSeconds: retryAfter }
        );
      }
    }

    // 3. Enforce hourly send cap per email + purpose
    const [hourlyRows] = await conn.execute(
      `SELECT COUNT(*) AS send_count
       FROM email_otps
       WHERE email = ?
         AND purpose = ?
         AND created_at >= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL 1 HOUR)`,
      [normalizedEmail, purpose]
    );
    if (Number(hourlyRows[0]?.send_count || 0) >= maxSendsPerHour) {
      throw new ApiError(
        429,
        'Hourly verification code limit reached. Please try again later.',
        'OTP_RATE_LIMITED'
      );
    }

    // 4. Invalidate any previous unused OTPs for this (email, purpose)
    await conn.execute(
      `UPDATE email_otps
       SET used_at = UTC_TIMESTAMP(3)
       WHERE email = ?
         AND purpose = ?
         AND used_at IS NULL`,
      [normalizedEmail, purpose]
    );

    // 5. Insert new hashed OTP
    const [insertResult] = await conn.execute(
      `INSERT INTO email_otps (email, otp_hash, purpose, expires_at, attempts, used_at, created_at)
       VALUES (?, ?, ?, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? MINUTE), 0, NULL, UTC_TIMESTAMP(3))`,
      [normalizedEmail, otpHash, purpose, expiryMinutes]
    );

    return insertResult.insertId;
  });

  return {
    otp,
    otpId,
    expiresInSeconds: expiryMinutes * 60,
    resendAfterSeconds: resendCooldownSeconds,
  };
}

/**
 * Marks a newly inserted OTP as used if SMTP delivery fails so unusable codes
 * do not remain active (also deletes it so user is not blocked by cooldown on outage).
 */
async function deleteOtpById(otpId) {
  if (!otpId) return;
  await query('DELETE FROM email_otps WHERE id = ? AND used_at IS NULL', [otpId]);
}

/**
 * Verifies an OTP inside a transaction using constant-time comparison.
 * Enforces both per-OTP max attempts and rolling-window attempt limits.
 * Marks the OTP used on success (single-use) and prevents reuse.
 *
 * Returns { otpId, email, purpose }.
 */
async function verifyAndConsumeOtp({ email, purpose, otp }) {
  assertValidPurpose(purpose);
  const normalizedEmail = normalizeEmail(email);
  const candidateHash = hashOtp(normalizedEmail, purpose, otp);
  const { maxAttempts, attemptWindowMinutes } = config.otp;

  maybeRunCleanup();

  return withTransaction(async (conn) => {
    // 1. Check rolling failed-attempt budget across recent OTPs (prevents resend brute-force)
    const [windowRows] = await conn.execute(
      `SELECT COALESCE(SUM(attempts), 0) AS total_attempts
       FROM email_otps
       WHERE email = ?
         AND purpose = ?
         AND created_at >= DATE_SUB(UTC_TIMESTAMP(3), INTERVAL ? MINUTE)`,
      [normalizedEmail, purpose, attemptWindowMinutes]
    );
    const totalWindowAttempts = Number(windowRows[0]?.total_attempts || 0);
    if (totalWindowAttempts >= maxAttempts) {
      throw new ApiError(
        429,
        `Maximum verification attempts exceeded. Please wait ${attemptWindowMinutes} minutes before trying again.`,
        'OTP_LOCKED'
      );
    }

    // 2. Lock the latest unused OTP for this email & purpose
    const [rows] = await conn.execute(
      `SELECT id, otp_hash, attempts, expires_at,
              (expires_at <= UTC_TIMESTAMP(3)) AS is_expired
       FROM email_otps
       WHERE email = ?
         AND purpose = ?
         AND used_at IS NULL
       ORDER BY id DESC
       LIMIT 1
       FOR UPDATE`,
      [normalizedEmail, purpose]
    );

    if (rows.length === 0) {
      throw new ApiError(
        400,
        'No active verification code found. Please request a new code.',
        'OTP_NOT_FOUND'
      );
    }

    const record = rows[0];

    if (Number(record.attempts) >= maxAttempts) {
      throw new ApiError(
        429,
        'Maximum verification attempts exceeded for this code. Please request a new code.',
        'OTP_MAX_ATTEMPTS'
      );
    }

    if (Number(record.is_expired) === 1) {
      await conn.execute('UPDATE email_otps SET used_at = UTC_TIMESTAMP(3) WHERE id = ?', [
        record.id,
      ]);
      throw new ApiError(
        400,
        'This verification code has expired. Please request a new code.',
        'OTP_EXPIRED'
      );
    }

    // 3. Constant-time hash comparison
    const isMatch = safeEqualHex(candidateHash, record.otp_hash);

    if (!isMatch) {
      const nextAttempts = Number(record.attempts) + 1;
      const shouldInvalidate = nextAttempts >= maxAttempts;

      await conn.execute(
        `UPDATE email_otps
         SET attempts = ?,
             used_at = CASE WHEN ? THEN UTC_TIMESTAMP(3) ELSE used_at END
         WHERE id = ?`,
        [nextAttempts, shouldInvalidate ? 1 : 0, record.id]
      );

      const remaining = Math.max(0, maxAttempts - Math.max(nextAttempts, totalWindowAttempts + 1));

      if (remaining === 0) {
        throw new ApiError(
          429,
          'Invalid verification code. Maximum attempts reached. Please wait before trying again.',
          'OTP_MAX_ATTEMPTS',
          { remainingAttempts: 0 }
        );
      }

      throw new ApiError(
        400,
        `Invalid verification code. ${remaining} attempt${remaining === 1 ? '' : 's'} remaining.`,
        'OTP_INVALID',
        { remainingAttempts: remaining }
      );
    }

    // 4. Success: mark OTP used immediately so it cannot be reused
    await conn.execute(
      `UPDATE email_otps
       SET used_at = UTC_TIMESTAMP(3)
       WHERE id = ?`,
      [record.id]
    );

    return {
      otpId: record.id,
      email: normalizedEmail,
      purpose,
    };
  });
}

module.exports = {
  issueOtp,
  deleteOtpById,
  verifyAndConsumeOtp,
};
