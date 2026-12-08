import React from 'react';
import {
  Plus,
  FileUp,
  PieChart,
  SlidersHorizontal,
  PanelLeft,
} from 'lucide-react';

export default function Header({
  onNewChat,
  healthStatus,
  onOpenSettings,
  onOpenUpload,
  onOpenAnalytics,
  onToggleSidebar,
}) {
  const isHealthy = healthStatus === 'healthy';
  const statusLabel = isHealthy
    ? 'Online'
    : healthStatus === 'degraded'
      ? 'Limited'
      : 'Connecting';
  const dotClass = isHealthy
    ? 'bg-emerald-600'
    : healthStatus === 'degraded'
      ? 'bg-amber-500'
      : 'bg-stone-400';

  return (
    <header className="h-14 border-b border-[#E8E5DE] bg-[#FAF9F7]/95 backdrop-blur-sm px-4 sm:px-6 flex items-center justify-between z-10 flex-shrink-0">
      <div className="flex items-center space-x-3">
        {onToggleSidebar && (
          <button
            onClick={onToggleSidebar}
            className="lg:hidden p-1.5 rounded-lg text-[#5C5850] hover:text-[#1A1917] hover:bg-[#EFECE6] transition-colors"
            title="Toggle sidebar"
          >
            <PanelLeft className="w-4 h-4" />
          </button>
        )}

        <div className="flex items-center space-x-2.5">
          <div className="w-7 h-7 rounded-lg bg-[#1A1917] text-[#FAF9F7] flex items-center justify-center text-xs font-bold tracking-tight">
            E
          </div>
          <span className="font-semibold text-[15px] text-[#1A1917] tracking-tight">
            EasyMark
          </span>
          <span className="hidden sm:inline text-[#D5D1C8]">/</span>
          <span className="hidden sm:inline text-xs text-[#6E6A61] font-medium">
            Team Knowledge Desk
          </span>
        </div>

        <div className="hidden md:flex items-center space-x-1.5 ml-2 px-2.5 py-1 rounded-full bg-[#F1EFE9] border border-[#E4E1D9] text-[11px] text-[#5C5850]">
          <span className={`w-1.5 h-1.5 rounded-full ${dotClass}`} />
          <span>{statusLabel}</span>
        </div>
      </div>

      <div className="flex items-center space-x-1.5 sm:space-x-2">
        <button
          onClick={onOpenUpload}
          className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-[#4A4740] hover:text-[#1A1917] hover:bg-[#EFECE6] text-xs font-medium transition-colors"
          title="Manage uploaded handbooks and documents"
        >
          <FileUp className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Documents</span>
        </button>

        <button
          onClick={onOpenAnalytics}
          className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-[#4A4740] hover:text-[#1A1917] hover:bg-[#EFECE6] text-xs font-medium transition-colors"
          title="View workspace usage and accuracy"
        >
          <PieChart className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Insights</span>
        </button>

        <button
          onClick={onOpenSettings}
          className="flex items-center space-x-1.5 px-2.5 py-1.5 rounded-lg text-[#4A4740] hover:text-[#1A1917] hover:bg-[#EFECE6] text-xs font-medium transition-colors"
          title="Connected tools and settings"
        >
          <SlidersHorizontal className="w-3.5 h-3.5" />
          <span className="hidden sm:inline">Connections</span>
        </button>

        <button
          onClick={onNewChat}
          className="flex items-center space-x-1.5 px-3 py-1.5 rounded-lg bg-[#1A1917] hover:bg-[#2F2D29] text-[#FAF9F7] text-xs font-medium transition-colors"
        >
          <Plus className="w-3.5 h-3.5" />
          <span>New chat</span>
        </button>
      </div>
    </header>
  );
}
