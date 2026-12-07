'use strict';

async function logAudit(prisma, { actorId, action, entityType, entityId, investigationId, details, ipAddress }) {
  try {
    await prisma.auditLog.create({
      data: {
        actorId: actorId || null,
        action,
        entityType,
        entityId: entityId || null,
        investigationId: investigationId || null,
        detailsJson: details ? JSON.stringify(details) : null,
        ipAddress: ipAddress || null,
      },
    });
  } catch (error) {
    // Audit failure must not silently break the user-facing operation, but it
    // is logged for operational follow-up.
    console.error('[audit] failed to write audit entry', error.message);
  }
}

function serialiseAudit(log) {
  return {
    id: log.id,
    action: log.action,
    entityType: log.entityType,
    entityId: log.entityId,
    investigationId: log.investigationId,
    details: log.detailsJson ? safeJson(log.detailsJson) : null,
    ipAddress: log.ipAddress,
    createdAt: log.createdAt,
    actor: log.actor
      ? { id: log.actor.id, name: log.actor.name, email: log.actor.email, role: log.actor.role }
      : null,
  };
}

function safeJson(value) {
  try {
    return JSON.parse(value);
  } catch {
    return null;
  }
}

module.exports = { logAudit, serialiseAudit };
