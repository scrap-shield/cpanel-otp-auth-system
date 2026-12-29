'use strict';

const { query, withTransaction } = require('../config/database');
const { config } = require('../config/env');
const { ApiError } = require('../utils/apiError');
const {
  normalizeEmail,
  hashPassword,
  verifyPassword,
  getDummyPasswordHash,
  createPasswordResetToken,
  verifyPasswordResetToken,
  fingerprintPasswordHash,
} = require('../utils/crypto');
const logger = require('../utils/logger');
const { issueOtp, deleteOtpById, verifyAndConsumeOtp } = require('./otp.service');
const { sendOtpEmail } = require('./email.service');
const { createSession, revokeSessionByToken, revokeAllUserSessions } = require('./session.service');
const { maybeRunCleanup } = require('./cleanup.service');

const GENERIC_OTP_RESPONSE_MESSAGE =
  'If the email is eligible, a 6-digit verification code has been sent.';

async function findUserByEmail(email) {
  const rows = await query(
    `SELECT id, email, password_hash, email_verified, created_at, updated_at
     FROM users
     WHERE email = ?
     LIMIT 1`,
    [normalizeEmail(email)]
  );
  return rows[0] || null;
}

async function sendOtpAndRollbackOnFailure({ email, purpose }) {
  const issued = await issueOtp({ email, purpose });
  try {
    await sendOtpEmail({ to: email, otp: issued.otp, purpose });
  } catch (error) {
    await deleteOtpById(issued.otpId);
    throw error;
  }
  return {
    expiresInSeconds: issued.expiresInSeconds,
    resendAfterSeconds: issued.resendAfterSeconds,
  };
}

async function registerUser({ email, password }) {
  const normalizedEmail = normalizeEmail(email);
  maybeRunCleanup();

  const existing = await findUserByEmail(normalizedEmail);

  if (existing && Boolean(existing.email_verified)) {
    // Anti-enumeration: do not reveal whether the email is already registered & verified
    logger.info('Registration attempted for already-verified email');
    return {
      message: GENERIC_OTP_RESPONSE_MESSAGE,
      data: {
        email: normalizedEmail,
        expiresInSeconds: config.otp.expiryMinutes * 60,
        resendAfterSeconds: config.otp.resendCooldownSeconds,
      },
    };
  }

  const passwordHash = await hashPassword(password);

  if (!existing) {
    try {
      await query(
        `INSERT INTO users (email, password_hash, email_verified, created_at, updated_at)
         VALUES (?, ?, 0, UTC_TIMESTAMP(3), UTC_TIMESTAMP(3))`,
        [normalizedEmail, passwordHash]
      );
    } catch (err) {
      // Handle concurrent duplicate registration race gracefully
      if (err && err.code === 'ER_DUP_ENTRY') {
        return {
          message: GENERIC_OTP_RESPONSE_MESSAGE,
          data: {
            email: normalizedEmail,
            expiresInSeconds: config.otp.expiryMinutes * 60,
            resendAfterSeconds: config.otp.resendCooldownSeconds,
          },
        };
      }
      throw err;
    }
  } else {
    // Update unverified account's password hash before sending a new verification OTP
    await query(
      `UPDATE users
       SET password_hash = ?, updated_at = UTC_TIMESTAMP(3)
       WHERE id = ? AND email_verified = 0`,
      [passwordHash, existing.id]
    );
  }

  const otpMeta = await sendOtpAndRollbackOnFailure({
    email: normalizedEmail,
    purpose: 'email_verification',
  });

  return {
    message: GENERIC_OTP_RESPONSE_MESSAGE,
    data: {
      email: normalizedEmail,
      ...otpMeta,
    },
  };
}

async function sendOtp({ email, purpose }) {
  const normalizedEmail = normalizeEmail(email);
  const user = await findUserByEmail(normalizedEmail);

  // Anti-enumeration: return identical response shape if account is ineligible
  if (purpose === 'email_verification') {
    if (!user || Boolean(user.email_verified)) {
      return {
        message: GENERIC_OTP_RESPONSE_MESSAGE,
        data: {
          email: normalizedEmail,
          expiresInSeconds: config.otp.expiryMinutes * 60,
          resendAfterSeconds: config.otp.resendCooldownSeconds,
        },
      };
    }
  } else if (purpose === 'password_reset') {
    if (!user) {
      return {
        message: GENERIC_OTP_RESPONSE_MESSAGE,
        data: {
          email: normalizedEmail,
          expiresInSeconds: config.otp.expiryMinutes * 60,
          resendAfterSeconds: config.otp.resendCooldownSeconds,
        },
      };
    }
  }

  const otpMeta = await sendOtpAndRollbackOnFailure({
    email: normalizedEmail,
    purpose,
  });

  return {
    message: GENERIC_OTP_RESPONSE_MESSAGE,
    data: {
      email: normalizedEmail,
      ...otpMeta,
    },
  };
}

async function verifyOtp({ email, otp, purpose }) {
  const normalizedEmail = normalizeEmail(email);
  const consumed = await verifyAndConsumeOtp({
    email: normalizedEmail,
    purpose,
    otp,
  });

  if (purpose === 'email_verification') {
    const user = await withTransaction(async (conn) => {
      const [rows] = await conn.execute(
        `SELECT id, email, email_verified
         FROM users
         WHERE email = ?
         LIMIT 1
         FOR UPDATE`,
        [normalizedEmail]
      );
      if (rows.length === 0) {
        throw new ApiError(400, 'Unable to verify this account.', 'VERIFICATION_FAILED');
      }
      await conn.execute(
        `UPDATE users
         SET email_verified = 1, updated_at = UTC_TIMESTAMP(3)
         WHERE id = ?`,
        [rows[0].id]
      );
      return rows[0];
    });

    return {
      message: 'Email verified successfully. You can now sign in.',
      data: {
        email: user.email,
        emailVerified: true,
        purpose,
      },
    };
  }

  // purpose === 'password_reset'
  const user = await findUserByEmail(normalizedEmail);
  if (!user) {
    throw new ApiError(400, 'Unable to process password reset request.', 'RESET_FAILED');
  }

  const resetToken = createPasswordResetToken({
    otpId: consumed.otpId,
    userId: user.id,
    email: user.email,
    passwordHash: user.password_hash,
    ttlMinutes: config.otp.resetTokenTtlMinutes,
  });

  return {
    message: 'Verification code confirmed. You may now set a new password.',
    data: {
      email: user.email,
      purpose,
      resetToken,
      resetTokenExpiresInSeconds: config.otp.resetTokenTtlMinutes * 60,
    },
  };
}

async function loginUser({ email, password }) {
  const normalizedEmail = normalizeEmail(email);
  maybeRunCleanup();

  const user = await findUserByEmail(normalizedEmail);
  const hashToCompare = user ? user.password_hash : await getDummyPasswordHash();
  const isPasswordValid = await verifyPassword(password, hashToCompare);

  if (!user || !isPasswordValid) {
    throw new ApiError(401, 'Invalid email or password.', 'INVALID_CREDENTIALS');
  }

  if (!Boolean(user.email_verified)) {
    throw new ApiError(
      403,
      'Please verify your email address before signing in.',
      'EMAIL_NOT_VERIFIED',
      { email: user.email }
    );
  }

  const session = await createSession(user.id);

  return {
    session,
    user: {
      id: user.id,
      email: user.email,
      emailVerified: true,
      createdAt: user.created_at,
      updatedAt: user.updated_at,
    },
  };
}

async function logoutUser(rawSessionToken) {
  if (rawSessionToken) {
    await revokeSessionByToken(rawSessionToken);
  }
}

async function requestPasswordReset({ email }) {
  return sendOtp({ email, purpose: 'password_reset' });
}

async function resetPassword({ email, resetToken, otp, newPassword }) {
  const normalizedEmail = normalizeEmail(email);
  let userIdToUpdate = null;

  if (resetToken) {
    const payload = verifyPasswordResetToken(resetToken);
    if (!payload || payload.email !== normalizedEmail) {
      throw new ApiError(
        400,
        'Invalid or expired password reset session. Please verify your code again.',
        'INVALID_RESET_TOKEN'
      );
    }

    const user = await findUserByEmail(normalizedEmail);
    if (!user || Number(user.id) !== Number(payload.userId)) {
      throw new ApiError(400, 'Invalid or expired password reset session.', 'INVALID_RESET_TOKEN');
    }

    // Enforce single-use: fingerprint changes immediately after password update
    if (fingerprintPasswordHash(user.password_hash) !== payload.fp) {
      throw new ApiError(
        400,
        'This password reset link has already been used. Please request a new code.',
        'RESET_TOKEN_USED'
      );
    }

    // Confirm the referenced OTP was verified and consumed
    const otpRows = await query(
      `SELECT id FROM email_otps
       WHERE id = ? AND email = ? AND purpose = 'password_reset' AND used_at IS NOT NULL
       LIMIT 1`,
      [payload.otpId, normalizedEmail]
    );
    if (otpRows.length === 0) {
      throw new ApiError(400, 'Invalid or expired password reset session.', 'INVALID_RESET_TOKEN');
    }

    userIdToUpdate = user.id;
  } else if (otp) {
    await verifyAndConsumeOtp({
      email: normalizedEmail,
      purpose: 'password_reset',
      otp,
    });
    const user = await findUserByEmail(normalizedEmail);
    if (!user) {
      throw new ApiError(400, 'Unable to reset password.', 'RESET_FAILED');
    }
    userIdToUpdate = user.id;
  } else {
    throw new ApiError(
      400,
      'A verified reset token or 6-digit verification code is required.',
      'RESET_VERIFICATION_REQUIRED'
    );
  }

  const newPasswordHash = await hashPassword(newPassword);

  await query(
    `UPDATE users
     SET password_hash = ?, email_verified = 1, updated_at = UTC_TIMESTAMP(3)
     WHERE id = ?`,
    [newPasswordHash, userIdToUpdate]
  );

  // Invalidate all existing sessions after password change
  await revokeAllUserSessions(userIdToUpdate);

  return {
    message: 'Password has been reset successfully. Please sign in with your new password.',
  };
}

module.exports = {
  registerUser,
  sendOtp,
  verifyOtp,
  loginUser,
  logoutUser,
  requestPasswordReset,
  resetPassword,
};
