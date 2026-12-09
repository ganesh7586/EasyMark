/**
 * Organization Integrations Routes (/api/integrations)
 */

const express = require('express');
const router = express.Router();
const { requireAuthenticated } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/rbacMiddleware');
const {
  listOrgIntegrations,
  connectJira,
  connectNotion,
  connectGmailManual,
  startGmailOAuth,
  handleGmailOAuthCallback,
  testOrgIntegration,
  disconnectIntegration,
} = require('../controllers/integrationController');

// Google OAuth callback does not require cookie header when state HMAC validates
router.get('/gmail/oauth/callback', handleGmailOAuthCallback);

router.get('/', requireAuthenticated, listOrgIntegrations);
router.get('/gmail/oauth/start', requireAuthenticated, requirePermission('integrations.manage'), startGmailOAuth);
router.post('/gmail', requireAuthenticated, requirePermission('integrations.manage'), connectGmailManual);
router.post('/jira', requireAuthenticated, requirePermission('integrations.manage'), connectJira);
router.post('/notion', requireAuthenticated, requirePermission('integrations.manage'), connectNotion);
router.post('/:id/test', requireAuthenticated, testOrgIntegration);
router.delete('/:id', requireAuthenticated, requirePermission('integrations.manage'), disconnectIntegration);

module.exports = router;
