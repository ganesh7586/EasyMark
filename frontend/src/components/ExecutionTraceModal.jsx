import React from 'react';
import { X, Clock } from 'lucide-react';

const STEP_LABELS = {
  evaluate_query: 'Classify question and select sources',
  execute_static_rag: 'Search policy documents',
  execute_mcp_tools: 'Query connected workspace integrations',
  execute_hybrid_orchestrator: 'Combine policy documents and live integrations',
  evaluate_evidence: 'Verify citations and grounding score',
  format_response: 'Assemble final response',
};

export default function ExecutionTraceModal({ isOpen, onClose, trace, metadata }) {
  if (!isOpen) return null;

  const steps = Array.isArray(trace) ? trace : trace?.steps || [];
  const routingDecision = metadata?.routing_decision || trace?.routing_decision || 'N/A';
  const totalLatency = metadata?.latency_ms || trace?.latency_ms || null;
  const confidence = metadata?.grounding_confidence ?? trace?.grounding_confidence ?? null;

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/35 flex items-center justify-center p-4"
      onClick={onClose}
    >
      <div
        className="bg-white border border-zinc-200 rounded-xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="px-5 py-3.5 border-b border-zinc-200 flex items-center justify-between">
          <div>
            <h2 className="text-sm font-semibold text-zinc-950">Execution Trace</h2>
            <p className="text-xs text-zinc-500">Step-by-step query path and timing</p>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-md text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
            aria-label="Close trace modal"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 py-3 bg-zinc-50 border-b border-zinc-200 grid grid-cols-3 gap-4 text-xs">
          <div>
            <div className="text-[11px] text-zinc-500">Route</div>
            <div className="font-mono font-medium text-zinc-900 mt-0.5 truncate">{routingDecision}</div>
          </div>
          <div>
            <div className="text-[11px] text-zinc-500">Total latency</div>
            <div className="font-mono font-medium text-zinc-900 mt-0.5 tabular-nums">
              {totalLatency ? `${totalLatency.toFixed(0)} ms` : '—'}
            </div>
          </div>
          <div>
            <div className="text-[11px] text-zinc-500">Grounding</div>
            <div className="font-mono font-medium text-emerald-700 mt-0.5 tabular-nums">
              {confidence !== null ? `${(confidence * 100).toFixed(0)}%` : '—'}
            </div>
          </div>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 flex-1 text-xs">
          {steps.length === 0 ? (
            <div className="p-4 rounded-lg border border-dashed border-zinc-200 text-center text-zinc-500">
              Answered in a single direct pass.
            </div>
          ) : (
            <div className="border border-zinc-200 rounded-lg divide-y divide-zinc-100">
              {steps.map((st, i) => {
                const rawName = typeof st === 'string' ? st : st.step || st.node || `Step ${i + 1}`;
                const duration = st.duration_ms || st.latency_ms;
                return (
                  <div key={i} className="p-3 flex items-start justify-between gap-3">
                    <div className="flex items-start space-x-3 min-w-0">
                      <span className="w-5 h-5 rounded-full bg-zinc-100 border border-zinc-200 text-zinc-600 flex items-center justify-center font-mono text-[10px] flex-shrink-0 mt-0.5">
                        {i + 1}
                      </span>
                      <div className="min-w-0">
                        <div className="font-medium text-zinc-900">
                          {STEP_LABELS[rawName] || rawName}
                        </div>
                        <div className="text-[11px] font-mono text-zinc-400">{rawName}</div>
                        {st.details && (
                          <div className="mt-1 text-[11px] text-zinc-600 break-words">
                            {typeof st.details === 'string'
                              ? st.details
                              : JSON.stringify(st.details)}
                          </div>
                        )}
                      </div>
                    </div>

                    {duration && (
                      <div className="flex items-center space-x-1 text-zinc-500 font-mono text-[11px] tabular-nums flex-shrink-0">
                        <Clock className="w-3 h-3" />
                        <span>{duration.toFixed(0)} ms</span>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <details className="rounded-lg border border-zinc-200 bg-zinc-50 p-3">
            <summary className="cursor-pointer font-medium text-zinc-700">Raw JSON payload</summary>
            <pre className="mt-2.5 p-3 rounded border border-zinc-200 bg-white text-[11px] font-mono text-zinc-700 overflow-x-auto max-h-52 leading-relaxed">
              {JSON.stringify({ trace, metadata }, null, 2)}
            </pre>
          </details>
        </div>

        <div className="px-5 py-3 border-t border-zinc-200 bg-zinc-50 flex justify-end rounded-b-xl">
          <button
            type="button"
            onClick={onClose}
            className="px-3.5 py-1.5 rounded-md border border-zinc-200 bg-white hover:bg-zinc-100 text-zinc-800 text-xs font-medium transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
