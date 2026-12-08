import React, { useState, useEffect, useRef } from 'react';
import {
  Search,
  MessageSquare,
  FileText,
  Plug,
  BarChart2,
  Plus,
  CornerDownLeft,
} from 'lucide-react';

export default function CommandPalette({
  isOpen,
  onClose,
  onNavigate,
  onNewChat,
  onRunQuery,
  threads = [],
  onSelectThread,
}) {
  const [query, setQuery] = useState('');
  const [selectedIndex, setSelectedIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 10);
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const baseActions = [
    {
      id: 'nav-assistant',
      group: 'Navigation',
      label: 'Go to Assistant',
      hint: 'Workspace Q&A',
      icon: MessageSquare,
      run: () => onNavigate('assistant'),
    },
    {
      id: 'nav-documents',
      group: 'Navigation',
      label: 'Go to Documents',
      hint: 'Handbooks & PDFs',
      icon: FileText,
      run: () => onNavigate('documents'),
    },
    {
      id: 'nav-integrations',
      group: 'Navigation',
      label: 'Go to Integrations',
      hint: 'Jira, Notion & Gmail',
      icon: Plug,
      run: () => onNavigate('integrations'),
    },
    {
      id: 'nav-analytics',
      group: 'Navigation',
      label: 'Go to Analytics',
      hint: 'Usage & system health',
      icon: BarChart2,
      run: () => onNavigate('analytics'),
    },
    {
      id: 'act-new-chat',
      group: 'Actions',
      label: 'Start a new conversation',
      hint: 'Clear active thread',
      icon: Plus,
      run: () => {
        onNavigate('assistant');
        onNewChat();
      },
    },
  ];

  const threadItems = threads.slice(0, 6).map((t) => ({
    id: `thread-${t.id}`,
    group: 'Recent conversations',
    label: t.title || 'Untitled conversation',
    hint: `${Math.max(1, Math.ceil((t.turnsCount || 2) / 2))} exchanges`,
    icon: MessageSquare,
    run: () => {
      onNavigate('assistant');
      onSelectThread(t.id);
    },
  }));

  const qLower = query.trim().toLowerCase();
  const filtered = [...baseActions, ...threadItems].filter(
    (item) =>
      !qLower ||
      item.label.toLowerCase().includes(qLower) ||
      item.hint.toLowerCase().includes(qLower)
  );

  const items = qLower
    ? [
        ...filtered,
        {
          id: 'ask-query',
          group: 'Ask workspace',
          label: `Ask "${query.trim()}"`,
          hint: 'Search docs & connected apps',
          icon: CornerDownLeft,
          run: () => {
            onNavigate('assistant');
            onRunQuery(query.trim());
          },
        },
      ]
    : filtered;

  const handleKeyDown = (e) => {
    if (e.key === 'Escape') {
      onClose();
    } else if (e.key === 'ArrowDown') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev + 1) % items.length : 0));
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      setSelectedIndex((prev) => (items.length ? (prev - 1 + items.length) % items.length : 0));
    } else if (e.key === 'Enter' && items[selectedIndex]) {
      e.preventDefault();
      items[selectedIndex].run();
      onClose();
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-zinc-950/30 flex items-start justify-center pt-[14vh] px-4"
      onClick={onClose}
    >
      <div
        className="w-full max-w-lg bg-white border border-zinc-200 rounded-xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="flex items-center px-3.5 border-b border-zinc-200">
          <Search className="w-4 h-4 text-zinc-400 flex-shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              setSelectedIndex(0);
            }}
            placeholder="Jump to a view, thread, or type a question…"
            className="w-full px-3 py-3 text-sm text-zinc-950 placeholder-zinc-400 focus:outline-none bg-transparent"
          />
          <kbd className="text-[10px] text-zinc-400 px-1.5 py-0.5 rounded border border-zinc-200 bg-zinc-50">
            ESC
          </kbd>
        </div>

        <div className="max-h-72 overflow-y-auto py-1.5">
          {items.map((item, idx) => {
            const Icon = item.icon;
            const active = idx === selectedIndex;
            return (
              <button
                key={item.id}
                type="button"
                onMouseEnter={() => setSelectedIndex(idx)}
                onClick={() => {
                  item.run();
                  onClose();
                }}
                className={`w-full px-3.5 py-2 flex items-center justify-between text-left text-[13px] transition-colors ${
                  active ? 'bg-zinc-100 text-zinc-950' : 'text-zinc-700'
                }`}
              >
                <div className="flex items-center space-x-2.5 min-w-0">
                  <Icon className="w-3.5 h-3.5 text-zinc-500 flex-shrink-0" />
                  <span className="truncate font-medium">{item.label}</span>
                </div>
                <span className="text-[11px] text-zinc-400 ml-3 flex-shrink-0">
                  {item.hint}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
