import type { LevelUpState, TaskItem } from '../types/levelup';
import { addDaysToKey, computeStreakAnalytics, toLocalDateKey } from './streak';
import { todayISO } from './storage';

export interface SpecialistToolResult {
  toolId: string;
  domain: 'physical' | 'academic' | 'personal';
  title: string;
  summary: string;
  metrics: Record<string, string | number | boolean | null>;
  keyNumbers: string[];
  dataStatus: 'verified' | 'estimated' | 'insufficient_data';
  warnings: string[];
}

export interface RunningAnalysisResult extends SpecialistToolResult {
  totalKm7d: number;
  prevKm7d: number;
  weeklyChangePct: number | null;
  avgPaceMinPerKm: number | null;
}

export interface GymProgressionResult extends SpecialistToolResult {
  weeklySets: number;
  totalVolumeKg7d: number;
  prevVolumeKg7d: number;
  plateauExercises: string[];
  overloadSuggestions: { exercise: string; currentLoadKg: number; nextLoadKg: number; reason: string }[];
}

export interface StudyFeasibilityResult extends SpecialistToolResult {
  hours7d: number;
  avgDailyHours: number;
  recommendedDailyHours: number | null;
  feasible: boolean | null;
}

export interface TimetableConflictResult extends SpecialistToolResult {
  conflictCount: number;
  conflicts: { a: string; b: string; date: string; timeRange: string }[];
}

export interface PersonalConsistencyResult extends SpecialistToolResult {
  completionRatePct: number;
  completedCount: number;
  plannedCount: number;
  currentStreak: number;
  bestStreak: number;
  availableMinutesToday: number;
  availabilityStatus: 'verified' | 'estimated' | 'insufficient_data';
  occupiedMinutesToday: number;
  untimedPlannedMinutesToday: number;
  unknownDurationTaskCount: number;
  dayWindowStart: string;
  dayWindowEnd: string;
  assumptions: string[];
}

function safePositive(value: unknown): number {
  const n = typeof value === 'number' ? value : Number(value);
  return Number.isFinite(n) && n > 0 ? n : 0;
}

function getDateWindow(today: string, daysBack: number, endOffsetDays = 0): { min: string; max: string } {
  const max = addDaysToKey(today, -endOffsetDays);
  const min = addDaysToKey(today, -(endOffsetDays + daysBack - 1));
  return { min, max };
}

function inWindow(dateKey: string | null, win: { min: string; max: string }): boolean {
  return Boolean(dateKey) && (dateKey as string) >= win.min && (dateKey as string) <= win.max;
}

function parseTimeToMin(timeStr?: string): number | null {
  if (!timeStr || typeof timeStr !== 'string') return null;
  const m = timeStr.match(/^(\d{1,2}):(\d{2})$/);
  if (!m) return null;
  const hh = Number(m[1]);
  const mm = Number(m[2]);
  if (hh < 0 || hh > 23 || mm < 0 || mm > 59) return null;
  return hh * 60 + mm;
}

// ============================================================================
// PHYSICAL INTELLIGENCE TOOLS
// ============================================================================

export function calculateRunningAnalysis(
  state: Pick<LevelUpState, 'runs' | 'settings'>,
  referenceDateKey?: string
): RunningAnalysisResult {
  const today = referenceDateKey || todayISO();
  const last7 = getDateWindow(today, 7, 0);
  const prev7 = getDateWindow(today, 7, 7);
  const runs = Array.isArray(state.runs) ? state.runs : [];
  const unit = state.settings?.distanceUnit === 'mi' ? 'mi' : 'km';

  const recentRuns = runs.filter((r) => inWindow(toLocalDateKey(r.createdAt), last7));
  const priorRuns = runs.filter((r) => inWindow(toLocalDateKey(r.createdAt), prev7));

  const totalKm7d = Number(
    (recentRuns.reduce((s, r) => s + safePositive(r.distanceM), 0) / 1000).toFixed(2)
  );
  const prevKm7d = Number(
    (priorRuns.reduce((s, r) => s + safePositive(r.distanceM), 0) / 1000).toFixed(2)
  );
  const totalMin7d = recentRuns.reduce((s, r) => s + safePositive(r.movingSec || r.elapsedSec), 0) / 60;

  const weeklyChangePct =
    prevKm7d >= 1 ? Number((((totalKm7d - prevKm7d) / prevKm7d) * 100).toFixed(1)) : null;
  const avgPaceMinPerKm =
    totalKm7d >= 0.2 && totalMin7d > 0 ? Number((totalMin7d / totalKm7d).toFixed(2)) : null;

  const warnings: string[] = [];
  if (weeklyChangePct !== null && weeklyChangePct > 15) {
    warnings.push(
      `Weekly running distance rose ${weeklyChangePct}% (>10% safe adaptation guideline). Keep easy runs conversational or add a recovery day.`
    );
  }
  const hardCount = recentRuns.filter(
    (r) => r.runType === 'sprint' || r.runType === 'interval' || r.runType === 'tempo'
  ).length;
  if (hardCount >= 3) {
    warnings.push(`${hardCount} hard speed/tempo runs logged in 7d. Leave >=48h between hard lower-body sessions.`);
  }

  const displayDist = unit === 'mi' ? (totalKm7d * 0.621371).toFixed(2) : totalKm7d.toFixed(2);
  const paceStr = avgPaceMinPerKm
    ? `${Math.floor(avgPaceMinPerKm)}:${String(Math.round((avgPaceMinPerKm % 1) * 60)).padStart(2, '0')} min/km`
    : 'N/A';

  return {
    toolId: 'running_analysis',
    domain: 'physical',
    title: 'Running Workload & Pace Analysis',
    summary:
      recentRuns.length === 0
        ? 'No runs logged in the last 7 days.'
        : `${recentRuns.length} run(s) totaling ${displayDist} ${unit} in the last 7 days (avg pace ${paceStr}${
            weeklyChangePct !== null ? `, ${weeklyChangePct >= 0 ? '+' : ''}${weeklyChangePct}% vs prior 7d` : ''
          }).`,
    metrics: {
      runs7d: recentRuns.length,
      totalKm7d,
      prevKm7d,
      weeklyChangePct,
      avgPaceMinPerKm,
    },
    keyNumbers: [
      totalKm7d.toFixed(2),
      displayDist,
      ...(weeklyChangePct !== null ? [String(weeklyChangePct)] : []),
    ],
    dataStatus: recentRuns.length > 0 ? 'verified' : 'insufficient_data',
    warnings,
    totalKm7d,
    prevKm7d,
    weeklyChangePct,
    avgPaceMinPerKm,
  };
}

export function calculateGymProgressionAndPlateaus(
  state: Pick<LevelUpState, 'gymSessions'>,
  referenceDateKey?: string
): GymProgressionResult {
  const today = referenceDateKey || todayISO();
  const last7 = getDateWindow(today, 7, 0);
  const prev7 = getDateWindow(today, 7, 7);
  const sessions = Array.isArray(state.gymSessions) ? state.gymSessions : [];

  let weeklySets = 0;
  let totalVolumeKg7d = 0;
  let prevVolumeKg7d = 0;

  const exerciseHistory = new Map<string, { date: string; topWeight: number; reps: number }[]>();
  const sortedSessions = [...sessions].sort((a, b) => a.createdAt.localeCompare(b.createdAt));

  for (const session of sortedSessions) {
    const sDate = session.scheduledDate || toLocalDateKey(session.createdAt) || '';
    let computedVol = 0;
    for (const ex of session.exercises || []) {
      let bestSetWeight = 0;
      let bestSetReps = 0;
      for (const set of ex.sets || []) {
        const w = safePositive(set.weightKg);
        const r = safePositive(set.reps);
        if (r > 0) {
          computedVol += w * r;
          if (inWindow(sDate, last7) && set.completed !== false) {
            weeklySets++;
          }
          if (w > bestSetWeight || (w === bestSetWeight && r > bestSetReps)) {
            bestSetWeight = w;
            bestSetReps = r;
          }
        }
      }
      if (bestSetWeight > 0 && bestSetReps > 0) {
        const key = ex.name.trim();
        const arr = exerciseHistory.get(key) || [];
        arr.push({ date: sDate, topWeight: bestSetWeight, reps: bestSetReps });
        exerciseHistory.set(key, arr);
      }
    }
    const sessionVol = safePositive(session.totalVolumeKg) || computedVol;
    if (inWindow(sDate, last7)) totalVolumeKg7d += sessionVol;
    if (inWindow(sDate, prev7)) prevVolumeKg7d += sessionVol;
  }

  const plateauExercises: string[] = [];
  const overloadSuggestions: GymProgressionResult['overloadSuggestions'] = [];

  for (const [exercise, entries] of exerciseHistory.entries()) {
    if (entries.length < 3) continue;
    const recent3 = entries.slice(-3);
    const e1 = recent3[0];
    const e2 = recent3[1];
    const e3 = recent3[2];
    const maxW = Math.max(e1.topWeight, e2.topWeight, e3.topWeight);
    const minW = Math.min(e1.topWeight, e2.topWeight, e3.topWeight);
    if (maxW === minW && e3.reps <= e1.reps) {
      plateauExercises.push(exercise);
    } else if (e3.reps >= 12 && e3.topWeight >= 2.5) {
      const increment = e3.topWeight >= 40 ? 2.5 : 1.25;
      overloadSuggestions.push({
        exercise,
        currentLoadKg: e3.topWeight,
        nextLoadKg: Number((e3.topWeight + increment).toFixed(2)),
        reason: `Hit ${e3.reps} reps at ${e3.topWeight} kg with clean form progression.`,
      });
    }
  }

  const warnings: string[] = [];
  if (prevVolumeKg7d >= 500 && totalVolumeKg7d > prevVolumeKg7d * 1.25) {
    warnings.push('Weekly gym volume jumped >25% over last week. Monitor fatigue and recovery before adding more sets.');
  }
  if (plateauExercises.length > 0) {
    warnings.push(`Potential plateau on: ${plateauExercises.slice(0, 3).join(', ')}. Consider a micro-deload or rep-range shift.`);
  }

  totalVolumeKg7d = Math.round(totalVolumeKg7d);
  prevVolumeKg7d = Math.round(prevVolumeKg7d);

  return {
    toolId: 'gym_progression',
    domain: 'physical',
    title: 'Gym Volume, Progression & Plateau Check',
    summary:
      weeklySets === 0 && totalVolumeKg7d === 0
        ? 'No weighted gym sets logged in the last 7 days.'
        : `${weeklySets} logged set(s) and ${totalVolumeKg7d} kg volume in the last 7 days${
            plateauExercises.length ? `; plateaus detected on ${plateauExercises.slice(0, 2).join(', ')}` : ''
          }.`,
    metrics: {
      weeklySets,
      totalVolumeKg7d,
      prevVolumeKg7d,
      plateauCount: plateauExercises.length,
    },
    keyNumbers: [String(weeklySets), String(totalVolumeKg7d)],
    dataStatus: sessions.length > 0 ? 'verified' : 'insufficient_data',
    warnings,
    weeklySets,
    totalVolumeKg7d,
    prevVolumeKg7d,
    plateauExercises,
    overloadSuggestions: overloadSuggestions.slice(0, 4),
  };
}

export function calculateRecoveryRecommendation(
  state: Pick<LevelUpState, 'habits' | 'runs' | 'gymSessions'> & Partial<Pick<LevelUpState, 'settings'>>,
  referenceDateKey?: string,
  permissions?: { shareFitness?: boolean; shareWellbeing?: boolean }
): SpecialistToolResult {
  const shareFitness = permissions?.shareFitness ?? (state.settings?.aiShareFitness === true);
  const shareWellbeing = permissions?.shareWellbeing ?? (state.settings?.aiShareWellbeing === true);

  if (!shareFitness && !shareWellbeing) {
    return {
      toolId: 'recovery_check',
      domain: 'physical',
      title: 'Recovery-Aware Training Check',
      summary: 'Neither wellbeing nor fitness data is authorized for recovery calculations.',
      metrics: { avgSleepHours: null, avgWaterGlasses: null, runs7d: null, gymSessions7d: null },
      keyNumbers: [],
      dataStatus: 'insufficient_data',
      warnings: [],
    };
  }

  const today = referenceDateKey || todayISO();
  const last3 = getDateWindow(today, 3, 0);
  const last7 = getDateWindow(today, 7, 0);

  // Wellbeing records ONLY accessed if shareWellbeing === true
  let avgSleep: number | null = null;
  let avgWater: number | null = null;
  if (shareWellbeing) {
    const habitEntries = Object.values(state.habits || {}).filter((h) => inWindow(h.date, last3));
    const sleepVals = habitEntries.map((h) => safePositive(h.sleepHours)).filter((v) => v > 0);
    avgSleep =
      sleepVals.length > 0
        ? Number((sleepVals.reduce((s, v) => s + v, 0) / sleepVals.length).toFixed(1))
        : null;
    const waterVals = habitEntries.map((h) => safePositive(h.waterGlasses)).filter((v) => v > 0);
    avgWater =
      waterVals.length > 0
        ? Number((waterVals.reduce((s, v) => s + v, 0) / waterVals.length).toFixed(1))
        : null;
  }

  // Fitness workload ONLY accessed if shareFitness === true
  let recentRunsCount: number | null = null;
  let hardRuns7d: number | null = null;
  let gymSessions7d: number | null = null;
  if (shareFitness) {
    const recentRuns = (state.runs || []).filter((r) => inWindow(toLocalDateKey(r.createdAt), last7));
    recentRunsCount = recentRuns.length;
    hardRuns7d = recentRuns.filter(
      (r) => r.runType === 'sprint' || r.runType === 'interval' || r.runType === 'tempo'
    ).length;
    gymSessions7d = (state.gymSessions || []).filter((g) => inWindow(toLocalDateKey(g.createdAt), last7)).length;
  }

  const warnings: string[] = [];
  const summaryParts: string[] = [];
  let dataStatus: SpecialistToolResult['dataStatus'] = 'insufficient_data';

  if (shareWellbeing) {
    if (avgSleep !== null) {
      dataStatus = 'verified';
      if (avgSleep < 6) {
        warnings.push(
          `Low recent sleep (${avgSleep} h average). Prioritize gentle rest and earlier bedtime today.`
        );
        summaryParts.push(`Avg sleep ${avgSleep} h: favor lighter loads or active recovery rather than peak strain.`);
      } else if (avgSleep < 7) {
        summaryParts.push(`Avg sleep ${avgSleep} h: keep planned work steady and avoid unnecessary extra strain.`);
      } else {
        summaryParts.push(`Avg sleep ${avgSleep} h: sleep recovery looks solid.`);
      }
    } else if (avgWater !== null) {
      dataStatus = 'verified';
      summaryParts.push('No recent sleep logs yet; check energy and soreness.');
    } else {
      summaryParts.push('No recent sleep or hydration logs in the last 3 days.');
    }
    if (avgWater !== null) {
      summaryParts.push(`Avg water: ${avgWater} glasses/day.`);
    }
  }

  if (shareFitness) {
    const totalFit = (recentRunsCount || 0) + (gymSessions7d || 0);
    if (totalFit > 0) {
      dataStatus = 'verified';
    }
    if ((hardRuns7d || 0) >= 3) {
      warnings.push(`${hardRuns7d} hard speed/tempo runs in 7d — space intense lower-body days >=48h apart.`);
    }
    summaryParts.push(
      `7d training load (authorized): ${recentRunsCount} run(s), ${gymSessions7d} gym session(s).`
    );
    if (!shareWellbeing) {
      summaryParts.push('Wellbeing/sleep sharing is disabled — check physical soreness and energy manually before max-effort sets.');
    }
  }

  return {
    toolId: 'recovery_check',
    domain: 'physical',
    title: 'Recovery-Aware Check',
    summary: summaryParts.join(' '),
    metrics: {
      avgSleepHours: avgSleep,
      avgWaterGlasses: avgWater,
      runs7d: recentRunsCount,
      gymSessions7d,
    },
    keyNumbers: [
      ...(avgSleep !== null ? [String(avgSleep)] : []),
      ...(avgWater !== null ? [String(avgWater)] : []),
      ...(gymSessions7d !== null ? [String(gymSessions7d)] : []),
    ],
    dataStatus,
    warnings,
  };
}

// ============================================================================
// ACADEMIC INTELLIGENCE TOOLS
// ============================================================================

export function calculateStudyFeasibility(
  state: Pick<LevelUpState, 'studyRecords' | 'gateTopics' | 'gateMocks'>,
  options?: { targetHoursRemaining?: number; daysRemaining?: number },
  referenceDateKey?: string
): StudyFeasibilityResult {
  const today = referenceDateKey || todayISO();
  const last7 = getDateWindow(today, 7, 0);
  const studyMin = (state.studyRecords || [])
    .filter((r) => inWindow(toLocalDateKey(r.date || r.createdAt), last7))
    .reduce((s, r) => s + safePositive(r.durationMin), 0);

  const hours7d = Number((studyMin / 60).toFixed(2));
  const avgDailyHours = Number((hours7d / 7).toFixed(2));
  const masteredTopics = (state.gateTopics || []).filter(
    (t) => t.status === 'mastered' || t.status === 'revised'
  ).length;

  let recommendedDailyHours: number | null = null;
  let feasible: boolean | null = null;
  const warnings: string[] = [];

  if (options?.targetHoursRemaining && options?.daysRemaining && options.daysRemaining > 0) {
    recommendedDailyHours = Number((options.targetHoursRemaining / options.daysRemaining).toFixed(2));
    feasible = recommendedDailyHours <= Math.max(avgDailyHours * 1.5, 4);
    if (recommendedDailyHours > 8) {
      warnings.push(`Target requires ${recommendedDailyHours} h/day, exceeding a sustainable daily deep-study load.`);
    }
  }

  const gateNote =
    (state.gateTopics || []).length > 0
      ? ` GATE coverage: ${masteredTopics}/${state.gateTopics.length} topics revised/mastered.`
      : '';

  return {
    toolId: 'study_feasibility',
    domain: 'academic',
    title: 'Academic Study Time & Feasibility',
    summary:
      hours7d === 0
        ? `No BTech study sessions logged in the last 7 days.${gateNote}`
        : `${hours7d} h BTech study logged in the last 7 days (avg ${avgDailyHours} h/day)${
            recommendedDailyHours !== null ? `; target pace ${recommendedDailyHours} h/day (${feasible ? 'feasible' : 'aggressive'})` : ''
          }.${gateNote}`,
    metrics: { hours7d, avgDailyHours, recommendedDailyHours, feasible, masteredTopics },
    keyNumbers: [
      String(hours7d),
      String(avgDailyHours),
      ...(recommendedDailyHours !== null ? [String(recommendedDailyHours)] : []),
    ],
    dataStatus: hours7d > 0 || (state.gateTopics || []).length > 0 ? 'verified' : 'insufficient_data',
    warnings,
    hours7d,
    avgDailyHours,
    recommendedDailyHours,
    feasible,
  };
}

export function generateSpacedRevisionSchedule(startDateStr: string, topicCount = 1): {
  intervalsDays: number[];
  dates: string[];
  summary: string;
} {
  const intervalsDays = [1, 3, 7, 21, 45];
  const base = /^\d{4}-\d{2}-\d{2}$/.test(startDateStr) ? startDateStr : todayISO();
  const dates = intervalsDays.map((d) => addDaysToKey(base, d));
  return {
    intervalsDays,
    dates,
    summary: `Expanding revision schedule for ${Math.max(1, topicCount)} topic(s) starting ${base}: ${dates.join(' -> ')}.`,
  };
}

export function detectTimetableConflicts(
  tasks: Pick<TaskItem, 'id' | 'title' | 'scheduledDate' | 'scheduledTime' | 'targetMinutes' | 'status'>[],
  targetDate?: string
): TimetableConflictResult {
  const scoped = tasks.filter(
    (t) =>
      t.status !== 'completed' &&
      (!targetDate || toLocalDateKey(t.scheduledDate) === targetDate) &&
      Boolean(t.scheduledTime)
  );
  const conflicts: TimetableConflictResult['conflicts'] = [];
  const byDate = new Map<string, typeof scoped>();

  for (const t of scoped) {
    const dk = toLocalDateKey(t.scheduledDate);
    if (!dk) continue;
    const arr = byDate.get(dk) || [];
    arr.push(t);
    byDate.set(dk, arr);
  }

  for (const [date, list] of byDate.entries()) {
    const intervals = list
      .map((t) => {
        const start = parseTimeToMin(t.scheduledTime);
        if (start === null) return null;
        const dur = safePositive(t.targetMinutes) || 45;
        return { title: t.title, start, end: start + dur };
      })
      .filter((x): x is { title: string; start: number; end: number } => Boolean(x))
      .sort((a, b) => a.start - b.start);

    for (let i = 0; i < intervals.length; i++) {
      for (let j = i + 1; j < intervals.length; j++) {
        if (intervals[j].start < intervals[i].end) {
          const ovStart = Math.max(intervals[i].start, intervals[j].start);
          const ovEnd = Math.min(intervals[i].end, intervals[j].end);
          const fmt = (m: number) =>
            `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`;
          conflicts.push({
            a: intervals[i].title,
            b: intervals[j].title,
            date,
            timeRange: `${fmt(ovStart)}-${fmt(ovEnd)}`,
          });
        } else {
          break;
        }
      }
    }
  }

  return {
    toolId: 'timetable_conflicts',
    domain: 'academic',
    title: 'Schedule & Timetable Conflict Check',
    summary:
      conflicts.length === 0
        ? 'No overlapping scheduled blocks detected.'
        : `${conflicts.length} schedule overlap(s) detected: ${conflicts
            .slice(0, 2)
            .map((c) => `${c.a} <-> ${c.b} (${c.date} ${c.timeRange})`)
            .join('; ')}.`,
    metrics: { conflictCount: conflicts.length },
    keyNumbers: [String(conflicts.length)],
    dataStatus: 'verified',
    warnings: conflicts.length > 0 ? ['Resolve overlapping blocks or shift one to an open window.'] : [],
    conflictCount: conflicts.length,
    conflicts: conflicts.slice(0, 6),
  };
}

// ============================================================================
// PERSONAL DEVELOPMENT & CONSISTENCY TOOLS
// ============================================================================

function taskRecursOnDate(task: TaskItem, dateKey: string): boolean {
  const baseDate = toLocalDateKey(task.scheduledDate);
  if (!baseDate) return false;
  if (baseDate === dateKey) return true;
  if (!task.recurrence || task.recurrence === 'none' || baseDate > dateKey) return false;
  const [y, m, d] = dateKey.split('-').map(Number);
  const dow = new Date(y, m - 1, d, 12, 0, 0).getDay();
  if (task.recurrence === 'daily') return true;
  if (task.recurrence === 'weekdays') return dow >= 1 && dow <= 5;
  if (task.recurrence === 'weekly') {
    if (Array.isArray(task.daysOfWeek) && task.daysOfWeek.length > 0) {
      return task.daysOfWeek.includes(dow);
    }
    const [by, bm, bd] = baseDate.split('-').map(Number);
    return new Date(by, bm - 1, bd, 12, 0, 0).getDay() === dow;
  }
  return false;
}

function fmtMinHHMM(totalMin: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(totalMin)));
  return `${String(Math.floor(clamped / 60)).padStart(2, '0')}:${String(clamped % 60).padStart(2, '0')}`;
}

export function calculatePersonalConsistency(
  state: LevelUpState,
  referenceDateKey?: string,
  options?: {
    currentTimeMin?: number;
    shareSchedule?: boolean;
    shareDiscipline?: boolean;
  }
): PersonalConsistencyResult {
  const today = referenceDateKey || todayISO();
  const prevDay = addDaysToKey(today, -1);
  const shareSchedule = options?.shareSchedule ?? (state.settings?.aiShareSchedule === true);
  const shareDiscipline = options?.shareDiscipline ?? (state.settings?.aiShareDiscipline === true);

  let currentStreak = 0;
  let bestStreak = 0;
  if (shareDiscipline) {
    try {
      const streak = computeStreakAnalytics(state);
      currentStreak = streak.currentStreak;
      bestStreak = streak.bestStreak;
    } catch {
      // ignore
    }
  }

  const prefs = state.autoPlanPrefs;
  const hasConfiguredWindow = Boolean(prefs?.dayStartTime && prefs?.dayEndTime);
  const rawStart = parseTimeToMin(prefs?.dayStartTime) ?? 7 * 60;
  const rawEnd = parseTimeToMin(prefs?.dayEndTime) ?? 22 * 60;
  const windowStartMin = rawEnd > rawStart + 60 ? rawStart : 7 * 60;
  const windowEndMin = rawEnd > rawStart + 60 ? rawEnd : 22 * 60;

  // Clip remaining window by current local time only when evaluating today's live day (or explicit currentTimeMin)
  let effectiveStartMin = windowStartMin;
  const assumptions: string[] = [];
  if (!hasConfiguredWindow) {
    assumptions.push('Using default 07:00–22:00 active window because custom day bounds are not configured.');
  }
  if (typeof options?.currentTimeMin === 'number' && Number.isFinite(options.currentTimeMin)) {
    effectiveStartMin = Math.max(windowStartMin, Math.min(windowEndMin, Math.round(options.currentTimeMin)));
  } else if (!referenceDateKey || referenceDateKey === todayISO()) {
    const now = new Date();
    const nowMin = now.getHours() * 60 + now.getMinutes();
    if (nowMin > windowStartMin) {
      effectiveStartMin = Math.min(windowEndMin, nowMin);
    }
  }

  if (!shareSchedule) {
    return {
      toolId: 'personal_consistency',
      domain: 'personal',
      title: 'Consistency, Completion & Available Time',
      summary: shareDiscipline
        ? `Schedule sharing is disabled. Streak: ${currentStreak}d (best ${bestStreak}d).`
        : 'Schedule and discipline sharing are disabled.',
      metrics: {
        completionRatePct: 0,
        completedCount: 0,
        plannedCount: 0,
        currentStreak,
        bestStreak,
        availableMinutesToday: 0,
        availabilityStatus: 'insufficient_data',
      },
      keyNumbers: shareDiscipline ? [String(currentStreak), String(bestStreak)] : [],
      dataStatus: shareDiscipline ? 'verified' : 'insufficient_data',
      warnings: [],
      completionRatePct: 0,
      completedCount: 0,
      plannedCount: 0,
      currentStreak,
      bestStreak,
      availableMinutesToday: 0,
      availabilityStatus: 'insufficient_data',
      occupiedMinutesToday: 0,
      untimedPlannedMinutesToday: 0,
      unknownDurationTaskCount: 0,
      dayWindowStart: fmtMinHHMM(windowStartMin),
      dayWindowEnd: fmtMinHHMM(windowEndMin),
      assumptions: ['Schedule sharing is disabled by user privacy settings.'],
    };
  }

  const allTasks = Array.isArray(state.tasks) ? state.tasks : [];
  const todayTasks = allTasks.filter((t) => taskRecursOnDate(t, today));
  const completedCount = todayTasks.filter((t) => t.status === 'completed').length;
  const plannedCount = todayTasks.length;
  const completionRatePct = plannedCount > 0 ? Math.round((completedCount / plannedCount) * 100) : 0;

  // Merge non-completed, non-missed active intervals inside [effectiveStartMin, windowEndMin]
  const intervals: Array<{ start: number; end: number }> = [];
  let untimedPlannedMinutesToday = 0;
  let unknownDurationTaskCount = 0;

  for (const t of todayTasks) {
    if (t.status === 'completed' || t.status === 'missed') continue;
    const dur = safePositive(t.targetMinutes);
    const startMin = parseTimeToMin(t.scheduledTime);

    if (startMin !== null) {
      if (dur <= 0) {
        unknownDurationTaskCount++;
        continue;
      }
      const clampedStart = Math.max(effectiveStartMin, startMin);
      const clampedEnd = Math.min(windowEndMin, startMin + dur);
      if (clampedEnd > clampedStart) {
        intervals.push({ start: clampedStart, end: clampedEnd });
      }
    } else {
      if (dur > 0) {
        untimedPlannedMinutesToday += dur;
      } else {
        unknownDurationTaskCount++;
      }
    }
  }

  // Carry over overnight portions of pending timed tasks started yesterday that cross midnight into today
  for (const prevTask of allTasks) {
    if (prevTask.status === 'completed' || prevTask.status === 'missed') continue;
    if (!taskRecursOnDate(prevTask, prevDay)) continue;
    const startMin = parseTimeToMin(prevTask.scheduledTime);
    const dur = safePositive(prevTask.targetMinutes);
    if (startMin === null || dur <= 0) continue;
    if (startMin + dur > 1440) {
      const spillEnd = startMin + dur - 1440;
      const clampedStart = Math.max(effectiveStartMin, 0);
      const clampedEnd = Math.min(windowEndMin, spillEnd);
      if (clampedEnd > clampedStart) {
        intervals.push({ start: clampedStart, end: clampedEnd });
      }
    }
  }

  intervals.sort((a, b) => a.start - b.start || a.end - b.end);
  const merged: Array<{ start: number; end: number }> = [];
  for (const iv of intervals) {
    const last = merged[merged.length - 1];
    if (!last || iv.start > last.end) {
      merged.push({ ...iv });
    } else {
      last.end = Math.max(last.end, iv.end);
    }
  }

  const occupiedMinutesToday = merged.reduce((sum, iv) => sum + (iv.end - iv.start), 0);
  const totalWindowRemaining = Math.max(0, windowEndMin - effectiveStartMin);
  const unblockedMinutes = Math.max(0, totalWindowRemaining - occupiedMinutesToday);
  const availableMinutesToday = Math.max(0, unblockedMinutes - untimedPlannedMinutesToday);

  if (unknownDurationTaskCount > 0) {
    assumptions.push(
      `${unknownDurationTaskCount} pending task(s) have no duration recorded and could not be subtracted from remaining capacity.`
    );
  }
  if (untimedPlannedMinutesToday > 0) {
    assumptions.push(
      `${untimedPlannedMinutesToday} min of unscheduled-time pending tasks were subtracted as flexible workload.`
    );
  }

  let availabilityStatus: PersonalConsistencyResult['availabilityStatus'];
  if (!hasConfiguredWindow && plannedCount === 0) {
    availabilityStatus = 'insufficient_data';
  } else if (!hasConfiguredWindow || unknownDurationTaskCount > 0 || untimedPlannedMinutesToday > 0) {
    availabilityStatus = 'estimated';
  } else {
    availabilityStatus = 'verified';
  }

  const warnings: string[] = [];
  if (unknownDurationTaskCount > 0) {
    warnings.push(`${unknownDurationTaskCount} pending task(s) lack a duration, so open capacity is an upper bound.`);
  }

  const streakSuffix = shareDiscipline ? ` Streak: ${currentStreak}d (best ${bestStreak}d).` : '';
  const summary =
    plannedCount === 0
      ? `No tasks scheduled for ${today}. Open window ${fmtMinHHMM(effectiveStartMin)}–${fmtMinHHMM(windowEndMin)} (~${(
          availableMinutesToday / 60
        ).toFixed(1)} h remaining, ${availabilityStatus}).${streakSuffix}`
      : `Today: ${completedCount}/${plannedCount} tasks done (${completionRatePct}%). Real open capacity (${fmtMinHHMM(effectiveStartMin)}–${fmtMinHHMM(windowEndMin)}): ~${(
          availableMinutesToday / 60
        ).toFixed(1)} h [${availabilityStatus}, ${occupiedMinutesToday} min occupied].${streakSuffix}`;

  return {
    toolId: 'personal_consistency',
    domain: 'personal',
    title: 'Consistency, Completion & Available Time',
    summary,
    metrics: {
      completionRatePct,
      completedCount,
      plannedCount,
      currentStreak: shareDiscipline ? currentStreak : null,
      bestStreak: shareDiscipline ? bestStreak : null,
      availableMinutesToday,
      occupiedMinutesToday,
      untimedPlannedMinutesToday,
      unknownDurationTaskCount,
      availabilityStatus,
    },
    keyNumbers: [
      String(completionRatePct),
      String(completedCount),
      String(availableMinutesToday),
      ...(shareDiscipline ? [String(currentStreak)] : []),
    ],
    dataStatus: availabilityStatus,
    warnings,
    completionRatePct,
    completedCount,
    plannedCount,
    currentStreak,
    bestStreak,
    availableMinutesToday,
    availabilityStatus,
    occupiedMinutesToday,
    untimedPlannedMinutesToday,
    unknownDurationTaskCount,
    dayWindowStart: fmtMinHHMM(windowStartMin),
    dayWindowEnd: fmtMinHHMM(windowEndMin),
    assumptions,
  };
}

export function calculateReadingSummary(
  state: Pick<LevelUpState, 'books'>
): SpecialistToolResult {
  const books = Array.isArray(state.books) ? state.books : [];
  const active = books.filter((b) => !b.finished && (b.currentPage > 0 || b.chaptersCompleted > 0)).length;
  const finished = books.filter((b) => b.finished).length;
  return {
    toolId: 'reading_summary',
    domain: 'personal',
    title: 'Personal Reading Progress',
    summary:
      books.length === 0
        ? 'No personal books logged yet.'
        : `${books.length} book(s) tracked: ${active} currently reading, ${finished} finished.`,
    metrics: { totalBooks: books.length, activeBooks: active, finishedBooks: finished },
    keyNumbers: [String(books.length), String(finished)],
    dataStatus: books.length > 0 ? 'verified' : 'insufficient_data',
    warnings: [],
  };
}

/**
 * Automatically selects and executes relevant deterministic specialist tools strictly
 * respecting the user's independent AI data-sharing permissions.
 */
export function runRelevantSpecialistTools(
  query: string,
  state: LevelUpState,
  permissions?: {
    shareFitness?: boolean;
    shareStudy?: boolean;
    shareReading?: boolean;
    shareSchedule?: boolean;
    shareDiscipline?: boolean;
    shareWellbeing?: boolean;
  }
): SpecialistToolResult[] {
  const lower = query.toLowerCase();
  const results: SpecialistToolResult[] = [];

  const shareFitness = permissions?.shareFitness ?? (state.settings.aiShareFitness === true);
  const shareStudy = permissions?.shareStudy ?? (state.settings.aiShareStudy === true);
  const shareReading = permissions?.shareReading ?? (state.settings.aiShareReading === true);
  const shareSchedule = permissions?.shareSchedule ?? (state.settings.aiShareSchedule === true);
  const shareDiscipline = permissions?.shareDiscipline ?? (state.settings.aiShareDiscipline === true);
  const shareWellbeing = permissions?.shareWellbeing ?? (state.settings.aiShareWellbeing === true);

  if (shareFitness && /\b(run|running|jog|sprint|pace|km|miles?|distance|cardio|endurance|10%)\b/.test(lower)) {
    results.push(calculateRunningAnalysis(state));
  }
  if (
    shareFitness &&
    /\b(gym|workout|lift|volume|sets|reps|overload|plateau|strength|bench|squat|deadlift|progress)\b/.test(lower)
  ) {
    results.push(calculateGymProgressionAndPlateaus(state));
  }
  if (
    (shareFitness || shareWellbeing) &&
    /\b(recover|recovery|tired|fatigue|sore|sleep|deload|rest day|water|hydrat)\b/.test(lower)
  ) {
    results.push(calculateRecoveryRecommendation(state, undefined, { shareFitness, shareWellbeing }));
  }
  if (shareStudy && /\b(study|gate|btech|syllabus|hours|exam|revision|feasible|prep|mock|academic)\b/.test(lower)) {
    results.push(calculateStudyFeasibility(state));
  }
  if (shareReading && /\b(read|reading|book|books|chapter|pages?|novel|non[- ]?fiction)\b/.test(lower)) {
    results.push(calculateReadingSummary(state));
  }
  if (shareSchedule && /\b(conflict|overlap|clash|timetable|schedule|today|free time|available|capacity|plan my day)\b/.test(lower)) {
    results.push(detectTimetableConflicts(state.tasks, todayISO()));
  }
  if (
    (shareSchedule || shareDiscipline) &&
    /\b(streak|consistency|progress|completion|trend|how am i doing|summary|goals?|free time|available|capacity|schedule|plan my day)\b/.test(lower)
  ) {
    results.push(calculatePersonalConsistency(state, undefined, { shareSchedule, shareDiscipline }));
  }

  return results;
}

export function formatSpecialistToolsForPrompt(tools: SpecialistToolResult[], maxChars = 1200): string {
  if (tools.length === 0) return '';
  const blocks: string[] = [];
  let used = 0;
  for (const t of tools) {
    const warn = t.warnings.length > 0 ? ` Warnings: ${t.warnings.join(' | ')}` : '';
    const line = `[Tool:${t.toolId} | status=${t.dataStatus}] ${t.title}: ${t.summary}${warn}`;
    if (blocks.length > 0 && used + line.length > maxChars) break;
    blocks.push(line.slice(0, maxChars));
    used += line.length + 1;
  }
  return blocks.join('\n');
}
