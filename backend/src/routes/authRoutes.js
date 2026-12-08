/**
 * Gateway Authentication Routes
 */

const express = require('express');
const router = express.Router();
const config = require('../config/environment');
const { createJwt } = require('../middleware/authMiddleware');

// GET /api/auth/status - Inspect gateway auth configuration
router.get('/status', (req, res) => {
  res.status(200).json({
    success: true,
    data: {
      requireAuth: config.requireAuth,
      jwtConfigured: Boolean(config.jwtSecret),
    },
  });
});

// POST /api/auth/token - Issue signed HS256 JWT when JWT_SECRET is configured
router.post('/token', (req, res) => {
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
});

module.exports = router;
