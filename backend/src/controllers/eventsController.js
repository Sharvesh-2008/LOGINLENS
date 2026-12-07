'use strict';

const prisma = require('../config/prisma');
const { ingestEvent } = require('../services/eventService');
const { notFound } = require('../utils/errors');
const { parsePagination, parseDateRange } = require('../utils/query');
const { safeJson } = require('../services/explanationService');

const RISK_RANGES = {
  LOW: [0, 24],
  MODERATE: [25, 49],
  HIGH: [50, 74],
  CRITICAL: [75, 100],
};

function serialiseEvent(event, { includeAssessment = true } = {}) {
  return {
    id: event.id,
    eventId: event.eventId,
    userId: event.userId,
    username: event.username,
    displayName: event.user ? event.user.displayName : undefined,
    department: event.user ? event.user.department : undefined,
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
    ingestedAt: event.ingestedAt,
    device: event.device
      ? {
          deviceId: event.device.deviceId,
          os: event.device.os,
          browser: event.device.browser,
          trusted: event.device.trusted,
          firstSeenAt: event.device.firstSeenAt,
        }
      : undefined,
    riskAssessment:
      includeAssessment && event.riskAssessment
        ? {
            id: event.riskAssessment.id,
            score: event.riskAssessment.score,
            classification: event.riskAssessment.classification,
            scoringVersion: event.riskAssessment.scoringVersion,
            mlScore: event.riskAssessment.mlScore,
            mlFlag: event.riskAssessment.mlFlag,
            summary: event.riskAssessment.summary,
            createdAt: event.riskAssessment.createdAt,
          }
        : undefined,
  };
}

async function list(req, res) {
  const { page, pageSize, skip, take } = parsePagination(req.query, { pageSize: 20 });
  const where = {};

  if (req.query.search) {
    const search = String(req.query.search).trim();
    where.OR = [
      { eventId: { contains: search } },
      { username: { contains: search } },
      { ipAddress: { contains: search } },
      { city: { contains: search } },
      { country: { contains: search } },
    ];
  }
  if (req.query.username) where.username = { contains: String(req.query.username).trim() };
  if (req.query.result) where.loginResult = req.query.result;
  if (req.query.deviceFamiliarity) where.deviceFamiliarity = req.query.deviceFamiliarity;
  if (req.query.locationFamiliarity) where.locationFamiliarity = req.query.locationFamiliarity;
  if (req.query.eventSource) where.eventSource = req.query.eventSource;

  if (req.query.from || req.query.to) {
    const { from, to } = parseDateRange(req.query, 30);
    where.timestamp = { gte: from, lte: to };
  }

  if (req.query.riskLevel && RISK_RANGES[req.query.riskLevel]) {
    const [min, max] = RISK_RANGES[req.query.riskLevel];
    where.riskAssessment = { is: { score: { gte: min, lte: max } } };
  }

  const [total, events] = await Promise.all([
    prisma.loginEvent.count({ where }),
    prisma.loginEvent.findMany({
      where,
      include: {
        device: true,
        user: { select: { displayName: true, department: true } },
        riskAssessment: {
          select: {
            id: true,
            score: true,
            classification: true,
            scoringVersion: true,
            mlScore: true,
            mlFlag: true,
            summary: true,
            createdAt: true,
          },
        },
      },
      orderBy: { timestamp: 'desc' },
      skip,
      take,
    }),
  ]);

  res.status(200).json({
    items: events.map((event) => serialiseEvent(event)),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });
}

async function detail(req, res) {
  const event = await prisma.loginEvent.findFirst({
    where: { OR: [{ id: req.params.id }, { eventId: req.params.id }] },
    include: {
      user: true,
      device: true,
      riskAssessment: {
        include: { evidence: true, recommendations: true },
      },
      detections: { orderBy: { ruleCode: 'asc' } },
    },
  });
  if (!event) throw notFound('Login event not found.');

  const related = await prisma.loginEvent.findMany({
    where: {
      userId: event.userId,
      id: { not: event.id },
      timestamp: {
        gte: new Date(new Date(event.timestamp).getTime() - 2 * 60 * 60 * 1000),
        lte: new Date(new Date(event.timestamp).getTime() + 2 * 60 * 60 * 1000),
      },
    },
    include: {
      riskAssessment: { select: { id: true, score: true, classification: true } },
    },
    orderBy: { timestamp: 'asc' },
    take: 20,
  });

  res.status(200).json({
    event: serialiseEvent(event),
    assessment: event.riskAssessment
      ? {
          id: event.riskAssessment.id,
          score: event.riskAssessment.score,
          classification: event.riskAssessment.classification,
          scoringVersion: event.riskAssessment.scoringVersion,
          summary: event.riskAssessment.summary,
          context: safeJson(event.riskAssessment.contextJson),
          createdAt: event.riskAssessment.createdAt,
          evidence: event.riskAssessment.evidence.map((row) => ({
            code: row.code,
            label: row.label,
            direction: row.direction,
            weight: row.weight,
            contribution: row.contribution,
            present: row.present,
            detail: row.detail,
            evidence: safeJson(row.evidenceJson),
          })),
          recommendations: event.riskAssessment.recommendations.map((rec) => ({
            id: rec.id,
            title: rec.title,
            priority: rec.priority,
            status: rec.status,
          })),
        }
      : null,
    detections: event.detections.map((row) => ({
      id: row.id,
      ruleCode: row.ruleCode,
      ruleName: row.ruleName,
      severity: row.severity,
      description: row.description,
      evidence: safeJson(row.evidenceJson),
    })),
    relatedEvents: related.map((row) => ({
      id: row.id,
      eventId: row.eventId,
      timestamp: row.timestamp,
      loginResult: row.loginResult,
      deviceFamiliarity: row.deviceFamiliarity,
      locationFamiliarity: row.locationFamiliarity,
      city: row.city,
      country: row.country,
      ipAddress: row.ipAddress,
      score: row.riskAssessment ? row.riskAssessment.score : null,
      classification: row.riskAssessment ? row.riskAssessment.classification : null,
    })),
  });
}

async function create(req, res) {
  const { event, assessment, evaluation } = await ingestEvent(
    prisma,
    req.body,
    req.analyst,
    req.ip,
  );
  res.status(201).json({
    event: serialiseEvent(event),
    assessment: {
      id: assessment.id,
      score: evaluation.score,
      classification: evaluation.classification,
      scoringVersion: evaluation.scoringVersion,
      summary: evaluation.summary,
    },
  });
}

module.exports = { list, detail, create, serialiseEvent, RISK_RANGES };
