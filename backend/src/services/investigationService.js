'use strict';

const { AppError } = require('../utils/errors');
const { logAudit, serialiseAudit } = require('./auditService');
const { safeJson } = require('./explanationService');

const STATUSES = ['OPEN', 'UNDER_INVESTIGATION', 'ESCALATED', 'RESOLVED', 'CLOSED'];
const DECISIONS = ['BENIGN_CONFIRMED', 'COMPROMISE_CONFIRMED', 'INCONCLUSIVE', 'ESCALATED'];
const SEVERITIES = ['LOW', 'MODERATE', 'HIGH', 'CRITICAL'];

async function nextCaseId(prisma) {
  const year = new Date().getUTCFullYear();
  const count = await prisma.investigation.count();
  return `CASE-${year}-${String(count + 1).padStart(4, '0')}`;
}

async function createInvestigation(prisma, payload, actor, ipAddress) {
  const assessment = await prisma.riskAssessment.findUnique({
    where: { id: payload.riskAssessmentId },
    include: { event: true, evidence: true, recommendations: true },
  });
  if (!assessment) throw new AppError('Risk assessment not found', 404, 'NOT_FOUND');

  const existing = await prisma.investigation.findUnique({
    where: { riskAssessmentId: assessment.id },
  });
  if (existing) {
    throw new AppError(
      `An investigation already exists for this assessment (${existing.caseId}).`,
      409,
      'CONFLICT',
    );
  }

  if (payload.assignedAnalystId) {
    const analyst = await prisma.analyst.findUnique({
      where: { id: payload.assignedAnalystId },
    });
    if (!analyst || !analyst.isActive) {
      throw new AppError('Assigned analyst not found or inactive', 400, 'VALIDATION_ERROR');
    }
  }

  const severity = SEVERITIES.includes(payload.severity)
    ? payload.severity
    : assessment.classification;
  const caseId = await nextCaseId(prisma);

  const investigation = await prisma.$transaction(async (tx) => {
    const created = await tx.investigation.create({
      data: {
        caseId,
        userId: assessment.event.userId,
        riskAssessmentId: assessment.id,
        severity,
        status: 'OPEN',
        assignedAnalystId: payload.assignedAnalystId || actor.id,
        createdById: actor.id,
        summary: payload.summary || null,
      },
    });

    // Recommendations generated with the assessment become part of the case.
    await tx.recommendation.updateMany({
      where: { riskAssessmentId: assessment.id, investigationId: null },
      data: { investigationId: created.id },
    });

    // Seed the timeline with the detection and assessment that led to the case.
    await tx.auditLog.create({
      data: {
        actorId: null,
        action: 'ALERT_DETECTED',
        entityType: 'LoginEvent',
        entityId: assessment.eventId,
        investigationId: created.id,
        detailsJson: JSON.stringify({
          eventId: assessment.event.eventId,
          username: assessment.event.username,
          score: assessment.score,
          classification: assessment.classification,
          message: 'Suspicious authentication activity was detected by the rule engine.',
        }),
      },
    });
    await tx.auditLog.create({
      data: {
        actorId: null,
        action: 'ASSESSMENT_GENERATED',
        entityType: 'RiskAssessment',
        entityId: assessment.id,
        investigationId: created.id,
        detailsJson: JSON.stringify({
          score: assessment.score,
          classification: assessment.classification,
          scoringVersion: assessment.scoringVersion,
          message: 'Explainable risk assessment generated from stored evidence.',
        }),
      },
    });

    return created;
  });

  await logAudit(prisma, {
    actorId: actor.id,
    action: 'INVESTIGATION_CREATED',
    entityType: 'Investigation',
    entityId: investigation.id,
    investigationId: investigation.id,
    details: {
      caseId: investigation.caseId,
      severity,
      riskAssessmentId: assessment.id,
      eventId: assessment.eventId,
    },
    ipAddress,
  });

  return getInvestigation(prisma, investigation.id);
}

async function getInvestigation(prisma, id) {
  const investigation = await prisma.investigation.findUnique({
    where: { id },
    include: {
      user: true,
      assignedAnalyst: { select: { id: true, name: true, email: true, role: true } },
      createdBy: { select: { id: true, name: true, email: true, role: true } },
      riskAssessment: {
        include: {
          evidence: true,
          event: { include: { device: true } },
          detections: true,
        },
      },
      notes: {
        include: { analyst: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'asc' },
      },
      simulations: {
        include: {
          evidence: true,
          analyst: { select: { id: true, name: true, email: true } },
        },
        orderBy: { createdAt: 'desc' },
      },
      recommendations: {
        include: { decidedBy: { select: { id: true, name: true } } },
        orderBy: { createdAt: 'asc' },
      },
      auditLogs: {
        include: { actor: { select: { id: true, name: true, role: true } } },
        orderBy: { createdAt: 'asc' },
      },
    },
  });
  if (!investigation) throw new AppError('Investigation not found', 404, 'NOT_FOUND');
  return investigation;
}

function buildTimeline(investigation) {
  return investigation.auditLogs.map((log) => ({
    id: log.id,
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    details: log.detailsJson ? safeJson(log.detailsJson) : null,
    createdAt: log.createdAt,
    actor: log.actor
      ? { id: log.actor.id, name: log.actor.name, role: log.actor.role }
      : null,
  }));
}

function serialiseInvestigation(investigation, { detailed = false } = {}) {
  const base = {
    id: investigation.id,
    caseId: investigation.caseId,
    userId: investigation.userId,
    severity: investigation.severity,
    status: investigation.status,
    summary: investigation.summary,
    finalDecision: investigation.finalDecision,
    decisionNotes: investigation.decisionNotes,
    decisionAt: investigation.decisionAt,
    createdAt: investigation.createdAt,
    updatedAt: investigation.updatedAt,
    user: investigation.user
      ? {
          id: investigation.user.id,
          username: investigation.user.username,
          displayName: investigation.user.displayName,
          department: investigation.user.department,
        }
      : undefined,
    assignedAnalyst: investigation.assignedAnalyst || null,
    createdBy: investigation.createdBy || null,
    riskAssessment: investigation.riskAssessment
      ? {
          id: investigation.riskAssessment.id,
          score: investigation.riskAssessment.score,
          classification: investigation.riskAssessment.classification,
          scoringVersion: investigation.riskAssessment.scoringVersion,
          summary: investigation.riskAssessment.summary,
          createdAt: investigation.riskAssessment.createdAt,
          event: investigation.riskAssessment.event
            ? {
                id: investigation.riskAssessment.event.id,
                eventId: investigation.riskAssessment.event.eventId,
                username: investigation.riskAssessment.event.username,
                timestamp: investigation.riskAssessment.event.timestamp,
                ipAddress: investigation.riskAssessment.event.ipAddress,
                deviceId: investigation.riskAssessment.event.deviceId,
                deviceFamiliarity: investigation.riskAssessment.event.deviceFamiliarity,
                city: investigation.riskAssessment.event.city,
                country: investigation.riskAssessment.event.country,
                locationFamiliarity: investigation.riskAssessment.event.locationFamiliarity,
                loginResult: investigation.riskAssessment.event.loginResult,
                authMethod: investigation.riskAssessment.event.authMethod,
                eventSource: investigation.riskAssessment.event.eventSource,
                identityVerified: investigation.riskAssessment.event.identityVerified,
                mfaUsed: investigation.riskAssessment.event.mfaUsed,
              }
            : null,
          evidence: (investigation.riskAssessment.evidence || []).map((row) => ({
            code: row.code,
            label: row.label,
            direction: row.direction,
            contribution: row.contribution,
            detail: row.detail,
            evidence: safeJson(row.evidenceJson),
          })),
          detections: (investigation.riskAssessment.detections || []).map((row) => ({
            id: row.id,
            ruleCode: row.ruleCode,
            ruleName: row.ruleName,
            severity: row.severity,
            description: row.description,
          })),
        }
      : undefined,
    notesCount: investigation.notes ? investigation.notes.length : undefined,
    simulationsCount: investigation.simulations ? investigation.simulations.length : undefined,
    recommendationsCount: investigation.recommendations
      ? investigation.recommendations.length
      : undefined,
  };

  if (!detailed) return base;

  return {
    ...base,
    notes: (investigation.notes || []).map((note) => ({
      id: note.id,
      body: note.body,
      createdAt: note.createdAt,
      analyst: note.analyst,
    })),
    simulations: (investigation.simulations || []).map((simulation) => ({
      id: simulation.id,
      name: simulation.name,
      originalScore: simulation.originalScore,
      simulatedScore: simulation.simulatedScore,
      originalClassification: simulation.originalClassification,
      simulatedClassification: simulation.simulatedClassification,
      interpretation: simulation.interpretation,
      changes: safeJson(simulation.changesJson),
      createdAt: simulation.createdAt,
      analyst: simulation.analyst,
      evidence: simulation.evidence,
    })),
    recommendations: (investigation.recommendations || []).map((rec) => ({
      id: rec.id,
      title: rec.title,
      reason: rec.reason,
      priority: rec.priority,
      status: rec.status,
      nextStep: rec.nextStep,
      evidence: safeJson(rec.evidenceJson),
      decidedAt: rec.decidedAt,
      decisionNote: rec.decisionNote,
      decidedBy: rec.decidedBy,
    })),
    timeline: buildTimeline(investigation),
  };
}

async function addNote(prisma, investigationId, body, actor, ipAddress) {
  const investigation = await prisma.investigation.findUnique({
    where: { id: investigationId },
  });
  if (!investigation) throw new AppError('Investigation not found', 404, 'NOT_FOUND');

  const note = await prisma.analystNote.create({
    data: { investigationId, analystId: actor.id, body },
    include: { analyst: { select: { id: true, name: true } } },
  });

  await logAudit(prisma, {
    actorId: actor.id,
    action: 'NOTE_ADDED',
    entityType: 'AnalystNote',
    entityId: note.id,
    investigationId,
    details: { noteId: note.id, body },
    ipAddress,
  });

  return note;
}

async function updateInvestigation(prisma, id, payload, actor, ipAddress) {
  const investigation = await prisma.investigation.findUnique({ where: { id } });
  if (!investigation) throw new AppError('Investigation not found', 404, 'NOT_FOUND');

  const data = {};
  if (payload.status !== undefined) {
    if (!STATUSES.includes(payload.status)) {
      throw new AppError(`status must be one of: ${STATUSES.join(', ')}`, 400, 'VALIDATION_ERROR');
    }
    data.status = payload.status;
  }
  if (payload.assignedAnalystId !== undefined) {
    if (payload.assignedAnalystId === null) {
      data.assignedAnalystId = null;
    } else {
      const analyst = await prisma.analyst.findUnique({
        where: { id: payload.assignedAnalystId },
      });
      if (!analyst || !analyst.isActive) {
        throw new AppError('Assigned analyst not found or inactive', 400, 'VALIDATION_ERROR');
      }
      data.assignedAnalystId = payload.assignedAnalystId;
    }
  }
  if (payload.severity !== undefined) {
    if (!SEVERITIES.includes(payload.severity)) {
      throw new AppError('Invalid severity', 400, 'VALIDATION_ERROR');
    }
    data.severity = payload.severity;
  }
  if (payload.summary !== undefined) data.summary = payload.summary;

  if (!Object.keys(data).length) {
    throw new AppError('No supported fields to update', 400, 'VALIDATION_ERROR');
  }

  await prisma.investigation.update({ where: { id }, data });

  await logAudit(prisma, {
    actorId: actor.id,
    action: 'INVESTIGATION_UPDATED',
    entityType: 'Investigation',
    entityId: id,
    investigationId: id,
    details: {
      changes: data,
      previousStatus: investigation.status,
    },
    ipAddress,
  });

  return getInvestigation(prisma, id);
}

async function recordDecision(prisma, id, payload, actor, ipAddress) {
  const investigation = await prisma.investigation.findUnique({ where: { id } });
  if (!investigation) throw new AppError('Investigation not found', 404, 'NOT_FOUND');

  if (!DECISIONS.includes(payload.finalDecision)) {
    throw new AppError(
      `finalDecision must be one of: ${DECISIONS.join(', ')}`,
      400,
      'VALIDATION_ERROR',
    );
  }
  if (!payload.decisionNotes || payload.decisionNotes.trim().length < 5) {
    throw new AppError('decisionNotes must be at least 5 characters', 400, 'VALIDATION_ERROR');
  }

  const status =
    payload.finalDecision === 'ESCALATED'
      ? 'ESCALATED'
      : payload.finalDecision === 'INCONCLUSIVE'
        ? 'UNDER_INVESTIGATION'
        : 'RESOLVED';

  await prisma.investigation.update({
    where: { id },
    data: {
      finalDecision: payload.finalDecision,
      decisionNotes: payload.decisionNotes.trim(),
      decisionAt: new Date(),
      status,
    },
  });

  await logAudit(prisma, {
    actorId: actor.id,
    action: 'DECISION_RECORDED',
    entityType: 'Investigation',
    entityId: id,
    investigationId: id,
    details: {
      finalDecision: payload.finalDecision,
      decisionNotes: payload.decisionNotes.trim(),
      status,
    },
    ipAddress,
  });

  return getInvestigation(prisma, id);
}

async function listInvestigations(prisma, filters = {}) {
  const page = Math.max(1, Number(filters.page) || 1);
  const pageSize = Math.min(100, Math.max(1, Number(filters.pageSize) || 20));
  const where = {};
  if (filters.status) where.status = filters.status;
  if (filters.severity) where.severity = filters.severity;
  if (filters.search) {
    where.OR = [
      { caseId: { contains: filters.search } },
      { user: { username: { contains: filters.search } } },
    ];
  }

  const [total, items] = await Promise.all([
    prisma.investigation.count({ where }),
    prisma.investigation.findMany({
      where,
      include: {
        user: { select: { id: true, username: true, displayName: true, department: true } },
        assignedAnalyst: { select: { id: true, name: true } },
        riskAssessment: {
          select: {
            id: true,
            score: true,
            classification: true,
            event: { select: { eventId: true, timestamp: true } },
          },
        },
        _count: { select: { notes: true, simulations: true, recommendations: true } },
      },
      orderBy: [{ createdAt: 'desc' }],
      skip: (page - 1) * pageSize,
      take: pageSize,
    }),
  ]);

  return {
    items: items.map((item) => ({
      ...serialiseInvestigation(item),
      counts: item._count,
    })),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  };
}

module.exports = {
  createInvestigation,
  getInvestigation,
  serialiseInvestigation,
  addNote,
  updateInvestigation,
  recordDecision,
  listInvestigations,
  STATUSES,
  DECISIONS,
  SEVERITIES,
  nextCaseId,
};
