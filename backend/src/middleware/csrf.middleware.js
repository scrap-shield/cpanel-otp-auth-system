'use strict';

const crypto = require('crypto');
const { config } = require('../config/env');
const { ApiError } = require('../utils/apiError');

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

function getOriginFromUrl(urlString) {
  try {
    return new URL(urlString).origin;
  } catch {
    return null;
  }
}

function safeCompareStrings(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || !a || !b) return false;
  const bufA = Buffer.from(a);
  const bufB = Buffer.from(b);
  if (bufA.length !== bufB.length) return false;
  return crypto.timingSafeEqual(bufA, bufB);
}

/**
 * Defense-in-depth CSRF protection for cookie-authenticated API endpoints:
 * 1. Validates Origin/Referer header against CORS_ORIGINS allowlist on mutating requests.
 * 2. When a session cookie is present on a mutating request (e.g. logout),
 *    also validates the double-submit CSRF cookie vs X-CSRF-Token header when present.
 */
function csrfProtection(req, res, next) {
  if (SAFE_METHODS.has(req.method)) {
    return next();
  }

  const origin = req.get('origin');
  const referer = req.get('referer');
  const allowedOrigins = config.corsOrigins;

  if (allowedOrigins.length > 0) {
    const requestOrigin = origin ? getOriginFromUrl(origin) : referer ? getOriginFromUrl(referer) : null;

    if (requestOrigin && !allowedOrigins.includes(requestOrigin)) {
      return next(new ApiError(403, 'Request origin is not allowed.', 'CSRF_ORIGIN_DENIED'));
    }

    // In production, if cookies are attached to a state-changing request, require a verified Origin/Referer
    const hasSessionCookie = Boolean(req.cookies && req.cookies[config.session.cookieName]);
    if (config.isProduction && hasSessionCookie && !requestOrigin) {
      return next(new ApiError(403, 'Missing request origin.', 'CSRF_ORIGIN_MISSING'));
    }
  }

  // Double-submit token check when a session cookie and CSRF cookie are both active
  const hasSessionCookie = Boolean(req.cookies && req.cookies[config.session.cookieName]);
  const csrfCookie = req.cookies && req.cookies[config.session.csrfCookieName];
  if (hasSessionCookie && csrfCookie) {
    const csrfHeader = req.get('x-csrf-token');
    if (!safeCompareStrings(csrfCookie, csrfHeader)) {
      return next(new ApiError(403, 'Invalid or missing CSRF token.', 'CSRF_TOKEN_INVALID'));
    }
  }

  return next();
}

module.exports = { csrfProtection };
