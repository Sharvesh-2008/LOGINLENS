'use strict';

const { evaluateRisk, classifyScore, normaliseEvidence, SCORING_VERSION, WEIGHTS, THRESHOLDS, WINDOWS, RISK_LEVELS } = require('../src/services/scoringEngine');

describe('Scoring Engine', () => {
  describe('classifyScore', () => {
    test('classifies LOW correctly', () => {
      expect(classifyScore(0)).toBe('LOW');
      expect(classifyScore(10)).toBe('LOW');
      expect(classifyScore(24)).toBe('LOW');
    });

    test('classifies MODERATE correctly', () => {
      expect(classifyScore(25)).toBe('MODERATE');
      expect(classifyScore(35)).toBe('MODERATE');
      expect(classifyScore(49)).toBe('MODERATE');
    });

    test('classifies HIGH correctly', () => {
      expect(classifyScore(50)).toBe('HIGH');
      expect(classifyScore(60)).toBe('HIGH');
      expect(classifyScore(74)).toBe('HIGH');
    });

    test('classifies CRITICAL correctly', () => {
      expect(classifyScore(75)).toBe('CRITICAL');
      expect(classifyScore(90)).toBe('CRITICAL');
      expect(classifyScore(100)).toBe('CRITICAL');
    });

    test('clamps negative scores to LOW', () => {
      expect(classifyScore(-10)).toBe('LOW');
    });

    test('clamps scores above 100 to CRITICAL', () => {
      expect(classifyScore(150)).toBe('CRITICAL');
    });
  });

  describe('normaliseEvidence', () => {
    test('normalises boolean fields', () => {
      const input = {
        loginResult: 'SUCCESS',
        deviceFamiliarity: 'UNFAMILIAR',
        locationFamiliarity: 'FAMILIAR',
        timeClassification: 'UNUSUAL',
        identityVerified: 'true',
        mfaUsed: 'false',
        deviceChanged24h: 'true',
        deviceTrusted: 'false',
      };
      const result = normaliseEvidence(input);
      
      expect(result.loginResult).toBe('SUCCESS');
      expect(result.deviceFamiliarity).toBe('UNFAMILIAR');
      expect(result.locationFamiliarity).toBe('FAMILIAR');
      expect(result.timeClassification).toBe('UNUSUAL');
      expect(result.identityVerified).toBe(true);
      expect(result.mfaUsed).toBe(false);
      expect(result.deviceChanged24h).toBe(true);
      expect(result.deviceTrusted).toBe(false);
    });

    test('defaults missing values', () => {
      const result = normaliseEvidence({});
      
      expect(result.loginResult).toBe('SUCCESS');
      expect(result.deviceFamiliarity).toBe('FAMILIAR');
      expect(result.locationFamiliarity).toBe('FAMILIAR');
      expect(result.timeClassification).toBe('NORMAL');
      expect(result.identityVerified).toBe(false);
      expect(result.mfaUsed).toBe(false);
      expect(result.deviceChanged24h).toBe(false);
      expect(result.deviceTrusted).toBe(false);
      expect(result.priorFailureCount).toBe(0);
      expect(result.priorEventCount).toBe(0);
      expect(result.userHistoryCount).toBe(0);
      expect(result.minutesSincePreviousLogin).toBe(1440);
    });

    test('parses numeric fields', () => {
      const input = {
        priorFailureCount: '5',
        priorEventCount: '10',
        userHistoryCount: '100',
        minutesSincePreviousLogin: '30',
      };
      const result = normaliseEvidence(input);
      
      expect(result.priorFailureCount).toBe(5);
      expect(result.priorEventCount).toBe(10);
      expect(result.userHistoryCount).toBe(100);
      expect(result.minutesSincePreviousLogin).toBe(30);
    });

    test('handles invalid numeric values', () => {
      const input = {
        priorFailureCount: 'invalid',
        priorEventCount: null,
      };
      const result = normaliseEvidence(input);
      
      expect(result.priorFailureCount).toBe(0);
      expect(result.priorEventCount).toBe(0);
    });
  });

  describe('evaluateRisk', () => {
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
    };

    test('returns LOW for benign event', () => {
      const result = evaluateRisk(baseEvidence);
      
      expect(result.score).toBeLessThanOrEqual(THRESHOLDS.lowMax);
      expect(result.classification).toBe('LOW');
      expect(result.scoringVersion).toBe(SCORING_VERSION);
      expect(result.signals).toBeDefined();
      expect(result.triggeredRules).toBeDefined();
      expect(result.summary).toBeDefined();
    });

    test('adds repeated failures weight', () => {
      const evidence = { ...baseEvidence, priorFailureCount: 5 };
      const result = evaluateRisk(evidence);
      
      const failureSignal = result.signals.find(s => s.code === 'FAILED_ATTEMPTS');
      expect(failureSignal.contribution).toBe(WEIGHTS.failedAttempts);
      expect(failureSignal.present).toBe(true);
    });

    test('adds success after failures weight', () => {
      const evidence = { ...baseEvidence, loginResult: 'SUCCESS', priorFailureCount: 5 };
      const result = evaluateRisk(evidence);
      
      const signal = result.signals.find(s => s.code === 'SUCCESS_AFTER_FAILURES');
      expect(signal.contribution).toBe(WEIGHTS.successAfterFailures);
    });

    test('adds unfamiliar device weight', () => {
      const evidence = { ...baseEvidence, deviceFamiliarity: 'UNFAMILIAR' };
      const result = evaluateRisk(evidence);
      
      const signal = result.signals.find(s => s.code === 'DEVICE_FAMILIARITY');
      expect(signal.contribution).toBe(WEIGHTS.unfamiliarDevice);
    });

    test('adds familiar device negative weight', () => {
      const evidence = { ...baseEvidence, deviceFamiliarity: 'FAMILIAR', deviceTrusted: true };
      const result = evaluateRisk(evidence);
      
      const signal = result.signals.find(s => s.code === 'DEVICE_FAMILIARITY');
      expect(signal.contribution).toBe(WEIGHTS.familiarDevice);
    });

    test('adds unusual time weight', () => {
      const evidence = { ...baseEvidence, timeClassification: 'UNUSUAL' };
      const result = evaluateRisk(evidence);
      
      const signal = result.signals.find(s => s.code === 'LOGIN_TIME');
      expect(signal.contribution).toBe(WEIGHTS.unusualTime);
    });

    test('adds unfamiliar location weight', () => {
      const evidence = { ...baseEvidence, locationFamiliarity: 'UNFAMILIAR' };
      const result = evaluateRisk(evidence);
      
      const signal = result.signals.find(s => s.code === 'LOCATION_FAMILIARITY');
      expect(signal.contribution).toBe(WEIGHTS.unfamiliarLocation);
    });

    test('adds unusual frequency weight', () => {
      const evidence = { ...baseEvidence, priorEventCount: 10 };
      const result = evaluateRisk(evidence);
      
      const signal = result.signals.find(s => s.code === 'AUTH_FREQUENCY');
      expect(signal.contribution).toBe(WEIGHTS.unusualFrequency);
    });

    test('adds verified identity negative weight', () => {
      const evidence = { ...baseEvidence, identityVerified: true };
      const result = evaluateRisk(evidence);
      
      const signal = result.signals.find(s => s.code === 'IDENTITY_VERIFICATION');
      expect(signal.contribution).toBe(WEIGHTS.verifiedIdentity);
    });

    test('adds strong auth negative weight', () => {
      const evidence = { ...baseEvidence, mfaUsed: true };
      const result = evaluateRisk(evidence);
      
      const signal = result.signals.find(s => s.code === 'AUTHENTICATION_STRENGTH');
      expect(signal.contribution).toBe(WEIGHTS.strongAuthentication);
    });

    test('clamps score to 0-100 range', () => {
      const evidence = {
        ...baseEvidence,
        priorFailureCount: 20,
        deviceFamiliarity: 'UNFAMILIAR',
        locationFamiliarity: 'UNFAMILIAR',
        timeClassification: 'UNUSUAL',
        priorEventCount: 20,
      };
      const result = evaluateRisk(evidence);
      
      expect(result.score).toBeLessThanOrEqual(100);
      expect(result.score).toBeGreaterThanOrEqual(0);
    });

    test('clamped flag is true when raw score exceeds 100', () => {
      const evidence = {
        ...baseEvidence,
        priorFailureCount: 50,
        deviceFamiliarity: 'UNFAMILIAR',
        locationFamiliarity: 'UNFAMILIAR',
        timeClassification: 'UNUSUAL',
        priorEventCount: 50,
      };
      const result = evaluateRisk(evidence);
      
      expect(result.clamped).toBe(true);
    });

    test('triggered rules include R001 for repeated failures', () => {
      const evidence = { ...baseEvidence, priorFailureCount: 5 };
      const result = evaluateRisk(evidence);
      
      const rule = result.triggeredRules.find(r => r.ruleCode === 'R001');
      expect(rule).toBeDefined();
      expect(rule.severity).toBe('MEDIUM');
    });

    test('triggered rules include R002 for success after failures', () => {
      const evidence = { ...baseEvidence, loginResult: 'SUCCESS', priorFailureCount: 5 };
      const result = evaluateRisk(evidence);
      
      const rule = result.triggeredRules.find(r => r.ruleCode === 'R002');
      expect(rule).toBeDefined();
      expect(rule.severity).toBe('HIGH');
    });

    test('triggered rules include R003 for unfamiliar device', () => {
      const evidence = { ...baseEvidence, deviceFamiliarity: 'UNFAMILIAR' };
      const result = evaluateRisk(evidence);
      
      const rule = result.triggeredRules.find(r => r.ruleCode === 'R003');
      expect(rule).toBeDefined();
    });

    test('triggered rules include R004 for unusual time', () => {
      const evidence = { ...baseEvidence, timeClassification: 'UNUSUAL' };
      const result = evaluateRisk(evidence);
      
      const rule = result.triggeredRules.find(r => r.ruleCode === 'R004');
      expect(rule).toBeDefined();
    });

    test('triggered rules include R005 for unfamiliar location', () => {
      const evidence = { ...baseEvidence, locationFamiliarity: 'UNFAMILIAR' };
      const result = evaluateRisk(evidence);
      
      const rule = result.triggeredRules.find(r => r.ruleCode === 'R005');
      expect(rule).toBeDefined();
    });

    test('triggered rules include R006 for unusual frequency', () => {
      const evidence = { ...baseEvidence, priorEventCount: 10 };
      const result = evaluateRisk(evidence);
      
      const rule = result.triggeredRules.find(r => r.ruleCode === 'R006');
      expect(rule).toBeDefined();
    });

    test('triggered rules include R007 for suspicious sequence', () => {
      const evidence = { 
        ...baseEvidence, 
        loginResult: 'SUCCESS', 
        priorFailureCount: 5, 
        deviceFamiliarity: 'UNFAMILIAR',
        deviceChanged24h: true,
      };
      const result = evaluateRisk(evidence);
      
      const rule = result.triggeredRules.find(r => r.ruleCode === 'R007');
      expect(rule).toBeDefined();
      expect(rule.severity).toBe('HIGH');
    });

    test('triggered rules include R008 for verified identity', () => {
      const evidence = { ...baseEvidence, identityVerified: true };
      const result = evaluateRisk(evidence);
      
      const rule = result.triggeredRules.find(r => r.ruleCode === 'R008');
      expect(rule).toBeDefined();
      expect(rule.severity).toBe('INFO');
    });

    test('triggered rules include R009 for strong auth', () => {
      const evidence = { ...baseEvidence, mfaUsed: true };
      const result = evaluateRisk(evidence);
      
      const rule = result.triggeredRules.find(r => r.ruleCode === 'R009');
      expect(rule).toBeDefined();
      expect(rule.severity).toBe('INFO');
    });

    test('triggered rules include R010 for familiar device', () => {
      const evidence = { ...baseEvidence, deviceFamiliarity: 'FAMILIAR' };
      const result = evaluateRisk(evidence);
      
      const rule = result.triggeredRules.find(r => r.ruleCode === 'R010');
      expect(rule).toBeDefined();
      expect(rule.severity).toBe('INFO');
    });

    test('no duplicate rule codes', () => {
      const evidence = { 
        ...baseEvidence, 
        loginResult: 'SUCCESS', 
        priorFailureCount: 5, 
        deviceFamiliarity: 'UNFAMILIAR',
        locationFamiliarity: 'UNFAMILIAR',
        timeClassification: 'UNUSUAL',
        priorEventCount: 10,
      };
      const result = evaluateRisk(evidence);
      
      const codes = result.triggeredRules.map(r => r.ruleCode);
      const uniqueCodes = new Set(codes);
      expect(codes.length).toBe(uniqueCodes.size);
    });

    test('deterministic - same input produces same output', () => {
      const evidence = { 
        ...baseEvidence, 
        priorFailureCount: 3, 
        deviceFamiliarity: 'UNFAMILIAR',
      };
      
      const result1 = evaluateRisk(evidence);
      const result2 = evaluateRisk(evidence);
      const result3 = evaluateRisk(evidence);
      
      expect(result1.score).toBe(result2.score);
      expect(result2.score).toBe(result3.score);
      expect(result1.classification).toBe(result2.classification);
      expect(result1.signals).toEqual(result2.signals);
    });

    test('evidence object is complete', () => {
      const evidence = { 
        ...baseEvidence, 
        priorFailureCount: 3, 
        deviceFamiliarity: 'UNFAMILIAR',
      };
      
      const result = evaluateRisk(evidence);
      
      expect(result.evidence).toBeDefined();
      expect(result.evidence.priorFailureCount).toBe(3);
      expect(result.evidence.deviceFamiliarity).toBe('UNFAMILIAR');
    });

    test('signals have required fields', () => {
      const result = evaluateRisk(baseEvidence);
      
      for (const signal of result.signals) {
        expect(signal).toHaveProperty('code');
        expect(signal).toHaveProperty('label');
        expect(signal).toHaveProperty('direction');
        expect(signal).toHaveProperty('weight');
        expect(signal).toHaveProperty('contribution');
        expect(signal).toHaveProperty('present');
        expect(signal).toHaveProperty('detail');
        expect(signal).toHaveProperty('evidence');
        expect(['POSITIVE', 'NEGATIVE', 'NEUTRAL']).toContain(signal.direction);
      }
    });

    test('failure event does not trigger success-after-failures', () => {
      const evidence = { ...baseEvidence, loginResult: 'FAILURE', priorFailureCount: 5 };
      const result = evaluateRisk(evidence);
      
      const signal = result.signals.find(s => s.code === 'SUCCESS_AFTER_FAILURES');
      expect(signal.contribution).toBe(0);
    });
  });

  describe('Configuration exports', () => {
    test('SCORING_VERSION is defined', () => {
      expect(SCORING_VERSION).toBe('rules-v1.0.0');
    });

    test('WEIGHTS has all required keys', () => {
      const requiredKeys = [
        'failedAttempts',
        'successAfterFailures',
        'unfamiliarDevice',
        'familiarDevice',
        'unusualTime',
        'unfamiliarLocation',
        'unusualFrequency',
        'verifiedIdentity',
        'strongAuthentication',
      ];
      for (const key of requiredKeys) {
        expect(WEIGHTS).toHaveProperty(key);
      }
    });

    test('THRESHOLDS has all required keys', () => {
      const requiredKeys = ['failureCount', 'frequencyCount', 'lowMax', 'moderateMax', 'highMax'];
      for (const key of requiredKeys) {
        expect(THRESHOLDS).toHaveProperty(key);
      }
    });

    test('WINDOWS has all required keys', () => {
      const requiredKeys = ['failureWindowMinutes', 'frequencyWindowMinutes', 'deviceChangeWindowHours'];
      for (const key of requiredKeys) {
        expect(WINDOWS).toHaveProperty(key);
      }
    });

    test('RISK_LEVELS has all levels', () => {
      expect(RISK_LEVELS).toEqual(['LOW', 'MODERATE', 'HIGH', 'CRITICAL']);
    });
  });
});