#!/bin/sh
set -e

echo "[loginlens-backend] Applying database schema..."
npx prisma db push --skip-generate

echo "[loginlens-backend] Checking whether seed is required..."
NEEDS_SEED=$(node --input-type=commonjs -e 'const { PrismaClient } = require("@prisma/client"); const p = new PrismaClient(); p.analyst.count().then(function(c) { console.log(c === 0 ? "yes" : "no"); return p.$disconnect(); }).catch(async function() { console.log("yes"); try { await p.$disconnect(); } catch (_) {} });' 2>/dev/null || echo "yes")

if [ "$NEEDS_SEED" = "yes" ]; then
  echo "[loginlens-backend] Seeding database (first run)..."
  node prisma/seed.js
else
  echo "[loginlens-backend] Database already seeded; skipping seed."
fi

echo "[loginlens-backend] Starting API on port ${PORT:-4000}..."
exec node src/server.js
