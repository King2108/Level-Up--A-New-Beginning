import type { LevelUpState } from '../types/levelup';
import { addDaysToKey, computeStreakAnalytics, toLocalDateKey } from './streak';
import { todayISO } from './storage';
import { getWeekdayKeyForDate, isPlanDayCompletedOnDate, WEEKDAY_META } from './workoutPlans';
import { buildConsentGatedUsageContextLine, analyzeWellbeing } from './wellbeingIntelligence';
import {
  detectScheduleConflicts,
  sanitizeUntrustedText,
  validateRunRecordIntegrity,
} from './intelligenceVerify';
import { formatPersonalMemoryContext } from './personalMemory';

/**
 * Builds a concise, honest, strictly permission-gated personal-development context snapshot
 * from the user's actual recorded LevelUpState.
 *
 * SECURITY BOUNDARY:
 * - Independently enforces aiShareSchedule, aiShareFitness, aiShareStudy, aiShareReading,
 *   aiShareDiscipline, and aiShareWellbeing (plus separate wellbeing.aiShareUsageData).
 * - Disabled categories contribute ZERO personal records through any direct or inferred path.
 * - Sanitizes all user-authored titles/names before inserting into prompts.
 * - NEVER reads or includes Secret Chamber or Urge Control data (stored outside LevelUpState).
 * - NEVER fabricates or extrapolates missing records.
 */
export function buildPersonalDevelopmentContext(
  state: LevelUpState,
  options: { compact?: boolean; target?: 'local' | 'online' } = {}
): string {
  const compact = Boolean(options.compact);
  const minimizeOnline = options.target === 'online';
  const today = todayISO();
  const sevenDaysAgo = addDaysToKey(today, -6);
  const fourteenDaysAgo = addDaysToKey(today, -13);
  const prevSevenEnd = addDaysToKey(today, -7);

  const shareSchedule = state.settings?.aiShareSchedule === true;
  const shareFitness = state.settings?.aiShareFitness === true;
  const shareStudy = state.settings?.aiShareStudy === true;
  const shareReading = state.settings?.aiShareReading === true;
  const shareDiscipline = state.settings?.aiShareDiscipline === true;
  const shareWellbeing = state.settings?.aiShareWellbeing === true;

  const sections: string[] = [];

  // Discipline summary (strictly gated by aiShareDiscipline)
  let streakCache: ReturnType<typeof computeStreakAnalytics> | null = null;
  if (shareDiscipline) {
    try {
      streakCache = computeStreakAnalytics(state);
      const discParts: string[] = [
        `Consistency: current streak ${streakCache.currentStreak} day(s), best ${streakCache.bestStreak} day(s), active ${streakCache.weeklyActiveDays}/7 days this week, today ${streakCache.todayCompleted ? 'qualified' : 'not yet qualified'}.`,
      ];
      const disc = state.discipline;
      if (!compact && disc) {
        const recentFocus = (disc.focusSessions || []).filter((f) => {
          const d = toLocalDateKey(f.startedAt);
          return d && d >= sevenDaysAgo && d <= today;
        });
        if (recentFocus.length > 0) {
          const focusMin = recentFocus.reduce((s, f) => s + (f.actualMinutes || 0), 0);
          discParts.push(`Focus sessions (last 7d): ${recentFocus.length} (${focusMin} min total).`);
        }
        const recentRoutines = (disc.routineLogs || []).filter((r) => {
          const d = toLocalDateKey(r.date);
          return d && d >= sevenDaysAgo && d <= today;
        });
        if (recentRoutines.length > 0) {
          discParts.push(`Morning routines logged (last 7d): ${recentRoutines.length}.`);
        }
      }
      sections.push(`[VERIFIED] Discipline: ${discParts.join(' ')}`);
    } catch {
      // ignore
    }
  }

  // Schedule & Goals (strictly gated by aiShareSchedule — tasks & goals only)
  if (shareSchedule) {
    const todayTasks = state.tasks.filter((t) => toLocalDateKey(t.scheduledDate) === today);
    const completed = todayTasks.filter((t) => t.status === 'completed');
    const pending = todayTasks.filter((t) => t.status !== 'completed');
    const overdue = state.tasks.filter((t) => {
      const d = toLocalDateKey(t.scheduledDate);
      return Boolean(d && d < today && t.status !== 'completed');
    });
    const conflicts = detectScheduleConflicts(state.tasks);
    const weeklyGoals = state.goals.filter((g) => g.scope === 'weekly' && !g.completed);
    const monthlyGoals = state.goals.filter((g) => g.scope === 'monthly' && !g.completed);

    const lines: string[] = [
      `Today tasks: ${completed.length}/${todayTasks.length} completed.`,
    ];
    if (overdue.length > 0) {
      lines.push(`Overdue unfinished tasks: ${overdue.length}.`);
    }
    if (conflicts.length > 0) {
      const first = conflicts[0];
      lines.push(
        minimizeOnline
          ? `Schedule overlaps detected: ${conflicts.length} (e.g. on ${first.date}, ${first.overlapMinutes} min).`
          : `Schedule overlaps detected: ${conflicts.length} (e.g. "${first.taskATitle}" & "${first.taskBTitle}" on ${first.date}, ${first.overlapMinutes} min).`
      );
    }
    if (!compact && !minimizeOnline && completed.length > 0) {
      lines.push(
        `Already done today (do not re-suggest): ${completed
          .slice(0, 5)
          .map((t) => sanitizeUntrustedText(t.title, 60))
          .filter(Boolean)
          .join(', ')}.`
      );
    }
    if (!compact && !minimizeOnline && pending.length > 0) {
      lines.push(
        `Pending today: ${pending
          .slice(0, 5)
          .map((t) => sanitizeUntrustedText(t.title, 60))
          .filter(Boolean)
          .join(', ')}.`
      );
    }
    if (weeklyGoals.length > 0 || monthlyGoals.length > 0) {
      lines.push(
        `Active goals: ${weeklyGoals.length} weekly, ${monthlyGoals.length} monthly${
          !compact && !minimizeOnline && weeklyGoals.length > 0
            ? ` (e.g. ${weeklyGoals
                .slice(0, 3)
                .map((g) => sanitizeUntrustedText(g.title, 60))
                .filter(Boolean)
                .join(', ')})`
            : ''
        }.`
      );
    }
    sections.push(`[VERIFIED] Schedule & Goals: ${lines.join(' ')}`);
  }

  // Physical Development (strictly gated by aiShareFitness — zero sleep/water/wellbeing records)
  if (shareFitness) {
    const validRuns = state.runs.filter((r) => validateRunRecordIntegrity(r).valid);
    const invalidRunCount = state.runs.length - validRuns.length;

    const runs7 = validRuns.filter((r) => {
      const d = toLocalDateKey(r.createdAt);
      return d && d >= sevenDaysAgo && d <= today;
    });
    const runsPrev7 = validRuns.filter((r) => {
      const d = toLocalDateKey(r.createdAt);
      return d && d >= fourteenDaysAgo && d <= prevSevenEnd;
    });
    const gym7 = state.gymSessions.filter((g) => {
      const d = toLocalDateKey(g.createdAt);
      return d && d >= sevenDaysAgo && d <= today;
    });
    const cali7 = state.calisthenicsLogs.filter((c) => {
      const d = toLocalDateKey(c.date || c.createdAt);
      const totalReps = Array.isArray(c.sets) ? c.sets.reduce((s, v) => s + (v || 0), 0) : 0;
      return d && d >= sevenDaysAgo && d <= today && totalReps > 0;
    });

    const km7 = runs7.reduce((s, r) => s + (r.distanceM || 0), 0) / 1000;
    const kmTotal = validRuns.reduce((s, r) => s + (r.distanceM || 0), 0) / 1000;
    const fitParts: string[] = [];
    if (state.runs.length === 0 && state.gymSessions.length === 0 && state.calisthenicsLogs.length === 0) {
      fitParts.push('No workouts recorded yet.');
    } else {
      fitParts.push(
        `Runs: ${runs7.length} (${km7.toFixed(1)} km) in last 7d vs ${runsPrev7.length} prior 7d; ${validRuns.length} valid total (${kmTotal.toFixed(1)} km).`
      );
      if (invalidRunCount > 0) {
        fitParts.push(`Excluded ${invalidRunCount} run record(s) with inconsistent GPS/pace telemetry.`);
      }
      fitParts.push(`Gym: ${gym7.length} session(s) in last 7d (${state.gymSessions.length} total).`);
      if (cali7.length > 0) {
        fitParts.push(`Calisthenics: ${cali7.length} session(s) in last 7d.`);
      }
    }

    // Compact non-sensitive Wake-Up Mission summary (counts only, no notes)
    const recentWakeUps = (state.wakeUpHistory || []).filter((h) => {
      const d = toLocalDateKey(h.completedAt || h.triggeredAt);
      return d && d >= sevenDaysAgo && d <= today;
    });
    if (recentWakeUps.length > 0) {
      const done = recentWakeUps.filter((h) => h.outcome === 'mission_completed').length;
      const backup = recentWakeUps.filter((h) => h.outcome === 'backup_completed').length;
      const emergency = recentWakeUps.filter((h) => h.outcome === 'emergency_dismissal').length;
      fitParts.push(
        `Wake-Up Missions (last 7d): ${done} completed, ${backup} backup, ${emergency} emergency dismissal(s).`
      );
    }

    if (state.weeklyWorkoutPlan) {
      const plan = state.weeklyWorkoutPlan;
      const todayKey = getWeekdayKeyForDate(today);
      const todayPlan = plan.days[todayKey];
      if (todayPlan) {
        const doneInfo = isPlanDayCompletedOnDate(today, state.gymSessions, state.tasks, todayPlan);
        const safePlanName = sanitizeUntrustedText(plan.name, 60);
        const safeLabel = sanitizeUntrustedText(todayPlan.label, 60);
        const exSummary =
          !compact && !minimizeOnline && !todayPlan.isRestDay && todayPlan.exercises.length > 0
            ? ` (${todayPlan.exercises
                .slice(0, 5)
                .map((e) => sanitizeUntrustedText(e.name, 40))
                .filter(Boolean)
                .join(', ')})`
            : '';
        fitParts.push(
          `[PLANNED] Weekly workout plan "${safePlanName}" — Today (${WEEKDAY_META[todayKey].label}): ${
            todayPlan.isRestDay ? 'Rest & Recovery' : `${safeLabel}${exSummary}`
          } [${doneInfo.completed ? 'VERIFIED Completed today' : 'Scheduled / Pending'}].`
        );
      }
    }
    sections.push(`[VERIFIED] Physical: ${fitParts.join(' ')}`);
  }

  // Academic Study — strictly gated by aiShareStudy (no books/reading leaked here)
  if (shareStudy) {
    const study7 = state.studyRecords.filter((r) => {
      const d = toLocalDateKey(r.date || r.createdAt);
      return d && d >= sevenDaysAgo && d <= today;
    });
    const studyPrev7 = state.studyRecords.filter((r) => {
      const d = toLocalDateKey(r.date || r.createdAt);
      return d && d >= fourteenDaysAgo && d <= prevSevenEnd;
    });
    const hrs7 = study7.reduce((s, r) => s + (r.durationMin || 0), 0) / 60;
    const hrsPrev7 = studyPrev7.reduce((s, r) => s + (r.durationMin || 0), 0) / 60;
    const hrsTotal = state.studyRecords.reduce((s, r) => s + (r.durationMin || 0), 0) / 60;

    const trendNote =
      hrs7 > 0 || hrsPrev7 > 0
        ? hrs7 > hrsPrev7 + 0.5
          ? 'trending up'
          : hrs7 + 0.5 < hrsPrev7
          ? 'dipping vs prior week'
          : 'steady'
        : '';

    const gateCompleted = state.gateTopics.filter((t) => t.status === 'mastered' || t.status === 'revised').length;
    const acadParts: string[] = [
      `BTech study: ${hrs7.toFixed(1)} h last 7d (${hrsTotal.toFixed(1)} h total)${trendNote ? `, ${trendNote}` : ''}.`,
    ];
    if (state.gateTopics.length > 0 || state.gateMocks.length > 0) {
      acadParts.push(
        `GATE prep: ${gateCompleted}/${state.gateTopics.length} topics revised/mastered, ${state.gateMocks.length} mock(s).`
      );
    }
    sections.push(`[VERIFIED] Academic: ${acadParts.join(' ')}`);
  }

  // Personal Reading — strictly gated by aiShareReading (independent from aiShareStudy)
  if (shareReading) {
    const readingBooks = state.books.filter((b) => !b.finished && (b.currentPage > 0 || b.chaptersCompleted > 0)).length;
    const finishedBooks = state.books.filter((b) => b.finished).length;
    sections.push(
      state.books.length > 0
        ? `[VERIFIED] Reading: ${readingBooks} active, ${finishedBooks} finished (${state.books.length} total).`
        : '[VERIFIED] Reading: 0 books logged yet.'
    );
  }

  // Wellbeing (sleep, water, meditation, reflection count — NEVER text!) — strictly gated by aiShareWellbeing
  if (shareWellbeing) {
    const todayHabit = state.habits?.[today];
    const recentHabits = Object.values(state.habits || {}).filter((h) => {
      const d = toLocalDateKey(h.date);
      return d && d >= sevenDaysAgo && d <= today;
    });
    const sleepVals = recentHabits
      .map((h) => (typeof h.sleepHours === 'number' && h.sleepHours > 0 ? h.sleepHours : 0))
      .filter((v) => v > 0);
    const waterVals = recentHabits
      .map((h) => (typeof h.waterGlasses === 'number' && h.waterGlasses > 0 ? h.waterGlasses : 0))
      .filter((v) => v > 0);
    const avgSleep7d = sleepVals.length > 0 ? (sleepVals.reduce((a, b) => a + b, 0) / sleepVals.length).toFixed(1) : null;
    const avgWater7d = waterVals.length > 0 ? (waterVals.reduce((a, b) => a + b, 0) / waterVals.length).toFixed(1) : null;
    const recentMed = (state.meditations || []).filter((m) => {
      const d = toLocalDateKey(m.createdAt);
      return d && d >= sevenDaysAgo && d <= today;
    }).length;
    const j7 = (state.journals || []).filter((j) => {
      const d = toLocalDateKey(j.date || j.createdAt);
      return d && d >= sevenDaysAgo && d <= today;
    }).length;

    const wbParts: string[] = [];
    if (todayHabit?.sleepHours && todayHabit.sleepHours > 0) {
      wbParts.push(`today sleep ${todayHabit.sleepHours}h`);
    }
    if (avgSleep7d) {
      wbParts.push(`avg sleep ${avgSleep7d}h (${sleepVals.length} log(s) in 7d)`);
    }
    if (avgWater7d) {
      wbParts.push(`avg water ${avgWater7d} glasses/day`);
    }
    wbParts.push(`${recentMed} calm/meditation session(s) in 7d`);
    if (j7 > 0) {
      wbParts.push(`${j7} reflection entry/entries in 7d (journal text excluded for privacy)`);
    }
    sections.push(`[VERIFIED] Wellbeing: ${wbParts.join(', ')}.`);
  }

  // Digital Wellbeing — STRICTLY gated by separate explicit consent (OFF by default)
  const usageLine = buildConsentGatedUsageContextLine(state);
  if (usageLine) {
    sections.push(`[VERIFIED] ${usageLine}`);
  }

  // Structured Personal Memory (user-controlled; explicit corrections take priority)
  const memoryLine = formatPersonalMemoryContext(state.personalMemory, {
    compact,
    todayKey: today,
  });
  if (memoryLine) {
    sections.push(memoryLine);
  }

  // Cross-Pillar Connections (strictly requires BOTH categories involved to be explicitly enabled!)
  if (!compact) {
    const crossLinks: string[] = [];
    const wb = shareWellbeing || state.wellbeing?.aiShareUsageData === true ? analyzeWellbeing(state) : null;
    const hasLightSleep = Boolean(
      shareWellbeing &&
        wb &&
        wb.sleepLogDays7d >= 2 &&
        wb.avgSleepHours7d !== null &&
        wb.avgSleepHours7d < 6.5
    );
    if (hasLightSleep && shareFitness && wb) {
      crossLinks.push(
        `Average sleep is ${wb.avgSleepHours7d!.toFixed(1)}h across ${wb.sleepLogDays7d} recent logs — consider moderate training intensity and earlier wind-down.`
      );
    }
    if (hasLightSleep && shareStudy) {
      crossLinks.push(
        'Light recent sleep can reduce study retention; shorter focused blocks with breaks may help.'
      );
    }
    if (shareSchedule && shareFitness) {
      const conflicts = detectScheduleConflicts(state.tasks);
      if (conflicts.length > 0 && state.weeklyWorkoutPlan) {
        crossLinks.push(
          `${conflicts.length} schedule overlap(s) exist — protect a realistic window for planned training rather than stacking sessions.`
        );
      }
    }
    if (
      shareWellbeing &&
      state.wellbeing?.aiShareUsageData === true &&
      wb &&
      wb.todayLateNightMs >= 30 * 60_000 &&
      hasLightSleep
    ) {
      crossLinks.push(
        'Late-night screen activity coincides with lighter logged sleep this week.'
      );
    }
    if (crossLinks.length > 0) {
      sections.push(`[INFERRED] Cross-pillar notes: ${crossLinks.join(' ')}`);
    }
  }

  // Five-Pillar Personal Development Synthesis (each pillar strictly gated by its own permission!)
  if (!compact) {
    const pillars: string[] = [];
    const todayHabit = shareWellbeing ? state.habits?.[today] : undefined;

    if (shareFitness) {
      const runsCount = state.runs.filter((r) => {
        const d = toLocalDateKey(r.createdAt);
        return d && d >= sevenDaysAgo && d <= today;
      }).length;
      const gymCount = state.gymSessions.filter((g) => {
        const d = toLocalDateKey(g.createdAt);
        return d && d >= sevenDaysAgo && d <= today;
      }).length;
      const sleepTag =
        shareWellbeing && todayHabit && typeof todayHabit.sleepHours === 'number' && todayHabit.sleepHours > 0
          ? `, sleep ${todayHabit.sleepHours}h [User-provided]`
          : '';
      pillars.push(`Physical [Verified]: ${runsCount} run(s), ${gymCount} gym session(s) in 7d${sleepTag}.`);
    }

    if (shareWellbeing) {
      const recentMed = (state.meditations || []).filter((m) => {
        const d = toLocalDateKey(m.createdAt);
        return d && d >= sevenDaysAgo && d <= today;
      }).length;
      pillars.push(`Mental [Verified]: ${recentMed} breathing/meditation session(s) in 7d.`);
    }

    if (shareDiscipline && streakCache) {
      pillars.push(
        `Discipline [Verified]: ${streakCache.weeklyActiveDays}/7 active days, streak ${streakCache.currentStreak}d.`
      );
    }

    if (shareWellbeing && (state.journals || []).length > 0) {
      const j7 = state.journals.filter((j) => {
        const d = toLocalDateKey(j.date || j.createdAt);
        return d && d >= sevenDaysAgo && d <= today;
      }).length;
      pillars.push(`Self-awareness [Verified]: ${j7} reflection entry/entries in 7d (journal text excluded for privacy).`);
    }

    if (shareStudy) {
      const s7 = state.studyRecords.filter((r) => {
        const d = toLocalDateKey(r.date || r.createdAt);
        return d && d >= sevenDaysAgo && d <= today;
      });
      const hrs = (s7.reduce((sum, r) => sum + (r.durationMin || 0), 0) / 60).toFixed(1);
      pillars.push(`Intelligence [Verified]: ${hrs}h BTech study in 7d connecting learning, planning & execution.`);
    }

    if (shareFitness && shareWellbeing && todayHabit?.sleepHours && todayHabit.sleepHours < 6) {
      pillars.push(
        `Cross-domain [Inferred]: recent short sleep (${todayHabit.sleepHours}h) can temporarily lower gym power and focus — rest or lighter pacing is smart, never a failure.`
      );
    }

    if (pillars.length > 0) {
      sections.push(`Five-Pillar Overview:\n${pillars.join('\n')}`);
    }
  }

  return sections.join('\n');
}
