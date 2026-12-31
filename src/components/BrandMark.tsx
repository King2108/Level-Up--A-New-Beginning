import React from 'react';

interface LevelUpEmblemProps {
  className?: string;
  framed?: boolean;
}

/**
 * ASCENSION — LEVEL UP Architectural Emblem.
 * Three ascending geometric tiers rising with athletic precision to a Signal Orange apex.
 * Clean, bold, and readable from 16px to 96px.
 */
export const LevelUpEmblem: React.FC<LevelUpEmblemProps> = ({
  className = 'w-6 h-6',
  framed = false,
}) => {
  return (
    <svg
      viewBox="0 0 36 36"
      fill="none"
      className={className}
      aria-hidden="true"
    >
      {framed && (
        <rect
          x="2"
          y="2"
          width="32"
          height="32"
          rx="7"
          fill="var(--surface-2)"
          stroke="var(--border-strong)"
          strokeWidth="1.2"
        />
      )}
      {/* Tier 1: Foundation (Graphite / Muted Stone) */}
      <polygon
        points="7,25 11.5,25 15,18 10.5,18"
        fill="var(--muted)"
        opacity="0.8"
      />
      {/* Tier 2: Acceleration (Structural Neutral) */}
      <polygon
        points="13,25 18,25 22.5,14 17.5,14"
        fill="var(--fg)"
        opacity="0.9"
      />
      {/* Tier 3: Apex Zenith (Signal Orange) */}
      <polygon
        points="20,25 25.5,25 30.5,9 25,9"
        fill="var(--accent)"
      />
      {/* Precision Datum Baseline */}
      <rect
        x="7"
        y="27.5"
        width="19"
        height="1.5"
        rx="0.5"
        fill="var(--accent)"
        opacity="0.85"
      />
      <rect
        x="27.5"
        y="27.5"
        width="3"
        height="1.5"
        rx="0.5"
        fill="var(--fg)"
        opacity="0.4"
      />
    </svg>
  );
};

interface LevelUpWordmarkProps {
  compact?: boolean;
  className?: string;
}

/**
 * ASCENSION — LEVEL UP Wordmark.
 * Uses natural system typography proportions with athletic weight and an architectural ascension step on "UP".
 * Free of artificial letter-stretching or excessive tracking.
 */
export const LevelUpWordmark: React.FC<LevelUpWordmarkProps> = ({
  compact = false,
  className = '',
}) => {
  return (
    <span
      className={`inline-flex items-baseline gap-1 select-none font-bold tracking-tight ${
        compact ? 'text-[16px]' : 'text-[18px] sm:text-[19px]'
      } ${className}`}
    >
      <span className="text-[var(--fg)]">LEVEL</span>
      <span className="relative inline-flex items-baseline text-[var(--accent)] font-extrabold">
        <span>UP</span>
        <span
          aria-hidden="true"
          className="absolute -bottom-[2px] left-0 right-0 h-[2px] bg-[var(--accent)] rounded-full opacity-90"
        />
      </span>
    </span>
  );
};

interface AscensionStepIndicatorProps {
  totalSteps?: number;
  currentStep: number;
  className?: string;
}

/**
 * Reusable ASCENSION progression step indicator (e.g. 3-step or 5-step tiered progression).
 */
export const AscensionStepIndicator: React.FC<AscensionStepIndicatorProps> = ({
  totalSteps = 3,
  currentStep,
  className = '',
}) => {
  return (
    <div className={`inline-flex items-end gap-1 ${className}`} aria-hidden="true">
      {Array.from({ length: totalSteps }).map((_, idx) => {
        const stepNum = idx + 1;
        const active = stepNum <= currentStep;
        const heightPx = 6 + idx * 4; // ascending step height
        return (
          <div
            key={idx}
            style={{ height: `${heightPx}px` }}
            className={`w-1.5 rounded-[1px] transition-all duration-200 ${
              active
                ? 'bg-[var(--accent)] shadow-xs'
                : 'bg-[var(--border-strong)] opacity-50'
            }`}
          />
        );
      })}
    </div>
  );
};

interface SectionHeaderProps {
  title: string;
  subtitle?: string;
  kicker?: string;
  icon?: React.ReactNode;
  backButton?: React.ReactNode;
  right?: React.ReactNode;
}

/**
 * Architectural ASCENSION section header.
 * Clean, unboxed text metadata, natural system typography, and zero decorative pulsing dots.
 */
export const SectionHeader: React.FC<SectionHeaderProps> = ({
  title,
  subtitle,
  kicker,
  icon,
  backButton,
  right,
}) => {
  return (
    <header className="pb-3 border-b border-[var(--border)] flex flex-col sm:flex-row sm:items-end justify-between gap-2.5">
      <div className="min-w-0 space-y-1">
        {kicker && (
          <div className="flex items-center gap-1.5 text-[11px] font-mono-num uppercase tracking-wider text-[var(--accent-text)] font-semibold">
            <span aria-hidden="true" className="w-1.5 h-1.5 bg-[var(--accent)] rounded-[1px] inline-block shrink-0" />
            <span className="truncate">{kicker}</span>
          </div>
        )}
        <div className="flex items-center gap-2 min-w-0">
          {backButton}
          {icon && (
            <span className="w-7 h-7 rounded-lg bg-[var(--surface-2)] border border-[var(--border)] flex items-center justify-center text-[var(--accent-text)] shrink-0">
              {icon}
            </span>
          )}
          <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-[var(--fg)] leading-tight truncate">
            {title}
          </h1>
        </div>
        {subtitle && (
          <p className="text-xs text-[var(--muted)] leading-relaxed max-w-2xl">
            {subtitle}
          </p>
        )}
      </div>

      {right && <div className="flex flex-wrap items-center gap-2 shrink-0">{right}</div>}
    </header>
  );
};
