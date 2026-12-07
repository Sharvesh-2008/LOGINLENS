'use strict';

const prisma = require('../config/prisma');
const { notFound, badRequest } = require('../utils/errors');
const { parsePagination } = require('../utils/query');
const { serialiseRecommendation } = require('../services/recommendationService');
const { logAudit } = require('../services/auditService');

async function list(req, res) {
  const { page, pageSize, skip, take } = parsePagination(req.query, { pageSize: 20 });
  const where = {};
  if (req.query.status) where.status = req.query.status;
  if (req.query.priority) where.priority = req.query.priority;
  if (req.query.assessmentId) where.riskAssessmentId = req.query.assessmentId;
  if (req.query.investigationId) where.investigationId = req.query.investigationId;
  if (req.query.search) {
    where.OR = [
      { title: { contains: String(req.query.search).trim() } },
      { riskAssessment: { event: { username: { contains: String(req.query.search).trim() } } } },
    ];
  }

  const [total, items, statusCounts] = await Promise.all([
    prisma.recommendation.count({ where }),
    prisma.recommendation.findMany({
      where,
      include: {
        decidedBy: { select: { id: true, name: true } },
        investigation: { select: { id: true, caseId: true } },
        riskAssessment: {
          include: {
            event: {
              select: {
                id: true,
                eventId: true,
                username: true,
                timestamp: true,
                loginResult: true,
              },
            },
          },
        },
      },
      orderBy: [{ status: 'asc' }, { createdAt: 'desc' }],
      skip,
      take,
    }),
    prisma.recommendation.groupBy({ by: ['status'], _count: { _all: true } }),
  ]);

  res.status(200).json({
    items: items.map((rec) => ({
      ...serialiseRecommendation(rec),
      investigation: rec.investigation,
      assessment: rec.riskAssessment
        ? {
            id: rec.riskAssessment.id,
            score: rec.riskAssessment.score,
            classification: rec.riskAssessment.classification,
            event: rec.riskAssessment.event,
          }
        : null,
    })),
    statusCounts: Object.fromEntries(statusCounts.map((row) => [row.status, row._count._all])),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });
}

async function update(req, res) {
  const recommendation = await prisma.recommendation.findUnique({
    where: { id: req.params.id },
    include: { investigation: true, riskAssessment: { include: { event: true } } },
  });
  if (!recommendation) throw notFound('Recommendation not found.');

  if (req.body.status === 'PENDING' && recommendation.status !== 'PENDING') {
    // Resetting is allowed but must be explicit.
    if (!req.body.decisionNote) {
      throw badRequest('A decision note is required when reopening a recommendation.');
    }
  }

  const updated = await prisma.recommendation.update({
    where: { id: recommendation.id },
    data: {
      status: req.body.status,
      decidedById: req.body.status === 'PENDING' ? null : req.analyst.id,
      decidedAt: req.body.status === 'PENDING' ? null : new Date(),
      decisionNote: req.body.decisionNote || null,
    },
    include: { decidedBy: { select: { id: true, name: true } } },
  });

  await logAudit(prisma, {
    actorId: req.analyst.id,
    action: `RECOMMENDATION_${req.body.status}`,
    entityType: 'Recommendation',
    entityId: updated.id,
    investigationId: recommendation.investigationId,
    details: {
      title: recommendation.title,
      status: req.body.status,
      decisionNote: req.body.decisionNote || null,
      assessmentId: recommendation.riskAssessmentId,
      eventId: recommendation.riskAssessment.event.eventId,
    },
    ipAddress: req.ip,
  });

  res.status(200).json({ recommendation: serialiseRecommendation(updated) });
}

module.exports = { list, update };
