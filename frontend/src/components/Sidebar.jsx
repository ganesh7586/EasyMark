import React from 'react';
import {
  MessageSquare,
  FileText,
  Plug,
  BarChart2,
  Plus,
  Trash2,
  Search,
} from 'lucide-react';

const NAV_ITEMS = [
  { id: 'assistant', label: 'Assistant', icon: MessageSquare },
  { id: 'documents', label: 'Documents', icon: FileText },
  { id: 'integrations', label: 'Integrations', icon: Plug },
  { id: 'analytics', label: 'Analytics', icon: BarChart2 },
];

export default function Sidebar({
  activeView,
  onNavigate,
  threads,
  currentThreadId,
  onSelectThread,
  onNewChat,
  onDeleteThread,
  onOpenCommandPalette,
  healthStatus,
  isOpen = true,
}) {
  if (!isOpen) return null;

  const isHealthy = healthStatus === 'healthy';
  const dotClass = isHealthy
    ? 'bg-emerald-500'
    : healthStatus === 'degraded'
      ? 'bg-amber-500'
      : 'bg-zinc-400';

  return (
    <aside className="w-60 border-r border-zinc-200 bg-[#F4F4F5] flex flex-col h-full overflow-hidden flex-shrink-0 select-none">
      {/* Brand Header */}
      <div className="h-12 px-3.5 border-b border-zinc-200/80 flex items-center justify-between">
        <div className="flex items-center space-x-2">
          <div className="w-6 h-6 rounded-md bg-zinc-950 text-white flex items-center justify-center text-[11px] font-semibold tracking-tight">
            E
          </div>
          <span className="text-[13px] font-semibold text-zinc-950 tracking-tight">
            EasyMark
          </span>
        </div>
        <span className="text-[10px] font-medium px-1.5 py-0.5 rounded bg-zinc-200/70 text-zinc-600">
          Workspace
        </span>
      </div>

      {/* Quick Search / Command Trigger */}
      <div className="px-2.5 pt-2.5 pb-1">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="w-full px-2.5 py-1.5 rounded-lg bg-white border border-zinc-200 hover:border-zinc-300 text-xs text-zinc-500 flex items-center justify-between transition-colors shadow-[0_1px_2px_rgba(0,0,0,0.02)]"
        >
          <span className="flex items-center space-x-2">
            <Search className="w-3.5 h-3.5 text-zinc-400" />
            <span>Quick search…</span>
          </span>
          <kbd className="text-[10px] text-zinc-400 font-mono">Ctrl K</kbd>
        </button>
      </div>

      {/* Primary Workspace Navigation */}
      <nav className="px-2.5 py-2 space-y-0.5" aria-label="Workspace sections">
        {NAV_ITEMS.map((item) => {
          const Icon = item.icon;
          const active = activeView === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => onNavigate(item.id)}
              className={`w-full px-2.5 py-1.5 rounded-lg flex items-center space-x-2.5 text-[13px] transition-colors ${
                active
                  ? 'bg-white text-zinc-950 font-medium border border-zinc-200/90 shadow-[0_1px_2px_rgba(0,0,0,0.03)]'
                  : 'text-zinc-600 hover:text-zinc-950 hover:bg-zinc-200/60 border border-transparent'
              }`}
            >
              <Icon className={`w-4 h-4 ${active ? 'text-[#2563EB]' : 'text-zinc-500'}`} />
              <span>{item.label}</span>
            </button>
          );
        })}
      </nav>

      {/* Conversations List */}
      <div className="px-2.5 pt-3 pb-2 border-t border-zinc-200/80 flex-1 overflow-y-auto min-h-0">
        <div className="px-2 mb-1.5 flex items-center justify-between">
          <span className="text-[11px] font-medium text-zinc-500 uppercase tracking-wider">
            Conversations
          </span>
          <button
            type="button"
            onClick={() => {
              onNavigate('assistant');
              onNewChat();
            }}
            className="p-1 rounded text-zinc-500 hover:text-zinc-950 hover:bg-zinc-200/70 transition-colors"
            title="New conversation"
            aria-label="New conversation"
          >
            <Plus className="w-3.5 h-3.5" />
          </button>
        </div>

        <div className="space-y-0.5">
          {threads.length === 0 ? (
            <div className="px-2 py-4 text-[11px] text-zinc-400">
              No saved threads yet.
            </div>
          ) : (
            threads.map((t) => {
              const isSelected = activeView === 'assistant' && t.id === currentThreadId;
              return (
                <div
                  key={t.id}
                  onClick={() => {
                    onNavigate('assistant');
                    onSelectThread(t.id);
                  }}
                  className={`group px-2.5 py-1.5 rounded-md cursor-pointer flex items-center justify-between text-[12px] transition-colors ${
                    isSelected
                      ? 'bg-zinc-200/80 text-zinc-950 font-medium'
                      : 'text-zinc-600 hover:bg-zinc-200/50 hover:text-zinc-900'
                  }`}
                >
                  <span className="truncate pr-2">{t.title || 'Untitled thread'}</span>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteThread(t.id);
                    }}
                    title="Delete thread"
                    className="opacity-0 group-hover:opacity-100 p-0.5 rounded text-zinc-400 hover:text-rose-600 transition-opacity flex-shrink-0"
                  >
                    <Trash2 className="w-3 h-3" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* System Status Footer */}
      <button
        type="button"
        onClick={() => onNavigate('analytics')}
        className="px-3.5 py-2.5 border-t border-zinc-200/80 flex items-center justify-between text-[11px] text-zinc-600 hover:bg-zinc-200/50 transition-colors text-left"
      >
        <span className="flex items-center space-x-2">
          <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
          <span>{isHealthy ? 'Systems operational' : healthStatus === 'degraded' ? 'Degraded' : 'Connecting…'}</span>
        </span>
        <span className="text-zinc-400">Status</span>
      </button>
    </aside>
  );
}
