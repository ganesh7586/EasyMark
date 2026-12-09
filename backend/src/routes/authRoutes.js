/**
 * Gateway Authentication Routes
 */

const express = require('express');
const router = express.Router();
const { optionalAuth } = require('../middleware/authMiddleware');
const {
  getAuthStatus,
  issueToken,
  registerOrganization,
  login,
  logout,
  getCurrentSession,
  acceptInvite,
} = require('../controllers/authController');

router.get('/status', getAuthStatus);
router.post('/token', issueToken);
router.post('/register-org', registerOrganization);
router.post('/login', login);
router.post('/logout', logout);
router.get('/me', optionalAuth, getCurrentSession);
router.post('/accept-invite', acceptInvite);

module.exports = router;
