/**
 * Confirmed Action Execution Routes (/api/actions)
 */

const express = require('express');
const router = express.Router();
const { requireAuthenticated } = require('../middleware/authMiddleware');
const { confirmAndExecuteAction, cancelPendingAction } = require('../controllers/actionController');

router.post('/:actionId/confirm', requireAuthenticated, confirmAndExecuteAction);
router.post('/:actionId/cancel', requireAuthenticated, cancelPendingAction);

module.exports = router;
