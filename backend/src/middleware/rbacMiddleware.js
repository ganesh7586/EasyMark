/**
 * Role-Based Access Control (RBAC) Enforcement Middleware.
 */

const dataStore = require('../config/dataStore');

function requirePermission(permission) {
  return async (req, res, next) => {
    if (!req.user || !req.user.authenticated) {
      return res.status(401).json({
        success: false,
        error: { code: 'UNAUTHORIZED', message: 'Authentication required.' },
      });
    }

    const perms = Array.isArray(req.user.permissions) ? req.user.permissions : [];
    if (req.user.role === 'super_admin' || perms.includes(permission)) {
      return next();
    }

    await dataStore
      .recordAuditLog({
        orgId: req.user.orgId,
        actorUserId: req.user.userId,
        actorEmail: req.user.email || '',
        actionType: `permission.denied.${permission}`,
        targetResource: req.originalUrl,
        status: 'denied',
        metadata: { role: req.user.role, requiredPermission: permission },
        ipAddress: req.ip,
      })
      .catch(() => {});

    return res.status(403).json({
      success: false,
      error: {
        code: 'FORBIDDEN',
        message: `Insufficient permissions. Missing required permission: '${permission}'.`,
      },
    });
  };
}

module.exports = {
  requirePermission,
};
