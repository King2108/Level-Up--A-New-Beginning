import type { LevelUpState, StreakHistorySpan, StreakRecordMeta } from '../types/levelup';

export const STREAK_MILESTONES = [3, 7, 14, 21, 30, 50, 100, 365] as const;

export type StreakSourceKind =
  | 'task'
  | 'run'
  | 'gym'
  | 'calisthenics'
  | 'study'
  | 'gate'
  | 'reading'
  | 'meditation'
  | 'relationship'
  | 'journal'
  | 'progress'
  | 'recovery';

export interface StreakHeatmapDay {
  date: string; // YYYY-MM-DD local
  active: boolean;
  activityCount: number;
  isToday: boolean;
}

export interface StreakAnalytics {
  today: string;
  todayCompleted: boolean;
  pendingToday: boolean;
  currentStreak: number;
  calculatedBestStreak: number;
  bestStreak: number;
  totalSuccessfulDays: number;
  qualifiedDays: string[];
  weeklyActiveDays: number;
  weeklyPct: number;
  monthlyActiveDays: number;
  monthlyPct: number;
  heatmapDays: StreakHeatmapDay[];
  history: StreakHistorySpan[];
  milestonesReached: number[];
  nextMilestone: number | null;
}

const STRICT_DATE_RE = /^(\d{4})-(\d{2})-(\d{2})$/;
const MS_PER_DAY = 86400000;

function formatLocalYMD(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (m < 1 || m > 12 || d < 1 || d > 31) return false;
  const check = new Date(Date.UTC(y, m - 1, d));
  return (
    check.getUTCFullYear() === y &&
    check.getUTCMonth() === m - 1 &&
    check.getUTCDate() === d
  );
}

/**
 * Converts a YYYY-MM-DD string, ISO timestamp, or Date into a validated
 * calendar date string (YYYY-MM-DD) in the user's device local timezone.
 * Never blindly slices UTC timestamps, preventing midnight/timezone drift.
 */
export function toLocalDateKey(input: string | Date | null | undefined): string | null {
  if (!input) return null;
  if (input instanceof Date) {
    return Number.isNaN(input.getTime()) ? null : formatLocalYMD(input);
  }
  const trimmed = String(input).trim();
  if (!trimmed) return null;

  const exactMatch = STRICT_DATE_RE.exec(trimmed);
  if (exactMatch) {
    const y = Number(exactMatch[1]);
    const m = Number(exactMatch[2]);
    const d = Number(exactMatch[3]);
    return isValidCalendarDate(y, m, d) ? trimmed : null;
  }

  const parsed = new Date(trimmed);
  if (Number.isNaN(parsed.getTime())) return null;
  return formatLocalYMD(parsed);
}

/**
 * DST-safe integer day index for a validated YYYY-MM-DD key.
 */
export function dateKeyToDayNumber(dateKey: string): number {
  const match = STRICT_DATE_RE.exec(dateKey);
  if (!match) return 0;
  return Math.floor(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])) / MS_PER_DAY);
}

export function dayNumberToDateKey(dayNum: number): string {
  const d = new Date(dayNum * MS_PER_DAY);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, '0');
  const day = String(d.getUTCDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

export function addDaysToKey(dateKey: string, delta: number): string {
  return dayNumberToDateKey(dateKeyToDayNumber(dateKey) + delta);
}

/**
 * Collects genuinely qualifying activity records grouped by local calendar day.
 * Strictly excludes:
 * - Opening the app / logging in
 * - Incomplete, pending, in-progress, or missed tasks
 * - Empty progress entries or empty journals
 * - Zero-rep calisthenics logs or untouched books/topics
 * - Weekly/monthly goal completion records (prevents double-counting / retroactive fabrication)
 */
export function collectQualifyingActivityDays(state: LevelUpState): {
  dayCounts: Map<string, number>;
  daySources: Map<string, Set<StreakSourceKind>>;
  qualifiedStreakDays: Set<string>;
  dayTaskSummary: Map<string, { total: number; completed: number }>;
} {
  const dayCounts = new Map<string, number>();
  const daySources = new Map<string, Set<StreakSourceKind>>();
  const seenKeys = new Set<string>();

  const markDay = (rawDate: string | null | undefined, source: StreakSourceKind, dedupeId: string) => {
    const key = toLocalDateKey(rawDate);
    if (!key) return;
    // Prevent duplicate records or repeated identical log counting on the same day
    const uniqueRecordKey = `${key}:${source}:${dedupeId}`;
    if (seenKeys.has(uniqueRecordKey)) return;
    seenKeys.add(uniqueRecordKey);

    dayCounts.set(key, (dayCounts.get(key) || 0) + 1);
    let srcSet = daySources.get(key);
    if (!srcSet) {
      srcSet = new Set<StreakSourceKind>();
      daySources.set(key, srcSet);
    }
    srcSet.add(source);
  };

  // Track daily task completion for strict 100% daily task streak qualification
  const dayTaskSummary = new Map<string, { total: number; completed: number }>();
  for (const t of state.tasks || []) {
    const key = toLocalDateKey(t.scheduledDate);
    if (!key) continue;
    const entry = dayTaskSummary.get(key) || { total: 0, completed: 0 };
    entry.total++;
    if (t.status === 'completed') entry.completed++;
    dayTaskSummary.set(key, entry);
  }

  // A calendar day strictly qualifies for streak continuation when:
  // 1. At least 1 task was scheduled for that calendar day
  // 2. 100% of that day's scheduled tasks are completed (completed === total)
  const qualifiedStreakDays = new Set<string>();
  for (const [key, stat] of dayTaskSummary.entries()) {
    if (stat.total > 0 && stat.completed === stat.total) {
      qualifiedStreakDays.add(key);
    }
  }

  // 1. Completed tasks only (never pending/in_progress/missed)
  for (const t of state.tasks || []) {
    if (t.status === 'completed') {
      const dateKey = toLocalDateKey(t.completedAt) || toLocalDateKey(t.scheduledDate);
      markDay(dateKey, 'task', t.id);
    }
  }

  // 2. Runs / Jogs / Sprints with real recorded effort
  for (const r of state.runs || []) {
    if ((r.distanceM || 0) > 0 || (r.movingSec || 0) > 0 || (r.elapsedSec || 0) > 0) {
      markDay(r.createdAt, 'run', r.id);
    }
  }

  // 3. Gym workouts
  for (const g of state.gymSessions || []) {
    if ((g.durationSec || 0) > 0 || (g.totalVolumeKg || 0) > 0 || (g.exercises && g.exercises.length > 0)) {
      markDay(g.createdAt, 'gym', g.id);
    }
  }

  // 4. Calisthenics (push-ups, pull-ups) with at least 1 real repetition
  for (const c of state.calisthenicsLogs || []) {
    if (Array.isArray(c.sets) && c.sets.some((reps) => reps > 0)) {
      const dateKey = toLocalDateKey(c.date) || toLocalDateKey(c.createdAt);
      markDay(dateKey, 'calisthenics', c.id);
    }
  }

  // 5. Academic study sessions (BTech / GATE)
  for (const s of state.studyRecords || []) {
    if (s.completed !== false && ((s.durationMin || 0) > 0 || (s.topic && s.topic.trim().length > 0))) {
      const dateKey = toLocalDateKey(s.date) || toLocalDateKey(s.createdAt);
      markDay(dateKey, 'study', s.id);
    }
  }

  // 6. GATE mock tests & genuinely progressed topics
  for (const m of state.gateMocks || []) {
    if ((m.durationMin || 0) > 0 || m.title.trim().length > 0) {
      const dateKey = toLocalDateKey(m.date) || toLocalDateKey(m.createdAt);
      markDay(dateKey, 'gate', m.id);
    }
  }
  for (const gt of state.gateTopics || []) {
    if (
      gt.status !== 'todo' &&
      ((gt.questionsSolved || 0) > 0 || gt.status === 'revised' || gt.status === 'mastered')
    ) {
      markDay(gt.updatedAt, 'gate', gt.id);
    }
  }

  // 7. Personal reading with real progress recorded
  for (const b of state.books || []) {
    if ((b.currentPage || 0) > 0 || (b.chaptersCompleted || 0) > 0 || (b.totalMinutes || 0) > 0 || b.finished) {
      markDay(b.updatedAt, 'reading', b.id);
    }
  }

  // 8. Meditation sessions
  for (const med of state.meditations || []) {
    if ((med.durationSec || 0) > 0) {
      markDay(med.createdAt, 'meditation', med.id);
    }
  }

  // 9. Family, relationship & social logs
  for (const rel of state.relationships || []) {
    if (rel.title && rel.title.trim().length > 0) {
      const dateKey = toLocalDateKey(rel.date) || toLocalDateKey(rel.createdAt);
      markDay(dateKey, 'relationship', rel.id);
    }
  }

  // 10. Meaningful journal / hobby / skill entries
  for (const j of state.journals || []) {
    if ((j.title && j.title.trim().length > 0) || (j.content && j.content.trim().length > 0)) {
      const dateKey = toLocalDateKey(j.date) || toLocalDateKey(j.createdAt);
      markDay(dateKey, 'journal', j.id);
    }
  }

  // 11. Free-form spontaneous progress logs (must contain non-empty meaningful entry)
  for (const p of state.progressLogs || []) {
    const hasMeaning = Boolean((p.rawText && p.rawText.trim().length > 0) || (p.activityName && p.activityName.trim().length > 0));
    if (hasMeaning) {
      const dateKey = toLocalDateKey(p.date) || toLocalDateKey(p.createdAt);
      markDay(dateKey, 'progress', p.id);
    }
  }

  // 12. Explicit recorded recovery activity (never counts an empty/inactive rest day)
  for (const [dateKey, habit] of Object.entries(state.habits || {})) {
    if (habit && typeof habit.recoveryNote === 'string' && habit.recoveryNote.trim().length > 0) {
      markDay(habit.date || dateKey, 'recovery', `recovery_${dateKey}`);
    }
  }

  return { dayCounts, daySources, qualifiedStreakDays, dayTaskSummary };
}

/**
 * Computes the complete, authoritative streak analytics purely from real saved records
 * in the user's device local timezone.
 * Streak continuation strictly requires 100% completion of the day's scheduled tasks.
 */
export function computeStreakAnalytics(state: LevelUpState, now = new Date()): StreakAnalytics {
  const today = toLocalDateKey(now) || formatLocalYMD(new Date());
  const todayDayNum = dateKeyToDayNumber(today);
  const { dayCounts, qualifiedStreakDays } = collectQualifyingActivityDays(state);

  // Guard against future-dated entries inflating current streaks
  const qualifiedDays = Array.from(qualifiedStreakDays)
    .filter((d) => dateKeyToDayNumber(d) <= todayDayNum)
    .sort();
  const qualifiedSet = new Set(qualifiedDays);

  const todayCompleted = qualifiedSet.has(today);

  // Current streak: count backwards from today if done, otherwise from yesterday so
  // today remains open until local midnight without falsely marking the streak broken.
  let currentStreak = 0;
  let cursorDayNum = todayCompleted ? todayDayNum : todayDayNum - 1;
  while (qualifiedSet.has(dayNumberToDateKey(cursorDayNum))) {
    currentStreak++;
    cursorDayNum--;
  }
  const pendingToday = !todayCompleted && currentStreak > 0;

  // Build full consecutive streak history spans & best historical streak
  const history: StreakHistorySpan[] = [];
  let calculatedBestStreak = 0;
  if (qualifiedDays.length > 0) {
    let spanStart = qualifiedDays[0];
    let spanEnd = qualifiedDays[0];
    let spanLen = 1;
    let prevDayNum = dateKeyToDayNumber(qualifiedDays[0]);

    for (let i = 1; i < qualifiedDays.length; i++) {
      const curDay = qualifiedDays[i];
      const curNum = dateKeyToDayNumber(curDay);
      if (curNum === prevDayNum + 1) {
        spanEnd = curDay;
        spanLen++;
      } else {
        history.push({
          startDate: spanStart,
          endDate: spanEnd,
          length: spanLen,
          isCurrent: false,
        });
        if (spanLen > calculatedBestStreak) calculatedBestStreak = spanLen;
        spanStart = curDay;
        spanEnd = curDay;
        spanLen = 1;
      }
      prevDayNum = curNum;
    }

    const endNum = dateKeyToDayNumber(spanEnd);
    const isCurrent = currentStreak > 0 && (endNum === todayDayNum || endNum === todayDayNum - 1);
    history.push({
      startDate: spanStart,
      endDate: spanEnd,
      length: spanLen,
      isCurrent,
    });
    if (spanLen > calculatedBestStreak) calculatedBestStreak = spanLen;
  }

  // Sort history newest first
  history.sort((a, b) => b.endDate.localeCompare(a.endDate));

  // Best streak never decreases when the current streak breaks
  const persistedBest = Math.max(0, Math.floor(state.streakRecord?.bestStreak || 0));
  const bestStreak = Math.max(calculatedBestStreak, persistedBest);

  // Weekly consistency (last 7 local calendar days including today)
  let weeklyActiveDays = 0;
  for (let i = 6; i >= 0; i--) {
    if (qualifiedSet.has(dayNumberToDateKey(todayDayNum - i))) {
      weeklyActiveDays++;
    }
  }

  // Monthly consistency (last 30 local calendar days including today)
  let monthlyActiveDays = 0;
  for (let i = 29; i >= 0; i--) {
    if (qualifiedSet.has(dayNumberToDateKey(todayDayNum - i))) {
      monthlyActiveDays++;
    }
  }

  // 12-week (84-day) calendar heatmap aligned to today
  const heatmapDays: StreakHeatmapDay[] = [];
  for (let i = 83; i >= 0; i--) {
    const key = dayNumberToDateKey(todayDayNum - i);
    const activityCount = dayCounts.get(key) || 0;
    heatmapDays.push({
      date: key,
      active: activityCount > 0,
      activityCount,
      isToday: key === today,
    });
  }

  const milestonesReached = STREAK_MILESTONES.filter((m) => bestStreak >= m);
  const nextMilestone = STREAK_MILESTONES.find((m) => currentStreak < m) ?? null;

  return {
    today,
    todayCompleted,
    pendingToday,
    currentStreak,
    calculatedBestStreak,
    bestStreak,
    totalSuccessfulDays: qualifiedDays.length,
    qualifiedDays,
    weeklyActiveDays,
    weeklyPct: Math.round((weeklyActiveDays / 7) * 100),
    monthlyActiveDays,
    monthlyPct: Math.round((monthlyActiveDays / 30) * 100),
    heatmapDays,
    history,
    milestonesReached,
    nextMilestone,
  };
}

/**
 * Generates a deduplicated, sorted persistent snapshot stored on LevelUpState
 * so successful-day history and best streak sync reliably across devices.
 */
export function buildStreakRecordSnapshot(state: LevelUpState, now = new Date()): StreakRecordMeta {
  const analytics = computeStreakAnalytics(state, now);
  return {
    bestStreak: analytics.bestStreak,
    qualifiedDays: analytics.qualifiedDays,
    updatedAt: now.toISOString(),
  };
}
