'use strict';

const { query } = require('../config/database');
const { config } = require('../config/env');
const { generateOpaqueToken, hashSessionToken } = require('../utils/crypto');

function getSessionCookieOptions() {
  const options = {
    httpOnly: true,
    secure: config.session.cookieSecure,
    sameSite: config.session.cookieSameSite,
    path: '/',
    maxAge: config.session.ttlHours * 60 * 60 * 1000,
  };
  if (config.session.cookieDomain) {
    options.domain = config.session.cookieDomain;
  }
  return options;
}

function getClearCookieOptions() {
  const options = {
    httpOnly: true,
    secure: config.session.cookieSecure,
    sameSite: config.session.cookieSameSite,
    path: '/',
  };
  if (config.session.cookieDomain) {
    options.domain = config.session.cookieDomain;
  }
  return options;
}

function getCsrfCookieOptions() {
  const options = {
    httpOnly: false, // Must be readable by frontend JS for double-submit CSRF header
    secure: config.session.cookieSecure,
    sameSite: config.session.cookieSameSite,
    path: '/',
    maxAge: config.session.ttlHours * 60 * 60 * 1000,
  };
  if (config.session.cookieDomain) {
    options.domain = config.session.cookieDomain;
  }
  return options;
}

async function createSession(userId) {
  const rawToken = generateOpaqueToken(32);
  const tokenHash = hashSessionToken(rawToken);
  const ttlHours = config.session.ttlHours;

  await query(
    `INSERT INTO sessions (user_id, token_hash, expires_at, created_at)
     VALUES (?, ?, DATE_ADD(UTC_TIMESTAMP(3), INTERVAL ? HOUR), UTC_TIMESTAMP(3))`,
    [userId, tokenHash, ttlHours]
  );

  return {
    token: rawToken,
    csrfToken: generateOpaqueToken(24),
    expiresAt: new Date(Date.now() + ttlHours * 60 * 60 * 1000).toISOString(),
  };
}

async function findActiveSessionByToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return null;
  const tokenHash = hashSessionToken(rawToken);

  const rows = await query(
    `SELECT s.id AS session_id,
            s.user_id,
            s.expires_at,
            u.email,
            u.email_verified,
            u.created_at AS user_created_at,
            u.updated_at AS user_updated_at
     FROM sessions s
     INNER JOIN users u ON u.id = s.user_id
     WHERE s.token_hash = ?
       AND s.expires_at > UTC_TIMESTAMP(3)
     LIMIT 1`,
    [tokenHash]
  );

  if (rows.length === 0) return null;
  const row = rows[0];
  return {
    sessionId: row.session_id,
    expiresAt: row.expires_at,
    user: {
      id: row.user_id,
      email: row.email,
      emailVerified: Boolean(row.email_verified),
      createdAt: row.user_created_at,
      updatedAt: row.user_updated_at,
    },
  };
}

async function revokeSessionByToken(rawToken) {
  if (!rawToken || typeof rawToken !== 'string') return;
  const tokenHash = hashSessionToken(rawToken);
  await query('DELETE FROM sessions WHERE token_hash = ?', [tokenHash]);
}

async function revokeAllUserSessions(userId) {
  await query('DELETE FROM sessions WHERE user_id = ?', [userId]);
}

function setAuthCookies(res, { token, csrfToken }) {
  res.cookie(config.session.cookieName, token, getSessionCookieOptions());
  if (csrfToken) {
    res.cookie(config.session.csrfCookieName, csrfToken, getCsrfCookieOptions());
  }
}

function clearAuthCookies(res) {
  res.clearCookie(config.session.cookieName, getClearCookieOptions());
  res.clearCookie(config.session.csrfCookieName, {
    ...getClearCookieOptions(),
    httpOnly: false,
  });
}

module.exports = {
  createSession,
  findActiveSessionByToken,
  revokeSessionByToken,
  revokeAllUserSessions,
  setAuthCookies,
  clearAuthCookies,
  getCsrfCookieOptions,
};
