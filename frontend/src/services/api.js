/**
 * Gateway API Service
 * Connects React Frontend with Node.js Express Gateway (Port 5000).
 */

import axios from 'axios';

function resolveApiBaseUrl() {
  const configured = import.meta.env.VITE_API_BASE_URL?.trim();
  if (!configured) return '/api';
  const withProtocol = /^https?:\/\//i.test(configured) ? configured : `https://${configured}`;
  return `${withProtocol.replace(/\/+$/, '')}/api`;
}

const API_BASE_URL = resolveApiBaseUrl();

const api = axios.create({
  baseURL: API_BASE_URL,
  timeout: 60000,
  withCredentials: true,
  headers: {
    'Content-Type': 'application/json',
  },
});

// --- Authentication & Organization Onboarding ---
export async function getCurrentSession() {
  const response = await api.get('/auth/me');
  return response.data;
}

export async function loginUser(email, password) {
  const response = await api.post('/auth/login', { email, password });
  return response.data;
}

export async function registerOrganization(payload) {
  const response = await api.post('/auth/register-org', payload);
  return response.data;
}

export async function logoutUser() {
  const response = await api.post('/auth/logout');
  return response.data;
}

export async function acceptInvite(payload) {
  const response = await api.post('/auth/accept-invite', payload);
  return response.data;
}

// --- Team, RBAC & Audit Logs ---
export async function getTeamMembers() {
  const response = await api.get('/org/users');
  return response.data;
}

export async function inviteMember(payload) {
  const response = await api.post('/org/invites', payload);
  return response.data;
}

export async function updateTeamMember(userId, patch) {
  const response = await api.patch(`/org/users/${encodeURIComponent(userId)}`, patch);
  return response.data;
}

export async function getAuditLogs(limit = 100) {
  const response = await api.get(`/org/audit-logs?limit=${limit}`);
  return response.data;
}

// --- Company Integrations ---
export async function listOrgIntegrations() {
  const response = await api.get('/integrations');
  return response.data;
}

export async function connectJiraIntegration(payload) {
  const response = await api.post('/integrations/jira', payload);
  return response.data;
}

export async function connectNotionIntegration(payload) {
  const response = await api.post('/integrations/notion', payload);
  return response.data;
}

export async function connectGmailIntegration(payload) {
  const response = await api.post('/integrations/gmail', payload);
  return response.data;
}

export async function startGmailOAuth(clientId = '', clientSecret = '') {
  const params = new URLSearchParams();
  if (clientId) params.set('clientId', clientId);
  if (clientSecret) params.set('clientSecret', clientSecret);
  const qs = params.toString();
  const response = await api.get(`/integrations/gmail/oauth/start${qs ? `?${qs}` : ''}`);
  return response.data;
}

export async function testOrgIntegration(id) {
  const response = await api.post(`/integrations/${encodeURIComponent(id)}/test`);
  return response.data;
}

export async function disconnectOrgIntegration(id) {
  const response = await api.delete(`/integrations/${encodeURIComponent(id)}`);
  return response.data;
}

// --- Confirmed AI Write Actions ---
export async function confirmAction(actionId, updatedArgs = null) {
  const response = await api.post(`/actions/${encodeURIComponent(actionId)}/confirm`, {
    arguments: updatedArgs,
  });
  return response.data;
}

export async function cancelAction(actionId) {
  const response = await api.post(`/actions/${encodeURIComponent(actionId)}/cancel`);
  return response.data;
}

// --- Assistant & RAG ---
export async function queryAgent(query, threadId = null, userId = 'employee_default') {
  const payload = { query, thread_id: threadId, user_id: userId };
  const response = await api.post('/query/agent', payload);
  return response.data;
}

export async function streamAgentQuery(
  query,
  threadId = null,
  userId = 'employee_default',
  { onMetadata, onChunk, onCitations, onAction, onTrace, onDone, onError } = {}
) {
  try {
    const response = await fetch(`${API_BASE_URL}/query/agent/stream`, {
      method: 'POST',
      credentials: 'include',
      headers: {
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        query,
        thread_id: threadId,
        user_id: userId,
      }),
    });

    if (!response.ok) {
      const err = await response.json().catch(() => ({}));
      throw new Error(err?.error?.message || `HTTP ${response.status}`);
    }

    const reader = response.body.getReader();
    const decoder = new TextDecoder('utf-8');
    let buffer = '';

    const processEventBlock = (eventStr) => {
      if (!eventStr.trim()) return;
      const lines = eventStr.split('\n');
      let eventType = 'message';
      let dataStr = '';

      for (const line of lines) {
        if (line.startsWith('event: ')) {
          eventType = line.slice(7).trim();
        } else if (line.startsWith('data: ')) {
          dataStr = line.slice(6).trim();
        }
      }

      if (dataStr) {
        try {
          const parsed = JSON.parse(dataStr);
          if (eventType === 'metadata' && onMetadata) onMetadata(parsed);
          if (eventType === 'chunk' && onChunk) onChunk(parsed.token);
          if (eventType === 'citations' && onCitations) onCitations(parsed);
          if (eventType === 'action' && onAction) onAction(parsed);
          if (eventType === 'trace' && onTrace) onTrace(parsed.execution_trace);
          if (eventType === 'done' && onDone) onDone(parsed);
        } catch (e) {
          console.warn('Could not parse SSE event payload', e);
        }
      }
    };

    while (true) {
      const { done, value } = await reader.read();
      if (done) {
        if (buffer.trim()) {
          processEventBlock(buffer.replace(/\r\n/g, '\n'));
        }
        break;
      }

      buffer += decoder.decode(value, { stream: true }).replace(/\r\n/g, '\n');
      const events = buffer.split('\n\n');
      buffer = events.pop();

      for (const eventStr of events) {
        processEventBlock(eventStr);
      }
    }
  } catch (error) {
    if (onError) onError(error);
    else throw error;
  }
}

export async function getThreadHistory(threadId) {
  const response = await api.get(`/query/threads/${encodeURIComponent(threadId)}`);
  return response.data;
}

export async function deleteThread(threadId) {
  const response = await api.delete(`/query/threads/${encodeURIComponent(threadId)}`);
  return response.data;
}

export async function getGatewayHealth() {
  const response = await api.get('/health');
  return response.data;
}

export async function listMcpTools() {
  const response = await api.get('/mcp/tools');
  return response.data;
}

export async function callMcpTool(name, toolArgs = {}) {
  const response = await api.post('/mcp/tools/call', {
    name,
    arguments: toolArgs,
  });
  return response.data;
}

export async function getDocuments() {
  const response = await api.get('/documents');
  return response.data;
}

export async function uploadDocument(filename, contentBase64 = null, textContent = null) {
  const response = await api.post('/documents/upload', {
    filename,
    content_base64: contentBase64,
    text_content: textContent,
  });
  return response.data;
}

export async function deleteDocument(docName) {
  const response = await api.delete(`/documents/${encodeURIComponent(docName)}`);
  return response.data;
}

export async function getAnalytics() {
  const response = await api.get('/query/analytics');
  return response.data;
}

export default api;
