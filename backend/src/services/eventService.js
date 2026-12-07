'use strict';

const { logAudit } = require('./auditService');
const { AppError } = require('../utils/errors');

const EVENT_SOURCES = ['WEB_APP', 'VPN', 'API', 'MOBILE'];
const AUTH_METHODS = ['PASSWORD', 'PASSWORD_TOTP', 'WEBAUTHN', 'SSO'];
const LOGIN_RESULTS = ['SUCCESS', 'FAILURE'];
const FAMILIARITY = ['FAMILIAR', 'UNFAMILIAR'];

/**
 * Event ingestion is the only write path for authentication records. Events are
 * immutable after creation: there is deliberately no update or delete service.
 */
async function ingestEvent(prisma, payload, actor, ipAddress) {
  const timestamp = payload.timestamp ? new Date(payload.timestamp) : new Date();
  if (Number.isNaN(timestamp.getTime())) {
    throw new AppError('Invalid timestamp.', 400, 'VALIDATION_ERROR');
  }
  if (timestamp.getTime() > Date.now() + 5 * 60 * 1000) {
    throw new AppError(
      'The event timestamp cannot be more than five minutes in the future.',
      400,
      'VALIDATION_ERROR',
    );
  }

  const user = payload.userId
    ? await prisma.user.findUnique({ where: { id: payload.userId } })
    : await prisma.user.findUnique({ where: { username: payload.username } });
  if (!user) {
    throw new AppError('Unknown user.', 400, 'UNKNOWN_USER');
  }

  const deviceId = String(payload.deviceId || '').trim();
  if (!deviceId) {
    throw new AppError('deviceId is required.', 400, 'VALIDATION_ERROR');
  }

  let device = await prisma.device.findUnique({ where: { deviceId } });
  const devicePreviouslySeen = Boolean(
    device &&
      (await prisma.loginEvent.count({
        where: { deviceId, userId: user.id, timestamp: { lt: timestamp } },
      })) > 0,
  );

  if (!device) {
    device = await prisma.device.create({
      data: {
        deviceId,
        userId: user.id,
        os: payload.os || 'Unknown',
        browser: payload.browser || 'Unknown',
        firstSeenAt: timestamp,
        trusted: false,
      },
    });
  }

  const priorAtLocation = await prisma.loginEvent.count({
    where: {
      userId: user.id,
      city: payload.city || user.homeCity,
      country: payload.country || user.homeCountry,
      timestamp: { lt: timestamp },
    },
  });

  const deviceFamiliarity =
    payload.deviceFamiliarity && FAMILIARITY.includes(payload.deviceFamiliarity)
      ? payload.deviceFamiliarity
      : devicePreviouslySeen
        ? 'FAMILIAR'
        : 'UNFAMILIAR';

  const locationFamiliarity =
    payload.locationFamiliarity && FAMILIARITY.includes(payload.locationFamiliarity)
      ? payload.locationFamiliarity
      : priorAtLocation > 0 ||
          (payload.city || user.homeCity) === user.homeCity
        ? 'FAMILIAR'
        : 'UNFAMILIAR';

  const authMethod = AUTH_METHODS.includes(payload.authMethod)
    ? payload.authMethod
    : 'PASSWORD';
  const loginResult = LOGIN_RESULTS.includes(payload.loginResult)
    ? payload.loginResult
    : 'SUCCESS';
  const eventSource = EVENT_SOURCES.includes(payload.eventSource)
    ? payload.eventSource
    : 'WEB_APP';

  const timeClassification = payload.timeClassification || classifyTime(timestamp);
  const mfaUsed =
    typeof payload.mfaUsed === 'boolean'
      ? payload.mfaUsed
      : authMethod !== 'PASSWORD';

  const eventId =
    payload.eventId ||
    `EVT-${timestamp.getUTCFullYear()}-${Date.now().toString(36).toUpperCase()}-${Math.random()
      .toString(36)
      .slice(2, 6)
      .toUpperCase()}`;

  const event = await prisma.loginEvent.create({
    data: {
      eventId,
      userId: user.id,
      username: user.username,
      timestamp,
      ipAddress: payload.ipAddress,
      deviceId,
      deviceFamiliarity,
      city: payload.city || user.homeCity,
      country: payload.country || user.homeCountry,
      locationFamiliarity,
      authMethod,
      loginResult,
      eventSource,
      identityVerified: Boolean(payload.identityVerified),
      mfaUsed,
      timeClassification,
      scenario: payload.scenario || 'MANUAL_INGESTION',
      groundTruthLabel: payload.groundTruthLabel || null,
      ingestedAt: new Date(),
    },
  });

  const { buildEventContext } = require('./contextService');
  const context = await buildEventContext(event, prisma);
  const { evaluateRisk } = require('./scoringEngine');
  const evaluation = evaluateRisk(context);

  const assessment = await prisma.$transaction((tx) =>
    require('./riskService').persistAssessment(tx, event, evaluation, context),
  );

  // Optional enrichment, never on the critical path for correctness.
  if (require('../config/env').mlEnabled) {
    const { enrichWithMl } = require('./riskService');
    enrichWithMl(prisma, assessment, context).catch(() => {});
  }

  await logAudit(prisma, {
    actorId: actor ? actor.id : null,
    action: 'EVENT_INGESTED',
    entityType: 'LoginEvent',
    entityId: event.id,
    details: {
      eventId: event.eventId,
      userId: user.id,
      username: user.username,
      loginResult: event.loginResult,
      score: evaluation.score,
      classification: evaluation.classification,
    },
    ipAddress,
  });

  return { event, assessment, evaluation };
}

function classifyTime(timestamp) {
  const hour = new Date(timestamp).getUTCHours();
  return hour < 6 || hour >= 22 ? 'UNUSUAL' : 'NORMAL';
}

module.exports = { ingestEvent, EVENT_SOURCES, AUTH_METHODS, LOGIN_RESULTS, FAMILIARITY };
