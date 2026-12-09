/**
 * Gateway Authentication Middleware (HS256 JWT + HttpOnly Cookie + Bearer Support).
 */

const crypto = require('crypto');
const config = require('../config/environment');
const dataStore = require('../config/dataStore');
const { decryptSecret } = require('../config/encryption');
const { resolveEffectivePermissions, getAllowedSources } = require('../config/permissions');
const { signTenantContext, buildEncryptedOrgSecretsHeader } = require('../config/signedContext');

const AUTH_COOKIE_NAME = 'easymark_token';

function base64UrlEncode(input) {
  return Buffer.from(input)
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function base64UrlDecode(str) {
  const padded = str.replace(/-/g, '+').replace(/_/g, '/') + '==='.slice((str.length + 3) % 4);
  return Buffer.from(padded, 'base64').toString('utf8');
}

function createJwt(payload, secret, expiresInSeconds = 86400 * 7) {
  const header = base64UrlEncode(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const now = Math.floor(Date.now() / 1000);
  const fullPayload = base64UrlEncode(
    JSON.stringify({ ...payload, iat: now, exp: now + expiresInSeconds })
  );
  const signingInput = `${header}.${fullPayload}`;
  const sig = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
  return `${signingInput}.${sig}`;
}

function verifyJwt(token, secret) {
  if (!token || !secret || typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;

  const [headerB64, payloadB64, sigB64] = parts;
  const signingInput = `${headerB64}.${payloadB64}`;
  const expectedSig = crypto
    .createHmac('sha256', secret)
    .update(signingInput)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  const sigBuf = Buffer.from(sigB64);
  const expBuf = Buffer.from(expectedSig);
  if (sigBuf.length !== expBuf.length || !crypto.timingSafeEqual(sigBuf, expBuf)) {
    return null;
  }

  try {
    const payload = JSON.parse(base64UrlDecode(payloadB64));
    const now = Math.floor(Date.now() / 1000);
    if (payload.exp && payload.exp < now) return null;
    return payload;
  } catch {
    return null;
  }
}

function extractTokenFromRequest(req) {
  const authHeader = req.headers.authorization || '';
  if (authHeader.startsWith('Bearer ')) {
    return authHeader.slice(7).trim();
  }
  if (req.cookies && req.cookies[AUTH_COOKIE_NAME]) {
    return String(req.cookies[AUTH_COOKIE_NAME]).trim();
  }
  return null;
}

async function resolveSessionFromToken(token) {
  const decoded = verifyJwt(token, config.jwtSecret);
  if (!decoded) return null;

  const userId = String(decoded.sub || decoded.userId || '');
  if (userId) {
    const dbUser = await dataStore.findUserById(userId);
    if (dbUser) {
      if (dbUser.status === 'disabled') {
        return { disabled: true };
      }
      const org = await dataStore.findOrganizationById(dbUser.orgId);
      const permissions = resolveEffectivePermissions(dbUser.role, dbUser.permissions);
      return {
        authenticated: true,
        userId: dbUser.id,
        orgId: dbUser.orgId,
        orgName: org?.name || 'Organization',
        orgSlug: org?.slug || '',
        orgPrimaryEmail: org?.primaryEmail || '',
        email: dbUser.email,
        fullName: dbUser.fullName,
        role: dbUser.role,
        permissions,
        allowedSources: getAllowedSources(permissions),
      };
    }
  }

  // Fallback for stateless /api/auth/token service tokens
  const role = String(decoded.role || 'employee');
  const permissions = resolveEffectivePermissions(role, decoded.permissions);
  return {
    authenticated: true,
    userId: userId || 'employee_default',
    orgId: String(decoded.orgId || 'default_org'),
    orgName: decoded.orgName || 'Default Workspace',
    email: decoded.email || '',
    fullName: decoded.fullName || userId || 'Workspace User',
    role,
    permissions,
    allowedSources: getAllowedSources(permissions),
  };
}

async function attachTenantContext(req, userSession) {
  req.user = userSession;
  const isRealTenant = Boolean(userSession.authenticated && userSession.orgId && userSession.orgId !== 'default_org');

  const ctxHeaders = signTenantContext({
    orgId: userSession.orgId || 'default_org',
    userId: userSession.userId || 'employee_default',
    role: userSession.role || 'employee',
    permissions: userSession.permissions || [],
    allowedSources: userSession.allowedSources || ['docs', 'gmail', 'notion', 'jira'],
    companyEmail: userSession.orgPrimaryEmail || null,
    strictOrgMode: isRealTenant,
  });

  if (isRealTenant) {
    try {
      const orgIntegrations = await dataStore.listIntegrationsByOrg(userSession.orgId);
      const credentials = {};
      for (const item of orgIntegrations) {
        if (item.status === 'disconnected' || !item.encryptedCredentials) continue;
        try {
          const decrypted = JSON.parse(decryptSecret(item.encryptedCredentials));
          if (item.provider === 'gmail' && !credentials.gmail) {
            credentials.gmail = { ...decrypted, mailbox_email: item.accountEmailOrWorkspace };
          } else if (item.provider === 'jira' && !credentials.jira) {
            credentials.jira = decrypted;
          } else if (item.provider === 'notion' && !credentials.notion) {
            credentials.notion = decrypted;
          }
        } catch {
          // Ignore corrupt single record
        }
      }

      const secretHeaders = buildEncryptedOrgSecretsHeader({
        company_email: userSession.orgPrimaryEmail || credentials.gmail?.mailbox_email || null,
        strict_org_mode: true,
        credentials,
      });
      req.tenantContextHeaders = { ...ctxHeaders, ...secretHeaders };
      return;
    } catch {
      // Fallback to signed context headers only
    }
  }

  req.tenantContextHeaders = ctxHeaders;
}

async function optionalAuth(req, res, next) {
  const token = extractTokenFromRequest(req);
  if (!token) {
    req.user = null;
    return next();
  }
  try {
    const session = await resolveSessionFromToken(token);
    if (!session || session.disabled) {
      req.user = null;
      return next();
    }
    await attachTenantContext(req, session);
    return next();
  } catch (err) {
    req.user = null;
    return next();
  }
}

async function requireAuthenticated(req, res, next) {
  const token = extractTokenFromRequest(req);
  if (!token) {
    return res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Please sign in to continue.' },
    });
  }

  try {
    const session = await resolveSessionFromToken(token);
    if (!session) {
      return res.status(401).json({
        success: false,
        error: { code: 'INVALID_TOKEN', message: 'Session token is invalid or expired.' },
      });
    }
    if (session.disabled) {
      return res.status(403).json({
        success: false,
        error: { code: 'ACCOUNT_DISABLED', message: 'This user account has been disabled.' },
      });
    }
    await attachTenantContext(req, session);
    return next();
  } catch (err) {
    return next(err);
  }
}

async function authenticateGatewayRequest(req, res, next) {
  const token = extractTokenFromRequest(req);
  if (token) {
    try {
      const session = await resolveSessionFromToken(token);
      if (!session) {
        return res.status(401).json({
          success: false,
          error: { code: 'INVALID_TOKEN', message: 'Bearer or session token is invalid or expired.' },
        });
      }
      if (session.disabled) {
        return res.status(403).json({
          success: false,
          error: { code: 'ACCOUNT_DISABLED', message: 'This user account has been disabled.' },
        });
      }
      attachTenantContext(req, session);
      return next();
    } catch (err) {
      return next(err);
    }
  }

  if (config.requireAuth) {
    return res.status(401).json({
      success: false,
      error: { code: 'UNAUTHORIZED', message: 'Authentication required. Sign in or provide Bearer JWT.' },
    });
  }

  // Open single-tenant fallback for non-authenticated dev & E2E probes
  const fallbackSession = {
    authenticated: false,
    userId: req.body?.user_id || 'employee_default',
    orgId: 'default_org',
    role: 'company_admin',
    permissions: resolveEffectivePermissions('company_admin'),
    allowedSources: ['docs', 'gmail', 'notion', 'jira'],
    authMode: 'open',
  };
  await attachTenantContext(req, fallbackSession);
  return next();
}

module.exports = {
  AUTH_COOKIE_NAME,
  createJwt,
  verifyJwt,
  optionalAuth,
  requireAuthenticated,
  authenticateGatewayRequest,
};
