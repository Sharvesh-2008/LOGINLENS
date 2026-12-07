'use strict';

class AppError extends Error {
  constructor(message, statusCode = 500, code = 'INTERNAL_ERROR', details = undefined) {
    super(message);
    this.name = 'AppError';
    this.statusCode = statusCode;
    this.code = code;
    this.details = details;
    this.isOperational = true;
  }
}

const badRequest = (message = 'Invalid request', details) =>
  new AppError(message, 400, 'VALIDATION_ERROR', details);

const unauthorized = (message = 'Authentication required') =>
  new AppError(message, 401, 'UNAUTHORIZED');

const forbidden = (message = 'You do not have permission to perform this action') =>
  new AppError(message, 403, 'FORBIDDEN');

const notFound = (message = 'Resource not found') => new AppError(message, 404, 'NOT_FOUND');

const conflict = (message = 'Resource already exists') => new AppError(message, 409, 'CONFLICT');

module.exports = { AppError, badRequest, unauthorized, forbidden, notFound, conflict };
