'use strict';

const prisma = require('../config/prisma');
const { notFound } = require('../utils/errors');
const { parsePagination, parseDateRange } = require('../utils/query');
const { safeJson } = require('../services/explanationService');

async function list(req, res) {
  const { page, pageSize, skip, take } = parsePagination(req.query, { pageSize: 25 });
  const where = {};
  if (req.query.severity) where.severity = req.query.severity;
  if (req.query.ruleCode) where.ruleCode = req.query.ruleCode;
  if (req.query.from || req.query.to) {
    const { from, to } = parseDateRange(req.query, 30);
    where.createdAt = { gte: from, lte: to };
  }
  if (req.query.search) {
    where.OR = [
      { event: { username: { contains: String(req.query.search).trim() } } },
      { event: { eventId: { contains: String(req.query.search).trim() } } },
      { ruleName: { contains: String(req.query.search).trim() } },
    ];
  }

  const [total, items, grouped] = await Promise.all([
    prisma.detection.count({ where }),
    prisma.detection.findMany({
      where,
      include: {
        event: {
          select: {
            id: true,
            eventId: true,
            username: true,
            timestamp: true,
            loginResult: true,
            deviceFamiliarity: true,
            locationFamiliarity: true,
            city: true,
            country: true,
          },
        },
        assessment: { select: { id: true, score: true, classification: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
      skip,
      take,
    }),
    prisma.detection.groupBy({
      by: ['severity'],
      where,
      _count: { _all: true },
    }),
  ]);

  res.status(200).json({
    items: items.map((row) => ({
      id: row.id,
      ruleCode: row.ruleCode,
      ruleName: row.ruleName,
      severity: row.severity,
      description: row.description,
      evidence: safeJson(row.evidenceJson),
      createdAt: row.createdAt,
      event: row.event,
      assessment: row.assessment,
    })),
    severityCounts: Object.fromEntries(grouped.map((row) => [row.severity, row._count._all])),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });
}

async function detail(req, res) {
  const detection = await prisma.detection.findUnique({
    where: { id: req.params.id },
    include: {
      event: true,
      assessment: { include: { evidence: true } },
    },
  });
  if (!detection) throw notFound('Detection not found.');
  res.status(200).json({
    detection: {
      id: detection.id,
      ruleCode: detection.ruleCode,
      ruleName: detection.ruleName,
      severity: detection.severity,
      description: detection.description,
      evidence: safeJson(detection.evidenceJson),
      createdAt: detection.createdAt,
    },
    event: {
      id: detection.event.id,
      eventId: detection.event.eventId,
      username: detection.event.username,
      timestamp: detection.event.timestamp,
      loginResult: detection.event.loginResult,
    },
    assessment: detection.assessment
      ? {
          id: detection.assessment.id,
          score: detection.assessment.score,
          classification: detection.assessment.classification,
        }
      : null,
  });
}

module.exports = { list, detail };
