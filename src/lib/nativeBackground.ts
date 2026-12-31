import { Capacitor, registerPlugin } from '@capacitor/core';
import type { User } from 'firebase/auth';
import firebaseConfig from '../../firebase-applet-config.json';
import type { AlarmEntry, LevelUpState } from '../types/levelup';
import { apiUrl, hasConfiguredApiBase } from './api';
import { getOrCreateAIClientId } from './aiJobs';
import { getEffectiveNotificationSettings } from './notifications';
import { getISOWeekKey, getMonthKey, todayISO } from './storage';
import { addDaysToKey, computeStreakAnalytics, toLocalDateKey } from './streak';

export interface NativeScheduledReminder {
  id: string;
  dedupeKey: string;
  title: string;
  body: string;
  category: string;
  route: string;
  priority: 'normal' | 'high';
  triggerAtMs: number;
}

interface LevelUpBackgroundPluginInterface {
  syncTaskAlarms(options: { alarmsJson: string }): Promise<{ syncedCount: number }>;
  syncReminders(options: {
    remindersJson: string;
    quietHoursEnabled: boolean;
    quietStart: string;
    quietEnd: string;
    dndOrPaused: boolean;
  }): Promise<{ scheduledCount: number }>;
  postNativeNotification(options: {
    category: string;
    title: string;
    body: string;
    route: string;
    dedupeKey: string;
    priority: 'normal' | 'high';
  }): Promise<{ posted: boolean }>;
  configureDisciplineMonitor(options: { configJson: string }): Promise<{ enabled: boolean }>;
  registerPendingAiJobs(options: {
    apiBaseUrl: string;
    clientId: string;
    idToken: string;
    notifyAllowed: boolean;
    jobIds: string[];
  }): Promise<{ pendingCount: number }>;
  clearPendingAiJobs(options: { jobIds?: string[] }): Promise<{ pendingCount: number }>;
  saveCloudSyncSession(options: {
    uid: string;
    projectId: string;
    databaseId: string;
    apiKey: string;
    idToken: string;
    refreshToken: string;
  }): Promise<{ saved: boolean }>;
  clearCloudSyncSession(): Promise<{ cleared: boolean }>;
  queuePendingBackup(options: {
    payloadJson: string;
    clientUpdatedAt: string;
    deviceId: string;
    version: number;
    summary: string;
  }): Promise<{ queued: boolean }>;
  clearPendingBackup(): Promise<{ cleared: boolean }>;
  consumePendingOpenRoute(): Promise<{ route: string }>;
  startRestTimer(options: { seconds: number; exerciseName: string }): Promise<{ started: boolean }>;
  stopRestTimer(): Promise<{ stopped: boolean }>;
  updateWidgetSnapshot(options: {
    date: string;
    done: number;
    left: number;
    streak: number;
    water: number;
  }): Promise<{ updated: boolean }>;
  consumeWidgetWaterDelta(): Promise<{ delta: number }>;
  getPauseOverlayStatus(): Promise<{ accessibilityEnabled: boolean }>;
  openAccessibilitySettings(): Promise<{ opened: boolean }>;
}

const LevelUpBackgroundNative = registerPlugin<LevelUpBackgroundPluginInterface>('LevelUpBackground');

export function isNativeBackgroundAvailable(): boolean {
  try {
    return (
      Capacitor.isNativePlatform() &&
      Capacitor.getPlatform() === 'android' &&
      Capacitor.isPluginAvailable('LevelUpBackground')
    );
  } catch {
    return false;
  }
}

let lastSyncedAlarmsJson = '';
let lastSyncedRemindersPayload = '';
let lastSyncedDisciplineJson = '';
let lastSyncedWidgetPayload = '';

export async function syncNativeTaskAlarms(alarms: AlarmEntry[]): Promise<void> {
  if (!isNativeBackgroundAvailable()) return;
  try {
    const alarmsJson = JSON.stringify(alarms || []);
    if (alarmsJson === lastSyncedAlarmsJson) return;
    lastSyncedAlarmsJson = alarmsJson;
    await LevelUpBackgroundNative.syncTaskAlarms({ alarmsJson });
  } catch {
    // Graceful no-op
  }
}

function makeTargetMs(dateStr: string, hhmm: string): number {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateStr) || !/^\d{2}:\d{2}$/.test(hhmm)) return 0;
  const [y, m, d] = dateStr.split('-').map(Number);
  const [hh, mm] = hhmm.split(':').map(Number);
  return new Date(y, m - 1, d, hh, mm, 0, 0).getTime();
}

function nextOccurrenceMs(hhmm: string, nowMs: number): number {
  const today = todayISO();
  const msToday = makeTargetMs(today, hhmm);
  if (msToday > nowMs + 15_000) return msToday;
  const tomorrow = addDaysToKey(today, 1);
  return makeTargetMs(tomorrow, hhmm);
}

/**
 * Projects upcoming smart notification reminders into concrete AlarmManager timestamps
 * so they fire natively even when LEVEL UP is completely closed.
 */
export function buildNativeSmartReminders(state: LevelUpState, now = new Date()): NativeScheduledReminder[] {
  const cfg = getEffectiveNotificationSettings(state.settings);
  if (cfg.dndEnabled || cfg.pauseNonEssential) return [];
  const nowMs = now.getTime();
  const today = todayISO();
  const tomorrow = addDaysToKey(today, 1);
  const currentWeekKey = getISOWeekKey(now);
  const currentMonthKey = getMonthKey(now);
  const out: NativeScheduledReminder[] = [];

  // 1. Upcoming scheduled tasks (30 min before start for today & tomorrow)
  if (cfg.categories.tasks?.enabled !== false) {
    for (const task of state.tasks) {
      if (task.status === 'completed' || task.status === 'missed') continue;
      const d = toLocalDateKey(task.scheduledDate);
      if (!d || !task.scheduledTime) continue;
      if (d === today || d === tomorrow) {
        const startMs = makeTargetMs(d, task.scheduledTime);
        const fireMs = startMs - 30 * 60_000;
        if (fireMs > nowMs + 15_000) {
          out.push({
            id: `up_${task.id}_${d}`,
            dedupeKey: `task_upcoming_${task.id}_${d}`,
            title: 'Upcoming Activity',
            body: `${task.title} starts in 30 min (${task.scheduledTime}).`,
            category: 'tasks',
            route: 'tasks',
            priority: 'high',
            triggerAtMs: fireMs,
          });
        }
      }
    }

    // Overdue follow-up (next morning check-in at preferred time)
    const overdue = state.tasks.filter((t) => {
      if (t.status === 'completed' || t.status === 'missed') return false;
      const d = toLocalDateKey(t.scheduledDate);
      return Boolean(d && d < today);
    });
    if (overdue.length > 0) {
      const fireMs = nextOccurrenceMs(cfg.categories.tasks?.preferredTime || '09:30', nowMs);
      out.push({
        id: `overdue_${currentWeekKey}`,
        dedupeKey: `task_overdue_digest_${today}`,
        title: overdue.length === 1 ? 'Unfinished Activity' : `${overdue.length} Unfinished Activities`,
        body:
          overdue.length === 1
            ? `"${overdue[0].title}" is still open. Complete, reschedule, or let it go whenever ready.`
            : `${overdue.length} earlier activities are still open. Review them gently when ready.`,
        category: 'tasks',
        route: 'tasks',
        priority: 'normal',
        triggerAtMs: fireMs,
      });
    }
  }

  // 2. Daily Planning check-in if today has no scheduled tasks
  if (cfg.categories.planning?.enabled !== false) {
    const todayCount = state.tasks.filter((t) => toLocalDateKey(t.scheduledDate) === today).length;
    const targetDay = todayCount === 0 ? today : tomorrow;
    const targetCount = state.tasks.filter((t) => toLocalDateKey(t.scheduledDate) === targetDay).length;
    if (targetCount === 0) {
      const fireMs = makeTargetMs(targetDay, cfg.categories.planning?.preferredTime || '08:00');
      if (fireMs > nowMs + 15_000) {
        out.push({
          id: `plan_empty_${targetDay}`,
          dedupeKey: `plan_daily_empty_${targetDay}`,
          title: 'Plan Today Gently',
          body: 'No activities are scheduled yet. Add one meaningful focus whenever you are ready.',
          category: 'planning',
          route: 'planning',
          priority: 'normal',
          triggerAtMs: fireMs,
        });
      }
    }
  }

  // 3. Streak Protection (fires at preferred time today if streak >= 2 and pending today)
  const streak = computeStreakAnalytics(state, now);
  if (cfg.categories.streaks?.enabled !== false && streak.currentStreak >= 2 && streak.pendingToday) {
    const fireMs = makeTargetMs(today, cfg.categories.streaks?.preferredTime || '20:00');
    if (fireMs > nowMs + 15_000) {
      out.push({
        id: `streak_protect_${today}`,
        dedupeKey: `streak_protect_${today}`,
        title: 'Streak Still Open Today',
        body: `Your ${streak.currentStreak}-day streak stays open until midnight. One genuine small step—or intentional rest—is completely fine.`,
        category: 'streaks',
        route: 'stats',
        priority: 'normal',
        triggerAtMs: fireMs,
      });
    }
  }

  // 4. Personal Reading gentle resume nudge
  if (cfg.categories.reading?.enabled !== false) {
    const activeBook = state.books.find((b) => !b.finished && b.currentPage > 0);
    if (activeBook) {
      const fireMs = nextOccurrenceMs(cfg.categories.reading?.preferredTime || '20:30', nowMs);
      out.push({
        id: `read_resume_${activeBook.id}_${currentWeekKey}`,
        dedupeKey: `book_resume_${activeBook.id}_${currentWeekKey}`,
        title: 'Resume Your Book?',
        body: `You paused "${activeBook.title}" at page ${activeBook.currentPage}. Even 10 quiet pages keeps the thread alive.`,
        category: 'reading',
        route: 'tasks',
        priority: 'normal',
        triggerAtMs: fireMs,
      });
    }
  }

  // 5. Weekly Study Summary (next Sunday at preferred time)
  if (cfg.categories.study?.enabled !== false && state.studyRecords.length > 0) {
    const daysUntilSunday = (7 - now.getDay()) % 7;
    const sunDate = addDaysToKey(today, daysUntilSunday);
    const fireMs = makeTargetMs(sunDate, cfg.categories.study?.preferredTime || '19:00');
    const resolvedMs =
      fireMs > nowMs + 15_000
        ? fireMs
        : makeTargetMs(addDaysToKey(sunDate, 7), cfg.categories.study?.preferredTime || '19:00');
    out.push({
      id: `study_weekly_${currentWeekKey}`,
      dedupeKey: `study_weekly_${toLocalDateKey(new Date(resolvedMs).toISOString()) || currentWeekKey}`,
      title: 'Weekly Study Summary',
      body: 'Take a quick look at your BTech/GATE study hours this week inside LEVEL UP.',
      category: 'study',
      route: 'tasks',
      priority: 'normal',
      triggerAtMs: resolvedMs,
    });
  }

  // 6. Wellbeing sleep / rest check-in
  if (cfg.categories.wellbeing?.enabled !== false) {
    const recentSleep = Object.entries(state.habits)
      .filter(([dk, log]) => dk >= addDaysToKey(today, -3) && dk <= today && typeof log.sleepHours === 'number' && log.sleepHours > 0)
      .map(([, log]) => log.sleepHours as number);
    if (recentSleep.length >= 2) {
      const avgSleep = recentSleep.reduce((a, b) => a + b, 0) / recentSleep.length;
      if (avgSleep < 6.5) {
        const fireMs = nextOccurrenceMs(cfg.categories.wellbeing?.preferredTime || '21:00', nowMs);
        out.push({
          id: `wb_sleep_${today}`,
          dedupeKey: `wellbeing_sleep_trend_${today}`,
          title: 'Prioritize Recovery Rest',
          body: `Your logged sleep averaged ${avgSleep.toFixed(1)} hrs recently. An earlier wind-down can steady focus tomorrow.`,
          category: 'wellbeing',
          route: 'wellbeing',
          priority: 'normal',
          triggerAtMs: fireMs,
        });
      }
    }
  }

  // 7. Weekly Intelligence Report
  if (cfg.categories.reports?.enabled !== false) {
    const reportDay = typeof cfg.weeklyReportDay === 'number' ? cfg.weeklyReportDay : 0;
    const daysAhead = (reportDay - now.getDay() + 7) % 7;
    const targetDay = addDaysToKey(today, daysAhead);
    let fireMs = makeTargetMs(targetDay, cfg.weeklyReportTime || '19:30');
    if (fireMs <= nowMs + 15_000) {
      fireMs = makeTargetMs(addDaysToKey(targetDay, 7), cfg.weeklyReportTime || '19:30');
    }
    out.push({
      id: `report_weekly_${currentWeekKey}`,
      dedupeKey: `report_weekly_${toLocalDateKey(new Date(fireMs).toISOString()) || currentWeekKey}`,
      title: 'Weekly Intelligence Report',
      body: 'Your weekly LEVEL UP progress summary is ready to review.',
      category: 'reports',
      route: 'planning',
      priority: 'normal',
      triggerAtMs: fireMs,
    });

    // Monthly Intelligence Report
    const dom = Math.max(1, Math.min(28, cfg.monthlyReportDay || 1));
    let monthDate = `${currentMonthKey}-${String(dom).padStart(2, '0')}`;
    let monthMs = makeTargetMs(monthDate, cfg.monthlyReportTime || '20:00');
    if (monthMs <= nowMs + 15_000) {
      const nextMonth = new Date(now.getFullYear(), now.getMonth() + 1, dom);
      const nextKey = `${nextMonth.getFullYear()}-${String(nextMonth.getMonth() + 1).padStart(2, '0')}-${String(dom).padStart(2, '0')}`;
      monthDate = nextKey;
      monthMs = makeTargetMs(nextKey, cfg.monthlyReportTime || '20:00');
    }
    out.push({
      id: `report_monthly_${monthDate}`,
      dedupeKey: `report_monthly_${monthDate.slice(0, 7)}`,
      title: 'Monthly Intelligence Report',
      body: 'Your monthly LEVEL UP summary is ready to review.',
      category: 'reports',
      route: 'stats',
      priority: 'normal',
      triggerAtMs: monthMs,
    });
  }

  return out.sort((a, b) => a.triggerAtMs - b.triggerAtMs).slice(0, 40);
}

export async function syncNativeReminders(state: LevelUpState): Promise<void> {
  if (!isNativeBackgroundAvailable()) return;
  try {
    const eff = getEffectiveNotificationSettings(state.settings);
    const reminders = buildNativeSmartReminders(state);
    const remindersJson = JSON.stringify(reminders);
    const quietHoursEnabled = Boolean(eff.respectQuietHours);
    const quietStart = state.settings.quietStart || '22:30';
    const quietEnd = state.settings.quietEnd || '06:30';
    const dndOrPaused = Boolean(eff.dndEnabled || eff.pauseNonEssential);
    const cacheKey = `${quietHoursEnabled}|${quietStart}|${quietEnd}|${dndOrPaused}|${remindersJson}`;
    if (cacheKey === lastSyncedRemindersPayload) return;
    lastSyncedRemindersPayload = cacheKey;
    await LevelUpBackgroundNative.syncReminders({
      remindersJson,
      quietHoursEnabled,
      quietStart,
      quietEnd,
      dndOrPaused,
    });
  } catch {
    // Graceful no-op
  }
}

export async function syncNativeDisciplineMonitor(state: LevelUpState): Promise<void> {
  if (!isNativeBackgroundAvailable()) return;
  try {
    const d = state.discipline;
    const eff = getEffectiveNotificationSettings(state.settings);
    const enabled = Boolean(
      d &&
        d.notificationPrefs?.doomscrollIntervention !== false &&
        !d.pausedUntil &&
        !eff.dndEnabled &&
        !eff.pauseNonEssential &&
        (d.trackedApps || []).some((a) => a.packageName && a.interventionEnabled && !a.isEntertainmentSafe)
    );
    const configJson = JSON.stringify({
      enabled,
      checkIntervalMin: 3,
      pauseOverlayEnabled: Boolean(d?.pauseOverlayEnabled && !d?.pausedUntil && !eff.dndEnabled),
      pauseSeconds: Math.max(5, Math.min(20, d?.pauseOverlaySeconds || 10)),
      interruptionMessage: d?.interruptionMessage || '',
      trackedApps: (d?.trackedApps || []).map((a) => ({
        name: a.name,
        packageName: a.packageName || '',
        dailyLimitMin: a.dailyLimitMin || 0,
        restrictedWindows: a.restrictedWindows || [],
        interventionEnabled: Boolean(a.interventionEnabled),
        isEntertainmentSafe: Boolean(a.isEntertainmentSafe),
        reopenAlertThreshold: a.reopenAlertThreshold || 0,
      })),
    });
    if (configJson === lastSyncedDisciplineJson) return;
    lastSyncedDisciplineJson = configJson;
    await LevelUpBackgroundNative.configureDisciplineMonitor({ configJson });
  } catch {
    // Graceful no-op
  }
}

export async function postNativeNotification(params: {
  category: 'reminders' | 'achievements' | 'discipline' | 'ai';
  title: string;
  body: string;
  route?: string;
  dedupeKey?: string;
  priority?: 'normal' | 'high';
}): Promise<boolean> {
  if (!isNativeBackgroundAvailable()) return false;
  try {
    const res = await LevelUpBackgroundNative.postNativeNotification({
      category: params.category,
      title: params.title,
      body: params.body,
      route: params.route || 'home',
      dedupeKey: params.dedupeKey || `${params.category}_${Date.now()}`,
      priority: params.priority || 'normal',
    });
    return Boolean(res?.posted);
  } catch {
    return false;
  }
}

export async function registerNativePendingAiJobs(
  user: User | null,
  jobIds: string[],
  notifyAllowed: boolean
): Promise<void> {
  if (!isNativeBackgroundAvailable() || !hasConfiguredApiBase() || jobIds.length === 0) return;
  try {
    const apiBaseUrl = apiUrl('/').replace(/\/+$/, '');
    if (!apiBaseUrl.startsWith('https://')) return;
    let idToken = '';
    if (user) {
      try {
        idToken = await user.getIdToken();
      } catch {
        idToken = '';
      }
    }
    await LevelUpBackgroundNative.registerPendingAiJobs({
      apiBaseUrl,
      clientId: getOrCreateAIClientId(),
      idToken,
      notifyAllowed,
      jobIds,
    });
  } catch {
    // Graceful no-op
  }
}

export async function clearNativePendingAiJobs(jobIds?: string[]): Promise<void> {
  if (!isNativeBackgroundAvailable()) return;
  try {
    await LevelUpBackgroundNative.clearPendingAiJobs({ jobIds });
  } catch {
    // Graceful no-op
  }
}

export async function syncNativeCloudSession(user: User | null): Promise<void> {
  if (!isNativeBackgroundAvailable()) return;
  if (!user) {
    try {
      await LevelUpBackgroundNative.clearCloudSyncSession();
    } catch {
      // ignore
    }
    return;
  }
  try {
    const idToken = await user.getIdToken().catch(() => '');
    const refreshToken = (user as unknown as { refreshToken?: string }).refreshToken || '';
    await LevelUpBackgroundNative.saveCloudSyncSession({
      uid: user.uid,
      projectId: firebaseConfig.projectId || '',
      databaseId: firebaseConfig.firestoreDatabaseId || '(default)',
      apiKey: firebaseConfig.apiKey || '',
      idToken,
      refreshToken,
    });
  } catch {
    // Graceful no-op
  }
}

export async function queueNativePendingBackup(uid: string, state: LevelUpState): Promise<void> {
  if (!isNativeBackgroundAvailable() || !uid) return;
  try {
    const clone: Record<string, unknown> = { ...state, ownerUid: uid };
    if (state.bodyScanSettings?.excludeScansFromCloudSync !== false) {
      delete clone.postureScans;
      delete clone.outfitScans;
    }
    const payloadJson = JSON.stringify(clone);
    const summary = `${state.tasks.length} tasks · ${state.runs.length} runs · ${state.gymSessions.length} gym · ${state.books.length} books`;
    await LevelUpBackgroundNative.queuePendingBackup({
      payloadJson,
      clientUpdatedAt: state.updatedAt,
      deviceId: state.deviceId,
      version: Math.max(1, Math.floor(state.version || 1)),
      summary,
    });
  } catch {
    // Graceful no-op
  }
}

export async function clearNativePendingBackup(): Promise<void> {
  if (!isNativeBackgroundAvailable()) return;
  try {
    await LevelUpBackgroundNative.clearPendingBackup();
  } catch {
    // Graceful no-op
  }
}

export async function consumeNativePendingOpenRoute(): Promise<string> {
  if (!isNativeBackgroundAvailable()) return '';
  try {
    const res = await LevelUpBackgroundNative.consumePendingOpenRoute();
    return res?.route || '';
  } catch {
    return '';
  }
}

export async function startNativeRestTimer(seconds: number, exerciseName: string): Promise<void> {
  if (!isNativeBackgroundAvailable()) return;
  try {
    await LevelUpBackgroundNative.startRestTimer({ seconds: Math.max(0, Math.round(seconds)), exerciseName });
  } catch {
    // Graceful no-op
  }
}

export async function stopNativeRestTimer(): Promise<void> {
  if (!isNativeBackgroundAvailable()) return;
  try {
    await LevelUpBackgroundNative.stopRestTimer();
  } catch {
    // Graceful no-op
  }
}

export async function updateNativeWidgetSnapshot(snapshot: {
  date: string;
  done: number;
  left: number;
  streak: number;
  water: number;
}): Promise<void> {
  if (!isNativeBackgroundAvailable()) return;
  try {
    const key = `${snapshot.date}|${snapshot.done}|${snapshot.left}|${snapshot.streak}|${snapshot.water}`;
    if (key === lastSyncedWidgetPayload) return;
    lastSyncedWidgetPayload = key;
    await LevelUpBackgroundNative.updateWidgetSnapshot(snapshot);
  } catch {
    // Graceful no-op
  }
}

export async function consumeNativeWidgetWaterDelta(): Promise<number> {
  if (!isNativeBackgroundAvailable()) return 0;
  try {
    const res = await LevelUpBackgroundNative.consumeWidgetWaterDelta();
    return Number(res?.delta || 0);
  } catch {
    return 0;
  }
}

export async function getNativePauseOverlayStatus(): Promise<{ accessibilityEnabled: boolean }> {
  if (!isNativeBackgroundAvailable()) return { accessibilityEnabled: false };
  try {
    return await LevelUpBackgroundNative.getPauseOverlayStatus();
  } catch {
    return { accessibilityEnabled: false };
  }
}

export async function openNativeAccessibilitySettings(): Promise<boolean> {
  if (!isNativeBackgroundAvailable()) return false;
  try {
    const res = await LevelUpBackgroundNative.openAccessibilitySettings();
    return Boolean(res?.opened);
  } catch {
    return false;
  }
}
