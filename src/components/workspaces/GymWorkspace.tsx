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
  Minus,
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
  CalisthenicsLog,
  ExerciseDefinition,
  ExerciseEquipment,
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
import { OptionSelect } from '../OptionSelect';
import { WorkspaceShell } from './WorkspaceShell';
import { ExerciseDiagram } from './ExerciseDiagram';
import { WeeklyPlanManager, WorkoutPlanEditor } from './WorkoutPlanBuilder';

interface GymWorkspaceProps {
  routines: GymRoutine[];
  sessions: GymSession[];
  weeklyPlan?: WeeklyWorkoutPlan;
  tasks?: TaskItem[];
  calisthenicsLogs: CalisthenicsLog[];
  customExercises?: ExerciseDefinition[];
  weightUnit: 'kg' | 'lb';
  weekStart?: 'monday' | 'sunday';
  linkedTask?: TaskItem;
  onSaveWeeklyPlan?: (plan: WeeklyWorkoutPlan) => void;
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
  | 'calisthenics'
  | 'library'
  | 'routines'
  | 'history'
  | 'summary';

const PUSHUP_VARIATIONS = ['Standard', 'Diamond', 'Decline', 'Wide-Grip', 'Archer', 'Incline'];
const PULLUP_VARIATIONS = ['Standard Overhand', 'Chin-Up', 'Neutral Grip', 'Wide-Grip', 'Commando'];

const MUSCLE_FILTER_GROUPS = ['All', 'Chest', 'Back', 'Shoulders', 'Legs', 'Arms', 'Core', 'Full Body'];
const EQUIPMENT_LIST: ExerciseEquipment[] = ['Barbell', 'Dumbbell', 'Bodyweight', 'Cable', 'Machine', 'Kettlebell'];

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
  tasks = [],
  calisthenicsLogs,
  customExercises = [],
  weightUnit,
  weekStart = 'monday',
  linkedTask,
  onSaveWeeklyPlan,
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
  const [expandedLibId, setExpandedLibId] = useState<string | null>(null);
  const [customFormOpen, setCustomFormOpen] = useState(false);
  const [customName, setCustomName] = useState('');
  const [customMuscle, setCustomMuscle] = useState('Chest');
  const [customEquip, setCustomEquip] = useState<ExerciseEquipment>('Dumbbell');
  const [customMode, setCustomMode] = useState<ExerciseInputMode>('weight_reps');
  const [customRest, setCustomRest] = useState('75');
  const [customGuide, setCustomGuide] = useState('');

  // Calisthenics live counter + input
  const [calEx, setCalEx] = useState<'pushup' | 'pullup'>('pushup');
  const [calVar, setCalVar] = useState('Standard');
  const [calLoadType, setCalLoadType] = useState<'bodyweight' | 'weighted' | 'assisted'>('bodyweight');
  const [calLoadInput, setCalLoadInput] = useState('');
  const [calLiveCount, setCalLiveCount] = useState(0);
  const [calQueuedSets, setCalQueuedSets] = useState<number[]>([]);
  const [calRepsInput, setCalRepsInput] = useState('20, 20, 15');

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
    modifiedFromOriginal: boolean;
    fullModifiedExercises: WorkoutExercise[];
    routineSignature: string;
  } | null>(null);
  const [summaryRoutineSaved, setSummaryRoutineSaved] = useState(false);
  const [summaryRoutineUpdated, setSummaryRoutineUpdated] = useState(false);
  const [summaryUpdateConfirmOpen, setSummaryUpdateConfirmOpen] = useState(false);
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

  // Rest timer countdown
  useEffect(() => {
    if (restRemaining <= 0 || restPaused) return;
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
  }, [restRemaining, restPaused]);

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
    setCompletedSummary({
      session: savedSession,
      prs: achievedPrs,
      totalReps,
      completedSets: completedSetsTotal,
      sourceRoutineId: sourceRoutineIdForSummary,
      fromWeeklyPlan: fromWeeklyPlanForSummary,
      modifiedFromOriginal,
      fullModifiedExercises: fullModifiedForRoutine,
      routineSignature: sigNow,
    });
    setTab('summary');
    setTabHistory(() =>
      returnTarget === 'dashboard' ? ['dashboard', 'summary'] : ['dashboard', returnTarget, 'summary']
    );
  };

  // Filtered Offline Library
  const filteredLibrary = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    return allLibraryExercises.filter((ex) => {
      if (libMuscle !== 'All' && ex.muscleGroup !== libMuscle) return false;
      if (libEquip !== 'All' && ex.equipment !== libEquip) return false;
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
  }, [allLibraryExercises, libSearch, libMuscle, libEquip]);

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

  const logCalisthenics = (setsOverride?: number[]) => {
    const sets =
      setsOverride ||
      calRepsInput
        .split(/[,\s]+/)
        .map((n) => parseInt(n.trim(), 10))
        .filter((n) => Number.isFinite(n) && n > 0 && n <= 500);
    if (sets.length === 0) return;
    const rawLoad = parseFloat(calLoadInput) || 0;
    onSaveCalisthenics(
      {
        id: makeId('cal'),
        taskId: linkedTask?.id,
        exercise: calEx,
        variation: calVar,
        loadType: calLoadType,
        loadKg: calLoadType === 'bodyweight' ? 0 : Math.round((rawLoad / unitMult) * 10) / 10,
        sets,
        date: today,
        createdAt: new Date().toISOString(),
      },
      linkedTask?.id
    );
    setCalQueuedSets([]);
    setCalLiveCount(0);
    setFeedbackBanner(
      `Logged ${sets.reduce((a, b) => a + b, 0)} ${calEx === 'pushup' ? 'push-ups' : 'pull-ups'}!`
    );
    window.setTimeout(() => setFeedbackBanner(''), 2500);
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
    calisthenics: 'Push / Pull-Ups',
    library: 'Exercises',
    routines: 'My Plans',
    history: 'History',
    summary: 'Summary',
  };

  const summaryReturnLabel =
    summaryReturnTab === 'weekly'
      ? 'Weekly Plan'
      : summaryReturnTab === 'routines'
      ? 'My Plans'
      : 'Dashboard';

  const handleGymBack = (): boolean => {
    if (tab === 'library' && expandedLibId) {
      setExpandedLibId(null);
      return true;
    }
    if (tab === 'library' && customFormOpen) {
      setCustomFormOpen(false);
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
    (tab === 'library' && (Boolean(expandedLibId) || customFormOpen)) ||
    (tab === 'active' && (Boolean(expandedInfoId) || Boolean(expandedNotesId))) ||
    (tab === 'history' && Boolean(editingSessionId)) ||
    (tab === 'routines' && routineBuilderOpen);

  const canGoBackInternally = tab !== 'dashboard' || hasInternalSubView;

  const shellBackLabel = (() => {
    if (tab === 'library' && (expandedLibId || customFormOpen)) return 'Exercises';
    if (tab === 'active' && (expandedInfoId || expandedNotesId)) return 'Workout';
    if (tab === 'history' && editingSessionId) return 'History';
    if (tab === 'routines' && routineBuilderOpen) return 'My Plans';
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
          { id: 'routines', label: `My Plans (${routines.length})` },
          { id: 'library', label: 'Exercises' },
          { id: 'calisthenics', label: 'Push / Pull-Ups' },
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
                <div className="font-display text-base font-semibold text-[var(--fg)] truncate">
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
                        <div key={ex.id} className="flex items-center justify-between gap-2 py-1 text-[var(--fg)]">
                          <span className="truncate">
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
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-1">
              <div className="text-xs text-[var(--muted)]">Push-Ups Today</div>
              <div className="font-mono-num text-2xl font-semibold text-[var(--accent-2)]">
                {pushupTodayTotal} reps
              </div>
              <div className="text-xs text-[var(--muted)] font-mono-num">All-time best set: {pushupBestSet} reps</div>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-1">
              <div className="text-xs text-[var(--muted)]">Pull-Ups Today</div>
              <div className="font-mono-num text-2xl font-semibold text-[var(--gold)]">
                {pullupTodayTotal} reps
              </div>
              <div className="text-xs text-[var(--muted)] font-mono-num">All-time best set: {pullupBestSet} reps</div>
            </div>
          </div>

          {/* Personal Records Showcase */}
          {liftRecords.size > 0 && (
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <h2 className="font-display text-base font-semibold flex items-center gap-2">
                  <Trophy className="w-4 h-4 text-[var(--gold)]" />
                  Recorded Personal Records
                </h2>
                <span className="text-xs text-[var(--muted)]">{liftRecords.size} movements tracked</span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {Array.from(liftRecords.entries())
                  .filter(([, rec]) => rec.bestWeightKg > 0 || rec.bestReps > 0 || rec.bestHoldSec > 0)
                  .slice(0, 6)
                  .map(([key, rec]) => (
                    <div
                      key={key}
                      className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3 flex items-center justify-between gap-2"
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
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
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
                    <div key={s.id} className="py-2.5 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <div className="text-sm font-medium text-[var(--fg)] truncate">{s.routineName}</div>
                        <div className="text-xs text-[var(--muted)] font-mono-num">
                          {new Date(s.createdAt).toLocaleDateString()} · {s.exercises.length} exercises ·{' '}
                          {Math.round(s.totalVolumeKg * unitMult)} {weightUnit} · {Math.round(s.durationSec / 60)}m
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => onOpenCardStudio('gym', s)}
                        className="min-h-[36px] px-3 rounded-lg text-xs text-orange-400 hover:bg-orange-500/10 cursor-pointer shrink-0"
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
                    onClick={() => setRestRemaining((r) => Math.max(5, r - 15))}
                    className="min-h-[38px] px-2.5 rounded-lg bg-[var(--surface-2)] text-xs font-mono-num text-[var(--fg)] cursor-pointer"
                  >
                    -15s
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRestRemaining((r) => r + 15);
                      setRestTarget((t) => Math.max(t, restRemaining + 15));
                    }}
                    className="min-h-[38px] px-2.5 rounded-lg bg-[var(--surface-2)] text-xs font-mono-num text-[var(--fg)] cursor-pointer"
                  >
                    +15s
                  </button>
                  <button
                    type="button"
                    onClick={() => setRestPaused((p) => !p)}
                    className="min-h-[38px] px-3 rounded-lg bg-[var(--surface-2)] text-xs text-[var(--fg)] cursor-pointer"
                  >
                    {restPaused ? 'Resume' : 'Pause'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRestRemaining(0);
                      setRestPaused(false);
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
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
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
              <div className="flex flex-wrap items-center gap-2">
                {!sessionStarted ? (
                  <button
                    type="button"
                    onClick={startSessionClock}
                    className="min-h-[42px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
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
                    className="min-h-[42px] px-3.5 rounded-xl bg-[var(--surface-2)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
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
                      className="min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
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
                      className="min-h-[42px] px-3.5 rounded-xl border border-orange-500/45 bg-orange-500/10 text-xs font-medium text-orange-300 cursor-pointer"
                    >
                      Update Routine
                    </button>
                  )}
                <button
                  type="button"
                  onClick={finishWorkout}
                  className="min-h-[42px] px-4 rounded-xl bg-[var(--emerald)] text-white text-xs font-semibold cursor-pointer"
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
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-3 min-w-0">
                      <ExerciseDiagram name={ex.name} muscleGroup={ex.muscleGroup} className="w-12 h-12" />
                      <div className="min-w-0">
                        <h3 className="font-display text-base font-semibold text-[var(--fg)] truncate">
                          {ex.name}
                        </h3>
                        <p className="text-xs text-[var(--muted)]">
                          {ex.muscleGroup} · Rest {ex.restSeconds}s
                          {prevRec?.lastText ? ` · Prev ${prevRec.lastText}` : ''}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => setExpandedInfoId(infoOpen ? null : ex.id)}
                        aria-label="Form instructions"
                        className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg cursor-pointer ${
                          infoOpen ? 'bg-orange-500/20 text-orange-400' : 'hover:bg-[var(--surface-2)] text-[var(--muted)]'
                        }`}
                      >
                        <Info className="w-4 h-4" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExpandedNotesId(notesOpen ? null : ex.id)}
                        aria-label="Exercise note"
                        className={`min-w-[36px] min-h-[36px] flex items-center justify-center rounded-lg cursor-pointer ${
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
                        className="min-w-[34px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => moveExercise(exIdx, 1)}
                        aria-label="Move down"
                        className="min-w-[34px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setExercises((prev) => prev.filter((item) => item.id !== ex.id))}
                        aria-label="Remove exercise"
                        className="min-w-[34px] min-h-[36px] flex items-center justify-center rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* Expandable Form Cues & Rest Customization */}
                  {infoOpen && (
                    <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/50 p-3.5 space-y-2.5 text-xs">
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <span className="font-semibold text-[var(--fg)]">
                          {def.equipment} · {def.secondaryMuscles?.length ? `Secondary: ${def.secondaryMuscles.join(', ')}` : def.muscleGroup}
                        </span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[var(--muted)]">Rest timer:</span>
                          {[45, 60, 90, 120, 150].map((sec) => (
                            <button
                              key={sec}
                              type="button"
                              onClick={() =>
                                setExercises((prev) =>
                                  prev.map((item) => (item.id === ex.id ? { ...item, restSeconds: sec } : item))
                                )
                              }
                              className={`px-2 py-1 rounded-md font-mono-num cursor-pointer ${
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
                      className="w-full min-h-[38px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-xs text-[var(--fg)]"
                    />
                  )}

                  {/* Adaptive Set Rows */}
                  <div className="space-y-2">
                    {ex.sets.map((s, sIdx) => {
                      const isWeightPr =
                        mode === 'weight_reps' &&
                        s.completed &&
                        s.weightKg > 0 &&
                        (!prevRec || s.weightKg > prevRec.bestWeightKg);

                      return (
                        <div
                          key={s.id}
                          className={`rounded-xl p-2 border transition-colors ${
                            s.completed
                              ? 'border-[var(--emerald)]/35 bg-[var(--emerald)]/8'
                              : 'border-transparent bg-[var(--surface-2)]/35'
                          }`}
                        >
                          <div className="grid grid-cols-12 items-center gap-1.5 sm:gap-2 text-xs">
                            <span className="col-span-1 font-mono-num text-[var(--muted)] text-center">
                              {sIdx + 1}
                            </span>

                            {/* Column 2..4: Mode-appropriate modifier */}
                            {mode === 'weight_reps' && (
                              <div className="col-span-3">
                                <OptionSelect<SetType>
                                  value={s.type}
                                  title="Set Type"
                                  onChange={(val) => updateSet(ex.id, s.id, { type: val })}
                                  options={[
                                    { value: 'warmup', label: 'Warm' },
                                    { value: 'working', label: 'Work' },
                                    { value: 'drop', label: 'Drop' },
                                    { value: 'superset', label: 'Super' },
                                  ]}
                                  triggerClassName="min-h-[38px] px-2 text-xs bg-[var(--surface)]"
                                />
                              </div>
                            )}

                            {mode === 'bodyweight_reps' && (
                              <div className="col-span-5">
                                <OptionSelect
                                  value={s.variation || def.variations?.[0] || 'Standard'}
                                  title="Variation"
                                  onChange={(val) => updateSet(ex.id, s.id, { variation: val })}
                                  options={(def.variations || ['Standard', 'Tempo', 'Paused']).map((v) => ({
                                    value: v,
                                    label: v,
                                  }))}
                                  triggerClassName="min-h-[38px] px-2 text-xs bg-[var(--surface)]"
                                />
                              </div>
                            )}

                            {mode === 'weighted_or_assisted' && (
                              <div className="col-span-4">
                                <OptionSelect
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
                                  triggerClassName="min-h-[38px] px-2 text-xs bg-[var(--surface)]"
                                />
                              </div>
                            )}

                            {mode === 'timed_hold' && (
                              <div className="col-span-4">
                                <OptionSelect
                                  value={s.variation || def.variations?.[0] || 'Standard'}
                                  title="Hold Variation"
                                  onChange={(val) => updateSet(ex.id, s.id, { variation: val })}
                                  options={(def.variations || ['Standard', 'Weighted']).map((v) => ({
                                    value: v,
                                    label: v,
                                  }))}
                                  triggerClassName="min-h-[38px] px-2 text-xs bg-[var(--surface)]"
                                />
                              </div>
                            )}

                            {/* Metric inputs according to inputMode */}
                            {mode === 'weight_reps' && (
                              <>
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
                                  className="col-span-3 min-h-[38px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)] text-center"
                                />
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
                                  placeholder="reps"
                                  className="col-span-3 min-h-[38px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)] text-center"
                                />
                              </>
                            )}

                            {mode === 'bodyweight_reps' && (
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
                                placeholder="reps"
                                className="col-span-4 min-h-[38px] px-2.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)] text-center"
                              />
                            )}

                            {mode === 'weighted_or_assisted' && (
                              <>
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
                                  className="col-span-2 min-h-[38px] px-1.5 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)] text-center disabled:opacity-40"
                                />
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
                                  placeholder="reps"
                                  className="col-span-3 min-h-[38px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)] text-center"
                                />
                              </>
                            )}

                            {mode === 'timed_hold' && (
                              <div className="col-span-5 flex items-center gap-1">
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
                                  placeholder="sec"
                                  className="flex-1 min-w-0 min-h-[38px] px-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)] text-center"
                                />
                                <button
                                  type="button"
                                  onClick={() => {
                                    if (activeHoldSetId === s.id) {
                                      updateSet(ex.id, s.id, { durationSec: holdSecLive, completed: true });
                                      setActiveHoldSetId(null);
                                      setRestRemaining(ex.restSeconds);
                                      setRestTarget(ex.restSeconds);
                                      setRestPaused(false);
                                    } else {
                                      setHoldSecLive(0);
                                      setActiveHoldSetId(s.id);
                                    }
                                  }}
                                  className={`min-h-[38px] px-2.5 rounded-lg text-[11px] font-medium cursor-pointer shrink-0 ${
                                    activeHoldSetId === s.id
                                      ? 'bg-orange-500 text-white'
                                      : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--fg)]'
                                  }`}
                                >
                                  {activeHoldSetId === s.id ? 'Stop' : 'Time'}
                                </button>
                              </div>
                            )}

                            {/* Complete Set Check Button (never auto-starts timer) */}
                            <button
                              type="button"
                              onClick={() => {
                                const nextDone = !s.completed;
                                updateSet(ex.id, s.id, { completed: nextDone });
                                if (nextDone && sessionStarted) {
                                  setRestRemaining(ex.restSeconds);
                                  setRestTarget(ex.restSeconds);
                                  setRestPaused(false);
                                }
                              }}
                              aria-label="Toggle set completed"
                              className={`col-span-2 min-h-[38px] rounded-lg flex items-center justify-center gap-1 cursor-pointer transition-colors ${
                                s.completed
                                  ? 'bg-[var(--emerald)] text-white'
                                  : 'bg-[var(--surface)] border border-[var(--border)] text-[var(--muted)] hover:text-[var(--fg)]'
                              }`}
                            >
                              <Check className="w-4 h-4" />
                            </button>
                          </div>

                          {(isWeightPr || ex.sets.length > 1) && (
                            <div className="flex items-center justify-between pt-1 px-1 text-[10px]">
                              <span>
                                {isWeightPr && (
                                  <span className="text-[var(--gold)] font-semibold">
                                    ★ New Max Weight PR
                                  </span>
                                )}
                              </span>
                              {ex.sets.length > 1 && (
                                <button
                                  type="button"
                                  onClick={() => removeSet(ex.id, s.id)}
                                  className="text-[var(--muted)] hover:text-[var(--danger)] cursor-pointer"
                                >
                                  Remove set
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })}
                  </div>

                  <div className="flex flex-wrap gap-2 pt-1">
                    <button
                      type="button"
                      onClick={() => addSet(ex.id, 'working')}
                      className="min-h-[36px] px-3 rounded-lg text-xs text-orange-400 hover:bg-orange-500/10 flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3.5 h-3.5" /> Add Set
                    </button>
                    {mode === 'weight_reps' && (
                      <>
                        <button
                          type="button"
                          onClick={() => addSet(ex.id, 'drop')}
                          className="min-h-[36px] px-3 rounded-lg text-xs text-[var(--muted)] hover:bg-[var(--surface-2)] cursor-pointer"
                        >
                          + Drop Set
                        </button>
                        <button
                          type="button"
                          onClick={() => addSet(ex.id, 'superset')}
                          className="min-h-[36px] px-3 rounded-lg text-xs text-[var(--muted)] hover:bg-[var(--surface-2)] cursor-pointer"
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
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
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

      {/* 3. CALISTHENICS COUNTER & TRACKER */}
      {tab === 'calisthenics' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-1">
              <div className="text-xs text-[var(--muted)]">Push-Ups Today</div>
              <div className="font-mono-num text-3xl font-semibold text-[var(--accent-2)]">
                {pushupTodayTotal}
              </div>
              <div className="text-xs text-[var(--muted)]">Best set: {pushupBestSet} reps</div>
            </div>
            <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-1">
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
                  calEx === 'pushup' ? 'bg-orange-500 text-white' : 'bg-[var(--surface-2)] text-[var(--muted)]'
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
                  calEx === 'pullup' ? 'bg-orange-500 text-white' : 'bg-[var(--surface-2)] text-[var(--muted)]'
                }`}
              >
                Pull-Ups
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              <OptionSelect
                label="Variation"
                value={calVar}
                onChange={setCalVar}
                options={(calEx === 'pushup' ? PUSHUP_VARIATIONS : PULLUP_VARIATIONS).map((v) => ({
                  value: v,
                  label: v,
                }))}
                triggerClassName="min-h-[42px]"
              />
              <OptionSelect<'bodyweight' | 'weighted' | 'assisted'>
                label="Load"
                value={calLoadType}
                onChange={setCalLoadType}
                options={[
                  { value: 'bodyweight', label: 'Bodyweight' },
                  { value: 'weighted', label: 'Weighted (+)' },
                  { value: 'assisted', label: 'Assisted (-)' },
                ]}
                triggerClassName="min-h-[42px]"
              />
              {calLoadType !== 'bodyweight' && (
                <div className="space-y-1">
                  <span className="text-[var(--muted)] block text-xs">Extra Load ({weightUnit})</span>
                  <input
                    type="number"
                    min="0"
                    value={calLoadInput}
                    onChange={(e) => setCalLoadInput(e.target.value)}
                    placeholder={`Load (${weightUnit})`}
                    className="w-full min-h-[42px] px-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm font-mono-num text-[var(--fg)]"
                  />
                </div>
              )}
            </div>

            {/* Interactive Live Rep Counter */}
            <div className="rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/40 p-4 space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-[var(--fg)]">Quick Set Rep Counter</span>
                {calQueuedSets.length > 0 && (
                  <span className="text-xs font-mono-num text-orange-400">
                    Queued sets: {calQueuedSets.join(' · ')} ({calQueuedSets.reduce((a, b) => a + b, 0)} reps)
                  </span>
                )}
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  onClick={() => setCalLiveCount((c) => Math.max(0, c - 1))}
                  aria-label="Subtract 1 rep"
                  className="min-w-[44px] min-h-[44px] rounded-xl bg-[var(--surface)] border border-[var(--border)] flex items-center justify-center cursor-pointer"
                >
                  <Minus className="w-4 h-4" />
                </button>
                <div className="min-w-[70px] text-center font-mono-num text-2xl font-semibold text-[var(--fg)]">
                  {calLiveCount}
                </div>
                <button
                  type="button"
                  onClick={() => setCalLiveCount((c) => c + 1)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-mono-num font-semibold cursor-pointer"
                >
                  +1
                </button>
                <button
                  type="button"
                  onClick={() => setCalLiveCount((c) => c + 5)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-mono-num font-semibold cursor-pointer"
                >
                  +5
                </button>
                <button
                  type="button"
                  onClick={() => setCalLiveCount((c) => c + 10)}
                  className="min-h-[44px] px-3.5 rounded-xl bg-[var(--surface)] border border-[var(--border)] text-xs font-mono-num font-semibold cursor-pointer"
                >
                  +10
                </button>
                <button
                  type="button"
                  disabled={calLiveCount <= 0}
                  onClick={() => {
                    if (calLiveCount <= 0) return;
                    setCalQueuedSets((q) => [...q, calLiveCount]);
                    setCalLiveCount(0);
                  }}
                  className="min-h-[44px] px-4 rounded-xl bg-orange-500/20 border border-orange-500/40 text-orange-400 text-xs font-semibold cursor-pointer disabled:opacity-40 ml-auto"
                >
                  Queue Set
                </button>
              </div>

              {calQueuedSets.length > 0 && (
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => logCalisthenics(calQueuedSets)}
                    className="min-h-[42px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Queued Sets ({calQueuedSets.reduce((a, b) => a + b, 0)} reps)
                  </button>
                  <button
                    type="button"
                    onClick={() => setCalQueuedSets([])}
                    className="min-h-[42px] px-3 rounded-xl border border-[var(--border)] text-xs text-[var(--muted)] cursor-pointer"
                  >
                    Clear Queue
                  </button>
                </div>
              )}
            </div>

            {/* Direct Multi-Set Text Entry */}
            <div className="space-y-1.5">
              <label className="text-xs text-[var(--muted)]">
                Or enter sets directly (comma-separated, e.g. 25, 25, 20)
              </label>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={calRepsInput}
                  onChange={(e) => setCalRepsInput(e.target.value)}
                  className="flex-1 min-h-[44px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 font-mono-num text-sm text-[var(--fg)]"
                />
                <button
                  type="button"
                  onClick={() => logCalisthenics()}
                  className="min-h-[44px] px-5 rounded-xl bg-orange-500 text-white text-sm font-medium cursor-pointer shrink-0"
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
                className="min-h-[42px] px-4 rounded-xl bg-[var(--accent-soft)] text-xs font-medium text-[var(--fg)] flex items-center gap-2 cursor-pointer"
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
                {[...calisthenicsLogs]
                  .reverse()
                  .slice(0, 15)
                  .map((l) => (
                    <div key={l.id} className="py-2.5 flex items-center justify-between gap-3 text-xs">
                      <div className="min-w-0">
                        <span className="font-medium text-[var(--fg)] capitalize">{l.exercise}s</span>
                        <span className="text-[var(--muted)]">
                          {' '}
                          · {l.variation} · {l.loadType}
                          {l.loadKg > 0 ? ` (${toDisplayWeight(l.loadKg)}${weightUnit})` : ''} · {l.date}
                        </span>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="font-mono-num text-[var(--fg)]">
                          {l.sets.join(' + ')} = {l.sets.reduce((a, b) => a + b, 0)}
                        </span>
                        {onDeleteCalisthenics && (
                          <button
                            type="button"
                            onClick={() => onDeleteCalisthenics(l.id)}
                            aria-label="Delete log"
                            className="min-w-[32px] min-h-[32px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 4. OFFLINE EXERCISE LIBRARY & CUSTOM CREATOR */}
      {tab === 'library' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="font-display text-base font-semibold">Offline Exercise Library</h2>
                <p className="text-xs text-[var(--muted)]">
                  Search movements, view form cues, or create custom exercises.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setCustomFormOpen((o) => !o)}
                className="min-h-[40px] px-3.5 rounded-xl bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
                Create Custom Exercise
              </button>
            </div>

            {customFormOpen && (
              <div className="rounded-xl border border-orange-500/40 bg-[var(--surface-2)]/50 p-4 space-y-3">
                <div className="text-xs font-semibold text-[var(--fg)]">New Custom Exercise</div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 text-xs">
                  <input
                    type="text"
                    value={customName}
                    onChange={(e) => setCustomName(e.target.value)}
                    placeholder="Exercise name (e.g., Landmine Press)"
                    className="sm:col-span-2 min-h-[42px] px-3.5 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-sm text-[var(--fg)]"
                  />
                  <OptionSelect
                    label="Muscle Group"
                    value={customMuscle}
                    onChange={setCustomMuscle}
                    options={MUSCLE_FILTER_GROUPS.filter((g) => g !== 'All').map((g) => ({
                      value: g,
                      label: g,
                    }))}
                    triggerClassName="min-h-[40px]"
                  />
                  <OptionSelect<ExerciseEquipment>
                    label="Equipment"
                    value={customEquip}
                    onChange={setCustomEquip}
                    options={EQUIPMENT_LIST.map((eq) => ({ value: eq, label: eq }))}
                    triggerClassName="min-h-[40px]"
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
                    triggerClassName="min-h-[40px]"
                  />
                  <div className="space-y-1">
                    <span className="text-[var(--muted)] block">Default Rest (sec)</span>
                    <input
                      type="number"
                      min="15"
                      value={customRest}
                      onChange={(e) => setCustomRest(e.target.value)}
                      className="w-full min-h-[40px] px-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] font-mono-num text-[var(--fg)]"
                    />
                  </div>
                </div>
                <textarea
                  rows={2}
                  value={customGuide}
                  onChange={(e) => setCustomGuide(e.target.value)}
                  placeholder="Optional form cues (one step per line)..."
                  className="w-full p-3 rounded-xl border border-[var(--border)] bg-[var(--surface)] text-xs text-[var(--fg)]"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={handleSaveCustomExercise}
                    className="min-h-[40px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                  >
                    Save Exercise
                  </button>
                  <button
                    type="button"
                    onClick={() => setCustomFormOpen(false)}
                    className="min-h-[40px] px-4 rounded-xl border border-[var(--border)] text-xs text-[var(--muted)] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {/* Search & Filters */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <div className="relative">
                <Search className="w-4 h-4 text-[var(--muted)] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                <input
                  type="text"
                  value={libSearch}
                  onChange={(e) => setLibSearch(e.target.value)}
                  placeholder="Search exercises..."
                  className="w-full min-h-[42px] pl-9 pr-3 rounded-xl border border-[var(--border)] bg-[var(--surface-2)]/60 text-sm text-[var(--fg)]"
                />
              </div>
              <OptionSelect
                value={libMuscle}
                title="Filter by Muscle Group"
                onChange={setLibMuscle}
                options={MUSCLE_FILTER_GROUPS.map((m) => ({ value: m, label: m === 'All' ? 'All Muscles' : m }))}
                triggerClassName="min-h-[42px]"
              />
              <OptionSelect
                value={libEquip}
                title="Filter by Equipment"
                onChange={setLibEquip}
                options={['All', ...EQUIPMENT_LIST].map((eq) => ({
                  value: eq,
                  label: eq === 'All' ? 'All Equipment' : eq,
                }))}
                triggerClassName="min-h-[42px]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {filteredLibrary.map((ex) => {
              const expanded = expandedLibId === ex.id;
              return (
                <div
                  key={ex.id}
                  className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-3 min-w-0">
                      <ExerciseDiagram name={ex.name} muscleGroup={ex.muscleGroup} className="w-12 h-12" />
                      <div className="min-w-0">
                        <div className="text-sm font-semibold text-[var(--fg)] truncate">
                          {ex.name}
                        </div>
                        <div className="text-xs text-[var(--muted)]">
                          {ex.muscleGroup} · {ex.equipment} · {ex.restSeconds}s rest
                          {ex.isCustom ? ' · Custom' : ''}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          addExerciseToWorkout(ex);
                          navigateTab('active');
                        }}
                        className="min-h-[38px] px-3 rounded-xl bg-orange-500 text-white text-xs font-semibold cursor-pointer"
                      >
                        + Add
                      </button>
                      {ex.isCustom && onDeleteCustomExercise && (
                        <button
                          type="button"
                          onClick={() => onDeleteCustomExercise(ex.id)}
                          aria-label="Delete custom exercise"
                          className="min-w-[34px] min-h-[38px] rounded-lg hover:bg-[var(--surface-2)] text-[var(--muted)] hover:text-[var(--danger)] flex items-center justify-center cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                  </div>

                  {ex.instructions && ex.instructions.length > 0 && (
                    <div>
                      <button
                        type="button"
                        onClick={() => setExpandedLibId(expanded ? null : ex.id)}
                        className="text-[11px] text-orange-400 hover:underline cursor-pointer"
                      >
                        {expanded ? 'Hide form guide' : 'Show form guide'}
                      </button>
                      {expanded && (
                        <ul className="mt-2 space-y-1 text-xs text-[var(--muted)] list-disc list-inside">
                          {ex.instructions.map((step, i) => (
                            <li key={i}>{step}</li>
                          ))}
                        </ul>
                      )}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* 5. CUSTOM WORKOUT PLANS / ROUTINES */}
      {tab === 'routines' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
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
                className="min-h-[40px] px-3.5 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] flex items-center gap-1.5 cursor-pointer"
              >
                <Calendar className="w-4 h-4 text-orange-400" />
                Weekly Schedule
              </button>
              <button
                type="button"
                onClick={() => {
                  setEditingRoutineTarget(null);
                  setRoutineBuilderOpen(true);
                }}
                className="min-h-[40px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
              >
                <Plus className="w-4 h-4" />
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

          <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
            {routines.length === 0 ? (
              <div className="py-6 text-center space-y-3">
                <Layers className="w-7 h-7 text-[var(--muted)] mx-auto" />
                <p className="text-sm text-[var(--muted)]">
                  No custom workout plans yet. Tap &ldquo;Create Workout Plan&rdquo; above to build your first split.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-[var(--border)]">
                {routines.map((rt) => (
                  <div key={rt.id} className="py-3.5 flex flex-wrap items-center justify-between gap-3">
                    <div className="min-w-0">
                      <div className="text-sm font-medium text-[var(--fg)] truncate">{rt.name}</div>
                      <div className="text-xs text-[var(--muted)]">
                        {rt.exercises.length} exercises · {rt.exercises.map((e) => e.name).slice(0, 3).join(', ')}
                        {rt.exercises.length > 3 ? '…' : ''}
                      </div>
                      {rt.notes && <div className="text-[11px] text-[var(--muted)] mt-0.5">{rt.notes}</div>}
                    </div>
                    <div className="flex flex-wrap gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          prepareWorkoutSession(
                            rt.name,
                            cloneExercisesFreshForWorkout(rt.exercises, sessions),
                            { routineId: rt.id }
                          );
                        }}
                        className="min-h-[40px] px-4 rounded-xl bg-orange-500 text-white text-xs font-semibold flex items-center gap-1.5 cursor-pointer"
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
                        className="min-h-[40px] px-3 rounded-xl border border-[var(--border)] text-xs font-medium text-[var(--fg)] cursor-pointer"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => onDeleteRoutine(rt.id)}
                        className="min-h-[40px] px-3 rounded-xl border border-[var(--border)] text-xs text-[var(--danger)] cursor-pointer"
                      >
                        Delete
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 6. WORKOUT COMPLETION SUMMARY */}
      {tab === 'summary' && completedSummary && (
        <div className="rounded-2xl border border-[var(--emerald)]/40 bg-[var(--surface)] p-5 sm:p-6 space-y-5">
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

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="rounded-xl bg-[var(--surface-2)]/70 p-3.5">
              <div className="text-xs text-[var(--muted)]">Duration</div>
              <div className="font-mono-num text-xl font-semibold mt-0.5">
                {formatClock(completedSummary.session.durationSec)}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/70 p-3.5">
              <div className="text-xs text-[var(--muted)]">Total Volume</div>
              <div className="font-mono-num text-xl font-semibold mt-0.5">
                {Math.round(completedSummary.session.totalVolumeKg * unitMult)} {weightUnit}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/70 p-3.5">
              <div className="text-xs text-[var(--muted)]">Completed Sets</div>
              <div className="font-mono-num text-xl font-semibold mt-0.5">
                {completedSummary.completedSets}
              </div>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/70 p-3.5">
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
            // Scenario A (unmodified saved routine) & Scenario B (weekly schedule workout): never show Save as Routine.
            // Scenario C (custom brand-new workout): show Save as Routine once until saved.
            const canSaveNewRoutine =
              !completedSummary.fromWeeklyPlan &&
              !summarySourceRoutine &&
              !summaryMatchesExistingRoutine &&
              !summaryRoutineSaved &&
              completedSummary.fullModifiedExercises.length > 0;
            // Scenario D (existing saved routine meaningfully modified during workout): require explicit confirmation.
            const canUpdateExistingRoutine =
              !completedSummary.fromWeeklyPlan &&
              Boolean(summarySourceRoutine) &&
              completedSummary.modifiedFromOriginal &&
              !summaryRoutineUpdated &&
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
              </div>
            );
          })()}
        </div>
      )}

      {/* 7. HISTORY */}
      {tab === 'history' && (
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <h3 className="font-display text-base font-semibold flex items-center gap-2">
            <History className="w-4 h-4 text-orange-400" />
            Workout History
          </h3>
          {sessions.length === 0 ? (
            <div className="py-8 text-center space-y-2">
              <Dumbbell className="w-6 h-6 text-[var(--muted)] mx-auto" />
              <p className="text-sm text-[var(--muted)]">Complete a workout session to track volume and PRs.</p>
            </div>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {[...sessions].reverse().map((s) => {
                const isEditing = editingSessionId === s.id;
                return (
                  <div key={s.id} className="py-3.5 space-y-2">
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
                          <div className="text-sm font-medium text-[var(--fg)] truncate">{s.routineName}</div>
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
    </WorkspaceShell>
  );
};
