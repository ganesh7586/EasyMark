import React from 'react';
import {
  MessageSquare,
  FileText,
  Plug,
  BarChart2,
  Users,
  Shield,
  Plus,
  Trash2,
  Search,
  LogOut,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext';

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
  const { user, organization, hasPermission, logout } = useAuth();

  if (!isOpen) return null;

  const isHealthy = healthStatus === 'healthy';
  const dotClass = isHealthy
    ? 'bg-emerald-500'
    : healthStatus === 'degraded'
      ? 'bg-amber-500'
      : 'bg-zinc-400';

  const navItems = [
    { id: 'assistant', label: 'Assistant', icon: MessageSquare, show: true },
    { id: 'documents', label: 'Documents', icon: FileText, show: true },
    { id: 'integrations', label: 'Integrations', icon: Plug, show: true },
    { id: 'analytics', label: 'Analytics', icon: BarChart2, show: true },
    { id: 'team', label: 'Team & Roles', icon: Users, show: hasPermission('org.manage_team') },
    { id: 'audit', label: 'Audit Logs', icon: Shield, show: hasPermission('audit.view') },
  ].filter((n) => n.show);

  return (
    <aside className="w-60 border-r border-zinc-200 bg-[#F4F4F5] flex flex-col h-full overflow-hidden flex-shrink-0 select-none">
      {/* Organization Header */}
      <div className="h-12 px-3.5 border-b border-zinc-200/80 flex items-center justify-between">
        <div className="flex items-center space-x-2 min-w-0">
          <div className="w-6 h-6 rounded-md bg-zinc-950 text-white flex items-center justify-center text-[11px] font-semibold flex-shrink-0">
            {(organization?.name || 'E')[0].toUpperCase()}
          </div>
          <span className="text-[13px] font-semibold text-zinc-950 tracking-tight truncate">
            {organization?.name || 'EasyMark'}
          </span>
        </div>
        <span className={`w-1.5 h-1.5 rounded-full flex-shrink-0 ${dotClass}`} title={`System: ${healthStatus}`} />
      </div>

      {/* Quick Search Trigger */}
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

      {/* Workspace Navigation */}
      <nav className="px-2.5 py-2 space-y-0.5" aria-label="Workspace sections">
        {navItems.map((item) => {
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
            <div className="px-2 py-4 text-[11px] text-zinc-400">No saved threads yet.</div>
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

      {/* Signed-in User Account Footer */}
      {user && (
        <div className="px-3 py-2.5 border-t border-zinc-200/80 flex items-center justify-between gap-2 bg-[#EFEFF1]">
          <div className="min-w-0">
            <div className="text-xs font-medium text-zinc-900 truncate">{user.fullName}</div>
            <div className="text-[10px] text-zinc-500 truncate">
              {user.role === 'company_admin' ? 'Admin' : 'Employee'} · {user.email}
            </div>
          </div>
          <button
            type="button"
            onClick={logout}
            title="Sign out"
            aria-label="Sign out"
            className="p-1.5 rounded-md text-zinc-500 hover:text-zinc-900 hover:bg-zinc-200/70 flex-shrink-0"
          >
            <LogOut className="w-3.5 h-3.5" />
          </button>
        </div>
      )}
    </aside>
  );
}
