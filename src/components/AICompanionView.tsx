import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import { App as CapacitorApp } from '@capacitor/app';
import {
  AlertCircle,
  BookOpen,
  Check,
  Cloud,
  CloudOff,
  Cpu,
  Edit3,
  ExternalLink,
  Globe,
  History,
  Loader2,
  MessageSquarePlus,
  RefreshCw,
  Search,
  Send,
  Sparkles,
  Square,
  Trash2,
  X,
} from 'lucide-react';
import {
  KNOWLEDGE_BASE,
  KNOWLEDGE_BASE_VERSION,
  matchKnowledgeForQuery,
} from '../data/knowledgeBase';
import { hasConfiguredApiBase, isNativeApp } from '../lib/api';
import { AIMarkdown } from '../lib/aiMarkdown';
import {
  buildLocalLlmPrompt,
  createUnsupportedLocalAiState,
  decideQueryRoute,
  getPerformanceProfileSettings,
  localAiBridge,
  queryAsksAboutLevelUpDocs,
  type LocalAiState,
} from '../lib/localAi';
import { LocalAiSettingsModal } from './LocalAiSettingsModal';
import { retrieveRelevantKnowledge } from '../lib/localRag';
import { useBackInterceptor } from '../lib/backNavigation';
import { buildPersonalDevelopmentContext } from '../lib/personalContext';
import {
  applyJobToConversationObject,
  cancelAIJobOnServer,
  fetchAIJobBatch,
  isActiveJobStatus,
  notifyAIReplyFinished,
  streamAIJob,
  submitAIJob,
  upsertAssistantMessage,
} from '../lib/aiJobs';
import type {
  AIGenerationJob,
  AIWebSource,
  AIConversation,
  AIConversationSyncStatus,
  ChatMessage,
  LevelUpState,
  LocalAIJobRecord,
} from '../types/levelup';
import { makeId } from '../lib/storage';
import { useKeyboardViewport } from '../lib/useKeyboardViewport';
import {
  buildConversationPreview,
  createNewConversation,
  formatRelativeTimestamp,
  generateConversationTitle,
  mergeAIConversations,
  sanitizeSafeWebUrl,
} from '../lib/aiHistory';
import {
  clearAITombstoneFromDb,
  deleteAIConversationFromDb,
  deleteLocalAIJobFromDb,
  loadAllAIConversations,
  loadAllLocalAIJobs,
  loadAITombstones,
  saveAIConversationToDb,
  saveAITombstoneToDb,
  saveLocalAIJobToDb,
} from '../lib/localDb';
import {
  deleteCloudConversation,
  fetchCloudConversations,
  pushCloudConversation,
} from '../lib/firebase';

interface AICompanionViewProps {
  user: User | null;
  state: LevelUpState;
  isOnline: boolean;
  onUpdateHistory: (messages: ChatMessage[]) => void;
}

type GenerationUIStage =
  | 'idle'
  | 'thinking'
  | 'searching'
  | 'generating'
  | 'receiving'
  | 'completed'
  | 'interrupted'
  | 'retrying';

const STAGE_LABEL: Record<Exclude<GenerationUIStage, 'idle'>, string> = {
  thinking: 'Thinking...',
  searching: 'Searching the web...',
  generating: 'Generating response...',
  receiving: 'Receiving response...',
  completed: 'Response completed',
  interrupted: 'Connection interrupted',
  retrying: 'Retrying...',
};

const WEB_SEARCH_PREF_KEY = 'levelup_ai_web_search_v1';
type WebSearchPref = 'on' | 'off' | null;

function readInitialWebSearchPref(): WebSearchPref {
  try {
    const val = localStorage.getItem(WEB_SEARCH_PREF_KEY);
    return val === 'on' || val === 'off' ? val : null;
  } catch {
    return null;
  }
}

function getSourceDomainLabel(source: AIWebSource): string {
  const title = source.title.trim();
  if (title && !/^https?:\/\//i.test(title)) return title;
  try {
    return new URL(source.url).hostname.replace(/^www\./i, '');
  } catch {
    return title || source.url;
  }
}

function SyncBadge({
  status,
  hasUser,
  onRetry,
  compact = false,
}: {
  status: AIConversationSyncStatus;
  hasUser: boolean;
  onRetry?: () => void;
  compact?: boolean;
}) {
  if (status === 'syncing') {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-[var(--accent-2)]">
        <Loader2 className="w-3 h-3 animate-spin" />
        {!compact && <span>Syncing</span>}
      </span>
    );
  }
  if (status === 'synced' && hasUser) {
    return (
      <span className="inline-flex items-center gap-1 text-[10px] text-[var(--emerald)]">
        <Cloud className="w-3 h-3" />
        {!compact && <span>Synced</span>}
      </span>
    );
  }
  if (status === 'error') {
    return (
      <button
        type="button"
        onClick={(e) => {
          e.stopPropagation();
          onRetry?.();
        }}
        className="inline-flex items-center gap-1 text-[10px] text-[var(--danger)] hover:underline cursor-pointer"
        title="Sync failed — click to retry"
      >
        <AlertCircle className="w-3 h-3" />
        {!compact && <span>Sync failed · Retry</span>}
      </button>
    );
  }
  return (
    <span className="inline-flex items-center gap-1 text-[10px] text-[var(--muted)]" title="Saved locally">
      <CloudOff className="w-3 h-3 shrink-0" />
      {!compact && <span className="hidden sm:inline">Saved locally</span>}
    </span>
  );
}

export const AICompanionView: React.FC<AICompanionViewProps> = ({
  user,
  state,
  isOnline,
  onUpdateHistory,
}) => {
  const [conversations, setConversations] = useState<AIConversation[]>([]);
  const [activeId, setActiveId] = useState<string>('');
  const [hydrated, setHydrated] = useState(false);

  const [input, setInput] = useState('');
  const [error, setError] = useState('');
  const [showKB, setShowKB] = useState(false);
  const [showHistory, setShowHistory] = useState(false);
  const [showLocalAiSettings, setShowLocalAiSettings] = useState(false);

  useBackInterceptor(showHistory || showKB, 35, () => {
    if (showKB) {
      setShowKB(false);
      return true;
    }
    if (showHistory) {
      setShowHistory(false);
      return true;
    }
    return false;
  });
  const [localAiState, setLocalAiState] = useState<LocalAiState>(() =>
    createUnsupportedLocalAiState()
  );

  const [searchQuery, setSearchQuery] = useState('');
  const [renamingId, setRenamingId] = useState<string | null>(null);
  const [renameDraft, setRenameDraft] = useState('');
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [cloudSyncingAll, setCloudSyncingAll] = useState(false);

  // Per-conversation background job state & live streaming UI stage
  const [jobRecords, setJobRecords] = useState<Record<string, LocalAIJobRecord>>({});
  const [stageByConv, setStageByConv] = useState<Record<string, GenerationUIStage>>({});
  const [streamingByConv, setStreamingByConv] = useState<
    Record<string, { messageId: string; content: string; jobId: string; sources?: AIWebSource[] }>
  >({});
  const [activeLocalReqId, setActiveLocalReqId] = useState<string>('');
  const [webSearchPref, setWebSearchPref] = useState<WebSearchPref>(readInitialWebSearchPref);

  const localReqMetaRef = useRef<
    Map<
      string,
      {
        conversationId: string;
        assistantMessageId: string;
        modelName: string;
        liveCaveat: boolean;
        buffer: string;
        createdAt: string;
        backendUsed: string;
      }
    >
  >(new Map());
  const localAiStateRef = useRef<LocalAiState>(localAiState);
  const { viewportHeight, isKeyboardOpen } = useKeyboardViewport();
  const [mobileChatHeight, setMobileChatHeight] = useState<number | null>(null);
  const rootContainerRef = useRef<HTMLDivElement | null>(null);
  const composerInputRef = useRef<HTMLInputElement | null>(null);
  const messagesScrollRef = useRef<HTMLDivElement | null>(null);
  const scrollEndRef = useRef<HTMLDivElement | null>(null);
  const syncedUidRef = useRef<string | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const completedBadgeTimersRef = useRef<Record<string, number>>({});
  const streamControllersRef = useRef<Map<string, AbortController>>(new Map());
  const stageTimersRef = useRef<Map<string, number>>(new Map());
  const persistThrottleRef = useRef<Map<string, number>>(new Map());
  const conversationsRef = useRef<AIConversation[]>([]);
  const jobRecordsRef = useRef<Record<string, LocalAIJobRecord>>({});
  const activeIdRef = useRef<string>('');
  const isOnlineRef = useRef<boolean>(isOnline);
  const notifyEnabledRef = useRef<boolean>(state.settings.aiCompletionNotifications !== false);

  useEffect(() => {
    conversationsRef.current = conversations;
  }, [conversations]);
  useEffect(() => {
    jobRecordsRef.current = jobRecords;
  }, [jobRecords]);
  useEffect(() => {
    activeIdRef.current = activeId;
  }, [activeId]);
  useEffect(() => {
    isOnlineRef.current = isOnline;
  }, [isOnline]);
  useEffect(() => {
    notifyEnabledRef.current = state.settings.aiCompletionNotifications !== false;
  }, [state.settings.aiCompletionNotifications]);
  useEffect(() => {
    localAiStateRef.current = localAiState;
  }, [localAiState]);

  const ownerUid = user?.uid;

  const localModelReady = Boolean(
    localAiState.supported && localAiState.installedModelId && localAiState.verified !== false
  );
  const activeLocalSpec = useMemo(
    () => localAiState.catalog.find((m) => m.id === localAiState.installedModelId) || null,
    [localAiState.catalog, localAiState.installedModelId]
  );
  const canUseOnlineBackend = isOnline && hasConfiguredApiBase();

  const setConvStage = useCallback((convId: string, stage: GenerationUIStage) => {
    setStageByConv((prev) => {
      if (prev[convId] === stage) return prev;
      return { ...prev, [convId]: stage };
    });
    const prevTimer = completedBadgeTimersRef.current[convId];
    if (prevTimer) {
      window.clearTimeout(prevTimer);
      delete completedBadgeTimersRef.current[convId];
    }
    if (stage === 'completed') {
      completedBadgeTimersRef.current[convId] = window.setTimeout(() => {
        setStageByConv((curr) => (curr[convId] === 'completed' ? { ...curr, [convId]: 'idle' } : curr));
      }, 3500);
    }
  }, []);

  const clearThinkingTimer = useCallback((jobId: string) => {
    const t = stageTimersRef.current.get(jobId);
    if (t) {
      window.clearTimeout(t);
      stageTimersRef.current.delete(jobId);
    }
  }, []);

  const persistConversationLocally = useCallback(async (conv: AIConversation) => {
    setConversations((prev) => {
      const others = prev.filter((c) => c.id !== conv.id);
      return [conv, ...others].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    });
    await saveAIConversationToDb(conv);
  }, []);

  const upsertLocalJobRecord = useCallback(async (rec: LocalAIJobRecord) => {
    setJobRecords((prev) => ({ ...prev, [rec.jobId]: rec }));
    await saveLocalAIJobToDb(rec);
  }, []);

  const removeLocalJobRecord = useCallback(async (jobId: string) => {
    setJobRecords((prev) => {
      if (!prev[jobId]) return prev;
      const copy = { ...prev };
      delete copy[jobId];
      return copy;
    });
    await deleteLocalAIJobFromDb(jobId);
  }, []);

  const syncConversationToCloud = useCallback(
    async (conv: AIConversation): Promise<void> => {
      if (!ownerUid || !isOnlineRef.current) {
        if (conv.syncStatus !== 'local') {
          const localCopy: AIConversation = { ...conv, syncStatus: 'local', syncError: undefined };
          await persistConversationLocally(localCopy);
        }
        return;
      }

      const syncingCopy: AIConversation = { ...conv, ownerUid, syncStatus: 'syncing', syncError: undefined };
      await persistConversationLocally(syncingCopy);

      try {
        await pushCloudConversation(ownerUid, syncingCopy);
        const confirmed: AIConversation = {
          ...syncingCopy,
          lastSyncedAt: new Date().toISOString(),
          syncStatus: 'synced',
          syncError: undefined,
        };
        await persistConversationLocally(confirmed);
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Cloud sync failed.';
        const failed: AIConversation = {
          ...syncingCopy,
          syncStatus: 'error',
          syncError: msg,
        };
        await persistConversationLocally(failed);
      }
    },
    [ownerUid, persistConversationLocally]
  );

  const finalizeJobIntoConversation = useCallback(
    async (job: AIGenerationJob, localMeta?: LocalAIJobRecord, liveFromUser = false) => {
      clearThinkingTimer(job.jobId);
      const convId = job.conversationId;
      const existingConv = conversationsRef.current.find((c) => c.id === convId);
      if (!existingConv) return;

      const updated = applyJobToConversationObject(existingConv, job);
      setStreamingByConv((prev) => {
        if (!prev[convId]) return prev;
        const copy = { ...prev };
        delete copy[convId];
        return copy;
      });

      await persistConversationLocally(updated);
      if (convId === activeIdRef.current) {
        onUpdateHistory(updated.messages);
      }

      if (job.status === 'completed') {
        await removeLocalJobRecord(job.jobId);
        setConvStage(convId, 'completed');
        if (!liveFromUser || document.visibilityState !== 'visible') {
          notifyAIReplyFinished(job.jobId, notifyEnabledRef.current);
        }
        void syncConversationToCloud(updated);
      } else {
        const failedRec: LocalAIJobRecord = {
          ...(localMeta || {
            jobId: job.jobId,
            idempotencyKey: job.idempotencyKey,
            ownerUid,
            conversationId: job.conversationId,
            userMessageId: job.userMessageId,
            assistantMessageId: job.assistantMessageId,
            createdAt: job.createdAt,
          }),
          status: job.status,
          content: job.content,
          error: job.error,
          errorCode: job.errorCode,
          updatedAt: job.updatedAt,
          needsSubmit: false,
        };
        await upsertLocalJobRecord(failedRec);
        setConvStage(convId, 'idle');
        if (convId === activeIdRef.current && job.error) {
          setError(job.error);
        }
      }
    },
    [clearThinkingTimer, onUpdateHistory, ownerUid, persistConversationLocally, removeLocalJobRecord, setConvStage, syncConversationToCloud, upsertLocalJobRecord]
  );

  // Attach an SSE reader to an already-created server-side background job.
  // Aborting this reader (e.g. app minimized or component unmounted) NEVER cancels server generation.
  const attachToJobStream = useCallback(
    async (job: AIGenerationJob | LocalAIJobRecord, liveFromUser = false) => {
      const jobId = job.jobId;
      const convId = job.conversationId;

      if (streamControllersRef.current.has(jobId)) {
        return; // Already streaming this job
      }

      const controller = new AbortController();
      streamControllersRef.current.set(jobId, controller);

      let localBuffer = job.content || '';
      let localSources: AIWebSource[] | undefined =
        job.sources && job.sources.length > 0 ? job.sources : undefined;
      if (localBuffer.length > 0) {
        setStreamingByConv((prev) => ({
          ...prev,
          [convId]: {
            messageId: job.assistantMessageId,
            content: localBuffer,
            jobId,
            sources: localSources,
          },
        }));
        setConvStage(convId, 'receiving');
      } else {
        setConvStage(convId, 'thinking');
        clearThinkingTimer(jobId);
        stageTimersRef.current.set(
          jobId,
          window.setTimeout(() => {
            setStageByConv((curr) => (curr[convId] === 'thinking' ? { ...curr, [convId]: 'generating' } : curr));
          }, 1800)
        );
      }

      const persistPartialThrottled = (content: string) => {
        if (persistThrottleRef.current.has(jobId)) return;
        const t = window.setTimeout(() => {
          persistThrottleRef.current.delete(jobId);
          const meta = jobRecordsRef.current[jobId];
          if (meta && isActiveJobStatus(meta.status)) {
            void saveLocalAIJobToDb({
              ...meta,
              status: 'streaming',
              content,
              sources: localSources,
              updatedAt: new Date().toISOString(),
            });
          }
          const conv = conversationsRef.current.find((c) => c.id === convId);
          if (conv && content.length > 0) {
            const nextMsgs = upsertAssistantMessage(conv.messages, {
              id: job.assistantMessageId,
              content,
              createdAt: job.createdAt || new Date().toISOString(),
              jobId,
              status: 'streaming',
              source: 'online_server',
              sources: localSources,
            });
            void saveAIConversationToDb({
              ...conv,
              messages: nextMsgs,
              messageCount: nextMsgs.length,
              preview: buildConversationPreview(nextMsgs),
              updatedAt: new Date().toISOString(),
            });
          }
        }, 650);
        persistThrottleRef.current.set(jobId, t);
      };

      try {
        const outcome = await streamAIJob(
          user,
          jobId,
          {
            onSnapshot: (snap) => {
              localBuffer = snap.content || localBuffer;
              if (snap.sources && snap.sources.length > 0) {
                localSources = snap.sources;
              }
              if (snap.content || (localSources && localSources.length > 0)) {
                setStreamingByConv((prev) => ({
                  ...prev,
                  [convId]: {
                    messageId: snap.assistantMessageId,
                    content: localBuffer,
                    jobId,
                    sources: localSources,
                  },
                }));
              }
              if (snap.searchingWeb) {
                clearThinkingTimer(jobId);
                setConvStage(convId, 'searching');
              } else if (snap.status === 'streaming') {
                clearThinkingTimer(jobId);
                setConvStage(convId, 'receiving');
              } else if (snap.status === 'processing') {
                setConvStage(convId, localBuffer ? 'receiving' : 'generating');
              }
            },
            onStatus: (statusJob) => {
              if (statusJob.sources && statusJob.sources.length > 0) {
                localSources = statusJob.sources;
                setStreamingByConv((prev) => ({
                  ...prev,
                  [convId]: {
                    messageId: statusJob.assistantMessageId || job.assistantMessageId,
                    content: localBuffer,
                    jobId,
                    sources: localSources,
                  },
                }));
              }
              if (statusJob.searchingWeb) {
                clearThinkingTimer(jobId);
                setConvStage(convId, 'searching');
              } else if (statusJob.status === 'processing' && !localBuffer) {
                setConvStage(convId, 'generating');
              }
            },
            onDelta: (evt) => {
              clearThinkingTimer(jobId);
              localBuffer += evt.delta;
              setConvStage(convId, 'receiving');
              setStreamingByConv((prev) => ({
                ...prev,
                [convId]: {
                  messageId: evt.assistantMessageId || job.assistantMessageId,
                  content: localBuffer,
                  jobId,
                  sources: localSources,
                },
              }));
              persistPartialThrottled(localBuffer);
            },
            onDone: (doneJob) => {
              void finalizeJobIntoConversation(doneJob, jobRecordsRef.current[jobId], liveFromUser);
            },
          },
          controller.signal
        );

        if (outcome === 'not_found') {
          clearThinkingTimer(jobId);
          setStreamingByConv((prev) => {
            const copy = { ...prev };
            delete copy[convId];
            return copy;
          });
          const existingMeta = jobRecordsRef.current[jobId];
          if (existingMeta) {
            await upsertLocalJobRecord({
              ...existingMeta,
              status: 'failed',
              content: localBuffer,
              error: 'This generation job expired before finishing. Tap Retry to generate again.',
              errorCode: 'JOB_EXPIRED',
              updatedAt: new Date().toISOString(),
            });
          }
          setConvStage(convId, 'idle');
        } else if (outcome === 'disconnected' && !controller.signal.aborted) {
          setConvStage(convId, 'interrupted');
        }
      } catch {
        if (!controller.signal.aborted) {
          setConvStage(convId, 'interrupted');
          // Save partial text locally so nothing received so far is ever lost
          if (localBuffer.length > 0) {
            const conv = conversationsRef.current.find((c) => c.id === convId);
            if (conv) {
              const nextMsgs = upsertAssistantMessage(conv.messages, {
                id: job.assistantMessageId,
                content: localBuffer,
                createdAt: job.createdAt || new Date().toISOString(),
                jobId,
                status: 'interrupted',
              });
              await persistConversationLocally({
                ...conv,
                messages: nextMsgs,
                messageCount: nextMsgs.length,
                preview: buildConversationPreview(nextMsgs),
                updatedAt: new Date().toISOString(),
              });
            }
          }
        }
      } finally {
        clearThinkingTimer(jobId);
        const pt = persistThrottleRef.current.get(jobId);
        if (pt) {
          window.clearTimeout(pt);
          persistThrottleRef.current.delete(jobId);
        }
        if (streamControllersRef.current.get(jobId) === controller) {
          streamControllersRef.current.delete(jobId);
        }
      }
    },
    [clearThinkingTimer, finalizeJobIntoConversation, persistConversationLocally, setConvStage, upsertLocalJobRecord, user]
  );

  // Submit a job to the server (handles both fresh sends and explicit retries safely via idempotencyKey)
  const dispatchJob = useCallback(
    async (params: {
      conversation: AIConversation;
      userMessageId: string;
      assistantMessageId: string;
      idempotencyKey: string;
      messagesForPrompt: ChatMessage[];
      contextSummary: string;
      knowledgeExcerpts: string;
      retry?: boolean;
      existingJobId?: string;
      webSearch?: boolean;
    }) => {
      const { conversation, userMessageId, assistantMessageId, idempotencyKey, retry } = params;
      const webSearch = params.webSearch !== false;
      const convId = conversation.id;
      const nowIso = new Date().toISOString();

      setError('');
      setConvStage(convId, retry ? 'retrying' : 'thinking');

      const pendingPlaceholder: LocalAIJobRecord = {
        jobId: params.existingJobId || `pending_${idempotencyKey}`,
        idempotencyKey,
        ownerUid,
        conversationId: convId,
        userMessageId,
        assistantMessageId,
        status: 'queued',
        content: '',
        webSearch,
        contextSummary: params.contextSummary,
        knowledgeExcerpts: params.knowledgeExcerpts,
        createdAt: nowIso,
        updatedAt: nowIso,
        needsSubmit: true,
      };
      await upsertLocalJobRecord(pendingPlaceholder);

      try {
        const { job } = await submitAIJob(user, {
          idempotencyKey,
          conversationId: convId,
          userMessageId,
          assistantMessageId,
          messages: params.messagesForPrompt
            .filter((m) => m.id !== assistantMessageId && !m.offline && m.content.trim().length > 0)
            .map((m) => ({ role: m.role, content: m.content, offline: m.offline })),
          contextSummary: params.contextSummary,
          knowledgeExcerpts: params.knowledgeExcerpts,
          retry,
          webSearch,
        });

        // Replace temporary local key if server minted a real jobId
        if (pendingPlaceholder.jobId !== job.jobId) {
          await removeLocalJobRecord(pendingPlaceholder.jobId);
        }

        const savedRec: LocalAIJobRecord = {
          jobId: job.jobId,
          idempotencyKey: job.idempotencyKey,
          ownerUid,
          conversationId: job.conversationId,
          userMessageId: job.userMessageId,
          assistantMessageId: job.assistantMessageId,
          status: job.status,
          content: job.content,
          sources: job.sources,
          webSearch,
          error: job.error,
          errorCode: job.errorCode,
          contextSummary: params.contextSummary,
          knowledgeExcerpts: params.knowledgeExcerpts,
          createdAt: job.createdAt,
          updatedAt: job.updatedAt,
          needsSubmit: false,
        };
        await upsertLocalJobRecord(savedRec);

        if (isActiveJobStatus(job.status)) {
          void attachToJobStream(job, true);
        } else {
          await finalizeJobIntoConversation(job, savedRec, true);
        }
      } catch (err) {
        // Seamless local-first fallback: if online server failed and local model is installed, answer locally!
        const locState = localAiStateRef.current;
        const canFallbackLocal =
          locState.supported && Boolean(locState.installedModelId) && locState.verified !== false;
        if (canFallbackLocal && !activeLocalReqId) {
          const spec = locState.catalog.find((m) => m.id === locState.installedModelId);
          const reqId = makeId('lreq');
          const createdAt = new Date().toISOString();
          const lastUserText =
            params.messagesForPrompt.find((m) => m.id === userMessageId)?.content || '';
          const prompt = buildLocalLlmPrompt({
            messages: params.messagesForPrompt,
            contextSummary: params.contextSummary,
            knowledgeExcerpts: params.knowledgeExcerpts,
            includeAppDocs: queryAsksAboutLevelUpDocs(lastUserText),
            maxContextTokens: spec?.maxContextTokens || 1280,
            maxResponseTokens: locState.preferences.maxResponseTokens || 512,
          });
          localReqMetaRef.current.set(reqId, {
            conversationId: convId,
            assistantMessageId,
            modelName: spec?.shortName || 'Local AI',
            liveCaveat: true,
            buffer: '',
            createdAt,
            backendUsed: locState.loadedBackend || '',
          });
          setActiveLocalReqId(reqId);
          setConvStage(convId, 'thinking');
          setError('');
          await removeLocalJobRecord(pendingPlaceholder.jobId);
          const perf = getPerformanceProfileSettings(locState.preferences.performanceProfile);
          try {
            await localAiBridge.generate({
              requestId: reqId,
              prompt,
              modelId: locState.installedModelId,
              maxTokens: locState.preferences.maxResponseTokens || perf.maxResponseTokens,
              temperature: locState.preferences.temperature ?? perf.temperature,
              topK: perf.topK,
            });
            return;
          } catch {
            localReqMetaRef.current.delete(reqId);
            setActiveLocalReqId('');
          }
        }

        const msg =
          isNativeApp() && !hasConfiguredApiBase()
            ? 'Install the local AI model (CPU icon above) to chat completely offline on your device. Your message is saved safely.'
            : err instanceof Error
            ? err.message
            : 'Could not reach LEVEL UP AI. Your message is safely saved — tap Retry to try again.';
        await upsertLocalJobRecord({
          ...pendingPlaceholder,
          status: 'failed',
          error: msg,
          errorCode: 'SUBMIT_FAILED',
          updatedAt: new Date().toISOString(),
          needsSubmit: true,
        });
        setConvStage(convId, 'interrupted');
        if (convId === activeIdRef.current) {
          setError(msg);
        }
        void syncConversationToCloud(conversation);
      }
    },
    [activeLocalReqId, attachToJobStream, finalizeJobIntoConversation, ownerUid, removeLocalJobRecord, setConvStage, syncConversationToCloud, upsertLocalJobRecord, user]
  );

  // Subscribe to native on-device LLM state, download progress, and streaming tokens
  useEffect(() => {
    let disposed = false;
    void localAiBridge.getState().then((st) => {
      if (!disposed) setLocalAiState(st);
    });

    const handles: Array<{ remove: () => Promise<void> }> = [];
    const register = (p: Promise<{ remove: () => Promise<void> }> | null) => {
      if (!p) return;
      void p.then((h) => {
        if (disposed) void h.remove();
        else handles.push(h);
      });
    };

    register(
      localAiBridge.addStateChangedListener((snap) => {
        if (!disposed) setLocalAiState(snap);
      })
    );

    register(
      localAiBridge.addDownloadProgressListener((dl) => {
        if (!disposed) {
          setLocalAiState((prev) => {
            const nextCatalog = prev.catalog.map((m) =>
              m.id === dl.modelId && !m.installed
                ? { ...m, partialBytes: Math.max(0, dl.downloadedBytes || 0) }
                : m
            );
            const nextTotalUsed = nextCatalog.reduce(
              (sum, m) => sum + (m.installed ? m.installedBytes : m.partialBytes),
              0
            );
            return {
              ...prev,
              catalog: nextCatalog,
              totalStorageUsedBytes: nextTotalUsed,
              download: dl,
            };
          });
        }
      })
    );

    const refreshOnVisible = () => {
      if (document.visibilityState === 'visible' && !disposed) {
        void localAiBridge.getState().then((st) => {
          if (!disposed) setLocalAiState(st);
        });
      }
    };
    document.addEventListener('visibilitychange', refreshOnVisible);

    register(
      localAiBridge.addTokenListener((evt) => {
        const meta = localReqMetaRef.current.get(evt.requestId);
        if (!meta) return;
        meta.buffer += evt.delta;
        if (evt.backendUsed) meta.backendUsed = evt.backendUsed;
        setConvStage(meta.conversationId, 'receiving');
        setStreamingByConv((prev) => ({
          ...prev,
          [meta.conversationId]: {
            messageId: meta.assistantMessageId,
            content: meta.buffer,
            jobId: evt.requestId,
          },
        }));
      })
    );

    register(
      localAiBridge.addDoneListener((evt) => {
        const meta = localReqMetaRef.current.get(evt.requestId);
        if (!meta) return;
        localReqMetaRef.current.delete(evt.requestId);
        setActiveLocalReqId((curr) => (curr === evt.requestId ? '' : curr));
        setStreamingByConv((prev) => {
          if (!prev[meta.conversationId] || prev[meta.conversationId].jobId !== evt.requestId) {
            return prev;
          }
          const copy = { ...prev };
          delete copy[meta.conversationId];
          return copy;
        });

        const conv = conversationsRef.current.find((c) => c.id === meta.conversationId);
        if (evt.error) {
          setConvStage(meta.conversationId, 'idle');
          if (meta.conversationId === activeIdRef.current) {
            setError(evt.error);
          }
          if (conv && meta.buffer.trim()) {
            const partialMsg: ChatMessage = {
              id: meta.assistantMessageId,
              role: 'assistant',
              content: meta.buffer.trim(),
              createdAt: meta.createdAt,
              status: 'failed',
              error: evt.error,
              source: 'local_llm',
              modelName: meta.modelName,
              backendUsed: meta.backendUsed || undefined,
            };
            const nextMsgs = upsertAssistantMessage(conv.messages, partialMsg);
            void persistConversationLocally({
              ...conv,
              messages: nextMsgs,
              messageCount: nextMsgs.length,
              preview: buildConversationPreview(nextMsgs),
              updatedAt: new Date().toISOString(),
              syncStatus: 'local',
            });
          }
          return;
        }

        const rawFinal = (evt.text || meta.buffer || '').trim();
        const finalText = meta.liveCaveat && rawFinal
          ? `${rawFinal}\n\n*Note: Live web access is unavailable right now, so this answer came from your on-device ${meta.modelName} model.*`
          : rawFinal || 'I could not generate a response locally. Please try rephrasing.';

        if (conv) {
          const completedMsg: ChatMessage = {
            id: meta.assistantMessageId,
            role: 'assistant',
            content: finalText,
            createdAt: new Date().toISOString(),
            status: evt.cancelled ? 'cancelled' : 'completed',
            source: 'local_llm',
            modelName: meta.modelName,
            backendUsed: evt.backendUsed || meta.backendUsed || undefined,
            metrics: {
              loadTimeMs: evt.loadTimeMs,
              firstTokenMs: evt.firstTokenMs,
              totalMs: evt.totalMs,
              tokensPerSec: evt.tokensPerSec,
            },
            needsLiveInfoNote: meta.liveCaveat || undefined,
          };
          const idx = conv.messages.findIndex((m) => m.id === completedMsg.id);
          const nextMsgs = idx >= 0
            ? conv.messages.map((m, i) => (i === idx ? completedMsg : m))
            : [...conv.messages, completedMsg];
          const updatedConv: AIConversation = {
            ...conv,
            messages: nextMsgs,
            messageCount: nextMsgs.length,
            preview: buildConversationPreview(nextMsgs),
            updatedAt: completedMsg.createdAt,
            syncStatus: 'local',
          };
          void persistConversationLocally(updatedConv).then(() => {
            onUpdateHistory(updatedConv.messages);
            if (isOnlineRef.current && ownerUid) {
              void syncConversationToCloud(updatedConv);
            }
          });
        }
        setConvStage(meta.conversationId, evt.cancelled ? 'idle' : 'completed');
      })
    );

    return () => {
      disposed = true;
      document.removeEventListener('visibilitychange', refreshOnVisible);
      for (const h of handles) {
        void h.remove();
      }
    };
  }, [onUpdateHistory, ownerUid, persistConversationLocally, setConvStage, syncConversationToCloud]);

  const runLocalInference = useCallback(
    async (params: {
      conversation: AIConversation;
      userText: string;
      assistantMessageId: string;
      contextSummary: string;
      knowledgeExcerpts: string;
      liveCaveat: boolean;
    }) => {
      const locState = localAiStateRef.current;
      const spec = locState.catalog.find((m) => m.id === locState.installedModelId);
      const reqId = makeId('lreq');
      const perf = getPerformanceProfileSettings(locState.preferences.performanceProfile);
      const prompt = buildLocalLlmPrompt({
        messages: params.conversation.messages,
        contextSummary: params.contextSummary,
        knowledgeExcerpts: params.knowledgeExcerpts,
        includeAppDocs: queryAsksAboutLevelUpDocs(params.userText),
        maxContextTokens: spec?.maxContextTokens || 1280,
        maxResponseTokens: locState.preferences.maxResponseTokens || perf.maxResponseTokens,
      });

      localReqMetaRef.current.set(reqId, {
        conversationId: params.conversation.id,
        assistantMessageId: params.assistantMessageId,
        modelName: spec?.shortName || 'Local AI',
        liveCaveat: params.liveCaveat,
        buffer: '',
        createdAt: new Date().toISOString(),
        backendUsed: locState.loadedBackend || '',
      });
      setError('');
      setActiveLocalReqId(reqId);
      setConvStage(params.conversation.id, 'thinking');

      try {
        await localAiBridge.generate({
          requestId: reqId,
          prompt,
          modelId: locState.installedModelId,
          maxTokens: locState.preferences.maxResponseTokens || perf.maxResponseTokens,
          temperature: locState.preferences.temperature ?? perf.temperature,
          topK: perf.topK,
        });
      } catch (err) {
        localReqMetaRef.current.delete(reqId);
        setActiveLocalReqId('');
        setConvStage(params.conversation.id, 'idle');
        setError(err instanceof Error ? err.message : 'Could not start local AI generation.');
      }
    },
    [setConvStage]
  );

  // Recover unfinished jobs on mount, resume, visibilitychange, and reconnect
  const recoverPendingJobs = useCallback(async () => {
    if (!isOnlineRef.current) return;
    const allLocal = await loadAllLocalAIJobs(ownerUid);
    const activeSubmitted = allLocal.filter((j) => isActiveJobStatus(j.status) && !j.needsSubmit);
    if (activeSubmitted.length === 0) return;

    let remoteJobs: AIGenerationJob[] = [];
    try {
      remoteJobs = await fetchAIJobBatch(
        user,
        activeSubmitted.map((j) => j.jobId)
      );
    } catch {
      return;
    }

    const remoteMap = new Map(remoteJobs.map((j) => [j.jobId, j]));

    for (const loc of activeSubmitted) {
      const remote = remoteMap.get(loc.jobId);
      if (!remote) {
        // Server no longer has this job (expired or cleared); avoid eternal "Thinking..."
        await upsertLocalJobRecord({
          ...loc,
          status: 'failed',
          error: 'Generation job expired on server. Tap Retry to try again.',
          errorCode: 'JOB_EXPIRED',
          updatedAt: new Date().toISOString(),
        });
        setConvStage(loc.conversationId, 'idle');
        continue;
      }

      if (isActiveJobStatus(remote.status)) {
        await upsertLocalJobRecord({
          ...loc,
          status: remote.status,
          content: remote.content,
          updatedAt: remote.updatedAt,
        });
        if (remote.content) {
          setStreamingByConv((prev) => ({
            ...prev,
            [remote.conversationId]: {
              messageId: remote.assistantMessageId,
              content: remote.content,
              jobId: remote.jobId,
            },
          }));
        }
        if (!streamControllersRef.current.has(remote.jobId)) {
          void attachToJobStream(remote, false);
        }
      } else {
        await finalizeJobIntoConversation(remote, loc, false);
      }
    }
  }, [attachToJobStream, finalizeJobIntoConversation, ownerUid, setConvStage, upsertLocalJobRecord, user]);

  // Full bi-directional cloud reconciliation (respects tombstones + union-merges messages)
  const reconcileWithCloud = useCallback(async () => {
    if (!ownerUid || !isOnlineRef.current) return;
    setCloudSyncingAll(true);
    try {
      const tombstones = await loadAITombstones(ownerUid);
      const deletedSet = new Set(tombstones.map((t) => t.id));
      for (const t of tombstones) {
        try {
          await deleteCloudConversation(ownerUid, t.id);
          await clearAITombstoneFromDb(t.id);
        } catch {
          // Keep tombstone for next retry
        }
      }

      const [localList, remoteList] = await Promise.all([
        loadAllAIConversations(ownerUid),
        fetchCloudConversations(ownerUid),
      ]);

      const mergedMap = new Map<string, AIConversation>();
      const toPush: AIConversation[] = [];

      for (const rem of remoteList) {
        if (deletedSet.has(rem.id)) continue;
        mergedMap.set(rem.id, rem);
      }

      for (const loc of localList) {
        if (deletedSet.has(loc.id)) continue;
        const adopted: AIConversation = loc.ownerUid ? loc : { ...loc, ownerUid };
        const rem = mergedMap.get(adopted.id);
        if (!rem) {
          mergedMap.set(adopted.id, adopted);
          if (adopted.messages.length > 0 || !adopted.titleAuto) {
            toPush.push(adopted);
          }
        } else {
          const merged = mergeAIConversations(adopted, rem, ownerUid);
          mergedMap.set(adopted.id, merged);
          if (merged.syncStatus !== 'synced') {
            toPush.push(merged);
          }
        }
      }

      const finalList = Array.from(mergedMap.values()).sort((a, b) =>
        b.updatedAt.localeCompare(a.updatedAt)
      );

      for (const item of finalList) {
        await saveAIConversationToDb(item);
      }
      setConversations(finalList);
      setActiveId((curr) =>
        curr && finalList.some((c) => c.id === curr) ? curr : finalList[0]?.id || ''
      );

      for (const conv of toPush) {
        await syncConversationToCloud(conv);
      }
    } catch {
      // Leave local IndexedDB data completely untouched
    } finally {
      setCloudSyncingAll(false);
    }
  }, [ownerUid, syncConversationToCloud]);

  // Boot load from IndexedDB (conversations + unfinished background jobs)
  useEffect(() => {
    let active = true;
    const boot = async () => {
      const [existing, localJobs] = await Promise.all([
        loadAllAIConversations(ownerUid),
        loadAllLocalAIJobs(ownerUid),
      ]);
      let list = existing;

      if (state.chatHistory.length > 0) {
        const legacyId = 'conv_legacy_migrated';
        const alreadyMigrated = existing.some((c) => c.id === legacyId);
        const tombstones = await loadAITombstones(ownerUid);
        const wasDeleted = tombstones.some((t) => t.id === legacyId);
        if (!alreadyMigrated && !wasDeleted) {
          const firstUser = state.chatHistory.find((m) => m.role === 'user')?.content || '';
          const firstTs = state.chatHistory[0]?.createdAt || new Date().toISOString();
          const lastTs = state.chatHistory[state.chatHistory.length - 1]?.createdAt || firstTs;
          const migrated: AIConversation = {
            id: legacyId,
            ownerUid,
            title: firstUser ? generateConversationTitle(firstUser) : 'Previous Chat History',
            titleAuto: true,
            messages: [...state.chatHistory],
            messageCount: state.chatHistory.length,
            preview: buildConversationPreview(state.chatHistory),
            createdAt: firstTs,
            updatedAt: lastTs,
            syncStatus: 'local',
          };
          await saveAIConversationToDb(migrated);
          list = [migrated, ...existing];
        }
      }

      if (!active) return;
      const map: Record<string, LocalAIJobRecord> = {};
      for (const j of localJobs) {
        map[j.jobId] = j;
      }
      setJobRecords(map);
      setConversations(list);
      setActiveId((curr) => (curr && list.some((c) => c.id === curr) ? curr : list[0]?.id || ''));
      setHydrated(true);
    };

    syncedUidRef.current = null;
    void boot();
    return () => {
      active = false;
    };
  }, [ownerUid]);

  // Recover any unfinished server-side jobs after hydration, reconnect, visibility change, or Android resume
  useEffect(() => {
    if (!hydrated || !isOnline) return;
    void recoverPendingJobs();
  }, [hydrated, isOnline, ownerUid, recoverPendingJobs]);

  useEffect(() => {
    if (!hydrated) return;

    const handleVisible = () => {
      if (document.visibilityState === 'visible' && isOnlineRef.current) {
        void recoverPendingJobs();
      }
    };
    const handleOnline = () => {
      void recoverPendingJobs();
    };
    document.addEventListener('visibilitychange', handleVisible);
    window.addEventListener('online', handleOnline);

    let capCleanup: (() => void) | undefined;
    if (isNativeApp()) {
      void CapacitorApp.addListener('appStateChange', ({ isActive }) => {
        if (isActive && isOnlineRef.current) {
          void recoverPendingJobs();
        }
      }).then((listener) => {
        capCleanup = () => {
          void listener.remove();
        };
      });
    }

    return () => {
      document.removeEventListener('visibilitychange', handleVisible);
      window.removeEventListener('online', handleOnline);
      capCleanup?.();
    };
  }, [hydrated, recoverPendingJobs]);

  // On unmount, abort ONLY local SSE readers — server generation continues untouched!
  useEffect(() => {
    return () => {
      for (const ctrl of streamControllersRef.current.values()) {
        ctrl.abort();
      }
      streamControllersRef.current.clear();
      for (const t of stageTimersRef.current.values()) {
        window.clearTimeout(t);
      }
      stageTimersRef.current.clear();
      for (const t of Object.values(completedBadgeTimersRef.current)) {
        window.clearTimeout(t);
      }
    };
  }, []);

  // Trigger cloud sync when signed in & online (including account switching)
  useEffect(() => {
    if (!hydrated || !ownerUid || !isOnline) return;
    if (syncedUidRef.current === ownerUid) return;
    syncedUidRef.current = ownerUid;
    void reconcileWithCloud();
  }, [hydrated, ownerUid, isOnline, reconcileWithCloud]);

  // Automatic retry for any pending/failed cloud sync conversations when back online
  useEffect(() => {
    if (!hydrated || !ownerUid || !isOnline) return;
    const pending = conversations.filter(
      (c) => (c.syncStatus === 'error' || c.syncStatus === 'local') && (c.messages.length > 0 || !c.titleAuto)
    );
    if (pending.length === 0) return;

    if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
    retryTimerRef.current = window.setTimeout(() => {
      void reconcileWithCloud();
    }, 6000);
    return () => {
      if (retryTimerRef.current) window.clearTimeout(retryTimerRef.current);
    };
  }, [isOnline, ownerUid, hydrated, conversations.length, reconcileWithCloud]);

  const activeConversation = useMemo(
    () => conversations.find((c) => c.id === activeId) || null,
    [conversations, activeId]
  );

  const activeStream = activeConversation ? streamingByConv[activeConversation.id] : undefined;
  const activeStage: GenerationUIStage = activeConversation
    ? stageByConv[activeConversation.id] || 'idle'
    : 'idle';

  const activeJobForConv = useMemo(() => {
    if (!activeConversation) return null;
    const matches = Object.values(jobRecords)
      .filter((j) => j.conversationId === activeConversation.id)
      .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    return matches[0] || null;
  }, [activeConversation, jobRecords]);

  const activeIsBusy =
    activeStage === 'thinking' ||
    activeStage === 'searching' ||
    activeStage === 'generating' ||
    activeStage === 'receiving' ||
    activeStage === 'retrying';

  const activeMessages = useMemo(() => {
    const base = activeConversation?.messages || [];
    if (!activeStream || !activeStream.content) return base;
    return upsertAssistantMessage(base, {
      id: activeStream.messageId,
      content: activeStream.content,
      createdAt: new Date().toISOString(),
      jobId: activeStream.jobId,
      status: 'streaming',
      source: activeLocalReqId ? 'local_llm' : 'online_server',
      sources: activeStream.sources,
    });
  }, [activeConversation, activeStream, activeLocalReqId]);

  const effectiveWebSearchActive =
    canUseOnlineBackend &&
    (webSearchPref === 'on' || (webSearchPref === null && !localModelReady));

  const toggleWebSearch = () => {
    setWebSearchPref((curr) => {
      let next: WebSearchPref;
      if (localModelReady) {
        next = curr === 'on' ? 'off' : 'on';
      } else {
        const currentlyOn = curr !== 'off';
        next = currentlyOn ? 'off' : 'on';
      }
      try {
        localStorage.setItem(WEB_SEARCH_PREF_KEY, next);
      } catch {
        // ignore storage errors
      }
      return next;
    });
  };

  useEffect(() => {
    const updateHeight = () => {
      if (typeof window === 'undefined' || window.innerWidth >= 1024) {
        setMobileChatHeight(null);
        return;
      }
      const el = rootContainerRef.current;
      const top = el ? Math.max(0, el.getBoundingClientRect().top) : 64;
      // When keyboard is open, bottom nav is hidden so the composer sits right above the keyboard.
      const bottomReserve = isKeyboardOpen ? 8 : 78;
      const available = Math.max(220, Math.floor(viewportHeight - top - bottomReserve));
      setMobileChatHeight(available);
    };
    updateHeight();
    const t = window.setTimeout(updateHeight, 80);
    window.addEventListener('resize', updateHeight);
    return () => {
      window.clearTimeout(t);
      window.removeEventListener('resize', updateHeight);
    };
  }, [viewportHeight, isKeyboardOpen]);

  useEffect(() => {
    const el = messagesScrollRef.current;
    if (!el) return;
    el.scrollTo({
      top: el.scrollHeight,
      behavior: activeStream || isKeyboardOpen ? 'auto' : 'smooth',
    });
  }, [activeMessages.length, activeStream?.content.length, activeId, activeIsBusy, isKeyboardOpen]);

  const buildAuthorizedContext = (compact = false): string =>
    buildPersonalDevelopmentContext(state, { compact });

  const handleStartNewConversation = () => {
    const fresh = createNewConversation(ownerUid);
    setConversations((prev) => [fresh, ...prev]);
    setActiveId(fresh.id);
    setError('');
    setShowHistory(false);
  };

  const handleReopenConversation = (convId: string) => {
    setActiveId(convId);
    setError('');
    setShowHistory(false);
    // Immediately check if this reopened conversation has an active job
    void recoverPendingJobs();
  };

  const handleSaveRename = async (conv: AIConversation) => {
    const nextTitle = renameDraft.trim();
    if (!nextTitle) {
      setRenamingId(null);
      return;
    }
    const updated: AIConversation = {
      ...conv,
      ownerUid: conv.ownerUid || ownerUid,
      title: nextTitle.slice(0, 160),
      titleAuto: false,
      updatedAt: new Date().toISOString(),
      syncStatus: 'local',
    };
    setRenamingId(null);
    await persistConversationLocally(updated);
    if (ownerUid && isOnline) {
      void syncConversationToCloud(updated);
    }
  };

  const handleDeleteConversation = async (convId: string) => {
    setConfirmDeleteId(null);
    // Detach any local SSE stream for deleted conversation
    for (const j of Object.values(jobRecordsRef.current)) {
      if (j.conversationId === convId) {
        const ctrl = streamControllersRef.current.get(j.jobId);
        if (ctrl) ctrl.abort();
        await removeLocalJobRecord(j.jobId);
      }
    }
    setConversations((prev) => {
      const remaining = prev.filter((c) => c.id !== convId);
      if (activeId === convId) {
        setActiveId(remaining[0]?.id || '');
      }
      return remaining;
    });

    await deleteAIConversationFromDb(convId);
    if (ownerUid) {
      await saveAITombstoneToDb(convId, ownerUid);
      if (isOnline) {
        try {
          await deleteCloudConversation(ownerUid, convId);
          await clearAITombstoneFromDb(convId);
        } catch {
          // Tombstone stays queued locally until next successful cloud sync
        }
      }
    }
  };

  const handleStopGenerating = async () => {
    if (activeLocalReqId) {
      await localAiBridge.cancelGeneration(activeLocalReqId);
      return;
    }
    if (!activeJobForConv) return;
    const jobId = activeJobForConv.jobId;
    const ctrl = streamControllersRef.current.get(jobId);
    if (ctrl) ctrl.abort();
    const cancelled = await cancelAIJobOnServer(user, jobId);
    if (cancelled) {
      await finalizeJobIntoConversation(cancelled, activeJobForConv, true);
    } else {
      setConvStage(activeJobForConv.conversationId, 'idle');
    }
  };

  const handleRetryJob = async (job: LocalAIJobRecord) => {
    const conv = conversationsRef.current.find((c) => c.id === job.conversationId);
    if (!conv) return;

    if (!isOnline) {
      setError('Still offline. Reconnect to retry this response.');
      return;
    }

    // If the job was submitted and may actually still be running or finished, check server status first!
    if (!job.needsSubmit && job.errorCode !== 'JOB_EXPIRED' && job.errorCode !== 'SERVER_RESTARTED') {
      setConvStage(conv.id, 'retrying');
      try {
        const remoteList = await fetchAIJobBatch(user, [job.jobId]);
        const remote = remoteList[0];
        if (remote) {
          if (remote.status === 'completed') {
            await finalizeJobIntoConversation(remote, job, true);
            return;
          }
          if (isActiveJobStatus(remote.status)) {
            void attachToJobStream(remote, true);
            return;
          }
        }
      } catch {
        // Proceed with explicit idempotent retry below
      }
    }

    const latestUserMsg =
      conv.messages.find((m) => m.id === job.userMessageId)?.content || '';
    const matched = matchKnowledgeForQuery(latestUserMsg);
    const kbText =
      job.knowledgeExcerpts ??
      matched
        .map((k) => `[${k.domain} — ${k.title}] ${k.summary} Key points: ${k.takeaways.join(' | ')}`)
        .join('\n');

    await dispatchJob({
      conversation: conv,
      userMessageId: job.userMessageId,
      assistantMessageId: job.assistantMessageId,
      idempotencyKey: job.idempotencyKey,
      messagesForPrompt: conv.messages,
      contextSummary: job.contextSummary ?? buildAuthorizedContext(),
      knowledgeExcerpts: kbText,
      retry: true,
      existingJobId: job.needsSubmit ? job.jobId : job.jobId,
      webSearch: job.webSearch !== false,
    });
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    const text = input.trim();
    if (!text || activeIsBusy) return;

    setError('');
    setInput('');

    let target = activeConversation;
    if (!target) {
      target = createNewConversation(ownerUid);
      setActiveId(target.id);
    }

    const userMsg: ChatMessage = {
      id: makeId('msg'),
      role: 'user',
      content: text,
      createdAt: new Date().toISOString(),
    };
    const assistantMessageId = `msg_ai_${userMsg.id}`;
    const idempotencyKey = `idem_${userMsg.id}`;

    const nextMessages = [...target.messages, userMsg];
    const shouldAutoTitle = target.titleAuto || target.messages.length === 0;
    const withUser: AIConversation = {
      ...target,
      ownerUid: target.ownerUid || ownerUid,
      title: shouldAutoTitle ? generateConversationTitle(text) : target.title,
      titleAuto: shouldAutoTitle ? true : target.titleAuto,
      messages: nextMessages,
      messageCount: nextMessages.length,
      preview: buildConversationPreview(nextMessages),
      updatedAt: userMsg.createdAt,
      syncStatus: 'local',
    };

    // Save user message locally IMMEDIATELY before submitting generation job
    await persistConversationLocally(withUser);
    onUpdateHistory(nextMessages);

    const localSpec = localAiStateRef.current.catalog.find(
      (m) => m.id === localAiStateRef.current.installedModelId
    );
    const isCompactCtx = (localSpec?.maxContextTokens || 4096) <= 1500;
    const isAppHelp = queryAsksAboutLevelUpDocs(text);
    const ragResult = retrieveRelevantKnowledge(text, {
      maxResults: isCompactCtx ? 2 : 3,
      maxChars: isAppHelp ? (isCompactCtx ? 650 : 1600) : isCompactCtx ? 520 : 1200,
    });
    const matched = ragResult.articles.length > 0 ? ragResult.articles : matchKnowledgeForQuery(text);
    const kbText =
      ragResult.formattedContext ||
      matched
        .map((k) => `[${k.domain} — ${k.title}] ${k.summary} Key points: ${k.takeaways.join(' | ')}`)
        .join('\n');

    const ctxSummary = buildAuthorizedContext(isCompactCtx);
    const route = decideQueryRoute({
      text,
      isOnline,
      hasOnlineBackend: hasConfiguredApiBase(),
      localModelReady,
      preferOnline: webSearchPref === 'on',
    });

    if (route === 'local_llm' || route === 'local_llm_live_caveat') {
      await runLocalInference({
        conversation: withUser,
        userText: text,
        assistantMessageId,
        contextSummary: ctxSummary,
        knowledgeExcerpts: kbText,
        liveCaveat: route === 'local_llm_live_caveat',
      });
      return;
    }

    if (route === 'offline_kb_uninstalled') {
      const appArticles = matched.filter((a) => a.domainKey === 'levelup_system');
      if (isAppHelp && appArticles.length > 0) {
        const formattedGuide = appArticles
          .slice(0, 2)
          .map(
            (art) =>
              `**${art.title}**\n${art.summary}\n${art.takeaways.map((t) => `- ${t}`).join('\n')}`
          )
          .join('\n\n');
        const guideMsg: ChatMessage = {
          id: assistantMessageId,
          role: 'assistant',
          content: formattedGuide,
          createdAt: new Date().toISOString(),
          offline: true,
          source: 'offline_kb',
        };
        const withGuide: AIConversation = {
          ...withUser,
          messages: [...nextMessages, guideMsg],
          messageCount: nextMessages.length + 1,
          preview: buildConversationPreview([...nextMessages, guideMsg]),
          updatedAt: guideMsg.createdAt,
          syncStatus: 'local',
        };
        await persistConversationLocally(withGuide);
        onUpdateHistory(withGuide.messages);
        return;
      }

      const dl = localAiStateRef.current.download;
      const dlSpec = localAiStateRef.current.catalog.find((m) => m.id === dl.modelId);
      const dlName = dlSpec?.shortName || 'local AI model';
      const missingNativeModel = isNativeApp() && localAiState.supported && !localModelReady;
      const missingNativeBackend = isOnline && isNativeApp() && !hasConfiguredApiBase();

      let honestText: string;
      if (dl.status === 'downloading' || dl.status === 'verifying' || dl.status === 'queued') {
        honestText =
          dl.status === 'verifying'
            ? `Your **${dlName}** model is verifying right now (**${dl.progressPct}%**), so I can't read or answer questions yet. As soon as verification finishes, send your message again and I'll reply locally.`
            : `Your **${dlName}** model is still downloading (**${dl.progressPct}%**), so no AI engine is running yet to understand this question. Tap the **CPU icon** above to check progress — once it finishes, I'll answer directly on your device.`;
      } else if (dl.status === 'paused') {
        honestText = `Your **${dlName}** download is currently paused at **${dl.progressPct}%**, so no AI model is active yet to understand this question. Tap the **CPU icon** above and tap **Resume** (your downloaded progress is saved).`;
      } else if (dl.status === 'failed') {
        honestText = `The **${dlName}** download stopped before finishing${dl.error ? ` (${dl.error})` : ''}, so no AI model is active yet. Tap the **CPU icon** above to retry downloading — your message is saved safely.`;
      } else if (missingNativeModel) {
        honestText = `No AI model is installed yet, so I can't understand or answer this message right now. Tap the **CPU icon** above to install **Qwen2.5 1.5B** (balanced) or **Qwen2.5 0.5B** (compact) for real offline AI chat — your message is saved safely.\n\nYou can also browse app guides anytime using the **Knowledge** button above.`;
      } else if (missingNativeBackend) {
        honestText = `Online AI isn't connected right now, and no local model is installed to read your question. Tap the **CPU icon** above to install a local model for real offline chat — your message is saved safely.`;
      } else {
        honestText = `You're currently offline and no on-device model is available in this browser, so I can't answer this right now. Your message is saved safely and you can browse the **Knowledge** drawer above anytime.`;
      }

      const offlineMsg: ChatMessage = {
        id: assistantMessageId,
        role: 'assistant',
        content: honestText,
        createdAt: new Date().toISOString(),
        offline: true,
        source: 'offline_kb',
      };
      const withOffline: AIConversation = {
        ...withUser,
        messages: [...nextMessages, offlineMsg],
        messageCount: nextMessages.length + 1,
        preview: buildConversationPreview([...nextMessages, offlineMsg]),
        updatedAt: offlineMsg.createdAt,
        syncStatus: 'local',
      };
      await persistConversationLocally(withOffline);
      onUpdateHistory(withOffline.messages);
      return;
    }

    await dispatchJob({
      conversation: withUser,
      userMessageId: userMsg.id,
      assistantMessageId,
      idempotencyKey,
      messagesForPrompt: nextMessages,
      contextSummary: ctxSummary,
      knowledgeExcerpts: kbText,
      webSearch: webSearchPref !== 'off',
    });
  };

  const filteredConversations = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    const sorted = [...conversations].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
    if (!q) return sorted;
    return sorted.filter(
      (c) =>
        c.title.toLowerCase().includes(q) ||
        c.messages.some((m) => m.content.toLowerCase().includes(q))
    );
  }, [conversations, searchQuery]);

  const showRetryBanner =
    activeJobForConv &&
    (activeJobForConv.status === 'failed' ||
      activeJobForConv.status === 'cancelled' ||
      activeStage === 'interrupted') &&
    !activeIsBusy;

  return (
    <div
      ref={rootContainerRef}
      style={mobileChatHeight !== null ? { height: `${mobileChatHeight}px` } : undefined}
      className="relative flex flex-col h-[calc(100dvh-3.5rem-env(safe-area-inset-top,0px)-5.5rem-env(safe-area-inset-bottom,0px)-1.5rem)] lg:h-[calc(100dvh-7rem)] min-h-0 lg:min-h-[420px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] overflow-hidden animate-lu-rise"
    >
      {/* LEVEL UP AI Chat Header */}
      <div className="px-3.5 sm:px-4 py-2.5 border-b border-[var(--border)] flex items-center justify-between gap-2 shrink-0">
        <div className="flex items-center gap-2.5 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] flex items-center justify-center text-white shrink-0 shadow-sm">
            <Sparkles className="w-4 h-4" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h2 className="font-display text-sm sm:text-base font-semibold text-[var(--fg)] truncate">
                LEVEL UP AI
              </h2>
              {activeConversation && (
                <SyncBadge
                  status={activeConversation.syncStatus}
                  hasUser={Boolean(ownerUid)}
                  onRetry={() => void syncConversationToCloud(activeConversation)}
                />
              )}
            </div>
            <button
              type="button"
              onClick={() => setShowLocalAiSettings(true)}
              className="text-[11px] text-[var(--muted)] truncate text-left hover:text-[var(--fg)] cursor-pointer block max-w-full"
              title="Open Local AI & Offline Models"
            >
              {activeStage !== 'idle'
                ? STAGE_LABEL[activeStage]
                : localAiState.download.status === 'downloading'
                ? `Model downloading · ${localAiState.download.progressPct}%`
                : localAiState.download.status === 'verifying'
                ? `Verifying model · ${localAiState.download.progressPct}%`
                : localAiState.download.status === 'queued'
                ? `Download queued · ${localAiState.download.progressPct}%`
                : localAiState.download.status === 'paused'
                ? `Download paused · ${localAiState.download.progressPct}% · Tap to resume`
                : localAiState.download.status === 'failed'
                ? 'Download failed · Tap to retry'
                : localModelReady && canUseOnlineBackend
                ? `Local AI (${activeLocalSpec?.shortName || 'Ready'}) · Online enhanced`
                : localModelReady
                ? `Local AI — Offline capable (${activeLocalSpec?.shortName || 'Ready'})`
                : localAiState.supported
                ? 'Local model unavailable · Tap to install'
                : canUseOnlineBackend
                ? 'Online enhanced · Permanent chat history'
                : 'Offline mode · Local model unavailable'}
            </button>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          <button
            type="button"
            onClick={() => setShowLocalAiSettings(true)}
            aria-label="Local AI Model Settings"
            title="Local AI & Offline Models"
            className={`min-h-[34px] px-2.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer ${
              localModelReady
                ? 'text-emerald-300 bg-emerald-500/10 hover:bg-emerald-500/20'
                : 'text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <Cpu className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Local AI</span>
          </button>
          <button
            type="button"
            onClick={handleStartNewConversation}
            title="New conversation"
            className="min-h-[34px] px-2.5 rounded-lg text-xs font-medium text-[var(--fg)] bg-[var(--accent-soft)] hover:opacity-90 flex items-center gap-1.5 cursor-pointer"
          >
            <MessageSquarePlus className="w-3.5 h-3.5 text-[var(--accent)]" />
            <span className="hidden sm:inline">New</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setShowHistory((v) => !v);
              setShowKB(false);
            }}
            aria-label="Toggle LEVEL UP AI conversation history"
            className={`min-h-[34px] px-2.5 rounded-lg text-xs flex items-center gap-1.5 cursor-pointer ${
              showHistory
                ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-semibold'
                : 'text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)]'
            }`}
          >
            <History className="w-3.5 h-3.5" />
            <span className="hidden sm:inline">History</span>
            {conversations.filter((c) => c.messages.length > 0).length > 0 && (
              <span className="text-[10px] font-mono-num opacity-80">
                {conversations.filter((c) => c.messages.length > 0).length}
              </span>
            )}
          </button>
          <button
            type="button"
            onClick={() => {
              setShowKB((v) => !v);
              setShowHistory(false);
            }}
            aria-label="Knowledge Base"
            className="min-h-[34px] px-2.5 rounded-lg text-xs text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-1.5 cursor-pointer"
          >
            <BookOpen className="w-3.5 h-3.5" />
            <span className="hidden md:inline">Knowledge</span>
          </button>
        </div>
      </div>

      {/* Knowledge Base drawer */}
      {showKB && (
        <div className="border-b border-[var(--border)] bg-[var(--surface-2)]/60 max-h-64 overflow-y-auto p-4 space-y-3 shrink-0">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[var(--fg)]">
              LEVEL UP AI Knowledge Base (v{KNOWLEDGE_BASE_VERSION})
            </span>
            <button type="button" onClick={() => setShowKB(false)} className="cursor-pointer text-[var(--muted)]">
              <X className="w-4 h-4" />
            </button>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            {KNOWLEDGE_BASE.map((article) => (
              <div key={article.id} className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-3 space-y-1">
                <div className="text-[11px] text-[var(--accent)]">{article.domain}</div>
                <div className="text-xs font-semibold text-[var(--fg)]">{article.title}</div>
                <p className="text-[11px] text-[var(--muted)] leading-relaxed">{article.summary}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Slide-over Permanent Conversation History Drawer */}
      {showHistory && (
        <div className="absolute inset-x-0 top-[55px] bottom-0 z-30 bg-[var(--surface)]/98 backdrop-blur-md flex flex-col animate-lu-rise">
          <div className="px-3.5 sm:px-4 py-2.5 border-b border-[var(--border)] flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="font-display text-sm font-semibold text-[var(--fg)]">
                LEVEL UP AI Conversation History
              </h3>
              <p className="text-[11px] text-[var(--muted)]">
                {ownerUid
                  ? 'Saved permanently locally and synced to your Google account.'
                  : 'Saved permanently on this device. Sign in with Google to cloud-backup.'}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              {ownerUid && isOnline && (
                <button
                  type="button"
                  disabled={cloudSyncingAll}
                  onClick={() => void reconcileWithCloud()}
                  className="min-h-[32px] px-2.5 rounded-lg bg-[var(--surface-2)] text-[11px] text-[var(--fg)] flex items-center gap-1 disabled:opacity-50 cursor-pointer"
                >
                  <RefreshCw className={`w-3 h-3 ${cloudSyncingAll ? 'animate-spin' : ''}`} />
                  Sync now
                </button>
              )}
              <button
                type="button"
                onClick={() => setShowHistory(false)}
                aria-label="Close conversation history"
                className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          <div className="px-3.5 sm:px-4 pt-2.5 flex gap-2">
            <div className="relative flex-1">
              <Search className="w-3.5 h-3.5 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search conversation titles & messages..."
                className="w-full min-h-[36px] pl-9 pr-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
              />
            </div>
            <button
              type="button"
              onClick={handleStartNewConversation}
              className="min-h-[36px] px-3 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] font-semibold text-xs flex items-center gap-1.5 shrink-0 cursor-pointer"
            >
              <MessageSquarePlus className="w-3.5 h-3.5" /> New Chat
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-2">
            {filteredConversations.length === 0 ? (
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-8 text-center space-y-1.5">
                <p className="text-sm font-medium text-[var(--fg)]">
                  {searchQuery ? 'No matching conversations' : 'No saved LEVEL UP AI conversations yet'}
                </p>
                <p className="text-xs text-[var(--muted)]">
                  {searchQuery
                    ? 'Try a different keyword from a title or message.'
                    : 'Every chat you start is saved permanently until you explicitly delete it.'}
                </p>
              </div>
            ) : (
              filteredConversations.map((conv) => {
                const isSelected = conv.id === activeId;
                const isRenaming = renamingId === conv.id;
                const isConfirmDelete = confirmDeleteId === conv.id;
                const convStage = stageByConv[conv.id];
                const isGenerating =
                  convStage === 'thinking' ||
                  convStage === 'generating' ||
                  convStage === 'receiving' ||
                  convStage === 'retrying';
                return (
                  <div
                    key={conv.id}
                    onClick={() => !isRenaming && !isConfirmDelete && handleReopenConversation(conv.id)}
                    className={`rounded-2xl border p-3.5 transition-colors cursor-pointer ${
                      isSelected
                        ? 'border-[var(--accent)]/60 bg-[var(--accent-soft)]/50'
                        : 'border-[var(--border)] bg-[var(--surface-2)]/35 hover:bg-[var(--surface-2)]/70'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0 flex-1 space-y-1">
                        {isRenaming ? (
                          <div
                            className="flex items-center gap-1.5"
                            onClick={(e) => e.stopPropagation()}
                          >
                            <input
                              type="text"
                              autoFocus
                              value={renameDraft}
                              onChange={(e) => setRenameDraft(e.target.value)}
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') void handleSaveRename(conv);
                                if (e.key === 'Escape') setRenamingId(null);
                              }}
                              className="flex-1 min-h-[32px] px-2.5 rounded-lg border border-[var(--accent)] bg-[var(--surface)] text-xs text-[var(--fg)]"
                            />
                            <button
                              type="button"
                              onClick={() => void handleSaveRename(conv)}
                              aria-label="Save title"
                              className="min-w-[30px] min-h-[30px] rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center cursor-pointer"
                            >
                              <Check className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingId(null)}
                              aria-label="Cancel rename"
                              className="min-w-[30px] min-h-[30px] rounded-lg bg-[var(--surface)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        ) : (
                          <div className="flex items-center gap-2">
                            <div className="text-sm font-semibold text-[var(--fg)] truncate">
                              {conv.title}
                            </div>
                            {isGenerating && (
                              <span className="inline-flex items-center gap-1 text-[10px] text-[var(--accent-2)] shrink-0">
                                <Loader2 className="w-3 h-3 animate-spin" />
                                {convStage ? STAGE_LABEL[convStage] : 'Generating response...'}
                              </span>
                            )}
                          </div>
                        )}
                        <p className="text-xs text-[var(--muted)] line-clamp-1">{conv.preview}</p>
                        <div className="flex flex-wrap items-center gap-x-2.5 gap-y-1 text-[10px] text-[var(--muted)] font-mono-num pt-0.5">
                          <span>{formatRelativeTimestamp(conv.updatedAt)}</span>
                          <span>·</span>
                          <span>
                            {conv.messageCount} {conv.messageCount === 1 ? 'msg' : 'msgs'}
                          </span>
                          <span>·</span>
                          <SyncBadge
                            status={conv.syncStatus}
                            hasUser={Boolean(ownerUid)}
                            onRetry={() => void syncConversationToCloud(conv)}
                          />
                        </div>
                      </div>

                      {!isRenaming && (
                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {isConfirmDelete ? (
                            <>
                              <button
                                type="button"
                                onClick={() => void handleDeleteConversation(conv.id)}
                                className="min-h-[30px] px-2.5 rounded-lg bg-[var(--danger)] text-white text-[11px] font-medium cursor-pointer"
                              >
                                Delete
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="min-h-[30px] px-2 rounded-lg bg-[var(--surface)] text-[11px] text-[var(--muted)] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </>
                          ) : (
                            <>
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingId(conv.id);
                                  setRenameDraft(conv.title);
                                }}
                                aria-label="Rename conversation"
                                className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--fg)] flex items-center justify-center cursor-pointer"
                              >
                                <Edit3 className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(conv.id)}
                                aria-label="Delete conversation"
                                className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            </>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })
            )}
          </div>
        </div>
      )}

      {/* Message Stream */}
      <div ref={messagesScrollRef} className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3">
        {!hydrated ? (
          <div className="h-full flex items-center justify-center text-xs text-[var(--muted)] gap-2">
            <Loader2 className="w-4 h-4 animate-spin text-[var(--accent)]" />
            <span>Loading LEVEL UP AI history…</span>
          </div>
        ) : activeMessages.length === 0 ? (
          <div className="h-full flex flex-col items-center justify-center text-center max-w-md mx-auto space-y-2.5 py-6">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[var(--accent)] to-[var(--accent-2)] flex items-center justify-center text-white shadow-md">
              <Sparkles className="w-5 h-5" />
            </div>
            <p className="font-display text-base font-semibold text-[var(--fg)]">
              LEVEL UP AI
            </p>
            <p className="text-sm text-[var(--fg)]/90 leading-snug">
              Ask anything about your week, study plan, training, or recovery
            </p>
            <p className="text-xs text-[var(--muted)] leading-relaxed">
              Responses stream live and continue in the background if you switch apps. Every conversation is saved permanently until you delete it.
            </p>
          </div>
        ) : (
          activeMessages.map((m) => {
            const isStreamingMsg = activeStream?.messageId === m.id;
            return (
              <div
                key={m.id}
                className={`flex ${m.role === 'user' ? 'justify-end' : 'justify-start'}`}
              >
                <div
                  className={`max-w-[85%] sm:max-w-[74%] rounded-2xl px-3.5 py-2.5 text-sm leading-relaxed ${
                    m.role === 'user'
                      ? 'bg-[var(--accent)] text-[var(--accent-fg)] font-medium rounded-br-sm whitespace-pre-wrap'
                      : 'bg-[var(--surface-2)] text-[var(--fg)] rounded-bl-sm border border-[var(--border)]'
                  }`}
                >
                  {m.role === 'user' ? (
                    m.content
                  ) : (
                    <AIMarkdown content={m.content} />
                  )}
                  {m.role === 'assistant' && m.sources && m.sources.length > 0 && (
                    <div className="mt-2.5 pt-2 border-t border-[var(--border)]/70">
                      <div className="text-[10px] font-medium text-[var(--muted)] flex items-center gap-1 mb-1.5">
                        <Globe className="w-3 h-3" />
                        <span>Sources</span>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {m.sources.map((src) => {
                          const safeHref = sanitizeSafeWebUrl(src.url);
                          if (!safeHref) return null;
                          return (
                            <a
                              key={safeHref}
                              href={safeHref}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 max-w-full px-2 py-1 rounded-lg border border-[var(--border)] bg-[var(--surface)]/80 hover:border-[var(--accent)]/50 text-[11px] text-[var(--fg)] transition-colors"
                              title={safeHref}
                            >
                              <span className="truncate max-w-[180px] sm:max-w-[220px]">
                                {getSourceDomainLabel(src)}
                              </span>
                              <ExternalLink className="w-2.5 h-2.5 text-[var(--muted)] shrink-0" />
                            </a>
                          );
                        })}
                      </div>
                    </div>
                  )}
                  <div
                    className={`text-[10px] mt-1.5 flex items-center gap-1.5 ${
                      m.role === 'user' ? 'opacity-75' : 'text-[var(--muted)]'
                    }`}
                  >
                    <span>
                      {new Date(m.createdAt).toLocaleString([], {
                        month: 'short',
                        day: 'numeric',
                        hour: '2-digit',
                        minute: '2-digit',
                      })}
                    </span>
                    {m.source === 'local_llm' && (
                      <span className="text-emerald-300/90">
                        · Local AI{m.backendUsed ? ` (${m.backendUsed})` : ''}
                      </span>
                    )}
                    {m.source === 'online_server' && (
                      <span className="text-[var(--accent-2)]">
                        · Online AI{m.webSearchUsed || (m.sources && m.sources.length > 0) ? ' · Web' : ''}
                      </span>
                    )}
                    {(m.offline || m.source === 'offline_kb') && m.source !== 'local_llm' && (
                      <span>· offline knowledge</span>
                    )}
                    {isStreamingMsg && (
                      <span className="text-[var(--accent-2)]">· Receiving response...</span>
                    )}
                    {!isStreamingMsg && m.status === 'interrupted' && (
                      <span className="text-[var(--warning,#f59e0b)]">· Connection interrupted</span>
                    )}
                    {!isStreamingMsg && m.status === 'cancelled' && (
                      <span>· Cancelled</span>
                    )}
                    {!isStreamingMsg && m.status === 'failed' && (
                      <span className="text-[var(--danger)]">· Failed</span>
                    )}
                  </div>
                </div>
              </div>
            );
          })
        )}

        {activeIsBusy && !activeStream?.content && (
          <div className="flex justify-start">
            <div className="rounded-2xl rounded-bl-sm bg-[var(--surface-2)] border border-[var(--border)] px-4 py-3 flex items-center gap-2 text-xs text-[var(--muted)]">
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[var(--accent)]" />
              <span>
                {activeLocalReqId
                  ? localAiState.modelLoaded
                    ? `Thinking locally (${localAiState.loadedBackend || 'on-device'})...`
                    : 'Loading local AI model into memory...'
                  : STAGE_LABEL[activeStage]}
              </span>
            </div>
          </div>
        )}

        {activeStage === 'completed' && !activeIsBusy && (
          <div className="text-[10px] text-[var(--emerald)] flex items-center gap-1 px-1">
            <Check className="w-3 h-3" />
            <span>Response completed</span>
          </div>
        )}

        {(error || showRetryBanner) && (
          <div className="rounded-xl border border-[var(--danger)]/40 bg-[var(--surface-2)] px-4 py-2.5 text-xs flex flex-wrap items-center justify-between gap-2">
            <span className="text-[var(--danger)] flex-1 min-w-[180px]">
              {activeStage === 'interrupted' && activeJobForConv && !activeJobForConv.needsSubmit
                ? 'Connection interrupted. LEVEL UP AI keeps running on the server — tap Retry to check or resume.'
                : error || activeJobForConv?.error || 'Could not reach LEVEL UP AI. Your message is safely saved — tap Retry.'}
            </span>
            {localAiState.supported && !localModelReady && (
              <button
                type="button"
                onClick={() => setShowLocalAiSettings(true)}
                className="min-h-[32px] px-3 rounded-lg bg-emerald-600 text-white text-[11px] font-medium flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Cpu className="w-3 h-3" />
                Install Local AI
              </button>
            )}
            {activeJobForConv && (
              <button
                type="button"
                onClick={() => void handleRetryJob(activeJobForConv)}
                className="min-h-[32px] px-3 rounded-lg bg-[var(--accent)] text-[var(--accent-fg)] text-[11px] font-semibold flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <RefreshCw className="w-3 h-3" />
                Retry
              </button>
            )}
          </div>
        )}
        <div ref={scrollEndRef} />
      </div>

      {/* Composer */}
      <form
        onSubmit={(e) => void handleSend(e)}
        className="p-2.5 sm:p-3 border-t border-[var(--border)] flex gap-2 shrink-0 bg-[var(--surface)]"
      >
        <button
          type="button"
          onClick={toggleWebSearch}
          disabled={!canUseOnlineBackend}
          aria-pressed={effectiveWebSearchActive}
          aria-label={
            !canUseOnlineBackend
              ? 'Web search unavailable offline'
              : effectiveWebSearchActive
              ? 'Web search on'
              : webSearchPref === 'off'
              ? 'Web search off'
              : 'Web search auto'
          }
          title={
            !canUseOnlineBackend
              ? 'Web search requires an online connection'
              : effectiveWebSearchActive
              ? 'Web search ON — click to turn off'
              : webSearchPref === 'off'
              ? 'Web search OFF — click to turn on'
              : 'Web search Auto (live questions search the web) — click to force online'
          }
          className={`min-w-[40px] min-h-[40px] px-2.5 rounded-xl border text-xs font-medium flex items-center justify-center gap-1.5 transition-colors cursor-pointer shrink-0 disabled:opacity-40 disabled:cursor-not-allowed ${
            effectiveWebSearchActive
              ? 'bg-[var(--accent-soft)] border-[var(--accent)]/40 text-[var(--accent)]'
              : 'bg-[var(--surface-2)]/60 border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]'
          }`}
        >
          <Globe className="w-4 h-4" />
          <span className="hidden sm:inline">Web</span>
        </button>
        <input
          ref={composerInputRef}
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          onFocus={() => {
            window.setTimeout(() => {
              messagesScrollRef.current?.scrollTo({ top: messagesScrollRef.current.scrollHeight, behavior: 'auto' });
            }, 180);
          }}
          enterKeyHint="send"
          placeholder={
            localModelReady && !canUseOnlineBackend
              ? 'Message local LEVEL UP AI (offline)...'
              : effectiveWebSearchActive
              ? 'Ask anything (web search enabled)...'
              : 'Message LEVEL UP AI...'
          }
          className="flex-1 min-w-0 min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-[15px] sm:text-sm text-[var(--fg)] focus:outline-none focus:ring-2 focus:ring-[var(--accent)]"
        />
        {activeIsBusy && (activeLocalReqId || (activeJobForConv && !activeJobForConv.needsSubmit)) ? (
          <button
            type="button"
            onClick={() => void handleStopGenerating()}
            aria-label="Stop generating"
            title="Stop generating"
            className="min-w-[40px] min-h-[40px] px-3.5 rounded-xl bg-[var(--surface-2)] border border-[var(--border)] text-[var(--fg)] flex items-center justify-center cursor-pointer shrink-0"
          >
            <Square className="w-4 h-4 fill-current" />
          </button>
        ) : (
          <button
            type="submit"
            disabled={activeIsBusy || !input.trim()}
            aria-label="Send message to LEVEL UP AI"
            className="min-w-[40px] min-h-[40px] px-3.5 rounded-xl bg-[var(--accent)] text-[var(--accent-fg)] flex items-center justify-center disabled:opacity-50 cursor-pointer shrink-0"
          >
            <Send className="w-4 h-4" />
          </button>
        )}
      </form>

      {showLocalAiSettings && (
        <LocalAiSettingsModal
          localState={localAiState}
          onClose={() => setShowLocalAiSettings(false)}
          onStateUpdate={setLocalAiState}
          isOnline={isOnline}
        />
      )}
    </div>
  );
};
