import React, { useMemo, useState } from 'react';
import { Award, Calendar, Flame, Trophy } from 'lucide-react';
import { CATEGORY_META, type LevelUpState, type TaskCategory } from '../types/levelup';
import { computeProgressMetrics, getISOWeekKey, getMonthKey } from '../lib/storage';
import { computeStreakAnalytics, STREAK_MILESTONES } from '../lib/streak';

interface StatisticsViewProps {
  state: LevelUpState;
}

export const StatisticsView: React.FC<StatisticsViewProps> = ({ state }) => {
  const [period, setPeriod] = useState<'daily' | 'weekly' | 'monthly'>('weekly');
  const unitMeters = state.settings.distanceUnit === 'mi' ? 1609.344 : 1000;
  const weightMult = state.settings.weightUnit === 'lb' ? 2.20462 : 1;

  const progress = computeProgressMetrics(state);
  const streak = useMemo(() => computeStreakAnalytics(state), [state]);

  const stats = useMemo(() => {
    const now = new Date();
    const todayStr = progress.today;
    const cutoff = new Date();
    cutoff.setDate(now.getDate() - (period === 'daily' ? 0 : period === 'weekly' ? 6 : 29));
    cutoff.setHours(0, 0, 0, 0);

    const inRange = (isoDate: string) => {
      if (period === 'daily') return isoDate.slice(0, 10) === todayStr;
      return new Date(`${isoDate.slice(0, 10)}T00:00:00`).getTime() >= cutoff.getTime();
    };

    const tasks = state.tasks.filter((t) => inRange(t.scheduledDate));
    const doneTasks = tasks.filter((t) => t.status === 'completed');
    const completionPct = tasks.length === 0 ? 0 : Math.round((doneTasks.length / tasks.length) * 100);

    const runs = state.runs.filter((r) => inRange(r.createdAt));
    const runDist = runs.reduce((s, r) => s + r.distanceM, 0) / unitMeters;
    const jogCount = runs.filter((r) => r.runType === 'easy' || r.runType === 'endurance' || r.runType === 'tempo').length;
    const sprintCount = runs.filter((r) => r.runType === 'sprint' || r.runType === 'interval').length;

    const gym = state.gymSessions.filter((g) => inRange(g.createdAt));
    const gymVolume = gym.reduce((s, g) => s + g.totalVolumeKg, 0) * weightMult;

    const studyMin = state.studyRecords.filter((s) => inRange(s.date)).reduce((sum, s) => sum + s.durationMin, 0);
    const readingMin = state.books.reduce((sum, b) => sum + (inRange(b.updatedAt) ? b.totalMinutes : 0), 0);

    const goalScope = period === 'monthly' ? 'monthly' : 'weekly';
    const goalKey = period === 'monthly' ? getMonthKey() : getISOWeekKey();
    const relevantGoals = state.goals.filter((g) => g.scope === goalScope && g.periodKey === goalKey);
    const goalsDone = relevantGoals.filter((g) => g.completed).length;

    const catCounts: Record<string, number> = {};
    for (const t of doneTasks) {
      if (!state.settings.showHealthCategoriesInStats && t.category === 'health_habit') continue;
      catCounts[t.category] = (catCounts[t.category] || 0) + 1;
    }

    const pushups = state.calisthenicsLogs
      .filter((l) => l.exercise === 'pushup' && inRange(l.date))
      .reduce((s, l) => s + l.sets.reduce((a, b) => a + b, 0), 0);
    const pullups = state.calisthenicsLogs
      .filter((l) => l.exercise === 'pullup' && inRange(l.date))
      .reduce((s, l) => s + l.sets.reduce((a, b) => a + b, 0), 0);

    const timeInvestedMin =
      doneTasks.reduce((s, t) => s + (t.targetMinutes || 25), 0) +
      studyMin +
      Math.round(runs.reduce((s, r) => s + r.movingSec, 0) / 60);

    return {
      tasksCount: tasks.length,
      doneCount: doneTasks.length,
      completionPct,
      runDist,
      runCount: runs.length,
      jogCount,
      sprintCount,
      gymCount: gym.length,
      gymVolume,
      studyHours: (studyMin / 60).toFixed(1),
      readingHours: (readingMin / 60).toFixed(1),
      relevantGoals: relevantGoals.length,
      goalsDone,
      catCounts,
      pushups,
      pullups,
      timeInvestedMin,
    };
  }, [state, period, unitMeters, weightMult, progress.today]);

  const catEntries = Object.entries(stats.catCounts).sort((a, b) => b[1] - a[1]);
  const maxCatCount = catEntries.length > 0 ? catEntries[0][1] : 1;

  return (
    <div className="space-y-6 animate-lu-rise">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="font-display text-2xl font-semibold">Statistics & Progress</h2>
          <p className="text-xs text-[var(--muted)]">
            Computed exclusively from real saved records — zero placeholder metrics.
          </p>
        </div>
        <div className="flex gap-1 p-1 rounded-xl bg-[var(--surface)] border border-[var(--border)]">
          {(['daily', 'weekly', 'monthly'] as const).map((p) => (
            <button
              key={p}
              type="button"
              onClick={() => setPeriod(p)}
              className={`min-h-[38px] px-4 rounded-lg text-xs font-medium capitalize cursor-pointer transition-colors ${
                period === p ? 'bg-[var(--accent)] text-white' : 'text-[var(--muted)] hover:text-[var(--fg)]'
              }`}
            >
              {p}
            </button>
          ))}
        </div>
      </div>

      {/* Primary KPI Grid */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-1">
          <div className="text-xs text-[var(--muted)]">Completion</div>
          <div className="font-mono-num text-3xl font-semibold text-[var(--accent-2)]">{stats.completionPct}%</div>
          <div className="text-xs text-[var(--muted)] font-mono-num">{stats.doneCount}/{stats.tasksCount} tasks</div>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-1">
          <div className="text-xs text-[var(--muted)]">Study vs. Reading</div>
          <div className="font-mono-num text-2xl font-semibold text-[var(--fg)]">{stats.studyHours}h / {stats.readingHours}h</div>
          <div className="text-xs text-[var(--muted)]">Academic · Personal</div>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-1">
          <div className="text-xs text-[var(--muted)]">Running Distance</div>
          <div className="font-mono-num text-3xl font-semibold text-[var(--emerald)]">
            {stats.runDist.toFixed(1)}<span className="text-sm font-normal text-[var(--muted)] ml-1">{state.settings.distanceUnit}</span>
          </div>
          <div className="text-xs text-[var(--muted)]">{stats.jogCount} jog · {stats.sprintCount} sprint</div>
        </div>
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-1">
          <div className="text-xs text-[var(--muted)]">Gym & Volume</div>
          <div className="font-mono-num text-2xl font-semibold text-[var(--gold)]">
            {Math.round(stats.gymVolume)}<span className="text-xs font-normal text-[var(--muted)] ml-1">{state.settings.weightUnit}</span>
          </div>
          <div className="text-xs text-[var(--muted)]">{stats.gymCount} sessions · {stats.pushups} push · {stats.pullups} pull</div>
        </div>
      </div>

      {/* Consistency Chart (last 7 days) */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold">7-Day Consistency</h3>
            <span className="text-xs font-mono-num text-[var(--muted)]">
              {progress.activeWeekDays}/7 active · ~{Math.round(stats.timeInvestedMin / 60 * 10) / 10}h invested
            </span>
          </div>
          <div className="grid grid-cols-7 gap-2 items-end h-36 pt-4">
            {progress.weekDays.map((d) => (
              <div key={d.date} className="flex flex-col items-center gap-2 h-full justify-end">
                <span className="text-[10px] font-mono-num text-[var(--muted)]">{d.pct}%</span>
                <div className="w-full max-w-[38px] flex-1 rounded-lg bg-[var(--surface-2)] flex items-end overflow-hidden">
                  <div
                    className="w-full rounded-t-md transition-all duration-300"
                    style={{
                      height: `${d.pct}%`,
                      background: 'linear-gradient(180deg, var(--accent-2), var(--accent))',
                    }}
                  />
                </div>
                <span className="text-xs text-[var(--muted)]">{d.label}</span>
              </div>
            ))}
          </div>
        </div>

        {/* Category Distribution */}
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h3 className="font-display text-base font-semibold">Category Distribution</h3>
            <span className="text-xs text-[var(--muted)] font-mono-num">
              Goals: {stats.goalsDone}/{stats.relevantGoals}
            </span>
          </div>
          {catEntries.length === 0 ? (
            <p className="text-sm text-[var(--muted)] py-8 text-center">
              Complete activities to see your authentic breakdown across study, reading, fitness, and relationships.
            </p>
          ) : (
            <div className="space-y-3">
              {catEntries.map(([catKey, count]) => {
                const meta = CATEGORY_META[catKey as TaskCategory] || CATEGORY_META.general;
                return (
                  <div key={catKey} className="space-y-1">
                    <div className="flex justify-between text-xs">
                      <span className="text-[var(--fg)]">{meta.label}</span>
                      <span className="font-mono-num text-[var(--muted)]">{count}</span>
                    </div>
                    <div className="h-2 rounded-full bg-[var(--surface-2)] overflow-hidden">
                      <div
                        className="h-full rounded-full"
                        style={{ width: `${(count / maxCatCount) * 100}%`, backgroundColor: meta.color }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      {/* Streaks & Milestones */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-4">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold">Streak & Recovery Rhythm</h3>
            <span className="text-[11px] text-[var(--muted)]">
              {streak.todayCompleted
                ? 'Today logged'
                : streak.pendingToday
                  ? 'Pending today'
                  : 'Ready to start'}
            </span>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-4">
            <div className="flex items-center gap-3">
              <Flame className="w-5 h-5 text-[var(--gold)] shrink-0" />
              <div>
                <div className="font-mono-num text-2xl font-semibold">{streak.currentStreak}</div>
                <div className="text-xs text-[var(--muted)]">Current streak</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Trophy className="w-5 h-5 text-[var(--accent)] shrink-0" />
              <div>
                <div className="font-mono-num text-2xl font-semibold">{streak.bestStreak}</div>
                <div className="text-xs text-[var(--muted)]">Best streak</div>
              </div>
            </div>
            <div className="flex items-center gap-3">
              <Calendar className="w-5 h-5 text-[var(--accent-2)] shrink-0" />
              <div>
                <div className="font-mono-num text-2xl font-semibold">{streak.totalSuccessfulDays}</div>
                <div className="text-xs text-[var(--muted)]">Successful days</div>
              </div>
            </div>
          </div>
          <div className="grid grid-cols-2 gap-3 pt-1 text-xs">
            <div className="rounded-xl bg-[var(--surface-2)]/60 px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[var(--muted)]">Weekly (7d)</span>
              <span className="font-mono-num font-medium text-[var(--fg)]">
                {streak.weeklyActiveDays}/7 · {streak.weeklyPct}%
              </span>
            </div>
            <div className="rounded-xl bg-[var(--surface-2)]/60 px-3.5 py-2.5 flex items-center justify-between">
              <span className="text-[var(--muted)]">Monthly (30d)</span>
              <span className="font-mono-num font-medium text-[var(--fg)]">
                {streak.monthlyActiveDays}/30 · {streak.monthlyPct}%
              </span>
            </div>
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between text-[11px] text-[var(--muted)]">
              <span>Milestones</span>
              {streak.nextMilestone && (
                <span className="font-mono-num">Next: {streak.nextMilestone}d</span>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {STREAK_MILESTONES.map((m) => {
                const reached = streak.bestStreak >= m;
                return (
                  <span
                    key={m}
                    className={`px-2 py-1 rounded-md font-mono-num text-[11px] border ${
                      reached
                        ? 'border-[var(--accent)] bg-[var(--accent)]/15 text-[var(--fg)]'
                        : 'border-[var(--border)] bg-[var(--surface-2)]/40 text-[var(--muted)]'
                    }`}
                  >
                    {m}d
                  </span>
                );
              })}
            </div>
          </div>
          <p className="text-xs text-[var(--muted)] leading-relaxed">
            One genuine activity makes a day count — multiple activities still equal one streak day. Intentional rest and returning after a break are always respected without guilt.
          </p>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center gap-2">
            <Award className="w-4 h-4 text-[var(--gold)]" />
            <h3 className="font-display text-base font-semibold">Recognised Achievements</h3>
          </div>
          {state.achievements.length === 0 ? (
            <p className="text-sm text-[var(--muted)]">
              Milestones unlock automatically from real verified activity logs (first 5 km run, 200 push-ups day, 5 study hours, weekly goal, and more).
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)]">
              {[...state.achievements].reverse().slice(0, 6).map((a) => (
                <div key={a.id} className="py-2.5 space-y-0.5">
                  <div className="text-sm font-medium text-[var(--fg)]">{a.title}</div>
                  <div className="text-xs text-[var(--muted)]">{a.message}</div>
                  <div className="text-[11px] text-[var(--accent-2)]">{a.recoveryNote}</div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* 12-Week Calendar Heatmap & Streak History */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold">12-Week Streak Heatmap</h3>
            <span className="text-[11px] text-[var(--muted)] font-mono-num">
              {streak.heatmapDays.filter((d) => d.active).length}/84 days active
            </span>
          </div>
          <div className="grid grid-cols-12 gap-1.5">
            {streak.heatmapDays.map((day) => {
              const opacity = !day.active
                ? 0
                : day.activityCount >= 4
                  ? 1
                  : day.activityCount >= 2
                    ? 0.72
                    : 0.45;
              return (
                <div
                  key={day.date}
                  title={`${day.date}: ${day.active ? `${day.activityCount} qualifying record${day.activityCount === 1 ? '' : 's'} (1 streak day)` : 'No qualifying activity'}`}
                  className={`aspect-square rounded-[4px] border ${
                    day.isToday ? 'border-[var(--accent-2)]' : 'border-[var(--border)]/70'
                  } bg-[var(--surface-2)] overflow-hidden`}
                >
                  {day.active && (
                    <div
                      className="w-full h-full"
                      style={{
                        backgroundColor: 'var(--accent)',
                        opacity,
                      }}
                    />
                  )}
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between text-[10px] text-[var(--muted)]">
            <span>{streak.heatmapDays[0]?.date}</span>
            <div className="flex items-center gap-1.5">
              <span>Quiet</span>
              <span className="w-2.5 h-2.5 rounded-[2px] bg-[var(--surface-2)] border border-[var(--border)]" />
              <span className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: 'var(--accent)', opacity: 0.45 }} />
              <span className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: 'var(--accent)', opacity: 0.72 }} />
              <span className="w-2.5 h-2.5 rounded-[2px]" style={{ backgroundColor: 'var(--accent)', opacity: 1 }} />
              <span>Full day</span>
            </div>
            <span>Today</span>
          </div>
        </div>

        <div className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-5 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="font-display text-base font-semibold">Streak History</h3>
            <span className="text-[11px] text-[var(--muted)] font-mono-num">
              Longest: {streak.calculatedBestStreak}d
            </span>
          </div>
          {streak.history.length === 0 ? (
            <p className="text-sm text-[var(--muted)] py-6 text-center">
              Your consecutive-day runs will appear here once you complete or log a genuine activity.
            </p>
          ) : (
            <div className="divide-y divide-[var(--border)] max-h-56 overflow-y-auto">
              {streak.history.slice(0, 10).map((span) => (
                <div key={`${span.startDate}_${span.endDate}`} className="py-2.5 flex items-center justify-between text-xs gap-3">
                  <div className="space-y-0.5">
                    <div className="font-mono-num text-[var(--fg)]">
                      {span.startDate === span.endDate ? span.startDate : `${span.startDate} → ${span.endDate}`}
                    </div>
                    {span.isCurrent && (
                      <div className="text-[10px] text-[var(--accent-2)]">Current active streak</div>
                    )}
                  </div>
                  <span className="font-mono-num text-sm font-semibold text-[var(--fg)] shrink-0">
                    {span.length} {span.length === 1 ? 'day' : 'days'}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
