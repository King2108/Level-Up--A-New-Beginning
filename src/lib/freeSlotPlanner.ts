import type {
  AutoPlanPreferences,
  ExamDeadline,
  TaskCategory,
  TaskItem,
} from '../types/levelup';
import { CATEGORY_META } from '../types/levelup';
import { toLocalDateKey } from './streak';
import { normalizeTimeHHMM, timeToMinutes } from './timetableImport';
import { computeExamPace } from './examDeadlines';

export interface TimeWindow {
  startMin: number;
  endMin: number;
  startTime: string;
  endTime: string;
  durationMin: number;
}

export interface PlannedBlockSuggestion {
  id: string;
  title: string;
  category: TaskCategory;
  startTime: string;
  endTime: string;
  durationMin: number;
  reason: string;
  examId?: string;
}

export const DEFAULT_AUTO_PLAN_PREFS: AutoPlanPreferences = {
  dayStartTime: '07:00',
  dayEndTime: '22:00',
  bufferMin: 10,
  includeGate: true,
  includeBtech: true,
  includeWorkout: true,
  includeReading: true,
  updatedAt: new Date(0).toISOString(),
};

export function normalizeAutoPlanPrefs(raw: unknown): AutoPlanPreferences {
  if (!raw || typeof raw !== 'object') {
    return { ...DEFAULT_AUTO_PLAN_PREFS, updatedAt: new Date().toISOString() };
  }
  const r = raw as Partial<AutoPlanPreferences>;
  const start = normalizeTimeHHMM(r.dayStartTime) || DEFAULT_AUTO_PLAN_PREFS.dayStartTime;
  const end = normalizeTimeHHMM(r.dayEndTime) || DEFAULT_AUTO_PLAN_PREFS.dayEndTime;
  const startMin = timeToMinutes(start) ?? 420;
  const endMin = timeToMinutes(end) ?? 1320;
  const safeEnd = endMin > startMin + 60 ? end : '22:00';
  const rawBuffer = Number(r.bufferMin);

  return {
    dayStartTime: endMin > startMin + 60 ? start : '07:00',
    dayEndTime: safeEnd,
    bufferMin: Number.isFinite(rawBuffer) ? Math.max(0, Math.min(30, Math.round(rawBuffer))) : 10,
    includeGate: r.includeGate !== false,
    includeBtech: r.includeBtech !== false,
    includeWorkout: r.includeWorkout !== false,
    includeReading: r.includeReading !== false,
    updatedAt: typeof r.updatedAt === 'string' ? r.updatedAt : new Date().toISOString(),
  };
}

export function minutesToHHMM(totalMin: number): string {
  const clamped = Math.max(0, Math.min(1439, Math.round(totalMin)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

export function findFreeSlots(
  tasks: TaskItem[],
  dateKey: string,
  prefs: AutoPlanPreferences = DEFAULT_AUTO_PLAN_PREFS,
  minSlotDuration = 20
): TimeWindow[] {
  const cleanDate = toLocalDateKey(dateKey);
  if (!cleanDate) return [];

  const dayStart = timeToMinutes(normalizeTimeHHMM(prefs.dayStartTime) || '07:00') ?? 420;
  const dayEnd = timeToMinutes(normalizeTimeHHMM(prefs.dayEndTime) || '22:00') ?? 1320;
  if (dayEnd <= dayStart + minSlotDuration) return [];

  const buffer = Math.max(0, Math.min(30, Math.round(prefs.bufferMin || 0)));

  const busy: Array<{ start: number; end: number }> = [];
  for (const t of tasks) {
    if (toLocalDateKey(t.scheduledDate) !== cleanDate) continue;
    if (t.status === 'missed') continue;
    if (!t.scheduledTime) continue;
    const tStart = timeToMinutes(normalizeTimeHHMM(t.scheduledTime) || '');
    if (tStart === null) continue;
    const dur =
      Number.isFinite(t.targetMinutes) && (t.targetMinutes || 0) > 0
        ? Math.round(t.targetMinutes!)
        : 30;
    const start = Math.max(dayStart, tStart - buffer);
    const end = Math.min(dayEnd, tStart + dur + buffer);
    if (end > start) {
      busy.push({ start, end });
    }
  }

  busy.sort((a, b) => a.start - b.start || a.end - b.end);

  const merged: Array<{ start: number; end: number }> = [];
  for (const b of busy) {
    const last = merged[merged.length - 1];
    if (!last || b.start > last.end) {
      merged.push({ ...b });
    } else {
      last.end = Math.max(last.end, b.end);
    }
  }

  const free: TimeWindow[] = [];
  let cursor = dayStart;
  for (const m of merged) {
    if (m.start - cursor >= minSlotDuration) {
      free.push({
        startMin: cursor,
        endMin: m.start,
        startTime: minutesToHHMM(cursor),
        endTime: minutesToHHMM(m.start),
        durationMin: m.start - cursor,
      });
    }
    cursor = Math.max(cursor, m.end);
  }
  if (dayEnd - cursor >= minSlotDuration) {
    free.push({
      startMin: cursor,
      endMin: dayEnd,
      startTime: minutesToHHMM(cursor),
      endTime: minutesToHHMM(dayEnd),
      durationMin: dayEnd - cursor,
    });
  }

  return free;
}

function roundStartTo5(min: number): number {
  const rem = min % 5;
  return rem === 0 ? min : min + (5 - rem);
}

interface CandidateBlock {
  id: string;
  title: string;
  category: TaskCategory;
  durationMin: number;
  minDurationMin: number;
  preferAfterMin?: number;
  reason: string;
  examId?: string;
}

function allocateIntoWindows(
  windows: Array<{ start: number; end: number }>,
  candidate: CandidateBlock,
  bufferMin: number
): { start: number; end: number } | null {
  const tryOrder = (list: Array<{ idx: number; start: number; end: number }>) => {
    for (const item of list) {
      const alignedStart = roundStartTo5(item.start);
      const available = item.end - alignedStart;
      if (available >= candidate.minDurationMin) {
        const chosenDur = Math.min(candidate.durationMin, available);
        const start = alignedStart;
        const end = start + chosenDur;
        // Split / trim the consumed window with buffer
        const original = windows[item.idx];
        const leftEnd = start - bufferMin;
        const rightStart = end + bufferMin;
        const replacement: Array<{ start: number; end: number }> = [];
        if (leftEnd - original.start >= 20) {
          replacement.push({ start: original.start, end: leftEnd });
        }
        if (original.end - rightStart >= 20) {
          replacement.push({ start: rightStart, end: original.end });
        }
        windows.splice(item.idx, 1, ...replacement);
        return { start, end };
      }
    }
    return null;
  };

  if (typeof candidate.preferAfterMin === 'number') {
    const preferred: Array<{ idx: number; start: number; end: number }> = [];
    for (let i = 0; i < windows.length; i++) {
      const w = windows[i];
      const clampedStart = Math.max(w.start, candidate.preferAfterMin);
      if (w.end - clampedStart >= candidate.minDurationMin) {
        preferred.push({ idx: i, start: clampedStart, end: w.end });
      }
    }
    if (preferred.length > 0) {
      const hit = tryOrder(preferred);
      if (hit) return hit;
    }
  }

  return tryOrder(windows.map((w, idx) => ({ idx, start: w.start, end: w.end })));
}

export function generateAutoPlanSuggestions(params: {
  tasks: TaskItem[];
  exams: ExamDeadline[];
  dateKey: string;
  todayDateKey: string;
  prefs?: AutoPlanPreferences;
}): PlannedBlockSuggestion[] {
  const { tasks, exams, dateKey, todayDateKey } = params;
  const prefs = normalizeAutoPlanPrefs(params.prefs);
  const cleanDate = toLocalDateKey(dateKey);
  if (!cleanDate) return [];

  const dayTasks = tasks.filter(
    (t) => toLocalDateKey(t.scheduledDate) === cleanDate && t.status !== 'missed'
  );
  const existingTitles = new Set(dayTasks.map((t) => t.title.trim().toLowerCase()));
  const existingCategories = new Set(dayTasks.map((t) => t.category));

  const candidates: CandidateBlock[] = [];

  // 1. Urgent exams/assignments/GATE deadlines within 14 days
  const urgentExams = exams
    .map((exam) => ({ exam, pace: computeExamPace(exam, todayDateKey) }))
    .filter(({ pace }) => pace.remainingUnits > 0 && pace.daysRemaining <= 14)
    .sort((a, b) => a.pace.daysRemaining - b.pace.daysRemaining || b.pace.remainingUnits - a.pace.remainingUnits)
    .slice(0, 2);

  for (const { exam, pace } of urgentExams) {
    const label = `${exam.title} prep`;
    if (existingTitles.has(label.toLowerCase())) continue;
    const isGate = exam.kind === 'gate';
    const dayTag =
      pace.daysRemaining < 0
        ? 'Overdue deadline'
        : pace.daysRemaining === 0
        ? 'Due today'
        : `${pace.daysRemaining}d left`;
    candidates.push({
      id: `plan_exam_${exam.id}`,
      title: label,
      category: isGate ? 'gate_prep' : 'btech_study',
      durationMin: pace.daysRemaining <= 3 ? 60 : 45,
      minDurationMin: 25,
      reason: `${dayTag} · target ${pace.dailyTargetUnits} ${exam.unitLabel}/day`,
      examId: exam.id,
    });
  }

  // 2. GATE Prep
  if (prefs.includeGate && !existingCategories.has('gate_prep')) {
    candidates.push({
      id: `plan_gate_${cleanDate}`,
      title: 'GATE Prep Session',
      category: 'gate_prep',
      durationMin: 60,
      minDurationMin: 30,
      reason: 'Daily focused GATE practice block',
    });
  }

  // 3. BTech Revision (only skip if another revision block already exists)
  const hasRevision = dayTasks.some(
    (t) =>
      t.category === 'btech_study' &&
      /\b(revision|review|practice|prep|study session)\b/i.test(t.title)
  );
  if (prefs.includeBtech && !hasRevision) {
    candidates.push({
      id: `plan_btech_${cleanDate}`,
      title: 'BTech Revision',
      category: 'btech_study',
      durationMin: 45,
      minDurationMin: 25,
      reason: 'Consolidate today’s lecture notes',
    });
  }

  // 4. Workout (prefers 16:30+ if open)
  const hasWorkout =
    existingCategories.has('gym') ||
    existingCategories.has('running_jog') ||
    existingCategories.has('running_sprint');
  if (prefs.includeWorkout && !hasWorkout) {
    candidates.push({
      id: `plan_workout_${cleanDate}`,
      title: 'Workout Session',
      category: 'gym',
      durationMin: 45,
      minDurationMin: 25,
      preferAfterMin: 16 * 60 + 30,
      reason: 'Open evening window for training',
    });
  }

  // 5. Reading (prefers 19:30+ if open)
  if (prefs.includeReading && !existingCategories.has('reading')) {
    candidates.push({
      id: `plan_reading_${cleanDate}`,
      title: 'Reading',
      category: 'reading',
      durationMin: 30,
      minDurationMin: 20,
      preferAfterMin: 19 * 60 + 30,
      reason: 'Quiet wind-down reading block',
    });
  }

  const baseWindows = findFreeSlots(tasks, cleanDate, prefs, 20).map((w) => ({
    start: w.startMin,
    end: w.endMin,
  }));

  const suggestions: PlannedBlockSuggestion[] = [];
  for (const cand of candidates) {
    const slot = allocateIntoWindows(baseWindows, cand, prefs.bufferMin);
    if (!slot) continue;
    suggestions.push({
      id: cand.id,
      title: cand.title,
      category: cand.category,
      startTime: minutesToHHMM(slot.start),
      endTime: minutesToHHMM(slot.end),
      durationMin: slot.end - slot.start,
      reason: cand.reason,
      examId: cand.examId,
    });
  }

  return suggestions.sort((a, b) => a.startTime.localeCompare(b.startTime));
}

export function findSingleFreeSlotForBlock(
  tasks: TaskItem[],
  dateKey: string,
  durationMin: number,
  prefs?: AutoPlanPreferences
): { startTime: string; endTime: string; durationMin: number } | null {
  const safePrefs = normalizeAutoPlanPrefs(prefs);
  const windows = findFreeSlots(tasks, dateKey, safePrefs, Math.min(20, durationMin));
  if (windows.length === 0) return null;
  const exact = windows.find((w) => w.durationMin >= durationMin);
  const chosen = exact || windows[0];
  const start = roundStartTo5(chosen.startMin);
  const avail = chosen.endMin - start;
  if (avail < 20) return null;
  const finalDur = Math.min(durationMin, avail);
  return {
    startTime: minutesToHHMM(start),
    endTime: minutesToHHMM(start + finalDur),
    durationMin: finalDur,
  };
}

export function buildTaskFromSuggestion(
  suggestion: PlannedBlockSuggestion,
  dateKey: string,
  createAlarm: boolean,
  makeId: (prefix: string) => string
): TaskItem {
  const nowIso = new Date().toISOString();
  return {
    id: makeId('tsk'),
    title: suggestion.title,
    category: suggestion.category,
    workspaceType: CATEGORY_META[suggestion.category].workspace,
    status: 'pending',
    targetMinutes: suggestion.durationMin,
    scheduledDate: toLocalDateKey(dateKey) || dateKey,
    scheduledTime: suggestion.startTime,
    recurrence: 'none',
    alarmEnabled: createAlarm,
    notes: suggestion.reason,
    createdAt: nowIso,
    updatedAt: nowIso,
  };
}
