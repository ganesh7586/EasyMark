/**
 * Organization Management & RBAC Routes (/api/org)
 */

const express = require('express');
const router = express.Router();
const { requireAuthenticated } = require('../middleware/authMiddleware');
const { requirePermission } = require('../middleware/rbacMiddleware');
const {
  getOrganizationDetails,
  listTeamMembers,
  inviteTeamMember,
  updateTeamMember,
  listAuditLogs,
} = require('../controllers/orgController');

router.get('/', requireAuthenticated, getOrganizationDetails);
router.get('/users', requireAuthenticated, requirePermission('org.manage_team'), listTeamMembers);
router.post('/invites', requireAuthenticated, requirePermission('org.manage_team'), inviteTeamMember);
router.patch('/users/:userId', requireAuthenticated, requirePermission('org.manage_team'), updateTeamMember);
router.get('/audit-logs', requireAuthenticated, requirePermission('audit.view'), listAuditLogs);

module.exports = router;
