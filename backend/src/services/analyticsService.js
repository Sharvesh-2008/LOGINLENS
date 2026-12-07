'use strict';

const fs = require('fs');
const path = require('path');
const { parseDateRange, dayKey } = require('../utils/query');

function initDayMap(from, to) {
  const map = new Map();
  const cursor = new Date(from);
  cursor.setUTCHours(0, 0, 0, 0);
  while (cursor <= to) {
    map.set(dayKey(cursor), { date: dayKey(cursor), total: 0, successful: 0, failed: 0 });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return map;
}

function binaryMetrics(tp, fp, tn, fn) {
  const precision = tp + fp > 0 ? tp / (tp + fp) : 0;
  const recall = tp + fn > 0 ? tp / (tp + fn) : 0;
  const f1 = precision + recall > 0 ? (2 * precision * recall) / (precision + recall) : 0;
  const fpr = fp + tn > 0 ? fp / (fp + tn) : 0;
  const accuracy = tp + fp + tn + fn > 0 ? (tp + tn) / (tp + fp + tn + fn) : 0;
  return {
    truePositives: tp,
    falsePositives: fp,
    trueNegatives: tn,
    falseNegatives: fn,
    precision: round(precision),
    recall: round(recall),
    f1: round(f1),
    falsePositiveRate: round(fpr),
    accuracy: round(accuracy),
  };
}

function round(value) {
  return Math.round(value * 1000) / 1000;
}

function loadMlMetrics() {
  const candidates = [
    path.resolve(__dirname, '../../../ml-service/models/metrics.json'),
    path.resolve(__dirname, '../../ml-service/models/metrics.json'),
  ];
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      try {
        return JSON.parse(fs.readFileSync(file, 'utf8'));
      } catch {
        return null;
      }
    }
  }
  return null;
}

async function getAnalytics(prisma, query = {}) {
  const { from, to } = parseDateRange(query, 30);

  const [events, detections, signals, investigations, simulations, simulationSignals] =
    await Promise.all([
      prisma.loginEvent.findMany({
        where: { timestamp: { gte: from, lte: to } },
        include: { riskAssessment: { select: { score: true, classification: true, mlScore: true, mlFlag: true } } },
      }),
      prisma.detection.groupBy({
        by: ['ruleCode', 'ruleName', 'severity'],
        where: { createdAt: { gte: from, lte: to } },
        _count: { _all: true },
      }),
      prisma.riskEvidence.groupBy({
        by: ['code', 'label'],
        where: {
          contribution: { gt: 0 },
          assessment: { event: { timestamp: { gte: from, lte: to } } },
        },
        _count: { _all: true },
        _sum: { contribution: true },
      }),
      prisma.investigation.findMany({
        where: { createdAt: { gte: from, lte: to } },
        select: { status: true, finalDecision: true, severity: true, createdAt: true },
      }),
      prisma.simulation.findMany({
        where: { createdAt: { gte: from, lte: to } },
        select: {
          originalScore: true,
          simulatedScore: true,
          originalClassification: true,
          simulatedClassification: true,
          createdAt: true,
        },
      }),
      prisma.simulationEvidence.groupBy({
        by: ['code', 'label'],
        where: { changed: true, simulation: { createdAt: { gte: from, lte: to } } },
        _count: { _all: true },
      }),
    ]);

  const days = initDayMap(from, to);
  const riskDistribution = { LOW: 0, MODERATE: 0, HIGH: 0, CRITICAL: 0 };
  const deviceStats = { FAMILIAR: { total: 0, success: 0, failure: 0 }, UNFAMILIAR: { total: 0, success: 0, failure: 0 } };
  const authMethods = new Map();
  const sources = new Map();

  for (const event of events) {
    const bucket = days.get(dayKey(event.timestamp));
    if (bucket) {
      bucket.total += 1;
      if (event.loginResult === 'SUCCESS') bucket.successful += 1;
      else bucket.failed += 1;
    }
    if (event.riskAssessment) riskDistribution[event.riskAssessment.classification] += 1;
    const deviceBucket = deviceStats[event.deviceFamiliarity] || deviceStats.FAMILIAR;
    deviceBucket.total += 1;
    deviceBucket[event.loginResult === 'SUCCESS' ? 'success' : 'failure'] += 1;
    authMethods.set(event.authMethod, (authMethods.get(event.authMethod) || 0) + 1);
    sources.set(event.eventSource, (sources.get(event.eventSource) || 0) + 1);
  }

  const assessed = events.filter((event) => event.riskAssessment);

  // Rule baseline evaluation against synthetic ground-truth labels. The labels
  // are stored on events for evaluation only and are never read by the engine.
  const labelled = events.filter((event) => event.groundTruthLabel && event.riskAssessment);
  let ruleMetrics = null;
  if (labelled.length) {
    let tp = 0;
    let fp = 0;
    let tn = 0;
    let fn = 0;
    for (const event of labelled) {
      const predicted = event.riskAssessment.score >= 50;
      const actual = event.groundTruthLabel === 'SUSPICIOUS';
      if (predicted && actual) tp += 1;
      else if (predicted && !actual) fp += 1;
      else if (!predicted && actual) fn += 1;
      else tn += 1;
    }
    ruleMetrics = {
      ...binaryMetrics(tp, fp, tn, fn),
      threshold: 'score >= 50 (High/Critical)',
      evaluatedEvents: labelled.length,
      labelledSuspicious: labelled.filter((e) => e.groundTruthLabel === 'SUSPICIOUS').length,
    };
  }

  const mlLabelled = events.filter(
    (event) => event.groundTruthLabel && event.riskAssessment && event.riskAssessment.mlFlag !== null,
  );
  let mlMetrics = null;
  if (mlLabelled.length) {
    let tp = 0;
    let fp = 0;
    let tn = 0;
    let fn = 0;
    for (const event of mlLabelled) {
      const predicted = Boolean(event.riskAssessment.mlFlag);
      const actual = event.groundTruthLabel === 'SUSPICIOUS';
      if (predicted && actual) tp += 1;
      else if (predicted && !actual) fp += 1;
      else if (!predicted && actual) fn += 1;
      else tn += 1;
    }
    mlMetrics = {
      ...binaryMetrics(tp, fp, tn, fn),
      threshold: 'Isolation Forest anomaly flag',
      evaluatedEvents: mlLabelled.length,
    };
  }

  const investigationStatus = {};
  const investigationDecisions = {};
  for (const investigation of investigations) {
    investigationStatus[investigation.status] = (investigationStatus[investigation.status] || 0) + 1;
    const decision = investigation.finalDecision || 'PENDING';
    investigationDecisions[decision] = (investigationDecisions[decision] || 0) + 1;
  }

  const simDeltas = simulations.map((s) => s.simulatedScore - s.originalScore);
  const simulationStats = {
    total: simulations.length,
    averageDelta: simDeltas.length
      ? Math.round(simDeltas.reduce((a, b) => a + b, 0) / simDeltas.length)
      : 0,
    improved: simDeltas.filter((d) => d < 0).length,
    worsened: simDeltas.filter((d) => d > 0).length,
    unchanged: simDeltas.filter((d) => d === 0).length,
    mostChangedSignals: simulationSignals
      .map((row) => ({ code: row.code, label: row.label, count: row._count._all }))
      .sort((a, b) => b.count - a.count)
      .slice(0, 8),
  };

  return {
    range: { from, to },
    totals: {
      events: events.length,
      assessed: assessed.length,
      detections: detections.reduce((sum, row) => sum + row._count._all, 0),
      simulations: simulations.length,
      investigations: investigations.length,
    },
    loginTrends: Array.from(days.values()),
    failedLoginTrends: Array.from(days.values()).map((row) => ({
      date: row.date,
      value: row.failed,
    })),
    riskDistribution: Object.entries(riskDistribution).map(([name, value]) => ({ name, value })),
    detectionFrequency: detections
      .map((row) => ({
        ruleCode: row.ruleCode,
        ruleName: row.ruleName,
        severity: row.severity,
        count: row._count._all,
      }))
      .sort((a, b) => b.count - a.count),
    commonSignals: signals
      .map((row) => ({
        code: row.code,
        label: row.label,
        count: row._count._all,
        totalContribution: row._sum.contribution,
      }))
      .sort((a, b) => b.count - a.count),
    deviceFamiliarity: Object.entries(deviceStats).map(([name, stats]) => ({
      name,
      ...stats,
      successRate: stats.total ? round(stats.success / stats.total) : 0,
    })),
    authMethods: Array.from(authMethods.entries()).map(([name, value]) => ({ name, value })),
    eventSources: Array.from(sources.entries()).map(([name, value]) => ({ name, value })),
    investigationOutcomes: {
      byStatus: Object.entries(investigationStatus).map(([name, value]) => ({ name, value })),
      byDecision: Object.entries(investigationDecisions).map(([name, value]) => ({ name, value })),
    },
    simulationStats,
    detectionPerformance: {
      ruleBaseline: ruleMetrics,
      mlModel: mlMetrics,
      mlTrainingMetrics: loadMlMetrics(),
      labelsAvailable: labelled.length,
      note:
        labelled.length > 0
          ? 'Metrics are computed on synthetic, labelled demonstration data. They are not production performance claims.'
          : 'No labelled evaluation events exist in this date range.',
    },
  };
}

module.exports = { getAnalytics, loadMlMetrics, binaryMetrics };
