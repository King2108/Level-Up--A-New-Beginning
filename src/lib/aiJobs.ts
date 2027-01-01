import type { User } from 'firebase/auth';
import { apiUrl } from './api';
import type {
  AIGenerationJob,
  AIJobStatus,
  AIConversation,
  ChatMessage,
  LocalAIJobRecord,
} from '../types/levelup';
import {
  buildConversationPreview,
} from './aiHistory';
import {
  deleteLocalAIJobFromDb,
  loadAllLocalAIJobs,
  loadSingleAIConversation,
  saveAIConversationToDb,
  saveLocalAIJobToDb,
} from './localDb';

const CLIENT_ID_KEY = 'levelup_ai_client_id_v1';
const NOTIFIED_JOBS_KEY = 'levelup_ai_notified_jobs_v1';

export function getOrCreateAIClientId(): string {
  try {
    const existing = localStorage.getItem(CLIENT_ID_KEY);
    if (existing && /^[a-zA-Z0-9_\-]{16,128}$/.test(existing)) {
      return existing;
    }
    const bytes = new Uint8Array(18);
    if (typeof crypto !== 'undefined' && crypto.getRandomValues) {
      crypto.getRandomValues(bytes);
    } else {
      for (let i = 0; i < bytes.length; i++) {
        bytes[i] = Math.floor(Math.random() * 256);
      }
    }
    const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
    const id = `lucli_${hex}`;
    localStorage.setItem(CLIENT_ID_KEY, id);
    return id;
  } catch {
    return `lucli_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 14)}`;
  }
}

export function isActiveJobStatus(status: AIJobStatus): boolean {
  return status === 'queued' || status === 'processing' || status === 'streaming';
}

export async function buildAIRequestHeaders(user: User | null): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
    'X-LevelUp-Client-Id': getOrCreateAIClientId(),
  };
  if (user) {
    try {
      const token = await user.getIdToken();
      if (token) {
        headers.Authorization = `Bearer ${token}`;
      }
    } catch {
      // If token refresh fails temporarily offline, fall back to client ID header
    }
  }
  return headers;
}

export interface SubmitAIJobPayload {
  idempotencyKey: string;
  conversationId: string;
  userMessageId: string;
  assistantMessageId: string;
  messages: { role: 'user' | 'assistant'; content: string; offline?: boolean }[];
  contextSummary: string;
  knowledgeExcerpts: string;
  retry?: boolean;
  searchEnabled?: boolean;
  escalatedFrom?: string;
  toolsUsed?: string[];
}

export interface AICapabilities {
  onlineConfigured: boolean;
  model: string;
  googleSearchSupported: boolean;
  thinkingLevels: string[];
  xhighSupported: boolean;
  authRequired: boolean;
}

export async function fetchAICapabilities(): Promise<AICapabilities | null> {
  try {
    const res = await fetch(apiUrl('/api/ai/capabilities'), { cache: 'no-store' });
    if (!res.ok) return null;
    return (await res.json()) as AICapabilities;
  } catch {
    return null;
  }
}

export async function submitAIJob(
  user: User | null,
  payload: SubmitAIJobPayload
): Promise<{ job: AIGenerationJob; reused: boolean }> {
  const headers = await buildAIRequestHeaders(user);
  const res = await fetch(apiUrl('/api/ai/chat/jobs'), {
    method: 'POST',
    headers,
    body: JSON.stringify(payload),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data?.error || `Failed to start LEVEL UP AI job (${res.status}).`);
    (err as { status?: number; code?: string }).status = res.status;
    (err as { status?: number; code?: string }).code = data?.code;
    throw err;
  }
  const result = data as { job: AIGenerationJob; reused: boolean };
  if (result?.job?.jobId && isActiveJobStatus(result.job.status)) {
    void import('./nativeBackground')
      .then((nb) => nb.registerNativePendingAiJobs(user, [result.job.jobId], true))
      .catch(() => {});
  }
  return result;
}

export async function fetchAIJobBatch(
  user: User | null,
  jobIds: string[]
): Promise<AIGenerationJob[]> {
  if (jobIds.length === 0) return [];
  const headers = await buildAIRequestHeaders(user);
  const res = await fetch(apiUrl('/api/ai/chat/jobs/batch'), {
    method: 'POST',
    headers,
    body: JSON.stringify({ jobIds: jobIds.slice(0, 25) }),
  });
  if (!res.ok) {
    throw new Error(`Status check failed (${res.status})`);
  }
  const data = await res.json();
  return Array.isArray(data?.jobs) ? (data.jobs as AIGenerationJob[]) : [];
}

export async function cancelAIJobOnServer(
  user: User | null,
  jobId: string
): Promise<AIGenerationJob | null> {
  const headers = await buildAIRequestHeaders(user);
  const res = await fetch(apiUrl(`/api/ai/chat/jobs/${encodeURIComponent(jobId)}/cancel`), {
    method: 'POST',
    headers,
  });
  if (!res.ok) return null;
  const data = await res.json().catch(() => null);
  return (data?.job as AIGenerationJob) || null;
}

export interface StreamHandlers {
  onSnapshot?: (job: AIGenerationJob) => void;
  onStatus?: (job: AIGenerationJob) => void;
  onDelta?: (delta: {
    jobId: string;
    assistantMessageId: string;
    delta: string;
    status: AIJobStatus;
    firstTokenAt?: string;
  }) => void;
  onDone?: (job: AIGenerationJob) => void;
}

/**
 * Streams a background AI job over SSE via fetch + ReadableStream.
 * Supports Bearer auth headers across web & Capacitor Android WebViews.
 * Aborting the signal closes ONLY this local reader; the server keeps generating.
 */
export async function streamAIJob(
  user: User | null,
  jobId: string,
  handlers: StreamHandlers,
  signal: AbortSignal
): Promise<'completed' | 'aborted' | 'not_found' | 'disconnected'> {
  const headers = await buildAIRequestHeaders(user);
  delete headers['Content-Type'];
  headers.Accept = 'text/event-stream';

  let res: Response;
  try {
    res = await fetch(apiUrl(`/api/ai/chat/jobs/${encodeURIComponent(jobId)}/stream`), {
      method: 'GET',
      headers,
      signal,
      cache: 'no-store',
    });
  } catch (err) {
    if (signal.aborted) return 'aborted';
    throw err;
  }

  if (res.status === 404) return 'not_found';
  if (!res.ok || !res.body) {
    throw new Error(`Stream unavailable (${res.status})`);
  }

  const reader = res.body.getReader();
  const decoder = new TextDecoder();
  let buffer = '';
  let receivedDone = false;

  try {
    while (!signal.aborted) {
      const { value, done } = await reader.read();
      if (done) break;
      buffer += decoder.decode(value, { stream: true });

      const chunks = buffer.split('\n\n');
      buffer = chunks.pop() || '';

      for (const rawBlock of chunks) {
        if (!rawBlock || rawBlock.startsWith(':')) continue;
        let eventName = 'message';
        const dataLines: string[] = [];
        for (const line of rawBlock.split('\n')) {
          if (line.startsWith('event:')) {
            eventName = line.slice(6).trim();
          } else if (line.startsWith('data:')) {
            dataLines.push(line.slice(5).trim());
          }
        }
        if (dataLines.length === 0) continue;
        let parsed: Record<string, unknown>;
        try {
          parsed = JSON.parse(dataLines.join('\n')) as Record<string, unknown>;
        } catch {
          continue;
        }
        if (eventName === 'snapshot' && parsed.job) {
          handlers.onSnapshot?.(parsed.job as AIGenerationJob);
        } else if (eventName === 'status' && parsed.job) {
          handlers.onStatus?.(parsed.job as AIGenerationJob);
        } else if (eventName === 'delta' && typeof parsed.delta === 'string') {
          handlers.onDelta?.({
            jobId: String(parsed.jobId || jobId),
            assistantMessageId: String(parsed.assistantMessageId || ''),
            delta: parsed.delta,
            status: (parsed.status as AIJobStatus) || 'streaming',
            firstTokenAt: typeof parsed.firstTokenAt === 'string' ? parsed.firstTokenAt : undefined,
          });
        } else if (eventName === 'done' && parsed.job) {
          receivedDone = true;
          handlers.onDone?.(parsed.job as AIGenerationJob);
        }
      }
    }
  } catch (err) {
    if (signal.aborted) return 'aborted';
    throw err;
  } finally {
    reader.releaseLock();
  }

  if (signal.aborted) return 'aborted';
  return receivedDone ? 'completed' : 'disconnected';
}

// --- Deduplicated, privacy-safe completion notification ---

function loadNotifiedSet(): Set<string> {
  try {
    const raw = localStorage.getItem(NOTIFIED_JOBS_KEY);
    if (!raw) return new Set();
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? new Set(parsed.filter((s): s is string => typeof s === 'string')) : new Set();
  } catch {
    return new Set();
  }
}

function saveNotifiedSet(set: Set<string>): void {
  try {
    const trimmed = Array.from(set).slice(-200);
    localStorage.setItem(NOTIFIED_JOBS_KEY, JSON.stringify(trimmed));
  } catch {
    // ignore storage errors
  }
}

export function notifyAIReplyFinished(jobId: string, enabled: boolean): void {
  if (!enabled) return;
  const notified = loadNotifiedSet();
  if (notified.has(jobId)) return;
  notified.add(jobId);
  saveNotifiedSet(notified);
  void import('./nativeBackground')
    .then(async (nb) => {
      if (nb.isNativeBackgroundAvailable()) {
        await nb.postNativeNotification({
          category: 'ai',
          title: 'LEVEL UP AI replied',
          body: 'LEVEL UP AI has finished responding.',
          route: 'ai',
          dedupeKey: `ai_job_done_${jobId}`,
          priority: 'high',
        });
        return;
      }
      if (typeof Notification !== 'undefined' && Notification.permission === 'granted') {
        try {
          new Notification('LEVEL UP AI', {
            body: 'LEVEL UP AI has finished responding.',
            tag: `levelup-ai-${jobId}`,
            icon: '/pwa-192x192.png',
          });
        } catch {
          // WebView may block constructor notifications if backgrounded; safe no-op
        }
      }
    })
    .catch(() => {});
}

// --- Conversation message upsert helper (prevents duplicate assistant replies) ---

export function upsertAssistantMessage(
  messages: ChatMessage[],
  patch: {
    id: string;
    content: string;
    createdAt: string;
    jobId?: string;
    status?: ChatMessage['status'];
    error?: string;
    source?: ChatMessage['source'];
    modelName?: string;
    engineMode?: ChatMessage['engineMode'];
    engineLabel?: string;
    escalatedFrom?: string;
    searchUsed?: boolean;
    citations?: ChatMessage['citations'];
    thinkingLevel?: ChatMessage['thinkingLevel'];
    toolsUsed?: string[];
  }
): ChatMessage[] {
  const idx = messages.findIndex((m) => m.id === patch.id);
  const prev = idx >= 0 ? messages[idx] : undefined;
  const nextMsg: ChatMessage = {
    id: patch.id,
    role: 'assistant',
    content: patch.content,
    createdAt: prev ? prev.createdAt : patch.createdAt,
    ...(patch.jobId ? { jobId: patch.jobId } : {}),
    ...(patch.status ? { status: patch.status } : {}),
    ...(patch.error ? { error: patch.error } : {}),
    ...(patch.source ? { source: patch.source } : prev?.source ? { source: prev.source } : {}),
    ...(patch.modelName ? { modelName: patch.modelName } : prev?.modelName ? { modelName: prev.modelName } : {}),
    ...(patch.engineMode ? { engineMode: patch.engineMode } : prev?.engineMode ? { engineMode: prev.engineMode } : {}),
    ...(patch.engineLabel ? { engineLabel: patch.engineLabel } : prev?.engineLabel ? { engineLabel: prev.engineLabel } : {}),
    ...(patch.escalatedFrom ? { escalatedFrom: patch.escalatedFrom } : prev?.escalatedFrom ? { escalatedFrom: prev.escalatedFrom } : {}),
    ...(typeof patch.searchUsed === 'boolean' ? { searchUsed: patch.searchUsed } : typeof prev?.searchUsed === 'boolean' ? { searchUsed: prev.searchUsed } : {}),
    ...(patch.citations && patch.citations.length > 0 ? { citations: patch.citations } : prev?.citations ? { citations: prev.citations } : {}),
    ...(patch.thinkingLevel ? { thinkingLevel: patch.thinkingLevel } : prev?.thinkingLevel ? { thinkingLevel: prev.thinkingLevel } : {}),
    ...(patch.toolsUsed && patch.toolsUsed.length > 0 ? { toolsUsed: patch.toolsUsed } : prev?.toolsUsed ? { toolsUsed: prev.toolsUsed } : {}),
  };
  if (idx >= 0) {
    const copy = [...messages];
    copy[idx] = nextMsg;
    return copy;
  }
  return [...messages, nextMsg];
}

export function applyJobToConversationObject(
  conv: AIConversation,
  job: Pick<
    AIGenerationJob,
    | 'jobId'
    | 'assistantMessageId'
    | 'status'
    | 'content'
    | 'error'
    | 'createdAt'
    | 'completedAt'
    | 'updatedAt'
    | 'citations'
    | 'searchUsed'
    | 'metrics'
  >,
  meta?: {
    engineMode?: ChatMessage['engineMode'];
    engineLabel?: string;
    escalatedFrom?: string;
    toolsUsed?: string[];
  }
): AIConversation {
  const msgStatus: ChatMessage['status'] =
    job.status === 'completed'
      ? 'completed'
      : job.status === 'failed'
      ? 'failed'
      : job.status === 'cancelled'
      ? 'cancelled'
      : job.status === 'streaming'
      ? 'streaming'
      : 'sending';

  const searchUsed = Boolean(job.searchUsed ?? job.metrics?.searchUsed);
  const escalatedFrom = meta?.escalatedFrom || job.metrics?.escalatedFrom;
  const modelName = job.metrics?.model || 'gemini-helium';
  const engineMode = meta?.engineMode || (escalatedFrom ? 'auto' : 'online');
  const engineLabel =
    meta?.engineLabel ||
    `${escalatedFrom ? 'AUTO · Escalated to Gemini' : `${engineMode === 'auto' ? 'AUTO' : 'ONLINE'} · Gemini Helium`}${
      searchUsed ? ' · Google Search' : ''
    }`;

  const updatedMessages = upsertAssistantMessage(conv.messages, {
    id: job.assistantMessageId,
    content: job.content,
    createdAt: job.completedAt || job.updatedAt || job.createdAt || new Date().toISOString(),
    jobId: job.jobId,
    status: msgStatus,
    error: job.error,
    source: 'online_server',
    modelName,
    engineMode,
    engineLabel,
    escalatedFrom,
    searchUsed,
    citations: job.citations,
    thinkingLevel: job.metrics?.thinkingLevel,
    toolsUsed: meta?.toolsUsed || job.metrics?.toolsUsed,
  });

  return {
    ...conv,
    messages: updatedMessages,
    messageCount: updatedMessages.length,
    preview: buildConversationPreview(updatedMessages),
    updatedAt: job.completedAt || job.updatedAt || new Date().toISOString(),
    syncStatus: 'local',
  };
}

/**
 * Lightweight background recovery pass runnable from App.tsx when the app resumes
 * onto any screen (Home, Tasks, etc.), ensuring completed AI replies are saved
 * locally and optionally trigger a privacy-safe notification even before opening AI tab.
 */
export async function recoverFinishedAIJobsInBackground(
  user: User | null,
  notifyEnabled: boolean,
  onRecoveredConversation?: (conv: AIConversation) => void
): Promise<number> {
  const ownerUid = user?.uid;
  const localJobs = await loadAllLocalAIJobs(ownerUid);
  const pending = localJobs.filter((j) => isActiveJobStatus(j.status) && !j.needsSubmit);
  if (pending.length === 0) return 0;

  let serverJobs: AIGenerationJob[] = [];
  try {
    serverJobs = await fetchAIJobBatch(
      user,
      pending.map((j) => j.jobId)
    );
  } catch {
    return 0;
  }

  const byId = new Map(serverJobs.map((j) => [j.jobId, j]));
  let recoveredCount = 0;

  for (const loc of pending) {
    const remote = byId.get(loc.jobId);
    if (!remote) continue;

    const conv = await loadSingleAIConversation(loc.conversationId);
    if (remote.status === 'completed') {
      if (conv) {
        const updated = applyJobToConversationObject(conv, remote);
        await saveAIConversationToDb(updated);
        onRecoveredConversation?.(updated);
      }
      await deleteLocalAIJobFromDb(loc.jobId);
      void import('./nativeBackground')
        .then((nb) => nb.clearNativePendingAiJobs([loc.jobId]))
        .catch(() => {});
      recoveredCount++;
      notifyAIReplyFinished(remote.jobId, notifyEnabled);
    } else if (!isActiveJobStatus(remote.status)) {
      if (conv && remote.content.length > 0) {
        const updated = applyJobToConversationObject(conv, remote);
        await saveAIConversationToDb(updated);
      }
      const updatedLoc: LocalAIJobRecord = {
        ...loc,
        status: remote.status,
        content: remote.content,
        error: remote.error,
        errorCode: remote.errorCode,
        updatedAt: remote.updatedAt,
      };
      await saveLocalAIJobToDb(updatedLoc);
    } else if (remote.content.length > loc.content.length || remote.status !== loc.status) {
      if (conv && remote.content.length > 0) {
        const updated = applyJobToConversationObject(conv, remote);
        await saveAIConversationToDb(updated);
      }
      await saveLocalAIJobToDb({
        ...loc,
        status: remote.status,
        content: remote.content,
        updatedAt: remote.updatedAt,
      });
    }
  }

  return recoveredCount;
}
