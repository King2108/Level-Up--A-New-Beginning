import React, { useId, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, RotateCcw } from 'lucide-react';
import {
  getPreviewSparkEntry,
  resolveDailySparkForDate,
} from '../lib/dailySparkEngine';
import { todayISO } from '../lib/storage';
import type {
  LevelUpState,
  SparkIntensity,
  SparkSpeed,
} from '../types/levelup';
import { DedicatedSparkScene } from './spark';

interface DailySparkProps {
  state: LevelUpState;
  dayKey?: string;
  quoteOffset: number;
  onPrevQuote?: () => void;
  onCycleQuote: () => void;
  onResetToday?: () => void;
}

function getSpeedMultiplier(speed: SparkSpeed): string {
  if (speed === 'slow') return '1.45';
  if (speed === 'dynamic') return '0.78';
  return '1';
}

function getIntensityOpacity(intensity: SparkIntensity): number {
  if (intensity === 'subtle') return 0.68;
  if (intensity === 'vivid') return 1;
  return 0.9;
}

export const DailySpark: React.FC<DailySparkProps> = React.memo(({
  state,
  dayKey,
  quoteOffset,
  onPrevQuote,
  onCycleQuote,
  onResetToday,
}) => {
  const uid = useId().replace(/:/g, '');
  const [replayCount, setReplayCount] = useState(0);

  const s = state.settings;
  const activeDay = dayKey || todayISO();

  // Locked, persistent, deterministic Quote of the Day (local calendar date).
  const resolvedToday = useMemo(
    () => resolveDailySparkForDate(activeDay),
    [activeDay]
  );

  // Manual Next/Prev browsing is strictly read-only preview and never mutates today's Spark or history.
  const isPreviewing = quoteOffset !== 0;
  const entry = useMemo(
    () =>
      isPreviewing
        ? getPreviewSparkEntry(resolvedToday.entry.id, quoteOffset)
        : resolvedToday.entry,
    [isPreviewing, quoteOffset, resolvedToday.entry]
  );

  const disabled = s.disableSparkAnimation;
  const reduced = s.reduceMotion;
  const isStatic = disabled || reduced;
  const vivid = s.sparkIntensity === 'vivid';
  const speedVar = getSpeedMultiplier(s.sparkSpeed);
  const intensityOpacity = getIntensityOpacity(s.sparkIntensity);

  return (
    <section
      aria-label="Daily Spark"
      data-spark-disabled={disabled ? 'true' : 'false'}
      data-spark-static={isStatic ? 'true' : 'false'}
      style={{ '--lu-spark-speed': speedVar } as React.CSSProperties}
      className="relative overflow-hidden rounded-2xl border border-[var(--border)] bg-[var(--surface)] p-4 sm:p-5"
    >
      {/* Subtle scene-matched ambient glow behind card corner */}
      {!disabled && s.sparkBackground !== 'minimal' && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-16 -right-16 w-60 h-60 rounded-full blur-3xl ${
            reduced ? '' : 'animate-lu-ambient'
          }`}
          style={{ background: entry.palette.glow, opacity: intensityOpacity * 0.36 }}
        />
      )}

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center gap-4 sm:gap-5">
        {/* Quote & Emotional Context */}
        <div key={`q-${entry.id}`} className="flex-1 min-w-0 space-y-2.5 animate-lu-rise">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-[11px] font-medium text-[var(--muted)]">
            <span className="font-semibold text-[var(--fg)] tracking-wide">Daily Spark</span>
            <span aria-hidden="true">·</span>
            <span style={{ color: entry.palette.primary }}>{entry.categoryLabel}</span>
            {isPreviewing ? (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--muted)]">Preview</span>
              </>
            ) : (
              <>
                <span aria-hidden="true">·</span>
                <span className="hidden sm:inline">{entry.dailyMood}</span>
              </>
            )}
            {disabled && (
              <>
                <span aria-hidden="true">·</span>
                <span>Motion paused</span>
              </>
            )}
            {!disabled && reduced && (
              <>
                <span aria-hidden="true">·</span>
                <span>Reduced motion</span>
              </>
            )}
          </div>

          <blockquote
            className="font-display text-[1.18rem] sm:text-[1.32rem] font-semibold leading-[1.32] tracking-[-0.01em] text-[var(--fg)]"
            style={{ textWrap: 'balance' }}
          >
            “{entry.text}”
          </blockquote>

          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11.5px] text-[var(--muted)]">
            <span>{entry.centralMessage}</span>
            {entry.attribution && (
              <>
                <span aria-hidden="true">·</span>
                <span className="text-[var(--fg)]/80">{entry.attribution}</span>
              </>
            )}
          </div>
        </div>

        {/* Dedicated 1-to-1 Semantic Cinematic Animation Stage */}
        <div className="flex flex-col gap-1.5 shrink-0 w-full sm:w-[244px] md:w-[264px]">
          <div
            key={`${entry.id}-${entry.sceneKey}-${replayCount}-${isStatic ? 'static' : 'live'}`}
            className="lu-spark-stage relative w-full aspect-[280/156] rounded-xl border border-[var(--border-strong)] overflow-hidden lu-motion animate-lu-rise"
            style={{
              backgroundColor: entry.palette.bgTop,
              opacity: disabled ? 0.9 : intensityOpacity,
            }}
            role="img"
            aria-label={`${entry.animationLabel}: ${entry.visualMetaphor}`}
          >
            <DedicatedSparkScene entry={entry} uid={`${uid}-${replayCount}`} vivid={vivid} />
          </div>

          <div className="flex items-center justify-end gap-0.5 text-xs">
              {isPreviewing && onResetToday && (
                <button
                  type="button"
                  onClick={onResetToday}
                  className="min-h-[32px] px-2 rounded-lg text-[11px] font-medium text-[var(--fg)] bg-[var(--surface-2)] hover:opacity-90 transition-opacity cursor-pointer whitespace-nowrap"
                >
                  Today
                </button>
              )}
              {!isStatic && (
                <button
                  type="button"
                  onClick={() => setReplayCount((c) => c + 1)}
                  aria-label="Replay animation"
                  title="Replay animation"
                  className="min-h-[32px] min-w-[32px] px-1.5 rounded-lg text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <RotateCcw className="w-3.5 h-3.5" />
                </button>
              )}
              {onPrevQuote && (
                <button
                  type="button"
                  onClick={onPrevQuote}
                  aria-label="Preview previous quote"
                  title="Preview previous quote"
                  className="min-h-[32px] min-w-[32px] rounded-lg text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] inline-flex items-center justify-center transition-colors cursor-pointer"
                >
                  <ChevronLeft className="w-4 h-4" />
                </button>
              )}
              <button
                type="button"
                onClick={onCycleQuote}
                aria-label="Preview next quote"
                title="Preview next quote"
                className="min-h-[32px] min-w-[32px] rounded-lg text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] inline-flex items-center justify-center transition-colors cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
          </div>
        </div>
      </div>
    </section>
  );
});

DailySpark.displayName = 'DailySpark';
