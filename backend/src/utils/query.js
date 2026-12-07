'use strict';

const { badRequest } = require('../utils/errors');

function parsePagination(query = {}, defaults = {}) {
  const page = Math.max(1, Number.parseInt(query.page, 10) || defaults.page || 1);
  const pageSize = Math.min(
    100,
    Math.max(1, Number.parseInt(query.pageSize, 10) || defaults.pageSize || 20),
  );
  return { page, pageSize, skip: (page - 1) * pageSize, take: pageSize };
}

function parseDateRange(query = {}, defaultDays = 30) {
  const now = new Date();
  let to = query.to ? new Date(query.to) : now;
  let from = query.from
    ? new Date(query.from)
    : new Date(to.getTime() - defaultDays * 24 * 60 * 60 * 1000);

  if (Number.isNaN(from.getTime()) || Number.isNaN(to.getTime())) {
    throw badRequest('Invalid date range.');
  }
  if (from > to) {
    throw badRequest('The start date must be before the end date.');
  }
  // Inclusive end-of-day when a date-only value is supplied.
  if (query.to && /^\d{4}-\d{2}-\d{2}$/.test(String(query.to))) {
    to = new Date(`${query.to}T23:59:59.999Z`);
  }
  if (query.from && /^\d{4}-\d{2}-\d{2}$/.test(String(query.from))) {
    from = new Date(`${query.from}T00:00:00.000Z`);
  }
  return { from, to };
}

function dayKey(date) {
  return new Date(date).toISOString().slice(0, 10);
}

function buildDaySeries(from, to, rows, valueSelector = () => 1) {
  const map = new Map();
  const cursor = new Date(from);
  cursor.setUTCHours(0, 0, 0, 0);
  const end = new Date(to);
  while (cursor <= end) {
    map.set(dayKey(cursor), 0);
    cursor.setUTCDate(cursor.getUTCDate() + 1);
  }
  for (const row of rows) {
    const key = dayKey(row.timestamp || row.createdAt);
    if (map.has(key)) map.set(key, map.get(key) + valueSelector(row));
  }
  return Array.from(map.entries()).map(([date, value]) => ({ date, value }));
}

module.exports = { parsePagination, parseDateRange, dayKey, buildDaySeries };
