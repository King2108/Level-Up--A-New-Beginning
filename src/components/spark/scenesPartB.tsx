import React from 'react';
import { StageBackdrop, StageVignette, sceneTiming, type SceneRenderProps } from './sceneShared';

/* 16. "Motivation is a spark. Discipline is the lantern that stays lit through winter." */
export const SceneShowUpTorch: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="56%" lightRadius="62%" lightOpacity={0.44} />
    {/* Fleeting spark firework bursting & dying on left */}
    <g transform="translate(64, 42)" className="ds-flare-die">
      <line x1="-18" y1="0" x2="18" y2="0" stroke={palette.accent} strokeWidth="1.6" />
      <line x1="0" y1="-18" x2="0" y2="18" stroke={palette.accent} strokeWidth="1.6" />
      <circle r="5" fill={palette.light} />
    </g>
    {/* Drifting winter snowflakes */}
    {[24, 58, 92, 198, 226, 254, 174].map((x, i) => (
      <circle key={x} cx={x} cy="0" r={i % 2 === 0 ? 1.8 : 1.2} fill={palette.accent} opacity="0.6" className="ds-snow-drift" style={{ animationDelay: `${i * 0.45}s` }} />
    ))}
    {/* Ground path warmed by lantern */}
    <ellipse cx="140" cy="134" rx="82" ry="11" fill={palette.primary} opacity="0.22" />
    {/* Protected brass lantern glowing steadily */}
    <g transform="translate(140, 82)">
      <circle r="44" fill={palette.primary} opacity="0.20" className="animate-lu-breathe" />
      <path d="M-12 -30 C-12 -46 12 -46 12 -30" fill="none" stroke={palette.secondary} strokeWidth="2.2" />
      <rect x="-20" y="-28" width="40" height="6" rx="2" fill="#2A241A" stroke={palette.secondary} strokeWidth="1" />
      <rect x="-15" y="-22" width="30" height="44" rx="4" fill={palette.primary} fillOpacity="0.20" stroke={palette.secondary} strokeWidth="1.4" />
      <rect x="-22" y="22" width="44" height="8" rx="2" fill="#2A241A" stroke={palette.secondary} strokeWidth="1" />
      <path d="M0 -14 C7 -4 8 6 0 12 C-8 6 -7 -4 0 -14 Z" fill={palette.secondary} className="animate-lu-breathe" />
      <path d="M0 -6 C3.5 -1 4 5 0 8 C-4 5 -3.5 -1 0 -6 Z" fill={palette.light} />
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 17. "When you stop proving yourself to everyone, you finally hear your own voice." */
export const SceneStillWaterClarity: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="30%" lightRadius="52%" lightOpacity={0.34} />
    {/* Clear night moon above */}
    <circle cx="140" cy="42" r="22" fill={palette.primary} opacity="0.22" />
    <circle cx="140" cy="42" r="14" fill={palette.light} opacity="0.94" />
    {/* Calm horizon water line */}
    <line x1="0" y1="86" x2="280" y2="86" stroke={palette.primary} strokeWidth="1" opacity="0.4" />
    {/* Noisy wave streaks gradually quieting */}
    <path d="M18 100 Q54 90 90 100 T162 100 T234 100 T270 100" fill="none" stroke={palette.accent} strokeWidth="1.5" opacity="0.45" className="ds-wave-calm" />
    <path d="M10 116 Q58 108 106 116 T202 116 T274 116" fill="none" stroke={palette.primary} strokeWidth="1.2" opacity="0.32" className="ds-wave-calm" style={{ animationDelay: '0.25s' }} />
    {/* Glassy perfect moon reflection emerging in stillness */}
    <circle cx="140" cy="118" r="14" fill={palette.secondary} className="ds-fade-late" opacity="0.82" />
    <line x1="118" y1="118" x2="162" y2="118" stroke={palette.bgBottom} strokeWidth="1" opacity="0.3" />
    <StageVignette uid={uid} />
  </svg>
);

/* 18. "Every master once stared at the exact same gap you are afraid to cross." */
export const SceneBridgeTheGap: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="78%" lightY="36%" lightRadius="58%" lightOpacity={0.42} />
    {/* Left & right cliffs with deep mist chasm */}
    <polygon points="0,84 72,84 82,156 0,156" fill="#101D24" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
    <polygon points="200,84 280,84 280,156 190,156" fill="#14292B" stroke={palette.primary} strokeWidth="1" strokeOpacity="0.45" />
    {/* Sunlit plateau beacon on far side */}
    <circle cx="242" cy="56" r="18" fill={palette.accent} opacity="0.22" className="animate-lu-breathe" />
    <circle cx="242" cy="56" r="5" fill={palette.accent} opacity="0.9" />
    {/* Bridge planks extending smoothly across the chasm */}
    {[76, 98, 120, 142, 164, 184].map((x, idx) => (
      <rect key={x} x={x} y="82" width="18" height="6" rx="1.5" fill={palette.primary} className="ds-plank-extend" style={{ animationDelay: `calc(${0.08 + idx * 0.1} * var(--ds-dur))` }} />
    ))}
    {/* Figure crossing smoothly from left ledge onto far lit cliff */}
    <g transform="translate(0, 76)" className="ds-cross-bridge">
      <circle cx="0" cy="-22" r="4.8" fill={palette.light} />
      <line x1="0" y1="-17" x2="0" y2="-3" stroke={palette.light} strokeWidth="2.6" strokeLinecap="round" />
      <line x1="0" y1="-3" x2="-4" y2="7" stroke={palette.light} strokeWidth="2.2" strokeLinecap="round" />
      <line x1="0" y1="-3" x2="4" y2="7" stroke={palette.light} strokeWidth="2.2" strokeLinecap="round" />
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 19. "Busyness asks how fast you ran. Wisdom asks whether you chose the right road." */
export const SceneCompassOverNoise: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="50%" lightRadius="54%" lightOpacity={0.34} />
    {/* Erratic distracting arrows fading */}
    <g stroke={palette.secondary} strokeWidth="1.2" strokeDasharray="4 4" fill="none" className="ds-fade-out-mid" opacity="0.5">
      <path d="M140 78 L42 36" />
      <path d="M140 78 L236 122" />
      <path d="M140 78 L60 128" />
      <path d="M140 78 L224 44" />
    </g>
    {/* Illuminated true-north line */}
    <line x1="140" y1="78" x2="140" y2="10" stroke={palette.primary} strokeWidth="2.4" strokeDasharray="68" className="ds-root-grow" />
    {/* Compass dial */}
    <g transform="translate(140, 78)">
      <circle r="44" fill="#0F1520" stroke="rgba(255,255,255,0.22)" strokeWidth="1.4" />
      <circle r="36" fill="none" stroke={palette.primary} strokeWidth="0.9" opacity="0.45" />
      <text x="0" y="-49" textAnchor="middle" fill={palette.light} fontSize="10" fontWeight="700" fontFamily="monospace">N</text>
      {/* Settling needle locking firmly North */}
      <g className="ds-compass-lock">
        <polygon points="0,-32 6,0 -6,0" fill={palette.primary} />
        <polygon points="0,32 6,0 -6,0" fill="#475569" />
        <circle r="4" fill={palette.light} />
      </g>
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 20. "Greatness is earned in rooms nobody claps for." */
export const SceneCrownInDark: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="12%" lightRadius="64%" lightOpacity={0.44} />
    <defs>
      <linearGradient id={`arena-${uid}`} x1="50%" y1="0%" x2="50%" y2="100%">
        <stop offset="0%" stopColor={palette.light} stopOpacity="0.56" />
        <stop offset="100%" stopColor={palette.primary} stopOpacity="0.02" />
      </linearGradient>
    </defs>
    {/* Empty silent stepped bleachers */}
    {[48, 66, 84, 102, 120].map((y, idx) => (
      <rect key={y} x={18 + idx * 10} y={y} width={244 - idx * 20} height="10" rx="1" fill="#131624" opacity={0.35 + idx * 0.1} />
    ))}
    {/* Dramatic single spotlight */}
    <polygon points="116,0 164,0 198,144 82,144" fill={`url(#arena-${uid})`} className="ds-fade-late" />
    {/* Elevated podium */}
    <rect x="114" y="122" width="52" height="18" rx="2" fill="#1C2032" stroke={palette.primary} strokeWidth="1" />
    {/* Solitary upright rim-lit figure */}
    <g transform="translate(140, 120)" className="ds-posture-lift">
      <circle cx="0" cy="-48" r="7" fill={palette.light} />
      <path d="M-11 -37 L11 -37 L8 0 L-8 0 Z" fill="#141826" stroke={palette.secondary} strokeWidth="1.6" />
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 21. "One day, your excuses will have to explain why you never became who you could have been." */
export const SceneExcusesExplain: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="36%" lightRadius="58%" lightOpacity={0.44} />
    {/* Tall empty pedestal revealed behind excuse blocks */}
    <g transform="translate(140, 134)">
      <rect x="-36" y="-12" width="72" height="12" rx="2" fill="#1F1921" stroke={palette.accent} strokeWidth="1" strokeOpacity="0.45" />
      <rect x="-24" y="-56" width="48" height="44" rx="2" fill="#291E26" stroke={palette.primary} strokeWidth="1.2" strokeOpacity="0.65" />
      {/* Dashed silhouette waiting to be claimed */}
      <circle cx="0" cy="-96" r="7.5" fill="none" stroke={palette.accent} strokeWidth="1.5" strokeDasharray="3 3" opacity="0.82" />
      <path d="M-12 -85 L12 -85 L10 -56 L-10 -56 Z" fill="none" stroke={palette.accent} strokeWidth="1.5" strokeDasharray="4 4" opacity="0.72" />
    </g>
    {/* Heavy dark excuse blocks sliding away */}
    {[
      { y: 38, x: 76, dir: 'left', d: 0.14 },
      { y: 66, x: 76, dir: 'right', d: 0.28 },
      { y: 94, x: 76, dir: 'left', d: 0.42 },
    ].map((b, i) => (
      <g key={i} className={b.dir === 'left' ? 'ds-excuse-left' : 'ds-excuse-right'} style={{ animationDelay: `calc(${b.d} * var(--ds-dur))` }}>
        <rect x={b.x} y={b.y} width="128" height="22" rx="3" fill="#181217" stroke="rgba(255,255,255,0.18)" strokeWidth="1" />
        <line x1={b.x + 18} y1={b.y + 11} x2={b.x + 110} y2={b.y + 11} stroke={palette.primary} strokeWidth="1.4" opacity="0.55" />
      </g>
    ))}
    <StageVignette uid={uid} />
  </svg>
);

/* 22. "You do not add greatness by hoarding distractions. You chisel away what isn’t you." */
export const SceneChiselMarble: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="44%" lightRadius="58%" lightOpacity={0.44} />
    {/* Refined gleaming obelisk emerging at center */}
    <g transform="translate(140, 134)">
      <polygon points="0,-108 18,-82 22,0 -22,0 -18,-82" fill={palette.primary} fillOpacity="0.45" stroke={palette.light} strokeWidth="1.6" />
      <line x1="0" y1="-108" x2="0" y2="0" stroke={palette.secondary} strokeWidth="1.2" opacity="0.8" />
    </g>
    {/* Excess outer stone chips falling away cleanly */}
    <polygon points="94,30 124,26 122,74 88,68" fill="#1E2536" stroke="rgba(255,255,255,0.16)" className="ds-chip-left" />
    <polygon points="156,26 188,34 192,76 158,72" fill="#1E2536" stroke="rgba(255,255,255,0.16)" className="ds-chip-right" />
    <polygon points="86,74 120,76 116,132 92,130" fill="#171D2B" stroke="rgba(255,255,255,0.14)" className="ds-chip-left" style={{ animationDelay: 'calc(0.22 * var(--ds-dur))' }} />
    <polygon points="160,76 196,78 190,132 164,132" fill="#171D2B" stroke="rgba(255,255,255,0.14)" className="ds-chip-right" style={{ animationDelay: 'calc(0.28 * var(--ds-dur))' }} />
    <line x1="72" y1="134" x2="208" y2="134" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
    <StageVignette uid={uid} />
  </svg>
);

/* 23. "Beat the version of you that slept past the alarm and called it rest." */
export const SceneRivalInMirror: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="76%" lightY="56%" lightRadius="60%" lightOpacity={0.48} />
    {/* Two parallel track lanes */}
    <line x1="16" y1="68" x2="264" y2="68" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" />
    <line x1="16" y1="118" x2="264" y2="118" stroke={palette.primary} strokeWidth="2" opacity="0.55" />
    {/* Finish split line */}
    <line x1="234" y1="26" x2="234" y2="132" stroke={palette.secondary} strokeWidth="2" strokeDasharray="5 5" opacity="0.72" />
    {/* Upper lane: hesitant old self stalling near start */}
    <g transform="translate(56, 62)" opacity="0.38">
      <circle cx="0" cy="-18" r="4.8" fill="#94A3B8" />
      <path d="M-3 -13 L-8 2 L2 5" stroke="#94A3B8" strokeWidth="2.4" fill="none" strokeLinecap="round" />
    </g>
    {/* Lower lane: blazing competitor bursting across the line */}
    <line x1="34" y1="98" x2="210" y2="98" stroke={palette.primary} strokeWidth="2" className="ds-streak-burst" />
    <g transform="translate(0, 108)" className="ds-burst-runner">
      <g transform="rotate(16)">
        <circle cx="0" cy="-22" r="5.5" fill={palette.light} />
        <path d="M-4 -16 L4 -16 L2 2 L-4 2 Z" fill={palette.primary} />
        <line x1="0" y1="0" x2="10" y2="14" stroke={palette.light} strokeWidth="2.5" strokeLinecap="round" />
        <line x1="0" y1="0" x2="-10" y2="10" stroke={palette.secondary} strokeWidth="2.4" strokeLinecap="round" />
      </g>
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 24. "Every time you accept less than your standard, you train the world to offer less." */
export const SceneStandardsDoor: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="26%" lightRadius="62%" lightOpacity={0.4} />
    {/* Vertical side standards uprights */}
    <rect x="46" y="18" width="8" height="122" rx="2" fill="#182230" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
    <rect x="226" y="18" width="8" height="122" rx="2" fill="#182230" stroke="rgba(255,255,255,0.22)" strokeWidth="1" />
    {/* Notch ticks */}
    {[42, 68, 94].map((y) => (
      <g key={y}>
        <line x1="54" y1={y} x2="64" y2={y} stroke={palette.primary} strokeWidth="1.5" opacity="0.55" />
        <line x1="216" y1={y} x2="226" y2={y} stroke={palette.primary} strokeWidth="1.5" opacity="0.55" />
      </g>
    ))}
    {/* Rising high bar locking decisively at top notch */}
    <g className="ds-bar-raise">
      <line x1="50" y1="94" x2="230" y2="94" stroke={palette.accent} strokeWidth="4.2" strokeLinecap="round" />
      <line x1="50" y1="94" x2="230" y2="94" stroke={palette.light} strokeWidth="1.4" strokeLinecap="round" />
      <circle cx="50" cy="94" r="5" fill={palette.primary} />
      <circle cx="230" cy="94" r="5" fill={palette.primary} />
    </g>
    <line x1="20" y1="140" x2="260" y2="140" stroke="rgba(255,255,255,0.14)" strokeWidth="1" />
    <StageVignette uid={uid} />
  </svg>
);

/* 25. "Never mistake impatience for ambition. Deep rivers move quietly." */
export const SceneUnshakeablePendulum: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="64%" lightRadius="56%" lightOpacity={0.34} />
    {/* Subtle concentric depth arc */}
    <path d="M52 104 A94 94 0 0 0 228 104" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1.2" strokeDasharray="3 7" />
    {/* Short jittering impatience ticks at top */}
    <g opacity="0.35" className="ds-fade-out-mid">
      {[84, 102, 178, 196].map((x) => (
        <line key={x} x1={x} y1="18" x2={x} y2="30" stroke={palette.secondary} strokeWidth="1.5" />
      ))}
    </g>
    {/* Calm majestic pendulum */}
    <g transform="translate(140, 14)" className="ds-pendulum-arc">
      <line x1="0" y1="0" x2="0" y2="96" stroke={palette.secondary} strokeWidth="1.8" />
      <circle cx="0" cy="98" r="14" fill="#182030" stroke={palette.primary} strokeWidth="2.4" />
      <circle cx="0" cy="98" r="5" fill={palette.light} />
    </g>
    <circle cx="140" cy="14" r="3.5" fill={palette.primary} />
    <StageVignette uid={uid} />
  </svg>
);

/* 26. "You have survived every bad day you thought would break you. Keep moving." */
export const SceneSecondWindDawn: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="80%" lightY="64%" lightRadius="66%" lightOpacity={0.54} />
    {/* Storm rain retreating on far left */}
    {[24, 48, 74].map((x, i) => (
      <line key={x} x1={x} y1="10" x2={x - 14} y2="70" stroke={palette.accent} strokeWidth="1.2" opacity="0.35" className="ds-rain-fall" style={{ animationDelay: `${i * 0.25}s` }} />
    ))}
    {/* Dawn sun breaking on right horizon */}
    <circle cx="226" cy="94" r="24" fill={palette.secondary} opacity="0.9" className="ds-sun-horizon" />
    {/* Ridged terrain stretching from valley to bright crest */}
    <path d="M0 116 L52 132 L116 98 L168 112 L226 88 L280 96 V156 H0 Z" fill="#171620" stroke={palette.primary} strokeWidth="1.2" strokeOpacity="0.45" />
    {/* Walking forward into morning light */}
    <g transform="translate(0, 96)" className="ds-walk-dawn">
      <circle cx="0" cy="-22" r="4.6" fill={palette.light} />
      <line x1="0" y1="-17" x2="0" y2="-3" stroke={palette.light} strokeWidth="2.6" strokeLinecap="round" />
      <line x1="0" y1="-3" x2="-4" y2="7" stroke={palette.light} strokeWidth="2.2" strokeLinecap="round" />
      <line x1="0" y1="-3" x2="4" y2="7" stroke={palette.light} strokeWidth="2.2" strokeLinecap="round" />
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 27. "Today is the only day you actually own. Don’t leave it half-lived." */
export const SceneSunsetNoRefunds: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="32%" lightRadius="68%" lightOpacity={0.48} />
    {/* Horizon dome arc */}
    <path d="M28 122 A112 96 0 0 1 252 122" fill="none" stroke="rgba(255,255,255,0.20)" strokeWidth="1.4" strokeDasharray="4 6" />
    <line x1="0" y1="122" x2="280" y2="122" stroke={palette.primary} strokeWidth="1.4" opacity="0.55" />
    {/* Hour tick markers */}
    {[48, 86, 140, 194, 232].map((x, i) => (
      <circle key={x} cx={x} cy={[92, 54, 26, 54, 92][i]} r="2" fill={palette.secondary} opacity="0.55" />
    ))}
    {/* Sun sweeping from dawn across zenith */}
    <g transform="translate(140, 122)">
      <g className="ds-sun-arc">
        <circle cx="-112" cy="0" r="24" fill={palette.primary} opacity="0.26" />
        <circle cx="-112" cy="0" r="11" fill={palette.secondary} />
        <circle cx="-112" cy="0" r="6" fill={palette.light} />
      </g>
    </g>
    <text x="140" y="142" textAnchor="middle" fill={palette.light} fontSize="10" fontWeight="600" letterSpacing="2" opacity="0.7">TODAY</text>
    <StageVignette uid={uid} />
  </svg>
);

/* 28. "Small daily proof beats dramatic promises every single year." */
export const SceneOnePercentStairs: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="78%" lightY="26%" lightRadius="62%" lightOpacity={0.44} />
    {/* Baseline chart frame */}
    <line x1="28" y1="130" x2="256" y2="130" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" />
    <line x1="28" y1="22" x2="28" y2="130" stroke="rgba(255,255,255,0.16)" strokeWidth="1.2" />
    {/* Erratic flashy spike that crashes straight back flat */}
    <path d="M28 130 L52 46 L74 130 L108 130" fill="none" stroke={palette.accent} strokeWidth="2.2" strokeDasharray="4 3" opacity="0.55" className="ds-fade-out-mid" />
    {/* Calm exponential compound curve rising cleanly higher */}
    <path
      d="M28 128 C98 126 154 112 198 72 C222 50 238 34 252 18"
      fill="none"
      stroke={palette.primary}
      strokeWidth="3.6"
      strokeLinecap="round"
      strokeDasharray="280"
      className="ds-path-escape"
    />
    <circle cx="252" cy="18" r="10" fill={palette.primary} opacity="0.28" className="ds-fade-late" />
    <circle cx="252" cy="18" r="4" fill={palette.light} className="ds-fade-late" />
    <StageVignette uid={uid} />
  </svg>
);

/* 29. "Move so steadily that doubt runs out of breath trying to follow you." */
export const SceneNoApplauseWalk: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="76%" lightY="56%" lightRadius="62%" lightOpacity={0.38} />
    {/* Swirling doubt rings stalling left */}
    <g transform="translate(56, 78)" className="ds-noise-fade">
      <circle r="22" fill="none" stroke="rgba(255,255,255,0.22)" strokeWidth="1.2" strokeDasharray="5 6" className="animate-lu-spin-slow" />
      <circle r="34" fill="none" stroke="rgba(255,255,255,0.14)" strokeWidth="1" strokeDasharray="3 8" className="animate-lu-spin-reverse" />
    </g>
    {/* Clean open horizon path */}
    <line x1="0" y1="120" x2="280" y2="120" stroke={palette.primary} strokeWidth="1.8" opacity="0.58" />
    {/* Unbothered composed silhouette gliding smoothly rightward */}
    <g transform="translate(0, 112)" className="ds-glide-right">
      <circle cx="0" cy="-32" r="6" fill={palette.light} />
      <path d="M-8 -22 L8 -22 L6 2 L-6 2 Z" fill={palette.primary} />
      <line x1="-2" y1="2" x2="-6" y2="8" stroke={palette.light} strokeWidth="2.4" strokeLinecap="round" />
      <line x1="2" y1="2" x2="6" y2="8" stroke={palette.light} strokeWidth="2.4" strokeLinecap="round" />
    </g>
    <StageVignette uid={uid} />
  </svg>
);

/* 30. "Build a life so undeniable that your past doubts sound ridiculous." */
export const SceneLaunchIgnition: React.FC<SceneRenderProps> = ({ palette, uid, durationSec }) => (
  <svg viewBox="0 0 280 156" className="w-full h-full ds-svg" style={sceneTiming(durationSec)} aria-hidden="true">
    <StageBackdrop palette={palette} uid={uid} lightX="50%" lightY="78%" lightRadius="64%" lightOpacity={0.44} />
    {/* Crisp starfield */}
    {[
      [34, 24], [82, 18], [198, 22], [242, 34], [58, 52], [220, 62],
    ].map(([cx, cy], i) => (
      <circle key={i} cx={cx} cy={cy} r={i % 2 === 0 ? 1.6 : 1.1} fill={palette.light} opacity="0.65" />
    ))}
    {/* Ground gantry pad */}
    <line x1="0" y1="138" x2="280" y2="138" stroke="rgba(255,255,255,0.18)" strokeWidth="1.2" />
    <rect x="118" y="130" width="44" height="8" rx="1" fill="#1F2436" />
    {/* Ascending craft + controlled golden plume */}
    <g transform="translate(140, 118)" className="ds-rocket-launch">
      {/* Plume */}
      <polygon points="-7,12 7,12 0,48" fill={palette.primary} opacity="0.88" className="animate-lu-breathe" />
      <polygon points="-4,12 4,12 0,34" fill={palette.light} opacity="0.92" />
      {/* Body */}
      <path d="M0 -34 C8 -20 9 -4 9 10 L-9 10 C-9 -4 -8 -20 0 -34 Z" fill={palette.light} />
      <polygon points="-9,2 -17,12 -9,10" fill={palette.primary} />
      <polygon points="9,2 17,12 9,10" fill={palette.primary} />
      <circle cx="0" cy="-12" r="3" fill={palette.bgTop} />
    </g>
    {/* Venting launch cloud puff */}
    <ellipse cx="140" cy="136" rx="46" ry="8" fill={palette.primary} opacity="0.28" className="ds-fade-late" />
    <StageVignette uid={uid} />
  </svg>
);
