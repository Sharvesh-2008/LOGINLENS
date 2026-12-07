'use strict';

const prisma = require('../config/prisma');
const { notFound } = require('../utils/errors');
const { parsePagination, parseDateRange } = require('../utils/query');
const { createSimulation, serialiseSimulation } = require('../services/simulationService');

async function create(req, res) {
  const result = await createSimulation(prisma, {
    assessmentId: req.body.assessmentId,
    name: req.body.name,
    changes: req.body.changes,
    investigationId: req.body.investigationId,
    analystId: req.analyst.id,
    ipAddress: req.ip,
  });

  res.status(201).json({
    simulation: serialiseSimulation(result.simulation),
    original: {
      score: result.originalEvaluation.score,
      classification: result.originalEvaluation.classification,
      signals: result.originalEvaluation.signals.map((signal) => ({
        code: signal.code,
        label: signal.label,
        contribution: signal.contribution,
        direction: signal.direction,
      })),
    },
    simulated: {
      score: result.simulatedEvaluation.score,
      classification: result.simulatedEvaluation.classification,
      signals: result.simulatedEvaluation.signals.map((signal) => ({
        code: signal.code,
        label: signal.label,
        contribution: signal.contribution,
        direction: signal.direction,
      })),
    },
    interpretation: result.interpretation.text,
    isolation: {
      originalEventModified: false,
      originalAssessmentModified: false,
      note: 'The simulation ran on a deep copy of the stored evidence. Production records were not modified.',
    },
  });
}

async function list(req, res) {
  const { page, pageSize, skip, take } = parsePagination(req.query, { pageSize: 15 });
  const where = {};
  if (req.query.assessmentId) where.assessmentId = req.query.assessmentId;
  if (req.query.investigationId) where.investigationId = req.query.investigationId;
  if (req.query.analystId) where.analystId = req.query.analystId;
  if (req.query.from || req.query.to) {
    const { from, to } = parseDateRange(req.query, 90);
    where.createdAt = { gte: from, lte: to };
  }

  const [total, items] = await Promise.all([
    prisma.simulation.count({ where }),
    prisma.simulation.findMany({
      where,
      include: {
        evidence: true,
        analyst: { select: { id: true, name: true, email: true } },
        assessment: {
          include: {
            event: {
              select: {
                id: true,
                eventId: true,
                username: true,
                timestamp: true,
              },
            },
          },
        },
        investigation: { select: { id: true, caseId: true } },
      },
      orderBy: { createdAt: 'desc' },
      skip,
      take,
    }),
  ]);

  res.status(200).json({
    items: items.map(serialiseSimulation),
    pagination: { page, pageSize, total, totalPages: Math.ceil(total / pageSize) },
  });
}

async function detail(req, res) {
  const simulation = await prisma.simulation.findUnique({
    where: { id: req.params.id },
    include: {
      evidence: true,
      analyst: { select: { id: true, name: true, email: true } },
      assessment: {
        include: {
          event: {
            select: {
              id: true,
              eventId: true,
              username: true,
              timestamp: true,
            },
          },
          evidence: true,
        },
      },
      investigation: { select: { id: true, caseId: true } },
    },
  });
  if (!simulation) throw notFound('Simulation not found.');

  res.status(200).json({
    simulation: serialiseSimulation(simulation),
    originalEvidence: JSON.parse(simulation.originalEvidenceJson),
    simulatedEvidence: JSON.parse(simulation.simulatedEvidenceJson),
    originalAssessment: {
      id: simulation.assessment.id,
      score: simulation.assessment.score,
      classification: simulation.assessment.classification,
      scoringVersion: simulation.assessment.scoringVersion,
      createdAt: simulation.assessment.createdAt,
    },
  });
}

module.exports = { create, list, detail };
