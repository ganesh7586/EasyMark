import React, { useState, useEffect } from 'react';
import { RefreshCw, AlertCircle } from 'lucide-react';
import { getAuditLogs } from '../services/api';

export default function AuditLogsView() {
  const [logs, setLogs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState(null);

  const loadLogs = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await getAuditLogs(100);
      if (res?.success) {
        setLogs(res.data || []);
      }
    } catch (err) {
      setError(err?.response?.data?.error?.message || err.message || 'Failed to load audit logs.');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadLogs();
  }, []);

  return (
    <div className="flex-1 overflow-y-auto px-6 py-6">
      <div className="max-w-5xl mx-auto space-y-5">
        <div className="flex items-center justify-between gap-4">
          <div>
            <h1 className="text-lg font-semibold text-zinc-950 tracking-tight">Audit Logs</h1>
            <p className="text-xs text-zinc-500 mt-0.5">
              Immutable activity log of sign-ins, integration updates, permission checks, and sent actions
            </p>
          </div>
          <button
            type="button"
            onClick={loadLogs}
            disabled={isLoading}
            className="inline-flex items-center space-x-1.5 px-3 py-1.5 rounded-lg border border-zinc-200 bg-white hover:bg-zinc-50 text-xs font-medium text-zinc-700"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>

        {error && (
          <div className="p-3 rounded-lg bg-rose-50 border border-rose-200 text-xs text-rose-800 flex items-center space-x-2">
            <AlertCircle className="w-4 h-4 text-rose-600" />
            <span>{error}</span>
          </div>
        )}

        <div className="border border-zinc-200 rounded-xl bg-white overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse">
              <thead>
                <tr className="border-b border-zinc-200 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                  <th className="py-2.5 px-4">Timestamp</th>
                  <th className="py-2.5 px-4">Actor</th>
                  <th className="py-2.5 px-4">Event</th>
                  <th className="py-2.5 px-4">Target</th>
                  <th className="py-2.5 px-4 text-right">Status</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-zinc-100 text-xs">
                {logs.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="py-10 px-4 text-center text-zinc-500">
                      {isLoading ? 'Loading audit events…' : 'No audit events recorded yet.'}
                    </td>
                  </tr>
                ) : (
                  logs.map((item) => (
                    <tr key={item.id} className="hover:bg-zinc-50/60">
                      <td className="py-2.5 px-4 text-zinc-500 font-mono text-[11px] whitespace-nowrap">
                        {item.createdAt ? new Date(item.createdAt).toLocaleString() : '—'}
                      </td>
                      <td className="py-2.5 px-4 text-zinc-800">{item.actorEmail || item.actorUserId}</td>
                      <td className="py-2.5 px-4 font-mono text-[11.5px] text-zinc-900">
                        {item.actionType}
                      </td>
                      <td className="py-2.5 px-4 text-zinc-600 truncate max-w-xs">
                        {item.targetResource || '—'}
                      </td>
                      <td className="py-2.5 px-4 text-right">
                        <span
                          className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                            item.status === 'success'
                              ? 'bg-emerald-50 text-emerald-700 border border-emerald-200'
                              : item.status === 'denied'
                                ? 'bg-amber-50 text-amber-800 border border-amber-200'
                                : 'bg-rose-50 text-rose-700 border border-rose-200'
                          }`}
                        >
                          {item.status}
                        </span>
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
  );
}
