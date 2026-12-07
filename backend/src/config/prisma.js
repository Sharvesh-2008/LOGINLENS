'use strict';

const { PrismaClient } = require('@prisma/client');

// A single Prisma client per process prevents connection churn during tests and
// during node --watch reloads.
const globalForPrisma = globalThis;

const prisma =
  globalForPrisma.__loginlensPrisma ||
  new PrismaClient({
    log: process.env.PRISMA_LOG === 'true' ? ['warn', 'error'] : ['error'],
  });

if (process.env.NODE_ENV !== 'production') {
  globalForPrisma.__loginlensPrisma = prisma;
}

module.exports = prisma;
