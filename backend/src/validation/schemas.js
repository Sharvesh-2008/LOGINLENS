'use strict';

const { z } = require('zod');

const email = z.string().trim().toLowerCase().email('A valid email address is required').max(200);
const password = z.string().min(1, 'Password is required').max(200);

const loginSchema = z.object({ email, password });

const isoDate = z
  .string()
  .refine((value) => !Number.isNaN(new Date(value).getTime()), 'Invalid timestamp');

const ipAddress = z
  .string()
  .trim()
  .min(3)
  .max(45)
  .refine(
    (value) =>
      /^(\d{1,3}\.){3}\d{1,3}$/.test(value) || /^[0-9a-fA-F:]+$/.test(value),
    'A valid IPv4 or IPv6 address is required',
  );

const eventSchema = z
  .object({
    userId: z.string().min(1).optional(),
    username: z.string().trim().min(1).max(100).optional(),
    timestamp: isoDate.optional(),
    ipAddress,
    deviceId: z.string().trim().min(3).max(120),
    deviceFamiliarity: z.enum(['FAMILIAR', 'UNFAMILIAR']).optional(),
    city: z.string().trim().min(1).max(100),
    country: z.string().trim().min(1).max(100),
    locationFamiliarity: z.enum(['FAMILIAR', 'UNFAMILIAR']).optional(),
    authMethod: z.enum(['PASSWORD', 'PASSWORD_TOTP', 'WEBAUTHN', 'SSO']),
    loginResult: z.enum(['SUCCESS', 'FAILURE']),
    eventSource: z.enum(['WEB_APP', 'VPN', 'API', 'MOBILE']),
    identityVerified: z.boolean().optional(),
    mfaUsed: z.boolean().optional(),
    timeClassification: z.enum(['NORMAL', 'UNUSUAL']).optional(),
    scenario: z.string().trim().max(80).optional(),
  })
  .refine((data) => data.userId || data.username, {
    message: 'Either userId or username is required',
    path: ['userId'],
  });

const simulationSchema = z.object({
  assessmentId: z.string().min(1),
  name: z.string().trim().min(1).max(120).optional(),
  investigationId: z.string().min(1).optional(),
  changes: z.record(z.union([z.number(), z.string(), z.boolean()])),
});

const investigationCreateSchema = z.object({
  riskAssessmentId: z.string().min(1),
  assignedAnalystId: z.string().min(1).optional(),
  severity: z.enum(['LOW', 'MODERATE', 'HIGH', 'CRITICAL']).optional(),
  summary: z.string().trim().max(2000).optional(),
});

const noteSchema = z.object({
  body: z.string().trim().min(1, 'Note cannot be empty').max(5000),
});

const investigationUpdateSchema = z
  .object({
    status: z.enum(['OPEN', 'UNDER_INVESTIGATION', 'ESCALATED', 'RESOLVED', 'CLOSED']).optional(),
    assignedAnalystId: z.string().min(1).nullable().optional(),
    severity: z.enum(['LOW', 'MODERATE', 'HIGH', 'CRITICAL']).optional(),
    summary: z.string().trim().max(2000).optional(),
  })
  .refine((data) => Object.keys(data).length > 0, 'At least one field is required');

const decisionSchema = z.object({
  finalDecision: z.enum([
    'BENIGN_CONFIRMED',
    'COMPROMISE_CONFIRMED',
    'INCONCLUSIVE',
    'ESCALATED',
  ]),
  decisionNotes: z.string().trim().min(5).max(5000),
});

const recommendationUpdateSchema = z.object({
  status: z.enum(['PENDING', 'ACCEPTED', 'REJECTED', 'COMPLETED']),
  decisionNote: z.string().trim().max(2000).optional(),
});

const analystCreateSchema = z.object({
  name: z.string().trim().min(2).max(120),
  email,
  password: z.string().min(8).max(200),
  role: z.enum(['ADMIN', 'ANALYST', 'VIEWER']).default('ANALYST'),
});

module.exports = {
  loginSchema,
  eventSchema,
  simulationSchema,
  investigationCreateSchema,
  investigationUpdateSchema,
  noteSchema,
  decisionSchema,
  recommendationUpdateSchema,
  analystCreateSchema,
};
