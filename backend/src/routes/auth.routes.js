'use strict';

const express = require('express');
const authController = require('../controllers/auth.controller');
const { requireAuth } = require('../middleware/auth.middleware');
const { validateBody, schemas } = require('../middleware/validate.middleware');
const {
  authStrictIpLimiter,
  otpSendLimiter,
  otpVerifyLimiter,
  loginLimiter,
} = require('../middleware/rateLimit.middleware');

const router = express.Router();

router.post(
  '/register',
  authStrictIpLimiter,
  otpSendLimiter,
  validateBody(schemas.register),
  authController.register
);

router.post(
  '/send-otp',
  authStrictIpLimiter,
  otpSendLimiter,
  validateBody(schemas.sendOtp),
  authController.sendOtp
);

router.post(
  '/verify-otp',
  authStrictIpLimiter,
  otpVerifyLimiter,
  validateBody(schemas.verifyOtp),
  authController.verifyOtp
);

router.post(
  '/login',
  authStrictIpLimiter,
  loginLimiter,
  validateBody(schemas.login),
  authController.login
);

router.post('/logout', authController.logout);

router.post(
  '/forgot-password',
  authStrictIpLimiter,
  otpSendLimiter,
  validateBody(schemas.forgotPassword),
  authController.forgotPassword
);

router.post(
  '/reset-password',
  authStrictIpLimiter,
  otpVerifyLimiter,
  validateBody(schemas.resetPassword),
  authController.resetPassword
);

router.get('/me', requireAuth, authController.me);

module.exports = router;
