'use strict';

const prisma = require('../config/prisma');
const { notFound } = require('../utils/errors');
const {
  createInvestigation,
  getInvestigation,
  serialiseInvestigation,
  addNote,
  updateInvestigation,
  recordDecision,
  listInvestigations,
} = require('../services/investigationService');

async function list(req, res) {
  const data = await listInvestigations(prisma, req.query);
  res.status(200).json(data);
}

async function create(req, res) {
  const investigation = await createInvestigation(prisma, req.body, req.analyst, req.ip);
  res.status(201).json({ investigation: serialiseInvestigation(investigation, { detailed: true }) });
}

async function detail(req, res) {
  const investigation = await getInvestigation(prisma, req.params.id);
  res.status(200).json({ investigation: serialiseInvestigation(investigation, { detailed: true }) });
}

async function note(req, res) {
  const created = await addNote(prisma, req.params.id, req.body.body, req.analyst, req.ip);
  res.status(201).json({
    note: {
      id: created.id,
      body: created.body,
      createdAt: created.createdAt,
      analyst: created.analyst,
    },
  });
}

async function update(req, res) {
  const investigation = await updateInvestigation(prisma, req.params.id, req.body, req.analyst, req.ip);
  res.status(200).json({ investigation: serialiseInvestigation(investigation, { detailed: true }) });
}

async function decision(req, res) {
  const investigation = await recordDecision(
    prisma,
    req.params.id,
    req.body,
    req.analyst,
    req.ip,
  );
  res.status(200).json({ investigation: serialiseInvestigation(investigation, { detailed: true }) });
}

module.exports = { list, create, detail, note, update, decision, notFound };
