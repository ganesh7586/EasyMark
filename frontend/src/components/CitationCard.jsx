import React, { useState } from 'react';
import {
  FileText,
  Briefcase,
  FileCode,
  Mail,
  ChevronDown,
  ChevronUp,
  BookOpen,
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

  const getSourceIcon = (category) => {
    switch (category) {
      case 'jira':
        return <Briefcase className="w-3.5 h-3.5 text-[#2563EB]" />;
      case 'notion':
        return <FileCode className="w-3.5 h-3.5 text-[#B45309]" />;
      case 'gmail':
        return <Mail className="w-3.5 h-3.5 text-[#BE123C]" />;
      case 'workspace':
        return <Briefcase className="w-3.5 h-3.5 text-[#4A4740]" />;
      default:
        return <FileText className="w-3.5 h-3.5 text-[#4A4740]" />;
    }
  };

  const getCategoryLabel = (category) => {
    switch (category) {
      case 'jira':
        return 'Jira';
      case 'notion':
        return 'Notion';
      case 'gmail':
        return 'Gmail';
      case 'workspace':
        return 'Live tool';
      default:
        return 'Policy PDF';
    }
  };

  return (
    <div className="mt-4 rounded-xl border border-[#EAE7DF] bg-[#FAF9F7] overflow-hidden text-xs">
      <button
        type="button"
        onClick={() => setIsOpen(!isOpen)}
        className="w-full px-3.5 py-2.5 flex items-center justify-between text-left hover:bg-[#F3F1EC] transition-colors"
      >
        <div className="flex items-center space-x-2">
          <BookOpen className="w-3.5 h-3.5 text-[#5C5850]" />
          <span className="font-medium text-[#1A1917]">
            {citations.length} verified source{citations.length === 1 ? '' : 's'}
          </span>
          {groundingConfidence !== null && groundingConfidence !== undefined && (
            <span className="text-[11px] text-[#6E6A61]">
              · {(groundingConfidence * 100).toFixed(0)}% confidence
            </span>
          )}
        </div>
        <div className="flex items-center space-x-1 text-[#6E6A61]">
          <span className="text-[11px]">{isOpen ? 'Hide' : 'Show sources'}</span>
          {isOpen ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </div>
      </button>

      {isOpen && (
        <div className="p-3 border-t border-[#EAE7DF] bg-[#FFFFFF] grid grid-cols-1 sm:grid-cols-2 gap-2.5">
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
              <div
                key={idx}
                className="p-3 rounded-lg border border-[#EAE7DF] bg-[#FAF9F7] flex flex-col justify-between"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 mb-1">
                    <div className="flex items-center space-x-1.5 font-medium text-[#1A1917] min-w-0">
                      {getSourceIcon(category)}
                      <span className="truncate">{title}</span>
                    </div>
                    <span className="px-1.5 py-0.5 rounded bg-[#EFECE5] text-[10px] font-medium text-[#5C5850] flex-shrink-0">
                      {getCategoryLabel(category)}
                    </span>
                  </div>

                  {subtitle && (
                    <div className="text-[11px] text-[#6E6A61] mb-1.5">{subtitle}</div>
                  )}

                  {snippet && (
                    <p className="text-[11px] text-[#5C5850] line-clamp-3 leading-relaxed bg-[#FFFFFF] p-2 rounded border border-[#ECEAE3]">
                      {snippet}
                    </p>
                  )}
                </div>

                {score !== null && (
                  <div className="mt-2 pt-1.5 border-t border-[#EAE7DF] flex items-center justify-between text-[10px] text-[#7A756B]">
                    <span>Relevance match</span>
                    <span className="font-medium text-[#1A1917]">
                      {(score * 100).toFixed(0)}%
                    </span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
