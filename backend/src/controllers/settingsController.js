'use strict';

const prisma = require('../config/prisma');
const bcrypt = require('bcryptjs');
const { getScoringConfig } = require('../services/scoringEngine');
const { getMlHealth, getMlInfo } = require('../services/mlClient');
const { serialiseAudit } = require('../services/auditService');
const { parsePagination } = require('../utils/query');

async function scoring(req, res) {
  res.status(200).json({ scoring: getScoringConfig() });
}

async function audit(req, res) {
  const { page, pageSize, skip, take } = parsePagination(req.query, { pageSize: 25 });
  const where = {};
  if (req.query.action) where.action = req.query.action;
  if (req.query.actorId) where.actorId = req.query.actorId;

  const [total, items] = await Promise.all([
    prisma.auditLog.count({ where }),
    prisma.auditLog.findMany({
      where,
      include: { actor: { select: { id: true, name: true, email: true, role: true } } },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
  ]);

  res.status(200).json({
    items: items.map(serialiseAudit),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });
}

async function health(_req, res) {
  let database = 'ok';
  try {
    await prisma.$queryRaw`SELECT 1`;
  } catch {
    database = 'unavailable';
  }

  const [ml, mlInfo, counts] = await Promise.all([
    getMlHealth(),
    getMlInfo(),
    Promise.all([
      prisma.loginEvent.count(),
      prisma.riskAssessment.count(),
      prisma.simulation.count(),
      prisma.investigation.count(),
      prisma.analyst.count(),
    ]),
  ]);

  res.status(200).json({
    status: database === 'ok' ? 'ok' : 'degraded',
    service: 'loginlens-api',
    version: '1.0.0',
    timestamp: new Date().toISOString(),
    database,
    scoringVersion: getScoringConfig().version,
    ml: { ...ml, model: mlInfo },
    counts: {
      events: counts[0],
      assessments: counts[1],
      simulations: counts[2],
      investigations: counts[3],
      analysts: counts[4],
    },
  });
}

async function users(req, res) {
  const search = req.query.search ? String(req.query.search).trim() : undefined;
  const users = await prisma.user.findMany({
    where: search
      ? {
          OR: [
            { username: { contains: search } },
            { displayName: { contains: search } },
            { department: { contains: search } },
          ],
        }
      : undefined,
    select: {
      id: true,
      username: true,
      displayName: true,
      department: true,
      homeCity: true,
      homeCountry: true,
      _count: { select: { loginEvents: true, devices: true } },
    },
    orderBy: { username: 'asc' },
    take: 100,
  });

  res.status(200).json({
    items: users.map((user) => ({
      id: user.id,
      username: user.username,
      displayName: user.displayName,
      department: user.department,
      homeCity: user.homeCity,
      homeCountry: user.homeCountry,
      eventCount: user._count.loginEvents,
      deviceCount: user._count.devices,
    })),
  });
}

async function analysts(req, res) {
  const items = await prisma.analyst.findMany({
    where: { isActive: true },
    select: { id: true, name: true, email: true, role: true },
    orderBy: { name: 'asc' },
  });
  res.status(200).json({ items });
}

async function createAnalyst(req, res) {
  const { name, email, password, role } = req.body;
  const existing = await prisma.analyst.findUnique({ where: { email: email.toLowerCase().trim() } });
  if (existing) {
    return res.status(409).json({ error: { code: 'CONFLICT', message: 'An analyst with this email already exists.' } });
  }

  const passwordHash = await bcrypt.hash(password, 12);
  const analyst = await prisma.analyst.create({
    data: {
      name: name.trim(),
      email: email.toLowerCase().trim(),
      passwordHash,
      role: role || 'ANALYST',
    },
    select: { id: true, name: true, email: true, role: true, isActive: true, createdAt: true },
  });

  res.status(201).json({ analyst });
}

module.exports = { scoring, audit, health, users, analysts, createAnalyst };
