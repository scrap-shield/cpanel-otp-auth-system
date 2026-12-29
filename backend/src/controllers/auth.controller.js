'use strict';

const authService = require('../services/auth.service');
const { setAuthCookies, clearAuthCookies } = require('../services/session.service');
const { extractSessionToken } = require('../middleware/auth.middleware');
const { sendSuccess } = require('../utils/response');

async function register(req, res, next) {
  try {
    const result = await authService.registerUser(req.body);
    return sendSuccess(res, {
      statusCode: 201,
      message: result.message,
      data: result.data,
    });
  } catch (error) {
    return next(error);
  }
}

async function sendOtp(req, res, next) {
  try {
    const result = await authService.sendOtp(req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: result.message,
      data: result.data,
    });
  } catch (error) {
    return next(error);
  }
}

async function verifyOtp(req, res, next) {
  try {
    const result = await authService.verifyOtp(req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: result.message,
      data: result.data,
    });
  } catch (error) {
    return next(error);
  }
}

async function login(req, res, next) {
  try {
    const { session, user } = await authService.loginUser(req.body);
    setAuthCookies(res, {
      token: session.token,
      csrfToken: session.csrfToken,
    });
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Signed in successfully.',
      data: {
        user,
        csrfToken: session.csrfToken,
        expiresAt: session.expiresAt,
      },
    });
  } catch (error) {
    return next(error);
  }
}

async function logout(req, res, next) {
  try {
    const token = extractSessionToken(req);
    await authService.logoutUser(token);
    clearAuthCookies(res);
    return sendSuccess(res, {
      statusCode: 200,
      message: 'Signed out successfully.',
    });
  } catch (error) {
    return next(error);
  }
}

async function forgotPassword(req, res, next) {
  try {
    const result = await authService.requestPasswordReset(req.body);
    return sendSuccess(res, {
      statusCode: 200,
      message: result.message,
      data: result.data,
    });
  } catch (error) {
    return next(error);
  }
}

async function resetPassword(req, res, next) {
  try {
    const result = await authService.resetPassword(req.body);
    clearAuthCookies(res);
    return sendSuccess(res, {
      statusCode: 200,
      message: result.message,
    });
  } catch (error) {
    return next(error);
  }
}

async function me(req, res) {
  return sendSuccess(res, {
    statusCode: 200,
    message: 'Authenticated session active.',
    data: {
      user: req.user,
      sessionExpiresAt: req.session.expiresAt,
    },
  });
}

module.exports = {
  register,
  sendOtp,
  verifyOtp,
  login,
  logout,
  forgotPassword,
  resetPassword,
  me,
};
