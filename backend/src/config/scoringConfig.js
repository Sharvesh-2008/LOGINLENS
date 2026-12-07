'use strict';

/**
 * Scoring configuration for the rule-based authentication risk engine.
 *
 * Every assessment stores the version string below. The displayed score can be
 * recomputed exactly from the stored evidence snapshot + this version.
 *
 * Design note on overlap: each evidence dimension contributes at most once.
 * "Unfamiliar device" (+20) and "familiar device" (-10) are the same dimension,
 * so they can never both apply. The composite "suspicious sequence" detection
 * rule deliberately carries no separate weight because its evidence is already
 * represented by the failure, success-after-failure, device and location
 * signals. This prevents duplicate contributions.
 */

const SCORING_VERSION = 'rules-v1.0.0';

const WEIGHTS = Object.freeze({
  failedAttempts: 30,
  successAfterFailures: 20,
  unfamiliarDevice: 20,
  familiarDevice: -10,
  unusualTime: 12,
  unfamiliarLocation: 15,
  unusualFrequency: 10,
  verifiedIdentity: -20,
  strongAuthentication: -8,
});

const THRESHOLDS = Object.freeze({
  failureCount: 3, // failures in the preceding window before "repeated failures" fires
  frequencyCount: 6, // events in the preceding window before "unusual frequency" fires
  lowMax: 24,
  moderateMax: 49,
  highMax: 74,
});

const WINDOWS = Object.freeze({
  failureWindowMinutes: 30,
  frequencyWindowMinutes: 60,
  deviceChangeWindowHours: 24,
});

const RISK_LEVELS = Object.freeze(['LOW', 'MODERATE', 'HIGH', 'CRITICAL']);

module.exports = {
  SCORING_VERSION,
  WEIGHTS,
  THRESHOLDS,
  WINDOWS,
  RISK_LEVELS,
};
