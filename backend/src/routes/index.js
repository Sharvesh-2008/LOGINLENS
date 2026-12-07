'use strict';

const express = require('express');
const { asyncHandler } = require('../utils/asyncHandler');
const { validate } = require('../middleware/validate');
const { requireAuth, requireRole } = require('../middleware/auth');
const { authLimiter } = require('../middleware/rateLimit');
const {
  loginSchema,
  eventSchema,
  simulationSchema,
  investigationCreateSchema,
  investigationUpdateSchema,
  noteSchema,
  decisionSchema,
  recommendationUpdateSchema,
  analystCreateSchema,
} = require('../validation/schemas');

const authController = require('../controllers/authController');
const dashboardController = require('../controllers/dashboardController');
const eventsController = require('../controllers/eventsController');
const detectionsController = require('../controllers/detectionsController');
const riskController = require('../controllers/riskController');
const simulationsController = require('../controllers/simulationsController');
const recommendationsController = require('../controllers/recommendationsController');
const investigationsController = require('../controllers/investigationsController');
const reportsController = require('../controllers/reportsController');
const analyticsController = require('../controllers/analyticsController');
const settingsController = require('../controllers/settingsController');

const router = express.Router();

// --- Authentication ---
router.post('/auth/login', authLimiter, validate(loginSchema), asyncHandler(authController.login));
router.post('/auth/logout', requireAuth, asyncHandler(authController.logout));
router.get('/auth/me', requireAuth, asyncHandler(authController.me));

// Everything below requires an authenticated analyst.
router.use(requireAuth);

// --- Dashboard ---
router.get('/dashboard/summary', asyncHandler(dashboardController.summary));

// --- Login events ---
router.get('/events', asyncHandler(eventsController.list));
router.get('/events/:id', asyncHandler(eventsController.detail));
router.post(
  '/events',
  requireRole('ADMIN', 'ANALYST'),
  validate(eventSchema),
  asyncHandler(eventsController.create),
);

// --- Detections ---
router.get('/detections', asyncHandler(detectionsController.list));
router.get('/detections/:id', asyncHandler(detectionsController.detail));

// --- Risk & explanation ---
router.get('/risk/:eventId', asyncHandler(riskController.getRisk));
router.get('/risk/:eventId/explanation', asyncHandler(riskController.getExplanation));

// --- Counterfactual simulations ---
router.post(
  '/simulations',
  requireRole('ADMIN', 'ANALYST'),
  validate(simulationSchema),
  asyncHandler(simulationsController.create),
);
router.get('/simulations', asyncHandler(simulationsController.list));
router.get('/simulations/:id', asyncHandler(simulationsController.detail));

// --- Recommendations ---
router.get('/recommendations', asyncHandler(recommendationsController.list));
router.patch(
  '/recommendations/:id',
  requireRole('ADMIN', 'ANALYST'),
  validate(recommendationUpdateSchema),
  asyncHandler(recommendationsController.update),
);

// --- Investigations ---
router.get('/investigations', asyncHandler(investigationsController.list));
router.post(
  '/investigations',
  requireRole('ADMIN', 'ANALYST'),
  validate(investigationCreateSchema),
  asyncHandler(investigationsController.create),
);
router.get('/investigations/:id', asyncHandler(investigationsController.detail));
router.patch(
  '/investigations/:id',
  requireRole('ADMIN', 'ANALYST'),
  validate(investigationUpdateSchema),
  asyncHandler(investigationsController.update),
);
router.post(
  '/investigations/:id/notes',
  requireRole('ADMIN', 'ANALYST'),
  validate(noteSchema),
  asyncHandler(investigationsController.note),
);
router.post(
  '/investigations/:id/decision',
  requireRole('ADMIN', 'ANALYST'),
  validate(decisionSchema),
  asyncHandler(investigationsController.decision),
);

// --- Reports & analytics ---
router.get('/reports/summary', asyncHandler(reportsController.summary));
router.get('/reports/export', asyncHandler(reportsController.exportReport));
router.get('/analytics/summary', asyncHandler(analyticsController.summary));

// --- Settings / system ---
router.get('/settings/scoring', asyncHandler(settingsController.scoring));
router.get('/settings/audit', requireRole('ADMIN'), asyncHandler(settingsController.audit));
router.get('/system/health', asyncHandler(settingsController.health));
router.get('/users', asyncHandler(settingsController.users));
router.get('/analysts', asyncHandler(settingsController.analysts));
router.post(
  '/analysts',
  requireRole('ADMIN'),
  validate(analystCreateSchema),
  asyncHandler(settingsController.createAnalyst),
);

module.exports = router;
