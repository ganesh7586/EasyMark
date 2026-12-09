import React, { useState, useEffect, useMemo } from 'react';
import {
  Briefcase,
  FileCode,
  Mail,
  Database,
  Play,
  Loader2,
  CheckCircle2,
  AlertCircle,
  Search,
  RefreshCw,
  Trash2,
  Plus,
} from 'lucide-react';
import {
  listMcpTools,
  getGatewayHealth,
  listOrgIntegrations,
  connectJiraIntegration,
  connectNotionIntegration,
  connectGmailIntegration,
  startGmailOAuth,
  testOrgIntegration,
  disconnectOrgIntegration,
} from '../services/api';
import { useAuth } from '../context/AuthContext';

export default function IntegrationsView({ onNotify }) {
  const { hasPermission } = useAuth();
  const canManage = hasPermission('integrations.manage');

  const [orgIntegrations, setOrgIntegrations] = useState([]);
  const [tools, setTools] = useState([]);
  const [healthData, setHealthData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [toolFilter, setToolFilter] = useState('');
  const [activeForm, setActiveForm] = useState(null); // 'gmail' | 'jira' | 'notion' | null
  const [submitting, setSubmitting] = useState(false);
  const [testResults, setTestResults] = useState({});

  const [gmailForm, setGmailForm] = useState({
    accountLabel: 'Company Inbox',
    clientId: '',
    clientSecret: '',
    refreshToken: '',
  });
  const [jiraForm, setJiraForm] = useState({
    baseUrl: '',
    email: '',
    apiToken: '',
    projectKey: 'KAN',
  });
  const [notionForm, setNotionForm] = useState({
    accountLabel: 'Company Notion',
    apiKey: '',
    databaseId: '',
  });

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [intRes, toolsRes, healthRes] = await Promise.all([
        listOrgIntegrations().catch(() => null),
        listMcpTools().catch(() => null),
        getGatewayHealth().catch(() => null),
      ]);
      if (intRes?.success && Array.isArray(intRes.data)) {
        setOrgIntegrations(intRes.data);
      }
      if (toolsRes?.tools && Array.isArray(toolsRes.tools)) {
        setTools(toolsRes.tools);
      }
      if (healthRes) {
        setHealthData(healthRes);
      }
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadData();
  }, []);

  const handleConnectGmail = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await connectGmailIntegration(gmailForm);
      if (res?.success) {
        onNotify?.({
          type: 'success',
          title: 'Company Gmail connected',
          message: `Connected ${res.data.accountEmailOrWorkspace}.`,
        });
        setActiveForm(null);
        setGmailForm({ accountLabel: 'Company Inbox', clientId: '', clientSecret: '', refreshToken: '' });
        await loadData();
      }
    } catch (err) {
      onNotify?.({
        type: 'error',
        title: 'Gmail connection failed',
        message: err?.response?.data?.error?.message || err.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleOAuthPopup = async () => {
    try {
      const res = await startGmailOAuth(gmailForm.clientId, gmailForm.clientSecret);
      if (res?.data?.authUrl) {
        window.location.href = res.data.authUrl;
      }
    } catch (err) {
      onNotify?.({
        type: 'error',
        title: 'OAuth start failed',
        message: err?.response?.data?.error?.message || err.message,
      });
    }
  };

  const handleConnectJira = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await connectJiraIntegration(jiraForm);
      if (res?.success) {
        onNotify?.({
          type: 'success',
          title: 'Company Jira connected',
          message: `Connected ${res.data.accountEmailOrWorkspace}.`,
        });
        setActiveForm(null);
        await loadData();
      }
    } catch (err) {
      onNotify?.({
        type: 'error',
        title: 'Jira connection failed',
        message: err?.response?.data?.error?.message || err.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleConnectNotion = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    try {
      const res = await connectNotionIntegration(notionForm);
      if (res?.success) {
        onNotify?.({
          type: 'success',
          title: 'Company Notion connected',
          message: `Connected ${res.data.accountLabel}.`,
        });
        setActiveForm(null);
        await loadData();
      }
    } catch (err) {
      onNotify?.({
        type: 'error',
        title: 'Notion connection failed',
        message: err?.response?.data?.error?.message || err.message,
      });
    } finally {
      setSubmitting(false);
    }
  };

  const handleTest = async (item) => {
    setTestResults((prev) => ({ ...prev, [item.id]: { status: 'running' } }));
    try {
      const res = await testOrgIntegration(item.id);
      const ms = res?.data?.latencyMs;
      setTestResults((prev) => ({
        ...prev,
        [item.id]: { status: 'ok', message: `Verified live read in ${ms} ms` },
      }));
      onNotify?.({ type: 'success', message: `${item.provider.toUpperCase()} verified (${ms} ms).` });
    } catch (err) {
      const msg = err?.response?.data?.error?.message || err.message;
      setTestResults((prev) => ({ ...prev, [item.id]: { status: 'error', message: msg } }));
      onNotify?.({ type: 'error', message: msg });
    }
  };

  const handleDisconnect = async (item) => {
    try {
      await disconnectOrgIntegration(item.id);
      onNotify?.({ type: 'info', message: `Disconnected ${item.accountEmailOrWorkspace}.` });
      await loadData();
    } catch (err) {
      onNotify?.({ type: 'error', message: err?.response?.data?.error?.message || err.message });
    }
  };

  const filteredTools = useMemo(() => {
    const q = toolFilter.trim().toLowerCase();
    return tools.filter(
      (t) =>
        !q ||
        t.name?.toLowerCase().includes(q) ||
        t.description?.toLowerCase().includes(q)
    );
  }, [tools, toolFilter]);

  const dbInfo = healthData?.services?.aiService?.data?.database;

  const providerIcon = (provider) => {
    if (provider === 'jira') return <Briefcase className="w-4 h-4 text-[#2563EB]" />;
    if (provider === 'notion') return <FileCode className="w-4 h-4 text-amber-600" />;
    return <Mail className="w-4 h-4 text-rose-600" />;
  };

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-zinc-950 tracking-tight">
              Company Integrations
            </h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Shared company connectors stored encrypted per organization (never exposed to employees)
            </p>
          </div>
          <div className="flex items-center space-x-2">
            {canManage && (
              <>
                <button
                  type="button"
                  onClick={() => setActiveForm(activeForm === 'gmail' ? null : 'gmail')}
                  className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800"
                >
                  <Plus className="w-3.5 h-3.5 text-rose-600" />
                  <span>Connect Gmail</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveForm(activeForm === 'jira' ? null : 'jira')}
                  className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800"
                >
                  <Plus className="w-3.5 h-3.5 text-[#2563EB]" />
                  <span>Connect Jira</span>
                </button>
                <button
                  type="button"
                  onClick={() => setActiveForm(activeForm === 'notion' ? null : 'notion')}
                  className="inline-flex items-center space-x-1 px-2.5 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800"
                >
                  <Plus className="w-3.5 h-3.5 text-amber-600" />
                  <span>Connect Notion</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={loadData}
              disabled={isLoading}
              className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700"
            >
              <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
              <span>Refresh</span>
            </button>
          </div>
        </div>

        {/* Connect Gmail Form */}
        {canManage && activeForm === 'gmail' && (
          <form onSubmit={handleConnectGmail} className="border border-zinc-200 rounded-xl bg-white p-5 space-y-3 text-xs">
            <div className="flex items-center justify-between">
              <h2 className="font-semibold text-sm text-zinc-950">Connect Company Gmail Mailbox</h2>
              <button
                type="button"
                onClick={handleOAuthPopup}
                className="px-3 py-1.5 rounded-lg border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 font-medium text-zinc-800"
              >
                Authorize with Google OAuth (Read + Send)
              </button>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="text"
                placeholder="Mailbox label (e.g. Engineering Inbox)"
                value={gmailForm.accountLabel}
                onChange={(e) => setGmailForm((f) => ({ ...f, accountLabel: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-zinc-200"
              />
              <input
                type="text"
                placeholder="Google OAuth Client ID (optional if set on server)"
                value={gmailForm.clientId}
                onChange={(e) => setGmailForm((f) => ({ ...f, clientId: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-zinc-200 font-mono"
              />
              <input
                type="password"
                placeholder="Google OAuth Client Secret"
                value={gmailForm.clientSecret}
                onChange={(e) => setGmailForm((f) => ({ ...f, clientSecret: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-zinc-200 font-mono"
              />
              <input
                type="password"
                placeholder="OAuth Refresh Token (1//0...)"
                value={gmailForm.refreshToken}
                onChange={(e) => setGmailForm((f) => ({ ...f, refreshToken: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-zinc-200 font-mono"
              />
            </div>
            <div className="flex justify-end space-x-2">
              <button type="button" onClick={() => setActiveForm(null)} className="px-3 py-1.5 rounded-lg border border-zinc-200">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-[#2563EB] text-white font-medium">
                {submitting ? 'Verifying…' : 'Verify & Save Mailbox'}
              </button>
            </div>
          </form>
        )}

        {/* Connect Jira Form */}
        {canManage && activeForm === 'jira' && (
          <form onSubmit={handleConnectJira} className="border border-zinc-200 rounded-xl bg-white p-5 space-y-3 text-xs">
            <h2 className="font-semibold text-sm text-zinc-950">Connect Company Atlassian Jira</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="url"
                required
                placeholder="https://your-company.atlassian.net"
                value={jiraForm.baseUrl}
                onChange={(e) => setJiraForm((f) => ({ ...f, baseUrl: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-zinc-200"
              />
              <input
                type="email"
                required
                placeholder="Jira admin email"
                value={jiraForm.email}
                onChange={(e) => setJiraForm((f) => ({ ...f, email: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-zinc-200"
              />
              <input
                type="password"
                required
                placeholder="Atlassian API Token (ATATT...)"
                value={jiraForm.apiToken}
                onChange={(e) => setJiraForm((f) => ({ ...f, apiToken: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-zinc-200 font-mono"
              />
              <input
                type="text"
                placeholder="Default Project Key (e.g. KAN)"
                value={jiraForm.projectKey}
                onChange={(e) => setJiraForm((f) => ({ ...f, projectKey: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-zinc-200 font-mono uppercase"
              />
            </div>
            <div className="flex justify-end space-x-2">
              <button type="button" onClick={() => setActiveForm(null)} className="px-3 py-1.5 rounded-lg border border-zinc-200">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-[#2563EB] text-white font-medium">
                {submitting ? 'Verifying…' : 'Verify & Save Jira'}
              </button>
            </div>
          </form>
        )}

        {/* Connect Notion Form */}
        {canManage && activeForm === 'notion' && (
          <form onSubmit={handleConnectNotion} className="border border-zinc-200 rounded-xl bg-white p-5 space-y-3 text-xs">
            <h2 className="font-semibold text-sm text-zinc-950">Connect Company Notion Workspace</h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <input
                type="password"
                required
                placeholder="Notion Internal Integration Secret (ntn_...)"
                value={notionForm.apiKey}
                onChange={(e) => setNotionForm((f) => ({ ...f, apiKey: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-zinc-200 font-mono"
              />
              <input
                type="text"
                placeholder="Default Database ID (optional)"
                value={notionForm.databaseId}
                onChange={(e) => setNotionForm((f) => ({ ...f, databaseId: e.target.value }))}
                className="px-3 py-2 rounded-lg border border-zinc-200 font-mono"
              />
            </div>
            <div className="flex justify-end space-x-2">
              <button type="button" onClick={() => setActiveForm(null)} className="px-3 py-1.5 rounded-lg border border-zinc-200">
                Cancel
              </button>
              <button type="submit" disabled={submitting} className="px-4 py-1.5 rounded-lg bg-[#2563EB] text-white font-medium">
                {submitting ? 'Verifying…' : 'Verify & Save Notion'}
              </button>
            </div>
          </form>
        )}

        {/* Connected Organization Accounts */}
        <div className="border border-zinc-200 rounded-xl bg-white divide-y divide-zinc-200 overflow-hidden">
          {orgIntegrations.length === 0 ? (
            <div className="p-6 text-center text-xs text-zinc-500">
              No company integrations connected yet.{' '}
              {canManage
                ? 'Use the Connect Gmail, Connect Jira, or Connect Notion buttons above.'
                : 'Ask your Company Admin to connect your organization sources.'}
            </div>
          ) : (
            orgIntegrations.map((item) => {
              const probe = testResults[item.id];
              const canSend = (item.scopes || []).some((s) => s.includes('gmail.send'));
              return (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start space-x-3">
                    <div className="p-2 rounded-lg border border-zinc-200 bg-zinc-50 mt-0.5">
                      {providerIcon(item.provider)}
                    </div>
                    <div className="space-y-1">
                      <div className="flex items-center space-x-2">
                        <span className="text-sm font-medium text-zinc-950">
                          {item.accountLabel}
                        </span>
                        <span className="px-1.5 py-0.5 rounded bg-emerald-50 border border-emerald-200 text-[10px] font-medium text-emerald-700">
                          {item.status}
                        </span>
                        {item.provider === 'gmail' && (
                          <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[10px] text-zinc-600">
                            {canSend ? 'Read + Send' : 'Read-only (add gmail.send to deliver emails)'}
                          </span>
                        )}
                      </div>
                      <p className="text-xs text-zinc-600 font-mono">{item.accountEmailOrWorkspace}</p>

                      {probe && probe.status !== 'running' && (
                        <div
                          className={`inline-flex items-center space-x-1 text-[11px] ${
                            probe.status === 'ok' ? 'text-emerald-700' : 'text-rose-600'
                          }`}
                        >
                          {probe.status === 'ok' ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <AlertCircle className="w-3.5 h-3.5" />
                          )}
                          <span>{probe.message}</span>
                        </div>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center space-x-2">
                    <button
                      type="button"
                      disabled={probe?.status === 'running'}
                      onClick={() => handleTest(item)}
                      className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800"
                    >
                      {probe?.status === 'running' ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Play className="w-3 h-3 text-zinc-500" />
                      )}
                      <span>Test</span>
                    </button>

                    {canManage && (
                      <button
                        type="button"
                        onClick={() => handleDisconnect(item)}
                        className="p-1.5 rounded-lg text-zinc-400 hover:text-rose-600 hover:bg-rose-50"
                        title="Disconnect"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {/* Vector Store Row */}
          <div className="p-4 flex items-center justify-between gap-4 bg-zinc-50/40">
            <div className="flex items-start space-x-3">
              <div className="p-2 rounded-lg border border-zinc-200 bg-white mt-0.5">
                <Database className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="space-y-0.5">
                <div className="flex items-center space-x-2">
                  <span className="text-sm font-medium text-zinc-950">Document Index Store</span>
                  <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[10px] font-medium text-zinc-700">
                    {dbInfo?.connected ? 'Connected' : 'Local Mode'}
                  </span>
                </div>
                {dbInfo && (
                  <p className="text-[11px] text-zinc-500 tabular-nums">
                    {dbInfo.total_documents_indexed ?? 0} documents · {dbInfo.total_chunks_stored ?? 0} sections
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Registered Tool Catalog */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-zinc-900">
              Available Workspace Tools ({tools.length})
            </h2>
            <div className="relative w-full sm:w-64">
              <Search className="w-3.5 h-3.5 text-zinc-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={toolFilter}
                onChange={(e) => setToolFilter(e.target.value)}
                placeholder="Filter tools…"
                className="w-full pl-8 pr-3 py-1.5 rounded-lg border border-zinc-200 bg-white text-xs text-zinc-900 placeholder-zinc-400 focus:outline-none focus:border-[#2563EB]"
              />
            </div>
          </div>

          <div className="border border-zinc-200 rounded-xl bg-white overflow-hidden">
            <div className="overflow-x-auto">
              <table className="w-full text-left border-collapse">
                <thead>
                  <tr className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                    <th className="py-2.5 px-4">Tool</th>
                    <th className="py-2.5 px-4">Domain</th>
                    <th className="py-2.5 px-4">Description</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs">
                  {filteredTools.map((tool) => (
                    <tr key={tool.name} className="hover:bg-zinc-50/70">
                      <td className="py-2.5 px-4 font-mono text-[11.5px] text-zinc-900 whitespace-nowrap">
                        {tool.name}
                      </td>
                      <td className="py-2.5 px-4">
                        <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[10px] font-medium uppercase text-zinc-600">
                          {tool.name?.split('_')[0] || 'mcp'}
                        </span>
                      </td>
                      <td className="py-2.5 px-4 text-zinc-600 leading-relaxed">{tool.description}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
