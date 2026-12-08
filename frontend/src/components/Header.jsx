import React from 'react';
import { PanelLeft, Plus, ChevronRight, Upload } from 'lucide-react';

const VIEW_LABELS = {
  assistant: 'Assistant',
  documents: 'Documents',
  integrations: 'Integrations',
  analytics: 'Analytics',
};

export default function Header({
  activeView,
  currentThreadTitle,
  onNewChat,
  onGoToDocuments,
  onToggleSidebar,
  onOpenCommandPalette,
}) {
  return (
    <header className="h-12 border-b border-zinc-200 bg-white px-4 sm:px-6 flex items-center justify-between flex-shrink-0 z-10">
      {/* Breadcrumb Navigation */}
      <div className="flex items-center space-x-2 min-w-0 text-[13px]">
        <button
          type="button"
          onClick={onToggleSidebar}
          className="p-1.5 -ml-1.5 rounded-md text-zinc-500 hover:text-zinc-950 hover:bg-zinc-100 transition-colors"
          title="Toggle navigation"
          aria-label="Toggle navigation"
        >
          <PanelLeft className="w-4 h-4" />
        </button>

        <span className="text-zinc-400 hidden sm:inline">EasyMark</span>
        <ChevronRight className="w-3.5 h-3.5 text-zinc-300 hidden sm:inline flex-shrink-0" />
        <span className="font-medium text-zinc-950 flex-shrink-0">
          {VIEW_LABELS[activeView] || 'Workspace'}
        </span>

        {activeView === 'assistant' && currentThreadTitle && (
          <>
            <ChevronRight className="w-3.5 h-3.5 text-zinc-300 flex-shrink-0" />
            <span className="text-zinc-500 truncate max-w-[220px] sm:max-w-xs">
              {currentThreadTitle}
            </span>
          </>
        )}
      </div>

      {/* Contextual Actions */}
      <div className="flex items-center space-x-2 flex-shrink-0">
        <button
          type="button"
          onClick={onOpenCommandPalette}
          className="hidden md:inline-flex items-center space-x-1.5 px-2.5 py-1 rounded-md border border-zinc-200 bg-zinc-50 hover:bg-zinc-100 text-[11px] text-zinc-600 transition-colors"
        >
          <span>Jump</span>
          <kbd className="text-[10px] text-zinc-400 font-mono">Ctrl K</kbd>
        </button>

        {activeView === 'assistant' ? (
          <button
            type="button"
            onClick={onNewChat}
            className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-md bg-zinc-950 hover:bg-zinc-800 text-white text-xs font-medium transition-colors"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>New thread</span>
          </button>
        ) : activeView !== 'documents' ? (
          <button
            type="button"
            onClick={onGoToDocuments}
            className="inline-flex items-center space-x-1.5 px-2.5 py-1.5 rounded-md border border-zinc-200 hover:bg-zinc-50 text-zinc-700 text-xs font-medium transition-colors"
          >
            <Upload className="w-3.5 h-3.5" />
            <span>Upload doc</span>
          </button>
        ) : null}
      </div>
    </header>
  );
}
