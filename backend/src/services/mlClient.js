'use strict';

const env = require('../config/env');

/**
 * Thin client for the optional Python anomaly-detection service. All failures
 * are swallowed: the explainable rule engine must keep working without ML.
 */
async function callMl(path, body) {
  if (!env.mlEnabled) return null;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), env.mlTimeoutMs);
  try {
    const response = await fetch(`${env.mlServiceUrl}${path}`, {
      method: body ? 'POST' : 'GET',
      headers: { 'Content-Type': 'application/json' },
      body: body ? JSON.stringify(body) : undefined,
      signal: controller.signal,
    });
    if (!response.ok) return null;
    return await response.json();
  } catch {
    return null;
  } finally {
    clearTimeout(timeout);
  }
}

function toFeatures(context) {
  return {
    failed_login_count: Number(context.priorFailureCount || 0),
    success_after_failures:
      context.loginResult === 'SUCCESS' && Number(context.priorFailureCount || 0) >= 3 ? 1 : 0,
    device_unfamiliar: context.deviceFamiliarity === 'UNFAMILIAR' ? 1 : 0,
    unusual_hour: context.timeClassification === 'UNUSUAL' ? 1 : 0,
    location_unfamiliar: context.locationFamiliarity === 'UNFAMILIAR' ? 1 : 0,
    login_frequency_1h: Number(context.priorEventCount || 0),
    time_since_previous_login_minutes: Number(context.minutesSincePreviousLogin || 1440),
    user_history_count: Number(context.userHistoryCount || 0),
    login_result_success: context.loginResult === 'SUCCESS' ? 1 : 0,
  };
}

async function scoreWithMl(context) {
  if (!env.mlEnabled) return null;
  const result = await callMl('/predict', { features: toFeatures(context) });
  if (!result) return null;
  return {
    anomalyScore: result.anomaly_score,
    isAnomaly: result.is_anomaly,
    modelVersion: result.model_version,
  };
}

async function getMlHealth() {
  const result = await callMl('/health');
  if (!result) return { available: false, enabled: env.mlEnabled, url: env.mlServiceUrl };
  return { available: true, enabled: env.mlEnabled, url: env.mlServiceUrl, ...result };
}

async function getMlInfo() {
  return callMl('/model-info');
}

module.exports = { scoreWithMl, getMlHealth, getMlInfo, toFeatures };
