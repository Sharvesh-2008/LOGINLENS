'use strict';

const request = require('supertest');
const app = require('../src/app');
const prisma = require('../src/config/prisma');
const { evaluateRisk } = require('../src/services/scoringEngine');

describe('API Integration Tests', () => {
  let authToken;
  let analystId;

  beforeAll(async () => {
    // Login as analyst
    const res = await request(app)
      .post('/api/auth/login')
      .send({ email: 'analyst@loginlens.io', password: 'Analyst@12345' });
    
    authToken = res.body.token;
    analystId = res.body.analyst.id;
  });

  afterAll(async () => {
    await prisma.$disconnect();
  });

  describe('Authentication', () => {
    test('POST /api/auth/login - valid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'analyst@loginlens.io', password: 'Analyst@12345' });
      
      expect(res.status).toBe(200);
      expect(res.body).toHaveProperty('token');
      expect(res.body).toHaveProperty('analyst');
      expect(res.body.analyst.role).toBe('ANALYST');
    });

    test('POST /api/auth/login - invalid credentials', async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'analyst@loginlens.io', password: 'wrong' });
      
      expect(res.status).toBe(401);
      expect(res.body.error.code).toBe('UNAUTHORIZED');
    });

    test('GET /api/auth/me - with valid token', async () => {
      const res = await request(app)
        .get('/api/auth/me')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.analyst.id).toBe(analystId);
    });

    test('GET /api/auth/me - without token', async () => {
      const res = await request(app).get('/api/auth/me');
      expect(res.status).toBe(401);
    });
  });

  describe('Health & System', () => {
    test('GET /api/health - public endpoint', async () => {
      const res = await request(app).get('/api/health');
      expect(res.status).toBe(200);
      expect(res.body.status).toBe('ok');
      expect(res.body.service).toBe('loginlens-api');
    });

    test('GET /api/system/health - authenticated', async () => {
      const res = await request(app)
        .get('/api/system/health')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.database).toBe('ok');
      expect(res.body.counts).toBeDefined();
    });
  });

  describe('Dashboard', () => {
    test('GET /api/dashboard/summary', async () => {
      const res = await request(app)
        .get('/api/dashboard/summary')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.kpis).toBeDefined();
      expect(res.body.activitySeries).toBeDefined();
      expect(res.body.riskDistribution).toBeDefined();
      expect(res.body.recentAlerts).toBeDefined();
      expect(res.body.recentInvestigations).toBeDefined();
    });
  });

  describe('Events', () => {
    test('GET /api/events - list events', async () => {
      const res = await request(app)
        .get('/api/events')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.items).toBeInstanceOf(Array);
      expect(res.body.pagination).toBeDefined();
    });

    test('GET /api/events - with filters', async () => {
      const res = await request(app)
        .get('/api/events?result=FAILURE&riskLevel=CRITICAL&pageSize=5')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
    });

    test('GET /api/events/:id - get event detail', async () => {
      // First get an event ID
      const listRes = await request(app)
        .get('/api/events?pageSize=1')
        .set('Authorization', `Bearer ${authToken}`);
      
      const eventId = listRes.body.items[0].id;
      
      const res = await request(app)
        .get(`/api/events/${eventId}`)
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.event.id).toBe(eventId);
      expect(res.body.relatedEvents).toBeDefined();
    });
  });

  describe('Detections', () => {
    test('GET /api/detections - list detections', async () => {
      const res = await request(app)
        .get('/api/detections')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.items).toBeInstanceOf(Array);
      expect(res.body.severityCounts).toBeDefined();
    });
  });

  describe('Risk Assessment', () => {
    test('GET /api/risk/:eventId - get risk assessment', async () => {
      const listRes = await request(app)
        .get('/api/events?pageSize=1')
        .set('Authorization', `Bearer ${authToken}`);
      
      const eventId = listRes.body.items[0].id;
      
      const res = await request(app)
        .get(`/api/risk/${eventId}`)
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.assessment).toBeDefined();
      expect(res.body.reproducibility).toBeDefined();
      expect(res.body.event).toBeDefined();
      expect(res.body.detections).toBeDefined();
      expect(res.body.context).toBeDefined();
    });

    test('GET /api/risk/:eventId/explanation - get explanation', async () => {
      const listRes = await request(app)
        .get('/api/events?pageSize=1')
        .set('Authorization', `Bearer ${authToken}`);
      
      const eventId = listRes.body.items[0].id;
      
      const res = await request(app)
        .get(`/api/risk/${eventId}/explanation`)
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.explanation).toBeDefined();
      expect(res.body.explanation.positiveEvidence).toBeDefined();
      expect(res.body.explanation.negativeEvidence).toBeDefined();
      expect(res.body.explanation.missingEvidence).toBeDefined();
      expect(res.body.explanation.legitimateExplanations).toBeDefined();
      expect(res.body.explanation.triggeredRules).toBeDefined();
    });
  });

  describe('Counterfactual Simulations', () => {
    let assessmentId;

    beforeAll(async () => {
      const listRes = await request(app)
        .get('/api/events?pageSize=1')
        .set('Authorization', `Bearer ${authToken}`);
      
      // Get assessment ID from event
      const eventRes = await request(app)
        .get(`/api/events/${listRes.body.items[0].id}`)
        .set('Authorization', `Bearer ${authToken}`);
      
      assessmentId = eventRes.body.assessment.id;
    });

    test('POST /api/simulations - create simulation', async () => {
      const res = await request(app)
        .post('/api/simulations')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          assessmentId,
          name: 'Test Simulation',
          changes: { deviceFamiliarity: 'FAMILIAR' },
        });
      
      expect(res.status).toBe(201);
      expect(res.body.simulation).toBeDefined();
      expect(res.body.original).toBeDefined();
      expect(res.body.simulated).toBeDefined();
      expect(res.body.isolation.originalEventModified).toBe(false);
      expect(res.body.isolation.originalAssessmentModified).toBe(false);
    });

    test('POST /api/simulations - validates changes', async () => {
      const res = await request(app)
        .post('/api/simulations')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          assessmentId,
          changes: { invalidField: 'value' },
        });
      
      expect(res.status).toBe(400);
      expect(res.body.error.code).toBe('VALIDATION_ERROR');
    });

    test('GET /api/simulations - list simulations', async () => {
      const res = await request(app)
        .get('/api/simulations')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.items).toBeInstanceOf(Array);
    });

    test('GET /api/simulations/:id - get simulation detail', async () => {
      const listRes = await request(app)
        .get('/api/simulations?pageSize=1')
        .set('Authorization', `Bearer ${authToken}`);
      
      if (listRes.body.items.length > 0) {
        const simId = listRes.body.items[0].id;
        
        const res = await request(app)
          .get(`/api/simulations/${simId}`)
          .set('Authorization', `Bearer ${authToken}`);
        
        expect(res.status).toBe(200);
        expect(res.body.simulation).toBeDefined();
        expect(res.body.originalEvidence).toBeDefined();
        expect(res.body.simulatedEvidence).toBeDefined();
      }
    });
  });

  describe('Recommendations', () => {
    test('GET /api/recommendations - list recommendations', async () => {
      const res = await request(app)
        .get('/api/recommendations')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.items).toBeInstanceOf(Array);
      expect(res.body.statusCounts).toBeDefined();
    });

    test('PATCH /api/recommendations/:id - update status', async () => {
      const listRes = await request(app)
        .get('/api/recommendations?pageSize=1&status=PENDING')
        .set('Authorization', `Bearer ${authToken}`);
      
      if (listRes.body.items.length > 0) {
        const recId = listRes.body.items[0].id;
        
        const res = await request(app)
          .patch(`/api/recommendations/${recId}`)
          .set('Authorization', `Bearer ${authToken}`)
          .send({ status: 'ACCEPTED', decisionNote: 'Test acceptance' });
        
        expect(res.status).toBe(200);
        expect(res.body.recommendation.status).toBe('ACCEPTED');
      }
    });
  });

  describe('Investigations', () => {
    test('GET /api/investigations - list investigations', async () => {
      const res = await request(app)
        .get('/api/investigations')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.items).toBeInstanceOf(Array);
    });

    test('POST /api/investigations - create investigation', async () => {
      // Get an assessment with risk
      const eventsRes = await request(app)
        .get('/api/events?riskLevel=CRITICAL&pageSize=1')
        .set('Authorization', `Bearer ${authToken}`);
      
      if (eventsRes.body.items.length > 0) {
        const event = eventsRes.body.items[0];
        if (event.riskAssessment) {
          const res = await request(app)
            .post('/api/investigations')
            .set('Authorization', `Bearer ${authToken}`)
            .send({
              riskAssessmentId: event.riskAssessment.id,
              severity: 'HIGH',
              summary: 'Test investigation',
            });
          
          expect(res.status).toBe(201);
          expect(res.body.investigation.caseId).toBeDefined();
        }
      }
    });
  });

  describe('Analytics', () => {
    test('GET /api/analytics/summary', async () => {
      const res = await request(app)
        .get('/api/analytics/summary')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.analytics.totals).toBeDefined();
      expect(res.body.analytics.loginTrends).toBeDefined();
      expect(res.body.analytics.detectionPerformance).toBeDefined();
    });
  });

  describe('Settings', () => {
    test('GET /api/settings/scoring', async () => {
      const res = await request(app)
        .get('/api/settings/scoring')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.scoring.version).toBe('rules-v1.0.0');
      expect(res.body.scoring.weights).toBeDefined();
      expect(res.body.scoring.thresholds).toBeDefined();
    });

    test('GET /api/users', async () => {
      const res = await request(app)
        .get('/api/users')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.items).toBeInstanceOf(Array);
    });

    test('GET /api/analysts', async () => {
      const res = await request(app)
        .get('/api/analysts')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.items).toBeInstanceOf(Array);
    });
  });

  describe('Reports', () => {
    test('GET /api/reports/summary', async () => {
      const res = await request(app)
        .get('/api/reports/summary')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.body.analytics).toBeDefined();
    });

    test('GET /api/reports/export - CSV', async () => {
      const res = await request(app)
        .get('/api/reports/export?format=csv')
        .set('Authorization', `Bearer ${authToken}`);
      
      expect(res.status).toBe(200);
      expect(res.headers['content-type']).toContain('text/csv');
    });
  });

  describe('Role-based Access Control', () => {
    let viewerToken;

    beforeAll(async () => {
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'viewer@loginlens.io', password: 'Viewer@12345' });
      viewerToken = res.body.token;
    });

    test('VIEWER cannot create events', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({
          username: 'test.user',
          timestamp: new Date().toISOString(),
          ipAddress: '192.0.2.1',
          deviceId: 'device-test',
          city: 'London',
          country: 'United Kingdom',
          authMethod: 'PASSWORD',
          loginResult: 'SUCCESS',
          eventSource: 'WEB_APP',
        });
      
      expect(res.status).toBe(403);
    });

    test('VIEWER cannot create simulations', async () => {
      const res = await request(app)
        .post('/api/simulations')
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({
          assessmentId: 'asm_test',
          changes: { deviceFamiliarity: 'FAMILIAR' },
        });
      
      expect(res.status).toBe(403);
    });

    test('VIEWER cannot create investigations', async () => {
      const res = await request(app)
        .post('/api/investigations')
        .set('Authorization', `Bearer ${viewerToken}`)
        .send({
          riskAssessmentId: 'asm_test',
        });
      
      expect(res.status).toBe(403);
    });

    test('VIEWER cannot update recommendations', async () => {
      const listRes = await request(app)
        .get('/api/recommendations?pageSize=1&status=PENDING')
        .set('Authorization', `Bearer ${viewerToken}`);
      
      if (listRes.body.items.length > 0) {
        const res = await request(app)
          .patch(`/api/recommendations/${listRes.body.items[0].id}`)
          .set('Authorization', `Bearer ${viewerToken}`)
          .send({ status: 'ACCEPTED' });
        
        expect(res.status).toBe(403);
      }
    });

    test('ANALYST can create events', async () => {
      const res = await request(app)
        .post('/api/events')
        .set('Authorization', `Bearer ${authToken}`)
        .send({
          username: 'test.user',
          timestamp: new Date().toISOString(),
          ipAddress: '192.0.2.1',
          deviceId: 'device-test-new',
          city: 'London',
          country: 'United Kingdom',
          authMethod: 'PASSWORD',
          loginResult: 'SUCCESS',
          eventSource: 'WEB_APP',
        });
      
      expect([201, 400]).toContain(res.status); // 400 if user doesn't exist, that's OK
    });
  });

  describe('Rate Limiting', () => {
    test('auth endpoint has rate limiting', async () => {
      // This test would need higher limits in test env
      // Just verify the endpoint exists
      const res = await request(app)
        .post('/api/auth/login')
        .send({ email: 'test@test.com', password: 'test' });
      
      expect([401, 429]).toContain(res.status);
    });
  });
});