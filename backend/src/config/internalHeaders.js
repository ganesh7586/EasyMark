/**
 * Builds authenticated service-to-service headers forwarded from Express Gateway to FastAPI.
 */

const config = require('./environment');

function buildAiHeaders(req, extra = {}) {
  return {
    'x-internal-key': config.internalApiKey,
    ...(req?.tenantContextHeaders || {}),
    ...extra,
  };
}

module.exports = {
  buildAiHeaders,
};
