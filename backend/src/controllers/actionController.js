/**
 * Confirmed AI Write Actions Controller (/api/actions).
 * Enforces RBAC permission re-checks, single-use confirmation locks, and audit logging.
 */

const axios = require('axios');
const config = require('../config/environment');
const dataStore = require('../config/dataStore');
const { buildAiHeaders } = require('../config/internalHeaders');

async function confirmAndExecuteAction(req, res, next) {
  try {
    const { actionId } = req.params;
    const action = await dataStore.findPendingAction(actionId, req.user.orgId);

    if (!action) {
      return res.status(404).json({
        success: false,
        error: { code: 'ACTION_NOT_FOUND', message: 'Pending action not found for your organization.' },
      });
    }

    if (action.userId !== req.user.userId && req.user.role !== 'company_admin' && req.user.role !== 'super_admin') {
      return res.status(403).json({
        success: false,
        error: { code: 'FORBIDDEN', message: 'You can only confirm your own drafted actions.' },
      });
    }

    if (action.status !== 'pending') {
      return res.status(409).json({
        success: false,
        error: { code: 'ACTION_ALREADY_PROCESSED', message: `This action has already been ${action.status}.` },
      });
    }

    if (new Date(action.expiresAt).getTime() < Date.now()) {
      await dataStore.updatePendingActionStatus(action.id, req.user.orgId, 'expired');
      return res.status(410).json({
        success: false,
        error: { code: 'ACTION_EXPIRED', message: 'This confirmation draft expired. Ask the assistant to generate a fresh draft.' },
      });
    }

    const perms = Array.isArray(req.user.permissions) ? req.user.permissions : [];
    if (req.user.role !== 'super_admin' && !perms.includes(action.requiredPermission)) {
      await dataStore.recordAuditLog({
        orgId: req.user.orgId,
        actorUserId: req.user.userId,
        actorEmail: req.user.email,
        actionType: `action.denied.${action.toolName}`,
        targetResource: action.id,
        status: 'denied',
        metadata: { requiredPermission: action.requiredPermission },
        ipAddress: req.ip,
      });

      return res.status(403).json({
        success: false,
        error: {
          code: 'FORBIDDEN',
          message: `Missing permission '${action.requiredPermission}' required to execute this action.`,
        },
      });
    }

    // Allow bounded user edits to recipient/subject/body before delivery
    const finalArguments = { ...action.arguments };
    if (action.toolName === 'gmail_send_email' && req.body?.arguments) {
      if (typeof req.body.arguments.to === 'string' && req.body.arguments.to.trim()) {
        finalArguments.to = req.body.arguments.to.trim();
      }
      if (typeof req.body.arguments.subject === 'string' && req.body.arguments.subject.trim()) {
        finalArguments.subject = req.body.arguments.subject.trim();
      }
      if (typeof req.body.arguments.body === 'string' && req.body.arguments.body.trim()) {
        finalArguments.body = req.body.arguments.body.trim();
      }
    }

    const aiResponse = await axios.post(
      `${config.aiServiceUrl}/api/v1/actions/execute`,
      {
        tool_name: action.toolName,
        arguments: finalArguments,
      },
      {
        headers: buildAiHeaders(req, { 'Content-Type': 'application/json' }),
        timeout: 20000,
      }
    );

    const execPayload = aiResponse.data;
    const newStatus = execPayload?.success ? 'executed' : 'failed';
    const updated = await dataStore.updatePendingActionStatus(
      action.id,
      req.user.orgId,
      newStatus,
      execPayload?.result || execPayload,
      finalArguments
    );

    await dataStore.recordAuditLog({
      orgId: req.user.orgId,
      actorUserId: req.user.userId,
      actorEmail: req.user.email,
      actionType: `action.${action.toolName}`,
      targetResource: finalArguments.to || finalArguments.summary || action.id,
      status: execPayload?.success ? 'success' : 'error',
      metadata: {
        actionId: action.id,
        toolName: action.toolName,
        result: execPayload?.result,
      },
      ipAddress: req.ip,
    });

    if (!execPayload?.success) {
      return res.status(400).json({
        success: false,
        error: {
          code: execPayload?.result?.error || 'ACTION_EXECUTION_FAILED',
          message: execPayload?.result?.message || 'Action execution failed.',
        },
        data: updated,
      });
    }

    return res.status(200).json({
      success: true,
      data: updated,
    });
  } catch (err) {
    return next(err);
  }
}

async function cancelPendingAction(req, res, next) {
  try {
    const { actionId } = req.params;
    const action = await dataStore.findPendingAction(actionId, req.user.orgId);

    if (!action) {
      return res.status(404).json({
        success: false,
        error: { code: 'ACTION_NOT_FOUND', message: 'Pending action not found.' },
      });
    }

    if (action.status !== 'pending') {
      return res.status(409).json({
        success: false,
        error: { code: 'ACTION_ALREADY_PROCESSED', message: `Action already ${action.status}.` },
      });
    }

    const updated = await dataStore.updatePendingActionStatus(action.id, req.user.orgId, 'cancelled');
    await dataStore.recordAuditLog({
      orgId: req.user.orgId,
      actorUserId: req.user.userId,
      actorEmail: req.user.email,
      actionType: `action.${action.toolName}.cancelled`,
      targetResource: action.id,
      status: 'success',
      ipAddress: req.ip,
    });

    return res.status(200).json({ success: true, data: updated });
  } catch (err) {
    return next(err);
  }
}

module.exports = {
  confirmAndExecuteAction,
  cancelPendingAction,
};
