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
} from 'lucide-react';
import { listMcpTools, callMcpTool, getGatewayHealth } from '../services/api';

const CONNECTOR_DEFINITIONS = [
  {
    id: 'jira',
    name: 'Atlassian Jira',
    description: 'Reads active sprint issues, blockers, and ticket metadata.',
    envHint: 'JIRA_BASE_URL · JIRA_EMAIL · JIRA_API_TOKEN · JIRA_PROJECT_KEY',
    testTool: 'jira_get_sprint_issues',
    testArgs: {},
    icon: Briefcase,
    iconColor: 'text-[#2563EB]',
  },
  {
    id: 'notion',
    name: 'Notion Workspace',
    description: 'Searches workspace pages, design specs, and meeting notes.',
    envHint: 'NOTION_API_KEY · NOTION_DATABASE_ID',
    testTool: 'notion_search_pages',
    testArgs: { query: 'Welcome' },
    icon: FileCode,
    iconColor: 'text-amber-600',
  },
  {
    id: 'gmail',
    name: 'Gmail',
    description: 'Searches inbox messages, threads, and recent alerts via OAuth2.',
    envHint: 'GMAIL_CLIENT_ID · GMAIL_CLIENT_SECRET · GMAIL_REFRESH_TOKEN',
    testTool: 'gmail_search_emails',
    testArgs: { query: 'in:inbox', max_results: 3 },
    icon: Mail,
    iconColor: 'text-rose-600',
  },
];

export default function IntegrationsView({ onNotify }) {
  const [tools, setTools] = useState([]);
  const [healthData, setHealthData] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [toolFilter, setToolFilter] = useState('');
  const [testResults, setTestResults] = useState({});

  const loadData = async () => {
    setIsLoading(true);
    try {
      const [toolsRes, healthRes] = await Promise.all([
        listMcpTools().catch(() => null),
        getGatewayHealth().catch(() => null),
      ]);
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

  const runConnectorTest = async (connector) => {
    setTestResults((prev) => ({
      ...prev,
      [connector.id]: { status: 'running' },
    }));

    const start = performance.now();
    try {
      const res = await callMcpTool(connector.testTool, connector.testArgs);
      const elapsedMs = Math.round(performance.now() - start);
      const textPayload = res?.result?.content?.[0]?.text || '';
      let countLabel = 'Response received';

      try {
        const parsed = JSON.parse(textPayload);
        if (Array.isArray(parsed)) {
          countLabel = `${parsed.length} ${parsed.length === 1 ? 'record' : 'records'} returned`;
        } else if (parsed && typeof parsed === 'object') {
          countLabel = parsed.error ? `Error: ${parsed.error}` : 'Object returned';
        }
      } catch {
        // Non-JSON text payload
      }

      setTestResults((prev) => ({
        ...prev,
        [connector.id]: {
          status: res?.result?.isError ? 'error' : 'ok',
          latencyMs: elapsedMs,
          summary: countLabel,
        },
      }));
      onNotify?.({
        type: 'success',
        title: `${connector.name} verified`,
        message: `${countLabel} in ${elapsedMs} ms.`,
      });
    } catch (err) {
      const msg = err?.response?.data?.message || err.message || 'Tool execution failed';
      setTestResults((prev) => ({
        ...prev,
        [connector.id]: { status: 'error', summary: msg },
      }));
      onNotify?.({
        type: 'error',
        title: `${connector.name} test failed`,
        message: msg,
      });
    }
  };

  const filteredTools = useMemo(() => {
    const q = toolFilter.trim().toLowerCase();
    return tools.filter(
      (t) =>
        !q ||
        t.name?.toLowerCase().includes(q) ||
        t.description?.toLowerCase().includes(q) ||
        t.category?.toLowerCase().includes(q)
    );
  }, [tools, toolFilter]);

  const dbInfo = healthData?.services?.aiService?.data?.database;

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-zinc-950 tracking-tight">Integrations</h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Verify live connectors and inspect registered workspace tools
            </p>
          </div>
          <button
            type="button"
            onClick={loadData}
            disabled={isLoading}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Workspace Connectors List */}
        <div className="border border-zinc-200 rounded-xl bg-white divide-y divide-zinc-200 overflow-hidden">
          {CONNECTOR_DEFINITIONS.map((connector) => {
            const Icon = connector.icon;
            const probe = testResults[connector.id];
            const toolCount = tools.filter((t) =>
              t.name?.toLowerCase().startsWith(connector.id)
            ).length;

            return (
              <div
                key={connector.id}
                className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
              >
                <div className="flex items-start space-x-3">
                  <div className="p-2 rounded-lg border border-zinc-200 bg-zinc-50 mt-0.5">
                    <Icon className={`w-4 h-4 ${connector.iconColor}`} />
                  </div>
                  <div className="space-y-1">
                    <div className="flex items-center space-x-2">
                      <span className="text-sm font-medium text-zinc-950">{connector.name}</span>
                      {toolCount > 0 && (
                        <span className="text-[11px] text-zinc-500 tabular-nums">
                          · {toolCount} tools
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-zinc-600">{connector.description}</p>
                    <p className="text-[11px] font-mono text-zinc-400">{connector.envHint}</p>

                    {probe && probe.status !== 'running' && (
                      <div
                        className={`inline-flex items-center space-x-1.5 text-[11px] pt-1 ${
                          probe.status === 'ok' ? 'text-emerald-700' : 'text-rose-600'
                        }`}
                      >
                        {probe.status === 'ok' ? (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5" />
                        )}
                        <span>
                          {probe.summary}
                          {probe.latencyMs ? ` (${probe.latencyMs} ms)` : ''}
                        </span>
                      </div>
                    )}
                  </div>
                </div>

                <button
                  type="button"
                  disabled={probe?.status === 'running'}
                  onClick={() => runConnectorTest(connector)}
                  className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-800 transition-colors self-start sm:self-center flex-shrink-0"
                >
                  {probe?.status === 'running' ? (
                    <>
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      <span>Testing…</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-3 h-3 text-zinc-500" />
                      <span>Test connection</span>
                    </>
                  )}
                </button>
              </div>
            );
          })}

          {/* Storage / Document Store Row */}
          <div className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-4 bg-zinc-50/40">
            <div className="flex items-start space-x-3">
              <div className="p-2 rounded-lg border border-zinc-200 bg-white mt-0.5">
                <Database className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="space-y-1">
                <div className="flex items-center space-x-2">
                  <span className="text-sm font-medium text-zinc-950">Document Index Store</span>
                  <span
                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                      dbInfo?.connected
                        ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                        : 'bg-zinc-100 text-zinc-600 border border-zinc-200'
                    }`}
                  >
                    {dbInfo?.connected ? 'Connected' : 'Checking'}
                  </span>
                </div>
                <p className="text-xs text-zinc-600">
                  Stores document embeddings, conversation thread history, and query analytics.
                </p>
                {dbInfo && (
                  <p className="text-[11px] text-zinc-500 tabular-nums">
                    Database: <code className="font-mono">{dbInfo.database_name}</code> ·{' '}
                    {dbInfo.total_documents_indexed ?? 0} documents ·{' '}
                    {dbInfo.total_chunks_stored ?? 0} sections
                  </p>
                )}
              </div>
            </div>
          </div>
        </div>

        {/* Registered Tool Catalog Table */}
        <div className="space-y-3">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="text-sm font-semibold text-zinc-900">
              Registered Tool Catalog ({tools.length})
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
                    <th className="py-2.5 px-4">Purpose</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-zinc-100 text-xs">
                  {isLoading ? (
                    [1, 2, 3, 4].map((row) => (
                      <tr key={row}>
                        <td className="py-3 px-4">
                          <div className="h-3.5 w-36 bg-zinc-100 rounded animate-pulse" />
                        </td>
                        <td className="py-3 px-4">
                          <div className="h-3.5 w-16 bg-zinc-100 rounded animate-pulse" />
                        </td>
                        <td className="py-3 px-4">
                          <div className="h-3.5 w-72 bg-zinc-100 rounded animate-pulse" />
                        </td>
                      </tr>
                    ))
                  ) : filteredTools.length === 0 ? (
                    <tr>
                      <td colSpan={3} className="py-8 px-4 text-center text-zinc-500">
                        No tools matched "{toolFilter}".
                      </td>
                    </tr>
                  ) : (
                    filteredTools.map((tool) => (
                      <tr key={tool.name} className="hover:bg-zinc-50/70">
                        <td className="py-2.5 px-4 font-mono text-[11.5px] text-zinc-900 whitespace-nowrap">
                          {tool.name}
                        </td>
                        <td className="py-2.5 px-4">
                          <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[10px] font-medium uppercase text-zinc-600">
                            {tool.category || tool.name?.split('_')[0] || 'mcp'}
                          </span>
                        </td>
                        <td className="py-2.5 px-4 text-zinc-600 leading-relaxed">
                          {tool.description}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
