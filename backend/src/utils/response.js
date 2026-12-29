'use strict';

function sendSuccess(res, { statusCode = 200, message = 'OK', data = null } = {}) {
  const body = {
    success: true,
    message,
  };
  if (data !== null) {
    body.data = data;
  }
  return res.status(statusCode).json(body);
}

function sendError(res, { statusCode = 500, message = 'Internal server error', code = 'INTERNAL_ERROR', details = null } = {}) {
  const body = {
    success: false,
    message,
    error: {
      code,
      ...(details ? { details } : {}),
    },
  };
  return res.status(statusCode).json(body);
}

module.exports = { sendSuccess, sendError };
