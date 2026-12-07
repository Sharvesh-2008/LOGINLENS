'use strict';

const prisma = require('../config/prisma');
const { getAnalytics } = require('../services/analyticsService');

async function summary(req, res) {
  const analytics = await getAnalytics(prisma, req.query);
  res.status(200).json({ analytics });
}

module.exports = { summary };
