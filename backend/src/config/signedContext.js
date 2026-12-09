/**
 * Signed Internal Tenant Context Bridge (Express -> FastAPI).
 * Signs verified orgId/userId/role/permissions headers using HMAC-SHA256.
 */

const crypto = require('crypto');
const config = require('./environment');

function toBase64Url(input) {
  return Buffer.from(input, 'utf8')
    .toString('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');
}

function signTenantContext(
  {
    orgId = 'default_org',
    userId = 'employee_default',
    role = 'employee',
    permissions = [],
    allowedSources = ['docs', 'gmail', 'notion', 'jira'],
  } = {},
  ttlSeconds = 60,
  secretOverride = null
) {
  const now = Math.floor(Date.now() / 1000);
  const payload = {
    org_id: String(orgId),
    user_id: String(userId),
    role: String(role),
    permissions: Array.isArray(permissions) ? permissions : [],
    allowed_sources: Array.isArray(allowedSources) ? allowedSources : [],
    iat: now,
    exp: now + ttlSeconds,
  };

  const encoded = toBase64Url(JSON.stringify(payload));
  const secret = secretOverride || config.internalApiKey;
  const signature = crypto
    .createHmac('sha256', secret)
    .update(encoded)
    .digest('base64')
    .replace(/=/g, '')
    .replace(/\+/g, '-')
    .replace(/\//g, '_');

  return {
    'X-EasyMark-Context': encoded,
    'X-EasyMark-Signature': signature,
  };
}

module.exports = {
  signTenantContext,
};
