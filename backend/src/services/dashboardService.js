'use strict';

const { parseDateRange, dayKey } = require('../utils/query');

function initDays(from, to) {
  const map = new Map();
  const cursor = new Date(from);
  cursor.setUTCHours(0, 0, 0, 0);
  const end = new Date(to);
  while (cursor <= end) {
    map.set(dayKey(cursor), {
      date: dayKey(cursor),
      total: 0,
      successful: 0,
      failed: 0,
      suspicious: 0,
    });
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  return map;
}

async function getDashboardSummary(prisma, query = {}) {
  const { from, to } = parseDateRange(query, 30);

  const [events, detectionsCount, simulationsCount, activeInvestigations, recentInvestigations] =
    await Promise.all([
      prisma.loginEvent.findMany({
        where: { timestamp: { gte: from, lte: to } },
        include: {
          riskAssessment: { select: { score: true, classification: true } },
          user: { select: { username: true, displayName: true, department: true } },
        },
        orderBy: { timestamp: 'asc' },
      }),
      prisma.detection.count({ where: { createdAt: { gte: from, lte: to } } }),
      prisma.simulation.count({ where: { createdAt: { gte: from, lte: to } } }),
      prisma.investigation.count({
        where: { status: { in: ['OPEN', 'UNDER_INVESTIGATION', 'ESCALATED'] } },
      }),
      prisma.investigation.findMany({
        orderBy: { updatedAt: 'desc' },
        take: 6,
        include: {
          user: { select: { username: true, displayName: true } },
          assignedAnalyst: { select: { name: true } },
          riskAssessment: {
            select: {
              score: true,
              classification: true,
              event: { select: { eventId: true, timestamp: true } },
            },
          },
        },
      }),
    ]);

  const assessed = events.filter((event) => event.riskAssessment);
  const suspicious = assessed.filter((event) => event.riskAssessment.score >= 25);
  const highRisk = assessed.filter((event) => event.riskAssessment.score >= 50);
  const critical = assessed.filter((event) => event.riskAssessment.score >= 75);

  const series = initDays(from, to);
  for (const event of events) {
    const bucket = series.get(dayKey(event.timestamp));
    if (!bucket) continue;
    bucket.total += 1;
    if (event.loginResult === 'SUCCESS') bucket.successful += 1;
    else bucket.failed += 1;
    if (event.riskAssessment && event.riskAssessment.score >= 25) bucket.suspicious += 1;
  }

  const riskDistribution = { LOW: 0, MODERATE: 0, HIGH: 0, CRITICAL: 0 };
  for (const event of assessed) {
    riskDistribution[event.riskAssessment.classification] += 1;
  }

  const successCount = events.filter((event) => event.loginResult === 'SUCCESS').length;
  const failureCount = events.length - successCount;

  const recentAlerts = [...highRisk]
    .sort((a, b) => new Date(b.timestamp) - new Date(a.timestamp))
    .slice(0, 8)
    .map((event) => ({
      id: event.id,
      eventId: event.eventId,
      username: event.username,
      displayName: event.user.displayName,
      timestamp: event.timestamp,
      loginResult: event.loginResult,
      city: event.city,
      country: event.country,
      deviceFamiliarity: event.deviceFamiliarity,
      locationFamiliarity: event.locationFamiliarity,
      score: event.riskAssessment.score,
      classification: event.riskAssessment.classification,
    }));

  const avgRiskScore = assessed.length
    ? Math.round(assessed.reduce((sum, event) => sum + event.riskAssessment.score, 0) / assessed.length)
    : 0;

  return {
    range: { from, to },
    kpis: {
      totalEvents: events.length,
      suspiciousEvents: suspicious.length,
      highRiskAlerts: highRisk.length,
      criticalAlerts: critical.length,
      activeInvestigations,
      totalSimulations: simulationsCount,
      detections: detectionsCount,
      avgRiskScore,
      assessedEvents: assessed.length,
    },
    successFailure: {
      successful: successCount,
      failed: failureCount,
    },
    activitySeries: Array.from(series.values()),
    riskDistribution: Object.entries(riskDistribution).map(([name, value]) => ({
      name,
      value,
    })),
    suspiciousTrend: Array.from(series.values()).map((row) => ({
      date: row.date,
      value: row.suspicious,
    })),
    recentAlerts,
    recentInvestigations: recentInvestigations.map((item) => ({
      id: item.id,
      caseId: item.caseId,
      username: item.user.username,
      displayName: item.user.displayName,
      severity: item.severity,
      status: item.status,
      assignedAnalyst: item.assignedAnalyst ? item.assignedAnalyst.name : 'Unassigned',
      score: item.riskAssessment.score,
      classification: item.riskAssessment.classification,
      eventId: item.riskAssessment.event.eventId,
      updatedAt: item.updatedAt,
    })),
  };
}

module.exports = { getDashboardSummary };
