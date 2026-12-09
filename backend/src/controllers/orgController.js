/**
 * Organization, Team Invitations, RBAC Permissions & Audit Log Controller.
 */

const crypto = require('crypto');
const config = require('../config/environment');
const dataStore = require('../config/dataStore');
const { ALL_PERMISSIONS, resolveEffectivePermissions } = require('../config/permissions');

function sanitizeMember(user) {
  const effectivePermissions = resolveEffectivePermissions(user.role, user.permissions);
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    status: user.status,
    permissions: effectivePermissions,
    lastLoginAt: user.lastLoginAt,
    createdAt: user.createdAt,
  };
}

async function getOrganizationDetails(req, res, next) {
  try {
    const org = await dataStore.findOrganizationById(req.user.orgId);
    if (!org) {
      return res.status(404).json({
        success: false,
        error: { code: 'ORG_NOT_FOUND', message: 'Organization not found.' },
      });
    }
    return res.status(200).json({ success: true, data: org });
  } catch (err) {
    return next(err);
  }
}

async function listTeamMembers(req, res, next) {
  try {
    const [members, pendingInvites] = await Promise.all([
      dataStore.listUsersByOrg(req.user.orgId),
      dataStore.listInvitationsByOrg(req.user.orgId),
    ]);

    return res.status(200).json({
      success: true,
      data: {
        members: members.map(sanitizeMember),
        invitations: pendingInvites.map((inv) => ({
          id: inv.id,
          email: inv.email,
          role: inv.role,
          permissions: resolveEffectivePermissions(inv.role, inv.permissions),
          expiresAt: inv.expiresAt,
          createdAt: inv.createdAt,
        })),
        availablePermissions: ALL_PERMISSIONS,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function inviteTeamMember(req, res, next) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const role = ['company_admin', 'employee'].includes(req.body?.role)
      ? req.body.role
      : 'employee';
    const customPerms = Array.isArray(req.body?.permissions)
      ? req.body.permissions.filter((p) => ALL_PERMISSIONS.includes(p))
      : undefined;

    if (!email || !email.includes('@')) {
      return res.status(400).json({
        success: false,
        error: { code: 'VALIDATION_ERROR', message: 'A valid employee email is required.' },
      });
    }

    const existing = await dataStore.findUserByEmail(email);
    if (existing) {
      return res.status(409).json({
        success: false,
        error: {
          code: 'EMAIL_EXISTS',
          message: 'A user with this email is already registered on EasyMark.',
        },
      });
    }

    const rawToken = crypto.randomBytes(24).toString('hex');
    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const expiresAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);

    const invite = await dataStore.createInvitation({
      orgId: req.user.orgId,
      email,
      role,
      permissions: customPerms,
      tokenHash,
      invitedBy: req.user.userId,
      expiresAt,
    });

    await dataStore.recordAuditLog({
      orgId: req.user.orgId,
      actorUserId: req.user.userId,
      actorEmail: req.user.email,
      actionType: 'org.member_invited',
      targetResource: email,
      status: 'success',
      metadata: { role },
      ipAddress: req.ip,
    });

    const inviteLink = `${config.clientOrigin.replace(/\/+$/, '')}/accept-invite?token=${rawToken}`;
    return res.status(201).json({
      success: true,
      data: {
        invitation: {
          id: invite.id,
          email: invite.email,
          role: invite.role,
          expiresAt: invite.expiresAt,
        },
        inviteToken: rawToken,
        inviteLink,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function updateTeamMember(req, res, next) {
  try {
    const { userId } = req.params;
    const target = await dataStore.findUserById(userId);

    if (!target || target.orgId !== req.user.orgId) {
      return res.status(404).json({
        success: false,
        error: { code: 'USER_NOT_FOUND', message: 'Team member not found in your organization.' },
      });
    }

    const patch = {};
    if (req.body?.role && ['company_admin', 'employee'].includes(req.body.role)) {
      if (target.id === req.user.userId && req.body.role !== 'company_admin' && req.user.role === 'company_admin') {
        return res.status(400).json({
          success: false,
          error: {
            code: 'SELF_DEMOTION_BLOCKED',
            message: 'You cannot remove your own company_admin role.',
          },
        });
      }
      patch.role = req.body.role;
    }

    if (Array.isArray(req.body?.permissions)) {
      patch.permissions = req.body.permissions.filter((p) => ALL_PERMISSIONS.includes(p));
    }

    if (req.body?.status && ['active', 'disabled'].includes(req.body.status)) {
      if (target.id === req.user.userId && req.body.status === 'disabled') {
        return res.status(400).json({
          success: false,
          error: { code: 'SELF_DISABLE_BLOCKED', message: 'You cannot disable your own account.' },
        });
      }
      patch.status = req.body.status;
    }

    const updated = await dataStore.updateUser(userId, req.user.orgId, patch);

    await dataStore.recordAuditLog({
      orgId: req.user.orgId,
      actorUserId: req.user.userId,
      actorEmail: req.user.email,
      actionType: 'org.member_updated',
      targetResource: target.email,
      status: 'success',
      metadata: patch,
      ipAddress: req.ip,
    });

    return res.status(200).json({
      success: true,
      data: sanitizeMember(updated),
    });
  } catch (err) {
    return next(err);
  }
}

async function listAuditLogs(req, res, next) {
  try {
    const limit = Math.min(Math.max(parseInt(req.query?.limit, 10) || 100, 1), 250);
    const logs = await dataStore.listAuditLogsByOrg(req.user.orgId, limit);
    return res.status(200).json({
      success: true,
      data: logs,
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getOrganizationDetails,
  listTeamMembers,
  inviteTeamMember,
  updateTeamMember,
  listAuditLogs,
};
