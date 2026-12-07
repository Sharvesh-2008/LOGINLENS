'use strict';

const fs = require('fs');
const path = require('path');

// On Vercel serverless, the filesystem is read-only except /tmp.
// Copy the bundled SQLite DB to /tmp so Prisma can use it.
// Note: writes reset on cold starts/redeploys; for persistent production use a hosted DB (Turso/Postgres).
if (process.env.VERCEL) {
  const tmpDb = '/tmp/dev.db';
  const bundledDb = path.join(__dirname, '..', 'prisma', 'dev.db');
  if (!fs.existsSync(tmpDb) && fs.existsSync(bundledDb)) {
    fs.copyFileSync(bundledDb, tmpDb);
  }
  if (!process.env.DATABASE_URL) {
    process.env.DATABASE_URL = `file:${tmpDb}`;
  }
  if (!process.env.JWT_SECRET) {
    process.env.JWT_SECRET = 'loginlens-vercel-demo-secret-2026-replace-for-production';
  }
  if (!process.env.NODE_ENV) {
    process.env.NODE_ENV = 'production';
  }
}

const app = require('../src/app');

module.exports = app;
