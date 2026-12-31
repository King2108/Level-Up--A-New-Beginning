import type {
  AppSettings,
  LevelUpState,
  NotificationCategoryConfig,
  NotificationCategoryId,
  NotificationDismissalStat,
  NotificationIntelligenceLevel,
  NotificationIntelligenceMode,
  NotificationKind,
  NotificationPreviewPrivacy,
  NotificationRecord,
  NotificationSystemSettings,
} from '../types/levelup';
import { isInQuietHours } from './achievements';
import { getISOWeekKey, getMonthKey, makeId } from './storage';
import { addDaysToKey, computeStreakAnalytics, toLocalDateKey } from './streak';
import { buildWellbeingNotificationCandidates } from './wellbeingIntelligence';

export const MAX_NOTIFICATION_HISTORY = 250;
export const MAX_SENT_KEYS = 600;

export interface NotificationCategoryMeta {
  id: NotificationCategoryId;
  label: string;
  description: string;
  thresholdLabel?: string;
  thresholdUnit?: string;
  supportsIntelligence: boolean;
}

export const NOTIFICATION_CATEGORY_ORDER: NotificationCategoryId[] = [
  'tasks',
  'planning',
  'streaks',
  'achievements',
  'running',
  'gym',
  'study',
  'reading',
  'wellbeing',
  'ai',
  'reports',
  'discipline',
  'system',
];

export const NOTIFICATION_CATEGORY_META: Record<NotificationCategoryId, NotificationCategoryMeta> = {
  tasks: {
    id: 'tasks',
    label: 'Tasks & Reminders',
    description: 'Upcoming, due-soon, overdue, and scheduled activity reminders (no repeat nagging).',
    supportsIntelligence: true,
  },
  planning: {
    id: 'planning',
    label: 'Planning & Goals',
    description: 'Daily planning prompts, weekly/monthly goal progress, deadlines, and pacing checks.',
    supportsIntelligence: true,
  },
  streaks: {
    id: 'streaks',
    label: 'Streaks & Consistency',
    description: 'Milestones (3–365 days), safe evening streak protection, and consistency improvements.',
    thresholdLabel: 'Minimum streak milestone',
    thresholdUnit: 'days',
    supportsIntelligence: true,
  },
  achievements: {
    id: 'achievements',
    label: 'Achievements & Personal Records',
    description: 'Real-data PRs, exceptional days (e.g. 200 push-ups), and next-day recognition.',
    thresholdLabel: 'Push-up highlight threshold',
    thresholdUnit: 'reps',
    supportsIntelligence: true,
  },
  running: {
    id: 'running',
    label: 'Running & Outdoor',
    description: 'Run reminders, distance/pace PRs, consistency, and safe recovery suggestions.',
    thresholdLabel: 'Minimum distance PR alert',
    thresholdUnit: 'km',
    supportsIntelligence: true,
  },
  gym: {
    id: 'gym',
    label: 'Gym & Strength',
    description: 'Workout reminders, volume PRs, consistency, and rest/recovery cues.',
    thresholdLabel: 'Minimum sessions before PR alerts',
    thresholdUnit: 'sessions',
    supportsIntelligence: true,
  },
  study: {
    id: 'study',
    label: 'Study, BTech & GATE',
    description: 'Study reminders, syllabus progress, exam pacing, and constructive learning highlights.',
    thresholdLabel: 'Weekly study goal',
    thresholdUnit: 'hrs',
    supportsIntelligence: true,
  },
  reading: {
    id: 'reading',
    label: 'Reading & Learning',
    description: 'Personal book reading reminders, completions, and gentle resume nudges (separate from study).',
    thresholdLabel: 'Unfinished book nudge after',
    thresholdUnit: 'days',
    supportsIntelligence: true,
  },
  wellbeing: {
    id: 'wellbeing',
    label: 'Wellbeing & Personal Growth',
    description: 'Optional alerts only — meditation, sleep logs, evening wind-down, weekly wellbeing summaries, and screen-time trends. Wellbeing tools stay accessible even if turned off.',
    supportsIntelligence: true,
  },
  ai: {
    id: 'ai',
    label: 'LEVEL UP AI Insights',
    description: 'Data-backed patterns, routine adjustments, and unfinished long-term objective insights.',
    supportsIntelligence: true,
  },
  reports: {
    id: 'reports',
    label: 'Weekly & Monthly Reports',
    description: 'Scheduled weekly and monthly development summaries using actual saved progress.',
    supportsIntelligence: false,
  },
  discipline: {
    id: 'discipline',
    label: 'Discipline & Focus',
    description: 'Morning reading, workout cues, focus reminders, doomscrolling pauses, weekly focus summaries, and optional privacy-safe check-ins.',
    supportsIntelligence: true,
  },
  system: {
    id: 'system',
    label: 'App & Technical Alerts',
    description: 'Cloud sync failures, backup confirmations, recovery warnings, and permission notices.',
    supportsIntelligence: false,
  },
};

export const MODE_DESCRIPTIONS: Record<
  NotificationIntelligenceMode,
  { label: string; summary: string }
> = {
  essential: {
    label: 'Essential',
    summary: 'Only scheduled reminders, deadlines, and critical sync/app alerts. Zero unsolicited AI suggestions.',
  },
  balanced: {
    label: 'Balanced',
    summary: 'Essential alerts plus meaningful achievements, streak milestones, activity reminders, and occasional insights.',
  },
  proactive: {
    label: 'Proactive',
    summary: 'Full context-aware awareness: unusual achievements, habit shifts, neglected goals, and anticipatory nudges.',
  },
  custom: {
    label: 'Custom',
    summary: 'Configure every notification category, frequency, priority, threshold, and intelligence level independently.',
  },
};

const SENSITIVE_CONTENT_PATTERNS = [
  /secret\s*chamber/i,
  /masturbat/i,
  /testosterone/i,
  /erection/i,
  /libido/i,
  /menstrual/i,
  /ovulation/i,
  /pregnan/i,
  /sexual\s*(health|activity)/i,
  /hormone\s*lab/i,
  /pornograph/i,
  /urge\s*control/i,
  /relapse/i,
];

/** Hard privacy barrier: guarantees Secret Chamber / sexual-health terms never appear in notifications */
export function containsSensitivePrivateInfo(text: string): boolean {
  return SENSITIVE_CONTENT_PATTERNS.some((re) => re.test(text));
}

export function sanitizeNotificationBody(
  body: string,
  privacySafeBody: string,
  previewPrivacy: NotificationPreviewPrivacy
): string {
  if (containsSensitivePrivateInfo(body) || containsSensitivePrivateInfo(privacySafeBody)) {
    return 'Open LEVEL UP to view your private update.';
  }
  if (previewPrivacy === 'private') {
    return 'New LEVEL UP update waiting inside.';
  }
  if (previewPrivacy === 'title_only') {
    return '';
  }
  return body;
}

export function buildPresetNotificationSettings(
  mode: NotificationIntelligenceMode
): NotificationSystemSettings {
  const baseCats: Record<NotificationCategoryId, NotificationCategoryConfig> = {
    tasks: {
      enabled: true,
      intelligence: 'low',
      frequency: 'realtime',
      preferredTime: '08:00',
      respectQuietHours: true,
      priority: 'high',
      groupInSummary: false,
    },
    planning: {
      enabled: mode !== 'essential',
      intelligence: mode === 'proactive' ? 'high' : mode === 'balanced' ? 'medium' : 'none',
      frequency: 'daily',
      preferredTime: '08:30',
      respectQuietHours: true,
      priority: 'normal',
      groupInSummary: mode === 'balanced',
    },
    streaks: {
      enabled: mode !== 'essential',
      intelligence: mode === 'proactive' ? 'high' : mode === 'balanced' ? 'medium' : 'none',
      frequency: 'daily',
      preferredTime: '19:30',
      minThreshold: 3,
      respectQuietHours: true,
      priority: 'normal',
      groupInSummary: false,
    },
    achievements: {
      enabled: mode !== 'essential',
      intelligence: mode === 'proactive' ? 'high' : mode === 'balanced' ? 'medium' : 'none',
      frequency: 'realtime',
      preferredTime: '09:00',
      minThreshold: 200,
      respectQuietHours: true,
      priority: 'high',
      groupInSummary: false,
    },
    running: {
      enabled: mode !== 'essential',
      intelligence: mode === 'proactive' ? 'high' : mode === 'balanced' ? 'medium' : 'none',
      frequency: 'daily',
      preferredTime: '07:00',
      minThreshold: 2,
      respectQuietHours: true,
      priority: 'normal',
      groupInSummary: mode === 'balanced',
    },
    gym: {
      enabled: mode !== 'essential',
      intelligence: mode === 'proactive' ? 'high' : mode === 'balanced' ? 'medium' : 'none',
      frequency: 'daily',
      preferredTime: '17:30',
      minThreshold: 3,
      respectQuietHours: true,
      priority: 'normal',
      groupInSummary: mode === 'balanced',
    },
    study: {
      enabled: mode !== 'essential',
      intelligence: mode === 'proactive' ? 'high' : mode === 'balanced' ? 'medium' : 'none',
      frequency: 'daily',
      preferredTime: '18:00',
      minThreshold: 6,
      respectQuietHours: true,
      priority: 'normal',
      groupInSummary: mode === 'balanced',
    },
    reading: {
      enabled: mode === 'proactive' || mode === 'balanced',
      intelligence: mode === 'proactive' ? 'medium' : mode === 'balanced' ? 'low' : 'none',
      frequency: 'weekly',
      preferredTime: '20:30',
      minThreshold: 4,
      respectQuietHours: true,
      priority: 'low',
      groupInSummary: true,
    },
    wellbeing: {
      enabled: mode !== 'essential',
      intelligence: mode === 'proactive' ? 'medium' : mode === 'balanced' ? 'low' : 'none',
      frequency: mode === 'proactive' ? 'daily' : 'weekly',
      preferredTime: '21:00',
      respectQuietHours: true,
      priority: 'low',
      groupInSummary: true,
    },
    ai: {
      enabled: mode === 'proactive' || mode === 'balanced',
      intelligence: mode === 'proactive' ? 'high' : mode === 'balanced' ? 'medium' : 'none',
      frequency: mode === 'proactive' ? 'daily' : 'weekly',
      preferredTime: '19:00',
      respectQuietHours: true,
      priority: 'normal',
      groupInSummary: false,
    },
    reports: {
      enabled: mode !== 'essential',
      intelligence: mode === 'proactive' ? 'high' : 'low',
      frequency: 'weekly',
      preferredTime: '20:00',
      respectQuietHours: true,
      priority: 'normal',
      groupInSummary: false,
    },
    discipline: {
      enabled: mode !== 'essential',
      intelligence: mode === 'proactive' ? 'high' : mode === 'balanced' ? 'medium' : 'none',
      frequency: 'daily',
      preferredTime: '08:00',
      respectQuietHours: true,
      priority: 'normal',
      groupInSummary: false,
    },
    system: {
      enabled: true,
      intelligence: 'none',
      frequency: 'realtime',
      preferredTime: '09:00',
      respectQuietHours: false,
      priority: 'critical',
      groupInSummary: false,
    },
  };

  if (mode === 'essential') {
    baseCats.tasks.intelligence = 'none';
    baseCats.planning.enabled = false;
    baseCats.streaks.enabled = false;
    baseCats.achievements.enabled = false;
    baseCats.running.enabled = false;
    baseCats.gym.enabled = false;
    baseCats.study.enabled = false;
    baseCats.reading.enabled = false;
    baseCats.wellbeing.enabled = false;
    baseCats.ai.enabled = false;
    baseCats.reports.enabled = false;
    baseCats.discipline.enabled = false;
  }

  return {
    mode: mode === 'custom' ? 'custom' : mode,
    maxDailyOrdinary: mode === 'essential' ? 6 : mode === 'proactive' ? 12 : 8,
    maxDailyAI: mode === 'essential' ? 0 : mode === 'proactive' ? 4 : 2,
    minCooldownMinutes: mode === 'proactive' ? 20 : 45,
    respectQuietHours: true,
    dndEnabled: false,
    deliveryMode: 'immediate',
    previewPrivacy: 'full',
    pauseNonEssential: false,
    weeklyReportDay: 0, // Sunday
    weeklyReportTime: '20:00',
    monthlyReportDay: 1,
    monthlyReportTime: '09:00',
    categories: baseCats,
  };
}

export function getEffectiveNotificationSettings(settings: AppSettings): NotificationSystemSettings {
  if (settings.notificationSystem) {
    const fallback = buildPresetNotificationSettings(settings.notificationSystem.mode || 'balanced');
    const mergedCats = { ...fallback.categories };
    for (const id of NOTIFICATION_CATEGORY_ORDER) {
      if (settings.notificationSystem.categories?.[id]) {
        mergedCats[id] = { ...fallback.categories[id], ...settings.notificationSystem.categories[id] };
      }
    }
    return {
      ...fallback,
      ...settings.notificationSystem,
      categories: mergedCats,
    };
  }

  // Respect existing legacy user toggles when upgrading seamlessly
  const preset = buildPresetNotificationSettings('balanced');
  preset.respectQuietHours = settings.quietHoursEnabled;
  preset.categories.achievements.enabled = settings.achievementNotifications;
  preset.categories.ai.enabled = settings.aiCompletionNotifications !== false;
  preset.categories.planning.enabled = settings.dailyReminderEnabled;
  preset.categories.planning.preferredTime = settings.dailyReminderTime || '08:30';
  return preset;
}

const INTELLIGENCE_RANK: Record<NotificationIntelligenceLevel, number> = {
  none: 0,
  low: 1,
  medium: 2,
  high: 3,
};

function requiredIntelligenceForKind(kind: NotificationKind): NotificationIntelligenceLevel {
  switch (kind) {
    case 'critical':
    case 'reminder':
      return 'none';
    case 'achievement':
      return 'low';
    case 'observation':
      return 'medium';
    case 'suggestion':
      return 'high';
  }
}

function parseTimeToMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '09:00').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return 9 * 60;
  return h * 60 + m;
}

function isAtOrPastPreferredTime(now: Date, preferredHHMM: string): boolean {
  return now.getHours() * 60 + now.getMinutes() >= parseTimeToMinutes(preferredHHMM);
}

/**
 * Generates real, data-grounded notification candidates across all 12 categories.
 * Never fabricates stats, never reads Secret Chamber data, and gives every candidate
 * a deterministic dedupeKey so repeated alerts for the same event are impossible.
 */
export function evaluateNotificationCandidates(
  state: LevelUpState,
  now = new Date(),
  extraContext?: { syncError?: string; recoveryWarning?: string }
): Omit<NotificationRecord, 'id' | 'read' | 'dismissed'>[] {
  const cfg = getEffectiveNotificationSettings(state.settings);
  const candidates: Omit<NotificationRecord, 'id' | 'read' | 'dismissed'>[] = [];
  const today = toLocalDateKey(now) || now.toISOString().slice(0, 10);
  const yesterday = addDaysToKey(today, -1);
  const nowIso = now.toISOString();
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const streak = computeStreakAnalytics(state, now);

  // --- A. Tasks & Reminders ---
  for (const task of state.tasks) {
    if (task.status === 'completed' || task.status === 'missed') continue;
    const taskDate = toLocalDateKey(task.scheduledDate);
    if (!taskDate) continue;

    if (taskDate === today && task.scheduledTime) {
      const taskMin = parseTimeToMinutes(task.scheduledTime);
      const diffMin = taskMin - nowMinutes;
      if (diffMin > 0 && diffMin <= 30) {
        candidates.push({
          dedupeKey: `task_upcoming_${task.id}_${today}`,
          category: 'tasks',
          kind: 'reminder',
          priority: 'high',
          title: 'Upcoming Activity',
          body: `${task.title} starts in ${diffMin} min (${task.scheduledTime}).`,
          privacySafeBody: 'You have an upcoming scheduled activity.',
          createdAt: nowIso,
          linkedType: 'task',
          linkedId: task.id,
          sourceDataSummary: `Scheduled ${today} at ${task.scheduledTime}`,
          actions: [
            { id: 'act_open', label: 'Open Task', type: 'open_task', targetId: task.id },
            { id: 'act_done', label: 'Mark Complete', type: 'complete_task', targetId: task.id },
            { id: 'act_snz', label: 'Snooze 15m', type: 'snooze', targetId: task.id, snoozeMinutes: 15 },
          ],
        });
      }
    } else if (taskDate < today) {
      // Single calm follow-up per overdue task per week so unfinished tasks never spam
      const weekKey = getISOWeekKey(now);
      candidates.push({
        dedupeKey: `task_overdue_${task.id}_${weekKey}`,
        category: 'tasks',
        kind: 'reminder',
        priority: 'normal',
        title: 'Unfinished Activity',
        body: `"${task.title}" from ${taskDate} is still open. Complete, reschedule, or let it go whenever ready.`,
        privacySafeBody: 'An earlier planned activity is still open.',
        createdAt: nowIso,
        linkedType: 'task',
        linkedId: task.id,
        sourceDataSummary: `Task scheduled ${taskDate}, status ${task.status}`,
        actions: [
          { id: 'act_open', label: 'Open Task', type: 'open_task', targetId: task.id },
          { id: 'act_done', label: 'Mark Complete', type: 'complete_task', targetId: task.id },
          { id: 'act_dis', label: 'Dismiss', type: 'dismiss' },
        ],
      });
    }
  }

  // --- B. Planning & Goals ---
  const todayTasks = state.tasks.filter((t) => toLocalDateKey(t.scheduledDate) === today);
  if (todayTasks.length === 0 && isAtOrPastPreferredTime(now, cfg.categories.planning.preferredTime)) {
    candidates.push({
      dedupeKey: `plan_daily_empty_${today}`,
      category: 'planning',
      kind: 'reminder',
      priority: 'low',
      title: 'Plan Today Gently',
      body: 'No activities are scheduled for today yet. Add one meaningful focus whenever you are ready.',
      privacySafeBody: 'Take a moment to plan today.',
      createdAt: nowIso,
      linkedType: 'report',
      actions: [
        { id: 'act_plan', label: 'Open Planning', type: 'open_planning' },
        { id: 'act_dis', label: 'Dismiss', type: 'dismiss' },
      ],
    });
  }

  const currentWeekKey = getISOWeekKey(now);
  const currentMonthKey = getMonthKey(now);
  for (const goal of state.goals) {
    if (goal.completed) continue;
    const isThisWeek = goal.scope === 'weekly' && goal.periodKey === currentWeekKey;
    const isThisMonth = goal.scope === 'monthly' && goal.periodKey === currentMonthKey;
    if (!isThisWeek && !isThisMonth) continue;

    const pct = goal.targetValue > 0 ? Math.round((goal.currentValue / goal.targetValue) * 100) : 0;
    const dayOfWeek = now.getDay(); // 0=Sun
    const isLateWeek = isThisWeek && (dayOfWeek === 5 || dayOfWeek === 6 || dayOfWeek === 0);
    const isLateMonth = isThisMonth && now.getDate() >= 24;
    if ((isLateWeek || isLateMonth) && pct < 60) {
      candidates.push({
        dedupeKey: `goal_pacing_${goal.id}_${goal.periodKey}`,
        category: 'planning',
        kind: 'suggestion',
        priority: 'normal',
        title: `${goal.scope === 'weekly' ? 'Weekly' : 'Monthly'} Goal Check-In`,
        body: `"${goal.title}" is at ${pct}% (${goal.currentValue}/${goal.targetValue} ${goal.unit}). A small step now keeps it realistic.`,
        privacySafeBody: 'One of your active goals could use a small check-in.',
        createdAt: nowIso,
        linkedType: 'goal',
        linkedId: goal.id,
        sourceDataSummary: `${goal.currentValue}/${goal.targetValue} ${goal.unit} (${pct}%)`,
        actions: [
          { id: 'act_plan', label: 'Open Planning', type: 'open_planning' },
          { id: 'act_dis', label: 'Dismiss', type: 'dismiss' },
        ],
      });
    }
  }

  // --- C. Streaks & Consistency ---
  const minStreak = Math.max(3, cfg.categories.streaks.minThreshold || 3);
  for (const milestone of [3, 7, 14, 21, 30, 50, 100, 365]) {
    if (milestone < minStreak) continue;
    if (streak.currentStreak === milestone) {
      candidates.push({
        dedupeKey: `streak_milestone_${milestone}`,
        category: 'streaks',
        kind: 'achievement',
        priority: 'high',
        title: `${milestone}-Day Streak Milestone`,
        body: `You have built ${milestone} consecutive days of genuine progress. Keep the pace sustainable.`,
        privacySafeBody: 'You reached a new consistency milestone!',
        createdAt: nowIso,
        linkedType: 'achievement',
        sourceDataSummary: `Official streak: ${streak.currentStreak} days`,
        actions: [{ id: 'act_stats', label: 'View Streaks', type: 'open_stats' }],
      });
    }
  }
  if (
    streak.pendingToday &&
    streak.currentStreak >= 2 &&
    isAtOrPastPreferredTime(now, cfg.categories.streaks.preferredTime)
  ) {
    candidates.push({
      dedupeKey: `streak_protect_${today}`,
      category: 'streaks',
      kind: 'reminder',
      priority: 'normal',
      title: 'Streak Still Open Today',
      body: `Your ${streak.currentStreak}-day streak stays open until midnight. One genuine small step—or intentional rest—is completely fine.`,
      privacySafeBody: 'A gentle reminder about today’s streak.',
      createdAt: nowIso,
      linkedType: 'report',
      sourceDataSummary: `Pending today with ${streak.currentStreak}-day streak`,
      actions: [
        { id: 'act_stats', label: 'View Stats', type: 'open_stats' },
        { id: 'act_dis', label: 'Dismiss', type: 'dismiss' },
      ],
    });
  }

  // --- D. Achievements & Next-Day Remarkable Recognition ---
  const pushupThreshold = Math.max(50, cfg.categories.achievements.minThreshold || 200);
  const pushupsYesterday = state.calisthenicsLogs
    .filter((l) => l.exercise === 'pushup' && toLocalDateKey(l.date || l.createdAt) === yesterday)
    .reduce((sum, l) => sum + l.sets.reduce((s, r) => s + r, 0), 0);
  if (pushupsYesterday >= pushupThreshold && isAtOrPastPreferredTime(now, cfg.categories.achievements.preferredTime)) {
    candidates.push({
      dedupeKey: `remarkable_pushup_nextday_${yesterday}`,
      category: 'achievements',
      kind: 'achievement',
      priority: 'high',
      title: 'Remarkable Effort Yesterday',
      body: `You did something remarkable yesterday (${pushupsYesterday} push-ups). Want to build on it gently—or give your body recovery—today?`,
      privacySafeBody: 'You achieved something remarkable yesterday!',
      createdAt: nowIso,
      linkedType: 'achievement',
      sourceDataSummary: `${pushupsYesterday} push-ups logged on ${yesterday}`,
      actions: [
        { id: 'act_gym', label: 'Open Gym Log', type: 'open_gym' },
        { id: 'act_ach', label: 'View Stats', type: 'open_stats' },
      ],
    });
  }

  // Newly earned recorded achievements not yet surfaced
  const recentAch = state.achievements.slice(-5);
  for (const ach of recentAch) {
    const achDate = toLocalDateKey(ach.earnedAt);
    if (achDate === today || achDate === yesterday) {
      candidates.push({
        dedupeKey: `ach_recorded_${ach.key}`,
        category: 'achievements',
        kind: 'achievement',
        priority: 'high',
        title: ach.title,
        body: `${ach.message} ${ach.recoveryNote}`,
        privacySafeBody: `New achievement unlocked: ${ach.title}.`,
        createdAt: ach.earnedAt || nowIso,
        linkedType: 'achievement',
        linkedId: ach.id,
        sourceDataSummary: `Achievement key: ${ach.key}`,
        actions: [{ id: 'act_view', label: 'View Achievement', type: 'view_achievement', targetId: ach.id }],
      });
    }
  }

  // --- E. Running & Outdoor ---
  if (state.runs.length >= 2) {
    const sortedByDate = [...state.runs].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const latestRun = sortedByDate[0];
    const priorRuns = sortedByDate.slice(1);
    const minDistM = Math.max(0.5, cfg.categories.running.minThreshold || 2) * 1000;
    const prevBestDistM = Math.max(...priorRuns.map((r) => r.distanceM));
    if (latestRun.distanceM > prevBestDistM && latestRun.distanceM >= minDistM && toLocalDateKey(latestRun.createdAt) === today) {
      candidates.push({
        dedupeKey: `run_dist_pr_${latestRun.id}`,
        category: 'running',
        kind: 'achievement',
        priority: 'high',
        title: 'New Running Distance Record',
        body: `New personal best: ${(latestRun.distanceM / 1000).toFixed(2)} km logged with GPS. Hydrate well and recover calmly.`,
        privacySafeBody: 'You set a new personal running record!',
        createdAt: latestRun.createdAt,
        linkedType: 'run',
        linkedId: latestRun.id,
        sourceDataSummary: `Previous best ${(prevBestDistM / 1000).toFixed(2)} km → ${(latestRun.distanceM / 1000).toFixed(2)} km`,
        actions: [{ id: 'act_run', label: 'Open Running History', type: 'open_running' }],
      });
    } else if (latestRun.distanceM >= 8000 && toLocalDateKey(latestRun.createdAt) === yesterday) {
      candidates.push({
        dedupeKey: `run_recovery_${latestRun.id}`,
        category: 'running',
        kind: 'observation',
        priority: 'low',
        title: 'Post-Run Recovery Reminder',
        body: `After yesterday’s ${(latestRun.distanceM / 1000).toFixed(1)} km run, light walking, mobility, or rest will help your legs bounce back stronger.`,
        privacySafeBody: 'A gentle post-run recovery suggestion.',
        createdAt: nowIso,
        linkedType: 'run',
        linkedId: latestRun.id,
        sourceDataSummary: `Yesterday's run: ${(latestRun.distanceM / 1000).toFixed(1)} km`,
        actions: [{ id: 'act_run', label: 'Open Running', type: 'open_running' }],
      });
    }
  }

  // --- F. Gym & Strength ---
  const minGymSessions = Math.max(2, cfg.categories.gym.minThreshold || 3);
  if (state.gymSessions.length >= minGymSessions) {
    const sortedGym = [...state.gymSessions].sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
    const latestGym = sortedGym[0];
    const priorMaxVol = Math.max(...sortedGym.slice(1).map((g) => g.totalVolumeKg));
    if (
      latestGym.totalVolumeKg > priorMaxVol &&
      latestGym.totalVolumeKg > 0 &&
      toLocalDateKey(latestGym.createdAt) === today
    ) {
      candidates.push({
        dedupeKey: `gym_vol_pr_${latestGym.id}`,
        category: 'gym',
        kind: 'achievement',
        priority: 'high',
        title: 'New Gym Volume PR',
        body: `"${latestGym.routineName}" reached ${Math.round(latestGym.totalVolumeKg)} kg total volume—your strongest recorded session so far. Prioritize rest and nutrition.`,
        privacySafeBody: 'You hit a new gym personal record!',
        createdAt: latestGym.createdAt,
        linkedType: 'gym',
        linkedId: latestGym.id,
        sourceDataSummary: `Previous best ${Math.round(priorMaxVol)} kg → ${Math.round(latestGym.totalVolumeKg)} kg`,
        actions: [{ id: 'act_gym', label: 'Open Gym History', type: 'open_gym' }],
      });
    }
  }

  // --- G. Study, BTech & GATE (kept strictly separate from personal reading) ---
  const last7Start = addDaysToKey(today, -6);
  const studyMin7d = state.studyRecords
    .filter((r) => {
      const d = toLocalDateKey(r.date || r.createdAt);
      return d && d >= last7Start && d <= today;
    })
    .reduce((sum, r) => sum + r.durationMin, 0);
  const studyHours7d = studyMin7d / 60;
  const studyTargetHrs = Math.max(1, cfg.categories.study.minThreshold || 6);
  if (now.getDay() === 0 && isAtOrPastPreferredTime(now, cfg.categories.study.preferredTime) && state.studyRecords.length > 0) {
    candidates.push({
      dedupeKey: `study_weekly_${currentWeekKey}`,
      category: 'study',
      kind: 'observation',
      priority: 'normal',
      title: 'Weekly Study Summary',
      body:
        studyHours7d >= studyTargetHrs
          ? `You completed ${studyHours7d.toFixed(1)} hrs of BTech/GATE study this week—right on track with your ${studyTargetHrs}h pace.`
          : `You logged ${studyHours7d.toFixed(1)} hrs of BTech/GATE study this week (target ${studyTargetHrs}h). Short focused blocks next week will rebuild momentum calmly.`,
      privacySafeBody: 'Your weekly study summary is ready.',
      createdAt: nowIso,
      linkedType: 'study',
      sourceDataSummary: `${studyHours7d.toFixed(1)} hrs in last 7 days`,
      actions: [{ id: 'act_study', label: 'View Study Progress', type: 'open_study' }],
    });
  }

  // --- H. Personal Reading (kept strictly separate from academic study) ---
  const staleBookDays = Math.max(2, cfg.categories.reading.minThreshold || 4);
  for (const book of state.books) {
    if (book.finished) {
      if (toLocalDateKey(book.updatedAt) === today) {
        candidates.push({
          dedupeKey: `book_finished_${book.id}`,
          category: 'reading',
          kind: 'achievement',
          priority: 'normal',
          title: 'Book Completed',
          body: `You finished "${book.title}". Your notes and reflections are preserved inside Personal Reading.`,
          privacySafeBody: 'You finished a book!',
          createdAt: book.updatedAt,
          linkedType: 'book',
          linkedId: book.id,
          sourceDataSummary: `Book marked finished on ${today}`,
          actions: [{ id: 'act_read', label: 'Open Reading', type: 'open_reading' }],
        });
      }
      continue;
    }
    const lastReadDate = toLocalDateKey(book.updatedAt);
    if (lastReadDate && lastReadDate <= addDaysToKey(today, -staleBookDays) && book.currentPage > 0) {
      candidates.push({
        dedupeKey: `book_resume_${book.id}_${currentWeekKey}`,
        category: 'reading',
        kind: 'suggestion',
        priority: 'low',
        title: 'Resume Your Book?',
        body: `You paused "${book.title}" at page ${book.currentPage}${book.totalPages ? ` of ${book.totalPages}` : ''}. Even 10 quiet pages keeps the thread alive.`,
        privacySafeBody: 'A gentle suggestion to resume reading.',
        createdAt: nowIso,
        linkedType: 'book',
        linkedId: book.id,
        sourceDataSummary: `Last updated ${lastReadDate}`,
        actions: [
          { id: 'act_read', label: 'Open Reading', type: 'open_reading' },
          { id: 'act_dis', label: 'Dismiss', type: 'dismiss' },
        ],
      });
      break; // At most one gentle reading nudge per evaluation cycle
    }
  }

  // --- I. Wellbeing & Personal Development (logged data only; zero medical claims, zero Secret Chamber) ---
  const todayHabits = state.habits[today];
  const recentSleepLogs = Object.entries(state.habits)
    .filter(([dateKey, log]) => dateKey >= addDaysToKey(today, -3) && dateKey <= today && typeof log.sleepHours === 'number' && log.sleepHours > 0)
    .map(([, log]) => log.sleepHours as number);
  if (recentSleepLogs.length >= 2) {
    const avgSleep = recentSleepLogs.reduce((a, b) => a + b, 0) / recentSleepLogs.length;
    if (avgSleep < 6.5 && isAtOrPastPreferredTime(now, cfg.categories.wellbeing.preferredTime)) {
      candidates.push({
        dedupeKey: `wellbeing_sleep_trend_${today}`,
        category: 'wellbeing',
        kind: 'observation',
        priority: 'low',
        title: 'Prioritize Recovery Rest',
        body: `Your logged sleep averaged ${avgSleep.toFixed(1)} hrs across recent entries. Protecting an earlier wind-down can steady focus and energy.`,
        privacySafeBody: 'A calm recovery reminder based on recent logs.',
        createdAt: nowIso,
        linkedType: 'report',
        sourceDataSummary: `${recentSleepLogs.length} sleep logs, avg ${avgSleep.toFixed(1)} hrs`,
        actions: [
          { id: 'act_wb', label: 'Open Wellbeing', type: 'open_wellbeing' },
          { id: 'act_dis', label: 'Dismiss', type: 'dismiss' },
        ],
      });
    }
  } else if (state.meditations.length > 0 && !todayHabits && isAtOrPastPreferredTime(now, cfg.categories.wellbeing.preferredTime)) {
    const lastMedDate = toLocalDateKey([...state.meditations].sort((a, b) => b.createdAt.localeCompare(a.createdAt))[0].createdAt);
    if (lastMedDate && lastMedDate <= addDaysToKey(today, -3)) {
      candidates.push({
        dedupeKey: `wellbeing_meditation_${currentWeekKey}`,
        category: 'wellbeing',
        kind: 'suggestion',
        priority: 'low',
        title: 'Moment of Quiet Reset',
        body: 'It has been a few days since your last meditation session. Even 3 minutes of breathing can reset mental clarity.',
        privacySafeBody: 'Take a calm pause today.',
        createdAt: nowIso,
        linkedType: 'report',
        actions: [
          { id: 'act_wb', label: 'Open Breathing', type: 'open_wellbeing' },
          { id: 'act_dis', label: 'Dismiss', type: 'dismiss' },
        ],
      });
    }
  }

  // Additional real data-grounded Wellbeing alerts (evening wind-down, significant usage trend, weekly summary, growth milestone)
  const extraWellbeing = buildWellbeingNotificationCandidates(
    state,
    now,
    currentWeekKey,
    isAtOrPastPreferredTime(now, cfg.categories.wellbeing.preferredTime)
  );
  candidates.push(...extraWellbeing);

  // --- J. LEVEL UP AI Proactive Observations (strictly grounded in real data!) ---
  const overdueTasks = state.tasks.filter(
    (t) => t.status !== 'completed' && t.status !== 'missed' && (toLocalDateKey(t.scheduledDate) || '') < today
  );
  if (overdueTasks.length >= 3) {
    candidates.push({
      dedupeKey: `ai_pattern_overdue_${currentWeekKey}`,
      category: 'ai',
      kind: 'suggestion',
      priority: 'normal',
      title: 'LEVEL UP AI Pattern Insight',
      body: `${overdueTasks.length} earlier activities stayed unfinished. Want to trim or reschedule them gently into a realistic plan together?`,
      privacySafeBody: 'LEVEL UP AI noticed a scheduling pattern you can review.',
      createdAt: nowIso,
      linkedType: 'ai',
      sourceDataSummary: `${overdueTasks.length} unfinished past tasks`,
      actions: [
        { id: 'act_ai', label: 'Open LEVEL UP AI', type: 'open_ai' },
        { id: 'act_dis', label: 'Dismiss', type: 'dismiss' },
      ],
    });
  } else if (streak.weeklyPct >= 85 && streak.totalSuccessfulDays >= 7) {
    candidates.push({
      dedupeKey: `ai_consistency_up_${currentWeekKey}`,
      category: 'ai',
      kind: 'observation',
      priority: 'low',
      title: 'LEVEL UP AI Consistency Note',
      body: `You hit ${streak.weeklyPct}% active days this week (${streak.weeklyActiveDays}/7). Protect a calm recovery window so this pace stays effortless.`,
      privacySafeBody: 'LEVEL UP AI has a positive consistency note for you.',
      createdAt: nowIso,
      linkedType: 'ai',
      sourceDataSummary: `${streak.weeklyActiveDays}/7 active days (${streak.weeklyPct}%)`,
      actions: [
        { id: 'act_ai', label: 'Ask LEVEL UP AI', type: 'open_ai' },
        { id: 'act_stats', label: 'View Stats', type: 'open_stats' },
      ],
    });
  }

  // --- K. Weekly & Monthly Intelligence Reports ---
  if (now.getDay() === cfg.weeklyReportDay && isAtOrPastPreferredTime(now, cfg.weeklyReportTime)) {
    const runsKm7d = state.runs
      .filter((r) => (toLocalDateKey(r.createdAt) || '') >= last7Start)
      .reduce((s, r) => s + r.distanceM, 0) / 1000;
    const gym7d = state.gymSessions.filter((g) => (toLocalDateKey(g.createdAt) || '') >= last7Start).length;
    const goalsDone = state.goals.filter((g) => g.scope === 'weekly' && g.periodKey === currentWeekKey && g.completed).length;
    candidates.push({
      dedupeKey: `report_weekly_${currentWeekKey}`,
      category: 'reports',
      kind: 'observation',
      priority: 'normal',
      title: 'Weekly Intelligence Report',
      body: `Last 7 days: ${streak.weeklyActiveDays}/7 active days · ${studyHours7d.toFixed(1)}h study · ${runsKm7d.toFixed(1)} km running · ${gym7d} gym sessions · ${goalsDone} weekly goals completed.`,
      privacySafeBody: 'Your weekly LEVEL UP progress summary is ready.',
      createdAt: nowIso,
      linkedType: 'report',
      sourceDataSummary: `Week ${currentWeekKey}`,
      actions: [
        { id: 'act_rep', label: 'Review Weekly Report', type: 'review_report' },
        { id: 'act_ai', label: 'Discuss in AI', type: 'open_ai' },
      ],
    });
  }

  if (now.getDate() === cfg.monthlyReportDay && isAtOrPastPreferredTime(now, cfg.monthlyReportTime)) {
    candidates.push({
      dedupeKey: `report_monthly_${currentMonthKey}`,
      category: 'reports',
      kind: 'observation',
      priority: 'normal',
      title: 'Monthly Development Summary',
      body: `Month snapshot: ${streak.monthlyActiveDays} active days (${streak.monthlyPct}% consistency), best streak ${streak.bestStreak} days, ${state.achievements.length} total achievements.`,
      privacySafeBody: 'Your monthly LEVEL UP development report is ready.',
      createdAt: nowIso,
      linkedType: 'report',
      sourceDataSummary: `Month ${currentMonthKey}`,
      actions: [{ id: 'act_rep', label: 'Review Report', type: 'review_report' }],
    });
  }

  // --- K2. Discipline & Focus (respects strict privacy — zero sensitive urge terms!) ---
  if (state.discipline) {
    const disc = state.discipline;
    const discPrefs = disc.notificationPrefs;
    const discPaused =
      disc.interventionMode === 'paused' ||
      (disc.pausedUntil && Date.parse(disc.pausedUntil) > now.getTime());

    if (!discPaused) {
      const todayRoutine = disc.routineLogs.filter((l) => l.date === today);
      const activeSteps = disc.morningRoutine?.variants?.[disc.morningRoutine.activeVariant] || [];

      if (discPrefs?.morningReading) {
        const readStep = activeSteps.find((s) => s.kind === 'reading');
        const readDone = readStep && todayRoutine.some((l) => l.stepId === readStep.id && l.status === 'completed');
        if (
          readStep &&
          !readDone &&
          nowMinutes >= parseTimeToMinutes(disc.morningRoutine.wakeWindowStart) + 15 &&
          nowMinutes <= 12 * 60
        ) {
          candidates.push({
            dedupeKey: `disc_morning_read_${today}`,
            category: 'discipline',
            kind: 'reminder',
            priority: 'normal',
            title: 'Morning Reading Window',
            body: `Ready for "${readStep.title}"? Even 5–10 pages builds calm morning momentum.`,
            privacySafeBody: 'Your morning focus window is open.',
            createdAt: nowIso,
            linkedType: 'report',
            actions: [
              { id: 'act_disc', label: 'Open Discipline', type: 'open_discipline' },
              { id: 'act_read', label: 'Open Reading', type: 'open_reading' },
            ],
          });
        }
      }

      if (discPrefs?.workoutReminder) {
        const exStep = activeSteps.find((s) => s.kind === 'exercise');
        const exDone =
          (exStep && todayRoutine.some((l) => l.stepId === exStep.id && l.status === 'completed')) ||
          state.gymSessions.some((g) => toLocalDateKey(g.createdAt) === today) ||
          state.runs.some((r) => toLocalDateKey(r.createdAt) === today);
        if (exStep && !exDone && isAtOrPastPreferredTime(now, cfg.categories.discipline.preferredTime)) {
          candidates.push({
            dedupeKey: `disc_workout_${today}`,
            category: 'discipline',
            kind: 'reminder',
            priority: 'normal',
            title: 'Movement Reminder',
            body: 'Your movement slot is still flexible today—gym, run, push-ups, or a brisk walk all count.',
            privacySafeBody: 'A gentle movement reminder for today.',
            createdAt: nowIso,
            linkedType: 'report',
            actions: [
              { id: 'act_disc', label: 'Open Discipline', type: 'open_discipline' },
              { id: 'act_gym', label: 'Open Gym', type: 'open_gym' },
            ],
          });
        }
      }

      if (discPrefs?.doomscrollIntervention) {
        const appMap = new Map(disc.trackedApps.map((a) => [a.id, a]));
        for (const log of disc.appUsageLogs.filter((l) => l.date === today)) {
          const rule = appMap.get(log.appId);
          if (!rule || rule.isEntertainmentSafe || rule.category === 'manhwa' || !rule.interventionEnabled) {
            continue;
          }
          const overLimit = rule.dailyLimitMin > 0 && log.minutes >= rule.dailyLimitMin;
          const reopenHigh = rule.reopenAlertThreshold > 0 && log.openCount >= rule.reopenAlertThreshold;
          if (overLimit || reopenHigh) {
            candidates.push({
              dedupeKey: `disc_scroll_${rule.id}_${today}`,
              category: 'discipline',
              kind: 'observation',
              priority: 'normal',
              title: 'Intentional Check-In',
              body: `You logged ${log.minutes} min (${log.openCount} opens) on ${rule.name} today. Want a deliberate pause or focus session?`,
              privacySafeBody: 'Take a mindful pause from scrolling.',
              createdAt: nowIso,
              linkedType: 'report',
              actions: [
                { id: 'act_disc', label: 'Pause & Reset', type: 'open_discipline' },
                { id: 'act_dis', label: 'Dismiss', type: 'dismiss' },
              ],
            });
            break;
          }
        }
      }

      if (discPrefs?.focusReminder && disc.focusSessions.length > 0) {
        const focusedToday = disc.focusSessions.some((s) => toLocalDateKey(s.startedAt) === today && s.completed);
        if (!focusedToday && now.getHours() >= 15 && now.getHours() <= 20) {
          candidates.push({
            dedupeKey: `disc_focus_${today}`,
            category: 'discipline',
            kind: 'suggestion',
            priority: 'low',
            title: 'Optional Focus Block',
            body: 'No completed focus session logged today yet. A short 15–25 minute block can wrap up one key priority.',
            privacySafeBody: 'Consider a short focus session.',
            createdAt: nowIso,
            linkedType: 'report',
            actions: [
              { id: 'act_disc', label: 'Start Focus', type: 'open_discipline' },
              { id: 'act_dis', label: 'Dismiss', type: 'dismiss' },
            ],
          });
        }
      }

      // Strictly privacy-safe optional check-in (NEVER mentions urges/sexual health on lock screen!)
      if (discPrefs?.urgeReminder && now.getHours() >= 20) {
        candidates.push({
          dedupeKey: `disc_checkin_${today}`,
          category: 'discipline',
          kind: 'reminder',
          priority: 'low',
          title: 'Evening Personal Check-In',
          body: 'Take a quiet minute to review your personal focus commitment before rest.',
          privacySafeBody: 'Personal evening check-in.',
          createdAt: nowIso,
          linkedType: 'report',
          actions: [{ id: 'act_disc', label: 'Open Discipline', type: 'open_discipline' }],
        });
      }

      if (discPrefs?.consistencyRecognition) {
        const activeDays7d = new Set(
          disc.routineLogs
            .filter((l) => l.status === 'completed' && l.date >= last7Start && l.date <= today)
            .map((l) => l.date)
        ).size;
        if (activeDays7d >= 4) {
          candidates.push({
            dedupeKey: `disc_consistent_${currentWeekKey}`,
            category: 'discipline',
            kind: 'achievement',
            priority: 'normal',
            title: 'Consistent Discipline Week',
            body: `You completed morning routine steps on ${activeDays7d} days in the past week. Calm consistency compounds.`,
            privacySafeBody: 'Strong consistency this week!',
            createdAt: nowIso,
            linkedType: 'report',
            actions: [{ id: 'act_disc', label: 'View Discipline', type: 'open_discipline' }],
          });
        }
      }

      if (discPrefs?.weeklySummary && now.getDay() === cfg.weeklyReportDay && isAtOrPastPreferredTime(now, cfg.weeklyReportTime)) {
        const focus7d = disc.focusSessions.filter((s) => {
          const d = toLocalDateKey(s.startedAt);
          return s.completed && d && d >= last7Start && d <= today;
        }).length;
        const appMap = new Map(disc.trackedApps.map((a) => [a.id, a]));
        const harmful7d = disc.appUsageLogs
          .filter((l) => l.date >= last7Start && l.date <= today)
          .filter((l) => {
            const rule = appMap.get(l.appId);
            return rule && !rule.isEntertainmentSafe && rule.category !== 'manhwa';
          })
          .reduce((sum, l) => sum + l.minutes, 0);
        candidates.push({
          dedupeKey: `disc_weekly_${currentWeekKey}`,
          category: 'discipline',
          kind: 'observation',
          priority: 'normal',
          title: 'Weekly Discipline Summary',
          body: `Past 7 days: ${focus7d} focus session(s) completed · ${harmful7d} min logged scrolling (Manhwa excluded).`,
          privacySafeBody: 'Your weekly focus summary is ready.',
          createdAt: nowIso,
          linkedType: 'report',
          actions: [{ id: 'act_disc', label: 'Open Discipline', type: 'open_discipline' }],
        });
      }
    }
  }

  // --- L. System / Technical Critical Alerts ---
  if (extraContext?.syncError) {
    candidates.push({
      dedupeKey: `sys_sync_err_${today}`,
      category: 'system',
      kind: 'critical',
      priority: 'critical',
      title: 'Cloud Sync Interrupted',
      body: 'Your latest data is safely saved on this device, but cloud backup failed. Check your connection or retry from Account Centre.',
      privacySafeBody: 'A cloud sync issue needs attention.',
      createdAt: nowIso,
      linkedType: 'system',
      sourceDataSummary: extraContext.syncError.slice(0, 120),
      actions: [{ id: 'act_dis', label: 'Dismiss', type: 'dismiss' }],
    });
  }
  if (extraContext?.recoveryWarning) {
    candidates.push({
      dedupeKey: `sys_recovery_warn_${today}`,
      category: 'system',
      kind: 'critical',
      priority: 'critical',
      title: 'Data Recovery Notice',
      body: extraContext.recoveryWarning,
      privacySafeBody: 'Open LEVEL UP to review a data recovery notice.',
      createdAt: nowIso,
      linkedType: 'system',
      actions: [{ id: 'act_dis', label: 'Dismiss', type: 'dismiss' }],
    });
  }

  return candidates;
}

export interface GateResult {
  toDeliver: NotificationRecord[];
  newSentKeys: string[];
  suppressedReasons: Record<string, string>;
}

/**
 * Applies duplicate suppression, mode/category/intelligence gating, quiet hours,
 * DND, daily ordinary & AI caps, cooldown spacing, adaptive dismissal throttling,
 * and optional summary grouping before delivering notifications.
 */
export function filterAndGateNotifications(
  candidates: Omit<NotificationRecord, 'id' | 'read' | 'dismissed'>[],
  state: LevelUpState,
  now = new Date()
): GateResult {
  const cfg = getEffectiveNotificationSettings(state.settings);
  const existingHistory = state.notificationHistory || [];
  const sentKeys = new Set<string>([
    ...(state.notificationSentKeys || []),
    ...existingHistory.map((n) => n.dedupeKey),
  ]);
  const dismissStats = state.notificationDismissStats || {};
  const today = toLocalDateKey(now) || now.toISOString().slice(0, 10);

  const deliveredToday = existingHistory.filter((n) => toLocalDateKey(n.createdAt) === today);
  let ordinaryCountToday = deliveredToday.filter((n) => n.priority !== 'critical').length;
  let aiCountToday = deliveredToday.filter((n) => n.category === 'ai').length;
  const lastNonCriticalTs = deliveredToday
    .filter((n) => n.priority !== 'critical')
    .reduce((max, n) => Math.max(max, Date.parse(n.createdAt) || 0), 0);

  const inQuiet =
    cfg.respectQuietHours &&
    isInQuietHours(state.settings.quietStart, state.settings.quietEnd, now);

  const toDeliver: NotificationRecord[] = [];
  const groupedBucket: NotificationRecord[] = [];
  const newSentKeys: string[] = [];
  const suppressedReasons: Record<string, string> = {};
  const lastCatInsightTs = new Map<string, number>();
  const lastCatInsightDate = new Map<string, string>();
  for (const rec of existingHistory) {
    if (rec.priority === 'critical' || rec.kind === 'critical' || rec.kind === 'reminder') continue;
    const ts = Date.parse(rec.createdAt) || 0;
    const prevTs = lastCatInsightTs.get(rec.category) || 0;
    if (ts > prevTs) {
      lastCatInsightTs.set(rec.category, ts);
      const dk = toLocalDateKey(rec.createdAt);
      if (dk) lastCatInsightDate.set(rec.category, dk);
    }
  }

  for (const cand of candidates) {
    // Hard privacy firewall: drop anything referencing Secret Chamber or sexual-health fields
    if (containsSensitivePrivateInfo(cand.title) || containsSensitivePrivateInfo(cand.body)) {
      suppressedReasons[cand.dedupeKey] = 'privacy_blocked';
      continue;
    }

    // 1. Duplicate prevention
    if (sentKeys.has(cand.dedupeKey)) {
      suppressedReasons[cand.dedupeKey] = 'duplicate';
      continue;
    }

    const catCfg = cfg.categories[cand.category];
    const isCritical = cand.priority === 'critical' || cand.kind === 'critical';

    // 2. Category enable check
    if (!catCfg?.enabled && !isCritical) {
      suppressedReasons[cand.dedupeKey] = 'category_disabled';
      continue;
    }

    // 3. Pause non-essential & DND
    if (!isCritical && (cfg.pauseNonEssential || cfg.dndEnabled)) {
      suppressedReasons[cand.dedupeKey] = cfg.dndEnabled ? 'dnd' : 'paused';
      continue;
    }

    // 4. Essential mode blocks unsolicited AI suggestions
    if (cfg.mode === 'essential' && (cand.category === 'ai' || cand.kind === 'suggestion' || cand.kind === 'observation')) {
      suppressedReasons[cand.dedupeKey] = 'essential_mode';
      continue;
    }

    // 5. Per-category intelligence threshold check
    const reqLevel = INTELLIGENCE_RANK[requiredIntelligenceForKind(cand.kind)];
    const userLevel = INTELLIGENCE_RANK[catCfg?.intelligence || 'none'];
    if (!isCritical && userLevel < reqLevel) {
      suppressedReasons[cand.dedupeKey] = 'intelligence_level';
      continue;
    }

    // 5b. Per-category frequency throttling (critical alerts and reminders exempt)
    if (!isCritical && cand.kind !== 'reminder' && catCfg?.frequency && catCfg.frequency !== 'realtime') {
      const prevTs = lastCatInsightTs.get(cand.category) || 0;
      const prevDate = lastCatInsightDate.get(cand.category) || '';
      const elapsedMs = prevTs > 0 ? now.getTime() - prevTs : Infinity;
      const freqBlocked =
        (catCfg.frequency === 'hourly' && elapsedMs < 60 * 60 * 1000) ||
        (catCfg.frequency === 'daily' && prevDate === today) ||
        (catCfg.frequency === 'weekly' && elapsedMs < 7 * 24 * 60 * 60 * 1000) ||
        (catCfg.frequency === 'monthly' && elapsedMs < 28 * 24 * 60 * 60 * 1000);
      if (freqBlocked) {
        suppressedReasons[cand.dedupeKey] = 'frequency_limit';
        continue;
      }
    }

    // 6. Quiet hours (ordinary alerts respect quiet hours; critical alerts bypass)
    if (!isCritical && inQuiet && catCfg.respectQuietHours) {
      suppressedReasons[cand.dedupeKey] = 'quiet_hours';
      continue;
    }

    // 7. Adaptive dismissal backoff: repeatedly dismissed categories cool down automatically
    const stat = dismissStats[cand.category];
    if (!isCritical && stat && stat.dismissCount >= 3 && cand.kind !== 'reminder') {
      const lastDisMs = Date.parse(stat.lastDismissedAt) || 0;
      const backoffMs = Math.min(7, stat.cooldownFactor) * 24 * 60 * 60 * 1000;
      if (now.getTime() - lastDisMs < backoffMs) {
        suppressedReasons[cand.dedupeKey] = 'dismissal_backoff';
        continue;
      }
    }

    // 8. Daily caps (critical alerts bypass ordinary limits!)
    const willGroup = !isCritical && catCfg.groupInSummary && cfg.deliveryMode === 'scheduled';
    const effectiveOrdinaryCount = ordinaryCountToday + (groupedBucket.length > 0 ? 1 : 0);
    if (!isCritical && !willGroup && effectiveOrdinaryCount >= cfg.maxDailyOrdinary) {
      suppressedReasons[cand.dedupeKey] = 'daily_limit';
      continue;
    }
    if (!isCritical && willGroup && groupedBucket.length === 0 && ordinaryCountToday >= cfg.maxDailyOrdinary) {
      suppressedReasons[cand.dedupeKey] = 'daily_limit';
      continue;
    }
    if (cand.category === 'ai' && aiCountToday >= cfg.maxDailyAI) {
      suppressedReasons[cand.dedupeKey] = 'ai_daily_limit';
      continue;
    }

    // 9. Minimum spacing between non-urgent notifications (reminders & critical exempt)
    if (
      !isCritical &&
      cand.kind !== 'reminder' &&
      cand.priority !== 'high' &&
      lastNonCriticalTs > 0 &&
      now.getTime() - lastNonCriticalTs < cfg.minCooldownMinutes * 60 * 1000
    ) {
      suppressedReasons[cand.dedupeKey] = 'cooldown';
      continue;
    }

    const record: NotificationRecord = {
      ...cand,
      id: makeId('ntf'),
      read: false,
      dismissed: false,
    };

    sentKeys.add(cand.dedupeKey);
    newSentKeys.push(cand.dedupeKey);

    if (!isCritical && cand.kind !== 'reminder') {
      lastCatInsightTs.set(cand.category, now.getTime());
      lastCatInsightDate.set(cand.category, today);
    }

    if (willGroup) {
      groupedBucket.push(record);
      if (cand.category === 'ai') aiCountToday++;
    } else {
      toDeliver.push(record);
      if (!isCritical) ordinaryCountToday++;
      if (cand.category === 'ai') aiCountToday++;
    }
  }

  // Group eligible low-urgency scheduled notifications into one clean digest
  if (groupedBucket.length >= 2) {
    toDeliver.push({
      id: makeId('ntf'),
      dedupeKey: `digest_${today}_${groupedBucket.length}`,
      category: 'reports',
      kind: 'observation',
      priority: 'low',
      title: `${groupedBucket.length} Quiet Updates Ready`,
      body: groupedBucket.map((g) => `• ${g.title}`).join('\n'),
      privacySafeBody: `You have ${groupedBucket.length} grouped LEVEL UP updates.`,
      createdAt: now.toISOString(),
      read: false,
      dismissed: false,
      groupedCount: groupedBucket.length,
      linkedType: 'report',
      actions: [{ id: 'act_stats', label: 'Review Stats', type: 'open_stats' }],
    });
  } else {
    toDeliver.push(...groupedBucket);
  }

  return { toDeliver, newSentKeys, suppressedReasons };
}

export function recordCategoryDismissal(
  stats: Record<string, NotificationDismissalStat> | undefined,
  category: NotificationCategoryId
): Record<string, NotificationDismissalStat> {
  const current = stats?.[category];
  const nextCount = (current?.dismissCount || 0) + 1;
  return {
    ...(stats || {}),
    [category]: {
      category,
      dismissCount: nextCount,
      lastDismissedAt: new Date().toISOString(),
      cooldownFactor: Math.min(7, Math.max(1, nextCount - 1)),
      mutedSuggested: nextCount >= 3,
    },
  };
}

export function clearCategoryDismissalStat(
  stats: Record<string, NotificationDismissalStat> | undefined,
  category: NotificationCategoryId
): Record<string, NotificationDismissalStat> {
  if (!stats || !stats[category]) return stats || {};
  const copy = { ...stats };
  delete copy[category];
  return copy;
}

/**
 * Safely delivers an OS-level notification via Service Worker or Notification API
 * when permission is granted, enforcing preview privacy & Secret Chamber redaction.
 */
export async function deliverOsNotification(
  record: NotificationRecord,
  settings: AppSettings
): Promise<boolean> {
  const cfg = getEffectiveNotificationSettings(settings);
  const safeTitle = containsSensitivePrivateInfo(record.title) ? 'LEVEL UP' : `LEVEL UP — ${record.title}`;
  const safeBody = sanitizeNotificationBody(record.body, record.privacySafeBody, cfg.previewPrivacy);

  // Prefer real native Android notification channels inside Capacitor APK
  try {
    const nb = await import('./nativeBackground');
    if (nb.isNativeBackgroundAvailable()) {
      const routeMap: Record<string, string> = {
        tasks: 'tasks',
        planning: 'planning',
        streaks: 'stats',
        achievements: 'stats',
        running: 'tasks',
        gym: 'tasks',
        study: 'tasks',
        reading: 'tasks',
        wellbeing: 'wellbeing',
        ai: 'ai',
        reports: 'planning',
      };
      const posted = await nb.postNativeNotification({
        category: record.category === 'achievements' ? 'achievements' : record.category === 'ai' ? 'ai' : 'reminders',
        title: safeTitle,
        body: safeBody,
        route: routeMap[record.category] || 'home',
        dedupeKey: record.dedupeKey,
        priority: record.priority === 'high' ? 'high' : 'normal',
      });
      if (posted) return true;
    }
  } catch {
    // Fall through to web Notification API
  }

  if (typeof Notification === 'undefined' || Notification.permission !== 'granted') {
    return false;
  }

  try {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && reg.showNotification) {
        await reg.showNotification(safeTitle, {
          body: safeBody,
          tag: `lu-${record.dedupeKey}`,
          icon: '/pwa-192x192.png',
          data: { notificationId: record.id, linkedType: record.linkedType, linkedId: record.linkedId },
        });
        return true;
      }
    }
    new Notification(safeTitle, {
      body: safeBody,
      tag: `lu-${record.dedupeKey}`,
      icon: '/pwa-192x192.png',
    });
    return true;
  } catch {
    return false;
  }
}

export function trimNotificationHistory(list: NotificationRecord[]): NotificationRecord[] {
  return list.slice(0, MAX_NOTIFICATION_HISTORY);
}

export function trimSentKeys(keys: string[]): string[] {
  return Array.from(new Set(keys)).slice(-MAX_SENT_KEYS);
}
