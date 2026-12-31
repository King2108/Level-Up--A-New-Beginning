import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Check,
  Pencil,
  Play,
  Plus,
  Search,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import type {
  ExerciseDefinition,
  ExerciseEquipment,
  ExerciseIllustrationStyle,
  ExerciseInputMode,
  ExerciseSet,
  GymRoutine,
  GymSession,
  SetType,
  TaskItem,
  WeekdayKey,
  WeeklyWorkoutDay,
  WeeklyWorkoutPlan,
  WorkoutExercise,
} from '../../types/levelup';
import { inferExerciseDefinition } from '../../data/exerciseLibrary';
import { makeId, todayISO } from '../../lib/storage';
import {
  buildWeeklySplitPreset,
  createEmptyWeeklyPlan,
  getCurrentWeekDates,
  getLastExercisePerformance,
  getWeekdayKeyForDate,
  getWeekdayOrder,
  isPlanDayCompletedOnDate,
  makeDefaultWeeklyDay,
  WEEKDAY_META,
} from '../../lib/workoutPlans';
import { useBackInterceptor } from '../../lib/backNavigation';
import { OptionSelect } from '../OptionSelect';
import { ExerciseDiagram } from './ExerciseDiagram';

const MUSCLE_FILTER_GROUPS = [
  'All',
  'Chest',
  'Back',
  'Shoulders',
  'Legs',
  'Arms',
  'Core',
  'Full Body',
];

const EQUIPMENT_LIST: ExerciseEquipment[] = [
  'Barbell',
  'Dumbbell',
  'Bodyweight',
  'Cable',
  'Machine',
  'Kettlebell',
  'Resistance Band',
  'Pull-Up Bar',
  'Cardio Machine',
  'Mat / Floor',
  'Wall',
  'None',
];

// ============================================================================
// Reusable Plan / Day Exercise Builder
// ============================================================================
interface WorkoutPlanEditorProps {
  mode: 'routine' | 'weekday';
  titleInitial: string;
  notesInitial?: string;
  scheduledTimeInitial?: string;
  exercisesInitial: WorkoutExercise[];
  dayKey?: WeekdayKey;
  allLibraryExercises: ExerciseDefinition[];
  customExercises: ExerciseDefinition[];
  sessions: GymSession[];
  weightUnit: 'kg' | 'lb';
  illustrationStyle?: ExerciseIllustrationStyle;
  weekOrder: WeekdayKey[];
  initialAssignedDays?: WeekdayKey[];
  onSave: (payload: {
    name: string;
    notes?: string;
    scheduledTime?: string;
    exercises: WorkoutExercise[];
    assignedDays?: WeekdayKey[];
    alsoSaveAsRoutine?: boolean;
  }) => void;
  onCancel: () => void;
}

export const WorkoutPlanEditor: React.FC<WorkoutPlanEditorProps> = ({
  mode,
  titleInitial,
  notesInitial = '',
  scheduledTimeInitial = '',
  exercisesInitial,
  dayKey,
  allLibraryExercises,
  customExercises,
  sessions,
  weightUnit,
  illustrationStyle = 'hybrid',
  weekOrder,
  initialAssignedDays = [],
  onSave,
  onCancel,
}) => {
  const unitMult = weightUnit === 'lb' ? 2.20462 : 1;
  const toDisplayWeight = (kg: number) => Math.round(kg * unitMult * 10) / 10;

  const [name, setName] = useState(titleInitial);
  const [notes, setNotes] = useState(notesInitial);
  const [scheduledTime, setScheduledTime] = useState(scheduledTimeInitial);
  const [exercises, setExercises] = useState<WorkoutExercise[]>(() =>
    exercisesInitial.map((e) => ({
      ...e,
      sets: e.sets.map((s) => ({ ...s, completed: false })),
    }))
  );
  const [assignedDays, setAssignedDays] = useState<WeekdayKey[]>(initialAssignedDays);
  const [alsoSaveAsRoutine, setAlsoSaveAsRoutine] = useState(false);
  const [discardConfirmOpen, setDiscardConfirmOpen] = useState(false);

  // Embedded Exercise Picker
  const [pickerOpen, setPickerOpen] = useState(exercisesInitial.length === 0);
  const [searchQ, setSearchQ] = useState('');
  const [muscleFilter, setMuscleFilter] = useState('All');
  const [equipFilter, setEquipFilter] = useState('All');

  const isDirty = useMemo(() => {
    if (name.trim() !== titleInitial.trim()) return true;
    if (notes.trim() !== notesInitial.trim()) return true;
    if (scheduledTime.trim() !== scheduledTimeInitial.trim()) return true;
    if (alsoSaveAsRoutine) return true;
    if (JSON.stringify(assignedDays) !== JSON.stringify(initialAssignedDays)) return true;
    const serializeExercises = (list: WorkoutExercise[]) =>
      JSON.stringify(
        list.map((ex) => ({
          name: ex.name,
          restSeconds: ex.restSeconds,
          sets: ex.sets.map((s) => ({
            type: s.type,
            weightKg: s.weightKg,
            reps: s.reps,
            durationSec: s.durationSec ?? null,
            variation: s.variation ?? null,
            assisted: Boolean(s.assisted),
          })),
        }))
      );
    return serializeExercises(exercises) !== serializeExercises(exercisesInitial);
  }, [
    name,
    titleInitial,
    notes,
    notesInitial,
    scheduledTime,
    scheduledTimeInitial,
    alsoSaveAsRoutine,
    assignedDays,
    initialAssignedDays,
    exercises,
    exercisesInitial,
  ]);

  const requestClose = () => {
    if (isDirty) {
      setDiscardConfirmOpen(true);
    } else {
      onCancel();
    }
  };

  useBackInterceptor(discardConfirmOpen, 55, () => {
    setDiscardConfirmOpen(false);
    return true;
  });

  useBackInterceptor(!discardConfirmOpen, 28, () => {
    requestClose();
    return true;
  });

  const filteredExercises = useMemo(() => {
    const q = searchQ.trim().toLowerCase();
    return allLibraryExercises.filter((ex) => {
      if (muscleFilter !== 'All' && ex.muscleGroup !== muscleFilter) return false;
      if (equipFilter !== 'All' && ex.equipment !== equipFilter) return false;
      if (
        q &&
        !ex.name.toLowerCase().includes(q) &&
        !ex.muscleGroup.toLowerCase().includes(q) &&
        !ex.equipment.toLowerCase().includes(q)
      ) {
        return false;
      }
      return true;
    });
  }, [allLibraryExercises, searchQ, muscleFilter, equipFilter]);

  const addExercise = (def: ExerciseDefinition) => {
    const lastPerf = getLastExercisePerformance(sessions, def.name);
    const defaultW = def.inputMode === 'weight_reps' ? lastPerf?.bestWeightKg || 0 : 0;
    const defaultSets: ExerciseSet[] = [0, 1, 2].map(() => ({
      id: makeId('s'),
      type: 'working',
      weightKg: defaultW,
      reps: def.inputMode === 'timed_hold' ? 0 : 10,
      durationSec: def.inputMode === 'timed_hold' ? 45 : undefined,
      variation: def.variations?.[0],
      completed: false,
    }));
    setExercises((prev) => [
      ...prev,
      {
        id: makeId('ex'),
        name: def.name,
        muscleGroup: def.muscleGroup,
        equipment: def.equipment,
        inputMode: def.inputMode,
        restSeconds: def.restSeconds,
        sets: defaultSets,
      },
    ]);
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

  const addSet = (exId: string) => {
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
              type: last?.type || 'working',
              weightKg: last?.weightKg || 0,
              reps: last?.reps ?? 10,
              durationSec: last?.durationSec,
              variation: last?.variation,
              assisted: last?.assisted,
              completed: false,
            },
          ],
        };
      })
    );
  };

  const removeSet = (exId: string, setId: string) => {
    setExercises((prev) =>
      prev.map((ex) => {
        if (ex.id !== exId || ex.sets.length <= 1) return ex;
        return { ...ex, sets: ex.sets.filter((s) => s.id !== setId) };
      })
    );
  };

  const updateSet = (exId: string, setId: string, patch: Partial<ExerciseSet>) => {
    setExercises((prev) =>
      prev.map((ex) =>
        ex.id === exId
          ? { ...ex, sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)) }
          : ex
      )
    );
  };

  const toggleAssignDay = (d: WeekdayKey) => {
    setAssignedDays((prev) => (prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d]));
  };

  return (
    <div className="rounded-2xl border border-orange-500/40 bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
      <div className="flex items-start justify-between gap-2.5">
        <div className="flex items-start gap-2 min-w-0">
          <button
            type="button"
            onClick={requestClose}
            aria-label={mode === 'weekday' ? 'Back to weekly schedule' : 'Back to saved plans'}
            className="min-w-[34px] min-h-[34px] rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 hover:bg-[var(--surface-2)] text-[var(--fg)] flex items-center justify-center cursor-pointer shrink-0 mt-0.5"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>
          <div className="min-w-0">
            <h3 className="font-display text-base font-semibold text-[var(--fg)]">
              {mode === 'weekday' && dayKey
                ? `Edit ${WEEKDAY_META[dayKey].label} Workout`
                : titleInitial
                ? `Edit Workout Plan`
                : 'Create Custom Workout Plan'}
            </h3>
            <p className="text-xs text-[var(--muted)]">
              Add exercises, target sets, reps, and weights — opening a plan later will keep the timer stopped until you press Start.
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={requestClose}
          aria-label="Close plan editor"
          className="min-w-[36px] min-h-[36px] rounded-xl hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Plan Title, Time & Notes */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <label className="sm:col-span-2 block space-y-1 text-xs">
          <span className="text-[var(--muted)]">Plan / Split Name</span>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g., Push Day, Upper Strength, Full Body"
            className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
          />
        </label>
        {mode === 'weekday' ? (
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--muted)]">Preferred Time (optional)</span>
            <input
              type="time"
              value={scheduledTime}
              onChange={(e) => setScheduledTime(e.target.value)}
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-xs text-[var(--fg)]"
            />
          </label>
        ) : (
          <label className="block space-y-1 text-xs">
            <span className="text-[var(--muted)]">Plan Focus Note (optional)</span>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="e.g., Progressive overload focus"
              className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
            />
          </label>
        )}
      </div>

      {mode === 'weekday' && (
        <input
          type="text"
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          placeholder="Optional workout notes (warm-up focus, tempo, target RPE)..."
          className="w-full min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
        />
      )}

      {/* Optional Week Assignment when creating/editing standalone routine */}
      {mode === 'routine' && (
        <div className="space-y-1.5">
          <div className="text-xs text-[var(--muted)]">
            Assign to Weekly Schedule days (optional)
          </div>
          <div className="flex flex-wrap gap-1.5">
            {weekOrder.map((dKey) => {
              const selected = assignedDays.includes(dKey);
              return (
                <button
                  key={dKey}
                  type="button"
                  onClick={() => toggleAssignDay(dKey)}
                  className={`min-h-[34px] px-2.5 rounded-xl text-xs font-medium cursor-pointer border transition-colors ${
                    selected
                      ? 'bg-orange-500 text-white border-orange-500'
                      : 'bg-[var(--surface-2)]/60 text-[var(--muted)] border-[var(--border)] hover:text-[var(--fg)]'
                  }`}
                >
                  {WEEKDAY_META[dKey].short}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Planned Exercises */}
      <div className="space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-semibold text-[var(--fg)]">
            Planned Exercises ({exercises.length})
          </span>
          <button
            type="button"
            onClick={() => setPickerOpen((o) => !o)}
            className="min-h-[34px] px-3 rounded-xl bg-orange-500/15 border border-orange-500/40 text-orange-400 text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            {pickerOpen ? 'Hide Exercise Picker' : 'Add Exercises'}
          </button>
        </div>

        {exercises.length === 0 ? (
          <div className="rounded-xl border border-dashed border-[var(--border)] p-4 text-center text-xs text-[var(--muted)]">
            No exercises added yet. Pick exercises below to build your plan.
          </div>
        ) : (
          <div className="space-y-2">
            {exercises.map((ex, idx) => {
              const def = inferExerciseDefinition(ex.name, customExercises);
              const exMode: ExerciseInputMode = ex.inputMode || def.inputMode;
              const lastPerf = getLastExercisePerformance(sessions, ex.name);

              return (
                <div
                  key={ex.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-3 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <ExerciseDiagram id={def.id} name={ex.name} muscleGroup={ex.muscleGroup} style={illustrationStyle} className="w-10 h-10 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[var(--fg)] leading-snug break-words">
                          {idx + 1}. {ex.name}
                        </div>
                        <div className="text-[11px] text-[var(--muted)] font-mono-num leading-snug mt-0.5 break-words">
                          {ex.muscleGroup} · Rest {ex.restSeconds}s
                          {lastPerf
                            ? ` · Last: ${lastPerf.bestWeightKg > 0 ? `${toDisplayWeight(lastPerf.bestWeightKg)}${weightUnit} × ` : ''}${lastPerf.bestReps}r`
                            : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-0.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => moveExercise(idx, -1)}
                        aria-label="Move up"
                        className="min-w-[30px] min-h-[30px] rounded-lg hover:bg-[var(--surface)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveExercise(idx, 1)}
                        aria-label="Move down"
                        className="min-w-[30px] min-h-[30px] rounded-lg hover:bg-[var(--surface)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setExercises((prev) => prev.filter((item) => item.id !== ex.id))
                        }
                        aria-label="Remove exercise"
                        className="min-w-[30px] min-h-[30px] rounded-lg hover:bg-[var(--surface)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Rest quick selector */}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    <span className="text-[var(--muted)] mr-1">Rest:</span>
                    {[45, 60, 90, 120, 150].map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        onClick={() =>
                          setExercises((prev) =>
                            prev.map((item) =>
                              item.id === ex.id ? { ...item, restSeconds: sec } : item
                            )
                          )
                        }
                        className={`px-2 py-0.5 rounded-md font-mono-num cursor-pointer ${
                          ex.restSeconds === sec
                            ? 'bg-orange-500 text-white'
                            : 'bg-[var(--surface)] text-[var(--muted)]'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>

                  {/* Compact Target Set Rows */}
                  <div className="space-y-1.5">
                    {ex.sets.map((s, sIdx) => (
                      <div
                        key={s.id}
                        className="rounded-lg bg-[var(--surface)]/55 border border-[var(--border)]/60 px-2 py-1.5 flex flex-wrap sm:flex-nowrap items-end sm:items-center justify-between gap-x-1.5 gap-y-1.5 text-xs"
                      >
                        <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                          <span className="w-5 text-center font-mono-num text-[11px] font-semibold text-[var(--muted)] shrink-0">
                            #{sIdx + 1}
                          </span>
                          <OptionSelect<SetType>
                            fitContent
                            value={s.type}
                            title="Set Type"
                            onChange={(val) => updateSet(ex.id, s.id, { type: val })}
                            options={[
                              { value: 'warmup', label: 'Warm-up' },
                              { value: 'working', label: 'Working' },
                              { value: 'drop', label: 'Drop Set' },
                              { value: 'superset', label: 'Superset' },
                            ]}
                            triggerClassName="min-w-[84px] max-w-[130px] text-xs bg-[var(--surface)] font-medium"
                          />
                        </div>

                        <div className="flex items-end gap-1.5 ml-auto shrink-0">
                          {(exMode === 'weight_reps' || exMode === 'weighted_or_assisted') && (
                            <label className="flex flex-col items-center gap-0.5">
                              <span className="text-[9.5px] leading-none text-[var(--muted)]">
                                {weightUnit}
                              </span>
                              <input
                                type="number"
                                min="0"
                                step="0.5"
                                value={s.weightKg === 0 ? '' : toDisplayWeight(s.weightKg)}
                                onChange={(e) =>
                                  updateSet(ex.id, s.id, {
                                    weightKg:
                                      e.target.value === ''
                                        ? 0
                                        : Math.max(0, parseFloat(e.target.value) || 0) / unitMult,
                                  })
                                }
                                placeholder={weightUnit}
                                aria-label={`Target weight (${weightUnit})`}
                                className="w-[56px] sm:w-[64px] h-[34px] px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-xs text-[var(--fg)] text-center"
                              />
                            </label>
                          )}
                          {exMode === 'timed_hold' ? (
                            <label className="flex flex-col items-center gap-0.5">
                              <span className="text-[9.5px] leading-none text-[var(--muted)]">
                                sec
                              </span>
                              <input
                                type="number"
                                min="0"
                                value={(s.durationSec ?? 0) === 0 ? '' : s.durationSec}
                                onChange={(e) =>
                                  updateSet(ex.id, s.id, {
                                    durationSec:
                                      e.target.value === ''
                                        ? 0
                                        : Math.max(0, parseInt(e.target.value, 10) || 0),
                                  })
                                }
                                placeholder="0"
                                aria-label="Target seconds"
                                className="w-[54px] sm:w-[60px] h-[34px] px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-xs text-[var(--fg)] text-center"
                              />
                            </label>
                          ) : (
                            <label className="flex flex-col items-center gap-0.5">
                              <span className="text-[9.5px] leading-none text-[var(--muted)]">
                                reps
                              </span>
                              <input
                                type="number"
                                min="0"
                                value={s.reps === 0 ? '' : s.reps}
                                onChange={(e) =>
                                  updateSet(ex.id, s.id, {
                                    reps:
                                      e.target.value === ''
                                        ? 0
                                        : Math.max(0, parseInt(e.target.value, 10) || 0),
                                  })
                                }
                                placeholder="0"
                                aria-label="Target reps"
                                className="w-[48px] sm:w-[54px] h-[34px] px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-xs text-[var(--fg)] text-center"
                              />
                            </label>
                          )}
                          {ex.sets.length > 1 && (
                            <button
                              type="button"
                              onClick={() => removeSet(ex.id, s.id)}
                              aria-label="Remove target set"
                              className="w-[30px] h-[34px] self-end rounded-lg text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--surface-2)] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    ))}
                  </div>

                  <button
                    type="button"
                    onClick={() => addSet(ex.id)}
                    className="min-h-[32px] px-2.5 rounded-lg text-xs text-orange-400 hover:bg-orange-500/10 flex items-center gap-1 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" /> Add Set
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Inline Exercise Picker */}
      {pickerOpen && (
        <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/35 p-3.5 space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            <div className="relative">
              <Search className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQ}
                onChange={(e) => setSearchQ(e.target.value)}
                placeholder="Search exercises..."
                className="w-full min-h-[40px] pl-9 pr-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
              />
            </div>
            <OptionSelect
              value={muscleFilter}
              title="Muscle Group"
              onChange={setMuscleFilter}
              options={MUSCLE_FILTER_GROUPS.map((m) => ({
                value: m,
                label: m === 'All' ? 'All Muscles' : m,
              }))}
              triggerClassName="min-h-[40px] text-xs"
            />
            <OptionSelect
              value={equipFilter}
              title="Equipment"
              onChange={setEquipFilter}
              options={['All', ...EQUIPMENT_LIST].map((eq) => ({
                value: eq,
                label: eq === 'All' ? 'All Equipment' : eq,
              }))}
              triggerClassName="min-h-[40px] text-xs"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 max-h-64 overflow-y-auto pr-1">
            {filteredExercises.map((lib) => {
              const countInPlan = exercises.filter(
                (e) => e.name.toLowerCase() === lib.name.toLowerCase()
              ).length;
              return (
                <button
                  key={lib.id}
                  type="button"
                  onClick={() => addExercise(lib)}
                  className="min-h-[54px] px-3 py-2 rounded-xl border border-[var(--border)] bg-[var(--surface)] hover:border-orange-500/45 flex items-center justify-between gap-2 text-left cursor-pointer transition-colors"
                >
                  <div className="min-w-0 flex-1">
                    <div className="text-xs font-semibold text-[var(--fg)] leading-snug break-words">{lib.name}</div>
                    <div className="text-[11px] text-[var(--muted)] leading-snug">
                      {lib.muscleGroup} · {lib.equipment}
                    </div>
                  </div>
                  <span className="text-xs font-semibold text-orange-400 shrink-0">
                    {countInPlan > 0 ? `+ Add (${countInPlan})` : '+ Add'}
                  </span>
                </button>
              );
            })}
          </div>
        </div>
      )}

      {mode === 'weekday' && exercises.length > 0 && (
        <label className="flex items-center gap-2 text-xs text-[var(--muted)] cursor-pointer pt-1">
          <input
            type="checkbox"
            checked={alsoSaveAsRoutine}
            onChange={(e) => setAlsoSaveAsRoutine(e.target.checked)}
            className="w-4 h-4 accent-orange-500"
          />
          <span>Also save a copy to Reusable Saved Plans</span>
        </label>
      )}

      <div className="flex flex-wrap justify-end gap-2 pt-2 border-t border-[var(--border)]">
        <button
          type="button"
          onClick={requestClose}
          className="min-h-[42px] px-4 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--muted)] cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          onClick={() => {
            onSave({
              name: name.trim() || titleInitial || 'Custom Workout Plan',
              notes: notes.trim() || undefined,
              scheduledTime: scheduledTime.trim() || undefined,
              exercises,
              assignedDays: mode === 'routine' ? assignedDays : undefined,
              alsoSaveAsRoutine: mode === 'weekday' ? alsoSaveAsRoutine : undefined,
            });
          }}
          className="min-h-[42px] px-5 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer"
        >
          {mode === 'weekday' ? 'Save Day Workout' : 'Save Workout Plan'}
        </button>
      </div>

      {discardConfirmOpen && (
        <div
          className="fixed inset-0 z-50 bg-black/70 backdrop-blur-sm flex items-center justify-center p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-sm rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            <h4 className="font-display text-base font-semibold text-[var(--fg)]">
              Unsaved Plan Changes
            </h4>
            <p className="text-xs text-[var(--muted)] leading-relaxed">
              You have unsaved changes to this workout plan. Leave without saving or keep editing?
            </p>
            <div className="flex flex-col gap-2">
              <button
                type="button"
                onClick={() => setDiscardConfirmOpen(false)}
                className="w-full min-h-[42px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer"
              >
                Keep Editing
              </button>
              <button
                type="button"
                onClick={() => {
                  setDiscardConfirmOpen(false);
                  onCancel();
                }}
                className="w-full min-h-[42px] px-4 rounded-xl border border-[var(--border)] text-xs text-[var(--danger)] cursor-pointer"
              >
                Discard Unsaved Changes
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};

// ============================================================================
// Whole-Week Workout Planner View
// ============================================================================
interface WeeklyPlanManagerProps {
  plan: WeeklyWorkoutPlan | undefined;
  routines: GymRoutine[];
  sessions: GymSession[];
  tasks: TaskItem[];
  customExercises: ExerciseDefinition[];
  allLibraryExercises: ExerciseDefinition[];
  weekStart: 'monday' | 'sunday';
  weightUnit: 'kg' | 'lb';
  illustrationStyle?: ExerciseIllustrationStyle;
  onSaveWeeklyPlan: (plan: WeeklyWorkoutPlan) => void;
  onSaveRoutine: (routine: GymRoutine) => void;
  onPrepareDayWorkout: (dayPlan: WeeklyWorkoutDay, dateKey: string) => void;
}

export const WeeklyPlanManager: React.FC<WeeklyPlanManagerProps> = ({
  plan,
  routines,
  sessions,
  tasks,
  customExercises,
  allLibraryExercises,
  weekStart,
  weightUnit,
  illustrationStyle = 'hybrid',
  onSaveWeeklyPlan,
  onSaveRoutine,
  onPrepareDayWorkout,
}) => {
  const today = todayISO();
  const todayKey = getWeekdayKeyForDate(today);
  const weekOrder = getWeekdayOrder(weekStart);
  const weekDates = useMemo(() => getCurrentWeekDates(weekStart, today), [weekStart, today]);

  const activePlan = useMemo(
    () => plan || createEmptyWeeklyPlan('My Weekly Workout Plan'),
    [plan]
  );

  const [editingDayKey, setEditingDayKey] = useState<WeekdayKey | null>(null);
  const [editingPlanName, setEditingPlanName] = useState(activePlan.name);

  const updatePlan = (nextDays: Record<WeekdayKey, WeeklyWorkoutDay>, patch?: Partial<WeeklyWorkoutPlan>) => {
    const updated: WeeklyWorkoutPlan = {
      ...activePlan,
      ...patch,
      name: (patch?.name ?? editingPlanName).trim() || 'My Weekly Workout Plan',
      days: nextDays,
      updatedAt: new Date().toISOString(),
    };
    onSaveWeeklyPlan(updated);
  };

  const applyPreset = (preset: 'ppl' | 'upper_lower' | 'full_body_3' | 'blank') => {
    if (preset === 'blank') {
      const blank = createEmptyWeeklyPlan('My Custom Weekly Plan');
      setEditingPlanName(blank.name);
      onSaveWeeklyPlan({ ...blank, syncToTasks: activePlan.syncToTasks });
      return;
    }
    const built = buildWeeklySplitPreset(preset, customExercises, sessions);
    setEditingPlanName(built.name);
    onSaveWeeklyPlan({ ...built, id: activePlan.id, syncToTasks: activePlan.syncToTasks });
  };

  const applySavedRoutineToDay = (dayKey: WeekdayKey, routineId: string) => {
    const rt = routines.find((r) => r.id === routineId);
    if (!rt) return;
    const nextDay: WeeklyWorkoutDay = {
      ...activePlan.days[dayKey],
      day: dayKey,
      label: rt.name,
      isRestDay: false,
      routineId: rt.id,
      exercises: rt.exercises.map((e) => ({
        ...e,
        id: makeId('ex'),
        sets: e.sets.map((s) => ({ ...s, id: makeId('s'), completed: false })),
      })),
    };
    updatePlan({ ...activePlan.days, [dayKey]: nextDay });
  };

  const editingDay = editingDayKey ? activePlan.days[editingDayKey] : null;

  return (
    <div className="space-y-3.5">
      {/* Weekly Plan Controls Header */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex-1 min-w-[220px] space-y-1">
            <label className="text-xs text-[var(--muted)] block">Weekly Plan Name</label>
            <div className="flex gap-2">
              <input
                type="text"
                value={editingPlanName}
                onChange={(e) => setEditingPlanName(e.target.value)}
                onBlur={() => {
                  if (plan && editingPlanName.trim() !== activePlan.name) {
                    updatePlan(activePlan.days, { name: editingPlanName });
                  }
                }}
                placeholder="My Weekly Workout Plan"
                className="flex-1 min-h-[40px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-display text-sm font-semibold text-[var(--fg)]"
              />
              {!plan && (
                <button
                  type="button"
                  onClick={() => updatePlan(activePlan.days)}
                  className="min-h-[40px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer shrink-0"
                >
                  Save Week
                </button>
              )}
            </div>
          </div>

          <label className="flex items-center gap-2 text-xs text-[var(--fg)] cursor-pointer pt-5">
            <input
              type="checkbox"
              checked={activePlan.syncToTasks}
              onChange={(e) => updatePlan(activePlan.days, { syncToTasks: e.target.checked })}
              className="w-4 h-4 accent-orange-500"
            />
            <span>Sync planned days to Daily Tasks & Schedule</span>
          </label>
        </div>

        {/* Optional Quick Week Templates */}
        <div className="space-y-1.5 pt-1 border-t border-[var(--border)]">
          <div className="text-xs text-[var(--muted)] flex items-center gap-1.5">
            <Sparkles className="w-3.5 h-3.5 text-orange-400" />
            <span>Start from a custom blank week or load a starter split to customize:</span>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => applyPreset('ppl')}
              className="min-h-[38px] px-3 rounded-xl bg-[var(--surface-2)] hover:bg-orange-500/15 text-xs font-medium text-[var(--fg)] cursor-pointer"
            >
              Push / Pull / Legs (6d)
            </button>
            <button
              type="button"
              onClick={() => applyPreset('upper_lower')}
              className="min-h-[38px] px-3 rounded-xl bg-[var(--surface-2)] hover:bg-orange-500/15 text-xs font-medium text-[var(--fg)] cursor-pointer"
            >
              Upper / Lower (4d)
            </button>
            <button
              type="button"
              onClick={() => applyPreset('full_body_3')}
              className="min-h-[38px] px-3 rounded-xl bg-[var(--surface-2)] hover:bg-orange-500/15 text-xs font-medium text-[var(--fg)] cursor-pointer"
            >
              3-Day Full Body
            </button>
            <button
              type="button"
              onClick={() => applyPreset('blank')}
              className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] text-xs text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
            >
              Blank Custom Week
            </button>
          </div>
        </div>
      </div>

      {/* Inline Editor when editing a specific weekday */}
      {editingDayKey && editingDay && (
        <WorkoutPlanEditor
          mode="weekday"
          dayKey={editingDayKey}
          titleInitial={editingDay.label}
          notesInitial={editingDay.notes}
          scheduledTimeInitial={editingDay.scheduledTime}
          exercisesInitial={editingDay.exercises}
          allLibraryExercises={allLibraryExercises}
          customExercises={customExercises}
          sessions={sessions}
          weightUnit={weightUnit}
          illustrationStyle={illustrationStyle}
          weekOrder={weekOrder}
          onSave={(payload) => {
            const nextDay: WeeklyWorkoutDay = {
              ...editingDay,
              day: editingDayKey,
              label: payload.name,
              notes: payload.notes,
              scheduledTime: payload.scheduledTime,
              isRestDay: false,
              exercises: payload.exercises,
            };
            updatePlan({ ...activePlan.days, [editingDayKey]: nextDay });
            if (payload.alsoSaveAsRoutine && payload.exercises.length > 0) {
              onSaveRoutine({
                id: makeId('rt'),
                name: payload.name,
                notes: payload.notes,
                exercises: payload.exercises,
                updatedAt: new Date().toISOString(),
              });
            }
            setEditingDayKey(null);
          }}
          onCancel={() => setEditingDayKey(null)}
        />
      )}

      {/* 7-Day Weekly Planner Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
        {weekOrder.map((dKey) => {
          const day = activePlan.days[dKey] || makeDefaultWeeklyDay(dKey, dKey === 'sun');
          const dateKey = weekDates[dKey];
          const isToday = dKey === todayKey;
          const doneStatus = isPlanDayCompletedOnDate(dateKey, sessions, tasks, day);
          const totalSets = day.exercises.reduce((s, e) => s + e.sets.length, 0);

          return (
            <div
              key={dKey}
              className={`rounded-2xl border p-3.5 space-y-2.5 transition-colors ${
                isToday
                  ? 'border-orange-500/60 bg-[var(--surface)]'
                  : 'border-[var(--border)] bg-[var(--surface)]'
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                    <span className={isToday ? 'font-semibold text-orange-400' : 'font-medium text-[var(--fg)]'}>
                      {WEEKDAY_META[dKey].label}
                    </span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono-num">{dateKey}</span>
                    {isToday && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="font-semibold text-orange-400">Today</span>
                      </>
                    )}
                    {doneStatus.completed && (
                      <>
                        <span aria-hidden="true">·</span>
                        <span className="inline-flex items-center gap-1 font-semibold text-[var(--emerald)]">
                          <Check className="w-3.5 h-3.5" /> Done
                        </span>
                      </>
                    )}
                  </div>
                  <h4 className="font-display text-base font-semibold text-[var(--fg)] leading-snug break-words mt-0.5">
                    {day.isRestDay ? 'Rest & Active Recovery' : day.label}
                  </h4>
                  {!day.isRestDay && (
                    <div className="text-xs text-[var(--muted)] font-mono-num">
                      {day.exercises.length} exercises · {totalSets} planned sets
                      {day.scheduledTime ? ` · ${day.scheduledTime}` : ''}
                    </div>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    const toggled: WeeklyWorkoutDay = {
                      ...day,
                      isRestDay: !day.isRestDay,
                      label: !day.isRestDay
                        ? 'Rest & Recovery'
                        : day.label === 'Rest & Recovery'
                        ? `${WEEKDAY_META[dKey].label} Workout`
                        : day.label,
                    };
                    updatePlan({ ...activePlan.days, [dKey]: toggled });
                  }}
                  className="min-h-[34px] px-2.5 rounded-lg border border-[var(--border)] text-[11px] font-medium text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer shrink-0"
                >
                  {day.isRestDay ? 'Make Training Day' : 'Set Rest Day'}
                </button>
              </div>

              {!day.isRestDay && (
                <>
                  {day.exercises.length > 0 ? (
                    <div className="text-xs text-[var(--muted)] space-y-0.5">
                      {day.exercises.slice(0, 4).map((ex, i) => (
                        <div key={ex.id} className="flex items-start justify-between gap-2">
                          <span className="min-w-0 leading-snug break-words text-[var(--fg)]">
                            {i + 1}. {ex.name}
                          </span>
                          <span className="font-mono-num text-[11px] shrink-0">
                            {ex.sets.length} × {ex.sets[0]?.durationSec ? `${ex.sets[0].durationSec}s` : `${ex.sets[0]?.reps || 10}`}
                          </span>
                        </div>
                      ))}
                      {day.exercises.length > 4 && (
                        <div className="text-[11px] text-[var(--muted)]">
                          +{day.exercises.length - 4} more exercises
                        </div>
                      )}
                    </div>
                  ) : (
                    <p className="text-xs text-[var(--muted)]">
                      No exercises planned for this day yet.
                    </p>
                  )}

                  <div className="flex flex-wrap items-center gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => setEditingDayKey(dKey)}
                      className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      {day.exercises.length > 0 ? 'Edit Exercises' : 'Add Exercises'}
                    </button>

                    {routines.length > 0 && (
                      <div className="min-w-[140px] flex-1">
                        <OptionSelect
                          value=""
                          title={`Load Saved Plan for ${WEEKDAY_META[dKey].label}`}
                          onChange={(rtId) => {
                            if (rtId) applySavedRoutineToDay(dKey, rtId);
                          }}
                          options={[
                            { value: '', label: 'Load Saved Plan...' },
                            ...routines.map((r) => ({
                              value: r.id,
                              label: `${r.name} (${r.exercises.length})`,
                            })),
                          ]}
                          triggerClassName="min-h-[38px] text-xs"
                        />
                      </div>
                    )}

                    <button
                      type="button"
                      onClick={() => onPrepareDayWorkout(day, dateKey)}
                      className={`min-h-[38px] px-3.5 rounded-xl text-xs font-semibold flex items-center gap-1.5 cursor-pointer shrink-0 ${
                        isToday
                          ? 'bg-orange-500 text-white'
                          : 'bg-[var(--surface-2)] text-[var(--fg)] hover:bg-orange-500/20'
                      }`}
                    >
                      <Play className="w-3.5 h-3.5" />
                      {isToday ? "Open Today's Workout" : 'Open Workout'}
                    </button>
                  </div>
                </>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
};
