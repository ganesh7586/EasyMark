/**
 * Application Environment Configuration
 * Validates and exposes validated environment variables for the Express Gateway.
 */

const crypto = require('crypto');
const path = require('path');
const dotenv = require('dotenv');

// Load .env file from backend root
dotenv.config({ path: path.resolve(__dirname, '../../.env') });

const requiredVariables = ['INTERNAL_API_KEY'];

// Fail-fast verification for critical security configuration
for (const varName of requiredVariables) {
  if (!process.env[varName]) {
    throw new Error(
      `[FATAL CONFIG ERROR] Missing required environment variable: ${varName}. ` +
      `Check your backend/.env configuration file.`
    );
  }
}

function normalizeServiceUrl(rawUrl) {
  const cleaned = (rawUrl || 'http://localhost:8000').trim().replace(/\/+$/, '');
  return /^https?:\/\//i.test(cleaned) ? cleaned : `https://${cleaned}`;
}

const nodeEnv = process.env.NODE_ENV || 'development';
const isProduction = nodeEnv === 'production';
const internalApiKey = process.env.INTERNAL_API_KEY;

function resolveSecret(envVarName, devSuffix) {
  const value = (process.env[envVarName] || '').trim();
  if (value) return value;
  if (isProduction) {
    throw new Error(`[FATAL CONFIG ERROR] Missing required production variable: ${envVarName}`);
  }
  return crypto.createHash('sha256').update(`${internalApiKey}:${devSuffix}`).digest('hex');
}

const config = Object.freeze({
  port: parseInt(process.env.PORT, 10) || 5000,
  nodeEnv,
  isProduction,
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  aiServiceUrl: normalizeServiceUrl(process.env.AI_SERVICE_URL),
  internalApiKey,
  mongodbUri: (process.env.MONGODB_URI || '').trim(),
  mongodbDbName: (process.env.MONGODB_DB_NAME || 'company_intelligence').trim(),
  jwtSecret: resolveSecret('JWT_SECRET', 'dev-jwt'),
  integrationEncryptionKey: resolveSecret('INTEGRATION_ENCRYPTION_KEY', 'dev-enc'),
  requireAuth: process.env.REQUIRE_AUTH === 'true',
  requireTenantContext: process.env.REQUIRE_TENANT_CONTEXT === 'true',
  cookieSecure: process.env.COOKIE_SECURE === 'true' || isProduction,
  slackSigningSecret: process.env.SLACK_SIGNING_SECRET || '',
  teamsWebhookSecret: process.env.TEAMS_WEBHOOK_SECRET || '',
});

module.exports = config;
