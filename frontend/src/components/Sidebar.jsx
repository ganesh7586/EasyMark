import React from 'react';
import {
  MessageSquare,
  Trash2,
  BookOpen,
  Briefcase,
  FileText,
  Mail,
} from 'lucide-react';

export default function Sidebar({
  threads,
  currentThreadId,
  onSelectThread,
  onDeleteThread,
  onOpenDocuments,
  onOpenSettings,
  isOpen = true,
}) {
  if (!isOpen) return null;

  return (
    <aside className="w-72 border-r border-[#E8E5DE] bg-[#F3F1EC] flex flex-col h-full overflow-hidden flex-shrink-0">
      {/* Recent Conversations */}
      <div className="p-3.5 flex-1 overflow-y-auto">
        <div className="px-2 mb-2.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7A756B]">
            Conversations
          </span>
          {threads.length > 0 && (
            <span className="text-[11px] text-[#8E897E]">{threads.length}</span>
          )}
        </div>

        <div className="space-y-1">
          {threads.length === 0 ? (
            <div className="px-3 py-6 text-center text-xs text-[#8A857B] leading-relaxed">
              Your past questions and follow-ups will appear here.
            </div>
          ) : (
            threads.map((t) => {
              const isActive = t.id === currentThreadId;
              return (
                <div
                  key={t.id}
                  onClick={() => onSelectThread(t.id)}
                  className={`group px-2.5 py-2 rounded-lg cursor-pointer flex items-center justify-between text-[13px] transition-colors ${
                    isActive
                      ? 'bg-[#FFFFFF] text-[#1A1917] shadow-[0_1px_2px_rgba(0,0,0,0.04)] border border-[#E6E3DB]'
                      : 'text-[#4A4740] hover:bg-[#EAE7DF] border border-transparent'
                  }`}
                >
                  <div className="flex items-center space-x-2.5 min-w-0">
                    <MessageSquare
                      className={`w-3.5 h-3.5 flex-shrink-0 ${
                        isActive ? 'text-[#1A1917]' : 'text-[#8C877D]'
                      }`}
                    />
                    <div className="truncate">
                      <div className="font-medium truncate leading-snug">
                        {t.title || 'Untitled conversation'}
                      </div>
                      <div className="text-[11px] text-[#8A857B]">
                        {Math.max(1, Math.ceil((t.turnsCount || 2) / 2))} exchange
                        {Math.ceil((t.turnsCount || 2) / 2) === 1 ? '' : 's'}
                      </div>
                    </div>
                  </div>

                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      onDeleteThread(t.id);
                    }}
                    title="Delete conversation"
                    className="opacity-0 group-hover:opacity-100 p-1 rounded hover:bg-[#E2DED4] hover:text-rose-700 text-[#8A857B] transition-all"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })
          )}
        </div>
      </div>

      {/* Connected Workspace Tools */}
      <div className="p-3.5 border-t border-[#E6E3DB] bg-[#EFECE5] space-y-2">
        <div className="px-1.5 flex items-center justify-between">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-[#7A756B]">
            Workspace Sources
          </span>
          <button
            onClick={onOpenSettings}
            className="text-[11px] text-[#5C5850] hover:text-[#1A1917] font-medium"
          >
            Manage
          </button>
        </div>

        <div className="space-y-1 text-xs">
          <button
            type="button"
            onClick={onOpenDocuments}
            className="w-full px-2.5 py-2 rounded-lg hover:bg-[#E7E3DA] flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center space-x-2.5">
              <BookOpen className="w-3.5 h-3.5 text-[#4A4740]" />
              <div>
                <div className="font-medium text-[#1A1917]">Company Handbooks</div>
                <div className="text-[11px] text-[#7A756B]">HR rules, SLAs & charter PDFs</div>
              </div>
            </div>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 flex-shrink-0" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full px-2.5 py-2 rounded-lg hover:bg-[#E7E3DA] flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center space-x-2.5">
              <Briefcase className="w-3.5 h-3.5 text-[#2563EB]" />
              <div>
                <div className="font-medium text-[#1A1917]">Jira</div>
                <div className="text-[11px] text-[#7A756B]">Tasks, sprints & blockers</div>
              </div>
            </div>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 flex-shrink-0" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full px-2.5 py-2 rounded-lg hover:bg-[#E7E3DA] flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center space-x-2.5">
              <FileText className="w-3.5 h-3.5 text-[#B45309]" />
              <div>
                <div className="font-medium text-[#1A1917]">Notion</div>
                <div className="text-[11px] text-[#7A756B]">Pages, specs & notes</div>
              </div>
            </div>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 flex-shrink-0" />
          </button>

          <button
            type="button"
            onClick={onOpenSettings}
            className="w-full px-2.5 py-2 rounded-lg hover:bg-[#E7E3DA] flex items-center justify-between text-left transition-colors"
          >
            <div className="flex items-center space-x-2.5">
              <Mail className="w-3.5 h-3.5 text-[#BE123C]" />
              <div>
                <div className="font-medium text-[#1A1917]">Gmail</div>
                <div className="text-[11px] text-[#7A756B]">Inbox & email threads</div>
              </div>
            </div>
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-600 flex-shrink-0" />
          </button>
        </div>
      </div>
    </aside>
  );
}
