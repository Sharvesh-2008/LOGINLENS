'use strict';

const prisma = require('../config/prisma');
const authService = require('../services/authService');

async function login(req, res) {
  const result = await authService.login(prisma, req.body, req.ip);
  res.status(200).json(result);
}

async function logout(req, res) {
  const result = await authService.logout(prisma, req.analyst, req.ip);
  res.status(200).json(result);
}

async function me(req, res) {
  res.status(200).json({ analyst: authService.publicAnalyst(req.analyst) });
}

module.exports = { login, logout, me };
