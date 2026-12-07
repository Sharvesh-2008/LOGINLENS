'use strict';

const { buildMissingEvidence, buildLegitimateExplanations, buildExplanation, safeJson } = require('../src/services/explanationService');
const { evaluateRisk } = require('../src/services/scoringEngine');

describe('Explanation Service', () => {
  const baseEvidence = {
    loginResult: 'SUCCESS',
    priorFailureCount: 0,
    priorEventCount: 0,
    deviceFamiliarity: 'FAMILIAR',
    locationFamiliarity: 'FAMILIAR',
    timeClassification: 'NORMAL',
    identityVerified: false,
    mfaUsed: false,
    deviceChanged24h: false,
    deviceTrusted: true,
    userHistoryCount: 100,
    minutesSincePreviousLogin: 60,
    deviceId: 'device-123',
    city: 'London',
    country: 'United Kingdom',
  };

  const mockAssessment = {
    id: 'asm_test',
    eventId: 'evt_test',
    score: 45,
    classification: 'MODERATE',
    scoringVersion: 'rules-v1.0.0',
    summary: 'Test assessment',
    contextJson: JSON.stringify(baseEvidence),
    evidence: [],
    createdAt: new Date().toISOString(),
  };

  const mockEvent = {
    id: 'evt_test',
    eventId: 'EVT-TEST-001',
    userId: 'usr_test',
    username: 'test.user',
    timestamp: new Date().toISOString(),
    ipAddress: '192.0.2.1',
    deviceId: 'device-123',
    deviceFamiliarity: 'FAMILIAR',
    city: 'London',
    country: 'United Kingdom',
    locationFamiliarity: 'FAMILIAR',
    authMethod: 'PASSWORD',
    loginResult: 'SUCCESS',
    eventSource: 'WEB_APP',
    identityVerified: false,
    mfaUsed: false,
    timeClassification: 'NORMAL',
  };

  describe('buildMissingEvidence', () => {
    test('returns LIMITED_BASELINE for low-risk benign event with low history', () => {
      const evidence = { ...baseEvidence, userHistoryCount: 3 };
      const evaluation = evaluateRisk(evidence);
      
      const missing = buildMissingEvidence(evidence, evaluation);
      expect(missing.length).toBeGreaterThanOrEqual(1);
      const baselineMissing = missing.find(m => m.code === 'LIMITED_BASELINE');
      expect(baselineMissing).toBeDefined();
    });

    test('includes DEVICE_OWNERSHIP_UNCONFIRMED for unfamiliar device', () => {
      const evidence = { ...baseEvidence, deviceFamiliarity: 'UNFAMILIAR' };
      const evaluation = evaluateRisk(evidence);
      
      const missing = buildMissingEvidence(evidence, evaluation);
      const deviceMissing = missing.find(m => m.code === 'DEVICE_OWNERSHIP_UNCONFIRMED');
      expect(deviceMissing).toBeDefined();
      expect(deviceMissing.isProofOfCompromise).toBe(false);
    });

    test('includes IDENTITY_NOT_VERIFIED when not verified', () => {
      const evidence = { ...baseEvidence, identityVerified: false };
      const evaluation = evaluateRisk(evidence);
      
      const missing = buildMissingEvidence(evidence, evaluation);
      const identityMissing = missing.find(m => m.code === 'IDENTITY_NOT_VERIFIED');
      expect(identityMissing).toBeDefined();
      expect(identityMissing.isProofOfCompromise).toBe(false);
    });

    test('includes MFA_NOT_USED for risk-relevant events without MFA', () => {
      const evidence = { ...baseEvidence, priorFailureCount: 5, mfaUsed: false };
      const evaluation = evaluateRisk(evidence);
      
      const missing = buildMissingEvidence(evidence, evaluation);
      const mfaMissing = missing.find(m => m.code === 'MFA_NOT_USED');
      expect(mfaMissing).toBeDefined();
      expect(mfaMissing.isProofOfCompromise).toBe(false);
    });

    test('includes TRAVEL_CONTEXT_MISSING for unfamiliar location', () => {
      const evidence = { ...baseEvidence, locationFamiliarity: 'UNFAMILIAR' };
      const evaluation = evaluateRisk(evidence);
      
      const missing = buildMissingEvidence(evidence, evaluation);
      const travelMissing = missing.find(m => m.code === 'TRAVEL_CONTEXT_MISSING');
      expect(travelMissing).toBeDefined();
      expect(travelMissing.isProofOfCompromise).toBe(false);
    });

    test('includes FAILURE_CAUSE_UNKNOWN when prior failures exist', () => {
      const evidence = { ...baseEvidence, priorFailureCount: 3 };
      const evaluation = evaluateRisk(evidence);
      
      const missing = buildMissingEvidence(evidence, evaluation);
      const failureMissing = missing.find(m => m.code === 'FAILURE_CAUSE_UNKNOWN');
      expect(failureMissing).toBeDefined();
      expect(failureMissing.isProofOfCompromise).toBe(false);
    });

    test('includes ACTIVITY_SOURCE_UNKNOWN for high frequency', () => {
      const evidence = { ...baseEvidence, priorEventCount: 10 };
      const evaluation = evaluateRisk(evidence);
      
      const missing = buildMissingEvidence(evidence, evaluation);
      const activityMissing = missing.find(m => m.code === 'ACTIVITY_SOURCE_UNKNOWN');
      expect(activityMissing).toBeDefined();
      expect(activityMissing.isProofOfCompromise).toBe(false);
    });

    test('includes LIMITED_BASELINE for low user history', () => {
      const evidence = { ...baseEvidence, userHistoryCount: 3 };
      const evaluation = evaluateRisk(evidence);
      
      const missing = buildMissingEvidence(evidence, evaluation);
      const baselineMissing = missing.find(m => m.code === 'LIMITED_BASELINE');
      expect(baselineMissing).toBeDefined();
      expect(baselineMissing.isProofOfCompromise).toBe(false);
    });

    test('includes DEVICE_TRUST_STATE for untrusted unfamiliar device', () => {
      const evidence = { ...baseEvidence, deviceFamiliarity: 'UNFAMILIAR', deviceTrusted: false };
      const evaluation = evaluateRisk(evidence);
      
      const missing = buildMissingEvidence(evidence, evaluation);
      const trustMissing = missing.find(m => m.code === 'DEVICE_TRUST_STATE');
      expect(trustMissing).toBeDefined();
      expect(trustMissing.isProofOfCompromise).toBe(false);
    });

    test('all missing evidence items marked as not proof of compromise', () => {
      const evidence = { 
        ...baseEvidence, 
        deviceFamiliarity: 'UNFAMILIAR',
        locationFamiliarity: 'UNFAMILIAR',
        priorFailureCount: 5,
        userHistoryCount: 3,
      };
      const evaluation = evaluateRisk(evidence);
      
      const missing = buildMissingEvidence(evidence, evaluation);
      for (const item of missing) {
        expect(item.isProofOfCompromise).toBe(false);
      }
    });
  });

  describe('buildLegitimateExplanations', () => {
    test('includes FORGOTTEN_PASSWORD for repeated failures', () => {
      const evidence = { ...baseEvidence, priorFailureCount: 5 };
      const evaluation = evaluateRisk(evidence);
      
      const explanations = buildLegitimateExplanations(evidence, evaluation);
      const forgotten = explanations.find(e => e.code === 'FORGOTTEN_PASSWORD');
      expect(forgotten).toBeDefined();
      expect(forgotten.plausibility).toBe('PLAUSIBLE');
    });

    test('includes PASSWORD_MANAGER_RETRY for repeated failures', () => {
      const evidence = { ...baseEvidence, priorFailureCount: 5 };
      const evaluation = evaluateRisk(evidence);
      
      const explanations = buildLegitimateExplanations(evidence, evaluation);
      const retry = explanations.find(e => e.code === 'PASSWORD_MANAGER_RETRY');
      expect(retry).toBeDefined();
    });

    test('includes EVENTUAL_SUCCESS for success after failures', () => {
      const evidence = { ...baseEvidence, loginResult: 'SUCCESS', priorFailureCount: 5 };
      const evaluation = evaluateRisk(evidence);
      
      const explanations = buildLegitimateExplanations(evidence, evaluation);
      const success = explanations.find(e => e.code === 'EVENTUAL_SUCCESS');
      expect(success).toBeDefined();
    });

    test('includes NEW_OR_REPLACEMENT_DEVICE for unfamiliar device', () => {
      const evidence = { ...baseEvidence, deviceFamiliarity: 'UNFAMILIAR' };
      const evaluation = evaluateRisk(evidence);
      
      const explanations = buildLegitimateExplanations(evidence, evaluation);
      const newDevice = explanations.find(e => e.code === 'NEW_OR_REPLACEMENT_DEVICE');
      expect(newDevice).toBeDefined();
    });

    test('includes BROWSER_CHANGE for unfamiliar device', () => {
      const evidence = { ...baseEvidence, deviceFamiliarity: 'UNFAMILIAR' };
      const evaluation = evaluateRisk(evidence);
      
      const explanations = buildLegitimateExplanations(evidence, evaluation);
      const browser = explanations.find(e => e.code === 'BROWSER_CHANGE');
      expect(browser).toBeDefined();
    });

    test('includes TRAVEL_TIMEZONE for unusual time', () => {
      const evidence = { ...baseEvidence, timeClassification: 'UNUSUAL' };
      const evaluation = evaluateRisk(evidence);
      
      const explanations = buildLegitimateExplanations(evidence, evaluation);
      const travel = explanations.find(e => e.code === 'TRAVEL_TIMEZONE');
      expect(travel).toBeDefined();
    });

    test('includes SHIFT_WORK for unusual time', () => {
      const evidence = { ...baseEvidence, timeClassification: 'UNUSUAL' };
      const evaluation = evaluateRisk(evidence);
      
      const explanations = buildLegitimateExplanations(evidence, evaluation);
      const shift = explanations.find(e => e.code === 'SHIFT_WORK');
      expect(shift).toBeDefined();
    });

    test('includes BUSINESS_TRAVEL for unfamiliar location', () => {
      const evidence = { ...baseEvidence, locationFamiliarity: 'UNFAMILIAR' };
      const evaluation = evaluateRisk(evidence);
      
      const explanations = buildLegitimateExplanations(evidence, evaluation);
      const travel = explanations.find(e => e.code === 'BUSINESS_TRAVEL');
      expect(travel).toBeDefined();
    });

    test('includes VPN_OR_ISP_EGRESS for unfamiliar location', () => {
      const evidence = { ...baseEvidence, locationFamiliarity: 'UNFAMILIAR' };
      const evaluation = evaluateRisk(evidence);
      
      const explanations = buildLegitimateExplanations(evidence, evaluation);
      const vpn = explanations.find(e => e.code === 'VPN_OR_ISP_EGRESS');
      expect(vpn).toBeDefined();
    });

    test('includes SHARED_OR_AUTOMATED_CLIENT for high frequency', () => {
      const evidence = { ...baseEvidence, priorEventCount: 10 };
      const evaluation = evaluateRisk(evidence);
      
      const explanations = buildLegitimateExplanations(evidence, evaluation);
      const shared = explanations.find(e => e.code === 'SHARED_OR_AUTOMATED_CLIENT');
      expect(shared).toBeDefined();
    });

    test('deduplicates by code', () => {
      const evidence = { 
        ...baseEvidence, 
        priorFailureCount: 5,
        deviceFamiliarity: 'UNFAMILIAR',
      };
      const evaluation = evaluateRisk(evidence);
      
      const explanations = buildLegitimateExplanations(evidence, evaluation);
      const codes = explanations.map(e => e.code);
      const uniqueCodes = new Set(codes);
      expect(codes.length).toBe(uniqueCodes.size);
    });

    test('each explanation has required fields', () => {
      const evidence = { ...baseEvidence, priorFailureCount: 5 };
      const evaluation = evaluateRisk(evidence);
      
      const explanations = buildLegitimateExplanations(evidence, evaluation);
      for (const exp of explanations) {
        expect(exp).toHaveProperty('code');
        expect(exp).toHaveProperty('title');
        expect(exp).toHaveProperty('detail');
        expect(exp).toHaveProperty('relatedSignals');
        expect(exp).toHaveProperty('plausibility');
        expect(['PLAUSIBLE', 'POSSIBLE', 'UNLIKELY']).toContain(exp.plausibility);
      }
    });
  });

  describe('buildExplanation', () => {
    test('returns complete explanation object', () => {
      const evidence = { 
        ...baseEvidence, 
        priorFailureCount: 5,
        deviceFamiliarity: 'UNFAMILIAR',
      };
      const evaluation = evaluateRisk(evidence);
      
      const explanation = buildExplanation(mockAssessment, mockEvent, [], [], evaluation);
      
      expect(explanation).toHaveProperty('assessmentId');
      expect(explanation).toHaveProperty('eventId');
      expect(explanation).toHaveProperty('username');
      expect(explanation).toHaveProperty('score');
      expect(explanation).toHaveProperty('classification');
      expect(explanation).toHaveProperty('positiveEvidence');
      expect(explanation).toHaveProperty('negativeEvidence');
      expect(explanation).toHaveProperty('neutralSignals');
      expect(explanation).toHaveProperty('missingEvidence');
      expect(explanation).toHaveProperty('legitimateExplanations');
      expect(explanation).toHaveProperty('triggeredRules');
      expect(explanation).toHaveProperty('relatedEvents');
      expect(explanation).toHaveProperty('context');
      expect(explanation).toHaveProperty('disclaimer');
    });

    test('verifies reproducibility', () => {
      const evidence = { ...baseEvidence, priorFailureCount: 3 };
      const evaluation = evaluateRisk(evidence);
      
      // Create assessment with matching context
      const assessment = { ...mockAssessment, contextJson: JSON.stringify(evidence), score: evaluation.score, classification: evaluation.classification };
      
      const explanation = buildExplanation(assessment, mockEvent, [], [], evaluation);
      
      expect(explanation.reproducible).toBe(true);
      expect(explanation.evidenceIntegrity).toBe(true);
    });

    test('detects non-reproducible assessment', () => {
      const evidence = { ...baseEvidence, priorFailureCount: 3 };
      const evaluation = evaluateRisk(evidence);
      
      // Assessment with different score
      const assessment = { ...mockAssessment, contextJson: JSON.stringify(evidence), score: 99, classification: 'CRITICAL' };
      
      const explanation = buildExplanation(assessment, mockEvent, [], [], evaluation);
      
      expect(explanation.reproducible).toBe(false);
    });

    test('positive evidence sorted by contribution descending', () => {
      const evidence = { 
        ...baseEvidence, 
        priorFailureCount: 5,
        deviceFamiliarity: 'UNFAMILIAR',
        locationFamiliarity: 'UNFAMILIAR',
      };
      const evaluation = evaluateRisk(evidence);
      
      const explanation = buildExplanation(mockAssessment, mockEvent, [], [], evaluation);
      
      for (let i = 1; i < explanation.positiveEvidence.length; i++) {
        expect(explanation.positiveEvidence[i-1].contribution).toBeGreaterThanOrEqual(
          explanation.positiveEvidence[i].contribution
        );
      }
    });

    test('negative evidence sorted by contribution ascending', () => {
      const evidence = { 
        ...baseEvidence, 
        identityVerified: true,
        mfaUsed: true,
        deviceFamiliarity: 'FAMILIAR',
        deviceTrusted: true,
      };
      const evaluation = evaluateRisk(evidence);
      
      const explanation = buildExplanation(mockAssessment, mockEvent, [], [], evaluation);
      
      for (let i = 1; i < explanation.negativeEvidence.length; i++) {
        expect(explanation.negativeEvidence[i-1].contribution).toBeLessThanOrEqual(
          explanation.negativeEvidence[i].contribution
        );
      }
    });

    test('includes disclaimer', () => {
      const evaluation = evaluateRisk(baseEvidence);
      const explanation = buildExplanation(mockAssessment, mockEvent, [], [], evaluation);
      
      expect(explanation.disclaimer).toContain('not measured probabilities');
      expect(explanation.disclaimer).toContain('not proof of malicious activity');
    });
  });

  describe('safeJson', () => {
    test('parses valid JSON', () => {
      expect(safeJson('{"a": 1}')).toEqual({ a: 1 });
    });

    test('returns null for invalid JSON', () => {
      expect(safeJson('invalid')).toBeNull();
    });

    test('returns null for null input', () => {
      expect(safeJson(null)).toBeNull();
    });
  });
});