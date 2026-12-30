import { inferExerciseDefinition } from '../data/exerciseLibrary';
import type {
  ExerciseDefinition,
  ExerciseSet,
  GymSession,
  LevelUpState,
  TaskItem,
  WeekdayKey,
  WeeklyWorkoutDay,
  WeeklyWorkoutPlan,
  WorkoutExercise,
} from '../types/levelup';
import { makeId, todayISO } from './storage';
import { addDaysToKey, toLocalDateKey } from './streak';

export const WEEKDAY_ORDER_MON: WeekdayKey[] = ['mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun'];
export const WEEKDAY_ORDER_SUN: WeekdayKey[] = ['sun', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat'];

export const WEEKDAY_META: Record<
  WeekdayKey,
  { label: string; short: string; jsDay: number }
> = {
  mon: { label: 'Monday', short: 'Mon', jsDay: 1 },
  tue: { label: 'Tuesday', short: 'Tue', jsDay: 2 },
  wed: { label: 'Wednesday', short: 'Wed', jsDay: 3 },
  thu: { label: 'Thursday', short: 'Thu', jsDay: 4 },
  fri: { label: 'Friday', short: 'Fri', jsDay: 5 },
  sat: { label: 'Saturday', short: 'Sat', jsDay: 6 },
  sun: { label: 'Sunday', short: 'Sun', jsDay: 0 },
};

const JS_DAY_TO_KEY: Record<number, WeekdayKey> = {
  0: 'sun',
  1: 'mon',
  2: 'tue',
  3: 'wed',
  4: 'thu',
  5: 'fri',
  6: 'sat',
};

export function getWeekdayOrder(weekStart: 'monday' | 'sunday' = 'monday'): WeekdayKey[] {
  return weekStart === 'sunday' ? WEEKDAY_ORDER_SUN : WEEKDAY_ORDER_MON;
}

export function getWeekdayKeyForDate(dateKey: string): WeekdayKey {
  const clean = toLocalDateKey(dateKey) || todayISO();
  const [y, m, d] = clean.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  return JS_DAY_TO_KEY[dt.getDay()] || 'mon';
}

export function getCurrentWeekDates(
  weekStart: 'monday' | 'sunday' = 'monday',
  refDateKey = todayISO()
): Record<WeekdayKey, string> {
  const cleanRef = toLocalDateKey(refDateKey) || todayISO();
  const [y, m, d] = cleanRef.split('-').map(Number);
  const dt = new Date(y, m - 1, d, 12, 0, 0);
  const jsDay = dt.getDay(); // 0=Sun..6=Sat
  const offsetFromStart = weekStart === 'sunday' ? jsDay : (jsDay + 6) % 7;
  const startDateKey = addDaysToKey(cleanRef, -offsetFromStart);

  const order = getWeekdayOrder(weekStart);
  const result = {} as Record<WeekdayKey, string>;
  order.forEach((dayKey, idx) => {
    result[dayKey] = addDaysToKey(startDateKey, idx);
  });
  return result;
}

export function makeDefaultWeeklyDay(day: WeekdayKey, isRestDay = false): WeeklyWorkoutDay {
  return {
    day,
    label: isRestDay ? 'Rest & Recovery' : `${WEEKDAY_META[day].label} Workout`,
    isRestDay,
    exercises: [],
  };
}

export function createEmptyWeeklyPlan(name = 'My Weekly Workout Plan'): WeeklyWorkoutPlan {
  const days = {} as Record<WeekdayKey, WeeklyWorkoutDay>;
  for (const key of WEEKDAY_ORDER_MON) {
    days[key] = makeDefaultWeeklyDay(key, key === 'sun');
  }
  return {
    id: makeId('wplan'),
    name,
    syncToTasks: true,
    days,
    updatedAt: new Date().toISOString(),
  };
}

function buildExercisesFromNames(
  names: string[],
  customExercises: ExerciseDefinition[],
  prevSessions: GymSession[],
  setsPerExercise = 3,
  targetReps = 10
): WorkoutExercise[] {
  return names.map((nm) => {
    const def = inferExerciseDefinition(nm, customExercises);
    let lastW = 0;
    for (let i = prevSessions.length - 1; i >= 0; i--) {
      const m = prevSessions[i].exercises.find((e) => e.name.toLowerCase() === def.name.toLowerCase());
      if (m) {
        const w = m.sets.reduce((best, s) => Math.max(best, s.weightKg || 0), 0);
        if (w > 0) {
          lastW = w;
          break;
        }
      }
    }
    const sets: ExerciseSet[] = [];
    for (let i = 0; i < setsPerExercise; i++) {
      sets.push({
        id: makeId('s'),
        type: 'working',
        weightKg: def.inputMode === 'weight_reps' ? lastW : 0,
        reps: def.inputMode === 'timed_hold' ? 0 : targetReps,
        durationSec: def.inputMode === 'timed_hold' ? 45 : undefined,
        variation: def.variations?.[0],
        completed: false,
      });
    }
    return {
      id: makeId('ex'),
      name: def.name,
      muscleGroup: def.muscleGroup,
      equipment: def.equipment,
      inputMode: def.inputMode,
      restSeconds: def.restSeconds,
      sets,
    };
  });
}

export function buildWeeklySplitPreset(
  preset: 'ppl' | 'upper_lower' | 'full_body_3',
  customExercises: ExerciseDefinition[] = [],
  prevSessions: GymSession[] = []
): WeeklyWorkoutPlan {
  const plan = createEmptyWeeklyPlan(
    preset === 'ppl'
      ? 'Push / Pull / Legs (6-Day)'
      : preset === 'upper_lower'
      ? 'Upper / Lower (4-Day)'
      : '3-Day Full Body Split'
  );

  const pushEx = [
    'Barbell Bench Press',
    'Incline Dumbbell Press',
    'Overhead Barbell Press',
    'Lateral Raises',
    'Tricep Rope Pushdowns',
  ];
  const pullEx = [
    'Barbell Bent-Over Row',
    'Lat Pulldowns',
    'Seated Cable Row',
    'Dumbbell Bicep Curls',
    'Pull-Ups',
  ];
  const legsEx = [
    'Back Squat',
    'Romanian Deadlift',
    'Leg Press',
    'Walking Lunges',
    'Plank Hold',
  ];
  const upperEx = [
    'Barbell Bench Press',
    'Barbell Bent-Over Row',
    'Overhead Barbell Press',
    'Lat Pulldowns',
    'Dumbbell Bicep Curls',
  ];
  const lowerEx = [
    'Back Squat',
    'Romanian Deadlift',
    'Bulgarian Split Squat',
    'Calf Raises',
    'Hanging Leg Raises',
  ];
  const fullEx = [
    'Back Squat',
    'Barbell Bench Press',
    'Barbell Bent-Over Row',
    'Overhead Barbell Press',
    'Plank Hold',
  ];

  if (preset === 'ppl') {
    plan.days.mon = { day: 'mon', label: 'Push Day (Chest & Shoulders)', isRestDay: false, exercises: buildExercisesFromNames(pushEx, customExercises, prevSessions) };
    plan.days.tue = { day: 'tue', label: 'Pull Day (Back & Biceps)', isRestDay: false, exercises: buildExercisesFromNames(pullEx, customExercises, prevSessions) };
    plan.days.wed = { day: 'wed', label: 'Legs & Core', isRestDay: false, exercises: buildExercisesFromNames(legsEx, customExercises, prevSessions) };
    plan.days.thu = { day: 'thu', label: 'Push Day B', isRestDay: false, exercises: buildExercisesFromNames(pushEx, customExercises, prevSessions) };
    plan.days.fri = { day: 'fri', label: 'Pull Day B', isRestDay: false, exercises: buildExercisesFromNames(pullEx, customExercises, prevSessions) };
    plan.days.sat = { day: 'sat', label: 'Legs & Conditioning', isRestDay: false, exercises: buildExercisesFromNames(legsEx, customExercises, prevSessions) };
    plan.days.sun = makeDefaultWeeklyDay('sun', true);
  } else if (preset === 'upper_lower') {
    plan.days.mon = { day: 'mon', label: 'Upper Body A', isRestDay: false, exercises: buildExercisesFromNames(upperEx, customExercises, prevSessions) };
    plan.days.tue = { day: 'tue', label: 'Lower Body A', isRestDay: false, exercises: buildExercisesFromNames(lowerEx, customExercises, prevSessions) };
    plan.days.wed = makeDefaultWeeklyDay('wed', true);
    plan.days.thu = { day: 'thu', label: 'Upper Body B', isRestDay: false, exercises: buildExercisesFromNames(upperEx, customExercises, prevSessions) };
    plan.days.fri = { day: 'fri', label: 'Lower Body B', isRestDay: false, exercises: buildExercisesFromNames(lowerEx, customExercises, prevSessions) };
    plan.days.sat = makeDefaultWeeklyDay('sat', true);
    plan.days.sun = makeDefaultWeeklyDay('sun', true);
  } else {
    plan.days.mon = { day: 'mon', label: 'Full Body A', isRestDay: false, exercises: buildExercisesFromNames(fullEx, customExercises, prevSessions) };
    plan.days.tue = makeDefaultWeeklyDay('tue', true);
    plan.days.wed = { day: 'wed', label: 'Full Body B', isRestDay: false, exercises: buildExercisesFromNames(fullEx, customExercises, prevSessions) };
    plan.days.thu = makeDefaultWeeklyDay('thu', true);
    plan.days.fri = { day: 'fri', label: 'Full Body C', isRestDay: false, exercises: buildExercisesFromNames(fullEx, customExercises, prevSessions) };
    plan.days.sat = makeDefaultWeeklyDay('sat', true);
    plan.days.sun = makeDefaultWeeklyDay('sun', true);
  }

  return plan;
}

export function planTaskIdForDate(dateKey: string): string {
  return `tsk_gplan_${dateKey}`;
}

export function isPlanDayCompletedOnDate(
  dateKey: string,
  sessions: GymSession[],
  tasks: TaskItem[],
  plannedDay?: WeeklyWorkoutDay
): { completed: boolean; session?: GymSession } {
  const sessionOnDate = [...sessions]
    .reverse()
    .find((s) => {
      const sDate = s.scheduledDate || toLocalDateKey(s.createdAt);
      if (sDate !== dateKey) return false;
      if (!plannedDay) return true;
      return (
        s.plannedDay === plannedDay.day ||
        Boolean(s.fromWeeklyPlan) ||
        s.routineName.trim().toLowerCase() === plannedDay.label.trim().toLowerCase() ||
        Boolean(plannedDay.routineId && s.routineId === plannedDay.routineId)
      );
    });

  if (sessionOnDate) {
    return { completed: true, session: sessionOnDate };
  }

  // Fallback check if any gym session occurred on that date when training was planned
  const anyGymOnDate = [...sessions]
    .reverse()
    .find((s) => (s.scheduledDate || toLocalDateKey(s.createdAt)) === dateKey);
  if (anyGymOnDate) {
    return { completed: true, session: anyGymOnDate };
  }

  const linkedPlanTask = tasks.find(
    (t) => t.id === planTaskIdForDate(dateKey) && t.status === 'completed'
  );
  return { completed: Boolean(linkedPlanTask), session: undefined };
}

/**
 * Synchronizes upcoming days of the current week from the user's WeeklyWorkoutPlan
 * into state.tasks without duplicating tasks or altering completed/manual tasks.
 */
export function syncWeeklyPlanToTasks(
  prev: LevelUpState,
  plan: WeeklyWorkoutPlan | undefined
): TaskItem[] {
  const today = todayISO();
  const weekDates = getCurrentWeekDates(prev.settings.weekStart, today);
  const validWeekPlanIds = new Set(
    Object.values(weekDates).map((dKey) => planTaskIdForDate(dKey))
  );

  // Start with existing tasks, pruning only uncompleted auto-generated weekly plan tasks
  // that are no longer active for today/upcoming days.
  const tasks = [...prev.tasks];

  if (!plan || !plan.syncToTasks) {
    return tasks.filter(
      (t) => !(t.id.startsWith('tsk_gplan_') && t.status !== 'completed')
    );
  }

  const nowIso = new Date().toISOString();
  const byId = new Map(tasks.map((t) => [t.id, t]));

  for (const dayKey of WEEKDAY_ORDER_MON) {
    const dateKey = weekDates[dayKey];
    if (!dateKey || dateKey < today) continue; // never backfill missed past days automatically
    const dayPlan = plan.days[dayKey];
    const id = planTaskIdForDate(dateKey);
    const existing = byId.get(id);

    const hasWorkout =
      dayPlan &&
      !dayPlan.isRestDay &&
      (dayPlan.exercises.length > 0 || Boolean(dayPlan.label.trim()));

    if (!hasWorkout) {
      if (existing && existing.status !== 'completed') {
        byId.delete(id);
      }
      continue;
    }

    const doneInfo = isPlanDayCompletedOnDate(dateKey, prev.gymSessions, prev.tasks, dayPlan);
    const estimatedMin = Math.max(20, dayPlan.exercises.length * 10 || 45);
    const nextNotes =
      dayPlan.exercises.length > 0
        ? `${dayPlan.exercises.length} exercises: ${dayPlan.exercises
            .slice(0, 4)
            .map((e) => e.name)
            .join(', ')}${dayPlan.exercises.length > 4 ? '…' : ''}`
        : dayPlan.notes || 'Pre-planned workout';

    if (existing) {
      byId.set(id, {
        ...existing,
        title: dayPlan.label.trim() || `${WEEKDAY_META[dayKey].label} Workout`,
        notes: nextNotes,
        scheduledDate: dateKey,
        scheduledTime: dayPlan.scheduledTime || existing.scheduledTime,
        targetMinutes: estimatedMin,
        status: doneInfo.completed ? 'completed' : existing.status,
        completedAt:
          doneInfo.completed && !existing.completedAt ? nowIso : existing.completedAt,
        updatedAt: nowIso,
      });
    } else {
      // If user already has a manual gym task on today, don't force a duplicate unless none exists
      const hasManualGymToday = tasks.some(
        (t) =>
          !t.id.startsWith('tsk_gplan_') &&
          t.category === 'gym' &&
          t.scheduledDate === dateKey
      );
      if (hasManualGymToday) continue;

      byId.set(id, {
        id,
        title: dayPlan.label.trim() || `${WEEKDAY_META[dayKey].label} Workout`,
        notes: nextNotes,
        category: 'gym',
        workspaceType: 'gym',
        status: doneInfo.completed ? 'completed' : 'pending',
        targetMinutes: estimatedMin,
        scheduledDate: dateKey,
        scheduledTime: dayPlan.scheduledTime || undefined,
        completedAt: doneInfo.completed ? nowIso : undefined,
        createdAt: nowIso,
        updatedAt: nowIso,
      });
    }
  }

  // Remove stale uncompleted auto-plan tasks outside the current week
  return Array.from(byId.values()).filter((t) => {
    if (!t.id.startsWith('tsk_gplan_')) return true;
    if (t.status === 'completed') return true;
    return validWeekPlanIds.has(t.id) && t.scheduledDate >= today;
  });
}

/**
 * Finds the most recent completed sets for an exercise to help users track progressive overload.
 */
export function getLastExercisePerformance(
  sessions: GymSession[],
  exerciseName: string
): { date: string; sets: ExerciseSet[]; bestWeightKg: number; bestReps: number } | null {
  const target = exerciseName.trim().toLowerCase();
  for (let i = sessions.length - 1; i >= 0; i--) {
    const sess = sessions[i];
    const match = sess.exercises.find((e) => e.name.trim().toLowerCase() === target);
    if (match && match.sets.length > 0) {
      const completed = match.sets.filter((s) => s.completed || s.reps > 0 || s.weightKg > 0 || (s.durationSec || 0) > 0);
      if (completed.length === 0) continue;
      return {
        date: toLocalDateKey(sess.createdAt) || sess.createdAt.slice(0, 10),
        sets: completed,
        bestWeightKg: completed.reduce((m, s) => Math.max(m, s.assisted ? 0 : s.weightKg), 0),
        bestReps: completed.reduce((m, s) => Math.max(m, s.reps), 0),
      };
    }
  }
  return null;
}

export function cloneExercisesFreshForWorkout(
  exercises: WorkoutExercise[],
  prevSessions: GymSession[]
): WorkoutExercise[] {
  return exercises.map((ex) => {
    const lastPerf = getLastExercisePerformance(prevSessions, ex.name);
    return {
      ...ex,
      id: makeId('ex'),
      sets: ex.sets.map((s, idx) => {
        const prevSet = lastPerf?.sets[idx] || lastPerf?.sets[lastPerf.sets.length - 1];
        return {
          ...s,
          id: makeId('s'),
          weightKg: s.weightKg > 0 ? s.weightKg : prevSet?.weightKg || 0,
          completed: false,
        };
      }),
    };
  });
}
