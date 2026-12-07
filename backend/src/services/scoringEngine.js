'use strict';

const {
  SCORING_VERSION,
  WEIGHTS,
  THRESHOLDS,
  WINDOWS,
  RISK_LEVELS,
} = require('../config/scoringConfig');

/**
 * Pure, deterministic rule-based risk engine.
 *
 * Input: a normalised evidence object (the assessment context).
 * Output: score, classification, per-signal contributions and triggered rules.
 *
 * The engine never reads the database, the clock, or synthetic ground-truth
 * labels. This is what makes an assessment reproducible from its stored
 * contextJson and scoring version.
 */

const clamp = (value, min = 0, max = 100) => Math.max(min, Math.min(max, value));

function classifyScore(score) {
  const bounded = clamp(Math.round(score));
  if (bounded <= THRESHOLDS.lowMax) return 'LOW';
  if (bounded <= THRESHOLDS.moderateMax) return 'MODERATE';
  if (bounded <= THRESHOLDS.highMax) return 'HIGH';
  return 'CRITICAL';
}

function toInt(value, fallback = 0) {
  const parsed = Number.parseInt(value, 10);
  return Number.isFinite(parsed) ? parsed : fallback;
}

function toBool(value) {
  if (typeof value === 'boolean') return value;
  if (typeof value === 'string') return value.toLowerCase() === 'true';
  return Boolean(value);
}

function normaliseEvidence(input = {}) {
  return {
    loginResult: input.loginResult === 'FAILURE' ? 'FAILURE' : 'SUCCESS',
    priorFailureCount: Math.max(0, toInt(input.priorFailureCount)),
    priorEventCount: Math.max(0, toInt(input.priorEventCount)),
    deviceFamiliarity: input.deviceFamiliarity === 'UNFAMILIAR' ? 'UNFAMILIAR' : 'FAMILIAR',
    locationFamiliarity:
      input.locationFamiliarity === 'UNFAMILIAR' ? 'UNFAMILIAR' : 'FAMILIAR',
    timeClassification: input.timeClassification === 'UNUSUAL' ? 'UNUSUAL' : 'NORMAL',
    identityVerified: toBool(input.identityVerified),
    mfaUsed: toBool(input.mfaUsed),
    deviceChanged24h: toBool(input.deviceChanged24h),
    deviceTrusted: toBool(input.deviceTrusted),
    userHistoryCount: Math.max(0, toInt(input.userHistoryCount)),
    minutesSincePreviousLogin: Math.max(0, toInt(input.minutesSincePreviousLogin, 1440)),
    deviceId: input.deviceId || null,
    city: input.city || null,
    country: input.country || null,
    timestamp: input.timestamp || null,
    relatedFailureEventIds: Array.isArray(input.relatedFailureEventIds)
      ? input.relatedFailureEventIds.slice(0, 20)
      : [],
    relatedRecentEventIds: Array.isArray(input.relatedRecentEventIds)
      ? input.relatedRecentEventIds.slice(0, 20)
      : [],
  };
}

function makeSignal({ code, label, weight, contribution, present, detail, evidence }) {
  const direction =
    contribution > 0 ? 'POSITIVE' : contribution < 0 ? 'NEGATIVE' : 'NEUTRAL';
  return {
    code,
    label,
    direction,
    weight,
    contribution,
    present: Boolean(present),
    detail,
    evidence: evidence || {},
  };
}

function buildSignals(evidence) {
  const w = WEIGHTS;
  const failures = evidence.priorFailureCount;
  const repeatedFailures = failures >= THRESHOLDS.failureCount;
  const successAfterFailures =
    evidence.loginResult === 'SUCCESS' && failures >= THRESHOLDS.failureCount;
  const unfamiliarDevice = evidence.deviceFamiliarity === 'UNFAMILIAR';
  const unusualTime = evidence.timeClassification === 'UNUSUAL';
  const unfamiliarLocation = evidence.locationFamiliarity === 'UNFAMILIAR';
  const unusualFrequency = evidence.priorEventCount >= THRESHOLDS.frequencyCount;

  return [
    makeSignal({
      code: 'FAILED_ATTEMPTS',
      label: 'Repeated authentication failures',
      weight: w.failedAttempts,
      contribution: repeatedFailures ? w.failedAttempts : 0,
      present: true,
      detail: repeatedFailures
        ? `${failures} failed authentication attempt(s) occurred in the ${WINDOWS.failureWindowMinutes} minutes before this event.`
        : `Only ${failures} failed attempt(s) were observed in the preceding ${WINDOWS.failureWindowMinutes} minutes (threshold: ${THRESHOLDS.failureCount}).`,
      evidence: {
        priorFailureCount: failures,
        windowMinutes: WINDOWS.failureWindowMinutes,
        threshold: THRESHOLDS.failureCount,
        relatedEventIds: evidence.relatedFailureEventIds,
      },
    }),
    makeSignal({
      code: 'SUCCESS_AFTER_FAILURES',
      label: 'Successful login after repeated failures',
      weight: w.successAfterFailures,
      contribution: successAfterFailures ? w.successAfterFailures : 0,
      present: true,
      detail: successAfterFailures
        ? `A successful login followed ${failures} failed attempts. This can indicate a legitimate password recovery or an account-takeover attempt that eventually succeeded.`
        : evidence.loginResult === 'SUCCESS'
          ? 'This successful login was not preceded by a burst of failures.'
          : 'This event is a failed login, so the success-after-failures rule does not apply.',
      evidence: {
        loginResult: evidence.loginResult,
        priorFailureCount: failures,
        relatedEventIds: evidence.relatedFailureEventIds,
      },
    }),
    makeSignal({
      code: 'DEVICE_FAMILIARITY',
      label: unfamiliarDevice ? 'Unfamiliar device' : 'Familiar device',
      weight: unfamiliarDevice ? w.unfamiliarDevice : w.familiarDevice,
      contribution: unfamiliarDevice ? w.unfamiliarDevice : w.familiarDevice,
      present: true,
      detail: unfamiliarDevice
        ? 'The device has not been observed for this user before. Device ownership has not been confirmed.'
        : 'The device is registered to this user and has been observed before, which reduces the assessed risk.',
      evidence: {
        deviceFamiliarity: evidence.deviceFamiliarity,
        deviceId: evidence.deviceId,
        trusted: evidence.deviceTrusted,
      },
    }),
    makeSignal({
      code: 'LOGIN_TIME',
      label: unusualTime ? 'Unusual login time' : 'Typical login time',
      weight: w.unusualTime,
      contribution: unusualTime ? w.unusualTime : 0,
      present: true,
      detail: unusualTime
        ? 'The login occurred outside the organisation’s normal activity window (22:00–06:00 UTC).'
        : 'The login occurred within the normal activity window.',
      evidence: {
        timeClassification: evidence.timeClassification,
        timestamp: evidence.timestamp,
      },
    }),
    makeSignal({
      code: 'LOCATION_FAMILIARITY',
      label: unfamiliarLocation ? 'Unfamiliar location' : 'Familiar location',
      weight: w.unfamiliarLocation,
      contribution: unfamiliarLocation ? w.unfamiliarLocation : 0,
      present: true,
      detail: unfamiliarLocation
        ? `The login originated from ${evidence.city || 'an unknown city'}${evidence.country ? `, ${evidence.country}` : ''}, which is not part of this user’s established location history.`
        : 'The login originated from a location previously associated with this user.',
      evidence: {
        locationFamiliarity: evidence.locationFamiliarity,
        city: evidence.city,
        country: evidence.country,
      },
    }),
    makeSignal({
      code: 'AUTH_FREQUENCY',
      label: 'Unusual authentication frequency',
      weight: w.unusualFrequency,
      contribution: unusualFrequency ? w.unusualFrequency : 0,
      present: true,
      detail: unusualFrequency
        ? `${evidence.priorEventCount} authentication events occurred in the preceding ${WINDOWS.frequencyWindowMinutes} minutes (threshold: ${THRESHOLDS.frequencyCount}).`
        : `${evidence.priorEventCount} authentication event(s) occurred in the preceding ${WINDOWS.frequencyWindowMinutes} minutes, within the expected range.`,
      evidence: {
        priorEventCount: evidence.priorEventCount,
        windowMinutes: WINDOWS.frequencyWindowMinutes,
        threshold: THRESHOLDS.frequencyCount,
        relatedEventIds: evidence.relatedRecentEventIds,
      },
    }),
    makeSignal({
      code: 'IDENTITY_VERIFICATION',
      label: 'Identity verified',
      weight: w.verifiedIdentity,
      contribution: evidence.identityVerified ? w.verifiedIdentity : 0,
      present: evidence.identityVerified,
      detail: evidence.identityVerified
        ? 'The user’s identity was independently verified through a trusted channel, reducing the assessed risk.'
        : 'No independent identity verification is recorded for this event.',
      evidence: { identityVerified: evidence.identityVerified },
    }),
    makeSignal({
      code: 'AUTHENTICATION_STRENGTH',
      label: 'Strong authentication used',
      weight: w.strongAuthentication,
      contribution: evidence.mfaUsed ? w.strongAuthentication : 0,
      present: evidence.mfaUsed,
      detail: evidence.mfaUsed
        ? 'A phishing-resistant or multi-factor authentication method was used, reducing the assessed risk.'
        : 'No strong authentication method is recorded for this event.',
      evidence: { mfaUsed: evidence.mfaUsed },
    }),
  ];
}

function buildTriggeredRules(evidence, signals) {
  const failures = evidence.priorFailureCount;
  const repeatedFailures = failures >= THRESHOLDS.failureCount;
  const isSuccess = evidence.loginResult === 'SUCCESS';
  const unfamiliarDevice = evidence.deviceFamiliarity === 'UNFAMILIAR';
  const unfamiliarLocation = evidence.locationFamiliarity === 'UNFAMILIAR';
  const unusualTime = evidence.timeClassification === 'UNUSUAL';
  const unusualFrequency = evidence.priorEventCount >= THRESHOLDS.frequencyCount;
  const rules = [];

  if (repeatedFailures) {
    rules.push({
      ruleCode: 'R001',
      ruleName: 'Repeated failed login attempts',
      severity: failures >= 8 ? 'HIGH' : failures >= 5 ? 'MEDIUM' : 'LOW',
      description: `${failures} failed attempts were recorded for the same user within ${WINDOWS.failureWindowMinutes} minutes.`,
      evidence: {
        priorFailureCount: failures,
        windowMinutes: WINDOWS.failureWindowMinutes,
        eventIds: evidence.relatedFailureEventIds,
      },
    });
  }

  if (isSuccess && repeatedFailures) {
    rules.push({
      ruleCode: 'R002',
      ruleName: 'Successful login after repeated failures',
      severity: 'HIGH',
      description: `A successful authentication completed after ${failures} failed attempts.`,
      evidence: {
        priorFailureCount: failures,
        eventIds: evidence.relatedFailureEventIds,
      },
    });
  }

  if (unfamiliarDevice) {
    rules.push({
      ruleCode: 'R003',
      ruleName: 'Unfamiliar device',
      severity: 'MEDIUM',
      description: 'The authentication used a device not previously observed for this user.',
      evidence: {
        deviceId: evidence.deviceId,
        deviceTrusted: evidence.deviceTrusted,
      },
    });
  }

  if (unusualTime) {
    rules.push({
      ruleCode: 'R004',
      ruleName: 'Unusual login time',
      severity: 'LOW',
      description: 'The authentication occurred outside the normal activity window.',
      evidence: { timestamp: evidence.timestamp },
    });
  }

  if (unfamiliarLocation) {
    rules.push({
      ruleCode: 'R005',
      ruleName: 'Unfamiliar location',
      severity: 'MEDIUM',
      description: 'The authentication originated from a location outside the user’s established history.',
      evidence: {
        city: evidence.city,
        country: evidence.country,
      },
    });
  }

  if (unusualFrequency) {
    rules.push({
      ruleCode: 'R006',
      ruleName: 'Unusual authentication frequency',
      severity: 'MEDIUM',
      description: `${evidence.priorEventCount} authentication events occurred within ${WINDOWS.frequencyWindowMinutes} minutes.`,
      evidence: {
        priorEventCount: evidence.priorEventCount,
        eventIds: evidence.relatedRecentEventIds,
      },
    });
  }

  // Composite sequence rule. It intentionally has no separate score weight:
  // its evidence is already represented by R001/R002/R003/R005 to avoid
  // double-counting the same observations.
  if (repeatedFailures && isSuccess && (unfamiliarDevice || unfamiliarLocation || evidence.deviceChanged24h)) {
    rules.push({
      ruleCode: 'R007',
      ruleName: 'Suspicious authentication sequence',
      severity: 'HIGH',
      description:
        'A burst of failures was followed by a successful login combined with a device change, unfamiliar location, or both.',
      evidence: {
        priorFailureCount: failures,
        deviceFamiliarity: evidence.deviceFamiliarity,
        locationFamiliarity: evidence.locationFamiliarity,
        deviceChanged24h: evidence.deviceChanged24h,
        eventIds: [
          ...new Set([...evidence.relatedFailureEventIds, ...evidence.relatedRecentEventIds]),
        ],
      },
    });
  }

  if (evidence.identityVerified) {
    rules.push({
      ruleCode: 'R008',
      ruleName: 'Identity independently verified',
      severity: 'INFO',
      description: 'A trusted verification step is recorded for this authentication.',
      evidence: { identityVerified: true },
    });
  }

  if (evidence.mfaUsed) {
    rules.push({
      ruleCode: 'R009',
      ruleName: 'Strong authentication used',
      severity: 'INFO',
      description: 'A multi-factor or phishing-resistant authentication method was used.',
      evidence: { mfaUsed: true },
    });
  }

  if (!unfamiliarDevice) {
    rules.push({
      ruleCode: 'R010',
      ruleName: 'Familiar device observed',
      severity: 'INFO',
      description: 'The device is registered to the user and has been seen before.',
      evidence: { deviceId: evidence.deviceId, deviceFamiliarity: evidence.deviceFamiliarity },
    });
  }

  // Defensive dedupe: rule codes must be unique per event.
  const seen = new Set();
  return rules.filter((rule) => {
    if (seen.has(rule.ruleCode)) return false;
    seen.add(rule.ruleCode);
    return true;
  });
}

function buildSummary(score, classification, signals) {
  const positive = signals.filter((signal) => signal.contribution > 0);
  const negative = signals.filter((signal) => signal.contribution < 0);
  const driverText = positive.length
    ? positive.map((signal) => `${signal.label.toLowerCase()} (+${signal.contribution})`).join(', ')
    : 'no risk-increasing signals';
  const reducerText = negative.length
    ? ` Risk-reducing evidence: ${negative
        .map((signal) => `${signal.label.toLowerCase()} (${signal.contribution})`)
        .join(', ')}.`
    : '';
  return `Risk score ${score}/100 (${classification}) driven by ${driverText}.${reducerText}`;
}

function evaluateRisk(inputEvidence) {
  const evidence = normaliseEvidence(inputEvidence);
  const signals = buildSignals(evidence);
  const rawScore = signals.reduce((total, signal) => total + signal.contribution, 0);
  const score = clamp(rawScore);
  const classification = classifyScore(score);
  const triggeredRules = buildTriggeredRules(evidence, signals);

  return {
    scoringVersion: SCORING_VERSION,
    score,
    rawScore,
    clamped: rawScore !== score,
    classification,
    signals,
    triggeredRules,
    summary: buildSummary(score, classification, signals),
    evidence,
  };
}

function getScoringConfig() {
  return {
    version: SCORING_VERSION,
    weights: WEIGHTS,
    thresholds: THRESHOLDS,
    windows: WINDOWS,
    riskLevels: RISK_LEVELS,
  };
}

module.exports = {
  evaluateRisk,
  classifyScore,
  normaliseEvidence,
  getScoringConfig,
  clamp,
  SCORING_VERSION,
  WEIGHTS,
  THRESHOLDS,
  WINDOWS,
  RISK_LEVELS,
};
