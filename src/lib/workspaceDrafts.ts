import type {
  GpsPoint,
  RunSplit,
  RunType,
  StudyRecord,
  WeekdayKey,
  WorkoutExercise,
} from '../types/levelup';

const DRAFT_KEYS = {
  gym: 'lu_draft_gym_v1',
  running: 'lu_draft_running_v1',
  study: 'lu_draft_study_v1',
  reading: 'lu_draft_reading_v1',
  meditation: 'lu_draft_meditation_v1',
} as const;

export interface GymDraft {
  routineName: string;
  routineId?: string;
  plannedDay?: WeekdayKey;
  scheduledDate?: string;
  fromWeeklyPlan?: boolean;
  originalPlanSignature?: string;
  exercises: WorkoutExercise[];
  sessionSec: number;
  sessionActive: boolean;
  sessionStarted: boolean;
  lastTickAt: number;
  startedAt: string;
  linkedTaskId?: string;
  notes?: string;
  updatedAt: string;
}

export interface RunningDraft {
  runType: RunType;
  title: string;
  targetDist: string;
  autoPause: boolean;
  audioEnabled: boolean;
  trackingState: 'running' | 'paused';
  points: GpsPoint[];
  distanceM: number;
  elapsedSec: number;
  movingSec: number;
  elevationGainM: number;
  splits: RunSplit[];
  lastTickAt: number;
  linkedTaskId?: string;
  updatedAt: string;
}

export interface StudyDraft {
  subject: string;
  topic: string;
  kind: StudyRecord['kind'];
  notes: string;
  mode: 'open' | 'pomodoro';
  phase: 'focus' | 'break';
  focusTargetMin: number;
  breakTargetMin: number;
  timerSec: number;
  focusTotalSec: number;
  breakTotalSec: number;
  cyclesCompleted: number;
  running: boolean;
  lastTickAt: number;
  linkedTaskId?: string;
  updatedAt: string;
}

export interface ReadingDraft {
  bookId: string;
  elapsedSec: number;
  running: boolean;
  lastTickAt: number;
  startPage: number;
  linkedTaskId?: string;
  updatedAt: string;
}

export interface MeditationDraft {
  mode: 'timer' | 'box' | '4-7-8';
  presetMin: number;
  elapsed: number;
  running: boolean;
  lastTickAt: number;
  reflection: string;
  linkedTaskId?: string;
  updatedAt: string;
}

export type WorkspaceDraftKey = keyof typeof DRAFT_KEYS;

export function saveWorkspaceDraft<T>(key: WorkspaceDraftKey, draft: T): void {
  try {
    localStorage.setItem(DRAFT_KEYS[key], JSON.stringify(draft));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadWorkspaceDraft<T>(key: WorkspaceDraftKey): T | null {
  try {
    const raw = localStorage.getItem(DRAFT_KEYS[key]);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function clearWorkspaceDraft(key: WorkspaceDraftKey): void {
  try {
    localStorage.removeItem(DRAFT_KEYS[key]);
  } catch {
    // Ignore
  }
}

export function hasActiveWorkspaceDraft(key: WorkspaceDraftKey): boolean {
  return loadWorkspaceDraft(key) !== null;
}
