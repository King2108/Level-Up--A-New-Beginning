// Non-destructive, ID-deduplicated multi-device merge engine for LEVEL UP.
// Never discards unique records from either device; resolves per-record updates by timestamp.

import type { LevelUpState } from '../types/levelup';
import { CURRENT_SCHEMA_VERSION, normalizeState } from './storage';
import { buildStreakRecordSnapshot } from './streak';

function recordTs(item: unknown): number {
  if (!item || typeof item !== 'object') return 0;
  const r = item as Record<string, unknown>;
  const candidate =
    typeof r.updatedAt === 'string'
      ? r.updatedAt
      : typeof r.completedAt === 'string'
      ? r.completedAt
      : typeof r.createdAt === 'string'
      ? r.createdAt
      : typeof r.earnedAt === 'string'
      ? r.earnedAt
      : typeof r.date === 'string'
      ? `${r.date}T00:00:00Z`
      : '';
  const parsed = candidate ? new Date(candidate).getTime() : 0;
  return Number.isNaN(parsed) ? 0 : parsed;
}

function mergeById<T extends { id: string }>(localArr: T[], remoteArr: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of remoteArr) {
    if (item && typeof item.id === 'string') map.set(item.id, item);
  }
  for (const item of localArr) {
    if (!item || typeof item.id !== 'string') continue;
    const existing = map.get(item.id);
    if (!existing) {
      map.set(item.id, item);
    } else {
      // Newer timestamp wins per record — never silently clobber newer edits
      map.set(item.id, recordTs(item) >= recordTs(existing) ? item : existing);
    }
  }
  return Array.from(map.values());
}

export function countStateRecords(state: LevelUpState): number {
  return (
    state.tasks.length +
    state.goals.length +
    state.runs.length +
    state.gymRoutines.length +
    state.gymSessions.length +
    state.calisthenicsLogs.length +
    state.studyRecords.length +
    state.gateTopics.length +
    state.gateMocks.length +
    state.books.length +
    state.meditations.length +
    Object.keys(state.habits).length +
    state.relationships.length +
    state.journals.length +
    state.alarms.length +
    state.achievements.length +
    state.chatHistory.length +
    (state.progressLogs?.length || 0) +
    (state.savedCards?.length || 0)
  );
}

export function mergeLevelUpStates(
  localRaw: LevelUpState,
  remoteRaw: Partial<LevelUpState>,
  ownerUid: string
): LevelUpState {
  const local = normalizeState(localRaw);
  const remote = normalizeState(remoteRaw);
  const localNewer = new Date(local.updatedAt).getTime() >= new Date(remote.updatedAt).getTime();

  // Merge habits map per day key, preferring higher water/logged fields
  const mergedHabits = { ...remote.habits };
  for (const [dateKey, lLog] of Object.entries(local.habits)) {
    const rLog = mergedHabits[dateKey];
    if (!rLog) {
      mergedHabits[dateKey] = lLog;
    } else {
      mergedHabits[dateKey] = {
        ...rLog,
        ...lLog,
        waterGlasses: Math.max(rLog.waterGlasses || 0, lLog.waterGlasses || 0),
        hygieneDone: Array.from(new Set([...(rLog.hygieneDone || []), ...(lLog.hygieneDone || [])])),
      };
    }
  }

  const mergedNotes = { ...remote.reviewNotes, ...local.reviewNotes };

  const mergedBase = normalizeState({
    schemaVersion: CURRENT_SCHEMA_VERSION,
    ownerUid,
    version: Math.max(local.version, remote.version) + 1,
    updatedAt: new Date().toISOString(),
    deviceId: local.deviceId,
    lastSyncedAt: new Date().toISOString(),
    tasks: mergeById(local.tasks, remote.tasks),
    goals: mergeById(local.goals, remote.goals),
    runs: mergeById(local.runs, remote.runs),
    gymRoutines: mergeById(local.gymRoutines, remote.gymRoutines),
    gymSessions: mergeById(local.gymSessions, remote.gymSessions),
    calisthenicsLogs: mergeById(local.calisthenicsLogs, remote.calisthenicsLogs),
    studyRecords: mergeById(local.studyRecords, remote.studyRecords),
    gateTopics: mergeById(local.gateTopics, remote.gateTopics),
    gateMocks: mergeById(local.gateMocks, remote.gateMocks),
    books: mergeById(local.books, remote.books),
    meditations: mergeById(local.meditations, remote.meditations),
    habits: mergedHabits,
    relationships: mergeById(local.relationships, remote.relationships),
    journals: mergeById(local.journals, remote.journals),
    alarms: mergeById(local.alarms, remote.alarms),
    achievements: mergeById(local.achievements, remote.achievements),
    chatHistory: mergeById(local.chatHistory, remote.chatHistory).sort((a, b) =>
      a.createdAt.localeCompare(b.createdAt)
    ),
    progressLogs: mergeById(local.progressLogs || [], remote.progressLogs || []).sort((a, b) =>
      b.createdAt.localeCompare(a.createdAt)
    ),
    customProgressCategories: Array.from(
      new Set([...(remote.customProgressCategories || []), ...(local.customProgressCategories || [])])
    ),
    savedCards: mergeById(local.savedCards || [], remote.savedCards || []).sort((a, b) =>
      b.updatedAt.localeCompare(a.updatedAt)
    ),
    streakRecord: {
      bestStreak: Math.max(local.streakRecord?.bestStreak || 0, remote.streakRecord?.bestStreak || 0),
      qualifiedDays: Array.from(
        new Set([...(local.streakRecord?.qualifiedDays || []), ...(remote.streakRecord?.qualifiedDays || [])])
      ).sort(),
      updatedAt: new Date().toISOString(),
    },
    settings: localNewer ? { ...remote.settings, ...local.settings } : { ...local.settings, ...remote.settings },
    reviewNotes: mergedNotes,
    hasLoadedSample: local.hasLoadedSample || remote.hasLoadedSample,
  });

  // Re-derive authoritative qualified days from merged activity records while preserving best streak
  return {
    ...mergedBase,
    streakRecord: buildStreakRecordSnapshot(mergedBase),
  };
}
