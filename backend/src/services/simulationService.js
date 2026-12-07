'use strict';

const { evaluateRisk } = require('./scoringEngine');
const { AppError } = require('../utils/errors');
const { logAudit } = require('./auditService');

/**
 * COUNTERFACTUAL IDENTITY RISK ENGINE
 *
 * Simulations operate on a deep copy of the assessment's stored evidence
 * snapshot. This module has no write access to LoginEvent, RiskAssessment or
 * RiskEvidence. It only inserts Simulation and SimulationEvidence rows.
 */

const CHANGE_RULES = Object.freeze({
  priorFailureCount: { type: 'int', min: 0, max: 50 },
  priorEventCount: { type: 'int', min: 0, max: 50 },
  userHistoryCount: { type: 'int', min: 0, max: 5000 },
  deviceFamiliarity: { type: 'enum', values: ['FAMILIAR', 'UNFAMILIAR'] },
  locationFamiliarity: { type: 'enum', values: ['FAMILIAR', 'UNFAMILIAR'] },
  timeClassification: { type: 'enum', values: ['NORMAL', 'UNUSUAL'] },
  loginResult: { type: 'enum', values: ['SUCCESS', 'FAILURE'] },
  identityVerified: { type: 'boolean' },
  mfaUsed: { type: 'boolean' },
  deviceChanged24h: { type: 'boolean' },
});

function validateChanges(changes) {
  if (!changes || typeof changes !== 'object' || Array.isArray(changes)) {
    throw new AppError('changes must be an object', 400, 'VALIDATION_ERROR');
  }
  const unknown = Object.keys(changes).filter((key) => !CHANGE_RULES[key]);
  if (unknown.length) {
    throw new AppError(
      `Unsupported simulation field(s): ${unknown.join(', ')}`,
      400,
      'VALIDATION_ERROR',
      { allowedFields: Object.keys(CHANGE_RULES) },
    );
  }

  const clean = {};
  for (const [key, value] of Object.entries(changes)) {
    const rule = CHANGE_RULES[key];
    if (rule.type === 'int') {
      const parsed = Number(value);
      if (!Number.isInteger(parsed) || parsed < rule.min || parsed > rule.max) {
        throw new AppError(
          `${key} must be an integer between ${rule.min} and ${rule.max}`,
          400,
          'VALIDATION_ERROR',
        );
      }
      clean[key] = parsed;
    } else if (rule.type === 'enum') {
      if (!rule.values.includes(value)) {
        throw new AppError(
          `${key} must be one of: ${rule.values.join(', ')}`,
          400,
          'VALIDATION_ERROR',
        );
      }
      clean[key] = value;
    } else {
      if (typeof value !== 'boolean') {
        throw new AppError(`${key} must be a boolean`, 400, 'VALIDATION_ERROR');
      }
      clean[key] = value;
    }
  }
  return clean;
}

function deepCopy(value) {
  return JSON.parse(JSON.stringify(value));
}

function applyChanges(originalContext, changes) {
  // Deep copy ensures no object reference from the original assessment is ever
  // mutated by the simulation.
  const simulated = deepCopy(originalContext);
  for (const [key, value] of Object.entries(changes)) {
    simulated[key] = value;
  }
  return simulated;
}

function buildInterpretation({ originalEvaluation, simulatedEvaluation, changes }) {
  const delta = simulatedEvaluation.score - originalEvaluation.score;
  const direction = delta > 0 ? 'higher' : delta < 0 ? 'lower' : 'unchanged';
  const parts = [];

  if (delta === 0) {
    parts.push(
      `The simulated assessment remains at ${simulatedEvaluation.score}/100 (${simulatedEvaluation.classification}), identical to the original assessment.`,
    );
  } else {
    parts.push(
      `The simulated assessment is ${simulatedEvaluation.score}/100 (${simulatedEvaluation.classification}), ${Math.abs(delta)} point(s) ${direction} than the original ${originalEvaluation.score}/100 (${originalEvaluation.classification}).`,
    );
  }

  if (
    originalEvaluation.classification !== simulatedEvaluation.classification
  ) {
    parts.push(
      `The risk classification changed from ${originalEvaluation.classification} to ${simulatedEvaluation.classification}.`,
    );
  } else {
    parts.push(`The risk classification remains ${simulatedEvaluation.classification}.`);
  }

  const originalByCode = new Map(
    originalEvaluation.signals.map((signal) => [signal.code, signal]),
  );
  const changed = simulatedEvaluation.signals
    .map((signal) => {
      const original = originalByCode.get(signal.code);
      return {
        code: signal.code,
        label: signal.label,
        original,
        simulated: signal,
        delta: signal.contribution - original.contribution,
      };
    })
    .filter((item) => item.delta !== 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta));

  if (changed.length) {
    const sentences = changed.map((item) => {
      const originalText = `${item.original.label} (${signed(item.original.contribution)})`;
      const simulatedText = `${item.simulated.label} (${signed(item.simulated.contribution)})`;
      return `${item.label}: ${originalText} → ${simulatedText}, a change of ${signed(item.delta)}.`;
    });
    parts.push(`Changed signals — ${sentences.join(' ')}`);
  } else {
    parts.push('No individual signal contribution changed.');
  }

  const changeKeys = Object.keys(changes);
  if (changeKeys.length) {
    parts.push(
      `Hypothetical inputs applied: ${changeKeys.map((key) => `${key}=${String(changes[key])}`).join(', ')}.`,
    );
  }

  parts.push(
    'This is an isolated hypothetical calculation. The original login event, risk assessment, evidence, and account state were not modified.',
  );

  return {
    text: parts.join(' '),
    delta,
    changed,
  };
}

function signed(value) {
  return value > 0 ? `+${value}` : String(value);
}

async function createSimulation(prisma, { assessmentId, name, changes, analystId, investigationId, ipAddress }) {
  const cleanChanges = validateChanges(changes);

  const assessment = await prisma.riskAssessment.findUnique({
    where: { id: assessmentId },
    include: {
      event: true,
      evidence: true,
    },
  });
  if (!assessment) throw new AppError('Risk assessment not found', 404, 'NOT_FOUND');

  const originalContext = JSON.parse(assessment.contextJson);
  const originalEvaluation = evaluateRisk(originalContext);
  const simulatedContext = applyChanges(originalContext, cleanChanges);
  const simulatedEvaluation = evaluateRisk(simulatedContext);

  const originalByCode = new Map(
    originalEvaluation.signals.map((signal) => [signal.code, signal]),
  );
  const evidenceRows = simulatedEvaluation.signals.map((signal) => {
    const original = originalByCode.get(signal.code);
    return {
      code: signal.code,
      label: signal.label,
      originalContribution: original.contribution,
      simulatedContribution: signal.contribution,
      delta: signal.contribution - original.contribution,
      changed: signal.contribution !== original.contribution,
      present: original.present || signal.present,
    };
  });

  const interpretation = buildInterpretation({
    originalEvaluation,
    simulatedEvaluation,
    changes: cleanChanges,
  });

  const simulation = await prisma.$transaction(async (tx) => {
    const created = await tx.simulation.create({
      data: {
        assessmentId: assessment.id,
        analystId,
        investigationId: investigationId || null,
        name: name || `Simulation ${new Date().toISOString()}`,
        changesJson: JSON.stringify(cleanChanges),
        originalScore: originalEvaluation.score,
        simulatedScore: simulatedEvaluation.score,
        originalClassification: originalEvaluation.classification,
        simulatedClassification: simulatedEvaluation.classification,
        interpretation: interpretation.text,
        scoringVersion: simulatedEvaluation.scoringVersion,
        originalEvidenceJson: JSON.stringify(originalContext),
        simulatedEvidenceJson: JSON.stringify(simulatedContext),
        evidence: { create: evidenceRows },
      },
      include: {
        evidence: true,
        analyst: { select: { id: true, name: true, email: true } },
      },
    });

    // A simulation that materially lowers risk creates an advisory follow-up.
    // It is a new recommendation only; the original assessment is untouched.
    const drop = originalEvaluation.score - simulatedEvaluation.score;
    if (drop >= 15 && originalEvaluation.score >= 50) {
      const existing = await tx.recommendation.findFirst({
        where: {
          riskAssessmentId: assessment.id,
          title: 'Validate the simulation assumption before de-escalating',
        },
      });
      if (!existing) {
        await tx.recommendation.create({
          data: {
            riskAssessmentId: assessment.id,
            investigationId: investigationId || null,
            title: 'Validate the simulation assumption before de-escalating',
            reason: `A counterfactual simulation reduced the score by ${drop} points (${originalEvaluation.score} → ${simulatedEvaluation.score}). The reduction depends on a hypothetical evidence change that must be verified in reality.`,
            evidenceJson: JSON.stringify({
              simulationId: created.id,
              originalScore: originalEvaluation.score,
              simulatedScore: simulatedEvaluation.score,
              changes: cleanChanges,
            }),
            priority: originalEvaluation.classification === 'CRITICAL' ? 'CRITICAL' : 'HIGH',
            nextStep:
              'Verify the changed evidence (for example device ownership or travel records) before adjusting the investigation or closing the case.',
          },
        });
      }
    }

    return created;
  });

  await logAudit(prisma, {
    actorId: analystId,
    action: 'SIMULATION_PERFORMED',
    entityType: 'Simulation',
    entityId: simulation.id,
    investigationId: investigationId || null,
    details: {
      assessmentId: assessment.id,
      eventId: assessment.eventId,
      name: simulation.name,
      originalScore: simulation.originalScore,
      simulatedScore: simulation.simulatedScore,
      delta: simulation.simulatedScore - simulation.originalScore,
      changes: cleanChanges,
    },
    ipAddress,
  });

  return {
    simulation,
    assessment,
    originalEvaluation,
    simulatedEvaluation,
    interpretation,
  };
}

function serialiseSimulation(simulation) {
  return {
    id: simulation.id,
    assessmentId: simulation.assessmentId,
    name: simulation.name,
    changes: safeJson(simulation.changesJson),
    originalScore: simulation.originalScore,
    simulatedScore: simulation.simulatedScore,
    delta: simulation.simulatedScore - simulation.originalScore,
    originalClassification: simulation.originalClassification,
    simulatedClassification: simulation.simulatedClassification,
    interpretation: simulation.interpretation,
    scoringVersion: simulation.scoringVersion,
    createdAt: simulation.createdAt,
    analyst: simulation.analyst || null,
    evidence: (simulation.evidence || []).map((row) => ({
      code: row.code,
      label: row.label,
      originalContribution: row.originalContribution,
      simulatedContribution: row.simulatedContribution,
      delta: row.delta,
      changed: row.changed,
      present: row.present,
    })),
    event: simulation.assessment?.event
      ? {
          id: simulation.assessment.event.id,
          eventId: simulation.assessment.event.eventId,
          username: simulation.assessment.event.username,
          timestamp: simulation.assessment.event.timestamp,
        }
      : undefined,
    assessment: simulation.assessment
      ? {
          id: simulation.assessment.id,
          score: simulation.assessment.score,
          classification: simulation.assessment.classification,
        }
      : undefined,
    investigation: simulation.investigation
      ? { id: simulation.investigation.id, caseId: simulation.investigation.caseId }
      : undefined,
  };
}

function safeJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

module.exports = {
  createSimulation,
  validateChanges,
  applyChanges,
  buildInterpretation,
  serialiseSimulation,
  CHANGE_RULES,
};
