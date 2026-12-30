import React, { useEffect, useState } from 'react';
import { ArrowRight, Flame, Trophy } from 'lucide-react';
import type { LevelUpState } from '../types/levelup';
import { computeProgressMetrics } from '../lib/storage';
import { DailySpark } from './DailySpark';

interface HomeViewProps {
  state: LevelUpState;
  onGoToTasks: () => void;
}

function getTimeGreeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning. Build steady momentum today.';
  if (hour >= 12 && hour < 17) return 'Good afternoon. Protect your focus and energy.';
  if (hour >= 17 && hour < 21) return 'Good evening. Close the day with intention.';
  return 'Late night. Rest deeply when today’s work is done.';
}

export const HomeView: React.FC<HomeViewProps> = ({
  state,
  onGoToTasks,
}) => {
  const [now, setNow] = useState(() => new Date());
  const [quoteOffset, setQuoteOffset] = useState(0);

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

  const metrics = computeProgressMetrics(state, now);
  const greeting = getTimeGreeting(now.getHours());
  const dateLabel = now.toLocaleDateString('en-US', {
    weekday: 'long',
    month: 'long',
    day: 'numeric',
    year: 'numeric',
  });
  const timeLabel = now.toLocaleTimeString('en-US', {
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hour12: true,
  });

  // Home Status Chamber — strictly ZERO tasks, task lists, or task previews displayed.
  return (
    <div className="space-y-3 sm:space-y-4 animate-lu-rise">
      {/* Primary atmospheric Status Chamber hero */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 lg:p-6">
        <img
          src="/src/assets/images/status_chamber_aura_1798493701912.jpg"
          alt=""
          aria-hidden="true"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-30 dark:opacity-55"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[var(--surface)]/95 via-[var(--surface)]/75 to-[var(--surface)]/45"
        />

        <div className="relative z-10 flex flex-col sm:flex-row sm:items-end justify-between gap-3.5 sm:gap-5">
          <div className="space-y-1.5">
            <p className="text-xs sm:text-sm text-[var(--muted)]">{dateLabel}</p>
            <div className="font-mono-num text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight leading-none text-[var(--fg)]">
              {timeLabel}
            </div>
            <p className="text-xs sm:text-sm text-[var(--muted)] max-w-xl">{greeting}</p>
          </div>

          <button
            type="button"
            onClick={onGoToTasks}
            className="w-full sm:w-auto min-h-[42px] sm:min-h-[46px] px-5 sm:px-6 py-2.5 rounded-xl font-display text-sm font-semibold tracking-wide text-white bg-[var(--accent)] hover:opacity-92 active:scale-[0.99] transition-all flex items-center justify-center gap-2 cursor-pointer shrink-0"
          >
            <span>Go to Tasks</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>

        {/* Real Daily Completion Bar */}
        <div className="relative z-10 mt-4 pt-3.5 sm:mt-5 sm:pt-4 border-t border-[var(--border)] space-y-2">
          <div className="flex items-baseline justify-between gap-3">
            <span className="text-xs sm:text-sm font-medium text-[var(--fg)]">Daily Completion</span>
            <span className="font-mono-num text-xl sm:text-2xl font-semibold text-[var(--accent-2)]">
              {metrics.dailyPct}%
            </span>
          </div>
          <div
            role="progressbar"
            aria-valuenow={metrics.dailyPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="w-full h-2.5 rounded-full bg-[var(--surface-2)] overflow-hidden"
          >
            <div
              className="h-full rounded-full transition-all duration-300"
              style={{
                width: `${metrics.dailyPct}%`,
                background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
              }}
            />
          </div>
          <p className="text-[11px] sm:text-xs text-[var(--muted)]">
            {metrics.totalToday === 0
              ? 'No activities logged for today yet — open Tasks when ready.'
              : `${metrics.completedToday} of ${metrics.totalToday} completed today`}
          </p>
        </div>
      </section>

      {/* Compact side-by-side Streaks (equal-sized on mobile & desktop) */}
      <section className="grid grid-cols-2 gap-2.5 sm:gap-3 items-stretch">
        <div className="h-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <span className="block text-[11px] sm:text-xs text-[var(--muted)] truncate">Current Streak</span>
            <div className="font-mono-num text-2xl sm:text-3xl font-semibold leading-tight text-[var(--fg)]">
              {metrics.currentStreak}
              <span className="text-xs sm:text-sm font-normal text-[var(--muted)] ml-1">days</span>
            </div>
            <p className="text-[10px] sm:text-[11px] text-[var(--muted)] leading-snug line-clamp-1">
              {metrics.todayCompleted
                ? 'Today complete — active'
                : metrics.pendingToday
                  ? 'Open until midnight'
                  : 'One step starts today'}
            </p>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[var(--surface-2)] flex items-center justify-center text-[var(--gold)] shrink-0">
            <Flame className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>

        <div className="h-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <span className="block text-[11px] sm:text-xs text-[var(--muted)] truncate">Best Streak</span>
            <div className="font-mono-num text-2xl sm:text-3xl font-semibold leading-tight text-[var(--fg)]">
              {metrics.bestStreak}
              <span className="text-xs sm:text-sm font-normal text-[var(--muted)] ml-1">days</span>
            </div>
            <p className="text-[10px] sm:text-[11px] text-[var(--muted)] leading-snug line-clamp-1">
              {metrics.nextMilestone
                ? `Next: ${metrics.nextMilestone} days`
                : 'All milestones reached'}
            </p>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[var(--surface-2)] flex items-center justify-center text-[var(--accent)] shrink-0">
            <Trophy className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>
      </section>

      {/* Daily Spark elevated above Weekly Consistency for immediate visibility */}
      <DailySpark
        state={state}
        quoteOffset={quoteOffset}
        onCycleQuote={() => setQuoteOffset((o) => o + 1)}
      />

      {/* Compact Weekly Consistency */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 sm:px-4 sm:py-3.5 space-y-2">
        <div className="flex items-center justify-between">
          <span className="text-xs text-[var(--muted)]">Weekly Consistency</span>
          <span className="font-mono-num text-xs sm:text-sm font-medium text-[var(--fg)]">
            {metrics.activeWeekDays}/7 days
          </span>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {metrics.weekDays.map((day) => (
            <div key={day.date} className="flex flex-col items-center gap-1">
              <div
                className="w-full h-5 sm:h-6 rounded-md border border-[var(--border)] overflow-hidden bg-[var(--surface-2)] flex items-end"
                title={`${day.date}: ${day.pct}%`}
              >
                <div
                  className="w-full transition-all duration-300"
                  style={{
                    height: `${day.active ? Math.max(25, day.pct) : 0}%`,
                    background: day.active
                      ? 'linear-gradient(180deg, var(--accent-2), var(--accent))'
                      : 'transparent',
                  }}
                />
              </div>
              <span className="text-[10px] text-[var(--muted)]">{day.label}</span>
            </div>
          ))}
        </div>
      </section>
    </div>
  );
};
