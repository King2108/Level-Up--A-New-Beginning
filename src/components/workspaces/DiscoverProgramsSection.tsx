import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowLeft,
  Calendar,
  CheckCircle2,
  Clock,
  Dumbbell,
  ExternalLink,
  Info,
  Layers,
  PauseCircle,
  PlayCircle,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type {
  ActiveWorkoutProgramState,
  ExerciseGoalId,
  ExerciseIllustrationStyle,
  GymSession,
  WeeklyWorkoutPlan,
} from '../../types/levelup';
import { EXERCISE_GOAL_LIST, EXERCISE_GOAL_META } from '../../data/exerciseGoals';
import { BUNDLED_EXERCISE_LIBRARY } from '../../data/exerciseLibrary';
import {
  WORKOUT_PROGRAMS,
  rankProgramsForUser,
  type ProgramEquipmentTag,
  type WorkoutProgramDefinition,
} from '../../data/workoutPrograms';
import { useBackInterceptor } from '../../lib/backNavigation';
import { OptionSelect } from '../OptionSelect';
import { ExerciseDiagram } from './ExerciseDiagram';

interface DiscoverProgramsSectionProps {
  sessions: GymSession[];
  weeklyPlan?: WeeklyWorkoutPlan;
  activeProgram?: ActiveWorkoutProgramState;
  illustrationStyle: ExerciseIllustrationStyle;
  onAdoptProgram: (
    program: WorkoutProgramDefinition,
    mode: 'added_to_routines' | 'replaced_weekly'
  ) => void;
  onUpdateActiveProgram: (next: ActiveWorkoutProgramState | undefined) => void;
}

const GOAL_OPTIONS = [
  { value: 'all', label: 'All Goals' },
  ...EXERCISE_GOAL_LIST.map((g) => ({ value: g.id, label: g.label })),
];

const LEVEL_OPTIONS = [
  { value: 'all', label: 'All Levels' },
  { value: 'beginner', label: 'Beginner' },
  { value: 'intermediate', label: 'Intermediate' },
  { value: 'advanced', label: 'Advanced' },
];

const EQUIP_OPTIONS = [
  { value: 'any', label: 'Any Equipment' },
  { value: 'full_gym', label: 'Full Gym' },
  { value: 'bodyweight', label: 'Bodyweight / Bar' },
  { value: 'minimal', label: 'Minimal / Home' },
];

const DAYS_OPTIONS = [
  { value: '3', label: '3 days / wk' },
  { value: '4', label: '4 days / wk' },
  { value: '5', label: '5 days / wk' },
  { value: '6', label: '6 days / wk' },
];

export const DiscoverProgramsSection: React.FC<DiscoverProgramsSectionProps> = ({
  sessions,
  weeklyPlan,
  activeProgram,
  illustrationStyle,
  onAdoptProgram,
  onUpdateActiveProgram,
}) => {
  const [goalFilter, setGoalFilter] = useState<string>('all');
  const [levelFilter, setLevelFilter] = useState<string>('all');
  const [equipFilter, setEquipFilter] = useState<string>('any');
  const [matchMode, setMatchMode] = useState(false);
  const [userDays, setUserDays] = useState('4');
  const [userExp, setUserExp] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [selectedProgram, setSelectedProgram] = useState<WorkoutProgramDefinition | null>(null);
  const [adoptConfirmMode, setAdoptConfirmMode] = useState<'added_to_routines' | 'replaced_weekly' | null>(null);

  useBackInterceptor(Boolean(selectedProgram), 35, () => {
    if (adoptConfirmMode) {
      setAdoptConfirmMode(null);
      return true;
    }
    setSelectedProgram(null);
    return true;
  });

  const exerciseById = useMemo(
    () => new Map(BUNDLED_EXERCISE_LIBRARY.map((e) => [e.id, e])),
    []
  );

  const displayedPrograms = useMemo(() => {
    if (matchMode) {
      return rankProgramsForUser({
        goal: goalFilter === 'all' ? 'all' : (goalFilter as ExerciseGoalId),
        experience: userExp,
        equipment: equipFilter === 'any' ? 'any' : (equipFilter as ProgramEquipmentTag),
        availableDays: Number(userDays) || 4,
      });
    }
    return WORKOUT_PROGRAMS.filter((p) => {
      if (goalFilter !== 'all' && !p.goals.includes(goalFilter as ExerciseGoalId)) return false;
      if (levelFilter !== 'all' && p.experienceLevel !== levelFilter) return false;
      if (equipFilter !== 'any' && p.equipmentTag !== equipFilter) return false;
      return true;
    }).map((program) => ({
      program,
      score: 0,
      reasons: [] as string[],
      caution: undefined as string | undefined,
    }));
  }, [matchMode, goalFilter, levelFilter, equipFilter, userExp, userDays]);

  const activeCompletedSessions = useMemo(() => {
    if (!activeProgram) return 0;
    const direct = sessions.filter((s) => s.programId === activeProgram.programId).length;
    if (direct > 0) return direct;
    // Fallback for sessions logged after adoption without explicit tag
    return Math.max(0, sessions.length - activeProgram.baselineSessionCount);
  }, [activeProgram, sessions]);

  const handleTogglePauseActive = () => {
    if (!activeProgram) return;
    onUpdateActiveProgram({
      ...activeProgram,
      status: activeProgram.status === 'active' ? 'paused' : 'active',
      updatedAt: new Date().toISOString(),
    });
  };

  const handleDiscontinueActive = () => {
    if (!activeProgram) return;
    onUpdateActiveProgram(undefined);
  };

  // === PROGRAMME DETAIL VIEW ===
  if (selectedProgram) {
    const p = selectedProgram;
    const isCurrent = activeProgram?.programId === p.id;
    return (
      <div className="space-y-4">
        <button
          type="button"
          onClick={() => {
            setAdoptConfirmMode(null);
            setSelectedProgram(null);
          }}
          className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs font-medium text-[var(--fg)] inline-flex items-center gap-1.5 cursor-pointer"
        >
          <ArrowLeft className="w-3.5 h-3.5" />
          Back to Discover Programs
        </button>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-3.5">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div className="space-y-1 min-w-0">
              <div className="flex flex-wrap items-center gap-2">
                <h3 className="font-display text-xl font-semibold text-[var(--fg)]">{p.name}</h3>
                {isCurrent && (
                  <span className="text-[11px] font-semibold text-emerald-400">
                    Active Programme
                  </span>
                )}
              </div>
              <p className="text-xs text-[var(--muted)]">
                {p.experienceLevel[0].toUpperCase() + p.experienceLevel.slice(1)} ·{' '}
                {p.weeklyFrequency} days/week · {p.splitLabel} · ~{p.estimatedMinutes} min/session
              </p>
              <p className="text-xs text-[var(--muted)]">{p.primaryObjective}</p>
            </div>
          </div>

          {/* Transparent Source Attribution */}
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/35 p-3.5 text-xs space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-[var(--fg)]">
                {p.sourceType === 'adapted_from_published'
                  ? `Adapted LEVEL UP Version · Original: ${p.originalSource}`
                  : `Source Reference: ${p.originalSource}`}
              </span>
              <a
                href={p.originalUrl}
                target="_blank"
                rel="noreferrer"
                className="text-orange-400 inline-flex items-center gap-1 hover:underline shrink-0"
              >
                Reference <ExternalLink className="w-3 h-3" />
              </a>
            </div>
            <p className="text-[11px] text-[var(--muted)] leading-relaxed">
              {p.sourceAttributionNote}
            </p>
          </div>

          {/* Goals supported */}
          <div className="text-xs">
            <span className="font-semibold text-[var(--fg)]">Supports Goals: </span>
            <span className="text-[var(--muted)]">
              {p.goals.map((g) => EXERCISE_GOAL_META[g].shortLabel).join(' · ')}
            </span>
          </div>

          {/* Why this structure works + Equipment + Progression + Recovery */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[var(--border)] text-xs">
            <div className="space-y-1">
              <div className="font-semibold text-[var(--fg)]">Why This Structure Works</div>
              <p className="text-[var(--muted)] leading-relaxed">{p.rationale}</p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-[var(--fg)]">Equipment Requirements</div>
              <p className="text-[var(--muted)] leading-relaxed">{p.equipmentSummary}</p>
              {p.prerequisites && (
                <p className="text-amber-400 text-[11px] mt-1">
                  Prerequisites: {p.prerequisites}
                </p>
              )}
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-[var(--fg)]">Progression Method</div>
              <p className="text-[var(--muted)] leading-relaxed">{p.progressionMethod}</p>
            </div>
            <div className="space-y-1">
              <div className="font-semibold text-[var(--fg)]">Recovery Recommendations</div>
              <p className="text-[var(--muted)] leading-relaxed">{p.recoveryNotes}</p>
            </div>
          </div>

          {/* Strengths / Limitations / Suitable / Modify */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[var(--border)] text-xs">
            <div className="space-y-1.5">
              <div className="font-semibold text-[var(--fg)]">Strengths</div>
              <ul className="list-disc list-inside space-y-1 text-[var(--muted)]">
                {p.strengths.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-[var(--fg)]">Limitations</div>
              <ul className="list-disc list-inside space-y-1 text-[var(--muted)]">
                {p.limitations.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-[var(--fg)]">Best Suited For</div>
              <ul className="list-disc list-inside space-y-1 text-[var(--muted)]">
                {p.suitableFor.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
            <div className="space-y-1.5">
              <div className="font-semibold text-[var(--fg)]">When to Avoid or Modify</div>
              <ul className="list-disc list-inside space-y-1 text-[var(--muted)]">
                {p.avoidOrModify.map((s, i) => (
                  <li key={i}>{s}</li>
                ))}
              </ul>
            </div>
          </div>

          {/* Adopt Programme Controls */}
          <div className="pt-3 border-t border-[var(--border)] space-y-3">
            <div className="text-xs font-semibold text-[var(--fg)]">Add This Programme to Your Setup</div>
            <div className="flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setAdoptConfirmMode('added_to_routines')}
                className="min-h-[42px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Layers className="w-4 h-4" />
                Add Days to My Plans (Safe Coexist)
              </button>
              <button
                type="button"
                onClick={() => setAdoptConfirmMode('replaced_weekly')}
                className="min-h-[42px] px-4 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] inline-flex items-center gap-1.5 cursor-pointer"
              >
                <Calendar className="w-4 h-4 text-orange-400" />
                Use as Weekly Schedule
              </button>
            </div>

            {adoptConfirmMode && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-4 space-y-2.5 text-xs">
                {adoptConfirmMode === 'added_to_routines' ? (
                  <p className="text-[var(--fg)] leading-relaxed">
                    <strong>Coexist mode:</strong> LEVEL UP will add{' '}
                    <strong>{p.days.filter((d) => !d.isRestDay).length} routines</strong> into{' '}
                    <em>My Plans</em> and set this as your active programme. Your existing saved
                    routines, weekly schedule, and workout history will{' '}
                    <strong>not</strong> be overwritten.
                  </p>
                ) : (
                  <p className="text-[var(--fg)] leading-relaxed">
                    <strong>Replace weekly schedule:</strong>{' '}
                    {weeklyPlan
                      ? `Your current weekly schedule ("${weeklyPlan.name}") will be replaced by "${p.name}". `
                      : `A new weekly schedule for "${p.name}" will be created. `}
                    All of your existing saved routines in <em>My Plans</em> and past workout
                    history will be <strong>preserved safely</strong>.
                  </p>
                )}
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      onAdoptProgram(p, adoptConfirmMode);
                      setAdoptConfirmMode(null);
                      setSelectedProgram(null);
                    }}
                    className="min-h-[38px] px-4 rounded-lg bg-orange-500 text-white font-semibold cursor-pointer"
                  >
                    {adoptConfirmMode === 'added_to_routines'
                      ? 'Confirm & Add to My Plans'
                      : 'Confirm & Set Weekly Schedule'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAdoptConfirmMode(null)}
                    className="min-h-[38px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] text-[var(--fg)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Full Weekly Structure Preview with Existing Exercise Illustrations */}
        <div className="space-y-3">
          <h4 className="font-display text-sm font-semibold text-[var(--fg)]">
            Weekly Training Structure Preview
          </h4>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {p.days.map((day) => (
              <div
                key={day.day}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <div className="text-sm font-semibold text-[var(--fg)]">
                    <span className="uppercase text-orange-400 mr-1.5 font-mono-num text-xs">
                      {day.day}
                    </span>
                    {day.label}
                  </div>
                  <span className="text-[11px] text-[var(--muted)]">
                    {day.isRestDay ? 'Recovery' : `${day.items.length} exercises`}
                  </span>
                </div>
                {day.isRestDay ? (
                  <p className="text-xs text-[var(--muted)]">
                    Rest day — light walking, gentle mobility, and sleep support recovery.
                  </p>
                ) : (
                  <div className="space-y-2">
                    {day.items.map((item, idx) => {
                      const ex = exerciseById.get(item.id);
                      if (!ex) return null;
                      return (
                        <div key={`${item.id}_${idx}`} className="flex items-center gap-2.5 text-xs">
                          <ExerciseDiagram
                            id={ex.id}
                            name={ex.name}
                            muscleGroup={ex.muscleGroup}
                            style={illustrationStyle}
                            className="w-10 h-10 shrink-0"
                          />
                          <div className="min-w-0 flex-1">
                            <div className="font-medium text-[var(--fg)] leading-snug break-words">{ex.name}</div>
                            <div className="text-[11px] font-mono-num text-[var(--muted)]">
                              {item.sets} ×{' '}
                              {item.durationSec ? `${item.durationSec}s` : `${item.reps ?? 10} reps`}
                              {item.restSeconds ? ` · ${item.restSeconds}s rest` : ''}
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            ))}
          </div>
        </div>
      </div>
    );
  }

  // === DISCOVER PROGRAMS CATALOG ===
  return (
    <div className="space-y-4">
      {/* Active Programme Status Card */}
      {activeProgram && (
        <div className="rounded-2xl border border-emerald-500/35 bg-[var(--surface)] p-4 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <div className="flex items-center gap-2 text-xs font-semibold text-emerald-400">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>
                {activeProgram.status === 'active' ? 'Active Programme' : 'Paused Programme'}
              </span>
            </div>
            <div className="text-sm font-semibold text-[var(--fg)] leading-snug break-words">
              {activeProgram.programName}
            </div>
            <div className="text-xs text-[var(--muted)] font-mono-num">
              {activeCompletedSessions} session(s) completed since{' '}
              {new Date(activeProgram.adoptedAt).toLocaleDateString()} · Target{' '}
              {activeProgram.targetSessionsPerWeek}/wk
            </div>
          </div>
          <div className="flex flex-wrap gap-2 shrink-0">
            <button
              type="button"
              onClick={handleTogglePauseActive}
              className="min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              {activeProgram.status === 'active' ? (
                <>
                  <PauseCircle className="w-3.5 h-3.5" /> Pause
                </>
              ) : (
                <>
                  <PlayCircle className="w-3.5 h-3.5" /> Resume
                </>
              )}
            </button>
            <button
              type="button"
              onClick={handleDiscontinueActive}
              className="min-h-[36px] px-3 rounded-xl border border-[var(--border)] text-xs text-[var(--muted)] hover:text-[var(--fg)] inline-flex items-center gap-1.5 cursor-pointer"
            >
              <XCircle className="w-3.5 h-3.5" /> End (Keep History)
            </button>
          </div>
        </div>
      )}

      {/* Goal & Filter Controls */}
      <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h3 className="font-display text-base font-semibold text-[var(--fg)]">
              Discover Established Workout Programmes ({WORKOUT_PROGRAMS.length})
            </h3>
            <p className="text-xs text-[var(--muted)]">
              Evidence-informed splits &amp; adapted classics. Sources are cited clearly, and no
              programme is presented as universally best.
            </p>
          </div>
          <button
            type="button"
            onClick={() => setMatchMode((m) => !m)}
            className={`min-h-[34px] px-3 rounded-xl border text-xs font-medium inline-flex items-center gap-1.5 cursor-pointer ${
              matchMode
                ? 'border-orange-500 bg-orange-500/15 text-orange-400'
                : 'border-[var(--border)] bg-[var(--surface-2)] text-[var(--fg)]'
            }`}
          >
            <Sparkles className="w-3.5 h-3.5" />
            {matchMode ? 'Matching Enabled' : 'Match to My Setup'}
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
          <OptionSelect
            label="Goal"
            value={goalFilter}
            onChange={setGoalFilter}
            options={GOAL_OPTIONS}
            triggerClassName="min-h-[36px] text-xs"
          />
          {!matchMode ? (
            <OptionSelect
              label="Experience"
              value={levelFilter}
              onChange={setLevelFilter}
              options={LEVEL_OPTIONS}
              triggerClassName="min-h-[36px] text-xs"
            />
          ) : (
            <OptionSelect<'beginner' | 'intermediate' | 'advanced'>
              label="Your Experience"
              value={userExp}
              onChange={setUserExp}
              options={[
                { value: 'beginner', label: 'Beginner (<6 mo)' },
                { value: 'intermediate', label: 'Intermediate (6–24 mo)' },
                { value: 'advanced', label: 'Advanced (2+ yrs)' },
              ]}
              triggerClassName="min-h-[36px] text-xs"
            />
          )}
          <OptionSelect
            label="Equipment"
            value={equipFilter}
            onChange={setEquipFilter}
            options={EQUIP_OPTIONS}
            triggerClassName="min-h-[36px] text-xs"
          />
        </div>

        {matchMode && (
          <div className="flex flex-wrap items-center gap-2.5 pt-1 text-xs">
            <OptionSelect
              label="Days Available"
              fitContent
              value={userDays}
              onChange={setUserDays}
              options={DAYS_OPTIONS}
              triggerClassName="min-h-[36px] min-w-[120px] text-xs"
            />
            <p className="text-[11px] text-[var(--muted)] flex-1 min-w-[200px]">
              Rankings favour programmes that fit your experience, equipment, and recovery
              capacity—prerequisites are flagged before advanced splits.
            </p>
          </div>
        )}

        {goalFilter !== 'all' && (
          <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/35 p-3 text-[11px] text-[var(--muted)] flex items-start gap-2 leading-relaxed">
            <Info className="w-3.5 h-3.5 text-orange-400 shrink-0 mt-0.5" />
            <span>{EXERCISE_GOAL_META[goalFilter as ExerciseGoalId].scienceNote}</span>
          </div>
        )}
      </div>

      {/* Programme Cards */}
      {displayedPrograms.length === 0 ? (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 text-center text-xs text-[var(--muted)] space-y-2">
          <p>No programmes match this exact filter combination.</p>
          <button
            type="button"
            onClick={() => {
              setGoalFilter('all');
              setLevelFilter('all');
              setEquipFilter('any');
            }}
            className="text-orange-400 font-medium cursor-pointer"
          >
            Reset filters
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
          {displayedPrograms.map(({ program: p, reasons, caution }) => {
            const isCurrent = activeProgram?.programId === p.id;
            return (
              <div
                key={p.id}
                className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 flex flex-col justify-between gap-2.5"
              >
                <div className="space-y-1.5">
                  <div className="flex items-start justify-between gap-2">
                    <h4 className="font-display text-sm font-semibold text-[var(--fg)] leading-snug">
                      {p.name}
                    </h4>
                    <span className="text-[11px] font-mono-num text-[var(--muted)] shrink-0">
                      {p.weeklyFrequency}×/wk
                    </span>
                  </div>
                  <div className="text-[11px] text-[var(--muted)] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                    <span className="capitalize font-medium text-[var(--fg)]">
                      {p.experienceLevel}
                    </span>
                    <span>·</span>
                    <span>{p.splitLabel}</span>
                    <span>·</span>
                    <span className="inline-flex items-center gap-1">
                      <Clock className="w-3 h-3" /> {p.estimatedMinutes}m
                    </span>
                    {isCurrent && (
                      <>
                        <span>·</span>
                        <span className="text-emerald-400 font-semibold">Active</span>
                      </>
                    )}
                  </div>
                  <div className="text-[11px] text-orange-400/90">
                    {p.goals
                      .slice(0, 3)
                      .map((g) => EXERCISE_GOAL_META[g].shortLabel)
                      .join(' · ')}
                  </div>
                  <p className="text-xs text-[var(--muted)] leading-relaxed">
                    {p.shortDescription}
                  </p>
                  <div className="text-[10.5px] text-[var(--muted)]/85 inline-flex items-center gap-1">
                    <Dumbbell className="w-3 h-3 shrink-0" />
                    <span>
                      {p.sourceType === 'adapted_from_published'
                        ? `Adapted · ${p.originalSource}`
                        : p.originalSource}
                    </span>
                  </div>
                  {reasons.length > 0 && (
                    <div className="text-[11px] text-emerald-400">
                      Fit: {reasons.join(' · ')}
                    </div>
                  )}
                  {caution && (
                    <div className="text-[11px] text-amber-400 flex items-start gap-1">
                      <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span>{caution}</span>
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap gap-2 pt-2 border-t border-[var(--border)]/60">
                  <button
                    type="button"
                    onClick={() => setSelectedProgram(p)}
                    className="min-h-[38px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    View Details &amp; Schedule
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
};
