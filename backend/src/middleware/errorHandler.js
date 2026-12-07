'use strict';

const { asyncHandler } = require('../utils/asyncHandler');
const { AppError } = require('../utils/errors');

const errorHandler = (err, req, res, _next) => {
  if (res.headersSent) return;

  const isOperational = err instanceof AppError || err.isOperational;
  const statusCode = isOperational ? err.statusCode || 400 : 500;
  const code = isOperational ? err.code || 'REQUEST_ERROR' : 'INTERNAL_ERROR';

  if (!isOperational) {
    // Log internally, never expose stack traces or database errors to clients.
    console.error(`[error] ${req.method} ${req.originalUrl}`, err);
  }

  const body = {
    error: {
      code,
      message: isOperational ? err.message : 'An unexpected error occurred.',
    },
  };

  if (isOperational && err.details) body.error.details = err.details;
  if (!isOperational && process.env.NODE_ENV !== 'production') {
    body.error.debug = err.message;
  }

  res.status(statusCode).json(body);
};

const notFoundHandler = (req, res) => {
  res.status(404).json({
    error: { code: 'NOT_FOUND', message: `Route ${req.method} ${req.originalUrl} not found.` },
  });
};

module.exports = { errorHandler, notFoundHandler, asyncHandler };
