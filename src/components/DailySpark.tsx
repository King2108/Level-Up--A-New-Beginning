import React, { useId, useMemo, useState } from 'react';
import { RefreshCw, RotateCcw } from 'lucide-react';
import { SPARK_QUOTES } from '../data/knowledgeBase';
import {
  resolveSparkContext,
  type ResolvedSparkContext,
  type SparkSceneId,
} from '../lib/sparkContext';
import type {
  LevelUpState,
  SparkBackground,
  SparkIntensity,
  SparkSpeed,
} from '../types/levelup';

interface DailySparkProps {
  state: LevelUpState;
  quoteOffset: number;
  onCycleQuote: () => void;
}

interface Palette {
  primary: string;
  secondary: string;
  accent: string;
  glow: string;
}

const SCENE_PALETTE: Record<SparkSceneId, Palette> = {
  steady_climb: {
    primary: '#f05514',
    secondary: '#2b303a',
    accent: '#d97706',
    glow: 'rgba(240, 85, 20, 0.22)',
  },
  consistent_study: {
    primary: '#d97706',
    secondary: '#181a1e',
    accent: '#f05514',
    glow: 'rgba(217, 119, 6, 0.22)',
  },
  running_pr: {
    primary: '#f05514',
    secondary: '#15803d',
    accent: '#2b303a',
    glow: 'rgba(240, 85, 20, 0.24)',
  },
  major_achievement: {
    primary: '#f05514',
    secondary: '#b45309',
    accent: '#15803d',
    glow: 'rgba(240, 85, 20, 0.28)',
  },
  returning: {
    primary: '#f05514',
    secondary: '#575e6b',
    accent: '#d97706',
    glow: 'rgba(240, 85, 20, 0.20)',
  },
  recovery: {
    primary: '#15803d',
    secondary: '#2b303a',
    accent: '#f05514',
    glow: 'rgba(21, 128, 61, 0.22)',
  },
};

function getSpeedMultiplier(speed: SparkSpeed): string {
  if (speed === 'slow') return '1.55';
  if (speed === 'dynamic') return '0.72';
  return '1';
}

function getIntensityOpacity(intensity: SparkIntensity): number {
  if (intensity === 'subtle') return 0.55;
  if (intensity === 'vivid') return 1;
  return 0.8;
}

function getStageBackground(bg: SparkBackground, colors: Palette): string {
  if (bg === 'midnight') {
    return 'linear-gradient(135deg, #181b20 0%, #111316 100%)';
  }
  if (bg === 'aurora') {
    return `radial-gradient(circle at 25% 25%, ${colors.glow}, transparent 55%), radial-gradient(circle at 80% 75%, rgba(240,85,20,0.08), transparent 50%), var(--surface-2)`;
  }
  if (bg === 'minimal') {
    return 'var(--surface)';
  }
  return `linear-gradient(145deg, var(--surface) 0%, var(--surface-2) 100%)`;
}

function renderStickmanScene(
  scene: SparkSceneId,
  colors: Palette,
  vivid: boolean
) {
  if (scene === 'steady_climb') {
    return (
      <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
        <circle cx="144" cy="26" r={vivid ? 28 : 22} fill={colors.glow} className="animate-lu-ambient" />
        <path
          d="M14 106 H48 V88 H78 V70 H108 V52 H138 V34 H168"
          fill="none"
          stroke={colors.primary}
          strokeWidth="2.8"
          strokeLinecap="round"
          strokeLinejoin="round"
          opacity="0.88"
        />
        <path
          d="M14 106 H48 V88 H78 V70 H108 V52 H138 V34 H168 V112 H14 Z"
          fill={colors.primary}
          opacity="0.14"
        />
        <line x1="150" y1="34" x2="150" y2="13" stroke={colors.secondary} strokeWidth="2" strokeLinecap="round" />
        <polygon points="150,13 166,18 150,24" fill={colors.accent} className="animate-lu-leaf" />
        <circle cx="136" cy="40" r="2" fill={colors.accent} className="animate-lu-spark" />
        {vivid && (
          <circle cx="158" cy="28" r="2" fill={colors.secondary} className="animate-lu-spark" style={{ animationDelay: '0.8s' }} />
        )}
        <g className="animate-lu-climb">
          <g transform="translate(88, 58)">
            <circle cx="0" cy="-18" r="5" fill={colors.secondary} />
            <line x1="0" y1="-13" x2="-3" y2="3" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            <g transform="translate(-1, -9)">
              <g className="animate-lu-stride-a">
                <line x1="0" y1="0" x2="10" y2="-7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </g>
              <g className="animate-lu-stride-b">
                <line x1="0" y1="0" x2="-9" y2="7" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </g>
            </g>
            <g transform="translate(-3, 3)">
              <g className="animate-lu-stride-b">
                <line x1="0" y1="0" x2="10" y2="11" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </g>
              <g className="animate-lu-stride-a">
                <line x1="0" y1="0" x2="-9" y2="13" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </g>
            </g>
          </g>
        </g>
      </svg>
    );
  }

  if (scene === 'running_pr') {
    return (
      <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
        <line x1="16" y1="28" x2="68" y2="28" stroke={colors.secondary} strokeWidth="2" strokeLinecap="round" className="animate-lu-streak" opacity="0.72" />
        <line x1="36" y1="48" x2="88" y2="48" stroke={colors.primary} strokeWidth="1.6" strokeLinecap="round" className="animate-lu-streak" style={{ animationDelay: '0.45s' }} opacity="0.6" />
        <line x1="10" y1="68" x2="54" y2="68" stroke={colors.accent} strokeWidth="1.5" strokeLinecap="round" className="animate-lu-streak" style={{ animationDelay: '0.8s' }} opacity="0.65" />
        {/* Energy barrier being broken */}
        <line x1="126" y1="16" x2="126" y2="96" stroke={colors.accent} strokeWidth="2.8" strokeDasharray="8 5" className="animate-lu-barrier" />
        <circle cx="126" cy="58" r="18" fill="none" stroke={colors.secondary} strokeWidth="2" className="animate-lu-ripple" />
        {/* Scrolling track */}
        <line x1="8" y1="96" x2="172" y2="96" stroke={colors.primary} strokeWidth="2" opacity="0.35" />
        <line x1="8" y1="96" x2="172" y2="96" stroke={colors.secondary} strokeWidth="2.5" strokeDasharray="12 12" className="animate-lu-dash" />
        <circle cx="64" cy="91" r="4" fill={colors.secondary} className="animate-lu-dust" opacity="0.6" />
        {vivid && (
          <circle cx="54" cy="93" r="3" fill={colors.accent} className="animate-lu-dust" style={{ animationDelay: '0.5s' }} opacity="0.55" />
        )}
        <g transform="translate(88, 62)">
          <g className="animate-lu-run-bob">
            <g transform="rotate(15)">
              <circle cx="0" cy="-20" r="5.5" fill={colors.secondary} />
              <line x1="0" y1="-14" x2="-2" y2="6" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
              <g transform="translate(-1, -10)">
                <g className="animate-lu-stride-a">
                  <line x1="0" y1="0" x2="11" y2="9" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                </g>
                <g className="animate-lu-stride-b">
                  <line x1="0" y1="0" x2="-11" y2="8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
                </g>
              </g>
              <g transform="translate(-2, 6)">
                <g className="animate-lu-stride-b">
                  <line x1="0" y1="0" x2="11" y2="21" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                </g>
                <g className="animate-lu-stride-a">
                  <line x1="0" y1="0" x2="-11" y2="21" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
                </g>
              </g>
            </g>
          </g>
        </g>
      </svg>
    );
  }

  if (scene === 'consistent_study') {
    return (
      <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
        {/* Path & glowing focus lanterns */}
        <line x1="12" y1="96" x2="168" y2="96" stroke={colors.primary} strokeWidth="2" opacity="0.4" />
        <line x1="12" y1="96" x2="168" y2="96" stroke={colors.secondary} strokeWidth="2" strokeDasharray="8 10" className="animate-lu-dash" opacity="0.8" />
        <circle cx="42" cy="36" r="10" fill={colors.glow} className="animate-lu-breathe" />
        <circle cx="42" cy="36" r="3.5" fill={colors.accent} className="animate-lu-float" />
        <circle cx="138" cy="30" r="14" fill={colors.glow} className="animate-lu-breathe" style={{ animationDelay: '1.2s' }} />
        <circle cx="138" cy="30" r="4" fill={colors.secondary} className="animate-lu-float" style={{ animationDelay: '0.8s' }} />
        <rect x="130" y="72" width="16" height="22" rx="2" fill={colors.primary} opacity="0.28" stroke={colors.secondary} strokeWidth="1.5" />
        <g transform="translate(90, 62)">
          <g className="animate-lu-journey">
            <circle cx="0" cy="-19" r="5.2" fill={colors.secondary} />
            <line x1="0" y1="-13" x2="0" y2="7" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" />
            <g transform="translate(0, -8)">
              <g className="animate-lu-stride-a">
                <line x1="0" y1="0" x2="9" y2="10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </g>
              <g className="animate-lu-stride-b">
                <line x1="0" y1="0" x2="-9" y2="10" stroke="currentColor" strokeWidth="2.2" strokeLinecap="round" />
              </g>
            </g>
            <g transform="translate(0, 7)">
              <g className="animate-lu-stride-b">
                <line x1="0" y1="0" x2="9" y2="21" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </g>
              <g className="animate-lu-stride-a">
                <line x1="0" y1="0" x2="-9" y2="21" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
              </g>
            </g>
          </g>
        </g>
      </svg>
    );
  }

  if (scene === 'returning') {
    return (
      <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
        <circle cx="90" cy="70" r="38" fill={colors.glow} className="animate-lu-sunrise" />
        <line x1="20" y1="96" x2="160" y2="96" stroke={colors.primary} strokeWidth="2" opacity="0.5" />
        <circle cx="62" cy="78" r="2" fill={colors.secondary} className="animate-lu-spark" />
        <circle cx="118" cy="76" r="2.2" fill={colors.accent} className="animate-lu-spark" style={{ animationDelay: '0.9s' }} />
        <g transform="translate(90, 62)">
          <g className="animate-lu-standup">
            <circle cx="0" cy="-18" r="5.5" fill={colors.accent} />
            <line x1="0" y1="-12" x2="0" y2="8" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
            <g transform="translate(0, -6)">
              <g className="animate-lu-cheer-l">
                <line x1="0" y1="0" x2="-12" y2="-4" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </g>
              <g className="animate-lu-cheer-r">
                <line x1="0" y1="0" x2="12" y2="-8" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </g>
            </g>
            <line x1="0" y1="8" x2="-8" y2="26" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="0" y1="8" x2="8" y2="26" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        </g>
      </svg>
    );
  }

  if (scene === 'major_achievement') {
    return (
      <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
        <circle cx="90" cy="48" r="32" fill={colors.glow} className="animate-lu-aura" />
        <circle cx="50" cy="74" r="2.2" fill={colors.primary} className="animate-lu-spark" />
        <circle cx="130" cy="72" r="2.4" fill={colors.secondary} className="animate-lu-spark" style={{ animationDelay: '0.6s' }} />
        <circle cx="68" cy="84" r="1.9" fill={colors.accent} className="animate-lu-spark" style={{ animationDelay: '1.2s' }} />
        {vivid && (
          <circle cx="114" cy="82" r="2.2" fill={colors.accent} className="animate-lu-spark" style={{ animationDelay: '1.8s' }} />
        )}
        <rect x="64" y="86" width="52" height="22" rx="4" fill={colors.primary} opacity="0.28" stroke={colors.primary} strokeWidth="1.8" />
        <g transform="translate(90, 56)">
          <g className="animate-lu-float">
            <circle cx="0" cy="-18" r="5.5" fill={colors.accent} />
            <line x1="0" y1="-12" x2="0" y2="8" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
            <g transform="translate(0, -7)">
              <g className="animate-lu-cheer-l">
                <line x1="0" y1="0" x2="-15" y2="-14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </g>
              <g className="animate-lu-cheer-r">
                <line x1="0" y1="0" x2="15" y2="-14" stroke="currentColor" strokeWidth="2.4" strokeLinecap="round" />
              </g>
            </g>
            <line x1="0" y1="8" x2="-9" y2="29" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
            <line x1="0" y1="8" x2="9" y2="29" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" />
          </g>
        </g>
        <polygon points="90,12 92.5,18 99,18.5 94,22.5 95.5,29 90,25.5 84.5,29 86,22.5 81,18.5 87.5,18" fill={colors.accent} className="animate-lu-breathe" />
      </svg>
    );
  }

  // recovery
  return (
    <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
      <circle cx="90" cy="60" r="28" fill={colors.glow} className="animate-lu-breathe" />
      <circle cx="90" cy="60" r="38" fill="none" stroke={colors.primary} strokeWidth="1.2" strokeDasharray="4 6" className="animate-lu-spin-slow" opacity="0.65" />
      <circle cx="46" cy="40" r="2.2" fill={colors.secondary} className="animate-lu-float" opacity="0.7" />
      <circle cx="134" cy="46" r="2.4" fill={colors.primary} className="animate-lu-float" style={{ animationDelay: '1.1s' }} opacity="0.75" />
      <g transform="translate(90, 62)" className="animate-lu-float">
        <circle cx="0" cy="-16" r="5.5" fill={colors.primary} />
        <line x1="0" y1="-10" x2="0" y2="12" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
        <path d="M0 -5 Q-12 2 -14 10" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
        <path d="M0 -5 Q12 2 14 10" fill="none" stroke="currentColor" strokeWidth="2.3" strokeLinecap="round" />
        <path d="M-16 18 Q0 10 16 18" fill="none" stroke="currentColor" strokeWidth="2.8" strokeLinecap="round" />
      </g>
      <path d="M24 98 Q60 92 90 98 T156 98" fill="none" stroke={colors.secondary} strokeWidth="1.8" opacity="0.45" className="animate-lu-wave" />
    </svg>
  );
}

function renderAnimeEvolutionScene(scene: SparkSceneId, colors: Palette, vivid: boolean) {
  return (
    <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
      {/* Rotating original energy seals */}
      <circle cx="90" cy="60" r="44" fill="none" stroke={colors.primary} strokeWidth="1.6" strokeDasharray="10 8 4 8" className="animate-lu-spin-slow" opacity="0.75" />
      <circle cx="90" cy="60" r="34" fill="none" stroke={colors.secondary} strokeWidth="2" strokeDasharray="16 14" className="animate-lu-spin-reverse" opacity="0.82" />
      <circle cx="90" cy="60" r={vivid ? 28 : 22} fill={colors.glow} className="animate-lu-aura" />

      {/* Original hooded/cloaked evolving silhouette */}
      <g className="animate-lu-float">
        <path
          d={
            scene === 'running_pr'
              ? 'M72 86 L86 44 L98 44 L106 86 L92 78 Z'
              : scene === 'major_achievement'
              ? 'M64 90 L82 40 L90 28 L98 40 L116 90 L90 80 Z'
              : 'M72 88 L85 42 L95 42 L108 88 L90 80 Z'
          }
          fill={colors.primary}
          fillOpacity="0.42"
          stroke={colors.secondary}
          strokeWidth="2"
          strokeLinejoin="round"
        />
        <circle cx="90" cy={scene === 'major_achievement' ? 32 : 38} r="7" fill="var(--fg)" opacity="0.92" />
      </g>

      {scene === 'running_pr' && (
        <>
          <line x1="126" y1="16" x2="126" y2="104" stroke={colors.accent} strokeWidth="3" className="animate-lu-barrier" />
          <line x1="18" y1="48" x2="96" y2="48" stroke={colors.secondary} strokeWidth="2.4" className="animate-lu-streak" />
          <line x1="26" y1="72" x2="112" y2="72" stroke={colors.accent} strokeWidth="2" className="animate-lu-streak" style={{ animationDelay: '0.4s' }} />
        </>
      )}
      {(scene === 'major_achievement' || scene === 'consistent_study') && (
        <>
          <circle cx="52" cy="84" r="2.6" fill={colors.accent} className="animate-lu-spark" />
          <circle cx="128" cy="82" r="2.4" fill={colors.secondary} className="animate-lu-spark" style={{ animationDelay: '0.7s' }} />
          <circle cx="90" cy="60" r="18" fill="none" stroke={colors.accent} strokeWidth="1.6" className="animate-lu-ripple" />
        </>
      )}
      {scene === 'returning' && (
        <path d="M58 96 Q90 82 122 96" fill="none" stroke={colors.accent} strokeWidth="2.4" className="animate-lu-breathe" />
      )}
    </svg>
  );
}

function renderNatureScene(scene: SparkSceneId, colors: Palette, uid: string) {
  if (scene === 'steady_climb' || scene === 'returning') {
    return (
      <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
        <circle cx="122" cy="36" r="16" fill={colors.accent} className="animate-lu-sunrise" opacity="0.88" />
        <polygon points="10,108 62,48 110,108" fill={colors.primary} opacity="0.4" />
        <polygon points="62,108 118,32 170,108" fill={colors.secondary} opacity="0.54" />
        <polygon points="118,32 104,52 132,52" fill="#ffffff" opacity="0.65" />
        <path d="M16 88 Q55 82 95 88 T168 88" fill="none" stroke="#ffffff" strokeWidth="3.8" strokeLinecap="round" opacity="0.22" className="animate-lu-wave" />
      </svg>
    );
  }
  if (scene === 'running_pr') {
    return (
      <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
        <path d="M14 34 Q68 20 122 34 T168 28" fill="none" stroke={colors.secondary} strokeWidth="2" strokeLinecap="round" className="animate-lu-streak" opacity="0.7" />
        <path d="M24 52 Q84 40 132 52" fill="none" stroke={colors.primary} strokeWidth="1.8" strokeLinecap="round" className="animate-lu-streak" style={{ animationDelay: '0.55s' }} opacity="0.55" />
        <line x1="0" y1="100" x2="180" y2="100" stroke={colors.primary} strokeWidth="2" opacity="0.4" />
        {[24, 48, 72, 96, 120, 144, 160].map((x, idx) => (
          <path
            key={x}
            d={`M${x} 100 Q${x + 6} ${76 - (idx % 3) * 8} ${x + 12} ${62 - (idx % 2) * 8}`}
            fill="none"
            stroke={idx % 2 === 0 ? '#34d399' : '#22d3ee'}
            strokeWidth="2.4"
            strokeLinecap="round"
            className="animate-lu-leaf"
            style={{ animationDelay: `${idx * 0.16}s` }}
          />
        ))}
      </svg>
    );
  }
  if (scene === 'consistent_study') {
    return (
      <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
        <circle cx="90" cy="60" r="34" fill={colors.glow} className="animate-lu-breathe" />
        <g transform="translate(90, 98)">
          <line x1="0" y1="0" x2="0" y2="-50" stroke="#34d399" strokeWidth="3.2" strokeLinecap="round" />
          <path d="M0 -24 C-22 -26 -28 -44 -2 -44" fill="#10b981" opacity="0.74" className="animate-lu-leaf" />
          <path d="M0 -34 C22 -36 28 -56 2 -56" fill="#34d399" opacity="0.84" className="animate-lu-leaf" style={{ animationDelay: '0.6s' }} />
        </g>
        <circle cx="90" cy="28" r="3.5" fill={colors.accent} className="animate-lu-spark" />
      </svg>
    );
  }
  if (scene === 'major_achievement') {
    return (
      <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
        <defs>
          <radialGradient id={`nat-sun-${uid}`} cx="50%" cy="65%" r="55%">
            <stop offset="0%" stopColor="#fde047" stopOpacity="0.95" />
            <stop offset="55%" stopColor="#f59e0b" stopOpacity="0.45" />
            <stop offset="100%" stopColor="#f59e0b" stopOpacity="0" />
          </radialGradient>
        </defs>
        <circle cx="90" cy="70" r="46" fill={`url(#nat-sun-${uid})`} className="animate-lu-aura" />
        <circle cx="90" cy="72" r="20" fill="#fde047" className="animate-lu-sunrise" />
        <path d="M0 90 Q46 72 90 88 T180 86 V120 H0 Z" fill="#0f172a" opacity="0.58" />
        <path d="M10 100 Q60 92 120 100 T170 98" fill="none" stroke="#fde68a" strokeWidth="1.6" opacity="0.55" className="animate-lu-wave" />
      </svg>
    );
  }
  return (
    <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
      <circle cx="128" cy="32" r="14" fill="#e0f2fe" opacity="0.9" className="animate-lu-float" />
      <circle cx="134" cy="28" r="12" fill="#0f172a" opacity="0.65" className="animate-lu-float" />
      <circle cx="46" cy="28" r="1.6" fill="#e0f2fe" className="animate-lu-breathe" />
      <circle cx="78" cy="20" r="1.9" fill="#fde68a" className="animate-lu-breathe" style={{ animationDelay: '0.9s' }} />
      <path d="M-8 82 Q36 72 78 82 T188 82" fill="none" stroke={colors.primary} strokeWidth="2.8" opacity="0.72" className="animate-lu-wave" />
      <path d="M-8 94 Q46 84 96 94 T188 94" fill="none" stroke={colors.secondary} strokeWidth="2.2" opacity="0.55" className="animate-lu-wave" style={{ animationDelay: '1.2s' }} />
    </svg>
  );
}

function renderAbstractEnergyScene(colors: Palette, vivid: boolean) {
  return (
    <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
      <path d="M10 60 Q50 20 90 60 T170 60" fill="none" stroke={colors.primary} strokeWidth="2.4" strokeDasharray="8 6" className="animate-lu-dash" opacity="0.75" />
      <path d="M10 60 Q50 100 90 60 T170 60" fill="none" stroke={colors.secondary} strokeWidth="2" strokeDasharray="6 8" className="animate-lu-dash" opacity="0.65" />
      <circle cx="90" cy="60" r={vivid ? 28 : 22} fill={colors.glow} className="animate-lu-breathe" />
      <g transform="translate(90, 60)">
        <circle cx="0" cy="0" r="7" fill={colors.accent} className="animate-lu-aura" />
        <g className="animate-lu-orbit-a">
          <circle cx="0" cy="0" r="4" fill={colors.secondary} />
        </g>
        <g className="animate-lu-orbit-b">
          <circle cx="0" cy="0" r="3" fill={colors.primary} />
        </g>
      </g>
      <circle cx="90" cy="60" r="16" fill="none" stroke={colors.secondary} strokeWidth="1.5" className="animate-lu-ripple" />
    </svg>
  );
}

function renderCinematicAuraScene(
  scene: SparkSceneId,
  colors: Palette,
  ctx: ResolvedSparkContext,
  uid: string
) {
  const radius = 34 + ctx.progressRatio * 18;
  return (
    <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
      <defs>
        <radialGradient id={`aura-core-${uid}`} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor={colors.secondary} stopOpacity="0.95" />
          <stop offset="50%" stopColor={colors.primary} stopOpacity="0.52" />
          <stop offset="100%" stopColor={colors.primary} stopOpacity="0" />
        </radialGradient>
      </defs>
      <circle cx="90" cy="60" r={radius} fill={`url(#aura-core-${uid})`} className="animate-lu-aura" />
      <circle cx="52" cy="86" r="2.2" fill={colors.secondary} className="animate-lu-spark" />
      <circle cx="126" cy="80" r="2.4" fill={colors.accent} className="animate-lu-spark" style={{ animationDelay: '0.8s' }} />
      <circle cx="90" cy="96" r="2" fill={colors.primary} className="animate-lu-spark" style={{ animationDelay: '1.5s' }} />

      {scene === 'steady_climb' && (
        <g className="animate-lu-float">
          <path d="M90 22 L116 74 H100 L90 52 L80 74 H64 Z" fill="var(--fg)" opacity="0.92" />
          <path d="M90 78 L104 98 H76 Z" fill={colors.secondary} opacity="0.9" />
        </g>
      )}
      {scene === 'running_pr' && (
        <g>
          <path d="M24 60 H152" stroke={colors.secondary} strokeWidth="2.4" strokeDasharray="10 10" className="animate-lu-dash" opacity="0.7" />
          <polygon points="74,36 122,60 74,84 88,60" fill="var(--fg)" opacity="0.92" className="animate-lu-energy" />
        </g>
      )}
      {scene === 'consistent_study' && (
        <g className="animate-lu-float">
          <polygon points="90,26 112,60 90,94 68,60" fill={colors.primary} fillOpacity="0.35" stroke="var(--fg)" strokeWidth="2" />
          <circle cx="90" cy="60" r="7" fill={colors.accent} />
        </g>
      )}
      {scene === 'returning' && (
        <g>
          <circle cx="90" cy="60" r="18" fill="none" stroke={colors.accent} strokeWidth="2" className="animate-lu-ripple" />
          <circle cx="90" cy="60" r="14" fill="var(--fg)" opacity="0.92" className="animate-lu-breathe" />
        </g>
      )}
      {scene === 'major_achievement' && (
        <g className="animate-lu-float">
          <path d="M90 20 L102 52 L134 60 L102 68 L90 100 L78 68 L46 60 L78 52 Z" fill={colors.accent} opacity="0.94" />
          <circle cx="90" cy="60" r="8" fill="#ffffff" />
        </g>
      )}
      {scene === 'recovery' && (
        <g>
          <circle cx="90" cy="58" r="22" fill="none" stroke={colors.secondary} strokeWidth="1.8" opacity="0.7" className="animate-lu-ripple" />
          <circle cx="90" cy="58" r="15" fill={colors.primary} opacity="0.86" className="animate-lu-breathe" />
          <path d="M36 90 Q90 80 144 90" fill="none" stroke={colors.secondary} strokeWidth="2" opacity="0.6" className="animate-lu-wave" />
        </g>
      )}
    </svg>
  );
}

function renderMinimalScene(scene: SparkSceneId, colors: Palette, dailyPct: number) {
  const dash = Math.max(18, (dailyPct / 100) * 188);
  return (
    <svg viewBox="0 0 180 120" className="w-full h-full" aria-hidden="true">
      <circle cx="90" cy="60" r="30" fill="none" stroke="var(--border)" strokeWidth="4" />
      <circle
        cx="90"
        cy="60"
        r="30"
        fill="none"
        stroke={colors.primary}
        strokeWidth="4"
        strokeDasharray={`${dash} 188`}
        transform="rotate(-90 90 60)"
        strokeLinecap="round"
        className="transition-all duration-500"
      />
      {(scene === 'steady_climb' || scene === 'returning') && (
        <path d="M78 66 L90 52 L102 66" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {scene === 'running_pr' && (
        <path d="M76 60 H104 M96 52 L104 60 L96 68" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {scene === 'consistent_study' && (
        <path d="M90 72 V48 M82 56 L90 48 L98 56" fill="none" stroke="currentColor" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" />
      )}
      {scene === 'major_achievement' && (
        <polygon points="90,46 98,60 90,74 82,60" fill="none" stroke={colors.accent} strokeWidth="2.5" strokeLinejoin="round" />
      )}
      {scene === 'recovery' && (
        <circle cx="90" cy="60" r="8" fill="none" stroke={colors.secondary} strokeWidth="2.4" />
      )}
    </svg>
  );
}

export const DailySpark: React.FC<DailySparkProps> = React.memo(({
  state,
  quoteOffset,
  onCycleQuote,
}) => {
  const uid = useId().replace(/:/g, '');
  const [replayCount, setReplayCount] = useState(0);
  const s = state.settings;

  const quote = useMemo(() => {
    const hour = new Date().getHours();
    const bucket =
      hour >= 5 && hour < 12
        ? 'morning'
        : hour >= 12 && hour < 17
        ? 'afternoon'
        : hour >= 17 && hour < 21
        ? 'evening'
        : 'night';
    const preferred = SPARK_QUOTES.filter((q) => q.timeHint === bucket || q.timeHint === 'any');
    const pool = preferred.length > 0 ? preferred : SPARK_QUOTES;
    const dayIndex = Math.floor(Date.now() / 86400000);
    return pool[(dayIndex + quoteOffset) % pool.length];
  }, [quoteOffset]);

  const ctx = useMemo(
    () => resolveSparkContext(state, quote, s.sparkStyle),
    [state, quote, s.sparkStyle]
  );

  const disabled = s.disableSparkAnimation;
  const reduced = s.reduceMotion;
  const renderStyle = disabled || reduced ? 'minimal_motion' : ctx.effectiveStyle;
  const colors = SCENE_PALETTE[ctx.scene];
  const vivid = s.sparkIntensity === 'vivid';
  const speedVar = getSpeedMultiplier(s.sparkSpeed);
  const intensityOpacity = getIntensityOpacity(s.sparkIntensity);

  return (
    <section
      aria-label="Daily Spark"
      data-spark-disabled={disabled ? 'true' : 'false'}
      style={{ '--lu-spark-speed': speedVar } as React.CSSProperties}
      className="relative overflow-hidden rounded-xl lu-plate p-4 sm:p-5"
    >
      {/* Subtle architectural corner luminance */}
      {!disabled && s.sparkBackground !== 'minimal' && (
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-14 -right-14 w-56 h-56 rounded-full blur-3xl ${
            reduced ? '' : 'animate-lu-ambient'
          }`}
          style={{ background: colors.glow, opacity: intensityOpacity * 0.42 }}
        />
      )}

      <div className="relative z-10 flex flex-col sm:flex-row sm:items-center justify-between gap-4 sm:gap-5">
        <div key={`q-${quote.id}`} className="space-y-2 max-w-xl animate-lu-rise">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-[11px] font-mono-num uppercase tracking-wider text-[var(--muted)]">
            <span className="inline-block w-1.5 h-1.5 bg-[var(--accent)]" aria-hidden="true" />
            <span className="font-semibold text-[var(--fg)]">Daily Spark</span>
            <span aria-hidden="true">·</span>
            <span style={{ color: colors.primary }}>{ctx.sceneTitle}</span>
            {disabled && (
              <>
                <span aria-hidden="true">·</span>
                <span>Animation paused</span>
              </>
            )}
            {!disabled && reduced && (
              <>
                <span aria-hidden="true">·</span>
                <span>Reduced motion</span>
              </>
            )}
          </div>

          <blockquote className="font-display text-lg sm:text-[1.35rem] font-semibold leading-snug text-[var(--fg)]">
            “{quote.text}”
          </blockquote>

          <p className="text-xs text-[var(--muted)] leading-relaxed">
            {ctx.sceneSummary}
            {ctx.dynamicReason && !disabled && !reduced ? ` · ${ctx.dynamicReason}` : ''}
          </p>
        </div>

        {/* Dedicated Live Animated Stage */}
        <div className="flex flex-col items-stretch sm:items-end gap-1.5 shrink-0 w-full sm:w-52">
          <div
            key={`${quote.id}-${ctx.scene}-${renderStyle}-${replayCount}`}
            className="lu-spark-stage relative w-full h-[7.5rem] rounded-xl border border-[var(--border-strong)] overflow-hidden flex items-center justify-center text-[var(--fg)] lu-motion animate-lu-rise"
            style={{
              background: getStageBackground(s.sparkBackground, colors),
              opacity: disabled ? 0.85 : intensityOpacity,
            }}
          >
            {renderStyle === 'stickman_evolution'
              ? renderStickmanScene(ctx.scene, colors, vivid)
              : renderStyle === 'anime_evolution'
              ? renderAnimeEvolutionScene(ctx.scene, colors, vivid)
              : renderStyle === 'nature_calm'
              ? renderNatureScene(ctx.scene, colors, uid)
              : renderStyle === 'abstract_energy'
              ? renderAbstractEnergyScene(colors, vivid)
              : renderStyle === 'minimal_motion'
              ? renderMinimalScene(ctx.scene, colors, ctx.dailyPct)
              : renderCinematicAuraScene(ctx.scene, colors, ctx, uid)}
          </div>

          <div className="flex items-center justify-end gap-1">
            {!disabled && !reduced && (
              <button
                type="button"
                onClick={() => setReplayCount((c) => c + 1)}
                aria-label="Replay Daily Spark animation"
                className="min-h-[32px] px-2.5 rounded-lg text-xs text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-1.5 transition-colors cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Replay</span>
              </button>
            )}
            <button
              type="button"
              onClick={onCycleQuote}
              aria-label="Next Daily Spark quote"
              className="min-h-[32px] px-2.5 rounded-lg text-xs text-[var(--muted)] hover:text-[var(--fg)] hover:bg-[var(--surface-2)] flex items-center gap-1.5 transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>Next</span>
            </button>
          </div>
        </div>
      </div>
    </section>
  );
});

DailySpark.displayName = 'DailySpark';
