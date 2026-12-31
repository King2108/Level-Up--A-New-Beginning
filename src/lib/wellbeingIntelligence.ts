import type {
  LevelUpState,
  NotificationActionDescriptor,
  NotificationRecord,
  WellbeingAppCategory,
  WellbeingConfig,
} from '../types/levelup';
import { addDaysToKey, toLocalDateKey } from './streak';
import { todayISO } from './storage';
import {
  WELLBEING_CATEGORY_META,
  formatDurationMs,
  formatMinutes,
} from './usageStats';

export interface WellbeingCategoryBreakdownItem {
  category: WellbeingAppCategory;
  label: string;
  color: string;
  todayMs: number;
  rangeMs: number;
  appCount: number;
  sharePct: number;
}

export interface WellbeingRecommendation {
  id: string;
  tone: 'positive' | 'gentle' | 'info' | 'setup';
  title: string;
  body: string;
  evidence: string;
  actionLabel?: string;
  actionTarget?: 'goals' | 'insights' | 'health' | 'meditation' | 'discipline' | 'controls';
}

export interface WellbeingAnalysis {
  hasUsageData: boolean;
  daysWithUsage: number;
  todayTotalMs: number;
  yesterdayTotalMs: number | null;
  avg7DayMs: number | null;
  trendDeltaPct: number | null;
  todayLateNightMs: number;
  todayLaunchCount: number;
  todaySwitchCount: number;
  launchCountAvailable: boolean;
  dataSource: 'events' | 'daily_buckets' | 'none';
  categoryBreakdown: WellbeingCategoryBreakdownItem[];
  unclassifiedCount: number;
  unclassifiedSharePct: number;
  appsOverGoal: { packageName: string; label: string; usedMin: number; goalMin: number }[];
  // Voluntarily logged wellbeing signals (strictly zero Secret Chamber access)
  avgSleepHours7d: number | null;
  sleepLogDays7d: number;
  avgWaterGlasses7d: number | null;
  meditationSessions7d: number;
  meditationMinutes7d: number;
  journalEntries7d: number;
  socialLogs7d: number;
  focusSessions7d: number;
  focusMinutes7d: number;
  studyMinutes7d: number;
  readingMinutes7d: number;
  recommendations: WellbeingRecommendation[];
  weeklySummaryLine: string;
}

/**
 * Pure, deterministic, local-first wellbeing analysis engine.
 *
 * Principles:
 * - Zero fabricated screen-time numbers.
 * - Never guesses an app's category purely from its name or package string.
 * - Never labels all screen time as harmful.
 * - Non-shaming, practical, evidence-backed language only.
 * - Never reads Secret Chamber or Private Urge Control vaults.
 */
export function analyzeWellbeing(
  state: LevelUpState,
  now = new Date()
): WellbeingAnalysis {
  const wb: WellbeingConfig | undefined = state.wellbeing;
  const today = toLocalDateKey(now) || todayISO();
  const yesterday = addDaysToKey(today, -1);
  const sevenAgo = addDaysToKey(today, -6);

  const snapshot = wb?.lastSnapshot;
  const history = wb?.dailyHistory || {};
  const appCategories = wb?.appCategories || {};
  const perAppGoals = wb?.perAppGoalsMin || {};

  // Build daily totals from genuine stored history + latest snapshot
  const dailyMap = new Map<string, number>();
  for (const [dateKey, entry] of Object.entries(history)) {
    if (entry && entry.totalForegroundMs > 0) {
      dailyMap.set(dateKey, entry.totalForegroundMs);
    }
  }
  if (snapshot) {
    for (const d of snapshot.dailyTotals) {
      if (d.date && d.totalForegroundMs >= 0) {
        dailyMap.set(d.date, d.totalForegroundMs);
      }
    }
  }

  const todaySnapshotDate = snapshot
    ? toLocalDateKey(new Date(snapshot.collectedAt))
    : null;
  const hasCurrentUsage = Boolean(snapshot && todaySnapshotDate);
  const todayTotalMs = hasCurrentUsage && todaySnapshotDate === today
    ? snapshot!.todayTotalForegroundMs
    : dailyMap.get(today) ?? 0;

  const priorDaysMs: number[] = [];
  for (let i = 1; i <= 7; i++) {
    const dk = addDaysToKey(today, -i);
    const val = dailyMap.get(dk);
    if (typeof val === 'number' && val > 0) {
      priorDaysMs.push(val);
    }
  }

  const yesterdayTotalMs =
    typeof dailyMap.get(yesterday) === 'number' && (dailyMap.get(yesterday) || 0) > 0
      ? (dailyMap.get(yesterday) as number)
      : null;

  const avg7DayMs =
    priorDaysMs.length >= 2
      ? Math.round(priorDaysMs.reduce((a, b) => a + b, 0) / priorDaysMs.length)
      : null;

  const trendDeltaPct =
    avg7DayMs && avg7DayMs > 0 && todayTotalMs > 0
      ? Math.round(((todayTotalMs - avg7DayMs) / avg7DayMs) * 100)
      : null;

  const daysWithUsage = Array.from(dailyMap.values()).filter((v) => v > 0).length;

  // User-assigned categories ONLY (never inferred from app name/package!)
  const catBuckets = new Map<
    WellbeingAppCategory,
    { todayMs: number; rangeMs: number; appCount: number }
  >();
  let totalAppTodayMs = 0;
  let unclassifiedCount = 0;
  const appsOverGoal: { packageName: string; label: string; usedMin: number; goalMin: number }[] = [];

  if (snapshot) {
    for (const app of snapshot.apps) {
      const assigned: WellbeingAppCategory = appCategories[app.packageName] || 'unclassified';
      if (assigned === 'unclassified' && app.totalForegroundMs > 0) {
        unclassifiedCount++;
      }
      const appTodayMs = todaySnapshotDate === today ? app.todayForegroundMs : 0;
      const prev = catBuckets.get(assigned) || { todayMs: 0, rangeMs: 0, appCount: 0 };
      catBuckets.set(assigned, {
        todayMs: prev.todayMs + appTodayMs,
        rangeMs: prev.rangeMs + app.totalForegroundMs,
        appCount: prev.appCount + 1,
      });
      totalAppTodayMs += appTodayMs;

      const goalMin = perAppGoals[app.packageName];
      if (typeof goalMin === 'number' && goalMin > 0 && todaySnapshotDate === today) {
        const usedMin = Math.round(app.todayForegroundMs / 60000);
        if (usedMin >= goalMin) {
          appsOverGoal.push({
            packageName: app.packageName,
            label: app.label,
            usedMin,
            goalMin,
          });
        }
      }
    }
  }

  const categoryBreakdown: WellbeingCategoryBreakdownItem[] = Array.from(catBuckets.entries())
    .map(([category, vals]) => ({
      category,
      label: WELLBEING_CATEGORY_META[category].label,
      color: WELLBEING_CATEGORY_META[category].color,
      todayMs: vals.todayMs,
      rangeMs: vals.rangeMs,
      appCount: vals.appCount,
      sharePct:
        totalAppTodayMs > 0 ? Math.round((vals.todayMs / totalAppTodayMs) * 100) : 0,
    }))
    .sort((a, b) => b.todayMs - a.todayMs || b.rangeMs - a.rangeMs);

  const unclassifiedItem = categoryBreakdown.find((c) => c.category === 'unclassified');
  const unclassifiedSharePct = unclassifiedItem?.sharePct ?? 0;

  // Voluntarily logged wellbeing & personal-growth metrics (last 7 days)
  const sleepLogs = Object.entries(state.habits || {})
    .filter(([d, h]) => d >= sevenAgo && d <= today && typeof h.sleepHours === 'number' && h.sleepHours > 0)
    .map(([, h]) => h.sleepHours as number);
  const avgSleepHours7d =
    sleepLogs.length > 0
      ? Number((sleepLogs.reduce((a, b) => a + b, 0) / sleepLogs.length).toFixed(1))
      : null;

  const waterLogs = Object.entries(state.habits || {})
    .filter(([d, h]) => d >= sevenAgo && d <= today && typeof h.waterGlasses === 'number' && h.waterGlasses > 0)
    .map(([, h]) => h.waterGlasses);
  const avgWaterGlasses7d =
    waterLogs.length > 0
      ? Number((waterLogs.reduce((a, b) => a + b, 0) / waterLogs.length).toFixed(1))
      : null;

  const meds7 = (state.meditations || []).filter((m) => {
    const d = toLocalDateKey(m.createdAt);
    return d && d >= sevenAgo && d <= today;
  });
  const meditationMinutes7d = Math.round(
    meds7.reduce((s, m) => s + (m.durationSec || 0), 0) / 60
  );

  const journalEntries7d = (state.journals || []).filter((j) => {
    const d = toLocalDateKey(j.date || j.createdAt);
    return d && d >= sevenAgo && d <= today;
  }).length;

  const socialLogs7d = (state.relationships || []).filter((r) => {
    const d = toLocalDateKey(r.date || r.createdAt);
    return d && d >= sevenAgo && d <= today;
  }).length;

  const focus7 = (state.discipline?.focusSessions || []).filter((f) => {
    const d = toLocalDateKey(f.startedAt);
    return d && d >= sevenAgo && d <= today;
  });
  const focusMinutes7d = focus7.reduce((s, f) => s + (f.actualMinutes || 0), 0);

  const studyMinutes7d = (state.studyRecords || [])
    .filter((r) => {
      const d = toLocalDateKey(r.date || r.createdAt);
      return d && d >= sevenAgo && d <= today;
    })
    .reduce((s, r) => s + (r.durationMin || 0), 0);

  const readingMinutes7d = (state.books || []).reduce((sum, b) => {
    const sessionMins = (b.readingSessions || [])
      .filter((rs) => {
        const d = toLocalDateKey(rs.date || rs.createdAt);
        return d && d >= sevenAgo && d <= today;
      })
      .reduce((a, rs) => a + (rs.minutes || 0), 0);
    return sum + sessionMins;
  }, 0);

  const recommendations: WellbeingRecommendation[] = [];

  // 1. Honest data availability check
  if (!hasCurrentUsage || daysWithUsage === 0) {
    recommendations.push({
      id: 'setup_usage_access',
      tone: 'setup',
      title: 'Insufficient screen-time data yet',
      body: 'LEVEL UP never uses fictional screen-time numbers. Enable optional Android Usage Access on your phone to see real accumulated app foreground durations, or rely on your voluntarily logged habits, sleep, study, and focus records below.',
      evidence: '0 real Android usage days collected locally.',
      actionLabel: 'Open Controls & Privacy',
      actionTarget: 'controls',
    });
  } else {
    // 2. Ask user to categorise apps instead of guessing
    if (unclassifiedCount > 0 && unclassifiedSharePct >= 40) {
      recommendations.push({
        id: 'categorise_apps',
        tone: 'info',
        title: 'Label your most-used apps for accurate insights',
        body: `${unclassifiedSharePct}% of today's foreground time is uncategorised. LEVEL UP does not assume whether an app is productive, educational, or leisure based only on its name—tag apps yourself in Screen-Time Insights.`,
        evidence: `${unclassifiedCount} app(s) currently unlabelled.`,
        actionLabel: 'Label Apps',
        actionTarget: 'insights',
      });
    }

    // 3. Productive / educational balance recognition (no shaming!)
    const learningMs =
      (catBuckets.get('productive')?.todayMs || 0) +
      (catBuckets.get('educational')?.todayMs || 0);
    if (totalAppTodayMs > 0 && learningMs > 0) {
      const pct = Math.round((learningMs / totalAppTodayMs) * 100);
      if (pct >= 35) {
        recommendations.push({
          id: 'balanced_purposeful_use',
          tone: 'positive',
          title: 'Purposeful screen time stands out today',
          body: `Roughly ${pct}% of today's foreground time went to apps you labelled as Productive or Learning. Not all screen time is equal—keep pacing with short offline breaks to stay fresh.`,
          evidence: `${formatDurationMs(learningMs)} across your Productive & Learning apps.`,
          actionLabel: 'View Insights',
          actionTarget: 'insights',
        });
      }
    }

    // 4. Daily target comparison
    const targetMin = wb?.dailyTargetMin ?? 0;
    const todayMin = Math.round(todayTotalMs / 60000);
    if (targetMin > 0 && todaySnapshotDate === today && todayMin > targetMin + 30) {
      recommendations.push({
        id: 'above_daily_target',
        tone: 'gentle',
        title: 'Above your personal daily goal',
        body: `Today's accumulated app foreground time is ${formatMinutes(todayMin)}, past your ${formatMinutes(targetMin)} target. Consider picking one short offline reset (a walk, water, or 3-minute breath) rather than trying to be strict overnight.`,
        evidence: `${formatMinutes(todayMin)} vs ${formatMinutes(targetMin)} daily goal.`,
        actionLabel: 'Adjust Goals',
        actionTarget: 'goals',
      });
    } else if (avg7DayMs && avg7DayMs > 0 && trendDeltaPct !== null && trendDeltaPct <= -15 && todayMin >= 30) {
      recommendations.push({
        id: 'lighter_than_baseline',
        tone: 'positive',
        title: 'Lighter screen rhythm than your recent average',
        body: `Today's recorded app foreground time is about ${Math.abs(trendDeltaPct)}% below your recent daily average. Notice what helped you stay focused or offline today.`,
        evidence: `${formatDurationMs(todayTotalMs)} today vs ${formatDurationMs(avg7DayMs)} avg.`,
      });
    }

    // 5. Late-night usage + sleep correlation
    const lateNightMs = todaySnapshotDate === today ? snapshot!.todayLateNightMs : 0;
    if (lateNightMs >= 30 * 60000) {
      const sleepNote =
        avgSleepHours7d !== null && avgSleepHours7d < 7
          ? ` Your logged sleep also averaged ${avgSleepHours7d.toFixed(1)}h this week.`
          : '';
      recommendations.push({
        id: 'late_night_wind_down',
        tone: 'gentle',
        title: 'Late-night screen activity noticed',
        body: `You had ${formatDurationMs(lateNightMs)} of foreground app activity between 23:00 and 05:00.${sleepNote} Starting your wind-down window slightly earlier can make tomorrow's focus steadier.`,
        evidence: `${formatDurationMs(lateNightMs)} in 23:00–05:00 local window.`,
        actionLabel: 'Review Wind-Down',
        actionTarget: 'goals',
      });
    }

    // 6. Per-app goal reached
    if (appsOverGoal.length > 0) {
      const top = appsOverGoal[0];
      recommendations.push({
        id: `app_goal_${top.packageName}`,
        tone: 'gentle',
        title: `Personal limit reached on ${top.label}`,
        body: `You reached your self-set ${formatMinutes(top.goalMin)} target for ${top.label} (${formatMinutes(top.usedMin)} used today). LEVEL UP does not block apps automatically—use Android Digital Wellbeing if you want a hard OS-level app timer.`,
        evidence: `${top.label}: ${formatMinutes(top.usedMin)} / ${formatMinutes(top.goalMin)} today.`,
        actionLabel: 'Open Controls',
        actionTarget: 'controls',
      });
    }

    // 7. Honest insufficient history for baseline trend
    if (daysWithUsage < 3) {
      recommendations.push({
        id: 'building_baseline',
        tone: 'info',
        title: 'Building your personal baseline',
        body: `LEVEL UP has ${daysWithUsage} day(s) of real usage history so far. Trend comparisons become genuinely meaningful after at least 3 days of collected readings.`,
        evidence: `${daysWithUsage}/3 days recorded.`,
      });
    }
  }

  // 8. Voluntary Sleep & Recovery insights (work even WITHOUT Usage Access!)
  if (sleepLogs.length >= 2 && avgSleepHours7d !== null && avgSleepHours7d < 6.5) {
    recommendations.push({
      id: 'sleep_recovery_gentle',
      tone: 'gentle',
      title: 'Sleep logs point to lighter rest',
      body: `Across your ${sleepLogs.length} recent sleep entries, rest averaged ${avgSleepHours7d.toFixed(1)} hrs. Protecting an earlier wind-down tonight supports memory, mood, and workouts.`,
      evidence: `${sleepLogs.length} sleep log(s), avg ${avgSleepHours7d.toFixed(1)} hrs.`,
      actionLabel: 'Open Sleep & Health',
      actionTarget: 'health',
    });
  } else if (sleepLogs.length === 0) {
    recommendations.push({
      id: 'log_sleep_prompt',
      tone: 'info',
      title: 'Add a quick sleep check-in to unlock recovery patterns',
      body: 'Logging sleep hours voluntarily lets LEVEL UP compare rest with your study, workouts, and evening screen habits—without needing extra permissions.',
      evidence: '0 sleep entries logged in the last 7 days.',
      actionLabel: 'Log Sleep',
      actionTarget: 'health',
    });
  }

  // 9. Personal growth & calm highlight
  if (meds7.length >= 2 || focus7.length >= 2 || readingMinutes7d >= 30) {
    const parts: string[] = [];
    if (meds7.length > 0) parts.push(`${meds7.length} calm session(s)`);
    if (focus7.length > 0) parts.push(`${focus7.length} focus block(s)`);
    if (readingMinutes7d > 0) parts.push(`${readingMinutes7d} min reading`);
    recommendations.push({
      id: 'growth_positive_summary',
      tone: 'positive',
      title: 'Consistent personal-growth momentum',
      body: `Over the last 7 days you logged ${parts.join(', ')}. Small repeated habits protect mental clarity far better than occasional big pushes.`,
      evidence: 'Derived purely from your saved LEVEL UP logs.',
      actionLabel: 'Open Discipline',
      actionTarget: 'discipline',
    });
  }

  const weeklySummaryParts: string[] = [];
  if (avg7DayMs !== null) {
    weeklySummaryParts.push(`avg ${formatDurationMs(avg7DayMs)}/day app foreground`);
  }
  if (avgSleepHours7d !== null) {
    weeklySummaryParts.push(`${avgSleepHours7d.toFixed(1)}h avg sleep`);
  }
  if (studyMinutes7d > 0) {
    weeklySummaryParts.push(`${(studyMinutes7d / 60).toFixed(1)}h study`);
  }
  if (focusMinutes7d > 0) {
    weeklySummaryParts.push(`${focusMinutes7d}m focus`);
  }

  return {
    hasUsageData: hasCurrentUsage && daysWithUsage > 0,
    daysWithUsage,
    todayTotalMs,
    yesterdayTotalMs,
    avg7DayMs,
    trendDeltaPct,
    todayLateNightMs: todaySnapshotDate === today ? snapshot!.todayLateNightMs : 0,
    todayLaunchCount: todaySnapshotDate === today ? snapshot!.todayLaunchCount : 0,
    todaySwitchCount: todaySnapshotDate === today ? snapshot!.todaySwitchCount : 0,
    launchCountAvailable: snapshot?.launchCountSource === 'events',
    dataSource: snapshot ? snapshot.dataSource : 'none',
    categoryBreakdown,
    unclassifiedCount,
    unclassifiedSharePct,
    appsOverGoal,
    avgSleepHours7d,
    sleepLogDays7d: sleepLogs.length,
    avgWaterGlasses7d,
    meditationSessions7d: meds7.length,
    meditationMinutes7d,
    journalEntries7d,
    socialLogs7d,
    focusSessions7d: focus7.length,
    focusMinutes7d,
    studyMinutes7d,
    readingMinutes7d,
    recommendations,
    weeklySummaryLine:
      weeklySummaryParts.length > 0
        ? weeklySummaryParts.join(' · ')
        : 'Not enough logged activity yet for a weekly wellbeing snapshot.',
  };
}

/**
 * Generates concise, data-grounded Wellbeing notification candidates.
 * Respects existing quiet hours & global caps inside src/lib/notifications.ts.
 * Never fabricates usage numbers and stays silent if there is no real signal.
 */
export function buildWellbeingNotificationCandidates(
  state: LevelUpState,
  now: Date,
  weekKey: string,
  preferredTimeReached: boolean
): Omit<NotificationRecord, 'id' | 'read' | 'dismissed'>[] {
  const analysis = analyzeWellbeing(state, now);
  const nowIso = now.toISOString();
  const today = toLocalDateKey(now) || todayISO();
  const out: Omit<NotificationRecord, 'id' | 'read' | 'dismissed'>[] = [];
  const wb = state.wellbeing;

  const actions: NotificationActionDescriptor[] = [
    { id: 'act_wb', label: 'Open Wellbeing', type: 'open_wellbeing' },
    { id: 'act_dis', label: 'Dismiss', type: 'dismiss' },
  ];

  // 1. Evening wind-down routine nudge (respects user-configured window)
  const windDown = wb?.eveningWindDownStart || '22:00';
  const [wh, wm] = windDown.split(':').map(Number);
  const nowMins = now.getHours() * 60 + now.getMinutes();
  const windMins = Number.isFinite(wh) && Number.isFinite(wm) ? wh * 60 + wm : 22 * 60;
  if (
    wb?.trackingEnabled &&
    analysis.hasUsageData &&
    nowMins >= windMins &&
    nowMins <= windMins + 90
  ) {
    out.push({
      dedupeKey: `wellbeing_winddown_${today}`,
      category: 'wellbeing',
      kind: 'reminder',
      priority: 'low',
      title: 'Evening Wind-Down Window',
      body: `You recorded ${formatDurationMs(analysis.todayTotalMs)} of app foreground time today. Wrapping up bright screens helps tomorrow start clearer.`,
      privacySafeBody: 'Your evening wellbeing routine window has started.',
      createdAt: nowIso,
      linkedType: 'report',
      sourceDataSummary: `Wind-down ${windDown}, ${formatDurationMs(analysis.todayTotalMs)} foreground`,
      actions,
    });
  }

  // 2. Meaningful screen-time trend change (only when >= 3 days real baseline exists)
  if (
    analysis.hasUsageData &&
    analysis.daysWithUsage >= 3 &&
    analysis.avg7DayMs &&
    analysis.trendDeltaPct !== null &&
    Math.abs(analysis.trendDeltaPct) >= 25 &&
    preferredTimeReached
  ) {
    const up = analysis.trendDeltaPct > 0;
    out.push({
      dedupeKey: `wellbeing_trend_${up ? 'up' : 'down'}_${today}`,
      category: 'wellbeing',
      kind: 'observation',
      priority: 'low',
      title: up ? 'Higher Screen Rhythm Today' : 'Lighter Screen Rhythm Today',
      body: up
        ? `Today's accumulated app foreground time is ${formatDurationMs(analysis.todayTotalMs)} (${analysis.trendDeltaPct}% above your recent average). A short offline pause could feel refreshing.`
        : `Today's accumulated app foreground time is ${formatDurationMs(analysis.todayTotalMs)} (${Math.abs(analysis.trendDeltaPct)}% below your recent average). Nice steady pace.`,
      privacySafeBody: 'A wellbeing trend update is ready to review.',
      createdAt: nowIso,
      linkedType: 'report',
      sourceDataSummary: `${formatDurationMs(analysis.todayTotalMs)} vs ${formatDurationMs(analysis.avg7DayMs)} avg`,
      actions,
    });
  }

  // 3. Weekly personal wellbeing summary (strictly grounded in real data)
  if (now.getDay() === 0 && preferredTimeReached && (analysis.hasUsageData || analysis.sleepLogDays7d >= 2 || analysis.meditationSessions7d >= 1)) {
    out.push({
      dedupeKey: `wellbeing_weekly_${weekKey}`,
      category: 'wellbeing',
      kind: 'observation',
      priority: 'low',
      title: 'Weekly Wellbeing Summary',
      body: `This week: ${analysis.weeklySummaryLine}. Open Wellbeing to review patterns and adjust next week's targets.`,
      privacySafeBody: 'Your weekly wellbeing reflection is ready.',
      createdAt: nowIso,
      linkedType: 'report',
      sourceDataSummary: analysis.weeklySummaryLine,
      actions,
    });
  }

  // 4. Positive personal growth progress (no screen-time permission needed)
  if (analysis.meditationSessions7d >= 3 || analysis.focusSessions7d >= 4) {
    out.push({
      dedupeKey: `wellbeing_growth_${weekKey}`,
      category: 'wellbeing',
      kind: 'achievement',
      priority: 'low',
      title: 'Steady Personal Growth',
      body: `You completed ${analysis.meditationSessions7d} calm session(s) and ${analysis.focusSessions7d} focus block(s) in the last 7 days.`,
      privacySafeBody: 'You hit a gentle wellbeing consistency milestone.',
      createdAt: nowIso,
      linkedType: 'report',
      actions,
    });
  }

  return out;
}

/**
 * Generates a concise, privacy-safe summary for AI context ONLY when the user
 * has explicitly enabled `state.wellbeing.aiShareUsageData === true`.
 */
export function buildConsentGatedUsageContextLine(state: LevelUpState): string | null {
  if (state.wellbeing?.aiShareUsageData !== true) return null;
  const analysis = analyzeWellbeing(state);
  if (!analysis.hasUsageData) {
    return 'Digital Wellbeing (user consented): No real Android usage data collected yet.';
  }
  const topCats = analysis.categoryBreakdown
    .filter((c) => c.todayMs > 0)
    .slice(0, 3)
    .map((c) => `${c.label} ${c.sharePct}%`)
    .join(', ');
  return [
    `Digital Wellbeing (user consented, accumulated app foreground — NOT exact screen-on time): today ${formatDurationMs(analysis.todayTotalMs)}`,
    analysis.avg7DayMs ? `vs ${formatDurationMs(analysis.avg7DayMs)} 7d avg` : null,
    analysis.todayLateNightMs > 0 ? `, late-night (23:00-05:00) ${formatDurationMs(analysis.todayLateNightMs)}` : null,
    topCats ? `, user-labelled mix: ${topCats}` : null,
    '.',
  ]
    .filter(Boolean)
    .join(' ');
}
