import React from 'react';
import { X, Clock } from 'lucide-react';

export default function ExecutionTraceModal({ isOpen, onClose, trace, metadata }) {
  if (!isOpen) return null;

  const steps = Array.isArray(trace) ? trace : trace?.steps || [];
  const routingDecision = metadata?.routing_decision || trace?.routing_decision || 'N/A';
  const totalLatency = metadata?.latency_ms || trace?.latency_ms || null;
  const confidence = metadata?.grounding_confidence ?? trace?.grounding_confidence ?? null;

  const formatStepName = (name) => {
    const labels = {
      evaluate_query: 'Understood question & selected sources',
      execute_static_rag: 'Searched company handbooks',
      execute_mcp_tools: 'Queried connected apps',
      execute_hybrid_orchestrator: 'Combined handbooks & live app data',
      evaluate_evidence: 'Verified citations & supporting evidence',
      format_response: 'Formatted final answer',
    };
    return labels[name] || name;
  };

  return (
    <div className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-[#FFFFFF] border border-[#E6E3DB] rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-xl">
        <div className="px-6 py-4 border-b border-[#EFECE5] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#1A1917]">How this answer was assembled</h2>
            <p className="text-xs text-[#6E6A61]">
              Step-by-step lookup and verification summary
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#7A756B] hover:text-[#1A1917] hover:bg-[#F3F1EC] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3.5 bg-[#FAF9F7] border-b border-[#EFECE5] grid grid-cols-3 gap-3 text-xs">
          <div className="p-2.5 rounded-xl bg-[#FFFFFF] border border-[#EAE7DF]">
            <div className="text-[#7A756B] text-[11px]">Path used</div>
            <div className="font-semibold text-[#1A1917] mt-0.5 truncate">{routingDecision}</div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#FFFFFF] border border-[#EAE7DF]">
            <div className="text-[#7A756B] text-[11px]">Total time</div>
            <div className="font-semibold text-[#1A1917] mt-0.5">
              {totalLatency ? `${(totalLatency / 1000).toFixed(2)}s` : 'Fast'}
            </div>
          </div>
          <div className="p-2.5 rounded-xl bg-[#FFFFFF] border border-[#EAE7DF]">
            <div className="text-[#7A756B] text-[11px]">Confidence</div>
            <div className="font-semibold text-emerald-700 mt-0.5">
              {confidence !== null ? `${(confidence * 100).toFixed(0)}%` : 'Verified'}
            </div>
          </div>
        </div>

        <div className="p-6 overflow-y-auto space-y-4 flex-1 text-xs">
          <div>
            <h3 className="font-semibold text-[#1A1917] mb-2.5">
              Steps ({steps.length})
            </h3>

            {steps.length === 0 ? (
              <div className="p-4 rounded-xl border border-dashed border-[#E2DFD7] text-center text-[#8A857B]">
                Answered directly without additional tool calls.
              </div>
            ) : (
              <div className="space-y-2">
                {steps.map((st, i) => {
                  const rawName = typeof st === 'string' ? st : st.step || st.node || `Step ${i + 1}`;
                  const duration = st.duration_ms || st.latency_ms;
                  return (
                    <div
                      key={i}
                      className="p-3 rounded-xl border border-[#EAE7DF] bg-[#FAF9F7] flex items-start justify-between gap-3"
                    >
                      <div className="flex items-start space-x-3">
                        <span className="w-5 h-5 rounded-full bg-[#EFECE5] text-[#4A4740] flex items-center justify-center font-medium text-[11px] flex-shrink-0 mt-0.5">
                          {i + 1}
                        </span>
                        <div>
                          <div className="font-medium text-[#1A1917]">
                            {formatStepName(rawName)}
                          </div>
                          {st.details && (
                            <div className="mt-1 text-[11px] text-[#6E6A61] break-words">
                              {typeof st.details === 'string'
                                ? st.details
                                : JSON.stringify(st.details)}
                            </div>
                          )}
                        </div>
                      </div>

                      {duration && (
                        <div className="flex items-center space-x-1 text-[#7A756B] text-[11px] flex-shrink-0">
                          <Clock className="w-3 h-3" />
                          <span>{duration.toFixed(0)}ms</span>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <details className="rounded-xl border border-[#EAE7DF] bg-[#FAF9F7] p-3">
            <summary className="cursor-pointer font-medium text-[#5C5850]">
              Technical details (JSON)
            </summary>
            <pre className="mt-3 p-3 rounded-lg bg-[#FFFFFF] border border-[#EAE7DF] text-[11px] font-mono text-[#4A4740] overflow-x-auto max-h-52 leading-relaxed">
              {JSON.stringify({ trace, metadata }, null, 2)}
            </pre>
          </details>
        </div>

        <div className="px-6 py-3 border-t border-[#EFECE5] bg-[#FAF9F7] flex justify-end rounded-b-2xl">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#EFECE5] hover:bg-[#E4E0D6] text-[#1A1917] text-xs font-medium transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
