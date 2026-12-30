import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Dumbbell,
  Plus,
  Share2,
  Timer,
  Trash2,
} from 'lucide-react';
import type {
  CalisthenicsLog,
  ExerciseSet,
  GymRoutine,
  GymSession,
  SetType,
  WorkoutExercise,
} from '../../types/levelup';
import { makeId, todayISO } from '../../lib/storage';
import { playRestCompleteBeep, vibratePattern } from '../../lib/sound';

interface GymWorkspaceProps {
  routines: GymRoutine[];
  sessions: GymSession[];
  calisthenicsLogs: CalisthenicsLog[];
  weightUnit: 'kg' | 'lb';
  linkedTaskId?: string;
  onSaveRoutine: (routine: GymRoutine) => void;
  onDeleteRoutine: (id: string) => void;
  onSaveSession: (session: GymSession, markTaskId?: string) => void;
  onSaveCalisthenics: (log: CalisthenicsLog, markTaskId?: string) => void;
  onOpenCardStudio: (kind: 'gym' | 'pushups' | 'pullups', payload: unknown) => void;
  onBack: () => void;
}

const EXERCISE_LIBRARY = [
  { name: 'Barbell Bench Press', muscleGroup: 'Chest', restSeconds: 90 },
  { name: 'Incline Dumbbell Press', muscleGroup: 'Chest', restSeconds: 75 },
  { name: 'Push-Ups', muscleGroup: 'Chest / Core', restSeconds: 60 },
  { name: 'Pull-Ups', muscleGroup: 'Back / Biceps', restSeconds: 90 },
  { name: 'Barbell Row', muscleGroup: 'Back', restSeconds: 90 },
  { name: 'Bicep Curls', muscleGroup: 'Biceps', restSeconds: 60 },
  { name: 'Overhead Press', muscleGroup: 'Shoulders', restSeconds: 90 },
  { name: 'Back Squat', muscleGroup: 'Legs', restSeconds: 120 },
  { name: 'Romanian Deadlift', muscleGroup: 'Legs / Posterior', restSeconds: 120 },
  { name: 'Tricep Rope Pushdown', muscleGroup: 'Triceps', restSeconds: 60 },
];

const PUSHUP_VARIATIONS = ['Standard', 'Diamond', 'Decline', 'Wide-Grip', 'Archer', 'Incline'];
const PULLUP_VARIATIONS = ['Standard Overhand', 'Chin-Up', 'Neutral Grip', 'Wide-Grip', 'Commando'];

export const GymWorkspace: React.FC<GymWorkspaceProps> = ({
  routines,
  sessions,
  calisthenicsLogs,
  weightUnit,
  linkedTaskId,
  onSaveRoutine,
  onDeleteRoutine,
  onSaveSession,
  onSaveCalisthenics,
  onOpenCardStudio,
  onBack,
}) => {
  const [tab, setTab] = useState<'workout' | 'calisthenics' | 'routines' | 'history'>('workout');
  const [routineName, setRoutineName] = useState('Custom Session');
  const [exercises, setExercises] = useState<WorkoutExercise[]>([
    {
      id: makeId('ex'),
      name: 'Push-Ups',
      muscleGroup: 'Chest / Core',
      restSeconds: 60,
      sets: [{ id: makeId('s'), type: 'warmup', weightKg: 0, reps: 20, completed: false }],
    },
  ]);
  const [newExName, setNewExName] = useState('');
  const [sessionSec, setSessionSec] = useState(0);
  const [sessionActive, setSessionActive] = useState(false);
  const [restRemaining, setRestRemaining] = useState(0);

  // Calisthenics dedicated push-up / pull-up tracker
  const [calEx, setCalEx] = useState<'pushup' | 'pullup'>('pushup');
  const [calVar, setCalVar] = useState('Standard');
  const [calLoadType, setCalLoadType] = useState<'bodyweight' | 'weighted' | 'assisted'>('bodyweight');
  const [calLoadKg, setCalLoadKg] = useState(0);
  const [calRepsInput, setCalRepsInput] = useState('20, 20, 15');

  const unitMult = weightUnit === 'lb' ? 2.20462 : 1;

  useEffect(() => {
    if (!sessionActive) return;
    const id = window.setInterval(() => setSessionSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [sessionActive]);

  useEffect(() => {
    if (restRemaining <= 0) return;
    const id = window.setInterval(() => {
      setRestRemaining((r) => {
        if (r <= 1) {
          playRestCompleteBeep();
          vibratePattern([150, 80, 150]);
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRemaining]);

  const addExercise = (name: string, muscleGroup = 'Strength', restSeconds = 75) => {
    if (!name.trim()) return;
    setExercises((prev) => [
      ...prev,
      {
        id: makeId('ex'),
        name: name.trim(),
        muscleGroup,
        restSeconds,
        sets: [{ id: makeId('s'), type: 'working', weightKg: 0, reps: 10, completed: false }],
      },
    ]);
    setNewExName('');
  };

  const moveExercise = (idx: number, dir: -1 | 1) => {
    setExercises((prev) => {
      const target = idx + dir;
      if (target < 0 || target >= prev.length) return prev;
      const next = [...prev];
      [next[idx], next[target]] = [next[target], next[idx]];
      return next;
    });
  };

  const addSet = (exId: string, type: SetType = 'working') => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exId) return ex;
        const last = ex.sets[ex.sets.length - 1];
        return {
          ...ex,
          sets: [
            ...ex.sets,
            {
              id: makeId('s'),
              type,
              weightKg: last ? last.weightKg : 0,
              reps: last ? last.reps : 10,
              completed: false,
            },
          ],
        };
      })
    );
  };

  const updateSet = (exId: string, setId: string, patch: Partial<ExerciseSet>) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
        };
      })
    );
  };

  const getPreviousStats = (exName: string): string => {
    for (let i = sessions.length - 1; i >= 0; i--) {
      const found = sessions[i].exercises.find(
        (e) => e.name.toLowerCase() === exName.toLowerCase()
      );
      if (found) {
        const best = found.sets.reduce(
          (acc, s) => (s.weightKg * s.reps > acc.score ? { score: s.weightKg * s.reps, txt: `${Math.round(s.weightKg * unitMult)}${weightUnit} × ${s.reps}` } : acc),
          { score: -1, txt: '' }
        );
        return best.txt ? `Prev best: ${best.txt}` : '';
      }
    }
    return '';
  };

  const totalVolumeKg = useMemo(() => {
    return exercises.reduce(
      (sum, ex) =>
        sum +
        ex.sets
          .filter((s) => s.completed)
          .reduce((es, s) => es + Math.max(0, s.weightKg) * Math.max(0, s.reps), 0),
      0
    );
  }, [exercises]);

  const finishWorkout = () => {
    const completedSets = exercises.reduce((s, e) => s + e.sets.filter((st) => st.completed).length, 0);
    if (completedSets === 0) {
      return;
    }
    const session: GymSession = {
      id: makeId('gym'),
      routineName: routineName.trim() || 'Gym Session',
      durationSec: sessionSec || 60,
      totalVolumeKg: Math.round(totalVolumeKg),
      exercises,
      createdAt: new Date().toISOString(),
    };
    onSaveSession(session, linkedTaskId);
    setSessionActive(false);
    setSessionSec(0);
    setTab('history');
  };

  const today = todayISO();
  const pushupTodayTotal = calisthenicsLogs
    .filter((l) => l.exercise === 'pushup' && l.date === today)
    .reduce((s, l) => s + l.sets.reduce((a, b) => a + b, 0), 0);
  const pullupTodayTotal = calisthenicsLogs
    .filter((l) => l.exercise === 'pullup' && l.date === today)
    .reduce((s, l) => s + l.sets.reduce((a, b) => a + b, 0), 0);

  const pushupBestSet = calisthenicsLogs
    .filter((l) => l.exercise === 'pushup')
    .reduce((m, l) => Math.max(m, ...l.sets, 0), 0);
  const pullupBestSet = calisthenicsLogs
    .filter((l) => l.exercise === 'pullup')
    .reduce((m, l) => Math.max(m, ...l.sets, 0), 0);

  const logCalisthenics = () => {
    const sets = calRepsInput
      .split(/[,\s]+/)
      .map((n) => parseInt(n.trim(), 10))
      .filter((n) => Number.isFinite(n) && n > 0 && n <= 500);
    if (sets.length === 0) return;
    onSaveCalisthenics(
      {
        id: makeId('cal'),
        exercise: calEx,
        variation: calVar,
        loadType: calLoadType,
        loadKg: calLoadType === 'bodyweight' ? 0 : calLoadKg,
        sets,
        date: today,
        createdAt: new Date().toISOString(),
      },
      linkedTaskId
    );
  };

  return (
    <div className="space-y-5 animate-lu-rise">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBack}
          className="min-h-[44px] px-3 rounded-xl text-sm text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-2 cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Back to Tasks</span>
        </button>

        <div className="flex items-center gap-2 font-mono-num text-xs">
          {restRemaining > 0 && (
            <span className="px-3 py-1.5 rounded-lg bg-[var(--accent-soft)] text-[var(--accent-2)] flex items-center gap-1.5">
              <Timer className="w-3.5 h-3.5" />
              Rest {restRemaining}s
            </span>
          )}
          <span className="text-[var(--muted)]">
            Session {Math.floor(sessionSec / 60)}:{String(sessionSec % 60).padStart(2, '0')}
          </span>
        </div>
      </div>

      {/* Tabs */}
      <div className="flex gap-1.5 p-1 rounded-xl bg-[var(--surface)] border border-[var(--border)] overflow-x-auto">
        {([
          { id: 'workout', label: 'Active Workout' },
          { id: 'calisthenics', label: 'Push-Ups & Pull-Ups' },
          { id: 'routines', label: 'Routines' },
          { id: 'history', label: 'History' },
        ] as const).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`min-h-[40px] px-4 rounded-lg text-xs font-medium whitespace-nowrap cursor-pointer transition-colors ${
              tab === t.id
                ? 'bg-[var(--accent)] text-white'
                : 'text-[var(--muted)] hover:text-[var(--fg)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {tab === 'workout' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <input
              type="text"
              value={routineName}
              onChange={(e) => setRoutineName(e.target.value)}
              className="font-display text-lg font-semibold bg-transparent border-b border-transparent focus:border-[var(--accent)] focus:outline-none text-[var(--fg)]"
            />
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSessionActive((a) => !a)}
                className="min-h-[40px] px-4 rounded-xl bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer"
              >
                {sessionActive ? 'Pause Timer' : 'Start Timer'}
              </button>
              <button
                type="button"
                onClick={() =>
                  onSaveRoutine({
                    id: makeId('rt'),
                    name: routineName.trim() || 'Saved Routine',
                    exercises,
                    updatedAt: new Date().toISOString(),
                  })
                }
                className="min-h-[40px] px-4 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
              >
                Save Routine
              </button>
              <button
                type="button"
                onClick={finishWorkout}
                className="min-h-[40px] px-4 rounded-xl bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
              >
                Finish ({Math.round(totalVolumeKg * unitMult)} {weightUnit})
              </button>
            </div>
          </div>

          {exercises.map((ex, exIdx) => {
            const prevBest = getPreviousStats(ex.name);
            return (
              <div
                key={ex.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="font-display text-base font-semibold text-[var(--fg)]">
                      {ex.name}
                    </h3>
                    <p className="text-xs text-[var(--muted)]">
                      {ex.muscleGroup} · Rest {ex.restSeconds}s {prevBest ? `· ${prevBest}` : ''}
                    </p>
                  </div>
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => moveExercise(exIdx, -1)}
                      aria-label="Move up"
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => moveExercise(exIdx, 1)}
                      aria-label="Move down"
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExercises((prev) => prev.filter((item) => item.id !== ex.id))}
                      aria-label="Remove exercise"
                      className="min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="space-y-2">
                  {ex.sets.map((s, sIdx) => (
                    <div
                      key={s.id}
                      className="grid grid-cols-12 items-center gap-2 text-xs"
                    >
                      <span className="col-span-1 font-mono-num text-[var(--muted)]">{sIdx + 1}</span>
                      <select
                        value={s.type}
                        onChange={(e) => updateSet(ex.id, s.id, { type: e.target.value as SetType })}
                        className="col-span-3 min-h-[38px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-[var(--fg)]"
                      >
                        <option value="warmup">Warm-up</option>
                        <option value="working">Working</option>
                        <option value="drop">Drop</option>
                        <option value="superset">Superset</option>
                      </select>
                      <input
                        type="number"
                        min="0"
                        value={Math.round(s.weightKg * unitMult)}
                        onChange={(e) =>
                          updateSet(ex.id, s.id, { weightKg: (parseFloat(e.target.value) || 0) / unitMult })
                        }
                        aria-label={`Weight (${weightUnit})`}
                        className="col-span-3 min-h-[38px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)]"
                        placeholder={weightUnit}
                      />
                      <input
                        type="number"
                        min="0"
                        value={s.reps}
                        onChange={(e) => updateSet(ex.id, s.id, { reps: parseInt(e.target.value, 10) || 0 })}
                        aria-label="Reps"
                        className="col-span-3 min-h-[38px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-[var(--fg)]"
                        placeholder="reps"
                      />
                      <button
                        type="button"
                        onClick={() => {
                          const nextDone = !s.completed;
                          updateSet(ex.id, s.id, { completed: nextDone });
                          if (nextDone) setRestRemaining(ex.restSeconds);
                        }}
                        aria-label="Toggle set completed"
                        className={`col-span-2 min-h-[38px] rounded-lg flex items-center justify-center cursor-pointer transition-colors ${
                          s.completed
                            ? 'bg-[var(--emerald)] text-white'
                            : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)]'
                        }`}
                      >
                        <Check className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>

                <div className="flex flex-wrap gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => addSet(ex.id, 'working')}
                    className="min-h-[36px] px-3 rounded-lg text-xs text-[var(--accent)] hover:bg-[var(--accent-soft)] flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add working set
                  </button>
                  <button
                    type="button"
                    onClick={() => addSet(ex.id, 'drop')}
                    className="min-h-[36px] px-3 rounded-lg text-xs text-[var(--muted)] hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    + Drop set
                  </button>
                  <button
                    type="button"
                    onClick={() => addSet(ex.id, 'superset')}
                    className="min-h-[36px] px-3 rounded-lg text-xs text-[var(--muted)] hover:bg-[var(--surface-2)] cursor-pointer"
                  >
                    + Superset
                  </button>
                </div>
              </div>
            );
          })}

          {/* Add Exercise */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
            <h3 className="text-sm font-semibold">Add Exercise</h3>
            <div className="flex gap-2">
              <input
                type="text"
                value={newExName}
                onChange={(e) => setNewExName(e.target.value)}
                placeholder="Custom exercise name..."
                className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
              />
              <button
                type="button"
                onClick={() => addExercise(newExName)}
                className="min-h-[42px] px-4 rounded-xl bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
              >
                Add
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {EXERCISE_LIBRARY.map((lib) => (
                <button
                  key={lib.name}
                  type="button"
                  onClick={() => addExercise(lib.name, lib.muscleGroup, lib.restSeconds)}
                  className="px-3 py-1.5 rounded-lg text-xs bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                >
                  + {lib.name}
                </button>
              ))}
            </div>
          </div>
        </div>
      )}

      {tab === 'calisthenics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-1">
              <div className="text-xs text-[var(--muted)]">Push-Ups Today</div>
              <div className="font-mono-num text-3xl font-semibold text-[var(--accent-2)]">
                {pushupTodayTotal}
              </div>
              <div className="text-xs text-[var(--muted)]">Best set: {pushupBestSet} reps</div>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-1">
              <div className="text-xs text-[var(--muted)]">Pull-Ups Today</div>
              <div className="font-mono-num text-3xl font-semibold text-[var(--gold)]">
                {pullupTodayTotal}
              </div>
              <div className="text-xs text-[var(--muted)]">Best set: {pullupBestSet} reps</div>
            </div>
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => {
                  setCalEx('pushup');
                  setCalVar('Standard');
                }}
                className={`min-h-[42px] px-4 rounded-xl text-sm font-medium cursor-pointer ${
                  calEx === 'pushup' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface-2)] text-[var(--muted)]'
                }`}
              >
                Push-Ups
              </button>
              <button
                type="button"
                onClick={() => {
                  setCalEx('pullup');
                  setCalVar('Standard Overhand');
                }}
                className={`min-h-[42px] px-4 rounded-xl text-sm font-medium cursor-pointer ${
                  calEx === 'pullup' ? 'bg-[var(--accent)] text-white' : 'bg-[var(--surface-2)] text-[var(--muted)]'
                }`}
              >
                Pull-Ups
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <select
                value={calVar}
                onChange={(e) => setCalVar(e.target.value)}
                className="min-h-[42px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
              >
                {(calEx === 'pushup' ? PUSHUP_VARIATIONS : PULLUP_VARIATIONS).map((v) => (
                  <option key={v} value={v}>
                    {v}
                  </option>
                ))}
              </select>
              <select
                value={calLoadType}
                onChange={(e) =>
                  setCalLoadType(e.target.value as 'bodyweight' | 'weighted' | 'assisted')
                }
                className="min-h-[42px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
              >
                <option value="bodyweight">Bodyweight</option>
                <option value="weighted">Weighted (+)</option>
                <option value="assisted">Assisted (-)</option>
              </select>
              {calLoadType !== 'bodyweight' && (
                <input
                  type="number"
                  min="0"
                  value={calLoadKg}
                  onChange={(e) => setCalLoadKg(parseFloat(e.target.value) || 0)}
                  placeholder={`Load (${weightUnit})`}
                  className="min-h-[42px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm font-mono-num text-[var(--fg)]"
                />
              )}
            </div>

            <div className="space-y-1.5">
              <label className="text-xs text-[var(--muted)]">
                Reps per set (comma-separated, e.g. 25, 25, 20)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={calRepsInput}
                  onChange={(e) => setCalRepsInput(e.target.value)}
                  className="flex-1 min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)]"
                />
                <button
                  type="button"
                  onClick={logCalisthenics}
                  className="min-h-[42px] px-5 rounded-xl bg-[var(--accent)] text-white text-sm font-medium cursor-pointer"
                >
                  Log Sets
                </button>
              </div>
            </div>

            {(pushupTodayTotal > 0 || pullupTodayTotal > 0) && (
              <button
                type="button"
                onClick={() =>
                  onOpenCardStudio(calEx === 'pushup' ? 'pushups' : 'pullups', {
                    total: calEx === 'pushup' ? pushupTodayTotal : pullupTodayTotal,
                    bestSet: calEx === 'pushup' ? pushupBestSet : pullupBestSet,
                  })
                }
                className="min-h-[40px] px-4 rounded-xl bg-[var(--accent-soft)] text-xs font-medium text-[var(--fg)] flex items-center gap-2 cursor-pointer"
              >
                <Share2 className="w-4 h-4 text-[var(--accent)]" />
                Generate {calEx === 'pushup' ? 'Push-Up' : 'Pull-Up'} Card
              </button>
            )}
          </div>

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-2">
            <h3 className="text-sm font-semibold">Recent Calisthenics Logs</h3>
            {calisthenicsLogs.length === 0 ? (
              <p className="text-sm text-[var(--muted)]">No push-up or pull-up sets logged yet.</p>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {[...calisthenicsLogs].reverse().slice(0, 12).map((l) => (
                  <div key={l.id} className="py-2.5 flex items-center justify-between text-xs">
                    <div>
                      <span className="font-medium text-[var(--fg)] capitalize">{l.exercise}s</span>
                      <span className="text-[var(--muted)]"> · {l.variation} · {l.loadType}</span>
                    </div>
                    <span className="font-mono-num text-[var(--fg)]">
                      {l.sets.join(' + ')} = {l.sets.reduce((a, b) => a + b, 0)} reps
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'routines' && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <h3 className="font-display text-base font-semibold">Saved Reusable Routines</h3>
          {routines.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">
              Build exercises in Active Workout and click Save Routine to reuse them anytime.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {routines.map((rt) => (
                <div key={rt.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-[var(--fg)]">{rt.name}</div>
                    <div className="text-xs text-[var(--muted)]">
                      {rt.exercises.length} exercises
                    </div>
                  </div>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setRoutineName(rt.name);
                        setExercises(rt.exercises.map((e) => ({ ...e, sets: e.sets.map((s) => ({ ...s, completed: false })) })));
                        setTab('workout');
                      }}
                      className="min-h-[38px] px-3.5 rounded-lg bg-[var(--accent)] text-white text-xs font-medium cursor-pointer"
                    >
                      Load
                    </button>
                    <button
                      type="button"
                      onClick={() => onDeleteRoutine(rt.id)}
                      className="min-h-[38px] px-3 rounded-lg border border-[var(--border)] text-xs text-[var(--danger)] cursor-pointer"
                    >
                      Delete
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {tab === 'history' && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <h3 className="font-display text-base font-semibold">Workout History</h3>
          {sessions.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <Dumbbell className="w-6 h-6 text-[var(--muted)] mx-auto" />
              <p className="text-sm text-[var(--muted)]">Complete a workout session to track volume and PRs.</p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {[...sessions].reverse().map((s) => (
                <div key={s.id} className="py-3 flex items-center justify-between gap-3">
                  <div>
                    <div className="text-sm font-medium text-[var(--fg)]">{s.routineName}</div>
                    <div className="text-xs text-[var(--muted)] font-mono-num">
                      {new Date(s.createdAt).toLocaleDateString()} · {Math.round(s.totalVolumeKg * unitMult)} {weightUnit} · {Math.round(s.durationSec / 60)} min
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenCardStudio('gym', s)}
                    className="min-h-[38px] px-3 rounded-lg text-xs text-[var(--accent)] hover:bg-[var(--accent-soft)] cursor-pointer"
                  >
                    Card
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
