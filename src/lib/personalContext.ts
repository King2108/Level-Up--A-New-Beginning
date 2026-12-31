import type { LevelUpState } from '../types/levelup';
import { addDaysToKey, computeStreakAnalytics, toLocalDateKey } from './streak';
import { todayISO } from './storage';
import { getWeekdayKeyForDate, isPlanDayCompletedOnDate, WEEKDAY_META } from './workoutPlans';
import { buildConsentGatedUsageContextLine } from './wellbeingIntelligence';

/**
 * Builds a concise, honest, strictly permission-gated personal-development context snapshot
 * from the user's actual recorded LevelUpState.
 *
 * SECURITY BOUNDARY:
 * - Respects aiShareSchedule, aiShareFitness, aiShareStudy settings strictly.
 * - NEVER reads or includes Secret Chamber or Urge Control data (stored outside LevelUpState).
 * - NEVER fabricates or extrapolates missing records.
 */
export function buildPersonalDevelopmentContext(
  state: LevelUpState,
  options: { compact?: boolean } = {}
): string {
  const compact = Boolean(options.compact);
  const today = todayISO();
  const sevenDaysAgo = addDaysToKey(today, -6);
  const fourteenDaysAgo = addDaysToKey(today, -13);
  const prevSevenEnd = addDaysToKey(today, -7);

  const sections: string[] = [];

  // Always safe: streak summary (no sensitive details)
  try {
    const streak = computeStreakAnalytics(state);
    sections.push(
      `Consistency: current streak ${streak.currentStreak} day(s), best ${streak.bestStreak} day(s), active ${streak.weeklyActiveDays}/7 days this week, today ${streak.todayCompleted ? 'qualified' : 'not yet qualified'}.`
    );
  } catch {
    // ignore
  }

  // Schedule, Goals & Completed Today (if authorised)
  if (state.settings.aiShareSchedule) {
    const todayTasks = state.tasks.filter((t) => toLocalDateKey(t.scheduledDate) === today);
    const completed = todayTasks.filter((t) => t.status === 'completed');
    const pending = todayTasks.filter((t) => t.status !== 'completed');
    const weeklyGoals = state.goals.filter((g) => g.scope === 'weekly' && !g.completed);
    const monthlyGoals = state.goals.filter((g) => g.scope === 'monthly' && !g.completed);

    const lines: string[] = [
      `Today tasks: ${completed.length}/${todayTasks.length} completed.`,
    ];
    if (!compact && completed.length > 0) {
      lines.push(
        `Already done today (do not re-suggest): ${completed
          .slice(0, 5)
          .map((t) => t.title)
          .join(', ')}.`
      );
    }
    if (!compact && pending.length > 0) {
      lines.push(
        `Pending today: ${pending
          .slice(0, 5)
          .map((t) => t.title)
          .join(', ')}.`
      );
    }
    if (weeklyGoals.length > 0 || monthlyGoals.length > 0) {
      lines.push(
        `Active goals: ${weeklyGoals.length} weekly, ${monthlyGoals.length} monthly${
          !compact && weeklyGoals.length > 0
            ? ` (e.g. ${weeklyGoals
                .slice(0, 3)
                .map((g) => g.title)
                .join(', ')})`
            : ''
        }.`
      );
    }
    // Optional non-sensitive Discipline summary (focus sessions & morning routine only)
    const disc = state.discipline;
    if (!compact && disc) {
      const recentFocus = (disc.focusSessions || []).filter((f) => {
        const d = toLocalDateKey(f.startedAt);
        return d && d >= sevenDaysAgo && d <= today;
      });
      if (recentFocus.length > 0) {
        const focusMin = recentFocus.reduce((s, f) => s + (f.actualMinutes || 0), 0);
        lines.push(`Discipline (last 7d): ${recentFocus.length} focus session(s), ${focusMin} min total.`);
      }
      const recentRoutines = (disc.routineLogs || []).filter((r) => {
        const d = toLocalDateKey(r.date);
        return d && d >= sevenDaysAgo && d <= today;
      });
      if (recentRoutines.length > 0) {
        lines.push(`Morning routines logged (last 7d): ${recentRoutines.length}.`);
      }
    }
    sections.push(`Schedule & Goals: ${lines.join(' ')}`);
  }

  // Physical Development (if authorised)
  if (state.settings.aiShareFitness) {
    const runs7 = state.runs.filter((r) => {
      const d = toLocalDateKey(r.createdAt);
      return d && d >= sevenDaysAgo && d <= today;
    });
    const runsPrev7 = state.runs.filter((r) => {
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
    const kmTotal = state.runs.reduce((s, r) => s + (r.distanceM || 0), 0) / 1000;
    const fitParts: string[] = [];
    if (state.runs.length === 0 && state.gymSessions.length === 0 && state.calisthenicsLogs.length === 0) {
      fitParts.push('No workouts recorded yet.');
    } else {
      fitParts.push(
        `Runs: ${runs7.length} (${km7.toFixed(1)} km) in last 7d vs ${runsPrev7.length} prior 7d; ${state.runs.length} total (${kmTotal.toFixed(1)} km).`
      );
      fitParts.push(`Gym: ${gym7.length} session(s) in last 7d (${state.gymSessions.length} total).`);
      if (cali7.length > 0) {
        fitParts.push(`Calisthenics: ${cali7.length} session(s) in last 7d.`);
      }
    }
    if (state.weeklyWorkoutPlan) {
      const plan = state.weeklyWorkoutPlan;
      const todayKey = getWeekdayKeyForDate(today);
      const todayPlan = plan.days[todayKey];
      if (todayPlan) {
        const doneInfo = isPlanDayCompletedOnDate(today, state.gymSessions, state.tasks, todayPlan);
        const exSummary =
          !compact && !todayPlan.isRestDay && todayPlan.exercises.length > 0
            ? ` (${todayPlan.exercises.slice(0, 5).map((e) => e.name).join(', ')})`
            : '';
        fitParts.push(
          `Weekly workout plan "${plan.name}" — Today (${WEEKDAY_META[todayKey].label}): ${
            todayPlan.isRestDay ? 'Rest & Recovery' : `${todayPlan.label}${exSummary}`
          } [${doneInfo.completed ? 'Completed today' : 'Scheduled / Pending'}].`
        );
      }
    }
    sections.push(`Physical: ${fitParts.join(' ')}`);
  }

  // Academic & Reading Development — kept strictly separate! (if authorised)
  if (state.settings.aiShareStudy) {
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
    if (state.books.length > 0) {
      const readingBooks = state.books.filter((b) => !b.finished && (b.currentPage > 0 || b.chaptersCompleted > 0)).length;
      const finishedBooks = state.books.filter((b) => b.finished).length;
      acadParts.push(
        `Recreational reading (separate from academics): ${readingBooks} reading, ${finishedBooks} finished (${state.books.length} total).`
      );
    }
    sections.push(`Academic & Reading: ${acadParts.join(' ')}`);
  }

  // Digital Wellbeing — STRICTLY gated by separate explicit consent (OFF by default)
  const usageLine = buildConsentGatedUsageContextLine(state);
  if (usageLine) {
    sections.push(usageLine);
  }

  return sections.join('\n');
}
