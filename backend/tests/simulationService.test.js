'use strict';

const { createSimulation, validateChanges, applyChanges, buildInterpretation, CHANGE_RULES } = require('../src/services/simulationService');
const { evaluateRisk } = require('../src/services/scoringEngine');

describe('Simulation Service', () => {
  const baseContext = {
    loginResult: 'SUCCESS',
    priorFailureCount: 5,
    priorEventCount: 3,
    deviceFamiliarity: 'UNFAMILIAR',
    locationFamiliarity: 'UNFAMILIAR',
    timeClassification: 'UNUSUAL',
    identityVerified: false,
    mfaUsed: false,
    deviceChanged24h: true,
    deviceTrusted: false,
    userHistoryCount: 10,
    minutesSincePreviousLogin: 30,
    deviceId: 'device-123',
    city: 'London',
    country: 'United Kingdom',
    timestamp: new Date().toISOString(),
  };

  const baseEvaluation = evaluateRisk(baseContext);

  describe('validateChanges', () => {
    test('accepts valid changes', () => {
      const changes = {
        deviceFamiliarity: 'FAMILIAR',
        priorFailureCount: 0,
      };
      const result = validateChanges(changes);
      expect(result.deviceFamiliarity).toBe('FAMILIAR');
      expect(result.priorFailureCount).toBe(0);
    });

    test('rejects unknown fields', () => {
      const changes = { unknownField: 'value' };
      expect(() => validateChanges(changes)).toThrow('Unsupported simulation field');
    });

    test('rejects non-object changes', () => {
      expect(() => validateChanges('string')).toThrow('changes must be an object');
      expect(() => validateChanges([])).toThrow('changes must be an object');
      expect(() => validateChanges(null)).toThrow('changes must be an object');
    });

    test('validates integer ranges', () => {
      expect(() => validateChanges({ priorFailureCount: -1 })).toThrow('must be an integer between 0 and 50');
      expect(() => validateChanges({ priorFailureCount: 51 })).toThrow('must be an integer between 0 and 50');
      expect(() => validateChanges({ priorFailureCount: 3.5 })).toThrow('must be an integer');
    });

    test('validates enum values', () => {
      expect(() => validateChanges({ deviceFamiliarity: 'INVALID' })).toThrow('must be one of: FAMILIAR, UNFAMILIAR');
      expect(() => validateChanges({ locationFamiliarity: 'INVALID' })).toThrow('must be one of: FAMILIAR, UNFAMILIAR');
      expect(() => validateChanges({ timeClassification: 'INVALID' })).toThrow('must be one of: NORMAL, UNUSUAL');
      expect(() => validateChanges({ loginResult: 'INVALID' })).toThrow('must be one of: SUCCESS, FAILURE');
    });

    test('validates boolean fields', () => {
      expect(() => validateChanges({ identityVerified: 'true' })).toThrow('must be a boolean');
      expect(() => validateChanges({ mfaUsed: 1 })).toThrow('must be a boolean');
    });

    test('accepts all valid fields', () => {
      const changes = {
        priorFailureCount: 2,
        priorEventCount: 1,
        userHistoryCount: 5,
        deviceFamiliarity: 'FAMILIAR',
        locationFamiliarity: 'FAMILIAR',
        timeClassification: 'NORMAL',
        loginResult: 'FAILURE',
        identityVerified: true,
        mfaUsed: true,
        deviceChanged24h: false,
      };
      const result = validateChanges(changes);
      expect(Object.keys(result).length).toBe(10);
    });
  });

  describe('applyChanges', () => {
    test('creates deep copy of original context', () => {
      const changes = { deviceFamiliarity: 'FAMILIAR' };
      const simulated = applyChanges(baseContext, changes);
      
      expect(simulated.deviceFamiliarity).toBe('FAMILIAR');
      expect(baseContext.deviceFamiliarity).toBe('UNFAMILIAR'); // Original unchanged
    });

    test('applies multiple changes', () => {
      const changes = {
        deviceFamiliarity: 'FAMILIAR',
        locationFamiliarity: 'FAMILIAR',
        timeClassification: 'NORMAL',
      };
      const simulated = applyChanges(baseContext, changes);
      
      expect(simulated.deviceFamiliarity).toBe('FAMILIAR');
      expect(simulated.locationFamiliarity).toBe('FAMILIAR');
      expect(simulated.timeClassification).toBe('NORMAL');
    });

    test('does not mutate original context', () => {
      const originalCopy = JSON.parse(JSON.stringify(baseContext));
      const changes = { deviceFamiliarity: 'FAMILIAR' };
      applyChanges(baseContext, changes);
      
      expect(baseContext).toEqual(originalCopy);
    });
  });

  describe('buildInterpretation', () => {
    test('describes score increase', () => {
      const originalEval = { score: 30, classification: 'MODERATE', signals: [] };
      const simulatedEval = { score: 55, classification: 'HIGH', signals: [] };
      
      const result = buildInterpretation({ originalEvaluation: originalEval, simulatedEvaluation: simulatedEval, changes: {} });
      
      expect(result.delta).toBe(25);
      expect(result.text).toContain('higher');
      expect(result.text).toContain('25');
    });

    test('describes score decrease', () => {
      const originalEval = { score: 80, classification: 'CRITICAL', signals: [] };
      const simulatedEval = { score: 40, classification: 'MODERATE', signals: [] };
      
      const result = buildInterpretation({ originalEvaluation: originalEval, simulatedEvaluation: simulatedEval, changes: {} });
      
      expect(result.delta).toBe(-40);
      expect(result.text).toContain('lower');
      expect(result.text).toContain('40');
    });

    test('describes unchanged score', () => {
      const originalEval = { score: 50, classification: 'HIGH', signals: [] };
      const simulatedEval = { score: 50, classification: 'HIGH', signals: [] };
      
      const result = buildInterpretation({ originalEvaluation: originalEval, simulatedEvaluation: simulatedEval, changes: {} });
      
      expect(result.delta).toBe(0);
      expect(result.text).toContain('identical');
    });

    test('notes classification change', () => {
      const originalEval = { score: 49, classification: 'MODERATE', signals: [] };
      const simulatedEval = { score: 50, classification: 'HIGH', signals: [] };
      
      const result = buildInterpretation({ originalEvaluation: originalEval, simulatedEvaluation: simulatedEval, changes: {} });
      
      expect(result.text).toContain('changed from MODERATE to HIGH');
    });

    test('identifies changed signals', () => {
      const signals = [
        { code: 'A', label: 'Signal A', contribution: 10 },
        { code: 'B', label: 'Signal B', contribution: 20 },
      ];
      const originalEval = { score: 30, classification: 'MODERATE', signals };
      const simulatedEval = { 
        score: 40, 
        classification: 'HIGH', 
        signals: [
          { code: 'A', label: 'Signal A', contribution: 20 },
          { code: 'B', label: 'Signal B', contribution: 20 },
        ],
      };
      
      const result = buildInterpretation({ originalEvaluation: originalEval, simulatedEvaluation: simulatedEval, changes: {} });
      
      expect(result.changed.length).toBe(1);
      expect(result.changed[0].code).toBe('A');
      expect(result.changed[0].delta).toBe(10);
    });

    test('lists applied changes', () => {
      const originalEval = { score: 30, classification: 'MODERATE', signals: [] };
      const simulatedEval = { score: 40, classification: 'HIGH', signals: [] };
      const changes = { deviceFamiliarity: 'FAMILIAR', priorFailureCount: 0 };
      
      const result = buildInterpretation({ originalEvaluation: originalEval, simulatedEvaluation: simulatedEval, changes });
      
      expect(result.text).toContain('deviceFamiliarity=FAMILIAR');
      expect(result.text).toContain('priorFailureCount=0');
    });

    test('includes isolation disclaimer', () => {
      const originalEval = { score: 30, classification: 'MODERATE', signals: [] };
      const simulatedEval = { score: 40, classification: 'HIGH', signals: [] };
      
      const result = buildInterpretation({ originalEvaluation: originalEval, simulatedEvaluation: simulatedEval, changes: {} });
      
      expect(result.text).toContain('original login event');
      expect(result.text).toContain('not modified');
    });
  });

  describe('CHANGE_RULES', () => {
    test('defines all mutable fields', () => {
      const expectedFields = [
        'priorFailureCount',
        'priorEventCount',
        'userHistoryCount',
        'deviceFamiliarity',
        'locationFamiliarity',
        'timeClassification',
        'loginResult',
        'identityVerified',
        'mfaUsed',
        'deviceChanged24h',
      ];
      
      for (const field of expectedFields) {
        expect(CHANGE_RULES).toHaveProperty(field);
      }
    });

    test('integer fields have min/max', () => {
      expect(CHANGE_RULES.priorFailureCount.type).toBe('int');
      expect(CHANGE_RULES.priorFailureCount.min).toBe(0);
      expect(CHANGE_RULES.priorFailureCount.max).toBe(50);
    });

    test('enum fields have values', () => {
      expect(CHANGE_RULES.deviceFamiliarity.type).toBe('enum');
      expect(CHANGE_RULES.deviceFamiliarity.values).toEqual(['FAMILIAR', 'UNFAMILIAR']);
    });

    test('boolean fields have type boolean', () => {
      expect(CHANGE_RULES.identityVerified.type).toBe('boolean');
      expect(CHANGE_RULES.mfaUsed.type).toBe('boolean');
    });
  });

  describe('Isolation guarantee', () => {
    test('simulation never modifies original context', () => {
      const originalContextCopy = JSON.parse(JSON.stringify(baseContext));
      
      const changes = {
        deviceFamiliarity: 'FAMILIAR',
        priorFailureCount: 0,
        locationFamiliarity: 'FAMILIAR',
      };
      
      const simulatedContext = applyChanges(baseContext, changes);
      const simulatedEval = evaluateRisk(simulatedContext);
      
      // Original context unchanged
      expect(baseContext).toEqual(originalContextCopy);
      
      // Simulated context has changes
      expect(simulatedContext.deviceFamiliarity).toBe('FAMILIAR');
      expect(simulatedContext.priorFailureCount).toBe(0);
      expect(simulatedContext.locationFamiliarity).toBe('FAMILIAR');
    });

    test('original evaluation unchanged after simulation', () => {
      const originalScore = baseEvaluation.score;
      const originalClassification = baseEvaluation.classification;
      
      const changes = { deviceFamiliarity: 'FAMILIAR' };
      const simulatedContext = applyChanges(baseContext, changes);
      evaluateRisk(simulatedContext); // Run simulation
      
      // Re-evaluate original
      const reEval = evaluateRisk(baseContext);
      expect(reEval.score).toBe(originalScore);
      expect(reEval.classification).toBe(originalClassification);
    });
  });
});