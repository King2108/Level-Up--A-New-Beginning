import { BUNDLED_EXERCISE_LIBRARY, inferExerciseDefinition } from '../data/exerciseLibrary';
import type {
  BookRecord,
  ExerciseEquipment,
  ExerciseSet,
  GateTopic,
  GymSession,
  LevelUpState,
  RunRecord,
  WorkoutExercise,
} from '../types/levelup';
import { makeId } from './storage';
import { toLocalDateKey } from './streak';
import { validateRunRecordIntegrity } from './intelligenceVerify';

function sortByCreatedAtAsc<T extends { createdAt?: string }>(items: ReadonlyArray<T>): T[] {
  return [...items].sort((a, b) => (a.createdAt || '').localeCompare(b.createdAt || ''));
}

export type GymGoalType =
  | 'Full Body'
  | 'Push'
  | 'Pull'
  | 'Legs'
  | 'Upper Body'
  | 'Lower Body'
  | 'Core'
  | 'Bodyweight'
  | 'Strength'
  | 'General Fitness';

export const GYM_GOAL_TYPES: GymGoalType[] = [
  'Full Body',
  'Push',
  'Pull',
  'Legs',
  'Upper Body',
  'Lower Body',
  'Core',
  'Bodyweight',
  'Strength',
  'General Fitness',
];

export type EquipmentProfile = 'full_gym' | 'dumbbells_only' | 'bodyweight_only';

export interface GymRecommendation {
  goal: GymGoalType;
  title: string;
  rationale: string;
  estimatedMinutes: number;
  exercises: WorkoutExercise[];
}

function defaultSetsForMode(
  mode: string,
  repsCount: number,
  setsCount: number,
  prevSessionWeightKg = 0
): ExerciseSet[] {
  const sets: ExerciseSet[] = [];
  for (let i = 0; i < setsCount; i++) {
    sets.push({
      id: makeId('s'),
      type: i === 0 && prevSessionWeightKg >= 20 ? 'warmup' : 'working',
      weightKg: mode === 'weight_reps' ? prevSessionWeightKg : 0,
      reps: mode === 'timed_hold' ? 0 : repsCount,
      durationSec: mode === 'timed_hold' ? 40 : undefined,
      completed: false,
      variation:
        mode === 'bodyweight_reps' || mode === 'weighted_or_assisted'
          ? 'Standard'
          : undefined,
    });
  }
  return sets;
}

function lastBestWeightKg(sessions: GymSession[], exerciseName: string): number {
  const ordered = sortByCreatedAtAsc(sessions);
  for (let i = ordered.length - 1; i >= 0; i--) {
    const match = ordered[i].exercises.find(
      (e) => e.name.toLowerCase() === exerciseName.toLowerCase()
    );
    if (match) {
      const maxW = match.sets.reduce((m, s) => Math.max(m, s.weightKg || 0), 0);
      if (maxW > 0) return maxW;
    }
  }
  return 0;
}

function filterByEquipment(
  equipment: EquipmentProfile,
  itemEquip: ExerciseEquipment
): boolean {
  if (equipment === 'full_gym') return true;
  if (equipment === 'dumbbells_only') {
    return itemEquip === 'Dumbbell' || itemEquip === 'Bodyweight' || itemEquip === 'Kettlebell';
  }
  return itemEquip === 'Bodyweight';
}

function pickExercisesForGoal(
  goal: GymGoalType,
  equipment: EquipmentProfile,
  availableMin: number,
  sessions: GymSession[]
): WorkoutExercise[] {
  const targetExCount = availableMin <= 25 ? 3 : availableMin <= 45 ? 4 : 5;
  const targetSets = availableMin <= 25 ? 2 : 3;

  const muscleGroupsByGoal: Record<GymGoalType, string[]> = {
    'Full Body': ['Chest', 'Back', 'Legs', 'Shoulders', 'Core'],
    Push: ['Chest', 'Shoulders', 'Arms'],
    Pull: ['Back', 'Arms', 'Core'],
    Legs: ['Legs', 'Core'],
    'Upper Body': ['Chest', 'Back', 'Shoulders', 'Arms'],
    'Lower Body': ['Legs', 'Core'],
    Core: ['Core', 'Full Body'],
    Bodyweight: ['Chest', 'Back', 'Legs', 'Shoulders', 'Core'],
    Strength: ['Legs', 'Chest', 'Back', 'Shoulders'],
    'General Fitness': ['Legs', 'Chest', 'Back', 'Core'],
  };

  const desiredGroups = muscleGroupsByGoal[goal];
  const effectiveEquipment: EquipmentProfile =
    goal === 'Bodyweight' ? 'bodyweight_only' : equipment;

  const pool = BUNDLED_EXERCISE_LIBRARY.filter((ex) => {
    if (!filterByEquipment(effectiveEquipment, ex.equipment)) return false;
    if (goal === 'Push' && ex.muscleGroup === 'Arms' && !/tricep|dip/i.test(ex.name)) return false;
    if (goal === 'Pull' && ex.muscleGroup === 'Arms' && !/curl/i.test(ex.name)) return false;
    return desiredGroups.includes(ex.muscleGroup);
  });

  // Sort to guarantee spread across desired muscle groups first
  const chosen: typeof pool = [];
  const usedIds = new Set<string>();

  for (const grp of desiredGroups) {
    if (chosen.length >= targetExCount) break;
    const candidate = pool.find((p) => p.muscleGroup === grp && !usedIds.has(p.id));
    if (candidate) {
      chosen.push(candidate);
      usedIds.add(candidate.id);
    }
  }
  for (const candidate of pool) {
    if (chosen.length >= targetExCount) break;
    if (!usedIds.has(candidate.id)) {
      chosen.push(candidate);
      usedIds.add(candidate.id);
    }
  }

  const baseReps = goal === 'Strength' ? 5 : goal === 'Core' || goal === 'Bodyweight' ? 12 : 10;
  return chosen.map((ex) => {
    const prevW = lastBestWeightKg(sessions, ex.name);
    const setsCount = goal === 'Strength' ? Math.max(3, targetSets) : targetSets;
    return {
      id: makeId('ex'),
      name: ex.name,
      muscleGroup: ex.muscleGroup,
      equipment: ex.equipment,
      inputMode: ex.inputMode,
      restSeconds: goal === 'Strength' ? Math.max(ex.restSeconds, 120) : ex.restSeconds,
      sets: defaultSetsForMode(ex.inputMode, baseReps, setsCount, prevW),
    };
  });
}

/**
 * Generates an optional, transparent offline workout recommendation strictly from
 * bundled exercise metadata and user's recorded training history (zero cloud AI required).
 */
export function buildOfflineGymRecommendation(
  state: Pick<LevelUpState, 'gymSessions' | 'calisthenicsLogs' | 'runs'>,
  options: {
    goal?: GymGoalType;
    equipment?: EquipmentProfile;
    availableMinutes?: number;
  } = {}
): GymRecommendation {
  const equipment = options.equipment || 'full_gym';
  const availableMin = Math.max(15, Math.min(90, options.availableMinutes || 45));

  // Sort chronologically so recovery guidance works even after sync/import/backfill
  const orderedSessions = sortByCreatedAtAsc(state.gymSessions);
  const lastSession = orderedSessions[orderedSessions.length - 1];
  const recentMuscles = new Set<string>();
  let daysSinceLast = 999;
  if (lastSession) {
    const dKey = toLocalDateKey(lastSession.createdAt);
    if (dKey) {
      const diffMs = Date.now() - new Date(`${dKey}T12:00:00`).getTime();
      daysSinceLast = Math.max(0, Math.round(diffMs / 86400000));
    }
    for (const ex of lastSession.exercises) {
      const inf = inferExerciseDefinition(ex.name, []);
      recentMuscles.add(inf.muscleGroup);
    }
  }

  let pickedGoal: GymGoalType = options.goal || 'Full Body';
  let rationale = 'Balanced template scaled to your equipment and available time.';

  if (!options.goal) {
    if (daysSinceLast <= 1 && recentMuscles.size > 0) {
      if (recentMuscles.has('Chest') && !recentMuscles.has('Back')) {
        pickedGoal = 'Pull';
        rationale = 'Your last workout emphasized Chest/Push, so Pull balances recovery cleanly.';
      } else if (recentMuscles.has('Legs') && !recentMuscles.has('Chest') && !recentMuscles.has('Back')) {
        pickedGoal = 'Upper Body';
        rationale = 'Your recent session focused on lower body; Upper Body lets legs recover.';
      } else if ((recentMuscles.has('Chest') || recentMuscles.has('Back')) && !recentMuscles.has('Legs')) {
        pickedGoal = 'Legs';
        rationale = 'Fresh lower-body option after recent upper-body training.';
      } else {
        pickedGoal = 'Core';
        rationale = 'Recent multi-group training detected — lighter Core stability keeps recovery steady.';
      }
    } else {
      pickedGoal = 'Full Body';
      rationale =
        state.gymSessions.length === 0
          ? 'Starter Full Body session with compound movements.'
          : `${daysSinceLast} days since last gym log — Full Body hits major patterns efficiently.`;
    }
  } else {
    rationale = `${pickedGoal} template built locally for ${availableMin} min (${equipment.replace('_', ' ')}).`;
  }

  const exercises = pickExercisesForGoal(pickedGoal, equipment, availableMin, state.gymSessions);

  return {
    goal: pickedGoal,
    title: `${pickedGoal} · ${availableMin} min`,
    rationale,
    estimatedMinutes: availableMin,
    exercises,
  };
}

export interface SecondaryTip {
  headline: string;
  detail: string;
}

export function getOfflineRunRecommendation(runs: RunRecord[]): SecondaryTip | null {
  const validRuns = sortByCreatedAtAsc(runs.filter((r) => validateRunRecordIntegrity(r).valid));
  if (validRuns.length === 0) {
    return {
      headline: 'Starter Aerobic Run',
      detail: 'Try a relaxed 15–20 min Easy Jog at a conversational pace to establish a GPS baseline.',
    };
  }
  const recent = validRuns.slice(-3);
  const last = recent[recent.length - 1];
  if (last.runType === 'sprint' || last.runType === 'interval') {
    return {
      headline: 'Easy Recovery Follow-Up',
      detail: 'Your previous session was speed work — an Easy Jog helps keep aerobic consistency high.',
    };
  }
  const avgDistKm =
    recent.reduce((s, r) => s + r.distanceM, 0) / recent.length / 1000;
  return {
    headline: 'Tempo / Progression Option',
    detail: `Recent runs average ${avgDistKm.toFixed(1)} km. Try steady Endurance or short Tempo segments today.`,
  };
}

export function getOfflineStudyRecommendation(topics: GateTopic[]): SecondaryTip | null {
  const weak = topics
    .filter((t) => typeof t.accuracyPct === 'number' && t.accuracyPct < 65)
    .sort((a, b) => (a.accuracyPct || 0) - (b.accuracyPct || 0))[0];
  if (weak) {
    return {
      headline: `Revision Priority: ${weak.topic}`,
      detail: `${weak.subject} accuracy is ${weak.accuracyPct}% — schedule a focused practice block here.`,
    };
  }
  const todo = topics.find((t) => t.status === 'todo' || t.status === 'studying');
  if (todo) {
    return {
      headline: `Continue: ${todo.topic}`,
      detail: `${todo.subject} is marked "${todo.status}" in your syllabus tracker.`,
    };
  }
  return null;
}

export function getOfflineReadingRecommendation(books: BookRecord[]): SecondaryTip | null {
  const active = [...books]
    .filter((b) => !b.finished && b.totalPages > 0)
    .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt))[0];
  if (!active) return null;
  const remaining = Math.max(0, active.totalPages - active.currentPage);
  return {
    headline: `Resume "${active.title}"`,
    detail: `${remaining} pages remaining (${active.currentPage}/${active.totalPages}). Even 15 focused minutes builds the habit.`,
  };
}
