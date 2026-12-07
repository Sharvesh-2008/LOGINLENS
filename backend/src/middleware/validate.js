'use strict';

const { ZodError } = require('zod');
const { badRequest } = require('../utils/errors');

function formatZodError(error) {
  return error.errors.map((issue) => ({
    field: issue.path.join('.') || 'body',
    message: issue.message,
  }));
}

const validate = (schema, source = 'body') => (req, _res, next) => {
  try {
    const parsed = schema.parse(req[source]);
    req[source] = parsed;
    next();
  } catch (error) {
    if (error instanceof ZodError) {
      return next(badRequest('Request validation failed.', formatZodError(error)));
    }
    return next(error);
  }
};

module.exports = { validate, formatZodError };
