import React from 'react';
import {
  X,
  Briefcase,
  FileText,
  Mail,
  BookOpen,
  MessageSquare,
} from 'lucide-react';

export default function SettingsModal({ isOpen, onClose }) {
  if (!isOpen) return null;

  const integrations = [
    {
      name: 'Company Policy PDFs',
      detail: 'HR rules, engineering SLAs, and uploaded team documents',
      badge: 'Active',
      icon: BookOpen,
      iconColor: 'text-[#4A4740]',
    },
    {
      name: 'Atlassian Jira',
      detail: 'Reads issues, sprint boards, and blockers configured via JIRA_* variables',
      badge: 'Configured via .env',
      icon: Briefcase,
      iconColor: 'text-[#2563EB]',
    },
    {
      name: 'Notion Workspace',
      detail: 'Searches workspace pages, PRDs, and sync notes via NOTION_API_KEY',
      badge: 'Configured via .env',
      icon: FileText,
      iconColor: 'text-[#B45309]',
    },
    {
      name: 'Gmail',
      detail: 'Searches recent inbox messages and threads via Google OAuth2',
      badge: 'Configured via .env',
      icon: Mail,
      iconColor: 'text-[#BE123C]',
    },
    {
      name: 'Language Model & Search',
      detail: 'Answers generated with Groq API using local semantic document embeddings',
      badge: 'Active',
      icon: MessageSquare,
      iconColor: 'text-emerald-700',
    },
  ];

  return (
    <div className="fixed inset-0 z-50 bg-black/25 backdrop-blur-[2px] flex items-center justify-center p-4">
      <div className="bg-[#FFFFFF] border border-[#E6E3DB] rounded-2xl w-full max-w-2xl max-h-[85vh] flex flex-col shadow-xl">
        <div className="px-6 py-4 border-b border-[#EFECE5] flex items-center justify-between">
          <div>
            <h2 className="text-base font-semibold text-[#1A1917]">Connected Tools</h2>
            <p className="text-xs text-[#6E6A61]">
              Knowledge sources currently available to your workspace
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1.5 rounded-lg text-[#7A756B] hover:text-[#1A1917] hover:bg-[#F3F1EC] transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-6 overflow-y-auto space-y-3 text-xs flex-1">
          {integrations.map((item) => {
            const Icon = item.icon;
            return (
              <div
                key={item.name}
                className="p-3.5 rounded-xl border border-[#EAE7DF] bg-[#FAF9F7] flex items-center justify-between gap-4"
              >
                <div className="flex items-center space-x-3">
                  <div className="p-2 rounded-lg bg-[#FFFFFF] border border-[#EAE7DF]">
                    <Icon className={`w-4 h-4 ${item.iconColor}`} />
                  </div>
                  <div>
                    <div className="font-semibold text-[#1A1917]">{item.name}</div>
                    <div className="text-[11px] text-[#6E6A61] mt-0.5">{item.detail}</div>
                  </div>
                </div>
                <span className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-[#EFECE5] text-[#4A4740] flex-shrink-0">
                  {item.badge}
                </span>
              </div>
            );
          })}

          <div className="p-4 rounded-xl border border-[#EAE7DF] bg-[#FFFFFF] text-[11px] text-[#6E6A61] leading-relaxed">
            Integration keys are read from <code className="font-mono text-[#1A1917]">ai-service/.env</code>. If an external integration is not configured, EasyMark safely uses sample workspace data for that source.
          </div>
        </div>

        <div className="px-6 py-3 border-t border-[#EFECE5] bg-[#FAF9F7] flex justify-end rounded-b-2xl">
          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-lg bg-[#EFECE5] hover:bg-[#E4E0D6] text-[#1A1917] text-xs font-medium transition-colors"
          >
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
