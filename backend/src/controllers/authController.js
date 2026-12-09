/**
 * Authentication & Organization Onboarding Controller.
 */

const bcrypt = require('bcryptjs');
const crypto = require('crypto');
const config = require('../config/environment');
const { getDbStatus } = require('../config/database');
const dataStore = require('../config/dataStore');
const { resolveEffectivePermissions, getAllowedSources } = require('../config/permissions');
const { AUTH_COOKIE_NAME, createJwt } = require('../middleware/authMiddleware');

function buildSlug(name) {
  const base = String(name || 'company')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32) || 'company';
  const suffix = crypto.randomBytes(3).toString('hex');
  return `${base}-${suffix}`;
}

function setAuthCookie(res, token) {
  res.cookie(AUTH_COOKIE_NAME, token, {
    httpOnly: true,
    sameSite: 'lax',
    secure: config.cookieSecure,
    maxAge: 7 * 24 * 60 * 60 * 1000,
    path: '/',
  });
}

function formatPublicUser(user, org, permissions) {
  return {
    id: user.id,
    email: user.email,
    fullName: user.fullName,
    role: user.role,
    status: user.status,
    permissions,
    allowedSources: getAllowedSources(permissions),
    orgId: org?.id || user.orgId,
    organization: org
      ? {
          id: org.id,
          name: org.name,
          slug: org.slug,
          primaryEmail: org.primaryEmail,
        }
      : null,
  };
}

function getAuthStatus(req, res) {
  const dbStatus = getDbStatus();
  return res.status(200).json({
    success: true,
    data: {
      requireAuth: config.requireAuth,
      jwtConfigured: Boolean(config.jwtSecret),
      dbConnected: dbStatus.connected,
      dbName: dbStatus.dbName,
    },
  });
}

function issueToken(req, res) {
  if (!config.jwtSecret) {
    return res.status(503).json({
      success: false,
      error: {
        code: 'JWT_NOT_CONFIGURED',
        message: 'Set JWT_SECRET in backend environment to mint session tokens.',
      },
    });
  }

  const userId = String(req.body?.user_id || 'employee_default').trim();
  const role = String(req.body?.role || 'employee').trim();
  const token = createJwt({ sub: userId, role }, config.jwtSecret, 3600);

  return res.status(200).json({
    success: true,
    data: {
      access_token: token,
      token_type: 'Bearer',
      expires_in: 3600,
    },
  });
}

async function registerOrganization(req, res, next) {
  try {
    const companyName = String(req.body?.companyName || '').trim();
    const companyEmail = String(req.body?.companyEmail || '').trim().toLowerCase();
    const fullName = String(req.body?.fullName || '').trim();
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!companyName || !companyEmail || !fullName || !email || password.length < 8) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message:
            'Company name, company email, full name, work email, and a password (at least 8 characters) are required.',
        },
      });
    }

    const existingUser = await dataStore.findUserByEmail(email);
    if (existingUser) {
      return res.status(409).json({
        success: false,
        error: {
          code: 'EMAIL_EXISTS',
          message: 'An account with that email already exists. Please sign in instead.',
        },
      });
    }

    const slug = buildSlug(companyName);
    const org = await dataStore.createOrganization({
      name: companyName,
      slug,
      primaryEmail: companyEmail,
    });

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await dataStore.createUser({
      orgId: org.id,
      email,
      passwordHash,
      fullName,
      role: 'company_admin',
    });

    const permissions = resolveEffectivePermissions(user.role, user.permissions);
    const token = createJwt({ sub: user.id, orgId: org.id, role: user.role }, config.jwtSecret);
    setAuthCookie(res, token);

    await dataStore.recordAuditLog({
      orgId: org.id,
      actorUserId: user.id,
      actorEmail: user.email,
      actionType: 'org.registered',
      targetResource: org.name,
      status: 'success',
      metadata: { companyEmail, slug },
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      data: {
        user: formatPublicUser(user, org, permissions),
        access_token: token,
      },
    });
  } catch (err) {
    return next(err);
  }
}

async function login(req, res, next) {
  try {
    const email = String(req.body?.email || '').trim().toLowerCase();
    const password = String(req.body?.password || '');

    if (!email || !password) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Email and password are required.',
        },
      });
    }

    const user = await dataStore.findUserByEmail(email);
    if (!user) {
      return res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password.',
        },
      });
    }

    if (user.status === 'disabled') {
      return res.status(403).json({
        success: false,
        error: {
          code: 'ACCOUNT_DISABLED',
          message: 'Your account has been disabled by your organization administrator.',
        },
      });
    }

    const valid = await bcrypt.compare(password, user.passwordHash);
    if (!valid) {
      await dataStore
        .recordAuditLog({
          orgId: user.orgId,
          actorUserId: user.id,
          actorEmail: user.email,
          actionType: 'auth.login_failed',
          targetResource: user.email,
          status: 'denied',
          ipAddress: req.ip,
        })
        .catch(() => {});

      return res.status(401).json({
        success: false,
        error: {
          code: 'INVALID_CREDENTIALS',
          message: 'Invalid email or password.',
        },
      });
    }

    await dataStore.updateUser(user.id, user.orgId, { lastLoginAt: new Date().toISOString() });
    const org = await dataStore.findOrganizationById(user.orgId);
    const permissions = resolveEffectivePermissions(user.role, user.permissions);
    const token = createJwt({ sub: user.id, orgId: user.orgId, role: user.role }, config.jwtSecret);
    setAuthCookie(res, token);

    await dataStore.recordAuditLog({
      orgId: user.orgId,
      actorUserId: user.id,
      actorEmail: user.email,
      actionType: 'auth.login',
      targetResource: user.email,
      status: 'success',
      ipAddress: req.ip,
    });

    return res.status(200).json({
      success: true,
      data: {
        user: formatPublicUser(user, org, permissions),
        access_token: token,
      },
    });
  } catch (err) {
    return next(err);
  }
}

function logout(_req, res) {
  res.clearCookie(AUTH_COOKIE_NAME, { path: '/' });
  return res.status(200).json({
    success: true,
    message: 'Signed out cleanly.',
  });
}

async function getCurrentSession(req, res) {
  if (!req.user || !req.user.authenticated) {
    return res.status(200).json({
      success: true,
      data: {
        authenticated: false,
        user: null,
      },
    });
  }

  return res.status(200).json({
    success: true,
    data: {
      authenticated: true,
      user: {
        id: req.user.userId,
        email: req.user.email,
        fullName: req.user.fullName,
        role: req.user.role,
        permissions: req.user.permissions,
        allowedSources: req.user.allowedSources,
        orgId: req.user.orgId,
        organization: {
          id: req.user.orgId,
          name: req.user.orgName,
          slug: req.user.orgSlug,
          primaryEmail: req.user.orgPrimaryEmail,
        },
      },
    },
  });
}

async function acceptInvite(req, res, next) {
  try {
    const rawToken = String(req.body?.token || '').trim();
    const fullName = String(req.body?.fullName || '').trim();
    const password = String(req.body?.password || '');

    if (!rawToken || !fullName || password.length < 8) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: 'Invite token, full name, and a password (at least 8 characters) are required.',
        },
      });
    }

    const tokenHash = crypto.createHash('sha256').update(rawToken).digest('hex');
    const invite = await dataStore.findInvitationByTokenHash(tokenHash);
    if (!invite) {
      return res.status(404).json({
        success: false,
        error: { code: 'INVALID_INVITE', message: 'Invitation link is invalid.' },
      });
    }

    if (invite.acceptedAt) {
      return res.status(409).json({
        success: false,
        error: { code: 'INVITE_USED', message: 'This invitation has already been accepted.' },
      });
    }

    if (new Date(invite.expiresAt).getTime() < Date.now()) {
      return res.status(410).json({
        success: false,
        error: { code: 'INVITE_EXPIRED', message: 'This invitation has expired.' },
      });
    }

    const existing = await dataStore.findUserByEmail(invite.email);
    if (existing) {
      return res.status(409).json({
        success: false,
        error: { code: 'EMAIL_EXISTS', message: 'An account already exists for this email.' },
      });
    }

    const passwordHash = await bcrypt.hash(password, 10);
    const user = await dataStore.createUser({
      orgId: invite.orgId,
      email: invite.email,
      passwordHash,
      fullName,
      role: invite.role || 'employee',
      permissions: invite.permissions,
    });

    await dataStore.markInvitationAccepted(invite.id);
    const org = await dataStore.findOrganizationById(invite.orgId);
    const permissions = resolveEffectivePermissions(user.role, user.permissions);
    const jwt = createJwt({ sub: user.id, orgId: user.orgId, role: user.role }, config.jwtSecret);
    setAuthCookie(res, jwt);

    await dataStore.recordAuditLog({
      orgId: invite.orgId,
      actorUserId: user.id,
      actorEmail: user.email,
      actionType: 'org.invite_accepted',
      targetResource: user.email,
      status: 'success',
      ipAddress: req.ip,
    });

    return res.status(201).json({
      success: true,
      data: {
        user: formatPublicUser(user, org, permissions),
        access_token: jwt,
      },
    });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  getAuthStatus,
  issueToken,
  registerOrganization,
  login,
  logout,
  getCurrentSession,
  acceptInvite,
};
