'use strict';

const { THRESHOLDS } = require('../config/scoringConfig');

/**
 * Advisory recommendation engine. It never performs account actions; it emits
 * proportionate next steps for a human analyst. Recommendations are stored so
 * that analyst decisions can be audited.
 */

function evidencePayload(evaluation, missingEvidence, signalCodes) {
  return {
    score: evaluation.score,
    classification: evaluation.classification,
    signalCodes,
    signals: evaluation.signals
      .filter((signal) => signalCodes.includes(signal.code))
      .map((signal) => ({
        code: signal.code,
        label: signal.label,
        contribution: signal.contribution,
      })),
    missingEvidenceCodes: missingEvidence.map((item) => item.code),
  };
}

function generateRecommendations({ evaluation, missingEvidence = [], userHistoryCount = 0 }) {
  const recs = [];
  const seen = new Set();

  const add = (title, reason, priority, nextStep, signalCodes) => {
    if (seen.has(title)) return;
    seen.add(title);
    recs.push({
      title,
      reason,
      priority,
      nextStep,
      evidenceJson: JSON.stringify(evidencePayload(evaluation, missingEvidence, signalCodes)),
    });
  };

  const unfamiliarDevice = evaluation.evidence.deviceFamiliarity === 'UNFAMILIAR';
  const unfamiliarLocation = evaluation.evidence.locationFamiliarity === 'UNFAMILIAR';
  const highFrequency = evaluation.evidence.priorEventCount >= THRESHOLDS.frequencyCount;
  const historyNote = `The user has ${userHistoryCount} prior authentication event(s) available as baseline.`;

  switch (evaluation.classification) {
    case 'CRITICAL':
      add(
        'Escalate to an authorized administrator',
        `The assessment scored ${evaluation.score}/100 (Critical). The combination of evidence warrants immediate human review by an administrator. ${historyNote}`,
        'CRITICAL',
        'Escalate the case, notify the identity security lead, and preserve the linked authentication evidence.',
        ['FAILED_ATTEMPTS', 'SUCCESS_AFTER_FAILURES', 'DEVICE_FAMILIARITY', 'LOCATION_FAMILIARITY'],
      );
      add(
        'Conduct an incident review',
        'Critical identity risk requires a documented review of the authentication sequence and affected account.',
        'CRITICAL',
        'Open an investigation, review related events, and record an analyst decision with supporting notes.',
        ['SUCCESS_AFTER_FAILURES', 'LOGIN_TIME'],
      );
      add(
        'Consider identity-provider response procedures',
        'If the evidence is corroborated, the identity provider may need a manual session revocation or credential reset. LoginLens does not perform account actions automatically.',
        'CRITICAL',
        'Follow the organisation’s authorized, manual identity-provider runbook; record the action and approval in the case.',
        ['SUCCESS_AFTER_FAILURES', 'DEVICE_FAMILIARITY'],
      );
      break;

    case 'HIGH':
      add(
        'Verify user identity',
        `The assessment scored ${evaluation.score}/100 (High). Independent verification is needed before concluding whether the session is legitimate. ${historyNote}`,
        'HIGH',
        'Contact the user through a trusted channel and confirm the device, location, and login time.',
        ['FAILED_ATTEMPTS', 'SUCCESS_AFTER_FAILURES', 'DEVICE_FAMILIARITY'],
      );
      add(
        'Review related authentication events',
        'The risk depends on surrounding events, not only this single login. The sequence should be reviewed in context.',
        'HIGH',
        'Inspect the preceding failures, device changes, and any activity in the 24 hours around this event.',
        ['FAILED_ATTEMPTS', 'AUTH_FREQUENCY'],
      );
      if (unfamiliarDevice) {
        add(
          'Investigate unfamiliar device',
          'The device has not been observed for this user and its ownership is unconfirmed.',
          'HIGH',
          'Confirm whether the device is managed, newly issued, or personally owned; check endpoint records.',
          ['DEVICE_FAMILIARITY'],
        );
      }
      break;

    case 'MODERATE':
      add(
        'Request additional authentication context',
        `The assessment scored ${evaluation.score}/100 (Moderate). The evidence is suggestive but not conclusive. ${historyNote}`,
        'MEDIUM',
        'Ask the user or service desk to confirm the login context, then update the case notes.',
        ['FAILED_ATTEMPTS', 'SUCCESS_AFTER_FAILURES'],
      );
      add(
        'Review device familiarity',
        unfamiliarDevice
          ? 'The device is unfamiliar and ownership has not been confirmed.'
          : 'Confirm that the device remains associated with the expected user and is still compliant.',
        'MEDIUM',
        'Compare the device record with endpoint management and recent user-reported device changes.',
        ['DEVICE_FAMILIARITY'],
      );
      break;

    default:
      add(
        'Continue normal monitoring',
        `The assessment scored ${evaluation.score}/100 (Low). No disproportionate response is warranted.`,
        'LOW',
        'No immediate action. Retain the event and assessment for trend analysis.',
        ['FAILED_ATTEMPTS', 'DEVICE_FAMILIARITY'],
      );
  }

  if (unfamiliarLocation) {
    add(
      'Validate recent travel or VPN use',
      'The source location is outside the user’s established history. This may be legitimate travel or VPN egress.',
      evaluation.classification === 'LOW' ? 'LOW' : 'HIGH',
      'Check approved travel records and VPN egress logs before drawing a conclusion.',
      ['LOCATION_FAMILIARITY'],
    );
  }

  if (highFrequency) {
    add(
      'Check for automated retries or credential stuffing',
      'Authentication frequency exceeded the expected window. The source may be an automated client or a distributed attempt.',
      evaluation.classification === 'LOW' ? 'LOW' : 'MEDIUM',
      'Inspect source IPs and user agents for retry loops or multiple distinct clients.',
      ['AUTH_FREQUENCY'],
    );
  }

  if (!evaluation.evidence.mfaUsed && evaluation.score >= 50) {
    add(
      'Confirm strong authentication coverage',
      'The session used a single-factor method while other risk signals were present.',
      'MEDIUM',
      'Verify whether the account is enrolled in MFA and whether a step-up challenge is available.',
      ['AUTHENTICATION_STRENGTH'],
    );
  }

  return recs.slice(0, 6);
}

function serialiseRecommendation(rec) {
  return {
    ...rec,
    evidence: safeJson(rec.evidenceJson),
    decidedBy: rec.decidedBy || null,
  };
}

function safeJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

module.exports = { generateRecommendations, serialiseRecommendation, safeJson };
