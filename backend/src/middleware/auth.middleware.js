'use strict';

const { config } = require('../config/env');
const { ApiError } = require('../utils/apiError');
const { findActiveSessionByToken, clearAuthCookies } = require('../services/session.service');

function extractSessionToken(req) {
  const cookieToken = req.cookies && req.cookies[config.session.cookieName];
  if (cookieToken && typeof cookieToken === 'string') {
    return cookieToken;
  }
  return null;
}

async function requireAuth(req, res, next) {
  try {
    const token = extractSessionToken(req);
    if (!token) {
      throw new ApiError(401, 'Authentication required.', 'UNAUTHORIZED');
    }

    const session = await findActiveSessionByToken(token);
    if (!session) {
      clearAuthCookies(res);
      throw new ApiError(401, 'Your session has expired. Please sign in again.', 'SESSION_EXPIRED');
    }

    req.sessionToken = token;
    req.session = session;
    req.user = session.user;
    return next();
  } catch (error) {
    return next(error);
  }
}

module.exports = {
  extractSessionToken,
  requireAuth,
};
