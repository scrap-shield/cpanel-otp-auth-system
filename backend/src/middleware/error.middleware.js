'use strict';

const { ApiError } = require('../utils/apiError');
const { sendError } = require('../utils/response');
const logger = require('../utils/logger');

function notFoundHandler(req, res) {
  return sendError(res, {
    statusCode: 404,
    message: 'Endpoint not found.',
    code: 'NOT_FOUND',
  });
}

// eslint-disable-next-line no-unused-vars
function errorHandler(err, req, res, next) {
  // Handle malformed JSON request bodies
  if (err && err.type === 'entity.parse.failed') {
    return sendError(res, {
      statusCode: 400,
      message: 'Invalid JSON request body.',
      code: 'INVALID_JSON',
    });
  }

  // Handle oversized request bodies
  if (err && err.type === 'entity.too.large') {
    return sendError(res, {
      statusCode: 413,
      message: 'Request payload is too large.',
      code: 'PAYLOAD_TOO_LARGE',
    });
  }

  // Handle CORS rejection
  if (err && err.message === 'CORS_NOT_ALLOWED') {
    return sendError(res, {
      statusCode: 403,
      message: 'Origin not allowed by CORS policy.',
      code: 'CORS_DENIED',
    });
  }

  if (err instanceof ApiError && err.isOperational) {
    return sendError(res, {
      statusCode: err.statusCode,
      message: err.message,
      code: err.code,
      details: err.details,
    });
  }

  // Log unexpected errors internally without leaking details to client
  logger.error('Unhandled request error', {
    method: req.method,
    path: req.path,
    error: err,
  });

  return sendError(res, {
    statusCode: 500,
    message: 'An unexpected error occurred. Please try again later.',
    code: 'INTERNAL_ERROR',
  });
}

module.exports = {
  notFoundHandler,
  errorHandler,
};
