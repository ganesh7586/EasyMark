import React from 'react';
import {
  Copy,
  Check,
  Volume2,
  VolumeX,
  ListTree,
} from 'lucide-react';
import CitationCard from './CitationCard';

export default function ChatMessage({ message, onOpenTrace }) {
  const isUser = message.role === 'user';
  const [copied, setCopied] = React.useState(false);
  const [isSpeaking, setIsSpeaking] = React.useState(false);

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
      setTimeout(() => setCopied(false), 2000);
    }
  };

  const getSourceBadge = (decision) => {
    switch (decision?.toLowerCase()) {
      case 'static_rag':
        return { label: 'Company Handbooks', style: 'bg-[#EEF4FF] text-[#1D4ED8] border-[#DCE7FE]' };
      case 'mcp_tools':
      case 'mcp_live':
        return { label: 'Connected Apps', style: 'bg-[#FEF3C7]/70 text-[#92400E] border-[#FDE68A]' };
      case 'hybrid':
        return { label: 'Handbooks & Live Apps', style: 'bg-[#F3EFE6] text-[#4A4740] border-[#E4DFD3]' };
      case 'direct_response':
      case 'direct_llm':
        return { label: 'Direct Answer', style: 'bg-[#F3F1EC] text-[#5C5850] border-[#E6E3DB]' };
      case 'error':
        return { label: 'Connection Error', style: 'bg-rose-50 text-rose-700 border-rose-200' };
      default:
        return { label: decision || 'Searching…', style: 'bg-[#F3F1EC] text-[#5C5850] border-[#E6E3DB]' };
    }
  };

  const renderInline = (str) => {
    const parts = str.split(/(`[^`]+`|\*\*[^*]+\*\*)/g);
    return parts.map((part, i) => {
      if (part.startsWith('`') && part.endsWith('`')) {
        return (
          <code
            key={i}
            className="px-1.5 py-0.5 rounded bg-[#F3F1EC] text-[#1A1917] font-mono text-[12px] border border-[#E5E2DA]"
          >
            {part.slice(1, -1)}
          </code>
        );
      }
      if (part.startsWith('**') && part.endsWith('**')) {
        return (
          <strong key={i} className="font-semibold text-[#1A1917]">
            {part.slice(2, -2)}
          </strong>
        );
      }
      return part;
    });
  };

  // Supports fenced ``` code blocks cleanly alongside headings, lists, and prose
  const formatContent = (text) => {
    if (!text) return null;
    const segments = text.split(/(```[\s\S]*?```)/g);

    return segments.map((segment, segIdx) => {
      if (segment.startsWith('```') && segment.endsWith('```')) {
        const inner = segment.slice(3, -3);
        const firstNewline = inner.indexOf('\n');
        const lang = firstNewline !== -1 ? inner.slice(0, firstNewline).trim() : '';
        const body = firstNewline !== -1 ? inner.slice(firstNewline + 1).trim() : inner.trim();

        return (
          <div key={`code-${segIdx}`} className="my-3 rounded-xl border border-[#E6E3DB] bg-[#FAF9F7] overflow-hidden">
            {lang && (
              <div className="px-3 py-1 border-b border-[#E6E3DB] bg-[#F3F1EC] text-[10px] font-medium uppercase tracking-wider text-[#6E6A61]">
                {lang}
              </div>
            )}
            <pre className="p-3 text-[12px] font-mono text-[#2C2A26] overflow-x-auto leading-relaxed">
              {body}
            </pre>
          </div>
        );
      }

      const lines = segment.split('\n');
      return lines.map((line, idx) => {
        const key = `${segIdx}-${idx}`;
        if (line.startsWith('### ')) {
          return (
            <h4 key={key} className="text-[14px] font-semibold text-[#1A1917] mt-3.5 mb-1">
              {renderInline(line.replace('### ', ''))}
            </h4>
          );
        }
        if (line.startsWith('## ')) {
          return (
            <h3 key={key} className="text-[15px] font-semibold text-[#1A1917] mt-4 mb-1.5">
              {renderInline(line.replace('## ', ''))}
            </h3>
          );
        }
        if (line.startsWith('# ')) {
          return (
            <h2 key={key} className="text-[16px] font-semibold text-[#1A1917] mt-4 mb-2">
              {renderInline(line.replace('# ', ''))}
            </h2>
          );
        }
        if (line.startsWith('- ') || line.startsWith('* ')) {
          return (
            <li key={key} className="ml-5 list-disc text-[#2E2C28] my-1 leading-relaxed">
              {renderInline(line.substring(2))}
            </li>
          );
        }
        if (!line.trim()) {
          return <div key={key} className="h-2" />;
        }
        return (
          <p key={key} className="text-[#2E2C28] leading-[1.65] my-1.5">
            {renderInline(line)}
          </p>
        );
      });
    });
  };

  if (isUser) {
    return (
      <div className="flex justify-end mb-6">
        <div className="max-w-xl bg-[#EFECE5] text-[#1A1917] px-4 py-3 rounded-2xl rounded-tr-sm border border-[#E4E0D6] text-[14px] leading-relaxed">
          <p className="whitespace-pre-wrap">{message.content}</p>
        </div>
      </div>
    );
  }

  const badgeInfo = getSourceBadge(message.routing_decision);

  return (
    <div className="mb-8">
      <div className="flex items-start space-x-3.5">
        <div className="w-7 h-7 rounded-lg bg-[#1A1917] text-[#FAF9F7] flex items-center justify-center text-[11px] font-semibold flex-shrink-0 mt-0.5">
          EM
        </div>

        <div className="flex-1 min-w-0 bg-[#FFFFFF] border border-[#EAE7DF] rounded-2xl px-5 py-4 shadow-[0_1px_4px_rgba(26,25,23,0.03)]">
          {/* Subtle Top Meta Row */}
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 mb-3 border-b border-[#F1EFE9] text-xs">
            <div className="flex items-center space-x-2">
              <span className={`px-2 py-0.5 rounded-md text-[11px] font-medium border ${badgeInfo.style}`}>
                {badgeInfo.label}
              </span>
              {message.grounding_confidence !== undefined && message.grounding_confidence !== null && (
                <span className="text-[11px] text-[#6E6A61]">
                  {message.grounding_confidence >= 0.7
                    ? `Verified (${(message.grounding_confidence * 100).toFixed(0)}%)`
                    : 'Partial match'}
                </span>
              )}
            </div>

            <div className="flex items-center space-x-1">
              {message.execution_trace && (
                <button
                  type="button"
                  onClick={() => onOpenTrace && onOpenTrace(message)}
                  className="flex items-center space-x-1 px-2 py-1 rounded-md text-[#6E6A61] hover:text-[#1A1917] hover:bg-[#F3F1EC] text-[11px] font-medium transition-colors"
                >
                  <ListTree className="w-3.5 h-3.5" />
                  <span>Steps</span>
                </button>
              )}

              <button
                type="button"
                onClick={toggleSpeak}
                className={`p-1.5 rounded-md transition-colors ${
                  isSpeaking
                    ? 'text-[#1A1917] bg-[#EFECE6]'
                    : 'text-[#8A857B] hover:text-[#1A1917] hover:bg-[#F3F1EC]'
                }`}
                title={isSpeaking ? 'Stop reading aloud' : 'Read aloud'}
              >
                {isSpeaking ? <VolumeX className="w-3.5 h-3.5" /> : <Volume2 className="w-3.5 h-3.5" />}
              </button>

              <button
                type="button"
                onClick={handleCopy}
                className="p-1.5 rounded-md text-[#8A857B] hover:text-[#1A1917] hover:bg-[#F3F1EC] transition-colors"
                title="Copy answer"
              >
                {copied ? <Check className="w-3.5 h-3.5 text-emerald-600" /> : <Copy className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          {/* Follow-up Clarification Note */}
          {message.resolved_query && message.original_query && message.resolved_query !== message.original_query && (
            <div className="mb-3 px-3 py-2 rounded-lg bg-[#FAF9F7] border border-[#EAE7DF] text-[12px] text-[#5C5850]">
              Interpreted follow-up as:{' '}
              <span className="font-medium text-[#1A1917]">"{message.resolved_query}"</span>
            </div>
          )}

          {/* Response Body */}
          <div className="text-[14px]">
            {formatContent(message.content)}
            {message.isStreaming && (
              <span className="inline-block w-1.5 h-4 ml-1 bg-[#1A1917] animate-pulse rounded-sm align-middle" />
            )}
          </div>

          {/* Grounded Citations */}
          {message.citations && message.citations.length > 0 && (
            <CitationCard
              citations={message.citations}
              groundingConfidence={message.grounding_confidence}
            />
          )}

          {/* Clean Footer */}
          <div className="mt-3 pt-2 border-t border-[#F4F2EC] flex items-center justify-between text-[11px] text-[#9B968B]">
            <span>
              {message.latency_ms ? `Answered in ${(message.latency_ms / 1000).toFixed(2)}s` : 'Answered'}
            </span>
            <span>
              {message.timestamp
                ? new Date(message.timestamp).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                : ''}
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
