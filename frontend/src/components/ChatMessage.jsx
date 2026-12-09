import React, { useState } from 'react';
import { Copy, Check, Volume2, VolumeX, ListTree, Code } from 'lucide-react';
import CitationCard from './CitationCard';
import ActionConfirmationCard from './ActionConfirmationCard';

function StructuredJsonBlock({ rawJson }) {
  const [showRaw, setShowRaw] = useState(false);

  let parsed = null;
  try {
    parsed = JSON.parse(rawJson);
  } catch {
    parsed = null;
  }

  if (!parsed || (typeof parsed !== 'object')) {
    return (
      <pre className="my-2.5 p-3 rounded-lg border border-zinc-200 bg-zinc-50 text-[12px] font-mono text-zinc-800 overflow-x-auto leading-relaxed">
        {rawJson}
      </pre>
    );
  }

  const rows = Array.isArray(parsed) ? parsed : [parsed];

  if (rows.length === 0) {
    return (
      <div className="my-2.5 px-3 py-2 rounded-lg border border-zinc-200 bg-zinc-50 text-xs text-zinc-500">
        No matching records returned.
      </div>
    );
  }

  return (
    <div className="my-2.5 border border-zinc-200 rounded-lg overflow-hidden bg-white">
      <div className="px-3 py-1.5 bg-zinc-50 border-b border-zinc-200 flex items-center justify-between text-[11px]">
        <span className="font-medium text-zinc-600">
          {rows.length} {rows.length === 1 ? 'record' : 'records'}
        </span>
        <button
          type="button"
          onClick={() => setShowRaw((v) => !v)}
          className="inline-flex items-center space-x-1 text-zinc-500 hover:text-zinc-900"
        >
          <Code className="w-3 h-3" />
          <span>{showRaw ? 'Formatted' : 'Raw JSON'}</span>
        </button>
      </div>

      {showRaw ? (
        <pre className="p-3 text-[11px] font-mono text-zinc-700 overflow-x-auto bg-zinc-50/60 leading-relaxed">
          {JSON.stringify(parsed, null, 2)}
        </pre>
      ) : (
        <div className="divide-y divide-zinc-100">
          {rows.map((item, idx) => {
            if (!item || typeof item !== 'object') {
              return (
                <div key={idx} className="px-3 py-2 text-xs text-zinc-700">
                  {String(item)}
                </div>
              );
            }

            const title =
              item.summary ||
              item.subject ||
              item.title ||
              item.name ||
              item.key ||
              item.id ||
              `Item ${idx + 1}`;
            const badge = item.status || item.priority || item.severity || null;
            const identifier = item.key || item.id || null;
            const metaParts = [
              item.assignee && `Assignee: ${item.assignee}`,
              item.sender && `From: ${item.sender}`,
              item.date && item.date,
              item.last_edited && `Updated ${new Date(item.last_edited).toLocaleDateString()}`,
              item.project && `Project ${item.project}`,
            ].filter(Boolean);
            const snippet = item.snippet || (typeof item.content === 'string' ? item.content : null);

            return (
              <div key={idx} className="px-3 py-2.5 text-xs space-y-1">
                <div className="flex items-start justify-between gap-3">
                  <div className="font-medium text-zinc-950 leading-snug">
                    {identifier && item.summary && (
                      <span className="font-mono text-[11px] text-[#2563EB] mr-2">
                        {identifier}
                      </span>
                    )}
                    {title}
                  </div>
                  {badge && (
                    <span className="px-1.5 py-0.5 rounded bg-zinc-100 border border-zinc-200 text-[10px] font-medium text-zinc-700 flex-shrink-0">
                      {badge}
                    </span>
                  )}
                </div>

                {metaParts.length > 0 && (
                  <div className="text-[11px] text-zinc-500">
                    {metaParts.join(' · ')}
                  </div>
                )}

                {snippet && (
                  <p className="text-[11px] text-zinc-600 leading-relaxed line-clamp-2">
                    {snippet}
                  </p>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}

export default function ChatMessage({ message, onOpenTrace, onNotify, onActionUpdated }) {
  const isUser = message.role === 'user';
  const [copied, setCopied] = useState(false);
  const [isSpeaking, setIsSpeaking] = useState(false);

  const toggleSpeak = () => {
    if (!window.speechSynthesis) return;

    if (isSpeaking) {
      window.speechSynthesis.cancel();
      setIsSpeaking(false);
    } else {
      window.speechSynthesis.cancel();
      const utterance = new SpeechSynthesisUtterance(message.content);
      utterance.rate = 1.0;
      utterance.pitch = 1.0;
      utterance.onend = () => setIsSpeaking(false);
      utterance.onerror = () => setIsSpeaking(false);
      window.speechSynthesis.speak(utterance);
      setIsSpeaking(true);
    }
  };

  const handleCopy = () => {
    if (message.content) {
      navigator.clipboard.writeText(message.content);
      setCopied(true);
      onNotify?.({ type: 'info', message: 'Copied answer to clipboard.' });
      setTimeout(() => setCopied(false), 1800);
    }
  };

  const getRouteLabel = (decision) => {
    switch (decision?.toLowerCase()) {
      case 'static_rag':
        return 'Policy Documents';
      case 'mcp_tools':
      case 'mcp_live':
        return 'Connected Integrations';
      case 'hybrid':
        return 'Policies + Live Tools';
      case 'direct_response':
      case 'direct_llm':
        return 'Direct Reply';
      case 'error':
        return 'Error';
      default:
        return decision || 'Processing';
    }
  };

  const renderInline = (str) => {
    const parts = str.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={i}
            className="px-1.5 py-0.5 rounded bg-zinc-100 text-zinc-900 font-mono text-[12px] border border-zinc-200"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="font-semibold text-zinc-950">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return part;
    });
  };

  const formatContent = (text) => {
    if (!text) return null;
    const segments = text.split(/(```[\s\S]*?```)/g);

    return segments.map((segment, segIdx) => {
      if (segment.startsWith('```') && segment.endsWith('```')) {
        const inner = segment.slice(3, -3);
        const firstNewline = inner.indexOf('\n');
        const lang = firstNewline !== -1 ? inner.slice(0, firstNewline).trim().toLowerCase() : '';
        const body = firstNewline !== -1 ? inner.slice(firstNewline + 1).trim() : inner.trim();

        if (lang === 'json' || body.startsWith('[') || body.startsWith('{')) {
          return <StructuredJsonBlock key={`json-${segIdx}`} rawJson={body} />;
        }

        return (
          <pre
            key={`code-${segIdx}`}
            className="my-2.5 p-3 rounded-lg border border-zinc-200 bg-zinc-50 text-[12px] font-mono text-zinc-800 overflow-x-auto leading-relaxed"
          >
            {body}
          </pre>
        );
      }

      const lines = segment.split('\n');
      return lines.map((line, idx) => {
        const key = `${segIdx}-${idx}`;
        if (line.startsWith('### ')) {
          return (
            <h4 key={key} className="text-[13.5px] font-semibold text-zinc-950 mt-3 mb-1">
              {renderInline(line.replace('### ', ''))}
            </h4>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h3 key={key} className="text-[14.5px] font-semibold text-zinc-950 mt-4 mb-1.5">
              {renderInline(line.replace('## ', ''))}
            </h3>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h2 key={key} className="text-[15.5px] font-semibold text-zinc-950 mt-4 mb-2">
              {renderInline(line.replace('# ', ''))}
            </h2>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <li key={key} className="ml-5 list-disc text-zinc-800 my-1 leading-[1.6]">
              {renderInline(line.substring(2))}
            </li>
          );
        }
        if (!line.trim()) {
          return <div key={key} className="h-1.5" />;
        }
        return (
          <p key={key} className="text-zinc-800 leading-[1.65] my-1">
            {renderInline(line)}
          </p>
        );
      });
    });
  };

  if (isUser) {
    return (
      <div className="flex justify-end mb-5">
        <div className="max-w-xl px-4 py-2.5 rounded-xl bg-zinc-900 text-white text-[13.5px] leading-relaxed">
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="mb-6 pb-6 border-b border-zinc-200/70 last:border-b-0">
      <div className="flex items-center justify-between gap-2 mb-2 text-[11px] text-zinc-500">
        <div className="flex items-center space-x-2">
          <span className="font-semibold text-zinc-900">EasyMark</span>
          <span className="text-zinc-300">·</span>
          <span>{getRouteLabel(message.routing_decision)}</span>
          {message.latency_ms && (
            <>
              <span className="text-zinc-300">·</span>
              <span className="tabular-nums">{(message.latency_ms / 1000).toFixed(2)}s</span>
            </>
          )}
        </div>

        <div className="flex items-center space-x-1">
          {message.execution_trace && (
            <button
              type="button"
              onClick={() => onOpenTrace?.(message)}
              className="inline-flex items-center space-x-1 px-2 py-1 rounded text-zinc-500 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
            >
              <ListTree className="w-3.5 h-3.5" />
              <span>Trace</span>
            </button>
          )}

          <button
            type="button"
            onClick={toggleSpeak}
            className={`p-1 rounded transition-colors ${
              isSpeaking ? 'text-[#2563EB] bg-blue-50' : 'text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100'
            }`}
            title={isSpeaking ? 'Stop speaking' : 'Read aloud'}
            aria-label={isSpeaking ? 'Stop speaking' : 'Read aloud'}
          >
            {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
          </button>

          <button
            type="button"
            onClick={handleCopy}
            className="p-1 rounded text-zinc-400 hover:text-zinc-900 hover:bg-zinc-100 transition-colors"
            title="Copy answer"
            aria-label="Copy answer"
          >
            {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
          </button>
        </div>
      </div>

      {message.resolved_query && message.original_query && message.resolved_query !== message.original_query && (
        <div className="mb-2.5 px-3 py-1.5 rounded-md bg-zinc-100 text-[12px] text-zinc-600">
          Follow-up resolved to: <span className="font-medium text-zinc-900">"{message.resolved_query}"</span>
        </div>
      )}

      <div className="text-[13.5px]">
        {formatContent(message.content)}
        {message.isStreaming && (
          <span className="inline-block w-1.5 h-4 ml-1 bg-[#2563EB] animate-pulse rounded-sm align-middle" />
        )}
      </div>

      {message.proposed_action && (
        <ActionConfirmationCard
          action={message.proposed_action}
          onActionUpdated={onActionUpdated}
          onNotify={onNotify}
        />
      )}

      {message.citations && message.citations.length > 0 && (
        <CitationCard
          citations={message.citations}
          groundingConfidence={message.grounding_confidence}
        />
      )}
    </div>
  );
}
