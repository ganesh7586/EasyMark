import React, { useState, useEffect, useRef, useCallback } from 'react';
import {
  BrowserRouter,
  Navigate,
  Route,
  Routes,
  useLocation,
  useNavigate,
} from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import LoginPage from './pages/LoginPage';
import RegisterOrgPage from './pages/RegisterOrgPage';
import AcceptInvitePage from './pages/AcceptInvitePage';
import Header from './components/Header';
import Sidebar from './components/Sidebar';
import ChatMessage from './components/ChatMessage';
import ChatInput from './components/ChatInput';
import ExecutionTraceModal from './components/ExecutionTraceModal';
import DocumentsView from './components/DocumentsView';
import IntegrationsView from './components/IntegrationsView';
import AnalyticsView from './components/AnalyticsView';
import TeamView from './components/TeamView';
import AuditLogsView from './components/AuditLogsView';
import CommandPalette from './components/CommandPalette';
import ToastContainer from './components/ToastContainer';
import {
  queryAgent,
  streamAgentQuery,
  getThreadHistory,
  deleteThread,
  getGatewayHealth,
} from './services/api';
import {
  BookOpen,
  Briefcase,
  FileCode,
  Mail,
  Send,
  Loader2,
  AlertCircle,
  CornerDownLeft,
} from 'lucide-react';

const PATH_TO_VIEW = {
  '/': 'assistant',
  '/documents': 'documents',
  '/integrations': 'integrations',
  '/analytics': 'analytics',
  '/team': 'team',
  '/audit': 'audit',
};

const VIEW_TO_PATH = {
  assistant: '/',
  documents: '/documents',
  integrations: '/integrations',
  analytics: '/analytics',
  team: '/team',
  audit: '/audit',
};

const SUGGESTED_PROMPTS = [
  {
    source: 'Policies',
    text: 'What are the company policies regarding remote work equipment and core working hours?',
    icon: BookOpen,
    iconColor: 'text-zinc-500',
  },
  {
    source: 'Jira',
    text: 'What sprint issues or tasks are currently open in Jira?',
    icon: Briefcase,
    iconColor: 'text-[#2563EB]',
  },
  {
    source: 'Notion',
    text: 'Search Notion for project docs or recent workspace pages.',
    icon: FileCode,
    iconColor: 'text-amber-600',
  },
  {
    source: 'Gmail',
    text: 'What are my recent mails in company inbox?',
    icon: Mail,
    iconColor: 'text-rose-600',
  },
  {
    source: 'Send Mail',
    text: 'Draft and send a work update email summarizing our Jira status to company email.',
    icon: Send,
    iconColor: 'text-[#2563EB]',
  },
];

function WorkspaceShell() {
  const { user, organization, hasPermission } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();

  const activeView = PATH_TO_VIEW[location.pathname] || 'assistant';
  const setActiveView = useCallback(
    (viewId) => {
      navigate(VIEW_TO_PATH[viewId] || '/');
    },
    [navigate]
  );

  const storageKey = `easymark_threads_${user.orgId}_${user.id}`;

  const [sidebarOpen, setSidebarOpen] = useState(true);
  const [commandOpen, setCommandOpen] = useState(false);

  const [threads, setThreads] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? JSON.parse(saved) : [];
    } catch {
      return [];
    }
  });

  const [currentThreadId, setCurrentThreadId] = useState(() => `session_${Date.now()}`);
  const [messages, setMessages] = useState([]);
  const [isLoading, setIsLoading] = useState(false);
  const [healthStatus, setHealthStatus] = useState('healthy');
  const [traceModalOpen, setTraceModalOpen] = useState(false);
  const [selectedTraceData, setSelectedTraceData] = useState(null);
  const [errorMessage, setErrorMessage] = useState(null);
  const [draftQuery, setDraftQuery] = useState('');
  const [toasts, setToasts] = useState([]);

  const messagesEndRef = useRef(null);

  const addToast = useCallback((toast) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    setToasts((prev) => [...prev, { id, ...toast }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((item) => item.id !== id));
    }, 3800);
  }, []);

  const dismissToast = useCallback((id) => {
    setToasts((prev) => prev.filter((item) => item.id !== id));
  }, []);

  useEffect(() => {
    const handleGlobalKey = (e) => {
      if ((e.metaKey || e.ctrlKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        setCommandOpen((open) => !open);
      }
    };
    window.addEventListener('keydown', handleGlobalKey);
    return () => window.removeEventListener('keydown', handleGlobalKey);
  }, []);

  useEffect(() => {
    if (activeView === 'assistant') {
      messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [messages, isLoading, activeView]);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(threads));
    } catch (e) {
      console.warn('Failed to save threads to localStorage', e);
    }
  }, [threads, storageKey]);

  const refreshHealth = useCallback(() => {
    getGatewayHealth()
      .then((res) => {
        if (res?.status) setHealthStatus(res.status);
      })
      .catch(() => setHealthStatus('standby'));
  }, []);

  useEffect(() => {
    refreshHealth();
  }, [refreshHealth]);

  const currentThreadObj = threads.find((t) => t.id === currentThreadId);

  const handleNewChat = () => {
    setCurrentThreadId(`session_${Date.now()}`);
    setMessages([]);
    setErrorMessage(null);
  };

  const handleSelectThread = async (threadId) => {
    setCurrentThreadId(threadId);
    setErrorMessage(null);
    const localThread = threads.find((t) => t.id === threadId);

    try {
      const res = await getThreadHistory(threadId);
      const historyList = res?.data?.history || res?.history;
      if (res && res.success && Array.isArray(historyList) && historyList.length > 0) {
        const loadedMessages = [];
        historyList.forEach((turn, i) => {
          if (turn.role === 'user') {
            loadedMessages.push({
              id: `user_${i}`,
              role: 'user',
              content: turn.content || turn.query,
              timestamp: turn.timestamp || turn.created_at || new Date().toISOString(),
            });
          } else if (turn.role === 'assistant') {
            loadedMessages.push({
              id: `agent_${i}`,
              role: 'assistant',
              content: turn.content || turn.response || turn.answer || '',
              citations: turn.citations || [],
              grounding_confidence: turn.grounding_confidence ?? turn.grounding_score,
              routing_decision: turn.routing_decision || turn.route,
              resolved_query: turn.resolved_query,
              original_query: turn.original_query || turn.query,
              execution_trace: turn.execution_trace,
              latency_ms: turn.latency_ms,
              timestamp: turn.timestamp || turn.created_at || new Date().toISOString(),
            });
          } else {
            if (turn.query) {
              loadedMessages.push({
                id: `user_${i}`,
                role: 'user',
                content: turn.query,
                timestamp: turn.created_at || new Date().toISOString(),
              });
            }
            if (turn.answer || turn.response) {
              loadedMessages.push({
                id: `agent_${i}`,
                role: 'assistant',
                content: turn.answer || turn.response || '',
                citations: turn.citations || [],
                grounding_confidence: turn.grounding_score ?? turn.grounding_confidence,
                routing_decision: turn.route || turn.routing_decision,
                resolved_query: turn.resolved_query,
                original_query: turn.query,
                execution_trace: turn.execution_trace,
                latency_ms: turn.latency_ms,
                timestamp: turn.created_at || new Date().toISOString(),
              });
            }
          }
        });

        setMessages(loadedMessages.length > 0 ? loadedMessages : (localThread?.messages || []));
      } else {
        setMessages(localThread?.messages || []);
      }
    } catch {
      setMessages(localThread?.messages || []);
    }
  };

  const saveTurnToThreads = useCallback((threadId, queryText, messagesWithUser, finalAsst) => {
    setThreads((prev) => {
      const title = queryText.length > 40 ? `${queryText.substring(0, 40)}…` : queryText;
      const updatedHistory = [...messagesWithUser, finalAsst];
      const existing = prev.find((t) => t.id === threadId);
      if (existing) {
        return prev.map((t) =>
          t.id === threadId
            ? { ...t, turnsCount: updatedHistory.length, messages: updatedHistory }
            : t
        );
      }
      return [
        {
          id: threadId,
          title,
          turnsCount: updatedHistory.length,
          messages: updatedHistory,
          createdAt: new Date().toISOString(),
        },
        ...prev,
      ];
    });
  }, []);

  const handleActionUpdated = useCallback(
    (actionId, newStatus, updatedArgs, executionResult) => {
      setMessages((prev) =>
        prev.map((m) =>
          m.proposed_action?.actionId === actionId
            ? {
                ...m,
                proposed_action: {
                  ...m.proposed_action,
                  status: newStatus,
                  arguments: updatedArgs,
                  executionResult,
                },
              }
            : m
        )
      );
      setThreads((prev) =>
        prev.map((t) =>
          t.id === currentThreadId
            ? {
                ...t,
                messages: (t.messages || []).map((m) =>
                  m.proposed_action?.actionId === actionId
                    ? {
                        ...m,
                        proposed_action: {
                          ...m.proposed_action,
                          status: newStatus,
                          arguments: updatedArgs,
                          executionResult,
                        },
                      }
                    : m
                ),
              }
            : t
        )
      );
    },
    [currentThreadId]
  );

  const handleDeleteThread = async (threadId) => {
    try {
      await deleteThread(threadId);
    } catch {
      // Ignore network errors
    }
    setThreads((prev) => prev.filter((t) => t.id !== threadId));
    if (currentThreadId === threadId) {
      handleNewChat();
    }
  };

  const handleSendMessage = async (queryText) => {
    if (!queryText.trim() || isLoading) return;
    setActiveView('assistant');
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
      routing_decision: 'processing',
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
    let currentProposedAction = null;
    let currentTrace = null;
    let totalLatency = null;

    try {
      await streamAgentQuery(queryText, currentThreadId, user.id, {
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
              msg.id === asstId ? { ...msg, content: accumulatedContent } : msg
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
        onAction: (actionPayload) => {
          currentProposedAction = actionPayload;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === asstId ? { ...msg, proposed_action: actionPayload } : msg
            )
          );
        },
        onTrace: (tracePayload) => {
          currentTrace = tracePayload;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === asstId ? { ...msg, execution_trace: tracePayload } : msg
            )
          );
        },
        onDone: (donePayload) => {
          totalLatency = donePayload?.latency_ms;
          setMessages((prev) =>
            prev.map((msg) =>
              msg.id === asstId
                ? { ...msg, isStreaming: false, latency_ms: totalLatency }
                : msg
            )
          );
        },
        onError: (err) => {
          throw err;
        },
      });

      if (!accumulatedContent.trim()) {
        throw new Error('Stream completed with empty response');
      }

      const finalAsst = {
        id: asstId,
        role: 'assistant',
        content: accumulatedContent,
        citations: currentCitations,
        grounding_confidence: currentGroundingScore,
        routing_decision: currentMetadata.route,
        resolved_query: currentMetadata.resolved_query,
        original_query: queryText,
        proposed_action: currentProposedAction,
        execution_trace: currentTrace,
        latency_ms: totalLatency,
        timestamp: new Date().toISOString(),
        isStreaming: false,
      };
      setMessages((prev) => prev.map((msg) => (msg.id === asstId ? finalAsst : msg)));
      saveTurnToThreads(currentThreadId, queryText, messagesWithUser, finalAsst);
    } catch {
      try {
        const response = await queryAgent(queryText, currentThreadId, user.id);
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
          proposed_action: payload.proposed_action || null,
          execution_trace: payload.execution_trace || payload.trace,
          latency_ms: payload.latency_ms,
          timestamp: new Date().toISOString(),
          isStreaming: false,
        };
        setMessages([...messagesWithUser, fallbackAsst]);
        saveTurnToThreads(currentThreadId, queryText, messagesWithUser, fallbackAsst);
      } catch (innerErr) {
        const rawErr = innerErr.response?.data?.error;
        const errMsg =
          (typeof rawErr === 'object' ? rawErr?.message : rawErr) ||
          innerErr.message ||
          'Failed to reach EasyMark gateway';
        setErrorMessage(errMsg);
        const errorReply = {
          id: asstId,
          role: 'assistant',
          content: `**Unable to complete request**: ${errMsg}\n\nVerify that both the Express gateway (port 5000) and FastAPI service (port 8000) are running.`,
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
    <div className="flex h-screen w-screen overflow-hidden bg-[#FAFAFA] text-zinc-950 font-sans">
      <Sidebar
        activeView={activeView}
        onNavigate={setActiveView}
        threads={threads}
        currentThreadId={currentThreadId}
        onSelectThread={handleSelectThread}
        onNewChat={handleNewChat}
        onDeleteThread={handleDeleteThread}
        onOpenCommandPalette={() => setCommandOpen(true)}
        healthStatus={healthStatus}
        isOpen={sidebarOpen}
      />

      <div className="flex flex-col flex-1 h-full min-w-0">
        <Header
          activeView={activeView}
          currentThreadTitle={messages.length > 0 ? currentThreadObj?.title : null}
          onNewChat={handleNewChat}
          onGoToDocuments={() => setActiveView('documents')}
          onToggleSidebar={() => setSidebarOpen((v) => !v)}
          onOpenCommandPalette={() => setCommandOpen(true)}
        />

        {activeView === 'assistant' && (
          <>
            {errorMessage && (
              <div className="mx-6 mt-3 px-4 py-2 rounded-lg bg-rose-50 border border-rose-200 text-rose-800 text-xs flex items-center justify-between max-w-3xl self-center w-full">
                <div className="flex items-center space-x-2">
                  <AlertCircle className="w-4 h-4 text-rose-600 flex-shrink-0" />
                  <span>{errorMessage}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setErrorMessage(null)}
                  className="text-rose-700 hover:text-rose-950 text-[11px] font-medium ml-4"
                >
                  Dismiss
                </button>
              </div>
            )}

            <div className="flex-1 overflow-y-auto px-4 sm:px-6 py-6">
              <div className="max-w-3xl mx-auto">
                {messages.length === 0 ? (
                  <div className="py-10 sm:py-12 space-y-6">
                    <div className="space-y-1.5">
                      <h1 className="text-xl font-semibold text-zinc-950 tracking-tight">
                        {organization?.name || 'EasyMark'} Assistant
                      </h1>
                      <p className="text-[13.5px] text-zinc-500">
                        Search company policies, connected Gmail, Jira, and Notion—or draft and send work update emails to{' '}
                        <span className="font-medium text-zinc-700">
                          {organization?.primaryEmail || 'your company email'}
                        </span>
                        .
                      </p>
                    </div>

                    <div className="border border-zinc-200 rounded-xl bg-white divide-y divide-zinc-100 overflow-hidden">
                      <div className="px-4 py-2 bg-zinc-50/80 text-[11px] font-medium uppercase tracking-wider text-zinc-500">
                        Suggested actions & lookups
                      </div>
                      {SUGGESTED_PROMPTS.map((item) => {
                        const Icon = item.icon;
                        return (
                          <button
                            key={item.source}
                            type="button"
                            disabled={isLoading}
                            onClick={() => handleSendMessage(item.text)}
                            className="w-full px-4 py-3 flex items-center justify-between gap-4 text-left hover:bg-zinc-50 transition-colors group"
                          >
                            <div className="flex items-center space-x-3 min-w-0">
                              <Icon className={`w-4 h-4 flex-shrink-0 ${item.iconColor}`} />
                              <span className="text-[13px] text-zinc-800 group-hover:text-zinc-950 truncate">
                                {item.text}
                              </span>
                            </div>
                            <div className="flex items-center space-x-2 flex-shrink-0">
                              <span className="px-2 py-0.5 rounded bg-zinc-100 text-[11px] font-medium text-zinc-600">
                                {item.source}
                              </span>
                              <CornerDownLeft className="w-3.5 h-3.5 text-zinc-300 group-hover:text-zinc-600 transition-colors" />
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
                      onOpenTrace={handleOpenTrace}
                      onActionUpdated={handleActionUpdated}
                      onNotify={addToast}
                    />
                  ))
                )}

                {isLoading && !messages.some((m) => m.isStreaming) && (
                  <div className="flex items-center space-x-2.5 py-3 text-xs text-zinc-500">
                    <Loader2 className="w-3.5 h-3.5 animate-spin text-[#2563EB]" />
                    <span>Searching company workspace…</span>
                  </div>
                )}

                <div ref={messagesEndRef} />
              </div>
            </div>

            <ChatInput
              onSendMessage={handleSendMessage}
              isLoading={isLoading}
              draftQuery={draftQuery}
              onClearDraft={() => setDraftQuery('')}
            />
          </>
        )}

        {activeView === 'documents' && (
          <DocumentsView
            onNotify={addToast}
            onDocumentsChanged={refreshHealth}
            onAskAboutDocument={(prompt) => {
              setActiveView('assistant');
              setDraftQuery(prompt);
            }}
          />
        )}

        {activeView === 'integrations' && <IntegrationsView onNotify={addToast} />}

        {activeView === 'analytics' && <AnalyticsView />}

        {activeView === 'team' && hasPermission('org.manage_team') && (
          <TeamView currentUserId={user.id} onNotify={addToast} />
        )}

        {activeView === 'audit' && hasPermission('audit.view') && <AuditLogsView />}
      </div>

      {selectedTraceData && (
        <ExecutionTraceModal
          isOpen={traceModalOpen}
          onClose={() => setTraceModalOpen(false)}
          trace={selectedTraceData.trace}
          metadata={selectedTraceData.metadata}
        />
      )}

      <CommandPalette
        isOpen={commandOpen}
        onClose={() => setCommandOpen(false)}
        onNavigate={setActiveView}
        onNewChat={handleNewChat}
        onRunQuery={(q) => handleSendMessage(q)}
        threads={threads}
        onSelectThread={handleSelectThread}
      />

      <ToastContainer toasts={toasts} onDismiss={dismissToast} />
    </div>
  );
}

function ProtectedRoute({ children }) {
  const { isAuthenticated, loading } = useAuth();
  if (loading) {
    return (
      <div className="min-h-screen bg-[#FAFAFA] flex items-center justify-center text-xs text-zinc-500">
        Loading workspace…
      </div>
    );
  }
  if (!isAuthenticated) {
    return <Navigate to="/login" replace />;
  }
  return children;
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterOrgPage />} />
          <Route path="/accept-invite" element={<AcceptInvitePage />} />
          <Route
            path="/*"
            element={
              <ProtectedRoute>
                <WorkspaceShell />
              </ProtectedRoute>
            }
          />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}
