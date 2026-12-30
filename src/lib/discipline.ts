import type {
  DisciplineLevel,
  DisciplineState,
  DistractionAppRule,
  LevelUpState,
  MorningRoutineConfig,
  RoutineStep,
  RoutineVariant,
} from '../types/levelup';
import { addDaysToKey, toLocalDateKey } from './streak';
import { makeId, todayISO } from './storage';

export const DEFAULT_INTERRUPTION_MESSAGE =
  'Are you intentionally using this app, or have you started scrolling automatically?';

export const DEFAULT_MORNING_STEPS_FULL: RoutineStep[] = [
  { id: 'mr_wake', title: 'Wake up & hydrate', kind: 'wake', defaultMinutes: 10, flexible: true, optionalMetrics: 'none' },
  { id: 'mr_read', title: 'Read a physical book', kind: 'reading', defaultMinutes: 25, flexible: true, optionalMetrics: 'reading' },
  { id: 'mr_ex', title: 'Exercise (gym, push-ups, or run)', kind: 'exercise', defaultMinutes: 45, flexible: true, optionalMetrics: 'workout' },
  { id: 'mr_shower', title: 'Shower & freshen up', kind: 'hygiene', defaultMinutes: 15, flexible: true, optionalMetrics: 'none' },
  { id: 'mr_food', title: 'Breakfast', kind: 'meal', defaultMinutes: 20, flexible: true, optionalMetrics: 'none' },
  { id: 'mr_start', title: 'Begin the rest of the day', kind: 'work', defaultMinutes: 10, flexible: true, optionalMetrics: 'none' },
];

export const DEFAULT_MORNING_STEPS_SHORT: RoutineStep[] = [
  { id: 'ms_wake', title: 'Wake up & water', kind: 'wake', defaultMinutes: 5, flexible: true, optionalMetrics: 'none' },
  { id: 'ms_read', title: 'Read 5–10 pages', kind: 'reading', defaultMinutes: 10, flexible: true, optionalMetrics: 'reading' },
  { id: 'ms_ex', title: 'Quick movement / push-ups', kind: 'exercise', defaultMinutes: 15, flexible: true, optionalMetrics: 'workout' },
  { id: 'ms_shower', title: 'Quick shower & breakfast', kind: 'hygiene', defaultMinutes: 20, flexible: true, optionalMetrics: 'none' },
];

export const DEFAULT_MORNING_STEPS_WEEKEND: RoutineStep[] = [
  { id: 'mw_wake', title: 'Wake up unhurried', kind: 'wake', defaultMinutes: 15, flexible: true, optionalMetrics: 'none' },
  { id: 'mw_read', title: 'Longer book reading session', kind: 'reading', defaultMinutes: 40, flexible: true, optionalMetrics: 'reading' },
  { id: 'mw_ex', title: 'Outdoor run or gym workout', kind: 'exercise', defaultMinutes: 60, flexible: true, optionalMetrics: 'workout' },
  { id: 'mw_shower', title: 'Shower & relaxed breakfast', kind: 'meal', defaultMinutes: 40, flexible: true, optionalMetrics: 'none' },
];

export const DEFAULT_TRACKED_APPS: DistractionAppRule[] = [
  {
    id: 'app_reels',
    name: 'Instagram / Reels',
    packageName: 'com.instagram.android',
    category: 'social',
    dailyLimitMin: 30,
    restrictedWindows: [{ start: '06:00', end: '09:00' }],
    interventionEnabled: true,
    isEntertainmentSafe: false,
    reopenAlertThreshold: 6,
  },
  {
    id: 'app_yt',
    name: 'YouTube Shorts / Feed',
    packageName: 'com.google.android.youtube',
    category: 'video',
    dailyLimitMin: 45,
    restrictedWindows: [],
    interventionEnabled: true,
    isEntertainmentSafe: false,
    reopenAlertThreshold: 8,
  },
  {
    id: 'app_manhwa',
    name: 'Manhwa Reading',
    category: 'manhwa',
    dailyLimitMin: 60,
    restrictedWindows: [],
    interventionEnabled: false,
    isEntertainmentSafe: true,
    reopenAlertThreshold: 12,
  },
];

export function createDefaultMorningRoutine(): MorningRoutineConfig {
  return {
    activeVariant: 'full',
    wakeWindowStart: '06:00',
    wakeWindowEnd: '09:30',
    flexibleMode: true,
    variants: {
      full: DEFAULT_MORNING_STEPS_FULL.map((s) => ({ ...s })),
      short: DEFAULT_MORNING_STEPS_SHORT.map((s) => ({ ...s })),
      weekend: DEFAULT_MORNING_STEPS_WEEKEND.map((s) => ({ ...s })),
      custom: DEFAULT_MORNING_STEPS_FULL.map((s) => ({ ...s, id: makeId('rc') })),
    },
  };
}

export function createDefaultDisciplineState(): DisciplineState {
  const today = todayISO();
  return {
    interventionMode: 'adaptive',
    activeLevel: 1,
    adaptiveEnabled: true,
    interruptionMessage: DEFAULT_INTERRUPTION_MESSAGE,
    exceptions: [],
    trackedApps: DEFAULT_TRACKED_APPS.map((a) => ({
      ...a,
      restrictedWindows: a.restrictedWindows.map((w) => ({ ...w })),
    })),
    appUsageLogs: [],
    focusSessions: [],
    morningRoutine: createDefaultMorningRoutine(),
    routineLogs: [],
    overrideLogs: [],
    dayContext: {
      date: today,
      dayType: new Date().getDay() === 0 || new Date().getDay() === 6 ? 'weekend' : 'college',
      energyLevel: 'medium',
      availableMorningMin: 90,
    },
    notificationPrefs: {
      morningReading: true,
      workoutReminder: true,
      focusReminder: true,
      doomscrollIntervention: true,
      urgeReminder: false,
      consistencyRecognition: true,
      weeklySummary: true,
    },
    updatedAt: new Date().toISOString(),
  };
}

export function getEffectiveDiscipline(raw?: DisciplineState): DisciplineState {
  const def = createDefaultDisciplineState();
  if (!raw || typeof raw !== 'object') return def;
  const variants: Record<RoutineVariant, RoutineStep[]> = {
    full: Array.isArray(raw.morningRoutine?.variants?.full)
      ? raw.morningRoutine.variants.full
      : def.morningRoutine.variants.full,
    short: Array.isArray(raw.morningRoutine?.variants?.short)
      ? raw.morningRoutine.variants.short
      : def.morningRoutine.variants.short,
    weekend: Array.isArray(raw.morningRoutine?.variants?.weekend)
      ? raw.morningRoutine.variants.weekend
      : def.morningRoutine.variants.weekend,
    custom: Array.isArray(raw.morningRoutine?.variants?.custom)
      ? raw.morningRoutine.variants.custom
      : def.morningRoutine.variants.custom,
  };
  return {
    ...def,
    ...raw,
    exceptions: Array.isArray(raw.exceptions) ? raw.exceptions : [],
    trackedApps: Array.isArray(raw.trackedApps) ? raw.trackedApps : def.trackedApps,
    appUsageLogs: Array.isArray(raw.appUsageLogs) ? raw.appUsageLogs : [],
    focusSessions: Array.isArray(raw.focusSessions) ? raw.focusSessions : [],
    morningRoutine: {
      ...def.morningRoutine,
      ...(raw.morningRoutine || {}),
      variants,
    },
    routineLogs: Array.isArray(raw.routineLogs) ? raw.routineLogs : [],
    overrideLogs: Array.isArray(raw.overrideLogs) ? raw.overrideLogs : [],
    dayContext: {
      ...def.dayContext,
      ...(raw.dayContext || {}),
    },
    notificationPrefs: {
      ...def.notificationPrefs,
      ...(raw.notificationPrefs || {}),
    },
  };
}

export const LEVEL_META: Record<
  DisciplineLevel,
  { name: string; tagline: string; behaviors: string[] }
> = {
  1: {
    name: 'Gentle',
    tagline: 'Awareness, summaries, and calm suggestions.',
    behaviors: [
      'Non-intrusive reminders and screen-time summaries',
      'Suggestions to pivot back to reading, walking, or studying',
      'Optional focus sessions with no blocking pressure',
    ],
  },
  2: {
    name: 'Moderate',
    tagline: 'Daily limits, warnings, and intentional pauses.',
    behaviors: [
      'Daily app usage limits with pre-limit warnings',
      'Scheduled focus sessions during key hours',
      'Deliberate pause prompt before reopening distracting apps',
    ],
  },
  3: {
    name: 'Strong',
    tagline: 'Stricter windows, extra pause steps, longer focus blocks.',
    behaviors: [
      'Tighter restricted time windows for high-distraction apps',
      'Additional intentionality confirmation before override',
      'Longer focus blocks when your energy and schedule allow',
    ],
  },
};

export interface AdaptiveRecommendation {
  recommendedLevel: DisciplineLevel;
  shouldPromptChange: boolean;
  direction: 'increase' | 'decrease' | 'maintain';
  reason: string;
  harmfulMinutes7d: number;
  safeEntertainmentMinutes7d: number;
  overLimitDays7d: number;
  completedFocus7d: number;
  routineConsistencyDays7d: number;
  overrides7d: number;
}

/**
 * Computes an honest, non-punitive Adaptive Discipline recommendation strictly from
 * real logged data. Never mutates user settings automatically.
 */
export function computeAdaptiveRecommendation(
  discipline: DisciplineState,
  now = new Date()
): AdaptiveRecommendation {
  const today = toLocalDateKey(now) || todayISO();
  const weekStart = addDaysToKey(today, -6);

  const appMap = new Map(discipline.trackedApps.map((a) => [a.id, a]));
  const logs7d = discipline.appUsageLogs.filter((l) => l.date >= weekStart && l.date <= today);

  let harmfulMinutes7d = 0;
  let safeEntertainmentMinutes7d = 0;
  const overLimitDates = new Set<string>();

  for (const log of logs7d) {
    const rule = appMap.get(log.appId);
    if (!rule || rule.isEntertainmentSafe || rule.category === 'manhwa') {
      safeEntertainmentMinutes7d += log.minutes;
      continue;
    }
    harmfulMinutes7d += log.minutes;
    if (rule.dailyLimitMin > 0 && log.minutes > rule.dailyLimitMin) {
      overLimitDates.add(log.date);
    }
  }

  const completedFocus7d = discipline.focusSessions.filter((s) => {
    const d = toLocalDateKey(s.startedAt);
    return s.completed && d && d >= weekStart && d <= today;
  }).length;

  const routineDays = new Set<string>();
  for (const r of discipline.routineLogs) {
    if (r.status === 'completed' && r.date >= weekStart && r.date <= today) {
      routineDays.add(r.date);
    }
  }

  const overrides7d = discipline.overrideLogs.filter(
    (o) => o.date >= weekStart && o.date <= today
  ).length;

  const current = discipline.activeLevel;
  let recommendedLevel: DisciplineLevel = current;
  let direction: 'increase' | 'decrease' | 'maintain' = 'maintain';
  let reason = 'Your current strictness level fits your recent logged pattern.';

  if (overLimitDates.size >= 3 || overrides7d >= 4) {
    if (current < 3) {
      recommendedLevel = (current + 1) as DisciplineLevel;
      direction = 'increase';
      reason = `You logged over-limit scrolling on ${overLimitDates.size} day(s) or used ${overrides7d} overrides this week. A slightly firmer check-in could add helpful friction—only if you want it.`;
    } else {
      reason = 'You are already at Strong support. Consider shrinking your focus window or switching to a short morning routine during busy days instead of pushing harder.';
    }
  } else if (
    logs7d.length >= 2 &&
    overLimitDates.size === 0 &&
    (completedFocus7d >= 3 || routineDays.size >= 4) &&
    current > 1
  ) {
    recommendedLevel = (current - 1) as DisciplineLevel;
    direction = 'decrease';
    reason = `Steady week: zero over-limit days, ${completedFocus7d} focus session(s), and ${routineDays.size} morning routine day(s). You could lighten strictness if you like.`;
  } else if (logs7d.length === 0 && completedFocus7d === 0 && routineDays.size === 0) {
    reason = 'No distraction or focus entries logged in the past 7 days yet. Start gently—recommendations adjust only from real data you record.';
  }

  return {
    recommendedLevel,
    shouldPromptChange: discipline.adaptiveEnabled && discipline.interventionMode === 'adaptive' && recommendedLevel !== current,
    direction,
    reason,
    harmfulMinutes7d,
    safeEntertainmentMinutes7d,
    overLimitDays7d: overLimitDates.size,
    completedFocus7d,
    routineConsistencyDays7d: routineDays.size,
    overrides7d,
  };
}

export interface DailyGuidanceSnapshot {
  suggestedVariant: RoutineVariant;
  headline: string;
  suggestion: string;
  plannedRoutineCount: number;
  completedRoutineCount: number;
  meaningfulCompletedCount: number;
  unplannedActivityCount: number;
  restLogged: boolean;
  harmfulMinutesToday: number;
  safeEntertainmentToday: number;
}

/**
 * Generates flexible, non-judgmental daily guidance separating planned routines,
 * real completed activities, unplanned meaningful progress, rest, and distractions.
 */
export function buildDailyDisciplineGuidance(
  state: LevelUpState,
  now = new Date()
): DailyGuidanceSnapshot {
  const d = getEffectiveDiscipline(state.discipline);
  const today = toLocalDateKey(now) || todayISO();
  const isWeekend = now.getDay() === 0 || now.getDay() === 6;

  // Pick realistic routine variant based on explicit user schedule/energy first, then calendar day
  let suggestedVariant: RoutineVariant = d.morningRoutine.activeVariant;
  if (
    d.dayContext.energyLevel === 'low' ||
    d.dayContext.dayType === 'exam' ||
    d.dayContext.dayType === 'busy' ||
    d.dayContext.dayType === 'recovery' ||
    d.dayContext.availableMorningMin < 45
  ) {
    suggestedVariant = 'short';
  } else if (
    d.dayContext.dayType === 'weekend' ||
    d.dayContext.dayType === 'holiday' ||
    (isWeekend && d.dayContext.dayType !== 'college')
  ) {
    suggestedVariant = 'weekend';
  } else {
    suggestedVariant = 'full';
  }

  const activeSteps = d.morningRoutine.variants[d.morningRoutine.activeVariant] || [];
  const todayRoutineLogs = d.routineLogs.filter((l) => l.date === today);
  const completedRoutineCount = todayRoutineLogs.filter((l) => l.status === 'completed').length;

  const todayTasksDone = state.tasks.filter(
    (t) => toLocalDateKey(t.scheduledDate) === today && t.status === 'completed'
  ).length;
  const todayRuns = state.runs.filter((r) => toLocalDateKey(r.createdAt) === today).length;
  const todayGym = state.gymSessions.filter((g) => toLocalDateKey(g.createdAt) === today).length;
  const todayStudy = state.studyRecords.filter((s) => toLocalDateKey(s.date || s.createdAt) === today).length;
  const todayBooks = state.books.filter((b) => toLocalDateKey(b.updatedAt) === today).length;
  const todayProgressLogs = (state.progressLogs || []).filter((p) => p.date === today);
  const unplannedActivityCount = todayProgressLogs.filter((p) => !p.linkedTaskId).length;
  const meaningfulCompletedCount =
    todayTasksDone + todayRuns + todayGym + todayStudy + todayBooks + todayProgressLogs.length;

  const todayHabits = state.habits[today];
  const restLogged =
    d.dayContext.dayType === 'recovery' ||
    (typeof todayHabits?.sleepHours === 'number' && todayHabits.sleepHours >= 7) ||
    state.meditations.some((m) => toLocalDateKey(m.createdAt) === today);

  const appMap = new Map(d.trackedApps.map((a) => [a.id, a]));
  let harmfulMinutesToday = 0;
  let safeEntertainmentToday = 0;
  for (const log of d.appUsageLogs.filter((l) => l.date === today)) {
    const rule = appMap.get(log.appId);
    if (!rule || rule.isEntertainmentSafe || rule.category === 'manhwa') {
      safeEntertainmentToday += log.minutes;
    } else {
      harmfulMinutesToday += log.minutes;
    }
  }

  let headline = 'Flexible Focus Day';
  let suggestion = 'Pick one meaningful step that fits today’s real schedule and energy.';

  if (d.dayContext.dayType === 'recovery' || d.dayContext.energyLevel === 'low') {
    headline = 'Low-Energy / Recovery Mode';
    suggestion =
      'A short routine, 10 minutes of reading, or a calm walk counts fully today. Rest supports long-term consistency.';
  } else if (harmfulMinutesToday >= 60) {
    headline = 'Pause & Reset Intention';
    suggestion = `You logged ${harmfulMinutesToday} min of scrolling today. Try a 15-minute focus block or switch to physical reading or a short walk.`;
  } else if (meaningfulCompletedCount > 0 && completedRoutineCount === 0) {
    headline = 'Real Progress Already Logged';
    suggestion = `You already completed ${meaningfulCompletedCount} meaningful activity(s) today—even outside your morning checklist.`;
  } else if (d.dayContext.dayType === 'exam') {
    headline = 'Exam-Priority Day';
    suggestion = 'Switch to the Short morning version to preserve energy and time for focused academic blocks.';
  } else if (suggestedVariant === 'weekend') {
    headline = 'Unhurried Weekend Rhythm';
    suggestion = 'Enjoy a relaxed reading block, outdoor movement, and guilt-free personal time (including Manhwa if planned).';
  }

  return {
    suggestedVariant,
    headline,
    suggestion,
    plannedRoutineCount: activeSteps.length,
    completedRoutineCount,
    meaningfulCompletedCount,
    unplannedActivityCount,
    restLogged,
    harmfulMinutesToday,
    safeEntertainmentToday,
  };
}

export function isDisciplinePaused(discipline: DisciplineState, now = new Date()): boolean {
  if (discipline.interventionMode === 'paused') return true;
  if (discipline.pausedUntil && Date.parse(discipline.pausedUntil) > now.getTime()) return true;
  return false;
}
