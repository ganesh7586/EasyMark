import React, { useState, useEffect } from 'react';
import { RefreshCw, AlertCircle } from 'lucide-react';
import { getAnalytics, getGatewayHealth } from '../services/api';

const ROUTE_LABELS = [
  { key: 'static_rag', label: 'Policy Documents', barClass: 'bg-[#2563EB]' },
  { key: 'mcp_tools', label: 'Connected Integrations', barClass: 'bg-emerald-600' },
  { key: 'hybrid', label: 'Combined Policies & Apps', barClass: 'bg-zinc-800' },
  { key: 'direct_response', label: 'Direct Reply', barClass: 'bg-zinc-400' },
];

export default function AnalyticsView() {
  const [analytics, setAnalytics] = useState(null);
  const [health, setHealth] = useState(null);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState(null);

  const loadMetrics = async () => {
    setIsLoading(true);
    setLoadError(null);
    try {
      const [analyticsRes, healthRes] = await Promise.all([
        getAnalytics(),
        getGatewayHealth().catch(() => null),
      ]);
      if (analyticsRes?.success) {
        setAnalytics(analyticsRes.data);
      }
      if (healthRes) {
        setHealth(healthRes);
      }
    } catch (err) {
      setLoadError(err?.response?.data?.error || err.message || 'Failed to load analytics.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadMetrics();
  }, []);

  const vectorStore = analytics?.vector_store || { total_documents: 0, total_chunks: 0 };
  const sessionMemory = analytics?.session_memory || { total_active_checkpoints: 0 };
  const runtime = analytics?.runtime_metrics || {
    total_queries: 0,
    average_latency_ms: 0,
    p50_latency_ms: 0,
    average_grounding_score: 0,
    validated_responses_pct: 100,
    route_counts: {},
  };

  const totalRouteQueries = ROUTE_LABELS.reduce(
    (sum, item) => sum + (runtime.route_counts?.[item.key] || 0),
    0
  );

  const aiService = health?.services?.aiService;
  const gateway = health?.services?.gateway;

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-6">
        {/* Header */}
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-zinc-950 tracking-tight">Analytics</h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Live query telemetry, source usage, and service health
            </p>
          </div>
          <button
            type="button"
            onClick={loadMetrics}
            disabled={isLoading}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700 transition-colors"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {loadError && (
          <div className="p-3.5 rounded-lg border border-rose-200 bg-rose-50 text-xs text-rose-800 flex items-center justify-between">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600" />
              <span>{loadError}</span>
            </div>
            <button type="button" onClick={loadMetrics} className="font-medium underline">
              Retry
            </button>
          </div>
        )}

        {/* Horizontal Metric Strip (Hairline-divided, non-card) */}
        <div className="border border-zinc-200 rounded-xl bg-white grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 lg:divide-x divide-zinc-200">
          <div className="p-4">
            <div className="text-[11px] font-medium text-zinc-500">Live queries</div>
            <div className="text-2xl font-semibold text-zinc-950 mt-1 tabular-nums">
              {isLoading ? '—' : runtime.total_queries}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1">Recorded in current store</div>
          </div>

          <div className="p-4">
            <div className="text-[11px] font-medium text-zinc-500">Grounding score</div>
            <div className="text-2xl font-semibold text-zinc-950 mt-1 tabular-nums">
              {isLoading
                ? '—'
                : runtime.total_queries > 0
                  ? `${runtime.average_grounding_score}%`
                  : `${runtime.validated_responses_pct}%`}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1 tabular-nums">
              {runtime.validated_responses_pct}% validated
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] font-medium text-zinc-500">Median latency (P50)</div>
            <div className="text-2xl font-semibold text-zinc-950 mt-1 tabular-nums">
              {isLoading
                ? '—'
                : runtime.total_queries > 0
                  ? `${Math.round(runtime.p50_latency_ms)} ms`
                  : '—'}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1 tabular-nums">
              {runtime.total_queries > 0
                ? `Avg ${Math.round(runtime.average_latency_ms)} ms`
                : 'No queries recorded yet'}
            </div>
          </div>

          <div className="p-4">
            <div className="text-[11px] font-medium text-zinc-500">Thread checkpoints</div>
            <div className="text-2xl font-semibold text-zinc-950 mt-1 tabular-nums">
              {isLoading ? '—' : sessionMemory.total_active_checkpoints}
            </div>
            <div className="text-[11px] text-zinc-400 mt-1 tabular-nums">
              {vectorStore.total_documents} docs · {vectorStore.total_chunks} sections
            </div>
          </div>
        </div>

        {/* Asymmetric 2-column Breakdown */}
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          {/* Route Distribution */}
          <div className="lg:col-span-3 border border-zinc-200 rounded-xl bg-white p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-zinc-950">Query Distribution</h2>
              <p className="text-xs text-zinc-500 mt-0.5">
                Share of questions answered per data path
              </p>
            </div>

            <div className="space-y-3.5">
              {ROUTE_LABELS.map((item) => {
                const count = runtime.route_counts?.[item.key] || 0;
                const pct = totalRouteQueries > 0 ? Math.round((count / totalRouteQueries) * 100) : 0;
                return (
                  <div key={item.key} className="space-y-1.5">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-zinc-800">{item.label}</span>
                      <span className="text-zinc-500 tabular-nums">
                        {count} ({pct}%)
                      </span>
                    </div>
                    <div className="h-2 rounded-full bg-zinc-100 overflow-hidden">
                      <div
                        className={`h-full rounded-full ${item.barClass} transition-all duration-300`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* System Health Ledger */}
          <div className="lg:col-span-2 border border-zinc-200 rounded-xl bg-white overflow-hidden">
            <div className="px-5 py-4 border-b border-zinc-200">
              <h2 className="text-sm font-semibold text-zinc-950">Service Health</h2>
              <p className="text-xs text-zinc-500 mt-0.5">Live gateway & AI engine diagnostics</p>
            </div>

            <dl className="divide-y divide-zinc-100 text-xs">
              <div className="px-5 py-3 flex items-center justify-between">
                <dt className="text-zinc-500">Gateway status</dt>
                <dd className="font-medium text-zinc-900">
                  {gateway?.status || '—'}
                </dd>
              </div>
              <div className="px-5 py-3 flex items-center justify-between">
                <dt className="text-zinc-500">AI service status</dt>
                <dd className="font-medium text-zinc-900">
                  {aiService?.status || '—'}
                </dd>
              </div>
              <div className="px-5 py-3 flex items-center justify-between">
                <dt className="text-zinc-500">Bridge latency</dt>
                <dd className="font-mono text-zinc-800 tabular-nums">
                  {aiService?.latencyMs !== undefined ? `${aiService.latencyMs} ms` : '—'}
                </dd>
              </div>
              <div className="px-5 py-3 flex items-center justify-between">
                <dt className="text-zinc-500">Database store</dt>
                <dd className="font-mono text-zinc-800">
                  {aiService?.data?.database?.database_name || 'company_intelligence'}
                </dd>
              </div>
              <div className="px-5 py-3 flex items-center justify-between">
                <dt className="text-zinc-500">Gateway uptime</dt>
                <dd className="font-mono text-zinc-800 tabular-nums">
                  {gateway?.uptimeSeconds !== undefined ? `${gateway.uptimeSeconds}s` : '—'}
                </dd>
              </div>
            </dl>
          </div>
        </div>
      </div>
    </div>
  );
}
