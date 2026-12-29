'use strict';

const rateLimit = require('express-rate-limit');
const { sendError } = require('../utils/response');
const { normalizeEmail } = require('../utils/crypto');

function buildHandler(message) {
  return (req, res) => {
    return sendError(res, {
      statusCode: 429,
      message,
      code: 'RATE_LIMITED',
    });
  };
}

function ipAndEmailKeyGenerator(req) {
  const ip = req.ip || 'unknown';
  const email = req.body && typeof req.body.email === 'string' ? normalizeEmail(req.body.email) : '';
  return email ? `${ip}:${email}` : ip;
}

const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 200,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('Too many requests. Please slow down and try again later.'),
});

const authStrictIpLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  handler: buildHandler('Too many authentication attempts from this IP. Please try again later.'),
});

const otpSendLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipAndEmailKeyGenerator,
  handler: buildHandler('Too many verification code requests. Please wait before trying again.'),
});

const otpVerifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipAndEmailKeyGenerator,
  handler: buildHandler('Too many verification attempts. Please wait before trying again.'),
});

const loginLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 15,
  standardHeaders: true,
  legacyHeaders: false,
  keyGenerator: ipAndEmailKeyGenerator,
  handler: buildHandler('Too many sign-in attempts. Please try again in 15 minutes.'),
});

module.exports = {
  globalLimiter,
  authStrictIpLimiter,
  otpSendLimiter,
  otpVerifyLimiter,
  loginLimiter,
};
