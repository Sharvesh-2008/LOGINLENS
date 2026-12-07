'use strict';

const { THRESHOLDS } = require('../config/scoringConfig');

/**
 * Explanation is generated from stored evidence, never invented. Missing
 * information is explicitly labelled as "not evidence of compromise".
 */

function buildMissingEvidence(evidence, evaluation) {
  const missing = [];
  const riskRelevant = evaluation.score >= 25;

  if (evidence.deviceFamiliarity === 'UNFAMILIAR') {
    missing.push({
      code: 'DEVICE_OWNERSHIP_UNCONFIRMED',
      label: 'Device ownership not confirmed',
      detail:
        'No ownership attestation or trusted-device registration exists for this device. Its use is unexplained, not proven malicious.',
      relevance: 'Would establish whether the device legitimately belongs to the user.',
      isProofOfCompromise: false,
    });
  }

  if (!evidence.identityVerified) {
    missing.push({
      code: 'IDENTITY_NOT_VERIFIED',
      label: 'Identity not independently verified',
      detail:
        'No out-of-band identity verification (helpdesk, manager, hardware key attestation) is recorded for this session.',
      relevance: 'Would confirm that the human authenticating is the account owner.',
      isProofOfCompromise: false,
    });
  }

  if (!evidence.mfaUsed && riskRelevant) {
    missing.push({
      code: 'MFA_NOT_USED',
      label: 'Strong authentication not used',
      detail:
        'The session used a single-factor method. This increases exposure but does not by itself prove account misuse.',
      relevance: 'Would reduce the likelihood of credential-only compromise.',
      isProofOfCompromise: false,
    });
  }

  if (evidence.locationFamiliarity === 'UNFAMILIAR') {
    missing.push({
      code: 'TRAVEL_CONTEXT_MISSING',
      label: 'Travel or VPN context missing',
      detail:
        'No approved travel record, VPN egress record, or ISP explanation is available for the source location.',
      relevance: 'Would distinguish business travel or VPN use from a genuinely foreign session.',
      isProofOfCompromise: false,
    });
  }

  if (evidence.priorFailureCount > 0) {
    missing.push({
      code: 'FAILURE_CAUSE_UNKNOWN',
      label: 'Cause of failed attempts unknown',
      detail:
        'The failures could come from the legitimate user, a password manager, a stale credential, or a third party. The source is not established.',
      relevance: 'Would separate user error from credential guessing.',
      isProofOfCompromise: false,
    });
  }

  if (evidence.priorEventCount >= THRESHOLDS.frequencyCount) {
    missing.push({
      code: 'ACTIVITY_SOURCE_UNKNOWN',
      label: 'Source of high authentication activity unknown',
      detail:
        'It is not established whether the recent activity came from one interactive user, an automated retry loop, or multiple clients.',
      relevance: 'Would identify scripted or distributed authentication attempts.',
      isProofOfCompromise: false,
    });
  }

  if (evidence.userHistoryCount < 5) {
    missing.push({
      code: 'LIMITED_BASELINE',
      label: 'Limited behavioural baseline',
      detail: `Only ${evidence.userHistoryCount} prior authentication event(s) exist for this user. Normal behaviour is therefore weakly established.`,
      relevance: 'A larger history would make device, time and location judgements more reliable.',
      isProofOfCompromise: false,
    });
  }

  if (evidence.deviceFamiliarity === 'UNFAMILIAR' && !evidence.deviceTrusted) {
    missing.push({
      code: 'DEVICE_TRUST_STATE',
      label: 'Device trust state unavailable',
      detail:
        'The device is not marked trusted and no device-integrity or endpoint-management signal is available.',
      relevance: 'Would show whether the endpoint is managed and compliant.',
      isProofOfCompromise: false,
    });
  }

  return missing;
}

function buildLegitimateExplanations(evidence, evaluation) {
  const explanations = [];
  const has = (code) => evaluation.signals.some((s) => s.code === code && s.contribution !== 0);

  if (evidence.priorFailureCount >= THRESHOLDS.failureCount) {
    explanations.push({
      code: 'FORGOTTEN_PASSWORD',
      title: 'Forgotten, mistyped, or stale password',
      detail:
        'Repeated failures are commonly caused by a forgotten password, a mistyped password, or an old credential stored on another device.',
      relatedSignals: ['FAILED_ATTEMPTS'],
      plausibility: 'PLAUSIBLE',
    });
    explanations.push({
      code: 'PASSWORD_MANAGER_RETRY',
      title: 'Password manager or client retry loop',
      detail:
        'Some clients retry authentication automatically after a timeout or stale session, producing bursts of failures.',
      relatedSignals: ['FAILED_ATTEMPTS', 'AUTH_FREQUENCY'],
      plausibility: 'PLAUSIBLE',
    });
  }

  if (has('SUCCESS_AFTER_FAILURES')) {
    explanations.push({
      code: 'EVENTUAL_SUCCESS',
      title: 'User eventually authenticated successfully',
      detail:
        'The successful login may simply be the user recovering access after earlier failed attempts, rather than an attacker succeeding.',
      relatedSignals: ['SUCCESS_AFTER_FAILURES'],
      plausibility: 'PLAUSIBLE',
    });
  }

  if (has('DEVICE_FAMILIARITY') && evidence.deviceFamiliarity === 'UNFAMILIAR') {
    explanations.push({
      code: 'NEW_OR_REPLACEMENT_DEVICE',
      title: 'New, replacement, or re-imaged device',
      detail:
        'A new laptop, phone, browser profile, or operating-system reinstall produces a device identifier the platform has not seen before.',
      relatedSignals: ['DEVICE_FAMILIARITY'],
      plausibility: 'PLAUSIBLE',
    });
    explanations.push({
      code: 'BROWSER_CHANGE',
      title: 'Browser or private-session change',
      detail:
        'Changing browsers, clearing storage, or using a private window can make a legitimate session appear to come from an unfamiliar device.',
      relatedSignals: ['DEVICE_FAMILIARITY'],
      plausibility: 'PLAUSIBLE',
    });
  }

  if (evidence.timeClassification === 'UNUSUAL') {
    explanations.push({
      code: 'TRAVEL_TIMEZONE',
      title: 'Travel or timezone difference',
      detail:
        'The user may be in a different timezone, making a normal local login appear outside the organisation’s activity window.',
      relatedSignals: ['LOGIN_TIME'],
      plausibility: 'PLAUSIBLE',
    });
    explanations.push({
      code: 'SHIFT_WORK',
      title: 'Shift work or approved out-of-hours activity',
      detail:
        'Some roles legitimately work outside standard hours, including on-call, operations, and support staff.',
      relatedSignals: ['LOGIN_TIME'],
      plausibility: 'PLAUSIBLE',
    });
  }

  if (evidence.locationFamiliarity === 'UNFAMILIAR') {
    explanations.push({
      code: 'BUSINESS_TRAVEL',
      title: 'Business or personal travel',
      detail:
        'The user may be travelling and connecting from a location not yet present in their history.',
      relatedSignals: ['LOCATION_FAMILIARITY'],
      plausibility: 'PLAUSIBLE',
    });
    explanations.push({
      code: 'VPN_OR_ISP_EGRESS',
      title: 'VPN egress or ISP reassignment',
      detail:
        'A corporate VPN, commercial VPN, mobile carrier, or ISP route change can present an unexpected source location.',
      relatedSignals: ['LOCATION_FAMILIARITY'],
      plausibility: 'PLAUSIBLE',
    });
  }

  if (evidence.priorEventCount >= THRESHOLDS.frequencyCount) {
    explanations.push({
      code: 'SHARED_OR_AUTOMATED_CLIENT',
      title: 'Shared workstation or automated client',
      detail:
        'A shared device, provisioning script, or monitoring client can generate several authentication events close together.',
      relatedSignals: ['AUTH_FREQUENCY'],
      plausibility: 'PLAUSIBLE',
    });
  }

  // Deduplicate by code while preserving order.
  const seen = new Set();
  return explanations.filter((item) => {
    if (seen.has(item.code)) return false;
    seen.add(item.code);
    return true;
  });
}

function buildExplanation(assessment, event, detections = [], relatedEvents = [], evaluation) {
  const storedContext = JSON.parse(assessment.contextJson);
  const recomputed = evaluation;

  const storedEvidence = assessment.evidence || [];
  const evidenceIntegrity = storedEvidence.every((row) => {
    const fresh = recomputed.signals.find((signal) => signal.code === row.code);
    return fresh && fresh.contribution === row.contribution && fresh.weight === row.weight;
  });

  const reproducible =
    recomputed.score === assessment.score &&
    recomputed.classification === assessment.classification &&
    evidenceIntegrity;

  const positiveEvidence = recomputed.signals
    .filter((signal) => signal.contribution > 0)
    .sort((a, b) => b.contribution - a.contribution)
    .map((signal) => ({
      code: signal.code,
      label: signal.label,
      contribution: signal.contribution,
      weight: signal.weight,
      detail: signal.detail,
      evidence: signal.evidence,
    }));

  const negativeEvidence = recomputed.signals
    .filter((signal) => signal.contribution < 0)
    .sort((a, b) => a.contribution - b.contribution)
    .map((signal) => ({
      code: signal.code,
      label: signal.label,
      contribution: signal.contribution,
      weight: signal.weight,
      detail: signal.detail,
      evidence: signal.evidence,
    }));

  const neutralSignals = recomputed.signals
    .filter((signal) => signal.contribution === 0)
    .map((signal) => ({
      code: signal.code,
      label: signal.label,
      detail: signal.detail,
      evidence: signal.evidence,
    }));

  return {
    assessmentId: assessment.id,
    eventId: event.eventId,
    eventDbId: event.id,
    userId: event.userId,
    username: event.username,
    timestamp: event.timestamp,
    assessmentTimestamp: assessment.createdAt,
    scoringVersion: assessment.scoringVersion,
    score: assessment.score,
    classification: assessment.classification,
    rawScore: recomputed.rawScore,
    clamped: recomputed.clamped,
    summary: assessment.summary,
    reproducible,
    recomputedScore: recomputed.score,
    recomputedClassification: recomputed.classification,
    evidenceIntegrity,
    positiveEvidence,
    negativeEvidence,
    neutralSignals,
    missingEvidence: buildMissingEvidence(recomputed.evidence, recomputed),
    legitimateExplanations: buildLegitimateExplanations(recomputed.evidence, recomputed),
    triggeredRules: detections.map((detection) => ({
      id: detection.id,
      ruleCode: detection.ruleCode,
      ruleName: detection.ruleName,
      severity: detection.severity,
      description: detection.description,
      evidence: safeJson(detection.evidenceJson),
    })),
    relatedEvents: relatedEvents.map((related) => ({
      id: related.id,
      eventId: related.eventId,
      timestamp: related.timestamp,
      loginResult: related.loginResult,
      deviceFamiliarity: related.deviceFamiliarity,
      locationFamiliarity: related.locationFamiliarity,
      city: related.city,
      country: related.country,
      ipAddress: related.ipAddress,
      score: related.riskAssessment ? related.riskAssessment.score : null,
      classification: related.riskAssessment ? related.riskAssessment.classification : null,
    })),
    context: storedContext,
    disclaimer:
      'Risk scores are heuristic indicators, not measured probabilities of compromise. Missing evidence is not proof of malicious activity.',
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
  buildExplanation,
  buildMissingEvidence,
  buildLegitimateExplanations,
  safeJson,
};
