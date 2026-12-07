'use strict';

const prisma = require('../config/prisma');
const { getDashboardSummary } = require('../services/dashboardService');

async function summary(req, res) {
  const data = await getDashboardSummary(prisma, req.query);
  res.status(200).json(data);
}

module.exports = { summary };
