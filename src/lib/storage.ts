import type {
  AppSettings,
  BodyScanSettings,
  LevelUpState,
  PostureScanRecord,
  OutfitScanRecord,
  RecoverySnapshot,
  WakeUpAlarm,
  WakeUpHistoryRecord,
  WeekdayKey,
  WeeklyWorkoutDay,
  WeeklyWorkoutPlan,
} from '../types/levelup';
import { addDaysToKey, computeStreakAnalytics, toLocalDateKey } from './streak';
import { normalizeWellbeingConfig } from './usageStats';
import {
  createDefaultWakeUpSettings,
  normalizeWakeUpAlarm,
  normalizeWakeUpSettings,
} from './wakeupEngine';
import { normalizePersonalMemory } from './personalMemory';
import { normalizeBodyMeasurements } from './bodyMeasurements';
import {
  DEFAULT_ATTENDANCE_TARGET_PCT,
  normalizeAttendanceRecords,
  normalizeAttendanceTargetPct,
} from './attendance';
import { normalizeExamDeadlines } from './examDeadlines';
import { DEFAULT_AUTO_PLAN_PREFS, normalizeAutoPlanPrefs } from './freeSlotPlanner';

export const CURRENT_SCHEMA_VERSION = 5;
export const STORAGE_KEY = 'levelup_state_v1';
export const SNAPSHOTS_KEY = 'levelup_snapshots_v1';
export const DEVICE_ID_KEY = 'levelup_device_id_v1';

export function createDefaultBodyScanSettings(): BodyScanSettings {
  return {
    storePhotosLocally: false,
    externalOutfitAiConsent: false,
    showPoseLandmarksOverlay: true,
    preferredPostureView: 'front',
    excludeScansFromCloudSync: true,
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeBodyScanSettings(
  raw: Partial<BodyScanSettings> | undefined
): BodyScanSettings {
  const base = createDefaultBodyScanSettings();
  if (!raw || typeof raw !== 'object') return base;
  return {
    storePhotosLocally: Boolean(raw.storePhotosLocally),
    externalOutfitAiConsent: Boolean(raw.externalOutfitAiConsent),
    externalAiConsentTimestamp:
      typeof raw.externalAiConsentTimestamp === 'string' ? raw.externalAiConsentTimestamp : undefined,
    showPoseLandmarksOverlay: raw.showPoseLandmarksOverlay !== false,
    preferredPostureView: raw.preferredPostureView === 'side' ? 'side' : 'front',
    excludeScansFromCloudSync: raw.excludeScansFromCloudSync !== false,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
  };
}

export function getDeviceId(): string {
  try {
    let id = localStorage.getItem(DEVICE_ID_KEY);
    if (!id) {
      id = `dev_${Math.random().toString(36).slice(2, 10)}_${Date.now().toString(36)}`;
      localStorage.setItem(DEVICE_ID_KEY, id);
    }
    return id;
  } catch {
    return 'dev_local';
  }
}

export function todayISO(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function getISOWeekKey(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = d.getUTCDay() || 7;
  d.setUTCDate(d.getUTCDate() + 4 - dayNum);
  const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
  const weekNo = Math.ceil(((d.getTime() - yearStart.getTime()) / 86400000 + 1) / 7);
  return `${d.getUTCFullYear()}-W${String(weekNo).padStart(2, '0')}`;
}

export function getMonthKey(date = new Date()): string {
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}`;
}

export const DEFAULT_SETTINGS: AppSettings = {
  theme: 'dark',
  accent: 'orange',
  fontScale: 'comfortable',
  sparkStyle: 'dynamic_ai',
  sparkIntensity: 'balanced',
  sparkSpeed: 'normal',
  sparkBackground: 'adaptive',
  disableSparkAnimation: false,
  reduceMotion: false,
  dailyReminderEnabled: true,
  dailyReminderTime: '08:00',
  achievementNotifications: true,
  aiCompletionNotifications: true,
  quietHoursEnabled: true,
  quietStart: '22:30',
  quietEnd: '06:30',
  alarmSound: 'bell',
  alarmVibrate: true,
  alarmSnoozeMin: 5,
  aiShareSchedule: true,
  aiShareFitness: true,
  aiShareStudy: true,
  aiShareReading: true,
  aiShareDiscipline: true,
  aiShareWellbeing: false,
  aiRecommendationTone: 'minimal',
  weekStart: 'monday',
  distanceUnit: 'km',
  weightUnit: 'kg',
  personalSignature: 'Built one day at a time',
  hideGpsOnCardsByDefault: true,
  showHealthCategoriesInStats: true,
  vaultBackupConsent: false,
  exerciseIllustrationStyle: 'hybrid',
};

export function createInitialState(): LevelUpState {
  return {
    schemaVersion: CURRENT_SCHEMA_VERSION,
    version: 1,
    updatedAt: new Date().toISOString(),
    deviceId: getDeviceId(),
    tasks: [],
    goals: [],
    runs: [],
    gymRoutines: [],
    gymSessions: [],
    calisthenicsLogs: [],
    customExercises: [],
    studyRecords: [],
    gateTopics: [],
    gateMocks: [],
    books: [],
    meditations: [],
    habits: {},
    relationships: [],
    journals: [],
    alarms: [],
    achievements: [],
    chatHistory: [],
    progressLogs: [],
    customProgressCategories: [],
    savedCards: [],
    wakeUpAlarms: [],
    wakeUpHistory: [],
    wakeUpSettings: createDefaultWakeUpSettings(),
    postureScans: [],
    outfitScans: [],
    bodyScanSettings: createDefaultBodyScanSettings(),
    bodyMeasurements: [],
    personalMemory: [],
    attendanceRecords: [],
    attendanceTargetPct: DEFAULT_ATTENDANCE_TARGET_PCT,
    examDeadlines: [],
    autoPlanPrefs: { ...DEFAULT_AUTO_PLAN_PREFS, updatedAt: new Date().toISOString() },
    settings: { ...DEFAULT_SETTINGS },
    reviewNotes: {},
  };
}

function dedupeById<T extends { id: string }>(items: T[]): T[] {
  const map = new Map<string, T>();
  for (const item of items) {
    if (item && typeof item.id === 'string') {
      map.set(item.id, item);
    }
  }
  return Array.from(map.values());
}

export function normalizeState(raw: Partial<LevelUpState> | null | undefined): LevelUpState {
  const base = createInitialState();
  if (!raw || typeof raw !== 'object') return base;
  return {
    ...base,
    ...raw,
    schemaVersion:
      typeof raw.schemaVersion === 'number' && raw.schemaVersion >= 1
        ? raw.schemaVersion
        : CURRENT_SCHEMA_VERSION,
    ownerUid: typeof raw.ownerUid === 'string' && raw.ownerUid.trim() ? raw.ownerUid : undefined,
    version: typeof raw.version === 'number' && raw.version >= 1 ? Math.floor(raw.version) : 1,
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : base.updatedAt,
    deviceId: typeof raw.deviceId === 'string' ? raw.deviceId : base.deviceId,
    tasks: dedupeById(Array.isArray(raw.tasks) ? raw.tasks : []),
    goals: dedupeById(Array.isArray(raw.goals) ? raw.goals : []),
    runs: dedupeById(Array.isArray(raw.runs) ? raw.runs : []),
    gymRoutines: dedupeById(Array.isArray(raw.gymRoutines) ? raw.gymRoutines : []),
    gymSessions: dedupeById(Array.isArray(raw.gymSessions) ? raw.gymSessions : []),
    weeklyWorkoutPlan: normalizeWeeklyWorkoutPlan(raw.weeklyWorkoutPlan),
    activeWorkoutProgram:
      raw.activeWorkoutProgram && typeof raw.activeWorkoutProgram === 'object'
        ? raw.activeWorkoutProgram
        : undefined,
    calisthenicsLogs: dedupeById(Array.isArray(raw.calisthenicsLogs) ? raw.calisthenicsLogs : []),
    customExercises: dedupeById(Array.isArray(raw.customExercises) ? raw.customExercises : []),
    studyRecords: dedupeById(Array.isArray(raw.studyRecords) ? raw.studyRecords : []),
    gateTopics: dedupeById(Array.isArray(raw.gateTopics) ? raw.gateTopics : []),
    gateMocks: dedupeById(Array.isArray(raw.gateMocks) ? raw.gateMocks : []),
    books: dedupeById(Array.isArray(raw.books) ? raw.books : []),
    meditations: dedupeById(Array.isArray(raw.meditations) ? raw.meditations : []),
    habits: raw.habits && typeof raw.habits === 'object' ? raw.habits : {},
    relationships: dedupeById(Array.isArray(raw.relationships) ? raw.relationships : []),
    journals: dedupeById(Array.isArray(raw.journals) ? raw.journals : []),
    alarms: dedupeById(Array.isArray(raw.alarms) ? raw.alarms : []),
    achievements: dedupeById(Array.isArray(raw.achievements) ? raw.achievements : []),
    chatHistory: dedupeById(Array.isArray(raw.chatHistory) ? raw.chatHistory : []),
    progressLogs: dedupeById(Array.isArray(raw.progressLogs) ? raw.progressLogs : []),
    customProgressCategories: Array.isArray(raw.customProgressCategories)
      ? Array.from(
          new Set(
            raw.customProgressCategories
              .filter((c): c is string => typeof c === 'string')
              .map((c) => c.trim())
              .filter(Boolean)
          )
        )
      : [],
    savedCards: dedupeById(Array.isArray(raw.savedCards) ? raw.savedCards : []),
    wakeUpAlarms: dedupeById(
      (Array.isArray(raw.wakeUpAlarms) ? raw.wakeUpAlarms : [])
        .map((a) => normalizeWakeUpAlarm(a))
        .filter((a): a is WakeUpAlarm => Boolean(a))
    ),
    wakeUpHistory: dedupeById(
      Array.isArray(raw.wakeUpHistory) ? (raw.wakeUpHistory as WakeUpHistoryRecord[]) : []
    ).slice(0, 200),
    wakeUpSettings: normalizeWakeUpSettings(raw.wakeUpSettings),
    postureScans: dedupeById(
      Array.isArray(raw.postureScans) ? (raw.postureScans as PostureScanRecord[]) : []
    ).slice(0, 120),
    outfitScans: dedupeById(
      Array.isArray(raw.outfitScans) ? (raw.outfitScans as OutfitScanRecord[]) : []
    ).slice(0, 120),
    bodyScanSettings: normalizeBodyScanSettings(raw.bodyScanSettings),
    bodyMeasurements: normalizeBodyMeasurements(raw.bodyMeasurements),
    personalMemory: normalizePersonalMemory(raw.personalMemory),
    attendanceRecords: normalizeAttendanceRecords(raw.attendanceRecords),
    attendanceTargetPct: normalizeAttendanceTargetPct(raw.attendanceTargetPct),
    examDeadlines: normalizeExamDeadlines(raw.examDeadlines),
    autoPlanPrefs: normalizeAutoPlanPrefs(raw.autoPlanPrefs),
    streakRecord: raw.streakRecord && typeof raw.streakRecord === 'object'
      ? {
          bestStreak:
            typeof raw.streakRecord.bestStreak === 'number' && raw.streakRecord.bestStreak >= 0
              ? Math.floor(raw.streakRecord.bestStreak)
              : 0,
          qualifiedDays: Array.isArray(raw.streakRecord.qualifiedDays)
            ? Array.from(
                new Set(
                  raw.streakRecord.qualifiedDays
                    .map((d) => toLocalDateKey(d))
                    .filter((d): d is string => Boolean(d))
                )
              ).sort()
            : [],
          updatedAt:
            typeof raw.streakRecord.updatedAt === 'string' ? raw.streakRecord.updatedAt : base.updatedAt,
        }
      : undefined,
    reviewNotes: raw.reviewNotes && typeof raw.reviewNotes === 'object' ? raw.reviewNotes : {},
    notificationHistory: Array.isArray(raw.notificationHistory)
      ? dedupeById(raw.notificationHistory).slice(0, 250)
      : [],
    notificationDismissStats:
      raw.notificationDismissStats && typeof raw.notificationDismissStats === 'object'
        ? raw.notificationDismissStats
        : {},
    notificationSentKeys: Array.isArray(raw.notificationSentKeys)
      ? Array.from(new Set(raw.notificationSentKeys.filter((k): k is string => typeof k === 'string'))).slice(-600)
      : [],
    discipline:
      raw.discipline && typeof raw.discipline === 'object' ? raw.discipline : undefined,
    wellbeing: normalizeWellbeingConfig(raw.wellbeing),
    settings: (() => {
      const merged = {
        ...DEFAULT_SETTINGS,
        ...(raw.settings && typeof raw.settings === 'object' ? raw.settings : {}),
      };
      if ((merged.sparkStyle as string) === 'anime_energy') {
        merged.sparkStyle = 'anime_evolution';
      }
      return merged;
    })(),
  };
}

// Sequential schema migration runner — every future schema bump appends a step here
// instead of resetting or recreating the user's database.
export function migrateAndNormalizeState(raw: Partial<LevelUpState>): LevelUpState {
  if (!raw || typeof raw !== 'object') {
    throw new Error('Invalid persisted database payload');
  }
  let working: Record<string, unknown> = { ...raw };
  let schema = typeof working.schemaVersion === 'number' ? working.schemaVersion : 1;

  // Migration v1 -> v2: stamp schemaVersion, ensure spark settings defaults, migrate legacy anime_energy
  if (schema < 2) {
    const oldSettings =
      working.settings && typeof working.settings === 'object'
        ? (working.settings as Record<string, unknown>)
        : {};
    working = {
      ...working,
      schemaVersion: 2,
      settings: {
        ...DEFAULT_SETTINGS,
        ...oldSettings,
        sparkStyle: oldSettings.sparkStyle === 'anime_energy' ? 'anime_evolution' : (oldSettings.sparkStyle ?? DEFAULT_SETTINGS.sparkStyle),
      },
    };
    schema = 2;
  }

  // Migration v2 -> v3: additive customExercises array & session fields (strictly preserves all data)
  if (schema < 3) {
    working = {
      ...working,
      schemaVersion: 3,
      customExercises: Array.isArray(working.customExercises) ? working.customExercises : [],
    };
    schema = 3;
  }

  // Migration v3 -> v4: additive weeklyWorkoutPlan support (never resets existing user data)
  if (schema < 4) {
    working = {
      ...working,
      schemaVersion: 4,
    };
    schema = 4;
  }

  // Migration v4 -> v5: additive Wake-Up Missions & Body/Posture/Outfit Scans modules
  if (schema < 5) {
    working = {
      ...working,
      schemaVersion: 5,
      wakeUpAlarms: Array.isArray(working.wakeUpAlarms) ? working.wakeUpAlarms : [],
      wakeUpHistory: Array.isArray(working.wakeUpHistory) ? working.wakeUpHistory : [],
      wakeUpSettings:
        working.wakeUpSettings && typeof working.wakeUpSettings === 'object'
          ? working.wakeUpSettings
          : createDefaultWakeUpSettings(),
      postureScans: Array.isArray(working.postureScans) ? working.postureScans : [],
      outfitScans: Array.isArray(working.outfitScans) ? working.outfitScans : [],
      bodyScanSettings:
        working.bodyScanSettings && typeof working.bodyScanSettings === 'object'
          ? working.bodyScanSettings
          : createDefaultBodyScanSettings(),
    };
    schema = 5;
  }

  return normalizeState({ ...(working as Partial<LevelUpState>), schemaVersion: Math.max(schema, CURRENT_SCHEMA_VERSION) });
}

function normalizeWeeklyWorkoutPlan(raw: unknown): WeeklyWorkoutPlan | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const r = raw as Partial<WeeklyWorkoutPlan>;
  const dayKeys: WeekdayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
  const dayLabels: Record<WeekdayKey, string> = {
    mon: 'Monday',
    tue: 'Tuesday',
    wed: 'Wednesday',
    thu: 'Thursday',
    fri: 'Friday',
    sat: 'Saturday',
    sun: 'Sunday',
  };
  const rawDays = (r.days && typeof r.days === 'object' ? r.days : {}) as Record<string, Partial<WeeklyWorkoutDay>>;
  const normalizedDays = {} as Record<WeekdayKey, WeeklyWorkoutDay>;
  for (const k of dayKeys) {
    const d = rawDays[k];
    const isRest = Boolean(d?.isRestDay);
    normalizedDays[k] = {
      day: k,
      label: typeof d?.label === 'string' && d.label.trim() ? d.label : isRest ? 'Rest & Recovery' : `${dayLabels[k]} Workout`,
      isRestDay: isRest,
      routineId: typeof d?.routineId === 'string' ? d.routineId : undefined,
      exercises: Array.isArray(d?.exercises) ? d.exercises : [],
      notes: typeof d?.notes === 'string' ? d.notes : undefined,
      scheduledTime: typeof d?.scheduledTime === 'string' ? d.scheduledTime : undefined,
    };
  }
  return {
    id: typeof r.id === 'string' && r.id ? r.id : makeId('wplan'),
    name: typeof r.name === 'string' && r.name.trim() ? r.name : 'My Weekly Workout Plan',
    syncToTasks: r.syncToTasks !== false,
    days: normalizedDays,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
  };
}

export function loadState(): LevelUpState {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return createInitialState();
    const parsed = JSON.parse(raw) as Partial<LevelUpState>;
    return normalizeState(parsed);
  } catch (err) {
    console.error('Failed to load local state:', err);
    return createInitialState();
  }
}

export function saveState(state: LevelUpState): boolean {
  try {
    const serialized = JSON.stringify(state);
    localStorage.setItem(STORAGE_KEY, serialized);
    return true;
  } catch (err) {
    console.error('Failed to save local state:', err);
    return false;
  }
}

export function loadSnapshots(): RecoverySnapshot[] {
  try {
    const raw = localStorage.getItem(SNAPSHOTS_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function createSnapshot(state: LevelUpState, label: string): RecoverySnapshot[] {
  try {
    const existing = loadSnapshots();
    const snap: RecoverySnapshot = {
      id: `snap_${Date.now()}`,
      label,
      createdAt: new Date().toISOString(),
      version: state.version,
      taskCount: state.tasks.length,
      payload: JSON.stringify(state),
    };
    const next = [snap, ...existing].slice(0, 6);
    localStorage.setItem(SNAPSHOTS_KEY, JSON.stringify(next));
    return next;
  } catch (err) {
    console.error('Snapshot creation failed:', err);
    return loadSnapshots();
  }
}

export function makeId(prefix = 'lu'): string {
  return `${prefix}_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 7)}`;
}

// Compute real daily completion & streaks purely from genuine recorded activity data
export function computeProgressMetrics(state: LevelUpState, referenceDate = new Date()) {
  const streak = computeStreakAnalytics(state, referenceDate);
  const today = streak.today;
  const todaysTasks = state.tasks.filter((t) => toLocalDateKey(t.scheduledDate) === today);
  const completedToday = todaysTasks.filter((t) => t.status === 'completed').length;
  const totalToday = todaysTasks.length;
  const dailyPct = totalToday === 0 ? 0 : Math.round((completedToday / totalToday) * 100);
  const qualifiedSet = new Set(streak.qualifiedDays);

  // Last 7 local calendar days consistency strip (today is rightmost; future days never counted as missed)
  const weekDays: {
    label: string;
    date: string;
    active: boolean;
    hasActivity: boolean;
    isRestDay: boolean;
    isToday: boolean;
    isFuture: boolean;
    pct: number;
  }[] = [];
  for (let i = 6; i >= 0; i--) {
    const key = addDaysToKey(today, -i);
    const [y, m, day] = key.split('-').map(Number);
    const localMidday = new Date(y, m - 1, day, 12, 0, 0);
    const dayTasks = state.tasks.filter((t) => toLocalDateKey(t.scheduledDate) === key);
    const dayDone = dayTasks.filter((t) => t.status === 'completed').length;
    const habit = state.habits?.[key];
    const isRestDay = Boolean(
      habit && typeof habit.recoveryNote === 'string' && habit.recoveryNote.trim().length > 0
    );
    const active = qualifiedSet.has(key);
    const hasActivity = active || dayDone > 0;
    const pct = dayTasks.length > 0 ? Math.round((dayDone / dayTasks.length) * 100) : 0;
    weekDays.push({
      label: localMidday.toLocaleDateString('en-US', { weekday: 'narrow' }),
      date: key,
      active,
      hasActivity,
      isRestDay,
      isToday: key === today,
      isFuture: key > today,
      pct,
    });
  }

  const activeWeekDays = weekDays.filter((d) => d.active).length;
  const recordedWeekDays = weekDays.filter((d) => d.hasActivity).length;
  const restWeekDays = weekDays.filter((d) => d.isRestDay).length;
  const elapsedWeekDays = weekDays.filter((d) => !d.isFuture).length;

  return {
    today,
    totalToday,
    completedToday,
    dailyPct,
    todayCompleted: streak.todayCompleted,
    pendingToday: streak.pendingToday,
    currentStreak: streak.currentStreak,
    bestStreak: streak.bestStreak,
    totalSuccessfulDays: streak.totalSuccessfulDays,
    monthlyActiveDays: streak.monthlyActiveDays,
    monthlyPct: streak.monthlyPct,
    nextMilestone: streak.nextMilestone,
    weekDays,
    activeWeekDays,
    recordedWeekDays,
    restWeekDays,
    elapsedWeekDays,
    weeklyPct: elapsedWeekDays > 0 ? Math.round((activeWeekDays / elapsedWeekDays) * 100) : 0,
  };
}
