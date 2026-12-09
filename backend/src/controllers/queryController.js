/**
 * Query Controller
 * Proxies user policy questions to the Python AI service across the secure internal bridge.
 */

const axios = require('axios');
const { Transform } = require('stream');
const config = require('../config/environment');
const dataStore = require('../config/dataStore');
const { buildAiHeaders } = require('../config/internalHeaders');

async function persistProposedAction(req, threadId, proposedAction) {
  if (!proposedAction || !req.user?.authenticated) return proposedAction;
  try {
    const saved = await dataStore.createPendingAction({
      orgId: req.user.orgId,
      userId: req.user.userId,
      threadId: threadId || null,
      toolName: proposedAction.tool_name,
      requiredPermission: proposedAction.required_permission || 'actions.send_email',
      title: proposedAction.title || 'Workspace Action',
      arguments: proposedAction.arguments || {},
    });
    return { ...proposedAction, actionId: saved.id };
  } catch {
    return proposedAction;
  }
}

/**
 * POST /api/query
 * Dispatches a natural language question to the Python RAG engine.
 */
async function handlePolicyQuery(req, res, next) {
  try {
    const { query, top_k = 4, doc_filter = null } = req.body;

    if (!query || typeof query !== 'string' || !query.trim()) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: "Field 'query' must be a non-empty string.",
        },
      });
    }

    const payload = {
      query: query.trim(),
      top_k: Math.min(Math.max(parseInt(top_k, 10) || 4, 1), 10),
      doc_filter: doc_filter ? String(doc_filter).trim() : null,
    };

    const response = await axios.post(`${config.aiServiceUrl}/api/v1/rag/query`, payload, {
      headers: buildAiHeaders(req, { 'Content-Type': 'application/json' }),
      timeout: 60000, // 60-second budget for LLM inference & neural embedding
    });

    return res.status(200).json({
      success: true,
      data: response.data,
    });
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json({
        success: false,
        error: {
          code: 'AI_SERVICE_ERROR',
          message: error.response.data?.detail || 'Downstream AI engine error',
        },
      });
    }

    if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
      return res.status(503).json({
        success: false,
        error: {
          code: 'AI_SERVICE_UNAVAILABLE',
          message: 'The AI compute engine on Port 8000 is unreachable.',
        },
      });
    }

    next(error);
  }
}

/**
 * POST /api/query/agent
 * Executes the full LangGraph orchestrator workflow across RAG, Live MCP Tools, and Hybrid.
 */
async function handleAgentQuery(req, res, next) {
  try {
    const { query, thread_id = null, user_id = 'employee_default' } = req.body;

    if (!query || typeof query !== 'string' || !query.trim()) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: "Field 'query' must be a non-empty string.",
        },
      });
    }

    const effectiveUserId = req.user?.authenticated
      ? req.user.userId
      : user_id ? String(user_id).trim() : 'employee_default';

    const payload = {
      query: query.trim(),
      thread_id: thread_id ? String(thread_id).trim() : null,
      user_id: effectiveUserId,
    };

    const response = await axios.post(`${config.aiServiceUrl}/api/v1/agent/query`, payload, {
      headers: buildAiHeaders(req, { 'Content-Type': 'application/json' }),
      timeout: 60000,
    });

    const responseData = response.data;
    if (responseData?.proposed_action) {
      responseData.proposed_action = await persistProposedAction(
        req,
        payload.thread_id,
        responseData.proposed_action
      );
    }

    return res.status(200).json({
      success: true,
      data: responseData,
    });
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json({
        success: false,
        error: {
          code: 'AI_AGENT_ERROR',
          message: error.response.data?.detail || 'Downstream LangGraph agent error',
        },
      });
    }

    if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
      return res.status(503).json({
        success: false,
        error: {
          code: 'AI_SERVICE_UNAVAILABLE',
          message: 'The AI compute engine on Port 8000 is unreachable.',
        },
      });
    }

    next(error);
  }
}

/**
 * POST /api/query/evaluate
 * Fast diagnostic query evaluation: returns intent, routing decision, confidence, and tools.
 */
async function handleAgentEvaluate(req, res, next) {
  try {
    const { query } = req.body;

    if (!query || typeof query !== 'string' || !query.trim()) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: "Field 'query' must be a non-empty string.",
        },
      });
    }

    const response = await axios.post(
      `${config.aiServiceUrl}/api/v1/agent/evaluate`,
      { query: query.trim() },
      {
        headers: buildAiHeaders(req, { 'Content-Type': 'application/json' }),
        timeout: 5000,
      }
    );

    return res.status(200).json({
      success: true,
      data: response.data,
    });
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json({
        success: false,
        error: {
          code: 'AI_AGENT_ERROR',
          message: error.response.data?.detail || 'Downstream LangGraph evaluation error',
        },
      });
    }

    if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
      return res.status(503).json({
        success: false,
        error: {
          code: 'AI_SERVICE_UNAVAILABLE',
          message: 'The AI compute engine on Port 8000 is unreachable.',
        },
      });
    }

    next(error);
  }
}

/**
 * GET /api/query/threads/:thread_id
 * Retrieves multi-turn conversation checkpoints for a session thread.
 */
async function handleGetThreadHistory(req, res, next) {
  try {
    const { thread_id } = req.params;
    const limit = req.query.limit ? parseInt(req.query.limit, 10) : 20;

    const response = await axios.get(
      `${config.aiServiceUrl}/api/v1/agent/threads/${encodeURIComponent(thread_id)}/history?limit=${limit}`,
      {
        headers: buildAiHeaders(req),
        timeout: 10000,
      }
    );

    return res.status(200).json({
      success: true,
      data: response.data,
    });
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json({
        success: false,
        error: {
          code: 'THREAD_HISTORY_ERROR',
          message: error.response.data?.detail || 'Downstream error fetching thread history',
        },
      });
    }

    if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
      return res.status(503).json({
        success: false,
        error: {
          code: 'AI_SERVICE_UNAVAILABLE',
          message: 'The AI compute engine on Port 8000 is unreachable.',
        },
      });
    }

    next(error);
  }
}

/**
 * DELETE /api/query/threads/:thread_id
 * Deletes all checkpoints and clears conversation memory for a thread.
 */
async function handleDeleteThread(req, res, next) {
  try {
    const { thread_id } = req.params;

    const response = await axios.delete(
      `${config.aiServiceUrl}/api/v1/agent/threads/${encodeURIComponent(thread_id)}`,
      {
        headers: buildAiHeaders(req),
        timeout: 10000,
      }
    );

    return res.status(200).json({
      success: true,
      data: response.data,
    });
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json({
        success: false,
        error: {
          code: 'THREAD_DELETE_ERROR',
          message: error.response.data?.detail || 'Downstream error deleting thread',
        },
      });
    }

    if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
      return res.status(503).json({
        success: false,
        error: {
          code: 'AI_SERVICE_UNAVAILABLE',
          message: 'The AI compute engine on Port 8000 is unreachable.',
        },
      });
    }

    next(error);
  }
}

/**
 * POST /api/query/agent/stream
 * Streams tokens and execution events from downstream FastAPI directly to the client via SSE.
 */
async function handleAgentStreamQuery(req, res, next) {
  try {
    const { query, thread_id = null, user_id = 'employee_default' } = req.body;

    if (!query || typeof query !== 'string' || !query.trim()) {
      return res.status(400).json({
        success: false,
        error: {
          code: 'VALIDATION_ERROR',
          message: "Field 'query' must be a non-empty string.",
        },
      });
    }

    const effectiveUserId = req.user?.authenticated
      ? req.user.userId
      : user_id ? String(user_id).trim() : 'employee_default';

    const payload = {
      query: query.trim(),
      thread_id: thread_id ? String(thread_id).trim() : null,
      user_id: effectiveUserId,
    };

    const downstream = await axios.post(`${config.aiServiceUrl}/api/v1/agent/stream`, payload, {
      headers: buildAiHeaders(req, { 'Content-Type': 'application/json' }),
      responseType: 'stream',
      timeout: 60000,
    });

    res.setHeader('Content-Type', 'text/event-stream');
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');

    let sseBuffer = '';
    const actionInterceptor = new Transform({
      async transform(chunk, _encoding, callback) {
        try {
          sseBuffer += chunk.toString('utf8');
          const parts = sseBuffer.split('\n\n');
          sseBuffer = parts.pop();

          for (const block of parts) {
            if (block.startsWith('event: action\n')) {
              const dataLine = block.split('\n').find((l) => l.startsWith('data: '));
              if (dataLine) {
                try {
                  const parsed = JSON.parse(dataLine.slice(6));
                  const enriched = await persistProposedAction(req, payload.thread_id, parsed);
                  this.push(`event: action\ndata: ${JSON.stringify(enriched)}\n\n`);
                  continue;
                } catch {
                  // Fall through to raw push
                }
              }
            }
            this.push(`${block}\n\n`);
          }
          callback();
        } catch (err) {
          callback(err);
        }
      },
      flush(callback) {
        if (sseBuffer.trim()) {
          this.push(sseBuffer);
        }
        callback();
      },
    });

    downstream.data.pipe(actionInterceptor).pipe(res);

    downstream.data.on('error', (err) => {
      console.error('[Stream Error]', err);
      if (!res.headersSent) {
        res.status(502).json({ success: false, error: 'Stream interrupted' });
      } else {
        res.end();
      }
    });
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json({
        success: false,
        error: {
          code: 'AI_AGENT_ERROR',
          message: 'Downstream LangGraph agent stream error',
        },
      });
    }

    if (error.code === 'ECONNREFUSED' || error.code === 'ENOTFOUND') {
      return res.status(503).json({
        success: false,
        error: {
          code: 'AI_SERVICE_UNAVAILABLE',
          message: 'The AI compute engine on Port 8000 is unreachable.',
        },
      });
    }

    next(error);
  }
}

/**
 * GET /api/query/analytics
 * Retrieve aggregated agent metrics and vector statistics from downstream AI engine.
 */
async function handleGetAnalytics(req, res, next) {
  try {
    const response = await axios.get(`${config.aiServiceUrl}/api/v1/agent/analytics`, {
      headers: buildAiHeaders(req),
      timeout: 10000,
    });
    return res.status(200).json({
      success: true,
      data: response.data,
    });
  } catch (error) {
    if (error.response) {
      return res.status(error.response.status).json({
        success: false,
        error: error.response.data?.detail || 'Downstream analytics error',
      });
    }
    next(error);
  }
}

module.exports = {
  handlePolicyQuery,
  handleAgentQuery,
  handleAgentStreamQuery,
  handleAgentEvaluate,
  handleGetThreadHistory,
  handleDeleteThread,
  handleGetAnalytics,
};
