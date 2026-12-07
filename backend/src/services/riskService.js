'use strict';

const { evaluateRisk } = require('./scoringEngine');
const { generateRecommendations } = require('./recommendationService');
const { buildMissingEvidence } = require('./explanationService');
const { safeJson } = require('./explanationService');
const { scoreWithMl } = require('./mlClient');

/**
 * Persists an assessment, its per-signal evidence, triggered detections and
 * recommendations. The event and its context are read-only inputs.
 */
async function persistAssessment(tx, event, evaluation, context, options = {}) {
  const missingEvidence = buildMissingEvidence(context, evaluation);

  const assessment = await tx.riskAssessment.create({
    data: {
      eventId: event.id,
      score: evaluation.score,
      classification: evaluation.classification,
      scoringVersion: evaluation.scoringVersion,
      contextJson: JSON.stringify(context),
      summary: evaluation.summary,
      evidence: {
        create: evaluation.signals.map((signal) => ({
          code: signal.code,
          label: signal.label,
          direction: signal.direction,
          weight: signal.weight,
          contribution: signal.contribution,
          present: signal.present,
          detail: signal.detail,
          evidenceJson: JSON.stringify(signal.evidence),
        })),
      },
    },
    include: { evidence: true },
  });

  if (evaluation.triggeredRules.length) {
    await tx.detection.createMany({
      data: evaluation.triggeredRules.map((rule) => ({
        eventId: event.id,
        assessmentId: assessment.id,
        ruleCode: rule.ruleCode,
        ruleName: rule.ruleName,
        severity: rule.severity,
        description: rule.description,
        evidenceJson: JSON.stringify(rule.evidence),
      })),
    });
  }

  const recommendations = generateRecommendations({
    evaluation,
    missingEvidence,
    userHistoryCount: context.userHistoryCount || 0,
  });

  if (recommendations.length) {
    await tx.recommendation.createMany({
      data: recommendations.map((rec) => ({
        riskAssessmentId: assessment.id,
        title: rec.title,
        reason: rec.reason,
        evidenceJson: rec.evidenceJson,
        priority: rec.priority,
        nextStep: rec.nextStep,
      })),
    });
  }

  if (options.mlScore) {
    await tx.riskAssessment.update({
      where: { id: assessment.id },
      data: {
        mlScore: options.mlScore.anomalyScore,
        mlFlag: options.mlScore.isAnomaly,
        mlVersion: options.mlScore.modelVersion,
      },
    });
  }

  return assessment;
}

/**
 * Assess a newly ingested event. `context` may be supplied by the seed script
 * (computed from an in-memory history) to avoid N+1 queries.
 */
async function assessEvent(prisma, event, context) {
  const evaluation = evaluateRisk(context);
  return prisma.$transaction((tx) => persistAssessment(tx, event, evaluation, context));
}

/**
 * Recompute an assessment from its stored context. Used by the explainability
 * endpoint to prove reproducibility and by tests.
 */
function recomputeAssessment(assessment) {
  const context = JSON.parse(assessment.contextJson);
  return evaluateRisk(context);
}

function serialiseAssessment(assessment, event = null) {
  if (!assessment) return null;
  return {
    id: assessment.id,
    eventId: assessment.eventId,
    score: assessment.score,
    classification: assessment.classification,
    scoringVersion: assessment.scoringVersion,
    summary: assessment.summary,
    mlScore: assessment.mlScore,
    mlFlag: assessment.mlFlag,
    mlVersion: assessment.mlVersion,
    createdAt: assessment.createdAt,
    updatedAt: assessment.updatedAt,
    evidence: (assessment.evidence || []).map((row) => ({
      id: row.id,
      code: row.code,
      label: row.label,
      direction: row.direction,
      weight: row.weight,
      contribution: row.contribution,
      present: row.present,
      detail: row.detail,
      evidence: safeJson(row.evidenceJson),
    })),
    event: event
      ? {
          id: event.id,
          eventId: event.eventId,
          username: event.username,
          timestamp: event.timestamp,
          loginResult: event.loginResult,
        }
      : undefined,
  };
}

/**
 * Optional ML enrichment. Best effort: the rule engine is authoritative and
 * remains fully functional when the Python service is offline.
 */
async function enrichWithMl(prisma, assessment, context) {
  const ml = await scoreWithMl(context);
  if (!ml) return null;
  await prisma.riskAssessment.update({
    where: { id: assessment.id },
    data: {
      mlScore: ml.anomalyScore,
      mlFlag: ml.isAnomaly,
      mlVersion: ml.modelVersion,
    },
  });
  return ml;
}

module.exports = {
  persistAssessment,
  assessEvent,
  recomputeAssessment,
  serialiseAssessment,
  enrichWithMl,
};
