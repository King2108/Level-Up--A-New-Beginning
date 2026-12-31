// Helpers for LEVEL UP AI permanent conversation history:
// automatic title generation, non-destructive message union merging, and sync payloads.

import type { AIConversation, ChatMessage } from '../types/levelup';

export const MAX_SYNCED_MESSAGES = 400;

export function generateConversationTitle(firstUserMessage: string): string {
  const cleaned = firstUserMessage
    .replace(/\s+/g, ' ')
    .replace(/^(?:hi|hello|hey|please|can you|could you|help me|i want to|tell me about)\s+/i, '')
    .trim()
    .replace(/[.!?]+$/, '');

  if (!cleaned) return 'New Conversation';
  const capitalized = cleaned.charAt(0).toUpperCase() + cleaned.slice(1);
  if (capitalized.length <= 48) return capitalized;
  const cut = capitalized.slice(0, 48);
  const lastSpace = cut.lastIndexOf(' ');
  return `${(lastSpace > 24 ? cut.slice(0, lastSpace) : cut).trim()}…`;
}

export function buildConversationPreview(messages: ChatMessage[]): string {
  if (messages.length === 0) return 'No messages yet';
  const last = messages[messages.length - 1];
  const singleLine = last.content.replace(/\s+/g, ' ').trim();
  if (singleLine.length <= 120) return singleLine;
  return `${singleLine.slice(0, 117).trim()}…`;
}

function pickBetterMessage(existing: ChatMessage | undefined, candidate: ChatMessage): ChatMessage {
  if (!existing) return candidate;
  const rank = (m: ChatMessage): number => {
    if (m.status === 'completed') return 4;
    if (!m.status) return 3;
    if (m.status === 'streaming' || m.status === 'sending') return 2;
    if (m.status === 'interrupted') return 1;
    return 0;
  };
  const rExisting = rank(existing);
  const rCandidate = rank(candidate);
  if (rCandidate > rExisting) return candidate;
  if (rExisting > rCandidate) return existing;
  return candidate.content.length >= existing.content.length ? candidate : existing;
}

export function mergeConversationMessages(
  localMsgs: ChatMessage[],
  remoteMsgs: ChatMessage[]
): ChatMessage[] {
  const map = new Map<string, ChatMessage>();
  for (const m of remoteMsgs) {
    if (m && typeof m.id === 'string' && typeof m.content === 'string') {
      map.set(m.id, pickBetterMessage(map.get(m.id), m));
    }
  }
  for (const m of localMsgs) {
    if (m && typeof m.id === 'string' && typeof m.content === 'string') {
      map.set(m.id, pickBetterMessage(map.get(m.id), m));
    }
  }
  return Array.from(map.values()).sort((a, b) => {
    const dt = new Date(a.createdAt).getTime() - new Date(b.createdAt).getTime();
    if (!Number.isNaN(dt) && dt !== 0) return dt;
    return a.id.localeCompare(b.id);
  });
}

export function mergeAIConversations(
  local: AIConversation,
  remote: AIConversation,
  ownerUid?: string
): AIConversation {
  const localTs = new Date(local.updatedAt).getTime() || 0;
  const remoteTs = new Date(remote.updatedAt).getTime() || 0;
  const localNewer = localTs >= remoteTs;

  const mergedMessages = mergeConversationMessages(local.messages || [], remote.messages || []);
  const latestMsgTs = mergedMessages.length
    ? new Date(mergedMessages[mergedMessages.length - 1].createdAt).getTime() || 0
    : 0;
  const newestTs = Math.max(localTs, remoteTs, latestMsgTs);

  // Prefer user-renamed titles over auto-generated ones when conflict arises
  let title = localNewer ? local.title : remote.title;
  let titleAuto = localNewer ? local.titleAuto : remote.titleAuto;
  if (local.titleAuto && !remote.titleAuto && remote.title) {
    title = remote.title;
    titleAuto = false;
  } else if (!local.titleAuto && remote.titleAuto && local.title) {
    title = local.title;
    titleAuto = false;
  }

  return {
    id: local.id,
    ownerUid: ownerUid || local.ownerUid || remote.ownerUid,
    title: title || 'Saved Conversation',
    titleAuto,
    messages: mergedMessages,
    messageCount: mergedMessages.length,
    preview: buildConversationPreview(mergedMessages),
    createdAt:
      new Date(local.createdAt).getTime() <= new Date(remote.createdAt).getTime()
        ? local.createdAt
        : remote.createdAt,
    updatedAt: new Date(newestTs || Date.now()).toISOString(),
    lastSyncedAt: remote.lastSyncedAt || local.lastSyncedAt,
    syncStatus: mergedMessages.length !== (remote.messages || []).length || localTs > remoteTs
      ? 'local'
      : 'synced',
  };
}

export function createNewConversation(ownerUid?: string): AIConversation {
  const now = new Date().toISOString();
  return {
    id: `conv_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`,
    ownerUid,
    title: 'New Conversation',
    titleAuto: true,
    messages: [],
    messageCount: 0,
    preview: 'No messages yet',
    createdAt: now,
    updatedAt: now,
    syncStatus: 'local',
  };
}

export function formatRelativeTimestamp(iso: string): string {
  const ts = new Date(iso).getTime();
  if (Number.isNaN(ts)) return '';
  const diffSec = Math.floor((Date.now() - ts) / 1000);
  if (diffSec < 60) return 'Just now';
  if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
  if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
  if (diffSec < 604800) return `${Math.floor(diffSec / 86400)}d ago`;
  return new Date(ts).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' });
}

export function sanitizeSafeWebUrl(rawUrl: unknown): string | null {
  if (typeof rawUrl !== 'string') return null;
  const trimmed = rawUrl.trim();
  if (!trimmed || trimmed.length > 1000) return null;
  try {
    const parsed = new URL(trimmed);
    if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') return null;
    return parsed.toString();
  } catch {
    return null;
  }
}

export function sanitizeMessagesForCloud(messages: ChatMessage[]): ChatMessage[] {
  // Keep latest MAX_SYNCED_MESSAGES while staying well below Firestore's 1MB doc limit.
  // Skip empty transient streaming placeholders so unfinished stubs never overwrite real replies.
  const sliced = messages
    .filter((m) => m && m.content.trim().length > 0 && m.status !== 'sending')
    .slice(-MAX_SYNCED_MESSAGES);
  const result: ChatMessage[] = [];
  let bytes = 0;
  for (let i = sliced.length - 1; i >= 0; i--) {
    const m = sliced[i];
    const safeSources = Array.isArray(m.sources)
      ? m.sources
          .map((s) => {
            const url = sanitizeSafeWebUrl(s?.url);
            if (!url) return null;
            return {
              title: String(s?.title || url).trim().slice(0, 120) || url,
              url,
            };
          })
          .filter((s): s is { title: string; url: string } => s !== null)
          .slice(0, 8)
      : [];
    const clean: ChatMessage = {
      id: String(m.id).slice(0, 128),
      role: m.role === 'assistant' ? 'assistant' : 'user',
      content: String(m.content || '').slice(0, 16000),
      createdAt: String(m.createdAt || new Date().toISOString()).slice(0, 64),
      ...(m.offline ? { offline: true } : {}),
      ...(m.source ? { source: m.source } : {}),
      ...(m.webSearchUsed ? { webSearchUsed: true } : {}),
      ...(safeSources.length > 0 ? { sources: safeSources } : {}),
    };
    const sourcesSize = safeSources.reduce((acc, s) => acc + s.title.length + s.url.length + 24, 0);
    const size = clean.content.length + sourcesSize + 140;
    if (bytes + size > 800000) break;
    result.unshift(clean);
    bytes += size;
  }
  return result;
}
