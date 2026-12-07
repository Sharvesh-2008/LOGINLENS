'use strict';

const prisma = require('../config/prisma');
const { parseDateRange } = require('../utils/query');
const { getAnalytics } = require('../services/analyticsService');
const { getDashboardSummary } = require('../services/dashboardService');
const { notFound } = require('../utils/errors');
const PDFDocument = require('pdfkit');

async function summary(req, res) {
  const [analytics, dashboard] = await Promise.all([
    getAnalytics(prisma, req.query),
    getDashboardSummary(prisma, req.query),
  ]);
  res.status(200).json({ analytics, dashboard });
}

function csvEscape(value) {
  const text = value === null || value === undefined ? '' : String(value);
  if (/[",\n\r]/.test(text)) return `"${text.replace(/"/g, '""')}"`;
  return text;
}

async function exportReport(req, res) {
  const format = String(req.query.format || 'csv').toLowerCase();
  const { from, to } = parseDateRange(req.query, 30);

  const events = await prisma.loginEvent.findMany({
    where: { timestamp: { gte: from, lte: to } },
    include: {
      riskAssessment: {
        select: { score: true, classification: true, scoringVersion: true, mlScore: true, mlFlag: true },
      },
    },
    orderBy: { timestamp: 'desc' },
  });

  if (format === 'csv') {
    const header = [
      'event_id',
      'username',
      'timestamp_utc',
      'ip_address',
      'device_id',
      'device_familiarity',
      'city',
      'country',
      'location_familiarity',
      'auth_method',
      'login_result',
      'event_source',
      'identity_verified',
      'mfa_used',
      'risk_score',
      'risk_classification',
      'scoring_version',
      'ml_anomaly_score',
      'ml_flag',
    ];
    const lines = [header.join(',')];
    for (const event of events) {
      lines.push(
        [
          event.eventId,
          event.username,
          new Date(event.timestamp).toISOString(),
          event.ipAddress,
          event.deviceId,
          event.deviceFamiliarity,
          event.city,
          event.country,
          event.locationFamiliarity,
          event.authMethod,
          event.loginResult,
          event.eventSource,
          event.identityVerified,
          event.mfaUsed,
          event.riskAssessment ? event.riskAssessment.score : '',
          event.riskAssessment ? event.riskAssessment.classification : '',
          event.riskAssessment ? event.riskAssessment.scoringVersion : '',
          event.riskAssessment && event.riskAssessment.mlScore !== null
            ? event.riskAssessment.mlScore
            : '',
          event.riskAssessment && event.riskAssessment.mlFlag !== null
            ? event.riskAssessment.mlFlag
            : '',
        ]
          .map(csvEscape)
          .join(','),
      );
    }
    const filename = `loginlens-events-${from.toISOString().slice(0, 10)}-to-${to
      .toISOString()
      .slice(0, 10)}.csv`;
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    return res.status(200).send(lines.join('\r\n'));
  }

  if (format === 'pdf') {
    const analytics = await getAnalytics(prisma, req.query);
    const doc = new PDFDocument({ size: 'A4', layout: 'landscape', margin: 36 });
    const filename = `loginlens-report-${from.toISOString().slice(0, 10)}.pdf`;
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
    doc.pipe(res);

    doc.fillColor('#0B1120').fontSize(22).text('LoginLens — Identity Threat Intelligence Report');
    doc.moveDown(0.3);
    doc.fillColor('#334155').fontSize(10).text(
      `Reporting period: ${from.toISOString().slice(0, 10)} to ${to.toISOString().slice(0, 10)} (UTC) · Generated ${new Date().toISOString()}`,
    );
    doc.moveDown(1);

    doc.fillColor('#0B1120').fontSize(14).text('Summary');
    doc.moveDown(0.4);
    doc.fontSize(10).fillColor('#334155');
    doc.text(`Total login events: ${analytics.totals.events}`);
    doc.text(`Assessed events: ${analytics.totals.assessed}`);
    doc.text(`Detections: ${analytics.totals.detections}`);
    doc.text(`Simulations: ${analytics.totals.simulations}`);
    doc.text(`Investigations: ${analytics.totals.investigations}`);
    doc.moveDown(1);

    doc.fillColor('#0B1120').fontSize(14).text('Risk distribution');
    doc.moveDown(0.4);
    doc.fontSize(10).fillColor('#334155');
    for (const row of analytics.riskDistribution) {
      doc.text(`${row.name}: ${row.value}`);
    }
    doc.moveDown(1);

    doc.fillColor('#0B1120').fontSize(14).text('Top detection rules');
    doc.moveDown(0.4);
    doc.fontSize(10).fillColor('#334155');
    for (const rule of analytics.detectionFrequency.slice(0, 8)) {
      doc.text(`${rule.ruleCode} ${rule.ruleName} (${rule.severity}): ${rule.count}`);
    }
    doc.moveDown(1);

    doc.fillColor('#0B1120').fontSize(14).text('Common contributing signals');
    doc.moveDown(0.4);
    doc.fontSize(10).fillColor('#334155');
    for (const signal of analytics.commonSignals.slice(0, 8)) {
      doc.text(`${signal.label}: ${signal.count} assessment(s)`);
    }
    doc.moveDown(1);

    if (analytics.detectionPerformance.ruleBaseline) {
      const m = analytics.detectionPerformance.ruleBaseline;
      doc.fillColor('#0B1120').fontSize(14).text('Detection performance (rule baseline)');
      doc.moveDown(0.4);
      doc.fontSize(10).fillColor('#334155');
      doc.text(
        `Precision ${m.precision} · Recall ${m.recall} · F1 ${m.f1} · False-positive rate ${m.falsePositiveRate} · Evaluated ${m.evaluatedEvents} labelled events`,
      );
      doc.text(
        'Metrics are computed on synthetic labelled demonstration data and are not production performance claims.',
      );
      doc.moveDown(1);
    }

    doc.fillColor('#0B1120').fontSize(14).text('Highest-risk events');
    doc.moveDown(0.4);
    doc.fontSize(8).fillColor('#334155');
    const highRisk = events
      .filter((event) => event.riskAssessment && event.riskAssessment.score >= 50)
      .slice(0, 25);
    const header = ['Event', 'User', 'Timestamp', 'Result', 'Device', 'Location', 'Score', 'Class'];
    const widths = [105, 75, 110, 50, 65, 100, 40, 55];
    const drawRow = (values, bold = false) => {
      const y = doc.y;
      let x = 36;
      doc.font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(8);
      values.forEach((value, index) => {
        doc.text(String(value ?? ''), x, y, { width: widths[index], ellipsis: true });
        x += widths[index];
      });
      doc.moveDown(0.5);
    };
    drawRow(header, true);
    for (const event of highRisk) {
      drawRow([
        event.eventId,
        event.username,
        new Date(event.timestamp).toISOString().slice(0, 16).replace('T', ' '),
        event.loginResult,
        event.deviceFamiliarity,
        `${event.city}, ${event.country}`,
        event.riskAssessment.score,
        event.riskAssessment.classification,
      ]);
    }
    if (!highRisk.length) doc.text('No high-risk events in this period.');

    doc.addPage();
    doc.fillColor('#0B1120').fontSize(14).text('Methodology and limitations');
    doc.moveDown(0.4);
    doc.fontSize(9).fillColor('#334155').text(
      'Scores are produced by a deterministic, versioned rule engine and are indicators of risk, not measured probabilities of compromise. Every assessment stores the exact evidence snapshot used to calculate it. Simulations operate on a deep copy of that snapshot and never modify login events or original assessments. Machine-learning results, when present, are an additional signal and do not replace explainable evidence. This report contains synthetic demonstration data only.',
      { width: 760 },
    );

    doc.end();
    return undefined;
  }

  throw notFound('Unsupported export format. Use csv or pdf.');
}

module.exports = { summary, exportReport };
