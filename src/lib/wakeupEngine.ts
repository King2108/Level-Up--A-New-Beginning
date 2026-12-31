import type {
  WakeUpAlarm,
  WakeUpAlarmSound,
  WakeUpAlarmState,
  WakeUpBackupMissionType,
  WakeUpDayNumber,
  WakeUpDifficulty,
  WakeUpHistoryRecord,
  WakeUpMissionType,
  WakeUpSettings,
} from '../types/levelup';
import { makeId, todayISO } from './storage';
import {
  selectContextAwareWakeUpMission,
  type WakeUpSelectionContext,
} from './intelligenceVerify';
import type { CalisthenicsLog, GymSession } from '../types/levelup';

export const WAKEUP_DIFFICULTY_META: Record<
  WakeUpDifficulty,
  {
    label: string;
    description: string;
    pushupReps: number;
    squatReps: number;
    plankSeconds: number;
    breathingCycles: number;
  }
> = {
  gentle: {
    label: 'Gentle Morning',
    description: 'Low-intensity movement to wake up smoothly without strain.',
    pushupReps: 6,
    squatReps: 8,
    plankSeconds: 20,
    breathingCycles: 3,
  },
  moderate: {
    label: 'Balanced Wake-Up',
    description: 'Focused bodyweight activation to shake off morning grogginess.',
    pushupReps: 12,
    squatReps: 15,
    plankSeconds: 35,
    breathingCycles: 4,
  },
  challenging: {
    label: 'High Discipline',
    description: 'Demanding morning set for locked-in energy.',
    pushupReps: 20,
    squatReps: 25,
    plankSeconds: 55,
    breathingCycles: 5,
  },
};

export const WAKEUP_MISSION_META: Record<
  WakeUpMissionType,
  {
    label: string;
    shortLabel: string;
    unit: 'reps' | 'seconds';
    prepCue: string;
    cameraPlacement: string;
    formSummary: string;
  }
> = {
  pushup: {
    label: 'Push-Ups Mission',
    shortLabel: 'Push-Ups',
    unit: 'reps',
    prepCue: 'Place your phone propped sideways on the floor or low shelf 1.5–2m away.',
    cameraPlacement: 'Side profile showing shoulders, hips, and knees/ankles clearly.',
    formSummary: 'Lower chest smoothly with a straight plank line, then press back up to lock out each rep.',
  },
  squat: {
    label: 'Squats Mission',
    shortLabel: 'Squats',
    unit: 'reps',
    prepCue: 'Prop your phone at waist height 2m away so your full body fits inside the frame.',
    cameraPlacement: 'Front or diagonal-front view showing shoulders, hips, knees, and ankles.',
    formSummary: 'Sit hips back and bend knees to parallel depth, then stand tall to complete each rep.',
  },
  plank: {
    label: 'Plank Hold Mission',
    shortLabel: 'Plank Hold',
    unit: 'seconds',
    prepCue: 'Place your phone on the floor angled sideways 1.5–2m away.',
    cameraPlacement: 'Side view showing shoulder, hip, and ankle alignment.',
    formSummary: 'Hold a steady straight body line. The timer pauses automatically if posture drops or leaves view.',
  },
};

export const WAKEUP_DAY_LABELS: { day: WakeUpDayNumber; short: string; label: string }[] = [
  { day: 1, short: 'Mon', label: 'Monday' },
  { day: 2, short: 'Tue', label: 'Tuesday' },
  { day: 3, short: 'Wed', label: 'Wednesday' },
  { day: 4, short: 'Thu', label: 'Thursday' },
  { day: 5, short: 'Fri', label: 'Friday' },
  { day: 6, short: 'Sat', label: 'Saturday' },
  { day: 0, short: 'Sun', label: 'Sunday' },
];

export const WAKEUP_SOUND_OPTIONS: { value: WakeUpAlarmSound; label: string; description: string }[] = [
  { value: 'alarm_default', label: 'Device Default Alarm', description: 'Uses your system default alarm sound.' },
  { value: 'bell', label: 'Resonant Bell', description: 'Clear escalating chime tone.' },
  { value: 'pulse', label: 'Crisp Pulse', description: 'Rhythmic wake-up alert pattern.' },
  { value: 'rise', label: 'Gentle Rise', description: 'Gradual ascending wake melody.' },
];

export const WAKEUP_BACKUP_OPTIONS: { value: WakeUpBackupMissionType; label: string; description: string }[] = [
  {
    value: 'breathing_hold',
    label: 'Guided Grounding Breath Sequence',
    description: 'Non-camera paced breathing & hold checkpoints if camera is blocked or lighting fails.',
  },
  {
    value: 'tap_sequence',
    label: 'Focus Math & Sequence Tap',
    description: 'Non-camera multi-step mental alertness check so an alarm never traps you.',
  },
];

export function createDefaultWakeUpSettings(): WakeUpSettings {
  return {
    defaultDifficulty: 'moderate',
    defaultVolumePct: 85,
    defaultSound: 'alarm_default',
    defaultVibrate: true,
    defaultEligibleExercises: ['pushup', 'squat', 'plank'],
    defaultBackupMission: 'breathing_hold',
    allowSnoozeByDefault: true,
    defaultSnoozeMinutes: 5,
    defaultMaxSnoozes: 2,
    gentleWarmupSec: 5,
    voiceCuesEnabled: false,
    showLivePoseSkeleton: true,
    requireExplicitEmergencyConfirm: true,
    updatedAt: new Date().toISOString(),
  };
}

export function normalizeWakeUpSettings(raw: Partial<WakeUpSettings> | undefined): WakeUpSettings {
  const base = createDefaultWakeUpSettings();
  if (!raw || typeof raw !== 'object') return base;
  const eligible = Array.isArray(raw.defaultEligibleExercises)
    ? raw.defaultEligibleExercises.filter(
        (x): x is WakeUpMissionType => x === 'pushup' || x === 'squat' || x === 'plank'
      )
    : base.defaultEligibleExercises;
  return {
    ...base,
    ...raw,
    defaultDifficulty:
      raw.defaultDifficulty === 'gentle' || raw.defaultDifficulty === 'moderate' || raw.defaultDifficulty === 'challenging'
        ? raw.defaultDifficulty
        : base.defaultDifficulty,
    defaultVolumePct:
      typeof raw.defaultVolumePct === 'number'
        ? Math.min(100, Math.max(10, Math.round(raw.defaultVolumePct)))
        : base.defaultVolumePct,
    defaultEligibleExercises: eligible.length > 0 ? Array.from(new Set(eligible)) : ['pushup', 'squat', 'plank'],
    defaultSnoozeMinutes:
      typeof raw.defaultSnoozeMinutes === 'number'
        ? Math.min(30, Math.max(1, Math.round(raw.defaultSnoozeMinutes)))
        : base.defaultSnoozeMinutes,
    defaultMaxSnoozes:
      typeof raw.defaultMaxSnoozes === 'number'
        ? Math.min(5, Math.max(0, Math.round(raw.defaultMaxSnoozes)))
        : base.defaultMaxSnoozes,
    gentleWarmupSec:
      typeof raw.gentleWarmupSec === 'number'
        ? Math.min(15, Math.max(0, Math.round(raw.gentleWarmupSec)))
        : base.gentleWarmupSec,
  };
}

export function createWakeUpAlarm(
  settings: WakeUpSettings,
  overrides: Partial<WakeUpAlarm> = {}
): WakeUpAlarm {
  const nowIso = new Date().toISOString();
  const base: WakeUpAlarm = {
    id: makeId('wup'),
    label: 'Morning Wake-Up Mission',
    time: '06:30',
    enabled: false,
    repeatDays: [1, 2, 3, 4, 5],
    sound: settings.defaultSound,
    volumePct: settings.defaultVolumePct,
    vibrate: settings.defaultVibrate,
    difficulty: settings.defaultDifficulty,
    eligibleExercises: [...settings.defaultEligibleExercises],
    backupMissionType: settings.defaultBackupMission,
    snoozeEnabled: settings.allowSnoozeByDefault,
    snoozeMinutes: settings.defaultSnoozeMinutes,
    maxSnoozes: settings.defaultMaxSnoozes,
    state: 'cancelled',
    createdAt: nowIso,
    updatedAt: nowIso,
    ...overrides,
  };
  base.nextTriggerAtMs = base.enabled ? computeNextAlarmTriggerMs(base) ?? undefined : undefined;
  base.state = base.enabled ? 'scheduled' : 'cancelled';
  return base;
}

export function normalizeWakeUpAlarm(raw: Partial<WakeUpAlarm>): WakeUpAlarm | null {
  if (!raw || typeof raw.id !== 'string' || !raw.id) return null;
  const defaults = createDefaultWakeUpSettings();
  const repeatDays = Array.isArray(raw.repeatDays)
    ? Array.from(
        new Set(
          raw.repeatDays.filter(
            (d): d is WakeUpDayNumber => typeof d === 'number' && Number.isInteger(d) && d >= 0 && d <= 6
          )
        )
      )
    : [];
  const eligible = Array.isArray(raw.eligibleExercises)
    ? Array.from(
        new Set(
          raw.eligibleExercises.filter(
            (x): x is WakeUpMissionType => x === 'pushup' || x === 'squat' || x === 'plank'
          )
        )
      )
    : [];

  const time = typeof raw.time === 'string' && /^\d{2}:\d{2}$/.test(raw.time) ? raw.time : '07:00';
  const enabled = Boolean(raw.enabled);
  const alarm: WakeUpAlarm = {
    id: raw.id,
    label: typeof raw.label === 'string' && raw.label.trim() ? raw.label.trim() : 'Wake-Up Mission',
    time,
    enabled,
    repeatDays,
    oneTimeDate: typeof raw.oneTimeDate === 'string' ? raw.oneTimeDate : undefined,
    sound:
      raw.sound === 'alarm_default' || raw.sound === 'bell' || raw.sound === 'pulse' || raw.sound === 'rise'
        ? raw.sound
        : defaults.defaultSound,
    soundUri: typeof raw.soundUri === 'string' ? raw.soundUri : undefined,
    soundTitle: typeof raw.soundTitle === 'string' ? raw.soundTitle : undefined,
    volumePct:
      typeof raw.volumePct === 'number' ? Math.min(100, Math.max(10, Math.round(raw.volumePct))) : 85,
    vibrate: raw.vibrate !== false,
    difficulty:
      raw.difficulty === 'gentle' || raw.difficulty === 'moderate' || raw.difficulty === 'challenging'
        ? raw.difficulty
        : 'moderate',
    eligibleExercises: eligible.length > 0 ? eligible : ['pushup', 'squat', 'plank'],
    repTargets: raw.repTargets && typeof raw.repTargets === 'object' ? raw.repTargets : undefined,
    plankSeconds: typeof raw.plankSeconds === 'number' && raw.plankSeconds >= 10 ? Math.round(raw.plankSeconds) : undefined,
    backupMissionType:
      raw.backupMissionType === 'tap_sequence' || raw.backupMissionType === 'breathing_hold'
        ? raw.backupMissionType
        : 'breathing_hold',
    snoozeEnabled: raw.snoozeEnabled !== false,
    snoozeMinutes:
      typeof raw.snoozeMinutes === 'number' ? Math.min(30, Math.max(1, Math.round(raw.snoozeMinutes))) : 5,
    maxSnoozes:
      typeof raw.maxSnoozes === 'number' ? Math.min(5, Math.max(0, Math.round(raw.maxSnoozes))) : 2,
    state: raw.state || (enabled ? 'scheduled' : 'cancelled'),
    lastMissionType: raw.lastMissionType,
    nextTriggerAtMs: typeof raw.nextTriggerAtMs === 'number' ? raw.nextTriggerAtMs : undefined,
    lastTriggeredKey: typeof raw.lastTriggeredKey === 'string' ? raw.lastTriggeredKey : undefined,
    snoozeUntilMs:
      typeof raw.snoozeUntilMs === 'number' && Number.isFinite(raw.snoozeUntilMs) && raw.snoozeUntilMs > 0
        ? raw.snoozeUntilMs
        : undefined,
    snoozeCount:
      typeof raw.snoozeCount === 'number' && Number.isInteger(raw.snoozeCount) && raw.snoozeCount >= 0
        ? raw.snoozeCount
        : 0,
    createdAt: typeof raw.createdAt === 'string' ? raw.createdAt : new Date().toISOString(),
    updatedAt: typeof raw.updatedAt === 'string' ? raw.updatedAt : new Date().toISOString(),
  };
  return alarm;
}

const VALID_STATE_TRANSITIONS: Record<WakeUpAlarmState, WakeUpAlarmState[]> = {
  scheduled: ['triggered', 'ringing', 'cancelled', 'failed'],
  triggered: ['ringing', 'mission_ready', 'cancelled', 'failed', 'emergency_dismissal'],
  ringing: ['mission_ready', 'mission_in_progress', 'emergency_dismissal', 'cancelled', 'failed', 'scheduled'],
  mission_ready: ['mission_in_progress', 'mission_completed', 'emergency_dismissal', 'failed', 'cancelled'],
  mission_in_progress: ['mission_completed', 'emergency_dismissal', 'failed', 'cancelled'],
  mission_completed: ['scheduled', 'cancelled'],
  emergency_dismissal: ['scheduled', 'cancelled'],
  cancelled: ['scheduled'],
  failed: ['scheduled', 'cancelled', 'emergency_dismissal'],
};

export function canTransitionWakeUpState(from: WakeUpAlarmState, to: WakeUpAlarmState): boolean {
  if (from === to) return true;
  return (VALID_STATE_TRANSITIONS[from] || []).includes(to);
}

export function transitionWakeUpAlarmState(alarm: WakeUpAlarm, next: WakeUpAlarmState): WakeUpAlarm {
  if (!canTransitionWakeUpState(alarm.state, next)) {
    // Allow explicit emergency dismissal or cancellation safely from any runtime state
    if (next !== 'emergency_dismissal' && next !== 'cancelled' && next !== 'scheduled') {
      return alarm;
    }
  }
  return {
    ...alarm,
    state: next,
    updatedAt: new Date().toISOString(),
  };
}

/**
 * Resolves the verified target count/seconds for a mission based on alarm overrides & difficulty.
 */
export function getMissionTarget(alarm: WakeUpAlarm, mission: WakeUpMissionType): number {
  const diff = WAKEUP_DIFFICULTY_META[alarm.difficulty] || WAKEUP_DIFFICULTY_META.moderate;
  if (mission === 'plank') {
    const custom = alarm.plankSeconds;
    return typeof custom === 'number' && custom >= 10 && custom <= 300 ? Math.round(custom) : diff.plankSeconds;
  }
  const customRep = alarm.repTargets?.[mission];
  if (typeof customRep === 'number' && customRep >= 3 && customRep <= 100) {
    return Math.round(customRep);
  }
  return mission === 'pushup' ? diff.pushupReps : diff.squatReps;
}

/**
 * Derives lightweight recovery hints from the last 24h of recorded Gym & Calisthenics sessions
 * plus recent Wake-Up Mission outcomes so mission selection avoids overworking sore muscles.
 */
export function deriveWakeUpSelectionContext(params: {
  gymSessions?: ReadonlyArray<GymSession>;
  calisthenicsLogs?: ReadonlyArray<CalisthenicsLog>;
  wakeUpHistory?: ReadonlyArray<WakeUpHistoryRecord>;
  nowMs?: number;
}): WakeUpSelectionContext {
  const nowMs = params.nowMs ?? Date.now();
  const cutoffMs = nowMs - 24 * 60 * 60 * 1000;

  let trainedPushRecently = false;
  let trainedLegsRecently = false;
  let trainedCoreRecently = false;

  for (const session of params.gymSessions || []) {
    const ts = Date.parse(session.createdAt || '');
    if (!Number.isFinite(ts) || ts < cutoffMs || ts > nowMs + 60_000) continue;
    const labelText = [
      session.routineName || '',
      ...(session.exercises || []).map((e) => e.name || ''),
    ]
      .join(' ')
      .toLowerCase();
    if (/push[\s-]?up|bench|chest|tricep|shoulder\s*press|overhead\s*press|\bdips?\b|push\s*day/.test(labelText)) {
      trainedPushRecently = true;
    }
    if (/squat|leg\s*day|deadlift|lunge|quad|hamstring|calf|leg\s*press|glute/.test(labelText)) {
      trainedLegsRecently = true;
    }
    if (/plank|\babs?\b|\bcore\b|crunch|leg\s*raise|russian\s*twist/.test(labelText)) {
      trainedCoreRecently = true;
    }
  }

  for (const log of params.calisthenicsLogs || []) {
    const ts = Date.parse(log.createdAt || log.date || '');
    if (!Number.isFinite(ts) || ts < cutoffMs || ts > nowMs + 60_000) continue;
    const totalReps = Array.isArray(log.sets) ? log.sets.reduce((s, v) => s + (v || 0), 0) : 0;
    if (totalReps <= 0) continue;
    if (log.exercise === 'pushup') trainedPushRecently = true;
  }

  return {
    recentHistory: params.wakeUpHistory || [],
    trainedPushRecently,
    trainedLegsRecently,
    trainedCoreRecently,
  };
}

/**
 * Selects a context-aware eligible mission while avoiding repeating `alarm.lastMissionType`,
 * respecting recent 24h muscle recovery when alternatives exist, and de-prioritizing
 * recently emergency-dismissed exercises.
 */
export function selectRandomizedMission(
  alarm: WakeUpAlarm,
  randomFn: () => number = Math.random,
  context?: WakeUpSelectionContext
): WakeUpMissionType {
  return selectContextAwareWakeUpMission(alarm, context, randomFn).mission;
}

/**
 * Computes exact local epoch milliseconds for the next firing of an enabled alarm.
 * Returns null if disabled or invalid time.
 */
export function computeNextAlarmTriggerMs(
  alarm: Pick<WakeUpAlarm, 'enabled' | 'time' | 'repeatDays' | 'oneTimeDate' | 'snoozeUntilMs'>,
  now = new Date()
): number | null {
  if (!alarm.enabled) return null;
  const nowMs = now.getTime();
  if (typeof alarm.snoozeUntilMs === 'number' && alarm.snoozeUntilMs > nowMs) {
    return alarm.snoozeUntilMs;
  }
  const match = /^(\d{2}):(\d{2})$/.exec(alarm.time || '');
  if (!match) return null;
  const hours = Number(match[1]);
  const minutes = Number(match[2]);
  if (hours < 0 || hours > 23 || minutes < 0 || minutes > 59) return null;

  const repeat = Array.isArray(alarm.repeatDays) ? alarm.repeatDays : [];

  if (repeat.length === 0) {
    if (alarm.oneTimeDate && /^\d{4}-\d{2}-\d{2}$/.test(alarm.oneTimeDate)) {
      const [y, m, d] = alarm.oneTimeDate.split('-').map(Number);
      const candidate = new Date(y, m - 1, d, hours, minutes, 0, 0);
      if (candidate.getTime() > nowMs) return candidate.getTime();
    }
    const todayCandidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate(),
      hours,
      minutes,
      0,
      0
    );
    if (todayCandidate.getTime() > nowMs) return todayCandidate.getTime();
    const tomorrowCandidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + 1,
      hours,
      minutes,
      0,
      0
    );
    return tomorrowCandidate.getTime();
  }

  const repeatSet = new Set(repeat);
  for (let offset = 0; offset <= 7; offset++) {
    const candidate = new Date(
      now.getFullYear(),
      now.getMonth(),
      now.getDate() + offset,
      hours,
      minutes,
      0,
      0
    );
    if (repeatSet.has(candidate.getDay() as WakeUpDayNumber) && candidate.getTime() > nowMs) {
      return candidate.getTime();
    }
  }
  return null;
}

export function formatTimeUntilAlarm(targetMs: number | null | undefined, nowMs = Date.now()): string {
  if (!targetMs || targetMs <= nowMs) return 'Not scheduled';
  const diffMin = Math.max(1, Math.round((targetMs - nowMs) / 60000));
  if (diffMin < 60) return `In ${diffMin} min`;
  const hrs = Math.floor(diffMin / 60);
  const mins = diffMin % 60;
  if (hrs < 24) return mins > 0 ? `In ${hrs}h ${mins}m` : `In ${hrs}h`;
  const days = Math.floor(hrs / 24);
  const remHrs = hrs % 24;
  return remHrs > 0 ? `In ${days}d ${remHrs}h` : `In ${days}d`;
}

export interface AlarmEnableReadiness {
  ready: boolean;
  blockers: string[];
  warnings: string[];
}

export function validateAlarmBeforeEnable(
  alarm: WakeUpAlarm,
  opts: {
    cameraPermission: string;
    notificationsPermission: string;
    exactAlarmGranted?: boolean;
    isNativeAndroid?: boolean;
  }
): AlarmEnableReadiness {
  const blockers: string[] = [];
  const warnings: string[] = [];

  if (!/^\d{2}:\d{2}$/.test(alarm.time)) {
    blockers.push('Choose a valid alarm time.');
  }
  if (!alarm.eligibleExercises || alarm.eligibleExercises.length === 0) {
    blockers.push('Enable at least one wake-up mission exercise (Push-Ups, Squats, or Plank).');
  }
  if (!alarm.backupMissionType) {
    blockers.push('Select a non-camera backup mission in case the camera is unavailable.');
  }
  if (opts.cameraPermission === 'permanently_denied' || opts.cameraPermission === 'denied') {
    warnings.push('Camera permission is not granted yet — backup mission can still dismiss the alarm if camera stays off.');
  } else if (opts.cameraPermission !== 'granted') {
    warnings.push('Grant camera permission for live pose-verified wake-up missions.');
  }
  if (opts.isNativeAndroid) {
    if (opts.notificationsPermission !== 'granted') {
      warnings.push('Notification permission is recommended so Android shows full-screen wake alerts reliably.');
    }
    if (opts.exactAlarmGranted === false) {
      warnings.push('Allow Alarms & reminders in system settings so alarms ring on time when locked.');
    }
  } else {
    warnings.push('In a web browser, alarms ring while this tab remains active.');
  }

  return {
    ready: blockers.length === 0,
    blockers,
    warnings,
  };
}

/**
 * Checks whether an enabled alarm should trigger right now in the foreground/WebView scheduler,
 * guarding against duplicate same-minute firing.
 */
export function shouldTriggerAlarmNow(alarm: WakeUpAlarm, now = new Date()): string | null {
  if (!alarm.enabled) return null;
  const nowMs = now.getTime();

  // If a temporary snooze target is active, honor it without altering the alarm's normal schedule
  if (typeof alarm.snoozeUntilMs === 'number' && alarm.snoozeUntilMs > 0) {
    const snoozeKey = `snooze_${alarm.snoozeUntilMs}`;
    if (nowMs >= alarm.snoozeUntilMs && nowMs - alarm.snoozeUntilMs <= 120_000) {
      return alarm.lastTriggeredKey === snoozeKey ? null : snoozeKey;
    }
    if (nowMs < alarm.snoozeUntilMs) {
      return null;
    }
  }

  const hhmm = `${String(now.getHours()).padStart(2, '0')}:${String(now.getMinutes()).padStart(2, '0')}`;
  if (alarm.time !== hhmm) return null;

  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  const dateKey = `${y}-${m}-${d}`;
  const triggerKey = `${dateKey}_${hhmm}`;

  if (alarm.lastTriggeredKey === triggerKey) return null;
  if (alarm.repeatDays.length > 0) {
    if (!alarm.repeatDays.includes(now.getDay() as WakeUpDayNumber)) return null;
  } else if (alarm.oneTimeDate && alarm.oneTimeDate !== dateKey) {
    return null;
  }
  return triggerKey;
}

export function computeWakeUpStats(history: WakeUpHistoryRecord[]) {
  const missionCompleted = history.filter((h) => h.outcome === 'mission_completed');
  const backupCompleted = history.filter((h) => h.outcome === 'backup_completed');
  const emergencyDismissals = history.filter((h) => h.outcome === 'emergency_dismissal');
  const totalPushups = missionCompleted
    .filter((h) => h.missionType === 'pushup')
    .reduce((s, h) => s + (h.achievedValue || 0), 0);
  const totalSquats = missionCompleted
    .filter((h) => h.missionType === 'squat')
    .reduce((s, h) => s + (h.achievedValue || 0), 0);
  const totalPlankSec = missionCompleted
    .filter((h) => h.missionType === 'plank')
    .reduce((s, h) => s + (h.achievedValue || 0), 0);

  return {
    totalTriggers: history.length,
    completedCount: missionCompleted.length,
    backupCount: backupCompleted.length,
    emergencyCount: emergencyDismissals.length,
    totalPushups,
    totalSquats,
    totalPlankSec,
    todayDate: todayISO(),
  };
}
