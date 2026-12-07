'use strict';

const app = require('./app');
const env = require('./config/env');
const prisma = require('./config/prisma');

const server = app.listen(env.port, () => {
  console.log(`LoginLens API listening on http://localhost:${env.port} (${env.nodeEnv})`);
  console.log(`Rule engine: rules-v1.0.0 · ML enrichment: ${env.mlEnabled ? 'enabled' : 'disabled'}`);
});

async function shutdown(signal) {
  console.log(`\n${signal} received, shutting down LoginLens API...`);
  server.close(async () => {
    await prisma.$disconnect();
    process.exit(0);
  });
}

process.on('SIGINT', () => shutdown('SIGINT'));
process.on('SIGTERM', () => shutdown('SIGTERM'));

module.exports = server;
