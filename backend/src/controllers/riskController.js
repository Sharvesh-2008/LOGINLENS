'use strict';

const prisma = require('../config/prisma');
const { notFound } = require('../utils/errors');
const { evaluateRisk } = require('../services/scoringEngine');
const { buildExplanation, safeJson } = require('../services/explanationService');
const { serialiseAssessment } = require('../services/riskService');

async function loadAssessment(eventIdParam) {
  const event = await prisma.loginEvent.findFirst({
    where: { OR: [{ id: eventIdParam }, { eventId: eventIdParam }] },
    include: {
      user: true,
      device: true,
      riskAssessment: {
        include: {
          evidence: true,
          recommendations: { orderBy: { createdAt: 'asc' } },
        },
      },
      detections: { orderBy: { ruleCode: 'asc' } },
    },
  });
  if (!event) throw notFound('Login event not found.');
  if (!event.riskAssessment) throw notFound('No risk assessment exists for this event.');
  return event;
}

async function getRisk(req, res) {
  const event = await loadAssessment(req.params.eventId);
  const assessment = event.riskAssessment;
  const recomputed = evaluateRisk(JSON.parse(assessment.contextJson));

  res.status(200).json({
    assessment: serialiseAssessment(assessment, event),
    reproducibility: {
      reproducible:
        recomputed.score === assessment.score &&
        recomputed.classification === assessment.classification,
      recomputedScore: recomputed.score,
      recomputedClassification: recomputed.classification,
      scoringVersion: assessment.scoringVersion,
    },
    event: {
      id: event.id,
      eventId: event.eventId,
      userId: event.userId,
      username: event.username,
      displayName: event.user.displayName,
      department: event.user.department,
      timestamp: event.timestamp,
      ipAddress: event.ipAddress,
      deviceId: event.deviceId,
      deviceFamiliarity: event.deviceFamiliarity,
      city: event.city,
      country: event.country,
      locationFamiliarity: event.locationFamiliarity,
      authMethod: event.authMethod,
      loginResult: event.loginResult,
      eventSource: event.eventSource,
      identityVerified: event.identityVerified,
      mfaUsed: event.mfaUsed,
      timeClassification: event.timeClassification,
    },
    detections: event.detections.map((row) => ({
      id: row.id,
      ruleCode: row.ruleCode,
      ruleName: row.ruleName,
      severity: row.severity,
      description: row.description,
      evidence: safeJson(row.evidenceJson),
    })),
    recommendations: assessment.recommendations.map((rec) => ({
      id: rec.id,
      title: rec.title,
      priority: rec.priority,
      status: rec.status,
      nextStep: rec.nextStep,
    })),
    context: safeJson(assessment.contextJson),
  });
}

async function getExplanation(req, res) {
  const event = await loadAssessment(req.params.eventId);
  const assessment = event.riskAssessment;
  const context = JSON.parse(assessment.contextJson);
  const evaluation = evaluateRisk(context);

  const relatedEvents = await prisma.loginEvent.findMany({
    where: {
      userId: event.userId,
      id: { not: event.id },
      timestamp: {
        gte: new Date(new Date(event.timestamp).getTime() - 2 * 60 * 60 * 1000),
        lte: new Date(new Date(event.timestamp).getTime() + 2 * 60 * 60 * 1000),
      },
    },
    include: { riskAssessment: { select: { score: true, classification: true } } },
    orderBy: { timestamp: 'asc' },
    take: 12,
  });

  const explanation = buildExplanation(
    assessment,
    event,
    event.detections,
    relatedEvents,
    evaluation,
  );

  res.status(200).json({ explanation });
}

module.exports = { getRisk, getExplanation, loadAssessment };
