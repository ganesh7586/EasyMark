import React, { useState, useEffect, useRef } from 'react';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import ChatMessage from './components/ChatMessage';
import ChatInput from './components/ChatInput';
import ExecutionTraceModal from './components/ExecutionTraceModal';
import SettingsModal from './components/SettingsModal';
import UploadModal from './components/UploadModal';
import AnalyticsModal from './components/AnalyticsModal';
import { queryAgent, streamAgentQuery, getThreadHistory, deleteThread, getGatewayHealth } from './services/api';
import {
  BookOpen,
  Briefcase,
  FileText,
  Mail,
  Loader2,
  AlertCircle,
  ArrowUpRight,
} from 'lucide-react';

const STARTER_PROMPTS = [
  {
    title: 'HR & Remote Work Policy',
    subtitle: 'Check working hours, equipment allowance, or leave guidelines',
    query: 'What are the company policies regarding remote work equipment and core working hours?',
    icon: BookOpen,
    accent: 'text-[#4A4740]',
  },
  {
    title: 'Jira Tasks & Blockers',
    subtitle: 'Inspect open issues, blockers, or project sprint status',
    query: 'What sprint issues or tasks are currently open in Jira?',
    icon: Briefcase,
    accent: 'text-[#2563EB]',
  },
  {
    title: 'Notion Workspace',
    subtitle: 'Find architecture specs, project docs, or team pages',
    query: 'Search Notion for Welcome to Notion or recent workspace pages.',
    icon: FileText,
    accent: 'text-[#B45309]',
  },
  {
    title: 'Gmail Inbox',
    subtitle: 'Look up recent emails, approvals, or project notifications',
    query: 'Search my emails for EasyMark or Notion.',
    icon: Mail,
    accent: 'text-[#BE123C]',
  },
];

export default function App() {
  const [threads, setThreads] = useState(() => {
    try {
      const saved = localStorage.getItem('easymark_threads');
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [currentThreadId, setCurrentThreadId] = useState(() => `session_${Date.now()}`);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [healthStatus, setHealthStatus] = useState('healthy');
  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [traceModalOpen, setTraceModalOpen] = useState(false);
  const [settingsModalOpen, setSettingsModalOpen] = useState(false);
  const [uploadModalOpen, setUploadModalOpen] = useState(false);
  const [analyticsModalOpen, setAnalyticsModalOpen] = useState(false);
  const [selectedTraceData, setSelectedTraceData] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);

  const messagesEndRef = useRef(null);

  useEffect(() => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, isLoading]);

  useEffect(() => {
    try {
      localStorage.setItem('easymark_threads', JSON.stringify(threads));
    } catch (e) {
      console.warn('Failed to save threads to localStorage', e);
    }
  }, [threads]);

  useEffect(() => {
    getGatewayHealth()
      .then((res) => {
        if (res && res.status) {
          setHealthStatus(res.status);
        }
      })
      .catch(() => {
        setHealthStatus('standby');
      });
  }, []);

  const handleNewChat = () => {
    const newId = `session_${Date.now()}`;
    setCurrentThreadId(newId);
    setMessages([]);
    setErrorMessage(null);
  };

  const handleSelectThread = async (threadId) => {
    setCurrentThreadId(threadId);
    setErrorMessage(null);
    try {
      const res = await getThreadHistory(threadId);
      const historyList = res?.data?.history || res?.history;
      if (res && res.success && Array.isArray(historyList)) {
        const loadedMessages = historyList.map((turn, i) => {
          if (turn.role === 'user') {
            return {
              id: `user_${i}`,
              role: 'user',
              content: turn.content || turn.query,
              timestamp: turn.timestamp || new Date().toISOString(),
            };
          }
          return {
            id: `agent_${i}`,
            role: 'assistant',
            content: turn.content || turn.response,
            citations: turn.citations || [],
            grounding_confidence: turn.grounding_confidence,
            routing_decision: turn.routing_decision,
            resolved_query: turn.resolved_query,
            original_query: turn.original_query,
            execution_trace: turn.execution_trace,
            latency_ms: turn.latency_ms,
            timestamp: turn.timestamp || new Date().toISOString(),
          };
        });
        setMessages(loadedMessages);
      } else {
        const localThread = threads.find((t) => t.id === threadId);
        setMessages(localThread?.messages || []);
      }
    } catch (err) {
      console.warn('Could not load remote thread history, checking local', err);
      const localThread = threads.find((t) => t.id === threadId);
      setMessages(localThread?.messages || []);
    }
  };

  const handleDeleteThread = async (threadId) => {
    try {
      await deleteThread(threadId);
    } catch {
      // Ignore network errors on delete
    }
    const updated = threads.filter((t) => t.id !== threadId);
    setThreads(updated);
    if (currentThreadId === threadId) {
      handleNewChat();
    }
  };

  const handleSendMessage = async (queryText) => {
    if (!queryText.trim() || isLoading) return;
    setErrorMessage(null);

    const userMessage = {
      id: `user_${Date.now()}`,
      role: 'user',
      content: queryText,
      timestamp: new Date().toISOString(),
    };

    const asstId = `asst_${Date.now()}`;
    const placeholderAssistant = {
      id: asstId,
      role: 'assistant',
      content: '',
      isStreaming: true,
      routing_decision: 'searching',
      citations: [],
      timestamp: new Date().toISOString(),
    };

    const messagesWithUser = [...messages, userMessage];
    setMessages([...messagesWithUser, placeholderAssistant]);
    setIsLoading(true);

    let accumulatedContent = '';
    let currentMetadata = {};
    let currentCitations = [];
    let currentGroundingScore = null;
    let currentTrace = null;
    let totalLatency = null;

    try {
      await streamAgentQuery(queryText, currentThreadId, 'employee_default', {
        onMetadata: (meta) => {
          currentMetadata = meta;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === asstId
                ? {
                    ...msg,
                    routing_decision: meta.route || meta.intent,
                    resolved_query: meta.resolved_query,
                  }
                : msg
            )
          );
        },
        onChunk: (token) => {
          accumulatedContent += token;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === asstId
                ? { ...msg, content: accumulatedContent }
                : msg
            )
          );
        },
        onCitations: (citePayload) => {
          currentCitations = citePayload.citations || [];
          currentGroundingScore = citePayload.grounding_score;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === asstId
                ? {
                    ...msg,
                    citations: currentCitations,
                    grounding_confidence: currentGroundingScore,
                  }
                : msg
            )
          );
        },
        onTrace: (tracePayload) => {
          currentTrace = tracePayload;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === asstId
                ? { ...msg, execution_trace: tracePayload }
                : msg
            )
          );
        },
        onDone: (donePayload) => {
          totalLatency = donePayload?.latency_ms;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === asstId
                ? {
                    ...msg,
                    isStreaming: false,
                    latency_ms: totalLatency,
                  }
                : msg
            )
          );
        },
        onError: (err) => {
          throw err;
        },
      });

      setThreads((prev) => {
        const title = queryText.length > 42 ? `${queryText.substring(0, 42)}…` : queryText;
        const finalAsst = {
          id: asstId,
          role: 'assistant',
          content: accumulatedContent,
          citations: currentCitations,
          grounding_confidence: currentGroundingScore,
          routing_decision: currentMetadata.route,
          resolved_query: currentMetadata.resolved_query,
          original_query: queryText,
          execution_trace: currentTrace,
          latency_ms: totalLatency,
          timestamp: new Date().toISOString(),
        };
        const updatedHistory = [...messagesWithUser, finalAsst];
        const existing = prev.find((t) => t.id === currentThreadId);
        if (existing) {
          return prev.map((t) =>
            t.id === currentThreadId
              ? { ...t, turnsCount: updatedHistory.length, messages: updatedHistory }
              : t
          );
        }
        return [
          {
            id: currentThreadId,
            title,
            turnsCount: updatedHistory.length,
            messages: updatedHistory,
            createdAt: new Date().toISOString(),
          },
          ...prev,
        ];
      });
    } catch (err) {
      console.warn('Streaming notice, falling back to standard queryAgent', err);
      try {
        const response = await queryAgent(queryText, currentThreadId, 'employee_default');
        const payload = response.data || response;
        const fallbackAsst = {
          id: asstId,
          role: 'assistant',
          content: payload.answer || payload.response || 'Done.',
          citations: payload.citations || [],
          grounding_confidence: payload.grounding_score ?? payload.grounding_confidence,
          routing_decision: payload.route || payload.routing_decision,
          resolved_query: payload.resolved_query,
          original_query: queryText,
          execution_trace: payload.execution_trace || payload.trace,
          latency_ms: payload.latency_ms,
          timestamp: new Date().toISOString(),
          isStreaming: false,
        };
        setMessages([...messagesWithUser, fallbackAsst]);
      } catch (innerErr) {
        const rawErr = innerErr.response?.data?.error;
        const errMsg =
          (typeof rawErr === 'object' ? rawErr?.message : rawErr) ||
          innerErr.message ||
          'Failed to reach EasyMark backend';
        setErrorMessage(errMsg);
        const errorReply = {
          id: asstId,
          role: 'assistant',
          content: `**Could not reach the backend service**: ${errMsg}\n\nMake sure both the Express gateway (port 5000) and FastAPI service (port 8000) are running.`,
          routing_decision: 'error',
          grounding_confidence: 0,
          timestamp: new Date().toISOString(),
          isStreaming: false,
        };
        setMessages([...messagesWithUser, errorReply]);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleOpenTrace = (message) => {
    setSelectedTraceData({
      trace: message.execution_trace,
      metadata: {
        routing_decision: message.routing_decision,
        grounding_confidence: message.grounding_confidence,
        latency_ms: message.latency_ms,
        resolved_query: message.resolved_query,
        original_query: message.original_query,
      },
    });
    setTraceModalOpen(true);
  };

  return (
    <div className="flex h-screen w-screen overflow-hidden bg-[#FAF9F7] text-[#1A1917] font-sans">
      <Sidebar
        threads={threads}
        currentThreadId={currentThreadId}
        onSelectThread={handleSelectThread}
        onDeleteThread={handleDeleteThread}
        onOpenDocuments={() => setUploadModalOpen(true)}
        onOpenSettings={() => setSettingsModalOpen(true)}
        isOpen={sidebarOpen}
      />

      <div className="flex flex-col flex-1 h-full min-w-0">
        <Header
          onNewChat={handleNewChat}
          healthStatus={healthStatus}
          onOpenSettings={() => setSettingsModalOpen(true)}
          onOpenUpload={() => setUploadModalOpen(true)}
          onOpenAnalytics={() => setAnalyticsModalOpen(true)}
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
        />

        {errorMessage && (
          <div className="mx-6 mt-3 px-4 py-2.5 rounded-xl bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between max-w-3xl self-center w-full">
            <div className="flex items-center space-x-2">
              <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
              <span>{errorMessage}</span>
            </div>
            <button
              onClick={() => setErrorMessage(null)}
              className="text-rose-700 hover:text-rose-950 text-[11px] font-medium ml-4"
            >
              Dismiss
            </button>
          </div>
        )}

        <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-8">
          <div className="max-w-3xl mx-auto">
            {messages.length === 0 ? (
              <div className="py-10 sm:py-16 space-y-8">
                <div className="space-y-2.5 max-w-xl">
                  <h2 className="font-editorial text-4xl sm:text-[42px] leading-[1.12] text-[#1A1917] tracking-tight">
                    What would you like to look up today?
                  </h2>
                  <p className="text-[15px] text-[#6E6A61] leading-relaxed">
                    Ask a question across company policy PDFs, Jira tickets, Notion pages, or your Gmail inbox. Every answer links back to the source it came from.
                  </p>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  {STARTER_PROMPTS.map((item) => {
                    const Icon = item.icon;
                    return (
                      <button
                        key={item.title}
                        type="button"
                        onClick={() => handleSendMessage(item.query)}
                        disabled={isLoading}
                        className="group p-4 rounded-xl bg-[#FFFFFF] border border-[#E8E5DE] hover:border-[#C9C4B8] hover:shadow-[0_2px_8px_rgba(26,25,23,0.04)] text-left transition-all flex flex-col justify-between"
                      >
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <div className="flex items-center space-x-2">
                              <Icon className={`w-4 h-4 ${item.accent}`} />
                              <span className="font-semibold text-[13px] text-[#1A1917]">
                                {item.title}
                              </span>
                            </div>
                            <ArrowUpRight className="w-3.5 h-3.5 text-[#ABA69B] group-hover:text-[#1A1917] transition-colors" />
                          </div>
                          <p className="text-[12px] text-[#6E6A61] leading-relaxed">
                            {item.subtitle}
                          </p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            ) : (
              messages.map((msg) => (
                <ChatMessage
                  key={msg.id}
                  message={msg}
                  onOpenTrace={() => handleOpenTrace(msg)}
                />
              ))
            )}

            {isLoading && !messages.some((m) => m.isStreaming) && (
              <div className="flex items-start space-x-3.5 mb-8">
                <div className="w-7 h-7 rounded-lg bg-[#1A1917] text-[#FAF9F7] flex items-center justify-center text-[11px] font-semibold flex-shrink-0">
                  EM
                </div>
                <div className="px-4 py-3 rounded-2xl bg-[#FFFFFF] border border-[#EAE7DF] text-[13px] text-[#5C5850] flex items-center space-x-2.5">
                  <Loader2 className="w-4 h-4 animate-spin text-[#1A1917]" />
                  <span>Looking through your documents and connected tools…</span>
                </div>
              </div>
            )}

            <div ref={messagesEndRef} />
          </div>
        </div>

        <ChatInput onSendMessage={handleSendMessage} isLoading={isLoading} />
      </div>

      {selectedTraceData && (
        <ExecutionTraceModal
          isOpen={traceModalOpen}
          onClose={() => setTraceModalOpen(false)}
          trace={selectedTraceData.trace}
          metadata={selectedTraceData.metadata}
        />
      )}

      <SettingsModal
        isOpen={settingsModalOpen}
        onClose={() => setSettingsModalOpen(false)}
      />

      <UploadModal
        isOpen={uploadModalOpen}
        onClose={() => setUploadModalOpen(false)}
        onDocumentUpdated={() => getGatewayHealth().catch(() => {})}
      />

      <AnalyticsModal
        isOpen={analyticsModalOpen}
        onClose={() => setAnalyticsModalOpen(false)}
      />
    </div>
  );
}
