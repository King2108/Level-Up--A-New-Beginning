import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  Award,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Clock,
  Dumbbell,
  Flame,
  History,
  Info,
  Layers,
  Pause,
  Pencil,
  Play,
  Plus,
  RotateCcw,
  Search,
  Share2,
  SkipForward,
  Sparkles,
  Timer,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import type {
  ActiveWorkoutProgramState,
  CalisthenicsLog,
  ExerciseCategory,
  ExerciseDefinition,
  ExerciseEquipment,
  ExerciseGoalId,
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
import { BUNDLED_EXERCISE_LIBRARY, inferExerciseDefinition } from '../../data/exerciseLibrary';
import { CATEGORY_LABELS } from '../../data/exerciseGuidelines';
import {
  EXERCISE_GOAL_LIST,
  EXERCISE_GOAL_META,
  getCalisthenicsTrackerKind,
  getExerciseGoals,
  resolveCalisthenicsVariation,
} from '../../data/exerciseGoals';
import {
  WORKOUT_PROGRAMS,
  buildRoutinesFromProgram,
  buildWeeklyPlanFromProgram,
  type WorkoutProgramDefinition,
} from '../../data/workoutPrograms';
import {
  CURATED_ROUTINES,
  curatedToSavedRoutine,
  instantiateCuratedExercises,
  type CuratedRoutineGroup,
} from '../../data/curatedRoutines';
import {
  buildOfflineGymRecommendation,
  GYM_GOAL_TYPES,
  type EquipmentProfile,
  type GymGoalType,
} from '../../lib/recommendations';
import {
  clearWorkspaceDraft,
  loadWorkspaceDraft,
  saveWorkspaceDraft,
  type GymDraft,
} from '../../lib/workspaceDrafts';
import {
  cloneExercisesFreshForWorkout,
  createEmptyWeeklyPlan,
  getCurrentWeekDates,
  getWeekdayKeyForDate,
  getWeekdayOrder,
  isPlanDayCompletedOnDate,
  makeDefaultWeeklyDay,
  WEEKDAY_META,
} from '../../lib/workoutPlans';
import { makeId, todayISO } from '../../lib/storage';
import {
  dispatchBackInterceptor,
  popTabHistory,
  pushTabHistory,
  useBackInterceptor,
} from '../../lib/backNavigation';
import { playRestCompleteBeep, vibratePattern } from '../../lib/sound';
import { computeProgressiveOverload } from '../../lib/gymOverload';
import { startNativeRestTimer, stopNativeRestTimer } from '../../lib/nativeBackground';
import { OptionSelect } from '../OptionSelect';
import { WorkspaceShell } from './WorkspaceShell';
import { ExerciseDiagram } from './ExerciseDiagram';
import { ExerciseGuidelinesModal } from './ExerciseGuidelinesModal';
import { CalisthenicsRepTrackerPanel } from './CalisthenicsRepTrackerPanel';
import { DiscoverProgramsSection } from './DiscoverProgramsSection';
import { WeeklyPlanManager, WorkoutPlanEditor } from './WorkoutPlanBuilder';

interface GymWorkspaceProps {
  routines: GymRoutine[];
  sessions: GymSession[];
  weeklyPlan?: WeeklyWorkoutPlan;
  activeProgram?: ActiveWorkoutProgramState;
  tasks?: TaskItem[];
  calisthenicsLogs: CalisthenicsLog[];
  customExercises?: ExerciseDefinition[];
  weightUnit: 'kg' | 'lb';
  weekStart?: 'monday' | 'sunday';
  illustrationStyle?: ExerciseIllustrationStyle;
  onUpdateIllustrationStyle?: (style: ExerciseIllustrationStyle) => void;
  linkedTask?: TaskItem;
  onSaveWeeklyPlan?: (plan: WeeklyWorkoutPlan) => void;
  onUpdateActiveProgram?: (next: ActiveWorkoutProgramState | undefined) => void;
  onSaveRoutine: (routine: GymRoutine) => void;
  onDeleteRoutine: (id: string) => void;
  onSaveSession: (session: GymSession, markTaskId?: string) => void;
  onUpdateSession?: (session: GymSession) => void;
  onDeleteSession?: (id: string) => void;
  onSaveCalisthenics: (log: CalisthenicsLog, markTaskId?: string) => void;
  onDeleteCalisthenics?: (id: string) => void;
  onSaveCustomExercise?: (ex: ExerciseDefinition) => void;
  onDeleteCustomExercise?: (id: string) => void;
  onStartLinkedTask?: (taskId: string) => void;
  onCompleteLinkedTask?: (taskId: string) => void;
  onAbandonLinkedTask?: (taskId: string) => void;
  onOpenCardStudio: (kind: 'gym' | 'pushups' | 'pullups', payload: unknown) => void;
  returnRouteLabel?: string;
  onBack: () => void;
}

type GymViewTab =
  | 'dashboard'
  | 'weekly'
  | 'active'
  | 'library'
  | 'routines'
  | 'history'
  | 'summary';

const MUSCLE_FILTER_GROUPS = ['All', 'Chest', 'Back', 'Shoulders', 'Legs', 'Arms', 'Core', 'Full Body'];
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
const CATEGORY_FILTER_OPTIONS: { value: string; label: string }[] = [
  { value: 'All', label: 'All Categories' },
  { value: 'strength', label: 'Strength' },
  { value: 'calisthenics', label: 'Calisthenics' },
  { value: 'cardio', label: 'Cardio' },
  { value: 'shoulder_mobility', label: 'Shoulder Mobility' },
  { value: 'mobility', label: 'Mobility' },
  { value: 'flexibility', label: 'Flexibility' },
  { value: 'plyometrics', label: 'Plyometrics' },
  { value: 'balance', label: 'Balance' },
  { value: 'yoga', label: 'Yoga' },
  { value: 'pelvic_floor', label: 'Pelvic Floor' },
  { value: 'rehab_education', label: 'Rehab Ed' },
];

function formatClock(sec: number): string {
  const h = Math.floor(sec / 3600);
  const m = Math.floor((sec % 3600) / 60);
  const s = Math.floor(sec % 60);
  return h > 0
    ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`
    : `${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

function estimateOneRmKg(weightKg: number, reps: number): number {
  if (weightKg <= 0 || reps <= 0) return 0;
  if (reps === 1) return weightKg;
  return weightKg * (1 + Math.min(12, reps) / 30);
}

function serializePlanSignature(name: string, list: WorkoutExercise[]): string {
  return JSON.stringify({
    name: name.trim().toLowerCase(),
    exercises: list.map((ex) => ({
      name: ex.name.trim().toLowerCase(),
      rest: ex.restSeconds || 0,
      sets: ex.sets.map((s) => ({
        t: s.type,
        w: Math.round((s.weightKg || 0) * 100) / 100,
        r: s.reps || 0,
        d: s.durationSec || 0,
        v: (s.variation || '').trim().toLowerCase(),
        a: Boolean(s.assisted),
      })),
    })),
  });
}

function cleanExercisesForRoutine(list: WorkoutExercise[]): WorkoutExercise[] {
  return list.map((ex) => ({
    ...ex,
    id: makeId('ex'),
    sets: ex.sets.map((s) => ({
      ...s,
      id: makeId('s'),
      completed: false,
    })),
  }));
}

export const GymWorkspace: React.FC<GymWorkspaceProps> = ({
  routines,
  sessions,
  weeklyPlan,
  activeProgram,
  tasks = [],
  calisthenicsLogs,
  customExercises = [],
  weightUnit,
  weekStart = 'monday',
  illustrationStyle = 'hybrid',
  onUpdateIllustrationStyle,
  linkedTask,
  onSaveWeeklyPlan,
  onUpdateActiveProgram,
  onSaveRoutine,
  onDeleteRoutine,
  onSaveSession,
  onUpdateSession,
  onDeleteSession,
  onSaveCalisthenics,
  onDeleteCalisthenics,
  onSaveCustomExercise,
  onDeleteCustomExercise,
  onStartLinkedTask,
  onCompleteLinkedTask,
  onAbandonLinkedTask,
  onOpenCardStudio,
  returnRouteLabel = 'Tasks',
  onBack,
}) => {
  const unitMult = weightUnit === 'lb' ? 2.20462 : 1;
  const toDisplayWeight = (kg: number) => Math.round(kg * unitMult * 10) / 10;

  const initialDraft = useMemo(() => loadWorkspaceDraft<GymDraft>('gym'), []);

  const [tab, setTab] = useState<GymViewTab>(() => (initialDraft ? 'active' : 'dashboard'));
  const [tabHistory, setTabHistory] = useState<GymViewTab[]>(() =>
    initialDraft ? ['dashboard', 'active'] : ['dashboard']
  );
  const [summaryReturnTab, setSummaryReturnTab] = useState<'weekly' | 'routines' | 'dashboard'>(
    'dashboard'
  );
  const [hasWorkoutInProgress, setHasWorkoutInProgress] = useState<boolean>(() => Boolean(initialDraft));
  const [routineName, setRoutineName] = useState(() => initialDraft?.routineName || 'Custom Strength');
  const [sessionMeta, setSessionMeta] = useState<{
    routineId?: string;
    plannedDay?: WeekdayKey;
    scheduledDate?: string;
    fromWeeklyPlan?: boolean;
  }>(() => ({
    routineId: initialDraft?.routineId,
    plannedDay: initialDraft?.plannedDay,
    scheduledDate: initialDraft?.scheduledDate,
    fromWeeklyPlan: initialDraft?.fromWeeklyPlan,
  }));
  const [exercises, setExercises] = useState<WorkoutExercise[]>(() => initialDraft?.exercises || []);
  const [sessionNotes, setSessionNotes] = useState(() => initialDraft?.notes || '');
  const [sessionStarted, setSessionStarted] = useState<boolean>(() =>
    Boolean(initialDraft?.sessionStarted ?? initialDraft?.sessionActive)
  );
  const [sessionSec, setSessionSec] = useState(() => {
    if (!initialDraft) return 0;
    if (initialDraft.sessionActive && initialDraft.lastTickAt) {
      const delta = Math.max(0, Math.floor((Date.now() - initialDraft.lastTickAt) / 1000));
      return initialDraft.sessionSec + Math.min(delta, 7200);
    }
    return initialDraft.sessionSec;
  });
  const [sessionActive, setSessionActive] = useState<boolean>(() => Boolean(initialDraft?.sessionActive));
  const [routineBuilderOpen, setRoutineBuilderOpen] = useState(false);
  const [editingRoutineTarget, setEditingRoutineTarget] = useState<GymRoutine | null>(null);

  // Rest countdown state
  const [restRemaining, setRestRemaining] = useState(0);
  const [restTarget, setRestTarget] = useState(60);
  const [restPaused, setRestPaused] = useState(false);

  // Per-set timed-hold mini timer
  const [activeHoldSetId, setActiveHoldSetId] = useState<string | null>(null);
  const [holdSecLive, setHoldSecLive] = useState(0);

  // Expandable form info & notes on active exercises
  const [expandedInfoId, setExpandedInfoId] = useState<string | null>(null);
  const [expandedNotesId, setExpandedNotesId] = useState<string | null>(null);

  // Dashboard offline workout suggestion panel
  const [suggestionOpen, setSuggestionOpen] = useState(false);
  const [sugGoal, setSugGoal] = useState<string>('auto');
  const [sugEquip, setSugEquip] = useState<EquipmentProfile>('full_gym');
  const [sugMinutes, setSugMinutes] = useState<number>(45);
  const [suggestionDismissed, setSuggestionDismissed] = useState(false);

  // Offline Exercise Library filters & custom creator
  const [libSearch, setLibSearch] = useState('');
  const [libMuscle, setLibMuscle] = useState('All');
  const [libEquip, setLibEquip] = useState('All');
  const [libCategory, setLibCategory] = useState('All');
  const [libDifficulty, setLibDifficulty] = useState('All');
  const [libGoal, setLibGoal] = useState<'All' | ExerciseGoalId>('All');
  const [plansSubTab, setPlansSubTab] = useState<'my_plans' | 'discover'>('my_plans');
  const [curatedFilter, setCuratedFilter] = useState<'all' | CuratedRoutineGroup>('all');
  const [guidelineExercise, setGuidelineExercise] = useState<ExerciseDefinition | null>(null);
  const [customFormOpen, setCustomFormOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState('Chest');
  const [customEquip, setCustomEquip] = useState<ExerciseEquipment>('Dumbbell');
  const [customMode, setCustomMode] = useState<ExerciseInputMode>('weight_reps');
  const [customRest, setCustomRest] = useState('75');
  const [customGuide, setCustomGuide] = useState('');

  // Integrated Push-Up / Pull-Up rep tracker inside Exercises tab
  const [calTrackerOpen, setCalTrackerOpen] = useState(false);
  const [calEx, setCalEx] = useState<'pushup' | 'pullup'>('pushup');
  const [calVar, setCalVar] = useState('Standard');

  // Baseline signature of loaded routine/plan to detect meaningful edits (Scenario D)
  const [originalPlanSignature, setOriginalPlanSignature] = useState<string>(() =>
    initialDraft
      ? initialDraft.originalPlanSignature ||
        serializePlanSignature(initialDraft.routineName || 'Custom Strength', initialDraft.exercises || [])
      : ''
  );
  const [activePlanSaved, setActivePlanSaved] = useState(false);
  const [activeUpdateConfirmOpen, setActiveUpdateConfirmOpen] = useState(false);
  const [savedSuggestionKeys, setSavedSuggestionKeys] = useState<Record<string, boolean>>({});

  // Post-workout summary & history editing
  const [completedSummary, setCompletedSummary] = useState<{
    session: GymSession;
    prs: string[];
    totalReps: number;
    completedSets: number;
    sourceRoutineId?: string;
    fromWeeklyPlan?: boolean;
    plannedDay?: WeekdayKey;
    scheduledDate?: string;
    modifiedFromOriginal: boolean;
    fullModifiedExercises: WorkoutExercise[];
    routineSignature: string;
  } | null>(null);
  const [summaryRoutineSaved, setSummaryRoutineSaved] = useState(false);
  const [summaryRoutineUpdated, setSummaryRoutineUpdated] = useState(false);
  const [summaryUpdateConfirmOpen, setSummaryUpdateConfirmOpen] = useState(false);
  const [summaryWeeklyUpdated, setSummaryWeeklyUpdated] = useState(false);
  const [summaryWeeklyUpdateConfirmOpen, setSummaryWeeklyUpdateConfirmOpen] = useState(false);
  const [editingSessionId, setEditingSessionId] = useState<string | null>(null);
  const [editRoutineName, setEditRoutineName] = useState('');
  const [editSessionNotes, setEditSessionNotes] = useState('');
  const [feedbackBanner, setFeedbackBanner] = useState('');

  const allLibraryExercises = useMemo(
    () => [...customExercises, ...BUNDLED_EXERCISE_LIBRARY],
    [customExercises]
  );

  // Elapsed workout clock tick
  useEffect(() => {
    if (!sessionActive) return;
    const id = window.setInterval(() => setSessionSec((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [sessionActive]);

  // Rest timer countdown + native notification shade sync
  useEffect(() => {
    if (restRemaining <= 0 || restPaused) {
      void stopNativeRestTimer();
      return;
    }
    const id = window.setInterval(() => {
      setRestRemaining((r) => {
        if (r <= 1) {
          playRestCompleteBeep();
          vibratePattern([150, 80, 150]);
          void stopNativeRestTimer();
          return 0;
        }
        return r - 1;
      });
    }, 1000);
    return () => window.clearInterval(id);
  }, [restRemaining > 0, restPaused]);

  // Timed hold mini stopwatch
  useEffect(() => {
    if (!activeHoldSetId) return;
    const id = window.setInterval(() => setHoldSecLive((s) => s + 1), 1000);
    return () => window.clearInterval(id);
  }, [activeHoldSetId]);

  // Persist active workout draft reliably to localStorage (preserves prepared & started states)
  useEffect(() => {
    if (!hasWorkoutInProgress) return;
    const draft: GymDraft = {
      routineName,
      routineId: sessionMeta.routineId,
      plannedDay: sessionMeta.plannedDay,
      scheduledDate: sessionMeta.scheduledDate,
      fromWeeklyPlan: sessionMeta.fromWeeklyPlan,
      originalPlanSignature: originalPlanSignature || undefined,
      exercises,
      sessionSec,
      sessionActive,
      sessionStarted,
      lastTickAt: Date.now(),
      startedAt: initialDraft?.startedAt || new Date().toISOString(),
      linkedTaskId: linkedTask?.id,
      notes: sessionNotes,
      updatedAt: new Date().toISOString(),
    };
    saveWorkspaceDraft('gym', draft);
  }, [hasWorkoutInProgress, routineName, sessionMeta, originalPlanSignature, exercises, sessionSec, sessionActive, sessionStarted, sessionNotes, linkedTask?.id, initialDraft?.startedAt]);

  // Personal Records Map across all recorded gymSessions
  const liftRecords = useMemo(() => {
    const map = new Map<string, { bestWeightKg: number; bestEst1RmKg: number; bestReps: number; bestHoldSec: number; lastText: string }>();
    for (const sess of sessions) {
      for (const ex of sess.exercises) {
        const key = ex.name.trim().toLowerCase();
        const cur = map.get(key) || {
          bestWeightKg: 0,
          bestEst1RmKg: 0,
          bestReps: 0,
          bestHoldSec: 0,
          lastText: '',
        };
        let sessionBestText = cur.lastText;
        let sessionBestScore = -1;
        for (const s of ex.sets) {
          if (!s.completed && s.weightKg === 0 && s.reps === 0 && !s.durationSec) continue;
          if (s.weightKg > cur.bestWeightKg) cur.bestWeightKg = s.weightKg;
          const e1rm = estimateOneRmKg(s.weightKg, s.reps);
          if (e1rm > cur.bestEst1RmKg) cur.bestEst1RmKg = e1rm;
          if (s.reps > cur.bestReps) cur.bestReps = s.reps;
          if ((s.durationSec || 0) > cur.bestHoldSec) cur.bestHoldSec = s.durationSec || 0;

          const score = (s.weightKg || 1) * Math.max(s.reps, s.durationSec || 0);
          if (score > sessionBestScore) {
            sessionBestScore = score;
            if (s.durationSec && s.durationSec > 0 && s.reps === 0) {
              sessionBestText = `${s.durationSec}s hold`;
            } else if (s.weightKg > 0) {
              sessionBestText = `${toDisplayWeight(s.weightKg)}${weightUnit} × ${s.reps}`;
            } else if (s.reps > 0) {
              sessionBestText = `${s.reps} reps`;
            }
          }
        }
        cur.lastText = sessionBestText;
        map.set(key, cur);
      }
    }
    return map;
  }, [sessions, weightUnit]);

  // 7-day volume analytics
  const volumeStats = useMemo(() => {
    const now = Date.now();
    const weekMs = 7 * 86400000;
    let last7Kg = 0;
    let prev7Kg = 0;
    let last7Count = 0;
    for (const s of sessions) {
      const age = now - new Date(s.createdAt).getTime();
      if (age >= 0 && age <= weekMs) {
        last7Kg += s.totalVolumeKg || 0;
        last7Count++;
      } else if (age > weekMs && age <= weekMs * 2) {
        prev7Kg += s.totalVolumeKg || 0;
      }
    }
    return { last7Kg, prev7Kg, last7Count };
  }, [sessions]);

  const offlineSuggestion = useMemo(
    () =>
      buildOfflineGymRecommendation(
        { gymSessions: sessions, calisthenicsLogs, runs: [] },
        {
          goal: sugGoal === 'auto' ? undefined : (sugGoal as GymGoalType),
          equipment: sugEquip,
          availableMinutes: sugMinutes,
        }
      ),
    [sessions, calisthenicsLogs, sugGoal, sugEquip, sugMinutes]
  );

  const navigateTab = (next: GymViewTab, options?: { replaceCurrent?: boolean }) => {
    setTab(next);
    setTabHistory((prev) => pushTabHistory(prev, next, options));
  };

  /**
   * Opens a workout plan, routine, or custom canvas in a PREPARED (ready) state.
   * Never auto-starts the session timer — user presses "Start Session" when ready.
   */
  const activeSourceRoutine = useMemo(
    () => (sessionMeta.routineId ? routines.find((r) => r.id === sessionMeta.routineId) : undefined),
    [routines, sessionMeta.routineId]
  );

  const currentWorkoutSignature = useMemo(
    () => serializePlanSignature(routineName, exercises),
    [routineName, exercises]
  );

  const isActiveWorkoutModified = Boolean(
    originalPlanSignature && currentWorkoutSignature !== originalPlanSignature
  );

  const activeMatchesExistingRoutine = useMemo(
    () => routines.some((r) => serializePlanSignature(r.name, r.exercises) === currentWorkoutSignature),
    [routines, currentWorkoutSignature]
  );

  const prepareWorkoutSession = (
    name: string,
    starterExercises: WorkoutExercise[],
    meta?: {
      routineId?: string;
      plannedDay?: WeekdayKey;
      scheduledDate?: string;
      fromWeeklyPlan?: boolean;
    }
  ) => {
    setRoutineName(name);
    setSessionMeta(meta || {});
    setExercises(starterExercises);
    setOriginalPlanSignature(serializePlanSignature(name, starterExercises));
    setActivePlanSaved(false);
    setActiveUpdateConfirmOpen(false);
    setSummaryRoutineSaved(false);
    setSummaryRoutineUpdated(false);
    setSummaryUpdateConfirmOpen(false);
    setSummaryWeeklyUpdated(false);
    setSummaryWeeklyUpdateConfirmOpen(false);
    setSessionSec(0);
    setSessionNotes('');
    setSessionActive(false);
    setSessionStarted(false);
    setHasWorkoutInProgress(true);
    setRestRemaining(0);
    navigateTab('active');
  };

  const startSessionClock = () => {
    if (!hasWorkoutInProgress) setHasWorkoutInProgress(true);
    setSessionStarted(true);
    setSessionActive(true);
    if (linkedTask && linkedTask.status === 'pending') {
      onStartLinkedTask?.(linkedTask.id);
    }
  };

  const prepareDayWorkoutFromPlan = (dayPlan: WeeklyWorkoutDay, dateKey: string) => {
    const freshExercises = cloneExercisesFreshForWorkout(dayPlan.exercises, sessions);
    prepareWorkoutSession(dayPlan.label || `${WEEKDAY_META[dayPlan.day].label} Workout`, freshExercises, {
      routineId: dayPlan.routineId,
      plannedDay: dayPlan.day,
      scheduledDate: dateKey,
      fromWeeklyPlan: true,
    });
  };

  const startQuickCompoundWorkout = () => {
    const starterNames = ['Barbell Bench Press', 'Back Squat', 'Barbell Bent-Over Row', 'Plank Hold'];
    const starterEx: WorkoutExercise[] = starterNames.map((nm) => {
      const def = inferExerciseDefinition(nm, customExercises);
      const prev = liftRecords.get(def.name.toLowerCase());
      const defaultW = def.inputMode === 'weight_reps' ? Math.max(0, Math.round((prev?.bestWeightKg || 20) * 0.8)) : 0;
      return {
        id: makeId('ex'),
        name: def.name,
        muscleGroup: def.muscleGroup,
        equipment: def.equipment,
        inputMode: def.inputMode,
        restSeconds: def.restSeconds,
        sets: [
          {
            id: makeId('s'),
            type: 'warmup',
            weightKg: Math.round(defaultW * 0.6),
            reps: def.inputMode === 'timed_hold' ? 0 : 10,
            durationSec: def.inputMode === 'timed_hold' ? 30 : undefined,
            completed: false,
            variation: def.variations?.[0],
          },
          {
            id: makeId('s'),
            type: 'working',
            weightKg: defaultW,
            reps: def.inputMode === 'timed_hold' ? 0 : 8,
            durationSec: def.inputMode === 'timed_hold' ? 45 : undefined,
            completed: false,
            variation: def.variations?.[0],
          },
        ],
      };
    });
    prepareWorkoutSession('Compound Strength Starter', starterEx);
  };

  const startEmptyWorkout = () => {
    prepareWorkoutSession('Custom Strength Session', []);
  };

  const discardDraftSession = () => {
    clearWorkspaceDraft('gym');
    setHasWorkoutInProgress(false);
    setSessionActive(false);
    setSessionStarted(false);
    setSessionSec(0);
    setSessionMeta({});
    setExercises([]);
    setRestRemaining(0);
    setTab('dashboard');
    setTabHistory(['dashboard']);
  };

  const addExerciseToWorkout = (def: ExerciseDefinition) => {
    const prev = liftRecords.get(def.name.toLowerCase());
    const newEx: WorkoutExercise = {
      id: makeId('ex'),
      name: def.name,
      muscleGroup: def.muscleGroup,
      equipment: def.equipment,
      inputMode: def.inputMode,
      restSeconds: def.restSeconds,
      sets: [
        {
          id: makeId('s'),
          type: 'working',
          weightKg: def.inputMode === 'weight_reps' ? prev?.bestWeightKg || 0 : 0,
          reps: def.inputMode === 'timed_hold' ? 0 : 10,
          durationSec: def.inputMode === 'timed_hold' ? 45 : undefined,
          completed: false,
          variation: def.variations?.[0],
        },
      ],
    };
    setExercises((prevList) => [...prevList, newEx]);
    if (!hasWorkoutInProgress) {
      setRoutineName('Custom Strength Session');
      setHasWorkoutInProgress(true);
    }
    setFeedbackBanner(`Added ${def.name} to workout`);
    window.setTimeout(() => setFeedbackBanner(''), 2500);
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
      prev.map((ex) => {
        if (ex.id !== exId) return ex;
        return {
          ...ex,
          sets: ex.sets.map((s) => (s.id === setId ? { ...s, ...patch } : s)),
        };
      })
    );
  };

  const totalVolumeKg = useMemo(() => {
    return exercises.reduce(
      (sum, ex) =>
        sum +
        ex.sets
          .filter((s) => s.completed)
          .reduce(
            (es, s) => es + Math.max(0, s.assisted ? 0 : s.weightKg) * Math.max(0, s.reps),
            0
          ),
      0
    );
  }, [exercises]);

  const completedSetsTotal = useMemo(
    () => exercises.reduce((sum, ex) => sum + ex.sets.filter((s) => s.completed).length, 0),
    [exercises]
  );

  const totalSetsCount = useMemo(
    () => exercises.reduce((sum, ex) => sum + ex.sets.length, 0),
    [exercises]
  );

  const finishWorkout = () => {
    if (completedSetsTotal === 0) {
      setFeedbackBanner('Mark at least one set completed before finishing your workout.');
      window.setTimeout(() => setFeedbackBanner(''), 3500);
      return;
    }

    // Detect genuine PRs compared against prior recorded sessions
    const achievedPrs: string[] = [];
    let totalReps = 0;

    for (const ex of exercises) {
      const prevRec = liftRecords.get(ex.name.trim().toLowerCase());
      let exBestW = 0;
      let exBest1Rm = 0;
      let exBestReps = 0;
      let exBestHold = 0;

      for (const s of ex.sets) {
        if (!s.completed) continue;
        totalReps += Math.max(0, s.reps);
        if (!s.assisted && s.weightKg > exBestW) exBestW = s.weightKg;
        const e1rm = !s.assisted ? estimateOneRmKg(s.weightKg, s.reps) : 0;
        if (e1rm > exBest1Rm) exBest1Rm = e1rm;
        if (s.reps > exBestReps) exBestReps = s.reps;
        if ((s.durationSec || 0) > exBestHold) exBestHold = s.durationSec || 0;
      }

      if (exBestW > 0 && (!prevRec || exBestW > prevRec.bestWeightKg)) {
        achievedPrs.push(`${ex.name}: ${toDisplayWeight(exBestW)} ${weightUnit} max weight`);
      } else if (exBest1Rm > 0 && prevRec && exBest1Rm > prevRec.bestEst1RmKg + 0.5) {
        achievedPrs.push(`${ex.name}: ${toDisplayWeight(exBest1Rm)} ${weightUnit} est. 1RM`);
      } else if (exBestHold > 0 && (!prevRec || exBestHold > prevRec.bestHoldSec)) {
        achievedPrs.push(`${ex.name}: ${exBestHold}s hold record`);
      } else if (exBestReps > 0 && exBestW === 0 && (!prevRec || exBestReps > prevRec.bestReps)) {
        achievedPrs.push(`${ex.name}: ${exBestReps} reps set PR`);
      }
    }

    const todayKey = todayISO();
    const savedSession: GymSession = {
      id: makeId('gym'),
      taskId: linkedTask?.id,
      routineId: sessionMeta.routineId,
      plannedDay: sessionMeta.plannedDay || getWeekdayKeyForDate(todayKey),
      scheduledDate: sessionMeta.scheduledDate || todayKey,
      fromWeeklyPlan: sessionMeta.fromWeeklyPlan,
      routineName: routineName.trim() || 'Strength Session',
      durationSec: Math.max(0, sessionSec),
      totalVolumeKg: Math.round(totalVolumeKg),
      exercises: exercises.filter((e) => e.sets.some((s) => s.completed)),
      personalRecords: achievedPrs,
      notes: sessionNotes.trim() || undefined,
      createdAt: new Date().toISOString(),
    };

    const priorTab = tabHistory.length >= 2 ? tabHistory[tabHistory.length - 2] : 'dashboard';
    const returnTarget: 'weekly' | 'routines' | 'dashboard' = sessionMeta.fromWeeklyPlan
      ? 'weekly'
      : priorTab === 'weekly' || priorTab === 'routines'
      ? priorTab
      : 'dashboard';
    setSummaryReturnTab(returnTarget);

    const sigNow = serializePlanSignature(
      routineName.trim() || 'Strength Session',
      exercises
    );
    const modifiedFromOriginal = Boolean(
      originalPlanSignature && sigNow !== originalPlanSignature
    );
    const sourceRoutineIdForSummary = sessionMeta.routineId;
    const fromWeeklyPlanForSummary = Boolean(sessionMeta.fromWeeklyPlan);
    const plannedDayForSummary = sessionMeta.plannedDay;
    const scheduledDateForSummary = sessionMeta.scheduledDate;
    const fullModifiedForRoutine = cleanExercisesForRoutine(exercises);

    onSaveSession(savedSession, linkedTask?.id);
    clearWorkspaceDraft('gym');
    setHasWorkoutInProgress(false);
    setSessionActive(false);
    setSessionStarted(false);
    setSessionSec(0);
    setSessionMeta({});
    setOriginalPlanSignature('');
    setActiveUpdateConfirmOpen(false);
    setRestRemaining(0);
    setSummaryRoutineSaved(false);
    setSummaryRoutineUpdated(false);
    setSummaryUpdateConfirmOpen(false);
    setSummaryWeeklyUpdated(false);
    setSummaryWeeklyUpdateConfirmOpen(false);
    setCompletedSummary({
      session: savedSession,
      prs: achievedPrs,
      totalReps,
      completedSets: completedSetsTotal,
      sourceRoutineId: sourceRoutineIdForSummary,
      fromWeeklyPlan: fromWeeklyPlanForSummary,
      plannedDay: plannedDayForSummary,
      scheduledDate: scheduledDateForSummary,
      modifiedFromOriginal,
      fullModifiedExercises: fullModifiedForRoutine,
      routineSignature: sigNow,
    });
    setTab('summary');
    setTabHistory(() =>
      returnTarget === 'dashboard' ? ['dashboard', 'summary'] : ['dashboard', returnTarget, 'summary']
    );
  };

  // Filtered Offline Library (deduplicated + goal-aware)
  const filteredLibrary = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    const seen = new Set<string>();
    return allLibraryExercises.filter((ex) => {
      if (seen.has(ex.id)) return false;
      if (libMuscle !== 'All' && ex.muscleGroup !== libMuscle) return false;
      if (libEquip !== 'All' && ex.equipment !== libEquip) return false;
      if (libDifficulty !== 'All' && (ex.difficulty || 'beginner') !== libDifficulty) return false;
      if (libCategory !== 'All') {
        if (libCategory === 'shoulder_mobility') {
          const isShoulderMob =
            (ex.muscleGroup === 'Shoulders' || /shoulder|scapular|doorway|cross-body|thread|thoracic/i.test(ex.name)) &&
            (ex.category === 'mobility' || ex.category === 'flexibility' || ex.category === 'rehab_education');
          if (!isShoulderMob) return false;
        } else if (ex.category !== libCategory) {
          return false;
        }
      }
      const exGoals = getExerciseGoals(ex);
      if (libGoal !== 'All' && !exGoals.includes(libGoal)) return false;
      if (
        q &&
        !ex.name.toLowerCase().includes(q) &&
        !ex.muscleGroup.toLowerCase().includes(q) &&
        !ex.equipment.toLowerCase().includes(q) &&
        !(ex.category || '').toLowerCase().includes(q) &&
        !(ex.secondaryMuscles || []).some((sm) => sm.toLowerCase().includes(q)) &&
        !exGoals.some((gid) => {
          const meta = EXERCISE_GOAL_META[gid];
          return (
            meta.label.toLowerCase().includes(q) || meta.shortLabel.toLowerCase().includes(q)
          );
        })
      ) {
        return false;
      }
      seen.add(ex.id);
      return true;
    });
  }, [allLibraryExercises, libSearch, libMuscle, libEquip, libCategory, libDifficulty, libGoal]);

  const handleSaveCustomExercise = () => {
    if (!customName.trim()) return;
    const def: ExerciseDefinition = {
      id: makeId('cex'),
      name: customName.trim(),
      muscleGroup: customMuscle,
      equipment: customEquip,
      inputMode: customMode,
      restSeconds: Math.max(15, parseInt(customRest, 10) || 75),
      instructions: customGuide.trim()
        ? customGuide
            .split('\n')
            .map((l) => l.trim())
            .filter(Boolean)
        : undefined,
      isCustom: true,
    };
    onSaveCustomExercise?.(def);
    setCustomName('');
    setCustomGuide('');
    setCustomFormOpen(false);
    setFeedbackBanner(`Saved custom exercise "${def.name}"`);
    window.setTimeout(() => setFeedbackBanner(''), 2500);
  };

  // Calisthenics totals & logging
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

  const logCalisthenics = (
    sets: number[],
    loadType: 'bodyweight' | 'weighted' | 'assisted',
    rawLoad: number
  ) => {
    if (sets.length === 0) return;
    onSaveCalisthenics(
      {
        id: makeId('cal'),
        taskId: linkedTask?.id,
        exercise: calEx,
        variation: calVar,
        loadType,
        loadKg: loadType === 'bodyweight' ? 0 : Math.round((rawLoad / unitMult) * 10) / 10,
        sets,
        date: today,
        createdAt: new Date().toISOString(),
      },
      linkedTask?.id
    );
    setFeedbackBanner(
      `Logged ${sets.reduce((a, b) => a + b, 0)} ${calEx === 'pushup' ? 'push-ups' : 'pull-ups'} (${calVar})!`
    );
    window.setTimeout(() => setFeedbackBanner(''), 2500);
  };

  const openCalisthenicsTrackerFor = (ex: ExerciseDefinition) => {
    const kind = getCalisthenicsTrackerKind(ex);
    if (!kind) return;
    setCalEx(kind);
    setCalVar(resolveCalisthenicsVariation(ex));
    setCalTrackerOpen(true);
    setGuidelineExercise(null);
    if (tab !== 'library') {
      navigateTab('library');
    }
    window.setTimeout(() => {
      document.getElementById('calisthenics-inline-tracker')?.scrollIntoView({
        behavior: 'smooth',
        block: 'nearest',
      });
    }, 60);
  };

  const handleAdoptProgram = (
    program: WorkoutProgramDefinition,
    mode: 'added_to_routines' | 'replaced_weekly'
  ) => {
    const nowIso = new Date().toISOString();
    const prevHistory = activeProgram?.history || [];
    const prevCompletedCount = activeProgram
      ? sessions.filter(
          (s) => s.programId === activeProgram.programId || s.createdAt >= activeProgram.adoptedAt
        ).length
      : 0;
    const closedHistory =
      activeProgram && activeProgram.programId !== program.id
        ? [
            {
              programId: activeProgram.programId,
              programName: activeProgram.programName,
              adoptedAt: activeProgram.adoptedAt,
              endedAt: nowIso,
              completedSessionsCount: prevCompletedCount,
              status: 'switched' as const,
            },
            ...prevHistory,
          ].slice(0, 12)
        : prevHistory;

    if (mode === 'added_to_routines') {
      const generated = buildRoutinesFromProgram(program);
      for (const rt of generated) {
        onSaveRoutine(rt);
      }
      onUpdateActiveProgram?.({
        programId: program.id,
        programName: program.name,
        adoptedAt: nowIso,
        status: 'active',
        adoptionMode: 'added_to_routines',
        targetSessionsPerWeek: program.weeklyFrequency,
        baselineSessionCount: sessions.length,
        history: closedHistory,
        updatedAt: nowIso,
      });
      setPlansSubTab('my_plans');
      setFeedbackBanner(
        `Added ${generated.length} workout days from "${program.name}" to My Plans without overwriting existing routines.`
      );
      window.setTimeout(() => setFeedbackBanner(''), 3500);
      return;
    }

    if (onSaveWeeklyPlan) {
      const nextWeekly = buildWeeklyPlanFromProgram(program, true);
      onSaveWeeklyPlan(nextWeekly);
    }
    onUpdateActiveProgram?.({
      programId: program.id,
      programName: program.name,
      adoptedAt: nowIso,
      status: 'active',
      adoptionMode: 'replaced_weekly',
      targetSessionsPerWeek: program.weeklyFrequency,
      baselineSessionCount: sessions.length,
      history: closedHistory,
      updatedAt: nowIso,
    });
    setFeedbackBanner(
      `Applied "${program.name}" to your Weekly Schedule. Your custom plans and history remain intact.`
    );
    window.setTimeout(() => setFeedbackBanner(''), 3500);
    navigateTab('weekly');
  };

  const todayWeekdayKey = getWeekdayKeyForDate(today);
  const weekOrder = getWeekdayOrder(weekStart);
  const weekDates = useMemo(() => getCurrentWeekDates(weekStart, today), [weekStart, today]);
  const todayPlanDay = weeklyPlan?.days[todayWeekdayKey];
  const todayPlanStatus = useMemo(
    () => isPlanDayCompletedOnDate(today, sessions, tasks, todayPlanDay),
    [today, sessions, tasks, todayPlanDay]
  );

  const GYM_TAB_LABELS: Record<GymViewTab, string> = {
    dashboard: 'Dashboard',
    weekly: 'Weekly Plan',
    active: 'Workout',
    library: 'Exercises',
    routines: 'Plans',
    history: 'History',
    summary: 'Summary',
  };

  const summaryReturnLabel =
    summaryReturnTab === 'weekly'
      ? 'Weekly Plan'
      : summaryReturnTab === 'routines'
      ? 'Plans'
      : 'Dashboard';

  const handleGymBack = (): boolean => {
    if (tab === 'library' && customFormOpen) {
      setCustomFormOpen(false);
      return true;
    }
    if (tab === 'library' && calTrackerOpen) {
      setCalTrackerOpen(false);
      return true;
    }
    if (tab === 'active' && expandedInfoId) {
      setExpandedInfoId(null);
      return true;
    }
    if (tab === 'active' && expandedNotesId) {
      setExpandedNotesId(null);
      return true;
    }
    if (tab === 'history' && editingSessionId) {
      setEditingSessionId(null);
      return true;
    }
    if (tab === 'summary') {
      setTab(summaryReturnTab);
      setTabHistory(
        summaryReturnTab === 'dashboard' ? ['dashboard'] : ['dashboard', summaryReturnTab]
      );
      return true;
    }
    const popped = popTabHistory(tabHistory);
    if (popped) {
      setTabHistory(popped.nextStack);
      setTab(popped.target);
      return true;
    }
    if (tab !== 'dashboard') {
      setTab('dashboard');
      setTabHistory(['dashboard']);
      return true;
    }
    return false;
  };

  useBackInterceptor(true, 25, handleGymBack);

  const hasInternalSubView =
    (tab === 'library' && (customFormOpen || calTrackerOpen)) ||
    (tab === 'active' && (Boolean(expandedInfoId) || Boolean(expandedNotesId))) ||
    (tab === 'history' && Boolean(editingSessionId)) ||
    (tab === 'routines' && routineBuilderOpen);

  const canGoBackInternally = tab !== 'dashboard' || hasInternalSubView;

  const shellBackLabel = (() => {
    if (tab === 'library' && (customFormOpen || calTrackerOpen)) return 'Exercises';
    if (tab === 'active' && (expandedInfoId || expandedNotesId)) return 'Workout';
    if (tab === 'history' && editingSessionId) return 'History';
    if (tab === 'routines' && routineBuilderOpen) return 'Plans';
    if (tab === 'summary') return summaryReturnLabel;
    if (tabHistory.length > 1) return GYM_TAB_LABELS[tabHistory[tabHistory.length - 2]];
    if (tab !== 'dashboard') return 'Dashboard';
    return returnRouteLabel;
  })();

  return (
    <WorkspaceShell
      workspaceType="gym"
      appTitle="Strength & Gym"
      appSubtitle="Weekly Split · Custom Plans · Workouts · PRs"
      accentColor="#f97316"
      icon={<Dumbbell className="w-5 h-5" />}
      linkedTask={linkedTask}
      hasActiveSession={hasWorkoutInProgress && (sessionStarted || completedSetsTotal > 0)}
      activeSessionSummary={`"${routineName}" (${formatClock(sessionSec)} · ${completedSetsTotal} completed sets) is saved in your workout draft.`}
      canGoBackInternally={canGoBackInternally}
      backLabel={shellBackLabel}
      onCompleteLinkedTask={onCompleteLinkedTask}
      onAbandonLinkedTask={onAbandonLinkedTask}
      onDiscardActiveSession={discardDraftSession}
      onBack={() => {
        if (dispatchBackInterceptor(26)) return;
        if (!handleGymBack()) onBack();
      }}
      headerRight={
        hasWorkoutInProgress ? (
          <div className="flex items-center gap-2 font-mono-num text-xs">
            <span className="px-2.5 py-1.5 rounded-xl bg-orange-500/15 text-orange-400 font-semibold flex items-center gap-1.5">
              <Clock className="w-3.5 h-3.5" />
              {sessionStarted ? formatClock(sessionSec) : 'Ready'}
            </span>
          </div>
        ) : undefined
      }
    >
      {/* Top App Navigation */}
      <div className="flex gap-1.5 p-1 rounded-2xl bg-[var(--surface)] border border-[var(--border)] overflow-x-auto">
        {([
          { id: 'dashboard', label: 'Dashboard' },
          { id: 'weekly', label: 'Weekly Plan' },
          {
            id: 'active',
            label: hasWorkoutInProgress
              ? `Workout (${completedSetsTotal}/${totalSetsCount})`
              : 'Workout',
          },
          { id: 'routines', label: `Plans (${routines.length})` },
          { id: 'library', label: 'Exercises' },
          { id: 'history', label: `History (${sessions.length})` },
        ] as { id: GymViewTab; label: string }[]).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => navigateTab(t.id)}
            className={`min-h-[42px] px-3.5 rounded-xl text-xs font-medium whitespace-nowrap cursor-pointer transition-colors shrink-0 ${
              tab === t.id
                ? 'bg-orange-500 text-white'
                : 'text-[var(--muted)] hover:text-[var(--fg)]'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {feedbackBanner && (
        <div
          role="status"
          className="rounded-xl border border-orange-500/35 bg-orange-500/10 px-4 py-2.5 text-xs font-medium text-[var(--fg)] flex items-center justify-between gap-2"
        >
          <span>{feedbackBanner}</span>
          <button type="button" onClick={() => setFeedbackBanner('')} className="text-[var(--muted)] cursor-pointer">
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* 1. DASHBOARD */}
      {tab === 'dashboard' && (
        <div className="space-y-4">
          {hasWorkoutInProgress && (
            <div className="rounded-2xl border border-orange-500/45 bg-[var(--surface)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <div className="text-xs font-semibold text-orange-400">
                  {sessionStarted ? 'Session Active' : 'Workout Prepared (Timer Not Started)'}
                </div>
                <div className="font-display text-base font-semibold text-[var(--fg)] leading-snug break-words">
                  {routineName}
                </div>
                <div className="text-xs text-[var(--muted)] font-mono-num">
                  {formatClock(sessionSec)} · {exercises.length} exercises · {completedSetsTotal}/{totalSetsCount} sets completed
                </div>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => navigateTab('active')}
                  className="min-h-[44px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                >
                  <Play className="w-3.5 h-3.5" />
                  {sessionStarted ? 'Open Active Session' : 'Open Prepared Workout'}
                </button>
                <button
                  type="button"
                  onClick={discardDraftSession}
                  className="min-h-[44px] px-3 rounded-xl border border-[var(--border)] text-xs text-[var(--danger)] cursor-pointer"
                >
                  Discard
                </button>
              </div>
            </div>
          )}

          {/* Today's Pre-Planned Workout Hero Card */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
            {weeklyPlan && todayPlanDay ? (
              todayPlanDay.isRestDay ? (
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="space-y-1">
                    <div className="text-xs text-[var(--muted)]">
                      {WEEKDAY_META[todayWeekdayKey].label} · {weeklyPlan.name}
                    </div>
                    <h2 className="font-display text-lg font-semibold text-[var(--fg)]">
                      Today is a Rest & Recovery Day
                    </h2>
                    <p className="text-xs text-[var(--muted)]">
                      Scheduled rest helps rebuild strength for your upcoming training days.
                    </p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => navigateTab('weekly')}
                      className="min-h-[42px] px-4 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                    >
                      Edit Weekly Plan
                    </button>
                    <button
                      type="button"
                      onClick={startEmptyWorkout}
                      className="min-h-[42px] px-4 rounded-xl bg-[var(--surface-2)] text-xs font-semibold text-[var(--fg)] cursor-pointer"
                    >
                      Train Anyway
                    </button>
                  </div>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="flex items-center gap-2 text-xs text-[var(--muted)]">
                        <span>{WEEKDAY_META[todayWeekdayKey].label} · Today&apos;s Planned Workout</span>
                        {todayPlanStatus.completed && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-[var(--emerald)]">
                              <CheckCircle2 className="w-3.5 h-3.5" /> Done Today
                            </span>
                          </>
                        )}
                      </div>
                      <h2 className="font-display text-xl font-semibold text-[var(--fg)]">
                        {todayPlanDay.label}
                      </h2>
                      <p className="text-xs text-[var(--muted)] font-mono-num">
                        {todayPlanDay.exercises.length} exercises ·{' '}
                        {todayPlanDay.exercises.reduce((s, e) => s + e.sets.length, 0)} planned sets
                        {todayPlanDay.scheduledTime ? ` · ${todayPlanDay.scheduledTime}` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap gap-2 shrink-0">
                      {todayPlanStatus.completed ? (
                        <>
                          {todayPlanStatus.session && (
                            <button
                              type="button"
                              onClick={() => onOpenCardStudio('gym', todayPlanStatus.session)}
                              className="min-h-[42px] px-4 rounded-xl bg-[var(--emerald)] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                            >
                              <Share2 className="w-3.5 h-3.5" />
                              Share Today&apos;s Card
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => prepareDayWorkoutFromPlan(todayPlanDay, today)}
                            className="min-h-[42px] px-4 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                          >
                            Open Again
                          </button>
                        </>
                      ) : (
                        <>
                          <button
                            type="button"
                            onClick={() => {
                              if (hasWorkoutInProgress && sessionMeta.plannedDay === todayWeekdayKey) {
                                navigateTab('active');
                              } else {
                                prepareDayWorkoutFromPlan(todayPlanDay, today);
                              }
                            }}
                            className="min-h-[44px] px-5 rounded-xl bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                          >
                            <Play className="w-3.5 h-3.5" />
                            Open Today&apos;s Workout
                          </button>
                          <button
                            type="button"
                            onClick={() => navigateTab('weekly')}
                            className="min-h-[44px] px-4 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                          >
                            Edit Plan
                          </button>
                        </>
                      )}
                    </div>
                  </div>

                  {todayPlanDay.exercises.length > 0 && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-2 border-t border-[var(--border)] text-xs">
                      {todayPlanDay.exercises.slice(0, 6).map((ex, i) => (
                        <div key={ex.id} className="flex items-start justify-between gap-2 py-1 text-[var(--fg)]">
                          <span className="min-w-0 leading-snug break-words">
                            {i + 1}. {ex.name}
                          </span>
                          <span className="font-mono-num text-[11px] text-[var(--muted)] shrink-0">
                            {ex.sets.length} sets
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              )
            ) : (
              <div className="flex flex-wrap items-center justify-between gap-4">
                <div className="space-y-1 max-w-xl">
                  <h2 className="font-display text-lg font-semibold text-[var(--fg)]">
                    Plan Your Whole Week &amp; Custom Workouts
                  </h2>
                  <p className="text-xs text-[var(--muted)]">
                    Build custom splits for Monday–Sunday. When you open Today&apos;s planned workout, exercises stay ready and the timer waits until you press Start Session.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigateTab('weekly')}
                    className="min-h-[44px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Calendar className="w-4 h-4" />
                    Plan Weekly Split
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRoutineTarget(null);
                      setRoutineBuilderOpen(true);
                      navigateTab('routines');
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-[var(--border)] text-xs font-semibold text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-4 h-4" />
                    Create Workout Plan
                  </button>
                </div>
              </div>
            )}

            {/* 7-Day Week Overview Strip when a Weekly Plan exists */}
            {weeklyPlan && (
              <div className="pt-3 border-t border-[var(--border)] space-y-2">
                <div className="flex items-center justify-between text-xs">
                  <span className="font-medium text-[var(--fg)]">{weeklyPlan.name}</span>
                  <button
                    type="button"
                    onClick={() => navigateTab('weekly')}
                    className="text-orange-400 hover:underline cursor-pointer"
                  >
                    Manage week →
                  </button>
                </div>
                <div className="grid grid-cols-7 gap-1.5">
                  {weekOrder.map((dKey) => {
                    const day = weeklyPlan.days[dKey] || makeDefaultWeeklyDay(dKey);
                    const dDate = weekDates[dKey];
                    const isToday = dKey === todayWeekdayKey;
                    const done = !day.isRestDay && isPlanDayCompletedOnDate(dDate, sessions, tasks, day).completed;
                    return (
                      <button
                        key={dKey}
                        type="button"
                        onClick={() => navigateTab('weekly')}
                        className={`p-2 rounded-xl border text-center space-y-0.5 cursor-pointer transition-colors ${
                          isToday
                            ? 'border-orange-500 bg-orange-500/12'
                            : done
                            ? 'border-[var(--emerald)]/40 bg-[var(--emerald)]/10'
                            : 'border-[var(--border)] bg-[var(--surface-2)]/40'
                        }`}
                      >
                        <div className="text-[11px] font-semibold text-[var(--fg)]">
                          {WEEKDAY_META[dKey].short}
                        </div>
                        <div className="text-[10px] text-[var(--muted)] truncate">
                          {done ? 'Done' : day.isRestDay ? 'Rest' : day.label.split(' ')[0]}
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Primary Workout Launchers */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
            <button
              type="button"
              onClick={() => {
                setEditingRoutineTarget(null);
                setRoutineBuilderOpen(true);
                navigateTab('routines');
              }}
              className="rounded-2xl border border-orange-500/40 bg-orange-500/10 hover:bg-orange-500/15 p-4 text-left space-y-2 cursor-pointer transition-colors"
            >
              <div className="w-9 h-9 rounded-xl bg-orange-500 text-white flex items-center justify-center">
                <Plus className="w-5 h-5" />
              </div>
              <div className="font-display text-sm font-semibold text-[var(--fg)]">Create Workout Plan</div>
              <p className="text-xs text-[var(--muted)]">Build &amp; save custom exercises, sets, and weekly splits.</p>
            </button>

            <button
              type="button"
              onClick={() => navigateTab('weekly')}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-orange-500/40 p-4 text-left space-y-2 cursor-pointer transition-colors"
            >
              <div className="w-9 h-9 rounded-xl bg-[var(--surface-2)] text-orange-400 flex items-center justify-center">
                <Calendar className="w-5 h-5" />
              </div>
              <div className="font-display text-sm font-semibold text-[var(--fg)]">Weekly Planner</div>
              <p className="text-xs text-[var(--muted)]">Organize Monday–Sunday training and rest days.</p>
            </button>

            <button
              type="button"
              onClick={startEmptyWorkout}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-orange-500/40 p-4 text-left space-y-2 cursor-pointer transition-colors"
            >
              <div className="w-9 h-9 rounded-xl bg-[var(--surface-2)] text-[var(--accent-2)] flex items-center justify-center">
                <Flame className="w-5 h-5" />
              </div>
              <div className="font-display text-sm font-semibold text-[var(--fg)]">Freestyle Session</div>
              <p className="text-xs text-[var(--muted)]">Start an open canvas and pick lifts on the spot.</p>
            </button>

            <button
              type="button"
              onClick={() => navigateTab('library')}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-orange-500/40 p-4 text-left space-y-2 cursor-pointer transition-colors"
            >
              <div className="w-9 h-9 rounded-xl bg-[var(--surface-2)] text-[var(--emerald)] flex items-center justify-center">
                <BookOpen className="w-5 h-5" />
              </div>
              <div className="font-display text-sm font-semibold text-[var(--fg)]">Exercise Library</div>
              <p className="text-xs text-[var(--muted)]">
                {allLibraryExercises.length} movements · Form &amp; Custom builder
              </p>
            </button>
          </div>

          {/* 7-Day Volume & Activity */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-1">
              <div className="text-xs text-[var(--muted)]">7-Day Training Volume</div>
              <div className="font-mono-num text-2xl font-semibold text-[var(--fg)]">
                {Math.round(volumeStats.last7Kg * unitMult).toLocaleString()} {weightUnit}
              </div>
              <div className="text-xs text-[var(--muted)] font-mono-num">
                {volumeStats.last7Count} sessions · Prior 7d: {Math.round(volumeStats.prev7Kg * unitMult).toLocaleString()} {weightUnit}
              </div>
            </div>
            <button
              type="button"
              onClick={() => {
                setCalEx('pushup');
                setCalVar('Standard');
                setCalTrackerOpen(true);
                navigateTab('library');
              }}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-orange-500/40 transition-colors p-4 space-y-1 text-left cursor-pointer"
            >
              <div className="text-xs text-[var(--muted)]">Push-Ups Today</div>
              <div className="font-mono-num text-2xl font-semibold text-[var(--accent-2)]">
                {pushupTodayTotal} reps
              </div>
              <div className="text-xs text-[var(--muted)] font-mono-num">
                Best set: {pushupBestSet} · Log in Exercises
              </div>
            </button>
            <button
              type="button"
              onClick={() => {
                setCalEx('pullup');
                setCalVar('Standard Overhand');
                setCalTrackerOpen(true);
                navigateTab('library');
              }}
              className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-orange-500/40 transition-colors p-4 space-y-1 text-left cursor-pointer"
            >
              <div className="text-xs text-[var(--muted)]">Pull-Ups Today</div>
              <div className="font-mono-num text-2xl font-semibold text-[var(--gold)]">
                {pullupTodayTotal} reps
              </div>
              <div className="text-xs text-[var(--muted)] font-mono-num">
                Best set: {pullupBestSet} · Log in Exercises
              </div>
            </button>
          </div>

          {/* Personal Records Showcase */}
          {liftRecords.size > 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[var(--gold)]" />
                  Recorded Personal Records
                </h2>
                <span className="text-xs text-[var(--muted)]">{liftRecords.size} movements tracked</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2">
                {Array.from(liftRecords.entries())
                  .filter(([, rec]) => rec.bestWeightKg > 0 || rec.bestReps > 0 || rec.bestHoldSec > 0)
                  .slice(0, 6)
                  .map(([key, rec]) => (
                    <div
                      key={key}
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-medium text-[var(--fg)] capitalize truncate">{key}</div>
                        <div className="text-[11px] text-[var(--muted)] font-mono-num">
                          {rec.bestWeightKg > 0
                            ? `Est. 1RM ${toDisplayWeight(rec.bestEst1RmKg)} ${weightUnit}`
                            : rec.bestHoldSec > 0
                            ? `Best hold ${rec.bestHoldSec}s`
                            : `Best set ${rec.bestReps} reps`}
                        </div>
                      </div>
                      <span className="font-mono-num text-xs font-semibold text-[var(--gold)] shrink-0">
                        {rec.bestWeightKg > 0
                          ? `${toDisplayWeight(rec.bestWeightKg)} ${weightUnit}`
                          : rec.bestHoldSec > 0
                          ? `${rec.bestHoldSec}s`
                          : `${rec.bestReps}r`}
                      </span>
                    </div>
                  ))}
              </div>
            </div>
          )}

          {/* Optional Offline Workout Suggestions */}
          {!suggestionDismissed && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <button
                  type="button"
                  onClick={() => setSuggestionOpen((o) => !o)}
                  className="flex items-center gap-2 text-left cursor-pointer"
                >
                  <Sparkles className="w-4 h-4 text-orange-400 shrink-0" />
                  <div>
                    <div className="text-sm font-semibold text-[var(--fg)]">Offline Workout Suggestions</div>
                    <div className="text-[11px] text-[var(--muted)]">
                      Built locally from your history & equipment — optional starter template
                    </div>
                  </div>
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => setSuggestionOpen((o) => !o)}
                    aria-label="Toggle suggestions"
                    className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                  >
                    {suggestionOpen ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                  </button>
                  <button
                    type="button"
                    onClick={() => setSuggestionDismissed(true)}
                    aria-label="Dismiss suggestion"
                    className="min-w-[36px] min-h-[36px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {suggestionOpen && (
                <div className="space-y-3 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 text-xs">
                    <OptionSelect
                      label="Goal Focus"
                      value={sugGoal}
                      onChange={setSugGoal}
                      options={[
                        { value: 'auto', label: 'Auto (Balanced Recovery)' },
                        ...GYM_GOAL_TYPES.map((g) => ({ value: g, label: g })),
                      ]}
                      triggerClassName="min-h-[40px]"
                    />
                    <OptionSelect<EquipmentProfile>
                      label="Equipment"
                      value={sugEquip}
                      onChange={setSugEquip}
                      options={[
                        { value: 'full_gym', label: 'Full Gym' },
                        { value: 'dumbbells_only', label: 'Dumbbells & Bodyweight' },
                        { value: 'bodyweight_only', label: 'Bodyweight Only' },
                      ]}
                      triggerClassName="min-h-[40px]"
                    />
                    <OptionSelect
                      label="Time Available"
                      value={String(sugMinutes)}
                      onChange={(v) => setSugMinutes(Number(v))}
                      options={[
                        { value: '20', label: '20 min (Express)' },
                        { value: '30', label: '30 min' },
                        { value: '45', label: '45 min' },
                        { value: '60', label: '60 min' },
                      ]}
                      triggerClassName="min-h-[40px]"
                    />
                  </div>

                  <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3.5 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-sm font-semibold text-[var(--fg)]">{offlineSuggestion.title}</span>
                      <span className="text-[11px] font-mono-num text-[var(--muted)]">
                        {offlineSuggestion.exercises.length} exercises
                      </span>
                    </div>
                    <p className="text-xs text-[var(--muted)]">{offlineSuggestion.rationale}</p>
                    <div className="text-xs text-[var(--fg)] flex flex-wrap gap-x-2 gap-y-1">
                      {offlineSuggestion.exercises.map((e, i) => (
                        <span key={e.id}>
                          {i > 0 && '· '}
                          {e.name} ({e.sets.length} sets)
                        </span>
                      ))}
                    </div>
                  </div>

                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => prepareWorkoutSession(offlineSuggestion.title, offlineSuggestion.exercises)}
                      className="min-h-[42px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                    >
                      Load Into Workout
                    </button>
                    {(() => {
                      const sugSig = serializePlanSignature(
                        offlineSuggestion.title,
                        offlineSuggestion.exercises
                      );
                      const alreadySaved =
                        savedSuggestionKeys[sugSig] ||
                        routines.some((r) => serializePlanSignature(r.name, r.exercises) === sugSig);
                      if (alreadySaved) {
                        return (
                          <span className="min-h-[42px] px-4 rounded-xl border border-[var(--emerald)]/40 bg-[var(--emerald)]/10 text-xs font-medium text-[var(--emerald)] inline-flex items-center gap-1.5">
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Saved in My Plans
                          </span>
                        );
                      }
                      return (
                        <button
                          type="button"
                          onClick={() => {
                            onSaveRoutine({
                              id: makeId('rt'),
                              name: offlineSuggestion.title,
                              exercises: cleanExercisesForRoutine(offlineSuggestion.exercises),
                              updatedAt: new Date().toISOString(),
                            });
                            setSavedSuggestionKeys((prev) => ({ ...prev, [sugSig]: true }));
                            setFeedbackBanner(`Saved "${offlineSuggestion.title}" to My Plans`);
                            window.setTimeout(() => setFeedbackBanner(''), 2500);
                          }}
                          className="min-h-[42px] px-4 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                        >
                          Save as Plan
                        </button>
                      );
                    })()}
                  </div>
                </div>
              )}
            </div>
          )}

          {/* Recent Workouts Preview */}
          {sessions.length > 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
              <div className="flex items-center justify-between">
                <h2 className="font-display text-base font-semibold">Recent Workouts</h2>
                <button
                  type="button"
                  onClick={() => navigateTab('history')}
                  className="text-xs text-orange-400 hover:underline cursor-pointer"
                >
                  View all
                </button>
              </div>
              <div className="divide-y divide-[var(--border)]">
                {[...sessions]
                  .reverse()
                  .slice(0, 3)
                  .map((s) => (
                    <div key={s.id} className="py-2 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--fg)] leading-snug break-words">{s.routineName}</div>
                        <div className="text-xs text-[var(--muted)] font-mono-num">
                          {new Date(s.createdAt).toLocaleDateString()} · {s.exercises.length} exercises ·{' '}
                          {Math.round(s.totalVolumeKg * unitMult)} {weightUnit} · {Math.round(s.durationSec / 60)}m
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenCardStudio('gym', s)}
                        className="min-h-[32px] px-2.5 rounded-lg text-xs text-orange-400 hover:bg-orange-500/10 cursor-pointer shrink-0"
                      >
                        Card
                      </button>
                    </div>
                  ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2. ACTIVE WORKOUT */}
      {tab === 'active' && (
        <div className="space-y-4">
          {/* Interactive Rest Timer Banner */}
          {restRemaining > 0 && (
            <div className="sticky top-2 z-30 rounded-2xl border border-orange-500/50 bg-[var(--surface)] p-3.5 shadow-xl space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2.5">
                  <Timer className="w-5 h-5 text-orange-400 animate-pulse" />
                  <div>
                    <div className="text-xs text-[var(--muted)]">Rest Timer</div>
                    <div className="font-mono-num text-xl font-semibold text-[var(--fg)]">
                      {formatClock(restRemaining)}
                    </div>
                  </div>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setRestRemaining((r) => {
                        const next = Math.max(5, r - 15);
                        if (!restPaused) void startNativeRestTimer(next, 'Next Set');
                        return next;
                      })
                    }
                    className="min-h-[38px] px-2.5 rounded-lg bg-[var(--surface-2)] text-xs font-mono-num text-[var(--fg)] cursor-pointer"
                  >
                    -15s
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const next = restRemaining + 15;
                      setRestRemaining(next);
                      setRestTarget((t) => Math.max(t, next));
                      if (!restPaused) void startNativeRestTimer(next, 'Next Set');
                    }}
                    className="min-h-[38px] px-2.5 rounded-lg bg-[var(--surface-2)] text-xs font-mono-num text-[var(--fg)] cursor-pointer"
                  >
                    +15s
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setRestPaused((p) => {
                        const nextPaused = !p;
                        if (nextPaused) void stopNativeRestTimer();
                        else void startNativeRestTimer(restRemaining, 'Next Set');
                        return nextPaused;
                      })
                    }
                    className="min-h-[38px] px-3 rounded-lg bg-[var(--surface-2)] text-xs text-[var(--fg)] cursor-pointer"
                  >
                    {restPaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRestRemaining(0);
                      setRestPaused(false);
                      void stopNativeRestTimer();
                    }}
                    className="min-h-[38px] px-3 rounded-lg bg-orange-500 text-white text-xs font-medium flex items-center gap-1 cursor-pointer"
                  >
                    <SkipForward className="w-3.5 h-3.5" />
                    Skip
                  </button>
                </div>
              </div>
              <div className="w-full h-1.5 rounded-full bg-[var(--surface-2)] overflow-hidden">
                <div
                  className="h-full bg-orange-500 transition-all duration-300"
                  style={{ width: `${Math.min(100, Math.round((restRemaining / Math.max(1, restTarget)) * 100))}%` }}
                />
              </div>
            </div>
          )}

          {/* Workout Header Controls */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5">
              <div className="min-w-0 flex-1 space-y-0.5">
                {sessionMeta.fromWeeklyPlan && sessionMeta.plannedDay && (
                  <div className="text-[11px] font-medium text-orange-400">
                    {WEEKDAY_META[sessionMeta.plannedDay].label} Planned Workout
                    {sessionMeta.scheduledDate === today ? " · Today's Session" : ''}
                  </div>
                )}
                <input
                  type="text"
                  value={routineName}
                  onChange={(e) => setRoutineName(e.target.value)}
                  aria-label="Workout name"
                  className="w-full font-display text-lg font-semibold bg-transparent border-b border-transparent focus:border-orange-500 focus:outline-none text-[var(--fg)] min-w-0"
                />
              </div>
              <div className="flex flex-wrap items-center gap-1.5">
                {!sessionStarted ? (
                  <button
                    type="button"
                    onClick={startSessionClock}
                    className="min-h-[38px] px-3.5 rounded-xl bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-3.5 h-3.5" />
                    {sessionMeta.scheduledDate === today || sessionMeta.fromWeeklyPlan
                      ? "Start Today's Session"
                      : 'Start Session'}
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={() => setSessionActive((a) => !a)}
                    className="min-h-[38px] px-3 rounded-xl bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
                  >
                    {sessionActive ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                    {sessionActive ? 'Pause Clock' : 'Resume Clock'}
                  </button>
                )}
                {!sessionMeta.fromWeeklyPlan &&
                  !activeSourceRoutine &&
                  exercises.length > 0 &&
                  !activeMatchesExistingRoutine &&
                  !activePlanSaved && (
                    <button
                      type="button"
                      onClick={() => {
                        if (exercises.length === 0) return;
                        onSaveRoutine({
                          id: makeId('rt'),
                          name: routineName.trim() || 'Saved Plan',
                          exercises: cleanExercisesForRoutine(exercises),
                          updatedAt: new Date().toISOString(),
                        });
                        setActivePlanSaved(true);
                        setFeedbackBanner(`Saved "${routineName.trim() || 'Saved Plan'}" to My Plans`);
                        window.setTimeout(() => setFeedbackBanner(''), 2500);
                      }}
                      className="min-h-[38px] px-3 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                    >
                      Save Plan
                    </button>
                  )}
                {!sessionMeta.fromWeeklyPlan &&
                  activeSourceRoutine &&
                  isActiveWorkoutModified &&
                  exercises.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setActiveUpdateConfirmOpen((v) => !v)}
                      className="min-h-[38px] px-3 rounded-xl border border-orange-500/45 bg-orange-500/10 text-xs font-medium text-orange-300 cursor-pointer"
                    >
                      Update Routine
                    </button>
                  )}
                <button
                  type="button"
                  onClick={finishWorkout}
                  className="min-h-[38px] px-3.5 rounded-xl bg-[var(--emerald)] text-white text-xs font-semibold cursor-pointer"
                >
                  {sessionMeta.scheduledDate === today || sessionMeta.fromWeeklyPlan
                    ? `Complete Today (${completedSetsTotal}/${totalSetsCount})`
                    : `Complete (${completedSetsTotal}/${totalSetsCount})`}
                </button>
              </div>
            </div>

            {activeUpdateConfirmOpen && activeSourceRoutine && (
              <div className="rounded-xl border border-orange-500/40 bg-orange-500/10 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
                <span className="text-[var(--fg)]">
                  Update saved routine &ldquo;{activeSourceRoutine.name}&rdquo; with your current workout edits?
                </span>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      const clean = cleanExercisesForRoutine(exercises);
                      const nextName = routineName.trim() || activeSourceRoutine.name;
                      onSaveRoutine({
                        ...activeSourceRoutine,
                        name: nextName,
                        exercises: clean,
                        updatedAt: new Date().toISOString(),
                      });
                      setOriginalPlanSignature(serializePlanSignature(nextName, clean));
                      setActiveUpdateConfirmOpen(false);
                      setFeedbackBanner(`Updated saved routine "${nextName}"`);
                      window.setTimeout(() => setFeedbackBanner(''), 2500);
                    }}
                    className="min-h-[34px] px-3 rounded-lg bg-orange-500 text-white font-semibold cursor-pointer"
                  >
                    Confirm Update
                  </button>
                  <button
                    type="button"
                    onClick={() => setActiveUpdateConfirmOpen(false)}
                    className="min-h-[34px] px-3 rounded-lg border border-[var(--border)] text-[var(--muted)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            <div className="flex flex-wrap items-center gap-4 text-xs text-[var(--muted)] font-mono-num">
              <span>
                {!sessionStarted
                  ? 'Timer ready (00:00 — press Start Session when you begin)'
                  : sessionActive
                  ? `Session Live: ${formatClock(sessionSec)}`
                  : `Paused: ${formatClock(sessionSec)}`}
              </span>
              <span>Sets: {completedSetsTotal}/{totalSetsCount}</span>
              <span>Volume: {Math.round(totalVolumeKg * unitMult)} {weightUnit}</span>
            </div>
          </div>

          {exercises.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-[var(--border)] bg-[var(--surface)] p-8 text-center space-y-3">
              <Dumbbell className="w-7 h-7 text-orange-400 mx-auto" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-[var(--fg)]">Your workout canvas is empty</p>
                <p className="text-xs text-[var(--muted)]">
                  Pick movements from the Offline Library or quick-add common lifts below.
                </p>
              </div>
              <div className="flex flex-wrap justify-center gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => navigateTab('library')}
                  className="min-h-[42px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                >
                  Browse Exercise Library
                </button>
                <button
                  type="button"
                  onClick={startQuickCompoundWorkout}
                  className="min-h-[42px] px-4 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                >
                  Load Compound Starter
                </button>
              </div>
            </div>
          ) : (
            exercises.map((ex, exIdx) => {
              const def = inferExerciseDefinition(ex.name, customExercises);
              const mode: ExerciseInputMode = ex.inputMode || def.inputMode;
              const prevRec = liftRecords.get(ex.name.toLowerCase());
              const infoOpen = expandedInfoId === ex.id;
              const notesOpen = expandedNotesId === ex.id;

              return (
                <div
                  key={ex.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 sm:p-4 space-y-2.5"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0 flex-1">
                      <ExerciseDiagram id={def.id} name={ex.name} muscleGroup={ex.muscleGroup} style={illustrationStyle} className="w-11 h-11 shrink-0" />
                      <div className="min-w-0 flex-1">
                        <h3 className="font-display text-[15px] font-semibold text-[var(--fg)] leading-snug break-words">
                          {ex.name}
                        </h3>
                        <p className="text-[11px] text-[var(--muted)] leading-snug mt-0.5 break-words">
                          {ex.muscleGroup} · Rest {ex.restSeconds}s
                          {prevRec?.lastText ? ` · Prev ${prevRec.lastText}` : ''}
                        </p>
                        {(() => {
                          const overload = computeProgressiveOverload(ex, sessions, weightUnit);
                          if (!overload) return null;
                          return (
                            <div className="flex flex-wrap items-center gap-2 mt-1">
                              <span className="text-[11px] font-medium text-[var(--emerald)]">
                                Next target: {overload.reason}
                              </span>
                              <button
                                type="button"
                                onClick={() => {
                                  const firstOpen = ex.sets.find((st) => !st.completed);
                                  if (!firstOpen) return;
                                  updateSet(ex.id, firstOpen.id, {
                                    weightKg: overload.suggestedWeightKg,
                                    reps: overload.suggestedReps,
                                  });
                                }}
                                className="px-2 py-0.5 rounded-md border border-[var(--emerald)]/40 bg-[var(--emerald)]/10 text-[10.5px] font-semibold text-[var(--emerald)] cursor-pointer hover:bg-[var(--emerald)]/20"
                              >
                                Apply
                              </button>
                            </div>
                          );
                        })()}
                      </div>
                    </div>

                    <div className="flex items-center justify-end gap-0.5 shrink-0 ml-auto">
                      <button
                        type="button"
                        onClick={() => setExpandedInfoId(infoOpen ? null : ex.id)}
                        aria-label="Form instructions"
                        className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg cursor-pointer ${
                          infoOpen ? 'bg-orange-500/20 text-orange-400' : 'hover:bg-[var(--surface-2)] text-[var(--muted)]'
                        }`}
                      >
                        <Info className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedNotesId(notesOpen ? null : ex.id)}
                        aria-label="Exercise note"
                        className={`min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg cursor-pointer ${
                          notesOpen || ex.notes
                            ? 'bg-orange-500/15 text-orange-400'
                            : 'hover:bg-[var(--surface-2)] text-[var(--muted)]'
                        }`}
                      >
                        <Pencil className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveExercise(exIdx, -1)}
                        aria-label="Move up"
                        className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveExercise(exIdx, 1)}
                        aria-label="Move down"
                        className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExercises((prev) => prev.filter((item) => item.id !== ex.id))}
                        aria-label="Remove exercise"
                        className="min-w-[32px] min-h-[32px] flex items-center justify-center rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Expandable Form Cues & Rest Customization */}
                  {infoOpen && (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3 space-y-2 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--fg)]">
                          {def.equipment} · {def.secondaryMuscles?.length ? `Secondary: ${def.secondaryMuscles.join(', ')}` : def.muscleGroup}
                        </span>
                        <div className="flex items-center gap-1">
                          <span className="text-[var(--muted)]">Rest:</span>
                          {[45, 60, 90, 120, 150].map((sec) => (
                            <button
                              key={sec}
                              type="button"
                              onClick={() =>
                                setExercises((prev) =>
                                  prev.map((item) => (item.id === ex.id ? { ...item, restSeconds: sec } : item))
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
                      </div>
                      {def.instructions && def.instructions.length > 0 && (
                        <ul className="space-y-1 text-[var(--muted)] list-disc list-inside">
                          {def.instructions.map((line, i) => (
                            <li key={i}>{line}</li>
                          ))}
                        </ul>
                      )}
                      <button
                        type="button"
                        onClick={() => setGuidelineExercise(def)}
                        className="inline-flex items-center gap-1.5 text-xs font-semibold text-orange-400 hover:underline cursor-pointer pt-0.5"
                      >
                        <BookOpen className="w-3.5 h-3.5" /> Show Full Guidelines &amp; Visuals
                      </button>
                    </div>
                  )}

                  {/* Per-Exercise Notes */}
                  {notesOpen && (
                    <input
                      type="text"
                      value={ex.notes || ''}
                      onChange={(e) =>
                        setExercises((prev) =>
                          prev.map((item) => (item.id === ex.id ? { ...item, notes: e.target.value } : item))
                        )
                      }
                      placeholder="Set pin height, bench angle, tempo cues..."
                      className="w-full min-h-[36px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                    />
                  )}

                  {/* Compact Adaptive Set Rows */}
                  <div className="space-y-1.5">
                    {ex.sets.map((s, sIdx) => {
                      const isWeightPr =
                        mode === 'weight_reps' &&
                        s.completed &&
                        s.weightKg > 0 &&
                        (!prevRec || s.weightKg > prevRec.bestWeightKg);

                      return (
                        <div
                          key={s.id}
                          className={`rounded-xl px-2 py-1.5 border transition-colors ${
                            s.completed
                              ? 'border-[var(--emerald)]/35 bg-[var(--emerald)]/8'
                              : 'border-transparent bg-[var(--surface-2)]/35'
                          }`}
                        >
                          <div className="flex flex-wrap sm:flex-nowrap items-end sm:items-center justify-between gap-x-1.5 gap-y-1.5 text-xs">
                            {/* Set number + content-fitted selector */}
                            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                              <span className="w-5 font-mono-num text-[11px] font-semibold text-[var(--muted)] text-center shrink-0">
                                #{sIdx + 1}
                              </span>

                              {mode === 'weight_reps' && (
                                <OptionSelect<SetType>
                                  fitContent
                                  value={s.type}
                                  title="Set Type"
                                  onChange={(val) => updateSet(ex.id, s.id, { type: val })}
                                  options={[
                                    { value: 'warmup', label: 'Warm-up', description: 'Light preparation set' },
                                    { value: 'working', label: 'Working', description: 'Main target effort set' },
                                    { value: 'drop', label: 'Drop Set', description: 'Immediate reduced-weight set' },
                                    { value: 'superset', label: 'Superset', description: 'Paired with another exercise' },
                                  ]}
                                  triggerClassName="min-w-[84px] max-w-[130px] text-xs bg-[var(--surface)] font-medium"
                                />
                              )}

                              {mode === 'bodyweight_reps' && (
                                <OptionSelect
                                  fitContent
                                  value={s.variation || def.variations?.[0] || 'Standard'}
                                  title="Variation"
                                  onChange={(val) => updateSet(ex.id, s.id, { variation: val })}
                                  options={(def.variations || ['Standard', 'Tempo', 'Paused']).map((v) => ({
                                    value: v,
                                    label: v,
                                  }))}
                                  triggerClassName="min-w-[84px] max-w-[146px] text-xs bg-[var(--surface)] font-medium"
                                />
                              )}

                              {mode === 'weighted_or_assisted' && (
                                <OptionSelect
                                  fitContent
                                  value={s.assisted ? 'assisted' : s.weightKg > 0 ? 'weighted' : 'bw'}
                                  title="Load Mode"
                                  onChange={(val) => {
                                    if (val === 'bw') updateSet(ex.id, s.id, { assisted: false, weightKg: 0 });
                                    else if (val === 'assisted')
                                      updateSet(ex.id, s.id, { assisted: true, weightKg: s.weightKg || 10 });
                                    else updateSet(ex.id, s.id, { assisted: false, weightKg: s.weightKg || 5 });
                                  }}
                                  options={[
                                    { value: 'bw', label: 'Bodyweight' },
                                    { value: 'weighted', label: '+ Weighted' },
                                    { value: 'assisted', label: '- Assisted' },
                                  ]}
                                  triggerClassName="min-w-[88px] max-w-[136px] text-xs bg-[var(--surface)] font-medium"
                                />
                              )}

                              {mode === 'timed_hold' && (
                                <OptionSelect
                                  fitContent
                                  value={s.variation || def.variations?.[0] || 'Standard'}
                                  title="Hold Variation"
                                  onChange={(val) => updateSet(ex.id, s.id, { variation: val })}
                                  options={(def.variations || ['Standard', 'Weighted']).map((v) => ({
                                    value: v,
                                    label: v,
                                  }))}
                                  triggerClassName="min-w-[84px] max-w-[140px] text-xs bg-[var(--surface)] font-medium"
                                />
                              )}
                            </div>

                            {/* Compact numeric metric boxes + complete & delete controls */}
                            <div className="flex items-end gap-1.5 ml-auto shrink-0">
                              {mode === 'weight_reps' && (
                                <>
                                  <label className="flex flex-col items-center gap-0.5">
                                    <span className="text-[9.5px] leading-none text-[var(--muted)]">
                                      {weightUnit}
                                    </span>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.5"
                                      value={s.weightKg === 0 ? '' : toDisplayWeight(s.weightKg)}
                                      onChange={(e) => {
                                        const raw = e.target.value;
                                        updateSet(ex.id, s.id, {
                                          weightKg: raw === '' ? 0 : Math.max(0, parseFloat(raw) || 0) / unitMult,
                                        });
                                      }}
                                      aria-label={`Weight (${weightUnit})`}
                                      placeholder={weightUnit}
                                      className="w-[56px] sm:w-[64px] h-[34px] px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-xs text-[var(--fg)] text-center"
                                    />
                                  </label>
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
                                          reps: e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0),
                                        })
                                      }
                                      aria-label="Reps"
                                      placeholder="0"
                                      className="w-[48px] sm:w-[54px] h-[34px] px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-xs text-[var(--fg)] text-center"
                                    />
                                  </label>
                                </>
                              )}

                              {mode === 'bodyweight_reps' && (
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
                                        reps: e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0),
                                      })
                                    }
                                    aria-label="Reps"
                                    placeholder="0"
                                    className="w-[52px] sm:w-[56px] h-[34px] px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-xs text-[var(--fg)] text-center"
                                  />
                                </label>
                              )}

                              {mode === 'weighted_or_assisted' && (
                                <>
                                  <label className="flex flex-col items-center gap-0.5">
                                    <span className="text-[9.5px] leading-none text-[var(--muted)]">
                                      {s.assisted ? `-${weightUnit}` : `+${weightUnit}`}
                                    </span>
                                    <input
                                      type="number"
                                      min="0"
                                      step="0.5"
                                      disabled={!s.assisted && s.weightKg === 0}
                                      value={s.weightKg === 0 ? '' : toDisplayWeight(s.weightKg)}
                                      onChange={(e) =>
                                        updateSet(ex.id, s.id, {
                                          weightKg:
                                            e.target.value === ''
                                              ? 0
                                              : Math.max(0, parseFloat(e.target.value) || 0) / unitMult,
                                        })
                                      }
                                      aria-label={`Load (${weightUnit})`}
                                      placeholder={s.assisted ? `-${weightUnit}` : `+${weightUnit}`}
                                      className="w-[56px] sm:w-[62px] h-[34px] px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-xs text-[var(--fg)] text-center disabled:opacity-40"
                                    />
                                  </label>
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
                                          reps: e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0),
                                        })
                                      }
                                      aria-label="Reps"
                                      placeholder="0"
                                      className="w-[48px] sm:w-[54px] h-[34px] px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-xs text-[var(--fg)] text-center"
                                    />
                                  </label>
                                </>
                              )}

                              {mode === 'timed_hold' && (
                                <div className="flex items-end gap-1">
                                  <label className="flex flex-col items-center gap-0.5">
                                    <span className="text-[9.5px] leading-none text-[var(--muted)]">
                                      sec
                                    </span>
                                    <input
                                      type="number"
                                      min="0"
                                      value={
                                        activeHoldSetId === s.id
                                          ? holdSecLive
                                          : (s.durationSec ?? 0) === 0
                                          ? ''
                                          : s.durationSec
                                      }
                                      onChange={(e) =>
                                        updateSet(ex.id, s.id, {
                                          durationSec:
                                            e.target.value === '' ? 0 : Math.max(0, parseInt(e.target.value, 10) || 0),
                                        })
                                      }
                                      aria-label="Hold seconds"
                                      placeholder="0"
                                      className="w-[54px] sm:w-[60px] h-[34px] px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-xs text-[var(--fg)] text-center"
                                    />
                                  </label>
                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (activeHoldSetId === s.id) {
                                        updateSet(ex.id, s.id, { durationSec: holdSecLive, completed: true });
                                        setActiveHoldSetId(null);
                                        setRestRemaining(ex.restSeconds);
                                        setRestTarget(ex.restSeconds);
                                        setRestPaused(false);
                                        void startNativeRestTimer(ex.restSeconds, ex.name);
                                      } else {
                                        setHoldSecLive(0);
                                        setActiveHoldSetId(s.id);
                                      }
                                    }}
                                    className={`h-[34px] px-2.5 self-end rounded-lg text-xs font-medium cursor-pointer shrink-0 ${
                                      activeHoldSetId === s.id
                                        ? 'bg-orange-500 text-white'
                                        : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--fg)]'
                                    }`}
                                  >
                                    {activeHoldSetId === s.id ? 'Stop' : 'Time'}
                                  </button>
                                </div>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  const nextDone = !s.completed;
                                  updateSet(ex.id, s.id, { completed: nextDone });
                                  if (nextDone && sessionStarted) {
                                    setRestRemaining(ex.restSeconds);
                                    setRestTarget(ex.restSeconds);
                                    setRestPaused(false);
                                    void startNativeRestTimer(ex.restSeconds, ex.name);
                                  }
                                }}
                                aria-label={s.completed ? 'Mark set incomplete' : 'Mark set completed'}
                                className={`w-[34px] h-[34px] self-end rounded-lg flex items-center justify-center cursor-pointer transition-colors shrink-0 ${
                                  s.completed
                                    ? 'bg-[var(--emerald)] text-white'
                                    : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]'
                                }`}
                              >
                                <Check className="w-3.5 h-3.5" />
                              </button>

                              {ex.sets.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeSet(ex.id, s.id)}
                                  aria-label="Remove set"
                                  className="w-[28px] h-[34px] self-end rounded-lg text-[var(--muted)] hover:text-[var(--danger)] hover:bg-[var(--surface)] flex items-center justify-center cursor-pointer shrink-0"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                            </div>
                          </div>

                          {isWeightPr && (
                            <div className="mt-1 px-0.5 text-[10.5px] text-[var(--gold)] font-semibold">
                              ★ New Max Weight PR
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-1.5 pt-0.5">
                    <button
                      type="button"
                      onClick={() => addSet(ex.id, 'working')}
                      className="min-h-[32px] px-2.5 rounded-lg text-xs text-orange-400 hover:bg-orange-500/10 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Set
                    </button>
                    {mode === 'weight_reps' && (
                      <>
                        <button
                          type="button"
                          onClick={() => addSet(ex.id, 'drop')}
                          className="min-h-[32px] px-2.5 rounded-lg text-xs text-[var(--muted)] hover:bg-[var(--surface-2)] cursor-pointer"
                        >
                          + Drop Set
                        </button>
                        <button
                          type="button"
                          onClick={() => addSet(ex.id, 'superset')}
                          className="min-h-[32px] px-2.5 rounded-lg text-xs text-[var(--muted)] hover:bg-[var(--surface-2)] cursor-pointer"
                        >
                          + Superset
                        </button>
                      </>
                    )}
                  </div>
                </div>
              );
            })
          )}

          {/* Session Notes + Quick Exercise Add Strip */}
          {exercises.length > 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-sm font-semibold text-[var(--fg)]">Quick Add Exercise</span>
                <button
                  type="button"
                  onClick={() => navigateTab('library')}
                  className="text-xs text-orange-400 hover:underline cursor-pointer"
                >
                  Open full library ({allLibraryExercises.length}) →
                </button>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {allLibraryExercises.slice(0, 8).map((lib) => (
                  <button
                    key={lib.id}
                    type="button"
                    onClick={() => addExerciseToWorkout(lib)}
                    className="min-h-[34px] px-3 py-1 rounded-lg text-xs bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)] cursor-pointer"
                  >
                    + {lib.name}
                  </button>
                ))}
              </div>
              <textarea
                rows={2}
                value={sessionNotes}
                onChange={(e) => setSessionNotes(e.target.value)}
                placeholder="Overall session notes (energy, soreness, targets for next time)..."
                className="w-full p-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 text-xs text-[var(--fg)]"
              />
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-[var(--border)]">
                {!sessionStarted ? (
                  <button
                    type="button"
                    onClick={startSessionClock}
                    className="min-h-[44px] px-5 rounded-xl bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Play className="w-4 h-4" />
                    Start Session Timer
                  </button>
                ) : (
                  <span className="text-xs font-mono-num text-[var(--muted)]">
                    Session Time: {formatClock(sessionSec)}
                  </span>
                )}
                <button
                  type="button"
                  onClick={finishWorkout}
                  className="min-h-[44px] px-5 rounded-xl bg-[var(--emerald)] text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer ml-auto"
                >
                  <CheckCircle2 className="w-4 h-4" />
                  {sessionMeta.scheduledDate === today || sessionMeta.fromWeeklyPlan
                    ? "Complete Today's Session"
                    : 'Complete & Save Session'}
                </button>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 2B. WHOLE-WEEK WORKOUT PLANNER */}
      {tab === 'weekly' && (
        <WeeklyPlanManager
          plan={weeklyPlan}
          routines={routines}
          sessions={sessions}
          tasks={tasks}
          customExercises={customExercises}
          allLibraryExercises={allLibraryExercises}
          weekStart={weekStart}
          weightUnit={weightUnit}
          illustrationStyle={illustrationStyle}
          onSaveWeeklyPlan={(nextPlan) => {
            onSaveWeeklyPlan?.(nextPlan);
            setFeedbackBanner(`Saved weekly plan "${nextPlan.name}"`);
            window.setTimeout(() => setFeedbackBanner(''), 2500);
          }}
          onSaveRoutine={(rt) => {
            onSaveRoutine(rt);
            setFeedbackBanner(`Saved "${rt.name}" to My Plans`);
            window.setTimeout(() => setFeedbackBanner(''), 2500);
          }}
          onPrepareDayWorkout={(dayPlan, dateKey) => {
            prepareDayWorkoutFromPlan(dayPlan, dateKey);
          }}
        />
      )}

      {/* 3. OFFLINE EXERCISE LIBRARY, INTEGRATED PUSH/PULL-UP TRACKER & GOAL DISCOVERY */}
      {tab === 'library' && (
        <div className="space-y-3.5">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold">
                  Offline Exercise Library ({allLibraryExercises.length})
                </h2>
                <p className="text-xs text-[var(--muted)]">
                  Strength, push-ups &amp; pull-ups, cardio, mobility, flexibility, balance, yoga &amp; pelvic floor education — all 100% offline.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomFormOpen((o) => !o)}
                className="min-h-[36px] px-3 rounded-xl bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                Create Custom Exercise
              </button>
            </div>

            {customFormOpen && (
              <div className="rounded-xl border border-orange-500/40 bg-[var(--surface-2)]/50 p-3.5 space-y-2.5">
                <div className="text-xs font-semibold text-[var(--fg)]">New Custom Exercise</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Exercise name (e.g., Landmine Press)"
                    className="sm:col-span-2 min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--fg)]"
                  />
                  <OptionSelect
                    label="Muscle Group"
                    value={customMuscle}
                    onChange={setCustomMuscle}
                    options={MUSCLE_FILTER_GROUPS.filter((g) => g !== 'All').map((g) => ({
                      value: g,
                      label: g,
                    }))}
                    triggerClassName="min-h-[36px]"
                  />
                  <OptionSelect<ExerciseEquipment>
                    label="Equipment"
                    value={customEquip}
                    onChange={setCustomEquip}
                    options={EQUIPMENT_LIST.map((eq) => ({ value: eq, label: eq }))}
                    triggerClassName="min-h-[36px]"
                  />
                  <OptionSelect<ExerciseInputMode>
                    label="Logging Mode"
                    value={customMode}
                    onChange={setCustomMode}
                    options={[
                      { value: 'weight_reps', label: 'Weight & Reps' },
                      { value: 'bodyweight_reps', label: 'Bodyweight Reps' },
                      { value: 'weighted_or_assisted', label: 'Weighted / Assisted' },
                      { value: 'timed_hold', label: 'Timed Hold (sec)' },
                    ]}
                    triggerClassName="min-h-[36px]"
                  />
                  <div className="space-y-1">
                    <span className="text-[var(--muted)] block">Default Rest (sec)</span>
                    <input
                      type="number"
                      min="15"
                      value={customRest}
                      onChange={(e) => setCustomRest(e.target.value)}
                      className="w-24 min-h-[36px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)] text-center"
                    />
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={customGuide}
                  onChange={(e) => setCustomGuide(e.target.value)}
                  placeholder="Optional form cues (one step per line)..."
                  className="w-full p-2.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSaveCustomExercise}
                    className="min-h-[36px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Exercise
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomFormOpen(false)}
                    className="min-h-[36px] px-3.5 rounded-xl border border-[var(--border)] text-xs text-[var(--muted)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Search & Filters */}
            <div className="space-y-2">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={libSearch}
                  onChange={(e) => setLibSearch(e.target.value)}
                  placeholder="Search exercises, goals, muscles, push-ups, pull-ups..."
                  className="w-full min-h-[38px] pl-9 pr-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs sm:text-sm text-[var(--fg)]"
                />
              </div>
              <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
                <OptionSelect
                  value={libCategory}
                  title="Filter by Category"
                  onChange={setLibCategory}
                  options={CATEGORY_FILTER_OPTIONS}
                  triggerClassName="min-h-[36px] text-xs"
                />
                <OptionSelect
                  value={libMuscle}
                  title="Filter by Muscle Group"
                  onChange={setLibMuscle}
                  options={MUSCLE_FILTER_GROUPS.map((m) => ({ value: m, label: m === 'All' ? 'All Muscles' : m }))}
                  triggerClassName="min-h-[36px] text-xs"
                />
                <OptionSelect
                  value={libEquip}
                  title="Filter by Equipment"
                  onChange={setLibEquip}
                  options={['All', ...EQUIPMENT_LIST].map((eq) => ({
                    value: eq,
                    label: eq === 'All' ? 'All Equipment' : eq,
                  }))}
                  triggerClassName="min-h-[36px] text-xs"
                />
                <OptionSelect
                  value={libDifficulty}
                  title="Filter by Difficulty"
                  onChange={setLibDifficulty}
                  options={[
                    { value: 'All', label: 'All Levels' },
                    { value: 'beginner', label: 'Beginner' },
                    { value: 'intermediate', label: 'Intermediate' },
                    { value: 'advanced', label: 'Advanced' },
                  ]}
                  triggerClassName="min-h-[36px] text-xs"
                />
                <OptionSelect<'All' | ExerciseGoalId>
                  value={libGoal}
                  title="Filter by Goal"
                  onChange={setLibGoal}
                  options={[
                    { value: 'All', label: 'Goals' },
                    ...EXERCISE_GOAL_LIST.map((g) => ({
                      value: g.id,
                      label: g.label,
                      hint: g.shortLabel,
                    })),
                  ]}
                  triggerClassName="min-h-[36px] text-xs"
                />
              </div>

              {libGoal !== 'All' && (
                <div className="rounded-xl border border-orange-500/30 bg-orange-500/10 p-3 flex items-start gap-2.5 text-xs">
                  <Info className="w-4 h-4 text-orange-400 shrink-0 mt-0.5" />
                  <div className="space-y-0.5">
                    <div className="font-semibold text-[var(--fg)]">
                      Goal: {EXERCISE_GOAL_META[libGoal].label}
                    </div>
                    <p className="text-[var(--muted)] leading-relaxed">
                      {EXERCISE_GOAL_META[libGoal].scienceNote}
                    </p>
                  </div>
                </div>
              )}

              <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[var(--muted)]">
                <span>
                  Showing <strong className="text-[var(--fg)] font-mono-num">{filteredLibrary.length}</strong> of{' '}
                  <span className="font-mono-num">{allLibraryExercises.length}</span> exercises
                </span>
                {(libCategory !== 'All' ||
                  libMuscle !== 'All' ||
                  libEquip !== 'All' ||
                  libDifficulty !== 'All' ||
                  libGoal !== 'All' ||
                  libSearch) && (
                  <button
                    type="button"
                    onClick={() => {
                      setLibCategory('All');
                      setLibMuscle('All');
                      setLibEquip('All');
                      setLibDifficulty('All');
                      setLibGoal('All');
                      setLibSearch('');
                    }}
                    className="text-orange-400 hover:underline cursor-pointer"
                  >
                    Reset filters
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Integrated Push-Ups / Pull-Ups / Chin-Ups Quick Rep Tracker */}
          <div id="calisthenics-inline-tracker" className="space-y-2.5">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 flex flex-wrap items-center justify-between gap-2.5">
              <div className="flex flex-wrap items-center gap-2.5 text-xs">
                <span className="font-semibold text-[var(--fg)]">Push-Up &amp; Pull-Up Rep Tracker</span>
                <span className="font-mono-num text-[var(--muted)]">
                  Push-ups today: <strong className="text-[var(--accent-2)]">{pushupTodayTotal}</strong>
                </span>
                <span className="font-mono-num text-[var(--muted)]">
                  Pull-ups today: <strong className="text-[var(--gold)]">{pullupTodayTotal}</strong>
                </span>
              </div>
              <button
                type="button"
                onClick={() => setCalTrackerOpen((o) => !o)}
                className={`min-h-[34px] px-3 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                  calTrackerOpen
                    ? 'bg-[var(--surface-2)] text-[var(--fg)] border border-[var(--border)]'
                    : 'bg-orange-500/15 border border-orange-500/40 text-orange-400'
                }`}
              >
                {calTrackerOpen ? 'Hide Rep Tracker' : 'Log Push-Ups / Pull-Ups'}
              </button>
            </div>
            {calTrackerOpen && (
              <CalisthenicsRepTrackerPanel
                calEx={calEx}
                calVar={calVar}
                calisthenicsLogs={calisthenicsLogs}
                pushupTodayTotal={pushupTodayTotal}
                pullupTodayTotal={pullupTodayTotal}
                pushupBestSet={pushupBestSet}
                pullupBestSet={pullupBestSet}
                weightUnit={weightUnit}
                toDisplayWeight={toDisplayWeight}
                onChangeEx={setCalEx}
                onChangeVar={setCalVar}
                onLogSets={logCalisthenics}
                onDeleteLog={onDeleteCalisthenics}
                onOpenCardStudio={onOpenCardStudio}
                onClose={() => setCalTrackerOpen(false)}
              />
            )}
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
            {filteredLibrary.map((ex) => {
              const catLabel = ex.category ? CATEGORY_LABELS[ex.category as ExerciseCategory] : undefined;
              const diffLabel = ex.difficulty ? ex.difficulty[0].toUpperCase() + ex.difficulty.slice(1) : undefined;
              const exGoals = getExerciseGoals(ex);
              const calTrackerKind = getCalisthenicsTrackerKind(ex);
              return (
                <div
                  key={ex.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3 sm:p-3.5 space-y-2"
                >
                  <div className="flex items-start justify-between gap-2.5">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <button
                        type="button"
                        onClick={() => setGuidelineExercise(ex)}
                        className="cursor-pointer shrink-0"
                        aria-label={`View illustration and guidelines for ${ex.name}`}
                      >
                        <ExerciseDiagram
                          id={ex.id}
                          name={ex.name}
                          muscleGroup={ex.muscleGroup}
                          style={illustrationStyle}
                          className="w-12 h-12"
                        />
                      </button>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-semibold text-[var(--fg)] leading-snug break-words">
                          {ex.name}
                        </div>
                        <div className="text-xs text-[var(--muted)] mt-0.5 leading-snug">
                          {ex.muscleGroup} · {ex.equipment} · {ex.restSeconds}s
                          {ex.isCustom ? ' · Custom' : ''}
                        </div>
                        {(catLabel || diffLabel) && (
                          <div className="text-[11px] text-[var(--muted)]/85 mt-0.5 leading-snug">
                            {[catLabel, diffLabel].filter(Boolean).join(' · ')}
                          </div>
                        )}
                        {exGoals.length > 0 && (
                          <div className="text-[10.5px] text-orange-400/90 mt-0.5 leading-snug break-words">
                            {exGoals
                              .slice(0, 3)
                              .map((gid) => EXERCISE_GOAL_META[gid].shortLabel)
                              .join(' · ')}
                          </div>
                        )}
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          addExerciseToWorkout(ex);
                          navigateTab('active');
                        }}
                        className="min-h-[34px] px-2.5 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        + Add
                      </button>
                      {ex.isCustom && onDeleteCustomExercise && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomExercise(ex.id)}
                          aria-label="Delete custom exercise"
                          className="min-w-[32px] min-h-[34px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1 border-t border-[var(--border)]/60">
                    <div className="flex items-center gap-3">
                      <button
                        type="button"
                        onClick={() => setGuidelineExercise(ex)}
                        className="min-h-[28px] text-xs font-medium text-orange-400 hover:underline inline-flex items-center gap-1.5 cursor-pointer"
                      >
                        <BookOpen className="w-3.5 h-3.5" />
                        Show Guidelines
                      </button>
                      {calTrackerKind && (
                        <button
                          type="button"
                          onClick={() => openCalisthenicsTrackerFor(ex)}
                          className="min-h-[28px] text-xs font-semibold text-[var(--accent-2)] hover:underline inline-flex items-center gap-1 cursor-pointer"
                        >
                          Log Reps
                        </button>
                      )}
                    </div>
                    {ex.category === 'pelvic_floor' && (
                      <span className="text-[10px] text-[var(--muted)]">Educational · Discreet</span>
                    )}
                    {ex.category === 'rehab_education' && (
                      <span className="text-[10px] text-[var(--muted)]">Gentle Rehab Ed</span>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. PLANS: A. MY PLANS & B. DISCOVER PROGRAMS */}
      {tab === 'routines' && (
        <div className="space-y-3.5">
          <div className="flex gap-1.5 p-1 rounded-2xl bg-[var(--surface)] border border-[var(--border)]">
            <button
              type="button"
              onClick={() => setPlansSubTab('my_plans')}
              className={`flex-1 min-h-[36px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                plansSubTab === 'my_plans'
                  ? 'bg-orange-500 text-white'
                  : 'text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              My Plans ({routines.length})
            </button>
            <button
              type="button"
              onClick={() => setPlansSubTab('discover')}
              className={`flex-1 min-h-[36px] px-3.5 rounded-xl text-xs font-semibold cursor-pointer transition-colors ${
                plansSubTab === 'discover'
                  ? 'bg-orange-500 text-white'
                  : 'text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              Discover Programs ({WORKOUT_PROGRAMS.length})
            </button>
          </div>

          {plansSubTab === 'discover' ? (
            <DiscoverProgramsSection
              sessions={sessions}
              weeklyPlan={weeklyPlan}
              activeProgram={activeProgram}
              illustrationStyle={illustrationStyle}
              onAdoptProgram={handleAdoptProgram}
              onUpdateActiveProgram={(next) => onUpdateActiveProgram?.(next)}
            />
          ) : (
            <div className="space-y-3.5">
              <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 flex flex-wrap items-center justify-between gap-2.5">
                <div>
                  <h3 className="font-display text-base font-semibold">Custom Workout Plans &amp; Splits</h3>
                  <p className="text-xs text-[var(--muted)]">
                    Create your own exercise routines, assign them to days of the week, or open one ready to train.
                  </p>
                </div>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => navigateTab('weekly')}
                    className="min-h-[36px] px-3 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
                  >
                    <Calendar className="w-3.5 h-3.5 text-orange-400" />
                    Weekly Schedule
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setEditingRoutineTarget(null);
                      setRoutineBuilderOpen(true);
                    }}
                    className="min-h-[36px] px-3.5 rounded-xl bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                    Create Workout Plan
                  </button>
                </div>
              </div>

          {routineBuilderOpen && (
            <WorkoutPlanEditor
              mode="routine"
              titleInitial={editingRoutineTarget?.name || ''}
              notesInitial={editingRoutineTarget?.notes || ''}
              exercisesInitial={editingRoutineTarget?.exercises || []}
              allLibraryExercises={allLibraryExercises}
              customExercises={customExercises}
              sessions={sessions}
              weightUnit={weightUnit}
              illustrationStyle={illustrationStyle}
              weekOrder={weekOrder}
              initialAssignedDays={
                editingRoutineTarget && weeklyPlan
                  ? weekOrder.filter((d) => weeklyPlan.days[d]?.routineId === editingRoutineTarget.id)
                  : []
              }
              onSave={(payload) => {
                const routineId = editingRoutineTarget?.id || makeId('rt');
                const savedRoutine: GymRoutine = {
                  id: routineId,
                  name: payload.name,
                  notes: payload.notes,
                  exercises: payload.exercises,
                  updatedAt: new Date().toISOString(),
                };
                onSaveRoutine(savedRoutine);

                if (payload.assignedDays && payload.assignedDays.length > 0 && onSaveWeeklyPlan) {
                  const basePlan = weeklyPlan || createEmptyWeeklyPlan('My Weekly Workout Plan');
                  const nextDays = { ...basePlan.days };
                  for (const dKey of payload.assignedDays) {
                    nextDays[dKey] = {
                      ...nextDays[dKey],
                      day: dKey,
                      label: savedRoutine.name,
                      isRestDay: false,
                      routineId: savedRoutine.id,
                      notes: savedRoutine.notes,
                      exercises: savedRoutine.exercises.map((e) => ({
                        ...e,
                        id: makeId('ex'),
                        sets: e.sets.map((s) => ({ ...s, id: makeId('s'), completed: false })),
                      })),
                    };
                  }
                  onSaveWeeklyPlan({
                    ...basePlan,
                    days: nextDays,
                    updatedAt: new Date().toISOString(),
                  });
                }

                setRoutineBuilderOpen(false);
                setEditingRoutineTarget(null);
                setFeedbackBanner(
                  payload.assignedDays && payload.assignedDays.length > 0
                    ? `Saved "${savedRoutine.name}" and assigned to ${payload.assignedDays.map((d) => WEEKDAY_META[d].short).join(', ')}`
                    : `Saved workout plan "${savedRoutine.name}"`
                );
                window.setTimeout(() => setFeedbackBanner(''), 3000);
              }}
              onCancel={() => {
                setRoutineBuilderOpen(false);
                setEditingRoutineTarget(null);
              }}
            />
          )}

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
            {routines.length === 0 ? (
              <div className="py-5 text-center space-y-2.5">
                <Layers className="w-7 h-7 text-[var(--muted)] mx-auto" />
                <p className="text-sm text-[var(--muted)]">
                  No custom workout plans yet. Tap &ldquo;Create Workout Plan&rdquo; above to build your first split.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {routines.map((rt) => (
                  <div key={rt.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2.5">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--fg)] leading-snug break-words">{rt.name}</div>
                      <div className="text-xs text-[var(--muted)]">
                        {rt.exercises.length} exercises · {rt.exercises.map((e) => e.name).slice(0, 3).join(', ')}
                        {rt.exercises.length > 3 ? '…' : ''}
                      </div>
                      {rt.notes && <div className="text-[11px] text-[var(--muted)] mt-0.5">{rt.notes}</div>}
                    </div>
                    <div className="flex flex-wrap gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          prepareWorkoutSession(
                            rt.name,
                            cloneExercisesFreshForWorkout(rt.exercises, sessions),
                            { routineId: rt.id }
                          );
                        }}
                        className="min-h-[34px] px-3 rounded-xl bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
                      >
                        <Play className="w-3.5 h-3.5" />
                        Open Workout
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setEditingRoutineTarget(rt);
                          setRoutineBuilderOpen(true);
                        }}
                        className="min-h-[34px] px-2.5 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRoutine(rt.id)}
                        className="min-h-[34px] px-2.5 rounded-xl border border-[var(--border)] text-xs text-[var(--danger)] cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Ready-Made Strength, Mobility & Short Timed Collections */}
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="font-display text-base font-semibold text-[var(--fg)]">
                  Ready-Made Collections &amp; Mobility Flows
                </h3>
                <p className="text-xs text-[var(--muted)]">
                  Start immediately or save a copy to your custom plans — your existing routines are never overwritten.
                </p>
              </div>
              <div className="flex flex-wrap gap-1.5">
                {([
                  { id: 'all', label: 'All (19)' },
                  { id: 'strength', label: 'Strength' },
                  { id: 'mobility', label: 'Mobility & Recovery' },
                  { id: 'timed', label: 'Quick Timed' },
                ] as const).map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    onClick={() => setCuratedFilter(f.id)}
                    className={`min-h-[34px] px-3 rounded-lg text-xs font-medium cursor-pointer transition-colors ${
                      curatedFilter === f.id
                        ? 'bg-orange-500 text-white'
                        : 'bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--fg)]'
                    }`}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              {CURATED_ROUTINES.filter(
                (r) => curatedFilter === 'all' || r.group === curatedFilter
              ).map((cr) => (
                <div
                  key={cr.id}
                  className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/30 p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1">
                    <div className="flex items-start justify-between gap-2">
                      <div className="text-sm font-semibold text-[var(--fg)]">{cr.name}</div>
                      <span className="text-[11px] font-mono-num text-[var(--muted)] shrink-0">
                        {cr.estimatedMinutes} min
                      </span>
                    </div>
                    <div className="text-[11px] text-[var(--muted)]">
                      {cr.difficulty} · {cr.items.length} exercises · {cr.focus}
                    </div>
                    <p className="text-xs text-[var(--muted)] leading-relaxed">{cr.description}</p>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        prepareWorkoutSession(cr.name, instantiateCuratedExercises(cr));
                      }}
                      className="min-h-[36px] px-3.5 rounded-lg bg-orange-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Play className="w-3.5 h-3.5" /> Open
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        const saved = curatedToSavedRoutine(cr);
                        onSaveRoutine(saved);
                        setFeedbackBanner(`Saved copy "${saved.name}" to My Plans`);
                        window.setTimeout(() => setFeedbackBanner(''), 2500);
                      }}
                      className="min-h-[36px] px-3 rounded-lg border border-[var(--border)] text-xs font-medium text-[var(--fg)] hover:bg-[var(--surface-2)] cursor-pointer"
                    >
                      Save Copy
                    </button>
                  </div>
                </div>
              ))}
            </div>
          </div>
            </div>
          )}
        </div>
      )}

      {/* 6. WORKOUT COMPLETION SUMMARY */}
      {tab === 'summary' && completedSummary && (
        <div className="rounded-2xl border border-[var(--emerald)]/40 bg-[var(--surface)] p-4 sm:p-5 space-y-4">
          <div className="flex items-start justify-between gap-3">
            <div className="space-y-1">
              <div className="text-xs font-semibold text-[var(--emerald)] flex items-center gap-1.5">
                <Award className="w-4 h-4" />
                Workout Saved
              </div>
              <h2 className="font-display text-xl font-semibold text-[var(--fg)]">
                {completedSummary.session.routineName}
              </h2>
              <p className="text-xs text-[var(--muted)]">
                {new Date(completedSummary.session.createdAt).toLocaleString()}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
            <div className="rounded-xl bg-[var(--surface-2)]/70 p-3">
              <div className="text-xs text-[var(--muted)]">Duration</div>
              <div className="font-mono-num text-xl font-semibold mt-0.5">
                {formatClock(completedSummary.session.durationSec)}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/70 p-3">
              <div className="text-xs text-[var(--muted)]">Total Volume</div>
              <div className="font-mono-num text-xl font-semibold mt-0.5">
                {Math.round(completedSummary.session.totalVolumeKg * unitMult)} {weightUnit}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/70 p-3">
              <div className="text-xs text-[var(--muted)]">Completed Sets</div>
              <div className="font-mono-num text-xl font-semibold mt-0.5">
                {completedSummary.completedSets}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/70 p-3">
              <div className="text-xs text-[var(--muted)]">Total Reps</div>
              <div className="font-mono-num text-xl font-semibold mt-0.5">
                {completedSummary.totalReps}
              </div>
            </div>
          </div>

          {completedSummary.prs.length > 0 && (
            <div className="rounded-xl border border-[var(--gold)]/35 bg-[var(--gold)]/10 p-4 space-y-1.5">
              <div className="text-xs font-semibold text-[var(--gold)] flex items-center gap-1.5">
                <Trophy className="w-4 h-4" />
                Personal Records Achieved
              </div>
              <ul className="space-y-1 text-xs text-[var(--fg)]">
                {completedSummary.prs.map((pr, idx) => (
                  <li key={idx}>• {pr}</li>
                ))}
              </ul>
            </div>
          )}

          {(() => {
            const summarySourceRoutine = completedSummary.sourceRoutineId
              ? routines.find((r) => r.id === completedSummary.sourceRoutineId)
              : undefined;
            const summaryMatchesExistingRoutine = routines.some(
              (r) =>
                serializePlanSignature(r.name, r.exercises) === completedSummary.routineSignature
            );
            const plannedDayKey = completedSummary.plannedDay;
            const plannedDayConfig =
              completedSummary.fromWeeklyPlan && plannedDayKey && weeklyPlan
                ? weeklyPlan.days[plannedDayKey]
                : undefined;

            // Case B (new custom workout): show Save as Routine once until saved.
            // Case A (existing saved routine) & Case C (weekly scheduled workout): never show Save as Routine.
            const canSaveNewRoutine =
              !completedSummary.fromWeeklyPlan &&
              !summarySourceRoutine &&
              !summaryMatchesExistingRoutine &&
              !summaryRoutineSaved &&
              completedSummary.fullModifiedExercises.length > 0;
            // Case A (existing saved routine meaningfully modified during workout): require explicit confirmation.
            const canUpdateExistingRoutine =
              !completedSummary.fromWeeklyPlan &&
              Boolean(summarySourceRoutine) &&
              completedSummary.modifiedFromOriginal &&
              !summaryRoutineUpdated &&
              completedSummary.fullModifiedExercises.length > 0;
            // Case C (scheduled weekly plan workout meaningfully modified): optional explicit confirmation to update that day.
            const canUpdateWeeklyDay =
              Boolean(completedSummary.fromWeeklyPlan) &&
              Boolean(plannedDayConfig) &&
              Boolean(onSaveWeeklyPlan) &&
              completedSummary.modifiedFromOriginal &&
              !summaryWeeklyUpdated &&
              completedSummary.fullModifiedExercises.length > 0;

            return (
              <div className="space-y-3">
                <div className="flex flex-wrap gap-2.5">
                  <button
                    type="button"
                    onClick={() => onOpenCardStudio('gym', completedSummary.session)}
                    className="min-h-[44px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold flex items-center gap-2 cursor-pointer"
                  >
                    <Share2 className="w-4 h-4" />
                    Share Activity Card
                  </button>

                  {canSaveNewRoutine && (
                    <button
                      type="button"
                      onClick={() => {
                        onSaveRoutine({
                          id: makeId('rt'),
                          name: completedSummary.session.routineName,
                          exercises: cleanExercisesForRoutine(
                            completedSummary.fullModifiedExercises
                          ),
                          updatedAt: new Date().toISOString(),
                        });
                        setSummaryRoutineSaved(true);
                        setFeedbackBanner('Saved workout as reusable routine');
                      }}
                      className="min-h-[44px] px-4 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                    >
                      Save as Routine
                    </button>
                  )}

                  {summaryRoutineSaved && (
                    <span className="min-h-[44px] px-4 rounded-xl border border-[var(--emerald)]/40 bg-[var(--emerald)]/10 text-xs font-medium text-[var(--emerald)] inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      Saved as Routine
                    </span>
                  )}

                  {canUpdateExistingRoutine && summarySourceRoutine && (
                    <button
                      type="button"
                      onClick={() => setSummaryUpdateConfirmOpen((v) => !v)}
                      className="min-h-[44px] px-4 rounded-xl border border-orange-500/45 bg-orange-500/10 text-xs font-medium text-orange-300 cursor-pointer"
                    >
                      Update Existing Routine
                    </button>
                  )}

                  {summaryRoutineUpdated && (
                    <span className="min-h-[44px] px-4 rounded-xl border border-[var(--emerald)]/40 bg-[var(--emerald)]/10 text-xs font-medium text-[var(--emerald)] inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      Routine Updated
                    </span>
                  )}

                  {canUpdateWeeklyDay && plannedDayKey && (
                    <button
                      type="button"
                      onClick={() => setSummaryWeeklyUpdateConfirmOpen((v) => !v)}
                      className="min-h-[44px] px-4 rounded-xl border border-orange-500/45 bg-orange-500/10 text-xs font-medium text-orange-300 cursor-pointer"
                    >
                      Update {WEEKDAY_META[plannedDayKey].label} Plan
                    </button>
                  )}

                  {summaryWeeklyUpdated && plannedDayKey && (
                    <span className="min-h-[44px] px-4 rounded-xl border border-[var(--emerald)]/40 bg-[var(--emerald)]/10 text-xs font-medium text-[var(--emerald)] inline-flex items-center gap-1.5">
                      <CheckCircle2 className="w-4 h-4" />
                      {WEEKDAY_META[plannedDayKey].label} Plan Updated
                    </span>
                  )}

                  <button
                    type="button"
                    onClick={() => navigateTab('history')}
                    className="min-h-[44px] px-4 rounded-xl bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                  >
                    View History
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setTab(summaryReturnTab);
                      setTabHistory(
                        summaryReturnTab === 'dashboard'
                          ? ['dashboard']
                          : ['dashboard', summaryReturnTab]
                      );
                    }}
                    className="min-h-[44px] px-4 rounded-xl border border-orange-500/40 bg-orange-500/10 text-xs font-semibold text-orange-300 flex items-center gap-1.5 cursor-pointer"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                    Back to {summaryReturnLabel}
                  </button>
                </div>

                {summaryUpdateConfirmOpen && summarySourceRoutine && !summaryRoutineUpdated && (
                  <div className="rounded-xl border border-orange-500/40 bg-orange-500/10 p-3.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    <span className="text-[var(--fg)]">
                      Overwrite &ldquo;{summarySourceRoutine.name}&rdquo; with the exercise edits you made during this workout?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          onSaveRoutine({
                            ...summarySourceRoutine,
                            name:
                              completedSummary.session.routineName ||
                              summarySourceRoutine.name,
                            exercises: cleanExercisesForRoutine(
                              completedSummary.fullModifiedExercises
                            ),
                            updatedAt: new Date().toISOString(),
                          });
                          setSummaryRoutineUpdated(true);
                          setSummaryUpdateConfirmOpen(false);
                          setFeedbackBanner(`Updated "${summarySourceRoutine.name}"`);
                        }}
                        className="min-h-[36px] px-3.5 rounded-lg bg-orange-500 text-white font-semibold cursor-pointer"
                      >
                        Update Routine
                      </button>
                      <button
                        type="button"
                        onClick={() => setSummaryUpdateConfirmOpen(false)}
                        className="min-h-[36px] px-3 rounded-lg border border-[var(--border)] text-[var(--muted)] cursor-pointer"
                      >
                        Keep Original
                      </button>
                    </div>
                  </div>
                )}

                {summaryWeeklyUpdateConfirmOpen && plannedDayKey && plannedDayConfig && weeklyPlan && onSaveWeeklyPlan && !summaryWeeklyUpdated && (
                  <div className="rounded-xl border border-orange-500/40 bg-orange-500/10 p-3.5 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    <span className="text-[var(--fg)]">
                      Update {WEEKDAY_META[plannedDayKey].label}&apos;s scheduled plan (&ldquo;{plannedDayConfig.label}&rdquo;) with your edits while keeping its link to the weekly schedule?
                    </span>
                    <div className="flex items-center gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          const updatedDay: WeeklyWorkoutDay = {
                            ...plannedDayConfig,
                            label: completedSummary.session.routineName || plannedDayConfig.label,
                            exercises: cleanExercisesForRoutine(
                              completedSummary.fullModifiedExercises
                            ),
                          };
                          onSaveWeeklyPlan({
                            ...weeklyPlan,
                            days: {
                              ...weeklyPlan.days,
                              [plannedDayKey]: updatedDay,
                            },
                            updatedAt: new Date().toISOString(),
                          });
                          setSummaryWeeklyUpdated(true);
                          setSummaryWeeklyUpdateConfirmOpen(false);
                          setFeedbackBanner(`Updated ${WEEKDAY_META[plannedDayKey].label}'s scheduled workout`);
                        }}
                        className="min-h-[36px] px-3.5 rounded-lg bg-orange-500 text-white font-semibold cursor-pointer"
                      >
                        Update {WEEKDAY_META[plannedDayKey].label} Plan
                      </button>
                      <button
                        type="button"
                        onClick={() => setSummaryWeeklyUpdateConfirmOpen(false)}
                        className="min-h-[36px] px-3 rounded-lg border border-[var(--border)] text-[var(--muted)] cursor-pointer"
                      >
                        Keep Original
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })()}
        </div>
      )}

      {/* 7. HISTORY */}
      {tab === 'history' && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-3.5 sm:p-4 space-y-2.5">
          <h3 className="font-display text-base font-semibold flex items-center gap-2">
            <History className="w-4 h-4 text-orange-400" />
            Workout History
          </h3>
          {sessions.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <Dumbbell className="w-6 h-6 text-[var(--muted)] mx-auto" />
              <p className="text-sm text-[var(--muted)]">Complete a workout session to track volume and PRs.</p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {[...sessions].reverse().map((s) => {
                const isEditing = editingSessionId === s.id;
                return (
                  <div key={s.id} className="py-2.5 space-y-2">
                    {isEditing ? (
                      <div className="space-y-2">
                        <input
                          type="text"
                          value={editRoutineName}
                          onChange={(e) => setEditRoutineName(e.target.value)}
                          className="w-full min-h-[38px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
                        />
                        <input
                          type="text"
                          value={editSessionNotes}
                          onChange={(e) => setEditSessionNotes(e.target.value)}
                          placeholder="Session notes..."
                          className="w-full min-h-[38px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                        />
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              onUpdateSession?.({
                                ...s,
                                routineName: editRoutineName.trim() || s.routineName,
                                notes: editSessionNotes.trim() || undefined,
                              });
                              setEditingSessionId(null);
                            }}
                            className="min-h-[34px] px-3 rounded-lg bg-orange-500 text-white text-xs font-medium cursor-pointer"
                          >
                            Save
                          </button>
                          <button
                            type="button"
                            onClick={() => setEditingSessionId(null)}
                            className="min-h-[34px] px-3 rounded-lg border border-[var(--border)] text-xs text-[var(--muted)] cursor-pointer"
                          >
                            Cancel
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0 space-y-0.5">
                          <div className="text-sm font-medium text-[var(--fg)] leading-snug break-words">{s.routineName}</div>
                          <div className="text-xs text-[var(--muted)] font-mono-num">
                            {new Date(s.createdAt).toLocaleDateString()} · {s.exercises.length} exercises ·{' '}
                            {Math.round(s.totalVolumeKg * unitMult)} {weightUnit} · {Math.round(s.durationSec / 60)} min
                          </div>
                          {s.notes && <div className="text-xs text-[var(--muted)] italic">{s.notes}</div>}
                        </div>
                        <div className="flex items-center gap-1 shrink-0">
                          <button
                            type="button"
                            onClick={() => onOpenCardStudio('gym', s)}
                            className="min-h-[36px] px-3 rounded-lg text-xs text-orange-400 hover:bg-orange-500/10 cursor-pointer"
                          >
                            Card
                          </button>
                          {onUpdateSession && (
                            <button
                              type="button"
                              onClick={() => {
                                setEditingSessionId(s.id);
                                setEditRoutineName(s.routineName);
                                setEditSessionNotes(s.notes || '');
                              }}
                              aria-label="Edit session"
                              className="min-w-[34px] min-h-[36px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] flex items-center justify-center cursor-pointer"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {onDeleteSession && (
                            <button
                              type="button"
                              onClick={() => onDeleteSession(s.id)}
                              aria-label="Delete session"
                              className="min-w-[34px] min-h-[36px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      <ExerciseGuidelinesModal
        exercise={guidelineExercise}
        globalStyle={illustrationStyle}
        onChangeGlobalStyle={onUpdateIllustrationStyle}
        onAddToWorkout={(ex) => {
          addExerciseToWorkout(ex);
          navigateTab('active');
        }}
        onLogReps={(ex) => openCalisthenicsTrackerFor(ex)}
        onClose={() => setGuidelineExercise(null)}
      />
    </WorkspaceShell>
  );
};
