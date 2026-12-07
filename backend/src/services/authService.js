'use strict';

const jwt = require('jsonwebtoken');
const bcrypt = require('bcryptjs');
const env = require('../config/env');
const { unauthorized } = require('../utils/errors');
const { logAudit } = require('./auditService');

// A fixed bcrypt hash used to keep login timing similar when the email is
// unknown. The plaintext is irrelevant and never valid.
const DUMMY_HASH = '$2a$10$7EqJtq98hPqEX7fNZaFWoO5fQ3l8v0kF3Y0oQ7wZ1Jm4uG0Yy1q3K';

function publicAnalyst(analyst) {
  return {
    id: analyst.id,
    email: analyst.email,
    name: analyst.name,
    role: analyst.role,
    isActive: analyst.isActive,
    createdAt: analyst.createdAt,
    updatedAt: analyst.updatedAt,
  };
}

async function login(prisma, { email, password }, ipAddress) {
  const analyst = await prisma.analyst.findUnique({
    where: { email: String(email).toLowerCase().trim() },
  });

  const passwordMatches = await bcrypt.compare(
    password,
    analyst ? analyst.passwordHash : DUMMY_HASH,
  );

  if (!analyst || !analyst.isActive || !passwordMatches) {
    await logAudit(prisma, {
      actorId: analyst ? analyst.id : null,
      action: 'LOGIN_FAILED',
      entityType: 'Analyst',
      entityId: analyst ? analyst.id : null,
      details: { email: String(email).toLowerCase().trim(), reason: 'Invalid credentials or inactive account' },
      ipAddress,
    });
    throw unauthorized('Invalid email or password');
  }

  const token = jwt.sign(
    { sub: analyst.id, role: analyst.role, email: analyst.email },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn, issuer: 'loginlens' },
  );

  await logAudit(prisma, {
    actorId: analyst.id,
    action: 'LOGIN_SUCCESS',
    entityType: 'Analyst',
    entityId: analyst.id,
    details: { role: analyst.role },
    ipAddress,
  });

  return { token, analyst: publicAnalyst(analyst) };
}

async function logout(prisma, analyst, ipAddress) {
  await logAudit(prisma, {
    actorId: analyst.id,
    action: 'LOGOUT',
    entityType: 'Analyst',
    entityId: analyst.id,
    ipAddress,
  });
  return { success: true };
}

module.exports = { login, logout, publicAnalyst, DUMMY_HASH };
