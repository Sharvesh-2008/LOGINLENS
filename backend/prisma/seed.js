'use strict';

/**
 * LoginLens synthetic data generator.
 *
 * - 72 synthetic users, ~3,000 immutable authentication events over 45 days.
 * - Labelled scenarios are stored on events for evaluation only. The scoring
 *   engine never receives groundTruthLabel or scenario.
 * - Every event is assessed with the same deterministic rule engine used by the
 *   live API. Assessments are persisted with their exact evidence snapshot.
 * - A feature dataset is exported for the Python Isolation Forest service.
 */

const fs = require('fs');
const path = require('path');
const bcrypt = require('bcryptjs');
const prisma = require('../src/config/prisma');
const { evaluateRisk } = require('../src/services/scoringEngine');
const { summariseHistory, toEvidence } = require('../src/services/contextService');
const { buildMissingEvidence } = require('../src/services/explanationService');
const { generateRecommendations } = require('../src/services/recommendationService');
const { createSimulation } = require('../src/services/simulationService');

const DAY = 24 * 60 * 60 * 1000;
const MINUTE = 60 * 1000;

// Deterministic PRNG so demonstrations are repeatable.
function mulberry32(seed) {
  let a = seed;
  return function random() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const rand = mulberry32(20261103);
const randInt = (min, max) => Math.floor(rand() * (max - min + 1)) + min;
const pick = (items) => items[Math.floor(rand() * items.length)];
const chance = (probability) => rand() < probability;

const FIRST_NAMES = [
  'Avery', 'Maya', 'Noah', 'Priya', 'Elena', 'Marcus', 'Sofia', 'Kenji', 'Amara', 'Liam',
  'Zara', 'Diego', 'Nina', 'Omar', 'Hannah', 'Rafael', 'Leila', 'Ethan', 'Mei', 'Jonas',
  'Isabel', 'Arjun', 'Chloe', 'Tariq',
];
const LAST_NAMES = [
  'Chen', 'Patel', 'Novak', 'Okafor', 'Silva', 'Kim', 'Haddad', 'Rossi', 'Nguyen', 'Kowalski',
  'Mensah', 'Andersson', 'Rivera', 'Tanaka', 'Farouk', 'Schmidt', 'Bianchi', 'Sharma', 'Dubois', 'Olsen',
  'Costa', 'Yilmaz', 'Park', 'Ibrahim',
];
const DEPARTMENTS = [
  'Finance', 'Engineering', 'Sales', 'People Operations', 'Legal', 'Support',
  'Marketing', 'Research', 'IT Operations', 'Executive',
];

const HOME_LOCATIONS = [
  { city: 'London', country: 'United Kingdom' },
  { city: 'New York', country: 'United States' },
  { city: 'Bengaluru', country: 'India' },
  { city: 'Singapore', country: 'Singapore' },
  { city: 'Berlin', country: 'Germany' },
  { city: 'Toronto', country: 'Canada' },
  { city: 'Sydney', country: 'Australia' },
  { city: 'Dubai', country: 'United Arab Emirates' },
  { city: 'Amsterdam', country: 'Netherlands' },
  { city: 'Tokyo', country: 'Japan' },
  { city: 'Austin', country: 'United States' },
  { city: 'Pune', country: 'India' },
];

const FOREIGN_LOCATIONS = [
  { city: 'Lagos', country: 'Nigeria' },
  { city: 'Sao Paulo', country: 'Brazil' },
  { city: 'Bucharest', country: 'Romania' },
  { city: 'Ho Chi Minh City', country: 'Vietnam' },
  { city: 'Istanbul', country: 'Turkiye' },
  { city: 'Bogota', country: 'Colombia' },
  { city: 'Cairo', country: 'Egypt' },
  { city: 'Kuala Lumpur', country: 'Malaysia' },
];

const OPERATING_SYSTEMS = ['Windows 11', 'macOS 15', 'Ubuntu 24.04', 'iOS 18', 'Android 15'];
const BROWSERS = ['Chrome 131', 'Edge 131', 'Safari 18', 'Firefox 133'];

const AUTH_METHODS = ['PASSWORD', 'PASSWORD_TOTP', 'WEBAUTHN', 'SSO'];
const EVENT_SOURCES = ['WEB_APP', 'VPN', 'API', 'MOBILE'];

function chunk(array, size) {
  const result = [];
  for (let index = 0; index < array.length; index += size) {
    result.push(array.slice(index, index + size));
  }
  return result;
}

async function createManyChunked(model, rows, size = 200) {
  for (const part of chunk(rows, size)) {
    if (part.length) await model.createMany({ data: part });
  }
}

function classifyTime(date) {
  const hour = new Date(date).getUTCHours();
  return hour < 6 || hour >= 22 ? 'UNUSUAL' : 'NORMAL';
}

function atTime(dayStart, hour, minute) {
  return new Date(dayStart.getTime() + hour * 60 * MINUTE + minute * MINUTE);
}

async function main() {
  console.log('LoginLens seed: clearing existing demonstration data...');
  await prisma.auditLog.deleteMany();
  await prisma.simulationEvidence.deleteMany();
  await prisma.simulation.deleteMany();
  await prisma.recommendation.deleteMany();
  await prisma.analystNote.deleteMany();
  await prisma.investigation.deleteMany();
  await prisma.detection.deleteMany();
  await prisma.riskEvidence.deleteMany();
  await prisma.riskAssessment.deleteMany();
  await prisma.loginEvent.deleteMany();
  await prisma.device.deleteMany();
  await prisma.user.deleteMany();
  await prisma.analyst.deleteMany();

  const now = new Date();
  const start = new Date(
    Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) - 45 * DAY,
  );

  // --- Analysts -----------------------------------------------------------
  const analysts = [
    {
      id: 'analyst_admin',
      email: 'admin@loginlens.io',
      name: 'Aarav Mehta',
      passwordHash: bcrypt.hashSync('Admin@12345', 10),
      role: 'ADMIN',
    },
    {
      id: 'analyst_soc',
      email: 'analyst@loginlens.io',
      name: 'Priya Nair',
      passwordHash: bcrypt.hashSync('Analyst@12345', 10),
      role: 'ANALYST',
    },
    {
      id: 'analyst_viewer',
      email: 'viewer@loginlens.io',
      name: 'Sam Okafor',
      passwordHash: bcrypt.hashSync('Viewer@12345', 10),
      role: 'VIEWER',
    },
  ];
  await prisma.analyst.createMany({ data: analysts });
  const admin = analysts[0];
  const socAnalyst = analysts[1];

  // --- Users --------------------------------------------------------------
  const users = [];
  for (let index = 0; index < 72; index += 1) {
    const firstName = FIRST_NAMES[index % FIRST_NAMES.length];
    const lastName = LAST_NAMES[Math.floor(index / FIRST_NAMES.length) % LAST_NAMES.length];
    const username = `${firstName.toLowerCase()}.${lastName.toLowerCase()}${index + 1}`;
    const home = HOME_LOCATIONS[index % HOME_LOCATIONS.length];
    users.push({
      id: `usr_${String(index + 1).padStart(3, '0')}`,
      username,
      displayName: `${firstName} ${lastName}`,
      email: `${username}@loginlens.example`,
      department: DEPARTMENTS[index % DEPARTMENTS.length],
      homeCity: home.city,
      homeCountry: home.country,
    });
  }
  await prisma.user.createMany({ data: users });

  // --- Devices ------------------------------------------------------------
  const devices = [];
  const deviceMeta = new Map();
  const addDevice = (user, suffix, { trusted, firstSeenAt, os, browser }) => {
    const deviceId = `DEV-${user.id.slice(4)}-${suffix}`;
    const record = {
      id: `dev_${user.id.slice(4)}_${suffix}`,
      deviceId,
      userId: user.id,
      os: os || pick(OPERATING_SYSTEMS),
      browser: browser || pick(BROWSERS),
      firstSeenAt,
      trusted,
    };
    devices.push(record);
    deviceMeta.set(deviceId, record);
    return record;
  };

  for (const user of users) {
    addDevice(user, 'd0', {
      trusted: true,
      firstSeenAt: new Date(start.getTime() - randInt(120, 500) * DAY),
      os: 'Windows 11',
      browser: 'Chrome 131',
    });
    addDevice(user, 'd1', {
      trusted: false,
      firstSeenAt: new Date(start.getTime() - randInt(60, 300) * DAY),
      os: 'macOS 15',
      browser: 'Safari 18',
    });
  }

  // --- Events -------------------------------------------------------------
  let eventSequence = 0;
  const eventRecords = [];
  const contexts = new Map();

  const pushEvent = (user, seq, data) => {
    eventSequence += 1;
    const event = {
      id: `evt_${String(eventSequence).padStart(5, '0')}`,
      eventId: '', // assigned after global ordering
      userId: user.id,
      username: user.username,
      timestamp: data.timestamp,
      ipAddress: data.ipAddress,
      deviceId: data.deviceId,
      deviceFamiliarity: data.deviceFamiliarity,
      city: data.city,
      country: data.country,
      locationFamiliarity: data.locationFamiliarity,
      authMethod: data.authMethod,
      loginResult: data.loginResult,
      eventSource: data.eventSource,
      identityVerified: Boolean(data.identityVerified),
      mfaUsed: Boolean(data.mfaUsed),
      timeClassification: classifyTime(data.timestamp),
      scenario: data.scenario || 'NORMAL',
      groundTruthLabel: data.groundTruthLabel || 'BENIGN',
      ingestedAt: new Date(
        Math.min(now.getTime(), new Date(data.timestamp).getTime() + 30 * 1000),
      ),
      createdAt: new Date(data.timestamp),
      _seq: seq,
    };
    eventRecords.push(event);
    return event;
  };

  const baseEvent = (user, dayStart, scenario = 'NORMAL', label = 'BENIGN') => {
    const hour = randInt(7, 19);
    const minute = randInt(0, 59);
    const timestamp = atTime(dayStart, hour, minute);
    const homeDevice = deviceMeta.get(`DEV-${user.id.slice(4)}-${chance(0.82) ? 'd0' : 'd1'}`);
    const method = pick(AUTH_METHODS);
    const success = chance(0.91);
    return {
      timestamp,
      ipAddress: `192.0.2.${randInt(2, 254)}`,
      deviceId: homeDevice.deviceId,
      deviceFamiliarity: 'FAMILIAR',
      city: user.homeCity,
      country: user.homeCountry,
      locationFamiliarity: 'FAMILIAR',
      authMethod: method,
      loginResult: success ? 'SUCCESS' : 'FAILURE',
      eventSource: pick(EVENT_SOURCES),
      identityVerified: chance(0.07),
      mfaUsed: method !== 'PASSWORD',
      scenario,
      groundTruthLabel: label,
    };
  };

  for (const [userIndex, user] of users.entries()) {
    const userEvents = [];
    let seq = 0;
    const nextSeq = () => {
      seq += 1;
      return seq;
    };

    // Baseline activity across 45 days.
    for (let day = 0; day < 45; day += 1) {
      const dayStart = new Date(start.getTime() + day * DAY);
      if (chance(0.74)) {
        const data = baseEvent(user, dayStart);
        userEvents.push(pushEvent(user, nextSeq(), data));
        if (chance(0.16)) {
          const second = baseEvent(user, dayStart);
          second.timestamp = new Date(data.timestamp.getTime() + randInt(20, 180) * MINUTE);
          if (second.timestamp.getTime() < now.getTime()) {
            userEvents.push(pushEvent(user, nextSeq(), second));
          }
        }
      }
    }

    const scenarioRoll = rand();
    const scenarioDay = randInt(4, 41);
    const scenarioDayStart = new Date(start.getTime() + scenarioDay * DAY);
    const userSuffix = user.id.slice(4);

    if (scenarioRoll < 0.16) {
      // --- Attack: repeated failures followed by success ------------------
      const device = addDevice(user, 'd3', {
        trusted: false,
        firstSeenAt: new Date(scenarioDayStart.getTime() - 2 * MINUTE),
      });
      const foreign = pick(FOREIGN_LOCATIONS);
      const unusual = chance(0.5);
      let timestamp = atTime(scenarioDayStart, unusual ? randInt(2, 4) : randInt(9, 17), randInt(0, 59));
      const failures = randInt(6, 9);
      for (let attempt = 0; attempt < failures; attempt += 1) {
        userEvents.push(
          pushEvent(user, nextSeq(), {
            timestamp: new Date(timestamp),
            ipAddress: `203.0.113.${randInt(2, 254)}`,
            deviceId: device.deviceId,
            deviceFamiliarity: 'UNFAMILIAR',
            city: foreign.city,
            country: foreign.country,
            locationFamiliarity: 'UNFAMILIAR',
            authMethod: 'PASSWORD',
            loginResult: 'FAILURE',
            eventSource: 'WEB_APP',
            identityVerified: false,
            mfaUsed: false,
            scenario: 'REPEATED_FAILURE_ATTACK',
            groundTruthLabel: 'SUSPICIOUS',
          }),
        );
        timestamp = new Date(timestamp.getTime() + randInt(50, 140) * 1000);
      }
      userEvents.push(
        pushEvent(user, nextSeq(), {
          timestamp: new Date(timestamp),
          ipAddress: `203.0.113.${randInt(2, 254)}`,
          deviceId: device.deviceId,
          deviceFamiliarity: 'UNFAMILIAR',
          city: foreign.city,
          country: foreign.country,
          locationFamiliarity: 'UNFAMILIAR',
          authMethod: 'PASSWORD',
          loginResult: 'SUCCESS',
          eventSource: 'WEB_APP',
          identityVerified: false,
          mfaUsed: false,
          scenario: 'REPEATED_FAILURE_ATTACK',
          groundTruthLabel: 'SUSPICIOUS',
        }),
      );
    } else if (scenarioRoll < 0.30) {
      // --- Attack: suspicious sequence with device change -----------------
      const firstDevice = addDevice(user, 'd3', {
        trusted: false,
        firstSeenAt: new Date(scenarioDayStart.getTime() - 3 * MINUTE),
      });
      const secondDevice = addDevice(user, 'd4', {
        trusted: false,
        firstSeenAt: new Date(scenarioDayStart.getTime() + 10 * MINUTE),
      });
      const foreign = pick(FOREIGN_LOCATIONS);
      const secondForeign = pick(FOREIGN_LOCATIONS);
      let timestamp = atTime(scenarioDayStart, randInt(2, 4), randInt(0, 59));
      const failures = randInt(5, 8);
      for (let attempt = 0; attempt < failures; attempt += 1) {
        userEvents.push(
          pushEvent(user, nextSeq(), {
            timestamp: new Date(timestamp),
            ipAddress: `203.0.113.${randInt(2, 254)}`,
            deviceId: firstDevice.deviceId,
            deviceFamiliarity: 'UNFAMILIAR',
            city: foreign.city,
            country: foreign.country,
            locationFamiliarity: 'UNFAMILIAR',
            authMethod: 'PASSWORD',
            loginResult: 'FAILURE',
            eventSource: 'VPN',
            identityVerified: false,
            mfaUsed: false,
            scenario: 'SUSPICIOUS_SEQUENCE',
            groundTruthLabel: 'SUSPICIOUS',
          }),
        );
        timestamp = new Date(timestamp.getTime() + randInt(45, 100) * 1000);
      }
      for (let step = 0; step < 3; step += 1) {
        userEvents.push(
          pushEvent(user, nextSeq(), {
            timestamp: new Date(timestamp),
            ipAddress: `203.0.113.${randInt(2, 254)}`,
            deviceId: secondDevice.deviceId,
            deviceFamiliarity: 'UNFAMILIAR',
            city: secondForeign.city,
            country: secondForeign.country,
            locationFamiliarity: 'UNFAMILIAR',
            authMethod: 'PASSWORD',
            loginResult: 'SUCCESS',
            eventSource: 'WEB_APP',
            identityVerified: false,
            mfaUsed: false,
            scenario: 'SUSPICIOUS_SEQUENCE',
            groundTruthLabel: 'SUSPICIOUS',
          }),
        );
        timestamp = new Date(timestamp.getTime() + randInt(120, 400) * 1000);
      }
    } else if (scenarioRoll < 0.48) {
      // --- Benign: forgotten password -------------------------------------
      let timestamp = atTime(scenarioDayStart, randInt(9, 17), randInt(0, 59));
      const device = deviceMeta.get(`DEV-${userSuffix}-d0`);
      const failures = randInt(4, 6);
      for (let attempt = 0; attempt < failures; attempt += 1) {
        userEvents.push(
          pushEvent(user, nextSeq(), {
            timestamp: new Date(timestamp),
            ipAddress: `192.0.2.${randInt(2, 254)}`,
            deviceId: device.deviceId,
            deviceFamiliarity: 'FAMILIAR',
            city: user.homeCity,
            country: user.homeCountry,
            locationFamiliarity: 'FAMILIAR',
            authMethod: 'PASSWORD',
            loginResult: 'FAILURE',
            eventSource: 'WEB_APP',
            identityVerified: false,
            mfaUsed: false,
            scenario: 'FORGOTTEN_PASSWORD',
            groundTruthLabel: 'BENIGN',
          }),
        );
        timestamp = new Date(timestamp.getTime() + randInt(80, 200) * 1000);
      }
      userEvents.push(
        pushEvent(user, nextSeq(), {
          timestamp: new Date(timestamp.getTime() + 2 * MINUTE),
          ipAddress: `192.0.2.${randInt(2, 254)}`,
          deviceId: device.deviceId,
          deviceFamiliarity: 'FAMILIAR',
          city: user.homeCity,
          country: user.homeCountry,
          locationFamiliarity: 'FAMILIAR',
          authMethod: 'PASSWORD',
          loginResult: 'SUCCESS',
          eventSource: 'WEB_APP',
          identityVerified: false,
          mfaUsed: false,
          scenario: 'FORGOTTEN_PASSWORD',
          groundTruthLabel: 'BENIGN',
        }),
      );
    } else if (scenarioRoll < 0.62) {
      // --- Benign: new device ---------------------------------------------
      const device = addDevice(user, 'd2', {
        trusted: false,
        firstSeenAt: new Date(scenarioDayStart.getTime() - 5 * MINUTE),
      });
      const timestamp = atTime(scenarioDayStart, randInt(8, 18), randInt(0, 59));
      userEvents.push(
        pushEvent(user, nextSeq(), {
          timestamp,
          ipAddress: `192.0.2.${randInt(2, 254)}`,
          deviceId: device.deviceId,
          deviceFamiliarity: 'UNFAMILIAR',
          city: user.homeCity,
          country: user.homeCountry,
          locationFamiliarity: 'FAMILIAR',
          authMethod: 'PASSWORD_TOTP',
          loginResult: 'SUCCESS',
          eventSource: 'MOBILE',
          identityVerified: chance(0.5),
          mfaUsed: true,
          scenario: 'NEW_DEVICE',
          groundTruthLabel: 'BENIGN',
        }),
      );
    } else if (scenarioRoll < 0.72) {
      // --- Benign: unusual time -------------------------------------------
      const device = deviceMeta.get(`DEV-${userSuffix}-d0`);
      const timestamp = atTime(scenarioDayStart, randInt(2, 4), randInt(0, 59));
      userEvents.push(
        pushEvent(user, nextSeq(), {
          timestamp,
          ipAddress: `192.0.2.${randInt(2, 254)}`,
          deviceId: device.deviceId,
          deviceFamiliarity: 'FAMILIAR',
          city: user.homeCity,
          country: user.homeCountry,
          locationFamiliarity: 'FAMILIAR',
          authMethod: 'PASSWORD_TOTP',
          loginResult: 'SUCCESS',
          eventSource: 'VPN',
          identityVerified: false,
          mfaUsed: true,
          scenario: 'UNUSUAL_TIME',
          groundTruthLabel: 'BENIGN',
        }),
      );
    }

    userEvents.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
    const prior = [];
    for (const event of userEvents) {
      const device = deviceMeta.get(event.deviceId);
      const summary = summariseHistory(event, prior, device);
      contexts.set(event.id, toEvidence(event, summary));
      prior.push(event);
    }
  }

  await createManyChunked(prisma.device, devices);
  console.log(`Created ${users.length} users and ${devices.length} devices.`);

  eventRecords.sort((a, b) => new Date(a.timestamp) - new Date(b.timestamp));
  eventRecords.forEach((event, index) => {
    event.eventId = `EVT-${now.getUTCFullYear()}-${String(index + 1).padStart(5, '0')}`;
    delete event._seq;
  });

  await createManyChunked(prisma.loginEvent, eventRecords);
  console.log(`Created ${eventRecords.length} immutable login events.`);

  // --- Assessments, evidence, detections, recommendations -----------------
  const assessments = [];
  const evidenceRows = [];
  const detectionRows = [];
  const recommendationRows = [];
  const datasetRows = [];

  for (const event of eventRecords) {
    const context = contexts.get(event.id);
    const evaluation = evaluateRisk(context);
    const assessmentId = `asm_${event.id}`;
    const assessedAt = event.ingestedAt;

    assessments.push({
      id: assessmentId,
      eventId: event.id,
      score: evaluation.score,
      classification: evaluation.classification,
      scoringVersion: evaluation.scoringVersion,
      contextJson: JSON.stringify(context),
      summary: evaluation.summary,
      createdAt: assessedAt,
      updatedAt: assessedAt,
    });

    for (const signal of evaluation.signals) {
      evidenceRows.push({
        id: `rev_${event.id}_${signal.code}`,
        assessmentId,
        code: signal.code,
        label: signal.label,
        direction: signal.direction,
        weight: signal.weight,
        contribution: signal.contribution,
        present: signal.present,
        detail: signal.detail,
        evidenceJson: JSON.stringify(signal.evidence),
        createdAt: assessedAt,
      });
    }

    for (const rule of evaluation.triggeredRules) {
      detectionRows.push({
        id: `det_${event.id}_${rule.ruleCode}`,
        eventId: event.id,
        assessmentId,
        ruleCode: rule.ruleCode,
        ruleName: rule.ruleName,
        severity: rule.severity,
        description: rule.description,
        evidenceJson: JSON.stringify(rule.evidence),
        createdAt: assessedAt,
      });
    }

    const missingEvidence = buildMissingEvidence(context, evaluation);
    const recommendations = generateRecommendations({
      evaluation,
      missingEvidence,
      userHistoryCount: context.userHistoryCount,
    });
    recommendations.forEach((rec, index) => {
      recommendationRows.push({
        id: `rec_${event.id}_${index}`,
        riskAssessmentId: assessmentId,
        title: rec.title,
        reason: rec.reason,
        evidenceJson: rec.evidenceJson,
        priority: rec.priority,
        nextStep: rec.nextStep,
        status: 'PENDING',
        createdAt: assessedAt,
        updatedAt: assessedAt,
      });
    });

    datasetRows.push({
      event_id: event.eventId,
      timestamp: new Date(event.timestamp).toISOString(),
      failed_login_count: context.priorFailureCount,
      success_after_failures:
        context.loginResult === 'SUCCESS' && context.priorFailureCount >= 3 ? 1 : 0,
      device_unfamiliar: context.deviceFamiliarity === 'UNFAMILIAR' ? 1 : 0,
      unusual_hour: context.timeClassification === 'UNUSUAL' ? 1 : 0,
      location_unfamiliar: context.locationFamiliarity === 'UNFAMILIAR' ? 1 : 0,
      login_frequency_1h: context.priorEventCount,
      time_since_previous_login_minutes: context.minutesSincePreviousLogin,
      user_history_count: context.userHistoryCount,
      login_result_success: context.loginResult === 'SUCCESS' ? 1 : 0,
      label: event.groundTruthLabel === 'SUSPICIOUS' ? 1 : 0,
    });
  }

  await createManyChunked(prisma.riskAssessment, assessments);
  await createManyChunked(prisma.riskEvidence, evidenceRows, 300);
  await createManyChunked(prisma.detection, detectionRows, 300);
  await createManyChunked(prisma.recommendation, recommendationRows, 300);

  const distribution = assessments.reduce((acc, item) => {
    acc[item.classification] = (acc[item.classification] || 0) + 1;
    return acc;
  }, {});
  console.log(
    `Created ${assessments.length} assessments, ${evidenceRows.length} evidence rows, ${detectionRows.length} detections, ${recommendationRows.length} recommendations.`,
  );
  console.log('Risk distribution:', distribution);

  // --- Investigations -----------------------------------------------------
  const candidates = assessments
    .filter((assessment) => assessment.score >= 50)
    .sort((a, b) => b.score - a.score);
  const seenUsers = new Set();
  const chosen = [];
  for (const assessment of candidates) {
    const event = eventRecords.find((item) => item.id === assessment.eventId);
    if (!seenUsers.has(event.userId)) {
      seenUsers.add(event.userId);
      chosen.push({ assessment, event });
    }
    if (chosen.length >= 14) break;
  }

  const statuses = [
    'OPEN', 'OPEN', 'OPEN', 'OPEN', 'UNDER_INVESTIGATION', 'UNDER_INVESTIGATION',
    'UNDER_INVESTIGATION', 'UNDER_INVESTIGATION', 'ESCALATED', 'ESCALATED',
    'RESOLVED', 'RESOLVED', 'CLOSED', 'OPEN',
  ];
  const notesPool = [
    'Reviewed the authentication sequence. The failure burst precedes the successful login by only a few minutes.',
    'Contacted the user through the service desk. Awaiting confirmation of device ownership.',
    'Source IP belongs to a documentation range in this synthetic environment; no external reputation data is available.',
    'Device identifier was not present in the user\'s prior history. Endpoint inventory review requested.',
    'The successful login is consistent with a password retry, but the unfamiliar location remains unexplained.',
    'Cross-checked the related events. No legitimate travel record has been found for this location.',
    'Simulation indicates risk would drop substantially if the device were confirmed as familiar. Verification pending.',
  ];

  const investigations = [];
  for (const [index, item] of chosen.entries()) {
    const status = statuses[index % statuses.length];
    const createdAt = new Date(now.getTime() - randInt(1, 18) * DAY - randInt(0, 12) * 60 * MINUTE);
    const assigned = index % 2 === 0 ? socAnalyst : admin;
    const decided = status === 'RESOLVED' || status === 'CLOSED';
    const investigationId = `inv_${String(index + 1).padStart(3, '0')}`;
    investigations.push({
      id: investigationId,
      caseId: `CASE-${now.getUTCFullYear()}-${String(index + 1).padStart(4, '0')}`,
      userId: item.event.userId,
      riskAssessmentId: item.assessment.id,
      severity: item.assessment.classification,
      status,
      assignedAnalystId: assigned.id,
      createdById: index % 3 === 0 ? admin.id : socAnalyst.id,
      summary: `Investigation opened for ${item.event.username} after a ${item.assessment.classification.toLowerCase()}-risk authentication assessment (${item.assessment.score}/100).`,
      finalDecision: decided
        ? index % 3 === 0
          ? 'COMPROMISE_CONFIRMED'
          : 'BENIGN_CONFIRMED'
        : null,
      decisionNotes: decided
        ? 'Decision recorded after reviewing the authentication sequence, device history, and simulation evidence.'
        : null,
      decisionAt: decided ? new Date(createdAt.getTime() + randInt(2, 48) * 60 * MINUTE) : null,
      createdAt,
      updatedAt: new Date(createdAt.getTime() + randInt(1, 72) * 60 * MINUTE),
    });
  }
  await prisma.investigation.createMany({ data: investigations });

  // Link assessment recommendations to their cases.
  for (const investigation of investigations) {
    await prisma.recommendation.updateMany({
      where: { riskAssessmentId: investigation.riskAssessmentId },
      data: { investigationId: investigation.id },
    });
  }

  // Notes and timeline entries.
  for (const [index, investigation] of investigations.entries()) {
    const noteCount = randInt(1, 3);
    for (let n = 0; n < noteCount; n += 1) {
      const noteId = `note_${investigation.id}_${n}`;
      const noteAt = new Date(
        investigation.createdAt.getTime() + (n + 1) * randInt(20, 240) * MINUTE,
      );
      const body = notesPool[(index + n) % notesPool.length];
      await prisma.analystNote.create({
        data: {
          id: noteId,
          investigationId: investigation.id,
          analystId: n % 2 === 0 ? socAnalyst.id : admin.id,
          body,
          createdAt: noteAt,
        },
      });
      await prisma.auditLog.create({
        data: {
          actorId: n % 2 === 0 ? socAnalyst.id : admin.id,
          action: 'NOTE_ADDED',
          entityType: 'AnalystNote',
          entityId: noteId,
          investigationId: investigation.id,
          detailsJson: JSON.stringify({ noteId, body }),
          createdAt: noteAt,
        },
      });
    }

    await prisma.auditLog.createMany({
      data: [
        {
          actorId: null,
          action: 'ALERT_DETECTED',
          entityType: 'LoginEvent',
          entityId: investigation.riskAssessmentId,
          investigationId: investigation.id,
          detailsJson: JSON.stringify({
            message: 'Suspicious authentication activity was detected by the rule engine.',
            score: chosen[index].assessment.score,
            classification: chosen[index].assessment.classification,
          }),
          createdAt: new Date(investigation.createdAt.getTime() - 10 * MINUTE),
        },
        {
          actorId: null,
          action: 'ASSESSMENT_GENERATED',
          entityType: 'RiskAssessment',
          entityId: investigation.riskAssessmentId,
          investigationId: investigation.id,
          detailsJson: JSON.stringify({
            message: 'Explainable risk assessment generated from stored evidence.',
            scoringVersion: 'rules-v1.0.0',
          }),
          createdAt: new Date(investigation.createdAt.getTime() - 5 * MINUTE),
        },
        {
          actorId: investigation.createdById,
          action: 'INVESTIGATION_CREATED',
          entityType: 'Investigation',
          entityId: investigation.id,
          investigationId: investigation.id,
          detailsJson: JSON.stringify({
            caseId: investigation.caseId,
            severity: investigation.severity,
            message: 'Case created and assigned for analyst review.',
          }),
          createdAt: investigation.createdAt,
        },
      ],
    });

    if (investigation.finalDecision) {
      await prisma.auditLog.create({
        data: {
          actorId: investigation.assignedAnalystId,
          action: 'DECISION_RECORDED',
          entityType: 'Investigation',
          entityId: investigation.id,
          investigationId: investigation.id,
          detailsJson: JSON.stringify({
            finalDecision: investigation.finalDecision,
            decisionNotes: investigation.decisionNotes,
            status: investigation.status,
          }),
          createdAt: investigation.decisionAt,
        },
      });
    }

    // Analyst decisions on recommendations.
    const recs = await prisma.recommendation.findMany({
      where: { riskAssessmentId: investigation.riskAssessmentId },
      take: 2,
    });
    for (const [recIndex, rec] of recs.entries()) {
      if (index % 3 === 0 || recIndex === 0) {
        const decisionStatus = recIndex === 0 ? 'ACCEPTED' : 'COMPLETED';
        const decidedAt = new Date(investigation.createdAt.getTime() + randInt(30, 600) * MINUTE);
        await prisma.recommendation.update({
          where: { id: rec.id },
          data: {
            status: decisionStatus,
            decidedById: investigation.assignedAnalystId,
            decidedAt,
            decisionNote:
              decisionStatus === 'ACCEPTED'
                ? 'Accepted for follow-up. Verification steps are in progress.'
                : 'Completed after the analyst confirmed the required context.',
          },
        });
        await prisma.auditLog.create({
          data: {
            actorId: investigation.assignedAnalystId,
            action: `RECOMMENDATION_${decisionStatus}`,
            entityType: 'Recommendation',
            entityId: rec.id,
            investigationId: investigation.id,
            detailsJson: JSON.stringify({
              title: rec.title,
              status: decisionStatus,
              decisionNote: 'Recorded during demonstration data generation.',
            }),
            createdAt: decidedAt,
          },
        });
      }
    }
  }
  console.log(`Created ${investigations.length} investigations with notes, decisions and timeline entries.`);

  // --- Simulation history -------------------------------------------------
  const simulationTargets = [
    ...chosen.slice(0, 10).map((item) => ({ ...item, investigationId: investigations.find((inv) => inv.riskAssessmentId === item.assessment.id)?.id })),
    ...assessments
      .filter((assessment) => assessment.score >= 40 && !chosen.some((item) => item.assessment.id === assessment.id))
      .slice(0, 8)
      .map((assessment) => ({
        assessment,
        event: eventRecords.find((event) => event.id === assessment.eventId),
        investigationId: null,
      })),
  ];

  let simulationCount = 0;
  for (const [index, target] of simulationTargets.entries()) {
    const context = contexts.get(target.event.id);
    const changes = {};
    if (context.deviceFamiliarity === 'UNFAMILIAR') changes.deviceFamiliarity = 'FAMILIAR';
    if (context.timeClassification === 'UNUSUAL') changes.timeClassification = 'NORMAL';
    if (context.locationFamiliarity === 'UNFAMILIAR') changes.locationFamiliarity = 'FAMILIAR';
    if (context.priorFailureCount >= 3) {
      changes.priorFailureCount = 0;
      changes.loginResult = 'SUCCESS';
    }
    if (index % 4 === 0) changes.identityVerified = true;
    if (!Object.keys(changes).length) changes.identityVerified = true;

    const names = [
      'Confirm device familiarity',
      'Normalise login time',
      'Assume known location',
      'Remove failure burst',
      'Full benign explanation',
    ];
    try {
      await createSimulation(prisma, {
        assessmentId: target.assessment.id,
        name: `${names[index % names.length]} (${target.event.eventId})`,
        changes,
        analystId: index % 2 === 0 ? socAnalyst.id : admin.id,
        investigationId: target.investigationId || undefined,
      });
      simulationCount += 1;
    } catch (error) {
      console.warn(`Simulation skipped for ${target.assessment.id}: ${error.message}`);
    }
  }
  console.log(`Created ${simulationCount} counterfactual simulations.`);

  // --- ML dataset export --------------------------------------------------
  const datasetDir = path.resolve(__dirname, '../../ml-service/datasets');
  fs.mkdirSync(datasetDir, { recursive: true });
  const columns = [
    'event_id',
    'timestamp',
    'failed_login_count',
    'success_after_failures',
    'device_unfamiliar',
    'unusual_hour',
    'location_unfamiliar',
    'login_frequency_1h',
    'time_since_previous_login_minutes',
    'user_history_count',
    'login_result_success',
    'label',
  ];
  const lines = [columns.join(',')];
  for (const row of datasetRows) {
    lines.push(columns.map((column) => row[column]).join(','));
  }
  fs.writeFileSync(path.join(datasetDir, 'training_data.csv'), lines.join('\n'), 'utf8');
  console.log(`Exported ${datasetRows.length} feature rows to ml-service/datasets/training_data.csv.`);

  console.log('\nLoginLens demonstration data is ready.');
  console.log('  Admin:   admin@loginlens.io / Admin@12345');
  console.log('  Analyst: analyst@loginlens.io / Analyst@12345');
  console.log('  Viewer:  viewer@loginlens.io / Viewer@12345');
}

main()
  .catch((error) => {
    console.error('Seed failed:', error);
    process.exitCode = 1;
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
