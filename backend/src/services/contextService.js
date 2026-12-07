'use strict';

const { WINDOWS, THRESHOLDS } = require('../config/scoringConfig');

const MINUTE = 60 * 1000;
const HOUR = 60 * MINUTE;

/**
 * Pure summary of a user's prior authentication history relative to one event.
 * `history` may contain events in any order; only strictly earlier events count.
 */
function summariseHistory(event, history = [], device = null) {
  const eventTime = new Date(event.timestamp).getTime();
  const failureWindow = WINDOWS.failureWindowMinutes * MINUTE;
  const frequencyWindow = WINDOWS.frequencyWindowMinutes * MINUTE;
  const deviceWindow = WINDOWS.deviceChangeWindowHours * HOUR;

  const prior = history.filter((item) => new Date(item.timestamp).getTime() < eventTime);

  const recentFailures = prior
    .filter(
      (item) =>
        item.loginResult === 'FAILURE' &&
        eventTime - new Date(item.timestamp).getTime() <= failureWindow,
    )
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  const recentEvents = prior
    .filter((item) => eventTime - new Date(item.timestamp).getTime() <= frequencyWindow)
    .sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));

  const deviceChanged24h = prior.some(
    (item) =>
      eventTime - new Date(item.timestamp).getTime() <= deviceWindow &&
      item.deviceId !== event.deviceId,
  );

  const lastPrior = prior.reduce(
    (latest, item) =>
      !latest || new Date(item.timestamp) > new Date(latest.timestamp) ? item : latest,
    null,
  );
  const minutesSincePreviousLogin = lastPrior
    ? Math.min(
        1440,
        Math.max(0, Math.round((eventTime - new Date(lastPrior.timestamp).getTime()) / MINUTE)),
      )
    : 1440;

  return {
    priorFailureCount: recentFailures.length,
    priorEventCount: recentEvents.length,
    deviceChanged24h,
    userHistoryCount: prior.length,
    minutesSincePreviousLogin,
    relatedFailureEventIds: recentFailures.slice(-10).map((item) => item.id),
    relatedRecentEventIds: recentEvents.slice(-10).map((item) => item.id),
    deviceTrusted: device ? Boolean(device.trusted) : false,
  };
}

function toEvidence(event, summary) {
  return {
    loginResult: event.loginResult,
    priorFailureCount: summary.priorFailureCount,
    priorEventCount: summary.priorEventCount,
    deviceFamiliarity: event.deviceFamiliarity,
    locationFamiliarity: event.locationFamiliarity,
    timeClassification: event.timeClassification,
    identityVerified: Boolean(event.identityVerified),
    mfaUsed: Boolean(event.mfaUsed),
    deviceChanged24h: summary.deviceChanged24h,
    deviceTrusted: summary.deviceTrusted,
    userHistoryCount: summary.userHistoryCount,
    minutesSincePreviousLogin: summary.minutesSincePreviousLogin,
    deviceId: event.deviceId,
    city: event.city,
    country: event.country,
    timestamp: new Date(event.timestamp).toISOString(),
    relatedFailureEventIds: summary.relatedFailureEventIds,
    relatedRecentEventIds: summary.relatedRecentEventIds,
  };
}

/**
 * Loads the contextual evidence for an event from the database. Only events
 * strictly before the target event are considered, so ingestion order and later
 * events can never rewrite an earlier assessment.
 */
async function buildEventContext(event, prisma) {
  const eventTime = new Date(event.timestamp);
  const earliestWindow = new Date(
    eventTime.getTime() - WINDOWS.deviceChangeWindowHours * HOUR,
  );

  const [history, device, userHistoryCount] = await Promise.all([
    prisma.loginEvent.findMany({
      where: {
        userId: event.userId,
        timestamp: { gte: earliestWindow, lt: eventTime },
      },
      orderBy: { timestamp: 'asc' },
      take: 300,
      select: {
        id: true,
        timestamp: true,
        loginResult: true,
        deviceId: true,
      },
    }),
    prisma.device.findUnique({
      where: { deviceId: event.deviceId },
      select: { trusted: true, firstSeenAt: true },
    }),
    prisma.loginEvent.count({
      where: { userId: event.userId, timestamp: { lt: eventTime } },
    }),
  ]);

  const summary = summariseHistory(event, history, device);
  // The count query covers all history, not just the 24h window.
  summary.userHistoryCount = userHistoryCount;
  return toEvidence(event, summary);
}

/**
 * Time-of-day classification used consistently at ingestion and in simulations.
 * The organisation's normal window is 06:00–22:00 UTC. This is deliberately a
 * simple, documented rule rather than a learned baseline.
 */
function classifyLoginTime(timestamp) {
  const hour = new Date(timestamp).getUTCHours();
  return hour < 6 || hour >= 22 ? 'UNUSUAL' : 'NORMAL';
}

function classifyIpLocation(ipAddress) {
  // Documentation-only ranges are reserved for synthetic data. This helper
  // simply gives the UI a stable label; it is not a geolocation service.
  if (/^192\.0\.2\./.test(ipAddress)) return 'TEST-NET-1';
  if (/^198\.51\.100\./.test(ipAddress)) return 'TEST-NET-2';
  if (/^203\.0\.113\./.test(ipAddress)) return 'TEST-NET-3';
  return 'UNKNOWN-RANGE';
}

module.exports = {
  summariseHistory,
  toEvidence,
  buildEventContext,
  classifyLoginTime,
  classifyIpLocation,
  THRESHOLDS,
};
