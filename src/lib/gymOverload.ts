import type { GymSession, WorkoutExercise } from '../types/levelup';
import { toLocalDateKey } from './streak';

export interface OverloadSuggestion {
  exerciseName: string;
  lastDate: string;
  lastWeightKg: number;
  lastReps: number;
  suggestedWeightKg: number;
  suggestedReps: number;
  reason: string;
  mode: 'add_weight' | 'add_rep';
}

function roundToIncrement(value: number, step: number): number {
  return Math.round(value / step) * step;
}

export function formatWeightFromKg(kg: number, unit: 'kg' | 'lb'): string {
  if (unit === 'lb') {
    const lb = roundToIncrement(kg * 2.20462, 2.5);
    return `${lb % 1 === 0 ? lb.toFixed(0) : lb.toFixed(1)} lb`;
  }
  return `${kg % 1 === 0 ? kg.toFixed(0) : kg.toFixed(1)} kg`;
}

/**
 * Computes a practical progressive-overload target for a weighted or rep-based exercise
 * strictly from the user's real completed GymSession history.
 */
export function computeProgressiveOverload(
  exercise: WorkoutExercise,
  sessions: GymSession[],
  weightUnit: 'kg' | 'lb' = 'kg'
): OverloadSuggestion | null {
  if (exercise.inputMode === 'timed_hold') return null;
  const targetName = exercise.name.trim().toLowerCase();
  if (!targetName || sessions.length === 0) return null;

  const sorted = [...sessions].sort((a, b) =>
    (b.createdAt || b.scheduledDate || '').localeCompare(a.createdAt || a.scheduledDate || '')
  );

  for (const session of sorted) {
    const match = (session.exercises || []).find(
      (ex) => ex.name.trim().toLowerCase() === targetName
    );
    if (!match) continue;
    const completedSets = (match.sets || []).filter(
      (s) => s.completed && (s.reps > 0 || (s.weightKg || 0) > 0) && s.type !== 'warmup'
    );
    if (completedSets.length === 0) continue;

    // Choose the strongest working set (highest weight, then highest reps)
    const best = [...completedSets].sort((a, b) => {
      const wDiff = (b.weightKg || 0) - (a.weightKg || 0);
      if (wDiff !== 0) return wDiff;
      return (b.reps || 0) - (a.reps || 0);
    })[0];

    const lastWeightKg = Number(best.weightKg || 0);
    const lastReps = Number(best.reps || 0);
    if (lastReps <= 0) continue;

    // Weighted exercise progression:
    // - If user hit >= 10 reps on their top working set, suggest bumping weight (+2.5 kg / +5 lb) and resetting to 8 reps.
    // - Otherwise suggest +1 rep at the same weight to build strength steadily.
    if (lastWeightKg > 0) {
      if (lastReps >= 10) {
        const incKg = weightUnit === 'lb' ? 2.27 : 2.5;
        const suggestedWeightKg = roundToIncrement(lastWeightKg + incKg, 0.5);
        return {
          exerciseName: exercise.name,
          lastDate: session.scheduledDate || toLocalDateKey(session.createdAt) || session.createdAt.slice(0, 10),
          lastWeightKg,
          lastReps,
          suggestedWeightKg,
          suggestedReps: Math.max(6, lastReps - 2),
          reason: `Try ${formatWeightFromKg(suggestedWeightKg, weightUnit)} × ${Math.max(6, lastReps - 2)}`,
          mode: 'add_weight',
        };
      }
      const nextReps = lastReps + 1;
      return {
        exerciseName: exercise.name,
        lastDate: session.scheduledDate || toLocalDateKey(session.createdAt) || session.createdAt.slice(0, 10),
        lastWeightKg,
        lastReps,
        suggestedWeightKg: lastWeightKg,
        suggestedReps: nextReps,
        reason: `Try ${formatWeightFromKg(lastWeightKg, weightUnit)} × ${nextReps}`,
        mode: 'add_rep',
      };
    }

    // Bodyweight rep progression
    return {
      exerciseName: exercise.name,
      lastDate: session.scheduledDate || toLocalDateKey(session.createdAt) || session.createdAt.slice(0, 10),
      lastWeightKg: 0,
      lastReps,
      suggestedWeightKg: 0,
      suggestedReps: lastReps + 1,
      reason: `Try ${lastReps + 1} reps (+1 rep)`,
      mode: 'add_rep',
    };
  }

  return null;
}
