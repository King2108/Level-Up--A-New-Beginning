// Non-destructive, ID-deduplicated multi-device merge engine for LEVEL UP.
// Never discards unique records from either device; resolves per-record updates by timestamp.

import type { LevelUpState } from '../types/levelup';
import { CURRENT_SCHEMA_VERSION, normalizeState } from './storage';
import { buildStreakRecordSnapshot } from './streak';
import { normalizePersonalMemory } from './personalMemory';
import { normalizeBodyMeasurements } from './bodyMeasurements';
import { normalizeAttendanceRecords, normalizeAttendanceTargetPct } from './attendance';
import { normalizeExamDeadlines } from './examDeadlines';
import { normalizeAutoPlanPrefs } from './freeSlotPlanner';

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
      ? `${r.date}T00:00:00`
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
    (state.savedCards?.length || 0) +
    (state.wakeUpAlarms?.length || 0) +
    (state.wakeUpHistory?.length || 0) +
    (state.postureScans?.length || 0) +
    (state.outfitScans?.length || 0) +
    (state.discipline?.appUsageLogs?.length || 0) +
    (state.discipline?.focusSessions?.length || 0) +
    (state.discipline?.routineLogs?.length || 0) +
    (state.attendanceRecords?.length || 0) +
    (state.examDeadlines?.length || 0) +
    Object.keys(state.wellbeing?.dailyHistory || {}).length
  );
}

function mergeDisciplineStates(
  local: LevelUpState['discipline'],
  remote: LevelUpState['discipline']
): LevelUpState['discipline'] {
  if (!local && !remote) return undefined;
  if (!local) return remote;
  if (!remote) return local;

  const localTs = new Date(local.updatedAt || 0).getTime() || 0;
  const remoteTs = new Date(remote.updatedAt || 0).getTime() || 0;
  const newer = localTs >= remoteTs ? local : remote;
  const older = localTs >= remoteTs ? remote : local;

  const mergedApps = mergeById(local.trackedApps || [], remote.trackedApps || []);
  const mergedUsage = mergeById(local.appUsageLogs || [], remote.appUsageLogs || []).sort((a, b) =>
    (b.date || '').localeCompare(a.date || '')
  );
  const mergedFocus = mergeById(local.focusSessions || [], remote.focusSessions || []).sort((a, b) =>
    (b.startedAt || '').localeCompare(a.startedAt || '')
  );
  const mergedRoutineLogs = mergeById(local.routineLogs || [], remote.routineLogs || []).sort((a, b) =>
    (b.date || '').localeCompare(a.date || '')
  );
  const mergedOverrides = mergeById(local.overrideLogs || [], remote.overrideLogs || []).sort((a, b) =>
    (b.createdAt || '').localeCompare(a.createdAt || '')
  );

  return {
    ...older,
    ...newer,
    exceptions: Array.from(new Set([...(remote.exceptions || []), ...(local.exceptions || [])])),
    trackedApps: mergedApps,
    appUsageLogs: mergedUsage,
    focusSessions: mergedFocus,
    routineLogs: mergedRoutineLogs,
    overrideLogs: mergedOverrides,
    morningRoutine: newer.morningRoutine || older.morningRoutine,
    dayContext: newer.dayContext || older.dayContext,
    notificationPrefs: {
      ...older.notificationPrefs,
      ...newer.notificationPrefs,
    },
    updatedAt: new Date(Math.max(localTs, remoteTs, Date.now())).toISOString(),
  };
}

function mergeWellbeingConfigs(
  local: LevelUpState['wellbeing'],
  remote: LevelUpState['wellbeing']
): LevelUpState['wellbeing'] {
  if (!local && !remote) return undefined;
  if (!local) return remote;
  if (!remote) return local;

  const localTs = new Date(local.updatedAt || 0).getTime() || 0;
  const remoteTs = new Date(remote.updatedAt || 0).getTime() || 0;
  const newer = localTs >= remoteTs ? local : remote;
  const older = localTs >= remoteTs ? remote : local;

  const mergedHistory: Record<string, { date: string; totalForegroundMs: number; launchCount: number }> = {
    ...(older.dailyHistory || {}),
  };
  for (const [dateKey, entry] of Object.entries(newer.dailyHistory || {})) {
    const existing = mergedHistory[dateKey];
    if (!existing) {
      mergedHistory[dateKey] = entry;
    } else {
      mergedHistory[dateKey] = {
        date: dateKey,
        totalForegroundMs: Math.max(existing.totalForegroundMs || 0, entry.totalForegroundMs || 0),
        launchCount: Math.max(existing.launchCount || 0, entry.launchCount || 0),
      };
    }
  }

  const newerSnap =
    (newer.lastSnapshot?.collectedAt || 0) >= (older.lastSnapshot?.collectedAt || 0)
      ? newer.lastSnapshot
      : older.lastSnapshot;

  return {
    ...older,
    ...newer,
    perAppGoalsMin: {
      ...(older.perAppGoalsMin || {}),
      ...(newer.perAppGoalsMin || {}),
    },
    appCategories: {
      ...(older.appCategories || {}),
      ...(newer.appCategories || {}),
    },
    dailyHistory: mergedHistory,
    lastSnapshot: newerSnap,
    updatedAt: new Date(Math.max(localTs, remoteTs, Date.now())).toISOString(),
  };
}

function mergeNotificationDismissStats(
  local: LevelUpState['notificationDismissStats'],
  remote: LevelUpState['notificationDismissStats']
): NonNullable<LevelUpState['notificationDismissStats']> {
  const out: NonNullable<LevelUpState['notificationDismissStats']> = { ...(remote || {}) };
  for (const [key, lStat] of Object.entries(local || {})) {
    const rStat = out[key];
    if (!rStat) {
      out[key] = lStat;
    } else {
      const lTs = new Date(lStat.lastDismissedAt || 0).getTime() || 0;
      const rTs = new Date(rStat.lastDismissedAt || 0).getTime() || 0;
      const older = lTs >= rTs ? rStat : lStat;
      const newer = lTs >= rTs ? lStat : rStat;
      out[key] = {
        ...older,
        ...newer,
        dismissCount: Math.max(rStat.dismissCount || 0, lStat.dismissCount || 0),
        cooldownFactor: Math.max(rStat.cooldownFactor || 1, lStat.cooldownFactor || 1),
        lastDismissedAt: newer.lastDismissedAt,
        mutedSuggested: Boolean(rStat.mutedSuggested || lStat.mutedSuggested),
      };
    }
  }
  return out;
}

export function mergeLevelUpStates(
  localRaw: LevelUpState,
  remoteRaw: Partial<LevelUpState>,
  ownerUid: string
): LevelUpState {
  const local = normalizeState(localRaw);
  const remote = normalizeState(remoteRaw);
  const localNewer = new Date(local.updatedAt).getTime() >= new Date(remote.updatedAt).getTime();

  // Merge habits map per day key, keeping defined logged fields and preferring higher water
  const mergedHabits = { ...remote.habits };
  for (const [dateKey, lLog] of Object.entries(local.habits)) {
    const rLog = mergedHabits[dateKey];
    if (!rLog) {
      mergedHabits[dateKey] = lLog;
    } else {
      const older = localNewer ? rLog : lLog;
      const newer = localNewer ? lLog : rLog;
      mergedHabits[dateKey] = {
        ...older,
        ...newer,
        sleepHours: newer.sleepHours ?? older.sleepHours,
        sleepTime: (newer.sleepTime && newer.sleepTime.trim() ? newer.sleepTime : undefined) ?? older.sleepTime,
        wakeTime: (newer.wakeTime && newer.wakeTime.trim() ? newer.wakeTime : undefined) ?? older.wakeTime,
        recoveryNote: (newer.recoveryNote && newer.recoveryNote.trim() ? newer.recoveryNote : undefined) ?? older.recoveryNote,
        waterGlasses: Math.max(rLog.waterGlasses || 0, lLog.waterGlasses || 0),
        waterTarget: Math.max(rLog.waterTarget || 0, lLog.waterTarget || 0) || 8,
        hygieneDone: Array.from(new Set([...(rLog.hygieneDone || []), ...(lLog.hygieneDone || [])])),
      };
    }
  }

  const mergedBodyScanSettings = (() => {
    const lTs = new Date(local.bodyScanSettings?.updatedAt || 0).getTime() || 0;
    const rTs = new Date(remote.bodyScanSettings?.updatedAt || 0).getTime() || 0;
    return lTs >= rTs
      ? local.bodyScanSettings || remote.bodyScanSettings
      : remote.bodyScanSettings || local.bodyScanSettings;
  })();
  const syncBodyScans = mergedBodyScanSettings?.excludeScansFromCloudSync === false;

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
    weeklyWorkoutPlan: (() => {
      if (!local.weeklyWorkoutPlan && !remote.weeklyWorkoutPlan) return undefined;
      if (!local.weeklyWorkoutPlan) return remote.weeklyWorkoutPlan;
      if (!remote.weeklyWorkoutPlan) return local.weeklyWorkoutPlan;
      const lTs = new Date(local.weeklyWorkoutPlan.updatedAt || 0).getTime() || 0;
      const rTs = new Date(remote.weeklyWorkoutPlan.updatedAt || 0).getTime() || 0;
      return lTs >= rTs ? local.weeklyWorkoutPlan : remote.weeklyWorkoutPlan;
    })(),
    activeWorkoutProgram: (() => {
      if (!local.activeWorkoutProgram && !remote.activeWorkoutProgram) return undefined;
      if (!local.activeWorkoutProgram) return remote.activeWorkoutProgram;
      if (!remote.activeWorkoutProgram) return local.activeWorkoutProgram;
      const lTs = new Date(local.activeWorkoutProgram.updatedAt || local.activeWorkoutProgram.adoptedAt || 0).getTime() || 0;
      const rTs = new Date(remote.activeWorkoutProgram.updatedAt || remote.activeWorkoutProgram.adoptedAt || 0).getTime() || 0;
      return lTs >= rTs ? local.activeWorkoutProgram : remote.activeWorkoutProgram;
    })(),
    calisthenicsLogs: mergeById(local.calisthenicsLogs, remote.calisthenicsLogs),
    customExercises: mergeById(local.customExercises || [], remote.customExercises || []),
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
    notificationHistory: mergeById(
      local.notificationHistory || [],
      remote.notificationHistory || []
    )
      .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
      .slice(0, 250),
    notificationDismissStats: mergeNotificationDismissStats(
      local.notificationDismissStats,
      remote.notificationDismissStats
    ),
    notificationSentKeys: Array.from(
      new Set([...(remote.notificationSentKeys || []), ...(local.notificationSentKeys || [])])
    ).slice(-600),
    discipline: mergeDisciplineStates(local.discipline, remote.discipline),
    wellbeing: mergeWellbeingConfigs(local.wellbeing, remote.wellbeing),
    wakeUpAlarms: mergeById(local.wakeUpAlarms || [], remote.wakeUpAlarms || []),
    wakeUpHistory: mergeById(local.wakeUpHistory || [], remote.wakeUpHistory || [])
      .sort((a, b) => (b.completedAt || '').localeCompare(a.completedAt || ''))
      .slice(0, 200),
    wakeUpSettings: (() => {
      const lTs = new Date(local.wakeUpSettings?.updatedAt || 0).getTime() || 0;
      const rTs = new Date(remote.wakeUpSettings?.updatedAt || 0).getTime() || 0;
      return lTs >= rTs
        ? local.wakeUpSettings || remote.wakeUpSettings
        : remote.wakeUpSettings || local.wakeUpSettings;
    })(),
    bodyScanSettings: mergedBodyScanSettings,
    postureScans: syncBodyScans
      ? mergeById(local.postureScans || [], remote.postureScans || [])
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
          .slice(0, 120)
      : local.postureScans || [],
    outfitScans: syncBodyScans
      ? mergeById(local.outfitScans || [], remote.outfitScans || [])
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''))
          .slice(0, 120)
      : local.outfitScans || [],
    bodyMeasurements: syncBodyScans
      ? normalizeBodyMeasurements(
          mergeById(local.bodyMeasurements || [], remote.bodyMeasurements || [])
        )
      : normalizeBodyMeasurements(local.bodyMeasurements),
    personalMemory: normalizePersonalMemory(
      mergeById(local.personalMemory || [], remote.personalMemory || [])
    ),
    attendanceRecords: normalizeAttendanceRecords(
      mergeById(local.attendanceRecords || [], remote.attendanceRecords || [])
    ),
    attendanceTargetPct: normalizeAttendanceTargetPct(
      localNewer ? local.attendanceTargetPct : remote.attendanceTargetPct
    ),
    examDeadlines: normalizeExamDeadlines(
      mergeById(local.examDeadlines || [], remote.examDeadlines || [])
    ),
    autoPlanPrefs: (() => {
      const lTs = new Date(local.autoPlanPrefs?.updatedAt || 0).getTime() || 0;
      const rTs = new Date(remote.autoPlanPrefs?.updatedAt || 0).getTime() || 0;
      return normalizeAutoPlanPrefs(lTs >= rTs ? local.autoPlanPrefs : remote.autoPlanPrefs);
    })(),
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
