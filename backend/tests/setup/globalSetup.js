'use strict';

const { execSync } = require('child_process');

module.exports = async () => {
  const env = {
    ...process.env,
    NODE_ENV: 'test',
    DATABASE_URL: 'file:./test.db',
  };
  execSync('npx prisma db push --skip-generate --force-reset', {
    cwd: process.cwd(),
    env,
    stdio: 'inherit',
  });
  // Seed the test database with analysts
  execSync('node prisma/seed.js', {
    cwd: process.cwd(),
    env,
    stdio: 'inherit',
  });
};