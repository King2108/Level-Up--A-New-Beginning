import React from 'react';
import { StageBackdrop, StageVignette, sceneTiming, type SceneRenderProps } from './sceneShared';

/* 1. "Nobody is coming to save you. Build yourself." */
export const SceneBuildStaircase: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="82%" lightY="12%" lightRadius="68%" lightOpacity={0.5} />
    <defs>
      <linearGradient id={`beam-${uid}`} x1="88%" y1="0%" x2="35%" y2="100%">
        <stop offset="0%" stopColor={palette.light} stopOpacity="0.55" />
        <stop offset="45%" stopColor={palette.primary} stopOpacity="0.20" />
        <stop offset="100%" stopColor={palette.primary} stopOpacity="0" />
      </linearGradient>
    </defs>
    {/* Overhead skylight aperture */}
    <rect x="206" y="0" width="58" height="6" rx="2" fill={palette.light} opacity="0.92" />
    <polygon points="206,6 264,6 196,156 112,156" fill={`url(#beam-${uid})`} className="ds-fade-late" />
    {/* Floor plane */}
    <line x1="0" y1="140" x2="280" y2="140" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
    {/* Self-built stone steps rising sequentially */}
    {[
      { x: 48, y: 126, w: 36, h: 14, d: '0.04' },
      { x: 78, y: 112, w: 38, h: 28, d: '0.16' },
      { x: 110, y: 97, w: 40, h: 43, d: '0.28' },
      { x: 144, y: 81, w: 42, h: 59, d: '0.40' },
      { x: 180, y: 64, w: 44, h: 76, d: '0.52' },
      { x: 214, y: 48, w: 50, h: 92, d: '0.64' },
    ].map((st, i) => (
      <g key={i} className="ds-step-build" style={{ animationDelay: `calc(${st.d} * var(--ds-dur))` }}>
        <rect x={st.x} y={st.y} width={st.w} height={st.h} fill="#141926" stroke={palette.primary} strokeWidth="0.9" strokeOpacity="0.65" />
        <line x1={st.x + 1} y1={st.y + 1} x2={st.x + st.w - 1} y2={st.y + 1} stroke={palette.secondary} strokeWidth="2.2" />
      </g>
    ))}
    {/* Ascending solitary silhouette */}
    <g className="ds-climb-stairs">
      <circle cx="0" cy="-26" r="5" fill={palette.light} />
      <path d="M0 -21 L-1 -6 M-1 -16 L9 -12 M-1 -16 L-7 -9 M-1 -6 L6 6 M-1 -6 L-6 7" stroke={palette.light} strokeWidth="2.6" strokeLinecap="round" fill="none" />
      <circle cx="0" cy="-24" r="14" fill={palette.primary} opacity="0.18" />
    </g>
    {/* Subtle rising grit sparks */}
    <circle cx="132" cy="108" r="1.4" fill={palette.secondary} className="animate-lu-spark" />
    <circle cx="198" cy="70" r="1.6" fill={palette.accent} className="animate-lu-spark" style={{ animationDelay: '0.9s' }} />
    <StageVignette uid={uid} />
  </svg>
);

/* 2. "You keep saying tomorrow. How many tomorrows have you wasted?" */
export const SceneVanishingTomorrows: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="28%" lightY="42%" lightRadius="58%" lightOpacity={0.38} />
    {/* Ambient clock dial */}
    <g transform="translate(82, 74)">
      <circle r="44" fill="#13101B" stroke="rgba(255,255,255,0.16)" strokeWidth="1.5" />
      <circle r="38" fill="none" stroke={palette.primary} strokeWidth="1" strokeDasharray="2 10" opacity="0.55" />
      {[0, 90, 180, 270].map((a) => (
        <line key={a} x1="0" y1="-34" x2="0" y2="-40" stroke={palette.accent} strokeWidth="2" transform={`rotate(${a})`} opacity="0.7" />
      ))}
      <line x1="0" y1="0" x2="0" y2="-22" stroke={palette.accent} strokeWidth="2.4" strokeLinecap="round" className="ds-hand-hour" />
      <line x1="0" y1="0" x2="0" y2="-32" stroke={palette.primary} strokeWidth="1.8" strokeLinecap="round" className="ds-hand-min" />
      <circle r="3.2" fill={palette.primary} />
    </g>
    {/* Stationary silhouette watching time drift past */}
    <g transform="translate(132, 128)">
      <ellipse cx="0" cy="4" rx="13" ry="3" fill="#000" opacity="0.45" />
      <circle cx="0" cy="-34" r="5.2" fill={palette.accent} opacity="0.92" />
      <path d="M-6 -26 C-6 -28 6 -28 6 -26 L8 0 L-8 0 Z" fill="#1E1B26" stroke="rgba(255,255,255,0.22)" strokeWidth="0.8" />
    </g>
    {/* Calendar mount & tearing pages */}
    <g transform="translate(186, 42)">
      <rect x="0" y="0" width="54" height="66" rx="4" fill="#111017" stroke="rgba(255,255,255,0.20)" strokeWidth="1.2" />
      <rect x="0" y="0" width="54" height="14" rx="4" fill={palette.primary} opacity="0.85" />
      <circle cx="14" cy="7" r="2.2" fill={palette.bgTop} />
      <circle cx="40" cy="7" r="2.2" fill={palette.bgTop} />
      {/* Empty backing reminder revealed when pages tear */}
      <text x="27" y="47" textAnchor="middle" fill={palette.secondary} fontSize="13" fontWeight="700" fontFamily="monospace" opacity="0.72">0</text>
      <line x1="12" y1="54" x2="42" y2="54" stroke={palette.primary} strokeWidth="1" opacity="0.45" />
      {/* Drifting vanishing calendar sheets */}
      {[0, 0.2, 0.4, 0.6].map((d, idx) => (
        <g key={idx} className="ds-page-tear" style={{ animationDelay: `calc(${d} * var(--ds-dur))` }}>
          <rect x="2" y="15" width="50" height="49" rx="2" fill={idx % 2 === 0 ? '#E2E8F0' : '#CBD5E1'} />
          <rect x="2" y="15" width="50" height="5" fill={palette.primary} opacity="0.7" />
          <line x1="12" y1="30" x2="42" y2="30" stroke="#64748B" strokeWidth="2" />
          <line x1="12" y1="39" x2="34" y2="39" stroke="#94A3B8" strokeWidth="1.6" />
          <line x1="12" y1="47" x2="28" y2="47" stroke="#94A3B8" strokeWidth="1.6" />
        </g>
      ))}
    </g>
    <line x1="0" y1="132" x2="280" y2="132" stroke="rgba(255,255,255,0.12)" strokeWidth="1" />
    <StageVignette uid={uid} />
  </svg>
);

/* 3. "Remember the person you promised yourself you would become." */
export const SceneFutureReflection: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="62%" lightY="44%" lightRadius="56%" lightOpacity={0.44} />
    <line x1="0" y1="132" x2="280" y2="132" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
    {/* Floor reflection sheen */}
    <ellipse cx="140" cy="134" rx="84" ry="7" fill={palette.primary} opacity="0.14" />
    {/* Mirror plane in center */}
    <rect x="137" y="16" width="6" height="118" rx="3" fill={palette.secondary} opacity="0.28" />
    <line x1="140" y1="16" x2="140" y2="134" stroke={palette.light} strokeWidth="1.5" opacity="0.72" />
    {/* Current figure on left — hunched, gradually straightening slightly */}
    <g transform="translate(100, 128)" className="ds-posture-lift">
      <circle cx="-3" cy="-54" r="7.5" fill="#94A3B8" />
      <path d="M-12 -44 C-14 -24 -11 -12 -10 0 L8 0 C9 -12 8 -28 2 -44 Z" fill="#334155" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
    </g>
    {/* Future self reflection on right — rising tall, luminous halo */}
    <g transform="translate(180, 128)">
      <circle cx="0" cy="-64" r="30" fill={palette.primary} className="ds-glow-reveal" opacity="0.24" />
      <g className="ds-future-rise">
        <circle cx="0" cy="-66" r="8.2" fill={palette.light} />
        <path d="M-14 -53 L14 -53 L11 0 L-11 0 Z" fill={palette.primary} fillOpacity="0.82" stroke={palette.light} strokeWidth="1.2" />
        {/* Broad confident shoulders rim light */}
        <path d="M-16 -52 L0 -56 L16 -52" fill="none" stroke={palette.light} strokeWidth="2.2" strokeLinecap="round" />
      </g>
      {/* Vertical transformation scan bar */}
      <line x1="-28" y1="0" x2="28" y2="0" stroke={palette.light} strokeWidth="2" className="ds-mirror-scan" opacity="0.85" />
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 4. "Let your results introduce you." */
export const SceneQuietResultsReveal: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="30%" lightRadius="62%" lightOpacity={0.42} />
    <defs>
      <linearGradient id={`spot-${uid}`} x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stopColor={palette.light} stopOpacity="0.58" />
        <stop offset="100%" stopColor={palette.primary} stopOpacity="0.04" />
      </linearGradient>
    </defs>
    {/* Wide light reveal behind sliding doors */}
    <polygon points="104,0 176,0 226,140 54,140" fill={`url(#spot-${uid})`} className="ds-fade-late" />
    {/* Monument podium & rising result crest */}
    <g transform="translate(140, 128)">
      <rect x="-38" y="-12" width="76" height="12" rx="2" fill="#1B2130" stroke={palette.primary} strokeWidth="1" strokeOpacity="0.65" />
      <rect x="-22" y="-26" width="44" height="14" rx="2" fill="#232B3D" stroke={palette.secondary} strokeWidth="1" strokeOpacity="0.7" />
      {/* Silent training reps turning into golden emblem */}
      <g transform="translate(0, -64)" className="ds-emblem-reveal">
        <circle r="24" fill="none" stroke={palette.primary} strokeWidth="1.6" strokeDasharray="150" className="ds-ring-draw" />
        <polygon points="0,-16 14,8 0,3 -14,8" fill={palette.secondary} />
        <circle cy="-2" r="3" fill={palette.light} />
      </g>
    </g>
    {/* Twin dark curtain doors sliding smoothly apart */}
    <rect x="0" y="0" width="140" height="140" fill="#0B0E15" stroke="rgba(255,255,255,0.10)" className="ds-door-left" />
    <rect x="140" y="0" width="140" height="140" fill="#0B0E15" stroke="rgba(255,255,255,0.10)" className="ds-door-right" />
    {/* Single quiet training dot before reveal */}
    <line x1="20" y1="140" x2="260" y2="140" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
    <StageVignette uid={uid} />
  </svg>
);

/* 5. "Your potential means nothing if your actions never introduce themselves." */
export const SceneActionsIntroducePotential: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="68%" lightY="52%" lightRadius="62%" lightOpacity={0.48} />
    <line x1="16" y1="130" x2="264" y2="130" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
    {/* Motionless dashed blueprint frame on left */}
    <g transform="translate(66, 78)" opacity="0.58">
      <rect x="-28" y="-44" width="56" height="88" rx="4" fill="none" stroke={palette.secondary} strokeWidth="1.2" strokeDasharray="5 5" />
      <circle cx="0" cy="-24" r="6" fill="none" stroke={palette.secondary} strokeWidth="1.2" strokeDasharray="3 3" />
      <path d="M-11 -14 L11 -14 L9 30 L-9 30 Z" fill="none" stroke={palette.secondary} strokeWidth="1.2" strokeDasharray="4 4" />
    </g>
    {/* Solid footsteps igniting behind runner */}
    {[106, 134, 162, 190, 218].map((x, idx) => (
      <rect key={x} x={x} y="128" width="16" height="3.5" rx="1.5" fill={palette.primary} className="ds-step-build" style={{ animationDelay: `calc(${0.22 + idx * 0.11} * var(--ds-dur))` }} />
    ))}
    {/* Speed streaks */}
    <line x1="92" y1="62" x2="180" y2="62" stroke={palette.accent} strokeWidth="1.8" className="ds-streak-burst" opacity="0.7" />
    <line x1="84" y1="88" x2="206" y2="88" stroke={palette.primary} strokeWidth="2.2" className="ds-streak-burst" style={{ animationDelay: '0.18s' }} />
    {/* Solid silhouette bursting forward out of blueprint */}
    <g transform="translate(0, 102)" className="ds-burst-runner">
      <g transform="rotate(14)">
        <circle cx="0" cy="-36" r="7" fill={palette.light} />
        <path d="M-6 -26 L7 -26 L4 2 L-8 2 Z" fill={palette.primary} />
        <line x1="2" y1="-20" x2="18" y2="-10" stroke={palette.light} strokeWidth="3" strokeLinecap="round" />
        <line x1="-2" y1="0" x2="14" y2="24" stroke={palette.light} strokeWidth="3.2" strokeLinecap="round" />
        <line x1="-4" y1="0" x2="-18" y2="20" stroke={palette.secondary} strokeWidth="3" strokeLinecap="round" />
      </g>
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 6. "You are not tired of trying. You are tired of starting over." */
export const SceneTiredStartingOver: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="72%" lightY="32%" lightRadius="60%" lightOpacity={0.42} />
    {/* Frustrating reset loop on left */}
    <circle cx="88" cy="86" r="38" fill="none" stroke={palette.secondary} strokeWidth="1.5" strokeDasharray="6 6" opacity="0.48" />
    <text x="88" y="90" textAnchor="middle" fill={palette.secondary} fontSize="11" fontFamily="monospace" opacity="0.65">DAY 0</text>
    {/* Circling tired dot */}
    <g transform="translate(88, 86)">
      <g className="ds-loop-break-orb">
        <circle cx="38" cy="0" r="4.5" fill={palette.accent} />
      </g>
    </g>
    {/* Fractured escape line shooting straight upward right */}
    <path
      d="M88 48 C130 48 148 92 178 72 L248 26"
      fill="none"
      stroke={palette.primary}
      strokeWidth="3.4"
      strokeLinecap="round"
      strokeDasharray="240"
      className="ds-path-escape"
    />
    {/* Arrow crest at breakthrough */}
    <polygon points="252,23 238,24 246,35" fill={palette.light} className="ds-fade-late" />
    <circle cx="248" cy="26" r="16" fill={palette.primary} opacity="0.26" className="ds-fade-late" />
    <StageVignette uid={uid} />
  </svg>
);

/* 7. "Don’t worship the mood. Honor the commitment." */
export const SceneLayOneBrick: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="76%" lightRadius="68%" lightOpacity={0.38} />
    {/* Slanted mood rain */}
    {[24, 62, 102, 148, 192, 232, 258].map((x, i) => (
      <line key={x} x1={x} y1="0" x2={x - 18} y2="54" stroke={palette.accent} strokeWidth="1.2" opacity="0.32" className="ds-rain-fall" style={{ animationDelay: `${i * 0.22}s` }} />
    ))}
    {/* Ground */}
    <line x1="0" y1="134" x2="280" y2="134" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" />
    {/* Rising aligned masonry wall built row by row */}
    {[
      // Row 1
      { x: 64, y: 118, w: 48, d: 0.04 }, { x: 116, y: 118, w: 48, d: 0.12 }, { x: 168, y: 118, w: 48, d: 0.20 },
      // Row 2
      { x: 88, y: 100, w: 48, d: 0.32 }, { x: 140, y: 100, w: 48, d: 0.40 },
      // Row 3
      { x: 64, y: 82, w: 48, d: 0.50 }, { x: 116, y: 82, w: 48, d: 0.58 }, { x: 168, y: 82, w: 48, d: 0.66 },
      // Row 4 keystone
      { x: 116, y: 64, w: 48, d: 0.78 },
    ].map((b, i) => (
      <g key={i} className="ds-brick-drop" style={{ animationDelay: `calc(${b.d} * var(--ds-dur))` }}>
        <rect x={b.x} y={b.y} width={b.w} height="15" rx="2" fill="#182230" stroke={palette.primary} strokeWidth="1" strokeOpacity="0.72" />
        <line x1={b.x + 3} y1={b.y + 3} x2={b.x + b.w - 3} y2={b.y + 3} stroke={palette.primary} strokeWidth="1.4" opacity="0.5" />
      </g>
    ))}
    {/* Subtle dawn clearing halo */}
    <ellipse cx="140" cy="54" rx="54" ry="12" fill={palette.primary} opacity="0.20" className="ds-fade-late" />
    <StageVignette uid={uid} />
  </svg>
);

/* 8. "A setback is proof you stepped into the arena, not proof you don’t belong there." */
export const SceneCrackAndGold: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="50%" lightRadius="52%" lightOpacity={0.44} />
    <g transform="translate(140, 78)">
      {/* Shield halves separating then fusing back tight */}
      <g className="ds-shard-left">
        <path d="M-2 -48 L-42 -32 L-38 14 L-12 46 L-1 22 L-10 -8 Z" fill="#1B1815" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
      </g>
      <g className="ds-shard-right">
        <path d="M2 -48 L42 -32 L38 14 L12 46 L1 22 L10 -8 Z" fill="#1B1815" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
      </g>
      {/* Molten gold kintsugi seam illuminating along the fracture */}
      <path d="M0 -48 L-10 -8 L0 22 L-2 48" fill="none" stroke={palette.secondary} strokeWidth="3.2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="130" className="ds-gold-weld" />
      <path d="M0 -48 L-10 -8 L0 22 L-2 48" fill="none" stroke={palette.light} strokeWidth="1.2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="130" className="ds-gold-weld" />
      {/* Secondary hairline gold veins */}
      <path d="M-8 -6 L-28 -12 M-4 14 L22 2 M4 -24 L30 -18" fill="none" stroke={palette.primary} strokeWidth="1.8" strokeLinecap="round" className="ds-fade-late" />
      <circle r="44" fill={palette.primary} opacity="0.22" className="ds-glow-reveal" />
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 9. "Do not lower your dream to fit a comfortable room." */
export const SceneSummitHorizon: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="64%" lightRadius="68%" lightOpacity={0.5} />
    {/* Rising alpine sunrise unveiled */}
    <circle cx="140" cy="76" r="24" fill={palette.secondary} opacity="0.88" className="ds-sun-horizon" />
    <polygon points="0,140 62,64 118,140" fill="#171B2C" />
    <polygon points="82,140 144,44 206,140" fill="#1E233A" />
    <polygon points="144,44 128,70 160,70" fill={palette.light} opacity="0.65" />
    <polygon points="172,140 228,72 280,140" fill="#141828" />
    {/* Standing tall silhouette */}
    <g transform="translate(140, 130)" className="ds-posture-lift">
      <circle cx="0" cy="-26" r="4.8" fill={palette.light} />
      <line x1="0" y1="-21" x2="0" y2="-4" stroke={palette.light} strokeWidth="2.8" strokeLinecap="round" />
      <line x1="0" y1="-4" x2="-4" y2="8" stroke={palette.light} strokeWidth="2.2" strokeLinecap="round" />
      <line x1="0" y1="-4" x2="4" y2="8" stroke={palette.light} strokeWidth="2.2" strokeLinecap="round" />
    </g>
    {/* Cramped dark ceiling lifting & peeling open */}
    <rect x="0" y="0" width="280" height="58" fill="#090B12" className="ds-lid-lift" />
    <line x1="0" y1="58" x2="280" y2="58" stroke={palette.primary} strokeWidth="1.5" className="ds-lid-lift" opacity="0.7" />
    <StageVignette uid={uid} />
  </svg>
);

/* 10. "Storms do not uproot the quiet work done underground." */
export const SceneDeepRootsWisdom: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="76%" lightRadius="58%" lightOpacity={0.36} />
    {/* Ground split horizon */}
    <rect x="0" y="64" width="280" height="92" fill="#0A1512" />
    <line x1="0" y1="64" x2="280" y2="64" stroke={palette.secondary} strokeWidth="1.5" opacity="0.45" />
    {/* Storm wind sweeping above */}
    <path d="M12 24 Q72 16 142 28 T268 18" fill="none" stroke={palette.accent} strokeWidth="1.4" opacity="0.36" className="ds-streak-burst" />
    <path d="M0 40 Q88 30 176 42 T280 34" fill="none" stroke={palette.accent} strokeWidth="1.1" opacity="0.24" className="ds-streak-burst" style={{ animationDelay: '0.6s' }} />
    {/* Calm upright trunk/sapling holding steady */}
    <g transform="translate(140, 64)" className="ds-gentle-sway">
      <line x1="0" y1="0" x2="0" y2="-34" stroke={palette.light} strokeWidth="3.2" strokeLinecap="round" />
      <path d="M0 -18 C-16 -22 -22 -36 -2 -34" fill={palette.primary} opacity="0.88" />
      <path d="M0 -24 C16 -28 22 -42 2 -40" fill={palette.secondary} opacity="0.88" />
    </g>
    {/* Deep luminous bedrock root network drawing outward */}
    <g stroke={palette.primary} fill="none" strokeLinecap="round" strokeWidth="2.2">
      <path d="M140 64 C140 88 124 102 98 126" strokeDasharray="90" className="ds-root-grow" />
      <path d="M140 64 C140 90 156 106 184 128" strokeDasharray="95" className="ds-root-grow" style={{ animationDelay: '0.18s' }} />
      <path d="M140 64 L140 138" strokeDasharray="80" stroke={palette.secondary} className="ds-root-grow" style={{ animationDelay: '0.08s' }} />
      <path d="M126 92 C108 98 86 96 62 110" strokeDasharray="80" strokeWidth="1.5" className="ds-root-grow" style={{ animationDelay: '0.32s' }} />
      <path d="M154 96 C176 102 198 100 220 116" strokeDasharray="80" strokeWidth="1.5" className="ds-root-grow" style={{ animationDelay: '0.38s' }} />
    </g>
    <circle cx="98" cy="126" r="2.6" fill={palette.light} className="ds-fade-late" />
    <circle cx="184" cy="128" r="2.6" fill={palette.light} className="ds-fade-late" />
    <circle cx="140" cy="138" r="3" fill={palette.light} className="ds-fade-late" />
    <StageVignette uid={uid} />
  </svg>
);

/* 11. "Stop admiring the life you want and start earning it." */
export const SceneStopAdmiringEarn: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="44%" lightRadius="62%" lightOpacity={0.48} />
    {/* Bright trail & summit outside window */}
    <polygon points="30,144 140,42 250,144" fill="#1D1720" />
    <polygon points="140,42 122,68 158,68" fill={palette.accent} opacity="0.82" />
    <path d="M140 144 Q146 104 140 48" fill="none" stroke={palette.primary} strokeWidth="3" strokeDasharray="110" className="ds-root-grow" />
    {/* Silhouette stepping out onto trail */}
    <g transform="translate(140, 128)" className="ds-step-forward">
      <circle cx="0" cy="-24" r="5" fill={palette.light} />
      <line x1="0" y1="-19" x2="0" y2="-4" stroke={palette.light} strokeWidth="2.8" strokeLinecap="round" />
      <line x1="0" y1="-4" x2="-4" y2="8" stroke={palette.light} strokeWidth="2.2" strokeLinecap="round" />
      <line x1="0" y1="-4" x2="5" y2="8" stroke={palette.light} strokeWidth="2.2" strokeLinecap="round" />
    </g>
    {/* Window shutter panes pushing wide apart */}
    <g className="ds-door-left">
      <rect x="0" y="0" width="140" height="156" fill="#0B0A10" opacity="0.96" />
      <rect x="86" y="34" width="54" height="84" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />
    </g>
    <g className="ds-door-right">
      <rect x="140" y="0" width="140" height="156" fill="#0B0A10" opacity="0.96" />
      <rect x="140" y="34" width="54" height="84" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="2" />
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 12. "You keep negotiating with the work that could change your life." */
export const SceneNegotiatingWithWork: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="46%" lightRadius="58%" lightOpacity={0.36} />
    {/* Fulcrum pillar */}
    <polygon points="140,70 128,136 152,136" fill="#1C1A24" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
    <line x1="60" y1="136" x2="220" y2="136" stroke="rgba(255,255,255,0.16)" strokeWidth="1.4" />
    {/* Balance beam tipping uneasily then snapping firm level */}
    <g transform="translate(140, 70)" className="ds-scale-settle">
      <line x1="-88" y1="0" x2="88" y2="0" stroke={palette.accent} strokeWidth="3" strokeLinecap="round" />
      {/* Left pan: solid real work weight */}
      <line x1="-82" y1="0" x2="-82" y2="30" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
      <rect x="-102" y="28" width="40" height="5" rx="2" fill="#2A2633" />
      <rect x="-96" y="10" width="28" height="18" rx="2" fill={palette.primary} stroke={palette.light} strokeWidth="0.9" />
      {/* Right pan: hollow floating excuse wisps vanishing */}
      <line x1="82" y1="0" x2="82" y2="30" stroke="rgba(255,255,255,0.35)" strokeWidth="1" />
      <rect x="62" y="28" width="40" height="5" rx="2" fill="#2A2633" />
      <rect x="68" y="14" width="28" height="14" rx="2" fill="none" stroke={palette.secondary} strokeWidth="1.3" strokeDasharray="3 3" className="ds-fade-out-mid" />
      {/* Solid effort block replacing excuses */}
      <rect x="68" y="10" width="28" height="18" rx="2" fill={palette.accent} className="ds-brick-drop" style={{ animationDelay: 'calc(0.45 * var(--ds-dur))' }} />
      <circle r="4.5" fill={palette.light} />
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 13. "Self-respect begins the day you keep the quiet promises you make to yourself." */
export const SceneKeepPromisesSeal: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="66%" lightY="54%" lightRadius="58%" lightOpacity={0.38} />
    {/* Ledger plate */}
    <rect x="44" y="24" width="192" height="108" rx="8" fill="#101827" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" />
    {/* Three quiet commitment lines ticking off sequentially */}
    {[48, 74, 100].map((y, idx) => (
      <g key={y}>
        <circle cx="70" cy={y} r="7" fill="none" stroke={palette.primary} strokeWidth="1.5" opacity="0.65" />
        <path d={`M66.5 ${y} L69.5 ${y + 3} L74.5 ${y - 3.5}`} fill="none" stroke={palette.light} strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" strokeDasharray="16" className="ds-check-draw" style={{ animationDelay: `calc(${0.12 + idx * 0.16} * var(--ds-dur))` }} />
        <line x1="88" y1={y} x2={170 - idx * 14} y2={y} stroke="rgba(255,255,255,0.22)" strokeWidth="3" strokeLinecap="round" />
      </g>
    ))}
    {/* Firm metallic seal locking onto ledger */}
    <g transform="translate(200, 82)" className="ds-stamp-lock">
      <circle r="24" fill={palette.secondary} opacity="0.22" />
      <circle r="18" fill={palette.bgTop} stroke={palette.secondary} strokeWidth="2.4" />
      <polygon points="0,-9 8,5 -8,5" fill={palette.secondary} />
      <circle cy="1" r="2.2" fill={palette.light} />
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 14. "Every ordinary hour is either investing in your future or borrowing from it." */
export const SceneHourglassGold: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="58%" lightRadius="56%" lightOpacity={0.4} />
    {/* Minimal hourglass frame centered left-of-center */}
    <g transform="translate(106, 78)">
      <line x1="-28" y1="-50" x2="28" y2="-50" stroke={palette.secondary} strokeWidth="3" strokeLinecap="round" />
      <line x1="-28" y1="50" x2="28" y2="50" stroke={palette.secondary} strokeWidth="3" strokeLinecap="round" />
      <path d="M-24 -48 C-24 -16 -3 -10 -3 0 C-3 10 -24 16 -24 48 L24 48 C24 16 3 10 3 0 C3 -10 24 -16 24 -48 Z" fill="#14111E" stroke="rgba(255,255,255,0.24)" strokeWidth="1.2" />
      {/* Draining top sand */}
      <path d="M-18 -40 L18 -40 L2 -8 L-2 -8 Z" fill={palette.primary} className="ds-sand-drain" />
      {/* Falling golden thread */}
      <line x1="0" y1="-4" x2="0" y2="44" stroke={palette.light} strokeWidth="1.8" strokeDasharray="4 4" className="animate-lu-dash" />
      {/* Rising bottom sand cone */}
      <polygon points="-19,46 19,46 0,20" fill={palette.secondary} className="ds-sand-fill" />
    </g>
    {/* Rising bar monument representing accumulated invested hours */}
    <g transform="translate(162, 128)">
      <line x1="0" y1="0" x2="86" y2="0" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
      {[
        { x: 6, h: 24, d: 0.14 },
        { x: 26, h: 40, d: 0.28 },
        { x: 46, h: 60, d: 0.42 },
        { x: 66, h: 82, d: 0.56 },
      ].map((b, i) => (
        <rect key={i} x={b.x} y={-b.h} width="14" height={b.h} rx="2" fill={i === 3 ? palette.secondary : palette.primary} opacity={0.55 + i * 0.15} className="ds-bar-grow" style={{ animationDelay: `calc(${b.d} * var(--ds-dur))` }} />
      ))}
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 15. "Comfort builds fragile pride. Resistance forges calm power." */
export const SceneSteelTempered: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="64%" lightRadius="62%" lightOpacity={0.44} />
    {/* Anvil base */}
    <path d="M84 106 H196 L180 118 V130 H198 V138 H82 V130 H100 V118 Z" fill="#18171C" stroke="rgba(255,255,255,0.16)" strokeWidth="1" />
    {/* Glowing bar transforming into crisp silver edge */}
    <rect x="92" y="95" width="96" height="10" rx="2" fill={palette.primary} className="ds-metal-cool" />
    <line x1="94" y1="97" x2="186" y2="97" stroke={palette.light} strokeWidth="1.6" opacity="0.7" />
    {/* Hammer striking straight down */}
    <g transform="translate(140, 26)" className="ds-hammer-strike">
      <rect x="-24" y="0" width="48" height="22" rx="3" fill="#2A2C34" stroke="rgba(255,255,255,0.28)" strokeWidth="1.2" />
      <rect x="24" y="7" width="60" height="8" rx="2" fill="#475569" />
    </g>
    {/* Crisp forge sparks bursting sideways */}
    {[
      { dx: -44, dy: -22 },
      { dx: 48, dy: -24 },
      { dx: -58, dy: -6 },
      { dx: 60, dy: -8 },
      { dx: -24, dy: -36 },
      { dx: 28, dy: -34 },
    ].map((sp, i) => (
      <circle key={i} cx="140" cy="96" r="2.2" fill={palette.secondary} className="ds-forge-spark" style={{ '--sx': `${sp.dx}px`, '--sy': `${sp.dy}px` } as React.CSSProperties} />
    ))}
    <StageVignette uid={uid} />
  </svg>
);
