'use strict';

const jwt = require('jsonwebtoken');
const env = require('../config/env');
const prisma = require('../config/prisma');
const { unauthorized, forbidden } = require('../utils/errors');

async function requireAuth(req, _res, next) {
  try {
    const header = req.headers.authorization || '';
    const [scheme, token] = header.split(' ');
    if (scheme !== 'Bearer' || !token) {
      throw unauthorized('A valid bearer token is required.');
    }

    let payload;
    try {
      payload = jwt.verify(token, env.jwtSecret, { issuer: 'loginlens' });
    } catch {
      throw unauthorized('Session expired or token is invalid.');
    }

    const analyst = await prisma.analyst.findUnique({ where: { id: payload.sub } });
    if (!analyst || !analyst.isActive) {
      throw unauthorized('Analyst account is inactive or no longer exists.');
    }

    req.analyst = analyst;
    next();
  } catch (error) {
    next(error);
  }
}

function requireRole(...roles) {
  return (req, _res, next) => {
    if (!req.analyst) return next(unauthorized());
    if (!roles.includes(req.analyst.role)) {
      return next(
        forbidden(
          `This action requires one of the following roles: ${roles.join(', ')}.`,
        ),
      );
    }
    return next();
  };
}

module.exports = { requireAuth, requireRole };
