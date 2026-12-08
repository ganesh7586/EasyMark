import React, { useState } from 'react';
import {
  FileText,
  Briefcase,
  FileCode,
  Mail,
  ChevronDown,
  ChevronUp,
} from 'lucide-react';

export default function CitationCard({ citations = [], groundingConfidence = null }) {
  const [isOpen, setIsOpen] = useState(false);

  if (!citations || citations.length === 0) {
    return null;
  }

  const inferCategory = (cite) => {
    const raw = (cite?.source_type || cite?.type || '').toLowerCase();
    const label = (cite?.tool || cite?.doc_name || cite?.source || '').toLowerCase();
    if (raw.includes('jira') || label.includes('jira')) return 'jira';
    if (raw.includes('notion') || label.includes('notion')) return 'notion';
    if (raw.includes('gmail') || label.includes('gmail')) return 'gmail';
    if (raw === 'live_mcp') return 'workspace';
    return 'document';
  };

  const getIcon = (category) => {
    switch (category) {
      case 'jira':
        return <Briefcase className="w-3.5 h-3.5 text-[#2563EB]" />;
      case 'notion':
        return <FileCode className="w-3.5 h-3.5 text-amber-600" />;
      case 'gmail':
        return <Mail className="w-3.5 h-3.5 text-rose-600" />;
      default:
        return <FileText className="w-3.5 h-3.5 text-zinc-500" />;
    }
  };

  const getLabel = (category) => {
    switch (category) {
      case 'jira':
        return 'Jira';
      case 'notion':
        return 'Notion';
      case 'gmail':
        return 'Gmail';
      case 'workspace':
        return 'Live App';
      default:
        return 'Document';
    }
  };

  return (
    <div className="mt-3.5 border border-zinc-200 rounded-lg bg-[#FAFAFA] overflow-hidden text-xs">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3 py-2 flex items-center justify-between text-left hover:bg-zinc-100/80 transition-colors"
      >
        <div className="flex items-center space-x-2">
          <span className="font-medium text-zinc-800">
            Sources ({citations.length})
          </span>
          {groundingConfidence !== null && groundingConfidence !== undefined && (
            <span className="text-[11px] text-zinc-500 tabular-nums">
              {(groundingConfidence * 100).toFixed(0)}% confidence
            </span>
          )}
        </div>
        <span className="flex items-center space-x-1 text-[11px] text-zinc-500">
          <span>{isOpen ? 'Hide' : 'Inspect'}</span>
          {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </span>
      </button>

      {isOpen && (
        <div className="border-t border-zinc-200 bg-white divide-y divide-zinc-100">
          {citations.map((cite, idx) => {
            const isObj = typeof cite === 'object' && cite !== null;
            const category = isObj ? inferCategory(cite) : 'document';
            const title = isObj
              ? cite.doc_name ||
                cite.document_name ||
                cite.key ||
                cite.title ||
                cite.subject ||
                cite.source ||
                cite.tool ||
                `Source ${idx + 1}`
              : cite;
            const pageLabel = isObj && cite.page_number !== undefined ? `Page ${cite.page_number}` : '';
            const subtitle = isObj ? cite.section || pageLabel || cite.status || cite.from || '' : '';
            const snippet = isObj ? cite.snippet || cite.text || cite.content || cite.summary || '' : '';
            const score = isObj && cite.score !== undefined ? cite.score : null;

            return (
              <div key={idx} className="px-3 py-2.5 space-y-1">
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center space-x-2 min-w-0">
                    {getIcon(category)}
                    <span className="font-medium text-zinc-900 truncate">{title}</span>
                    {subtitle && <span className="text-zinc-400 flex-shrink-0">· {subtitle}</span>}
                  </div>
                  <div className="flex items-center space-x-2 flex-shrink-0">
                    {score !== null && (
                      <span className="text-[11px] text-zinc-500 tabular-nums">
                        {(score * 100).toFixed(0)}%
                      </span>
                    )}
                    <span className="px-1.5 py-0.5 rounded bg-zinc-100 text-[10px] font-medium text-zinc-600">
                      {getLabel(category)}
                    </span>
                  </div>
                </div>
                {snippet && (
                  <p className="text-[11px] text-zinc-600 line-clamp-2 pl-5.5 leading-relaxed">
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
