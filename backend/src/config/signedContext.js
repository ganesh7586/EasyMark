/**
 * Signed Internal Tenant Context & Encrypted Org Secrets Bridge (Express -> FastAPI).
 */

const crypto = require('crypto');
const config = require('./environment');
const { encryptSecret } = require('./encryption');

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
    companyEmail = null,
    strictOrgMode = false,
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
    company_email: companyEmail || null,
    strict_org_mode: Boolean(strictOrgMode),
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

function buildEncryptedOrgSecretsHeader(orgSecretsBundle) {
  const encrypted = encryptSecret(JSON.stringify(orgSecretsBundle));
  return {
    'X-EasyMark-Org-Secrets': toBase64Url(JSON.stringify(encrypted)),
  };
}

module.exports = {
  signTenantContext,
  buildEncryptedOrgSecretsHeader,
};
