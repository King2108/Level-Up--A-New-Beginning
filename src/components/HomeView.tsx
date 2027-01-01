import React, { useEffect, useMemo, useState } from 'react';
import { AlarmClock, ArrowRight, Flame, ScanLine, Trophy } from 'lucide-react';
import type { LevelUpState, WakeUpAlarm } from '../types/levelup';
import { computeProgressMetrics, todayISO } from '../lib/storage';
import { computeNextAlarmTriggerMs, formatTimeUntilAlarm } from '../lib/wakeupEngine';
import { DailySpark } from './DailySpark';
import statusChamberAura from '../assets/images/status_chamber_aura_1798493701912.jpg';

interface HomeViewProps {
  state: LevelUpState;
  onGoToTasks: () => void;
  onOpenWakeUp?: () => void;
  onOpenScans?: () => void;
}

function getTimeGreeting(hour: number): string {
  if (hour >= 5 && hour < 12) return 'Good morning. Build steady momentum today.';
  if (hour >= 12 && hour < 17) return 'Good afternoon. Protect your focus and energy.';
  if (hour >= 17 && hour < 21) return 'Good evening. Close the day with intention.';
  return 'Late night. Rest deeply when today’s work is done.';
}

const LiveClock: React.FC = React.memo(() => {
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const id = window.setInterval(() => setNow(new Date()), 1000);
    return () => window.clearInterval(id);
  }, []);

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

  return (
    <div className="relative z-10 space-y-1.5">
      <p className="text-xs sm:text-sm text-[var(--muted)]">{dateLabel}</p>
      <div className="font-mono-num text-3xl sm:text-4xl lg:text-5xl font-semibold tracking-tight leading-none text-[var(--fg)]">
        {timeLabel}
      </div>
      <p className="text-xs sm:text-sm text-[var(--muted)] max-w-xl">{greeting}</p>
    </div>
  );
});

LiveClock.displayName = 'LiveClock';

const WakeUpQuickButton: React.FC<{
  wakeUpAlarms: WakeUpAlarm[];
  onOpenWakeUp: () => void;
}> = React.memo(({ wakeUpAlarms, onOpenWakeUp }) => {
  const [nowMs, setNowMs] = useState(() => Date.now());

  useEffect(() => {
    if (!wakeUpAlarms.some((a) => a.enabled)) return;
    const id = window.setInterval(() => setNowMs(Date.now()), 30_000);
    return () => window.clearInterval(id);
  }, [wakeUpAlarms]);

  const { bestMs, bestTime } = useMemo(() => {
    const refDate = new Date(nowMs);
    const alarms = wakeUpAlarms.filter((a) => a.enabled);
    let nextMs: number | null = null;
    let nextTime = '';
    for (const a of alarms) {
      const ms = computeNextAlarmTriggerMs(a, refDate);
      if (ms && (!nextMs || ms < nextMs)) {
        nextMs = ms;
        nextTime = a.time;
      }
    }
    return { bestMs: nextMs, bestTime: nextTime };
  }, [wakeUpAlarms, nowMs]);

  return (
    <button
      type="button"
      onClick={onOpenWakeUp}
      className="min-h-[58px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/50 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
    >
      <div className="flex items-center gap-3 min-w-0">
        <div className="w-10 h-10 rounded-xl bg-[var(--accent-soft)] text-[var(--accent-2)] flex items-center justify-center shrink-0">
          <AlarmClock className="w-5 h-5" />
        </div>
        <div className="min-w-0">
          <div className="text-xs font-semibold text-[var(--fg)]">Wake-Up Missions</div>
          <div className="text-[11px] text-[var(--muted)] truncate">
            {bestMs ? `Next: ${bestTime} (${formatTimeUntilAlarm(bestMs, nowMs)})` : 'Configure morning mission alarms'}
          </div>
        </div>
      </div>
      <ArrowRight className="w-4 h-4 text-[var(--muted)] shrink-0" />
    </button>
  );
});

WakeUpQuickButton.displayName = 'WakeUpQuickButton';

export const HomeView: React.FC<HomeViewProps> = React.memo(({
  state,
  onGoToTasks,
  onOpenWakeUp,
  onOpenScans,
}) => {
  const [quoteOffset, setQuoteOffset] = useState(0);
  const [dayKey, setDayKey] = useState(() => todayISO());

  useEffect(() => {
    const id = window.setInterval(() => {
      const next = todayISO();
      setDayKey((prev) => {
        if (prev === next) return prev;
        setQuoteOffset(0);
        return next;
      });
    }, 30_000);
    return () => window.clearInterval(id);
  }, []);

  const metrics = useMemo(() => computeProgressMetrics(state, new Date()), [state, dayKey]);

  const scanCount = (state.postureScans?.length || 0) + (state.outfitScans?.length || 0);

  // Home Status Chamber — strictly ZERO tasks, task lists, or task previews displayed.
  return (
    <div className="space-y-3 sm:space-y-4 animate-lu-rise">
      {/* Primary atmospheric Status Chamber hero */}
      <section className="relative overflow-hidden rounded-2xl sm:rounded-3xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5 lg:p-6">
        <img
          src={statusChamberAura}
          alt=""
          aria-hidden="true"
          decoding="async"
          referrerPolicy="no-referrer"
          className="pointer-events-none absolute inset-0 w-full h-full object-cover opacity-30 dark:opacity-55"
        />
        <div
          aria-hidden="true"
          className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[var(--surface)]/95 via-[var(--surface)]/75 to-[var(--surface)]/45"
        />

        <LiveClock />

        {/* Real Daily Completion Bar — subtle tappable shortcut to Tasks */}
        <button
          type="button"
          onClick={onGoToTasks}
          aria-label={`Daily Completion ${metrics.dailyPct}%. Open Tasks`}
          className="group relative z-10 mt-3 pt-3 sm:mt-4 sm:pt-3.5 w-full text-left border-t border-[var(--border)] space-y-2 rounded-b-lg focus:outline-none focus-visible:ring-2 focus-visible:ring-[var(--accent)]/60 cursor-pointer transition-opacity active:opacity-80"
        >
          <span className="flex items-baseline justify-between gap-3">
            <span className="text-xs sm:text-sm font-medium text-[var(--fg)] group-hover:text-[var(--accent)] transition-colors">
              Daily Completion
            </span>
            <span className="font-mono-num text-xl sm:text-2xl font-semibold text-[var(--accent-2)]">
              {metrics.dailyPct}%
            </span>
          </span>
          <span
            role="progressbar"
            aria-valuenow={metrics.dailyPct}
            aria-valuemin={0}
            aria-valuemax={100}
            className="block w-full h-2.5 rounded-full bg-[var(--surface-2)] overflow-hidden"
          >
            <span
              className="block h-full rounded-full transition-all duration-300"
              style={{
                width: `${metrics.dailyPct}%`,
                background: 'linear-gradient(90deg, var(--accent), var(--accent-2))',
              }}
            />
          </span>
          <span className="flex flex-wrap items-center justify-between gap-2">
            <span className="block text-[11px] sm:text-xs text-[var(--muted)] min-w-0 leading-snug">
              {metrics.totalToday === 0
                ? 'No activities logged for today yet.'
                : `${metrics.completedToday} of ${metrics.totalToday} completed today`}
            </span>
            <span className="inline-flex items-center gap-1 text-[11px] sm:text-xs font-medium text-[var(--muted)] group-hover:text-[var(--accent)] transition-colors shrink-0">
              <span>Open Tasks</span>
              <ArrowRight className="w-3 h-3 transition-transform group-hover:translate-x-0.5" />
            </span>
          </span>
        </button>
      </section>

      {/* Compact side-by-side Streaks (equal-sized on mobile & desktop) */}
      <section className="grid grid-cols-2 gap-2.5 sm:gap-3 items-stretch">
        <div className="h-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <span className="block text-[11px] sm:text-xs text-[var(--muted)] leading-snug">Current Streak</span>
            <div className="font-mono-num text-2xl sm:text-3xl font-semibold leading-tight text-[var(--fg)]">
              {metrics.currentStreak}
              <span className="text-xs sm:text-sm font-normal text-[var(--muted)] ml-1">
                {metrics.currentStreak === 1 ? 'day' : 'days'}
              </span>
            </div>
            <p className="text-[10.5px] sm:text-[11px] text-[var(--muted)] leading-snug">
              {metrics.todayCompleted
                ? '100% complete — streak active'
                : metrics.totalToday === 0
                  ? 'Plan tasks to begin streak'
                  : metrics.pendingToday
                    ? `${metrics.completedToday}/${metrics.totalToday} tasks (open until midnight)`
                    : `${metrics.completedToday}/${metrics.totalToday} tasks — complete all for streak`}
            </p>
          </div>
          <div className="w-9 h-9 sm:w-10 sm:h-10 rounded-xl bg-[var(--surface-2)] flex items-center justify-center text-[var(--gold)] shrink-0">
            <Flame className="w-4 h-4 sm:w-5 sm:h-5" />
          </div>
        </div>

        <div className="h-full rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 sm:px-4 sm:py-3.5 flex items-center justify-between gap-2">
          <div className="min-w-0 space-y-0.5">
            <span className="block text-[11px] sm:text-xs text-[var(--muted)] leading-snug">Best Streak</span>
            <div className="font-mono-num text-2xl sm:text-3xl font-semibold leading-tight text-[var(--fg)]">
              {metrics.bestStreak}
              <span className="text-xs sm:text-sm font-normal text-[var(--muted)] ml-1">
                {metrics.bestStreak === 1 ? 'day' : 'days'}
              </span>
            </div>
            <p className="text-[10.5px] sm:text-[11px] text-[var(--muted)] leading-snug">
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

      {/* Daily Spark 2.0 elevated above Weekly Consistency for immediate visibility */}
      <DailySpark
        state={state}
        dayKey={dayKey}
        quoteOffset={quoteOffset}
        onPrevQuote={() => setQuoteOffset((o) => o - 1)}
        onCycleQuote={() => setQuoteOffset((o) => o + 1)}
        onResetToday={() => setQuoteOffset(0)}
      />

      {/* Compact Weekly Consistency — never treats rest days, future days, or empty starts as failure */}
      <section className="rounded-2xl border border-[var(--border)] bg-[var(--surface)] px-3.5 py-3 sm:px-4 sm:py-3.5 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs text-[var(--muted)]">Weekly Consistency</span>
          <span className="font-mono-num text-xs sm:text-sm font-medium text-[var(--fg)]">
            {metrics.activeWeekDays === 0 && metrics.restWeekDays === 0 && metrics.recordedWeekDays === 0
              ? 'Fresh start'
              : metrics.activeWeekDays === 0 && metrics.restWeekDays > 0
                ? `${metrics.restWeekDays} rest ${metrics.restWeekDays === 1 ? 'day' : 'days'}`
                : `${metrics.activeWeekDays} active ${metrics.activeWeekDays === 1 ? 'day' : 'days'}${
                    metrics.restWeekDays > 0 ? ` · ${metrics.restWeekDays} rest` : ''
                  }`}
          </span>
        </div>
        <div className="grid grid-cols-7 gap-1.5">
          {metrics.weekDays.map((day) => {
            const title = day.isFuture
              ? `${day.date}: upcoming`
              : day.active
                ? `${day.date}: active (${day.pct}%)`
                : day.isRestDay
                  ? `${day.date}: rest & recovery`
                  : day.hasActivity
                    ? `${day.date}: in progress (${day.pct}%)`
                    : `${day.date}: no activity logged`;
            return (
              <div key={day.date} className="flex flex-col items-center gap-1">
                <div
                  className={`w-full h-5 sm:h-6 rounded-md border overflow-hidden bg-[var(--surface-2)] flex items-end ${
                    day.isToday ? 'border-[var(--accent)]/60' : 'border-[var(--border)]'
                  }`}
                  title={title}
                >
                  <div
                    className="w-full transition-all duration-300"
                    style={{
                      height: day.active
                        ? `${Math.max(30, day.pct)}%`
                        : day.isRestDay
                          ? '38%'
                          : day.hasActivity
                            ? `${Math.max(20, day.pct)}%`
                            : '0%',
                      background: day.active
                        ? 'linear-gradient(180deg, var(--accent-2), var(--accent))'
                        : day.isRestDay
                          ? 'rgba(16, 185, 129, 0.45)'
                          : day.hasActivity
                            ? 'rgba(249, 115, 22, 0.38)'
                            : 'transparent',
                    }}
                  />
                </div>
                <span
                  className={`text-[10px] ${
                    day.isToday ? 'font-semibold text-[var(--fg)]' : 'text-[var(--muted)]'
                  }`}
                >
                  {day.label}
                </span>
              </div>
            );
          })}
        </div>
        {metrics.activeWeekDays === 0 && metrics.recordedWeekDays === 0 && metrics.restWeekDays === 0 && (
          <p className="text-[11px] text-[var(--muted)] leading-snug">
            Your week is open — log any activity whenever you’re ready. Rest days always belong here.
          </p>
        )}
      </section>

      {/* Independent Quick Launchers: Wake-Up Missions & Body/Outfit Scans */}
      {(onOpenWakeUp || onOpenScans) && (
        <section className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 sm:gap-3">
          {onOpenWakeUp && (
            <WakeUpQuickButton
              wakeUpAlarms={state.wakeUpAlarms || []}
              onOpenWakeUp={onOpenWakeUp}
            />
          )}

          {onOpenScans && (
            <button
              type="button"
              onClick={onOpenScans}
              className="min-h-[58px] rounded-2xl border border-[var(--border)] bg-[var(--surface)] hover:border-[var(--accent)]/50 px-3.5 py-2.5 flex items-center justify-between gap-2.5 text-left transition-colors cursor-pointer"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-10 h-10 rounded-xl bg-sky-500/15 text-sky-400 flex items-center justify-center shrink-0">
                  <ScanLine className="w-5 h-5" />
                </div>
                <div className="min-w-0">
                  <div className="text-xs font-semibold text-[var(--fg)]">Body, Posture &amp; Outfit Scans</div>
                  <div className="text-[11px] text-[var(--muted)] truncate">
                    {scanCount > 0 ? `${scanCount} saved scan${scanCount === 1 ? '' : 's'} on device` : 'Posture checks & outfit feedback'}
                  </div>
                </div>
              </div>
              <ArrowRight className="w-4 h-4 text-[var(--muted)] shrink-0" />
            </button>
          )}
        </section>
      )}
    </div>
  );
});

HomeView.displayName = 'HomeView';
