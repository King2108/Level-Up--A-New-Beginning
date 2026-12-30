import React from 'react';

interface ExerciseDiagramProps {
  name: string;
  muscleGroup: string;
  accent?: string;
  className?: string;
}

type MovementPattern =
  | 'bench'
  | 'pushup'
  | 'pullup'
  | 'row'
  | 'squat'
  | 'hinge'
  | 'overhead'
  | 'curl'
  | 'tricep'
  | 'plank'
  | 'hang'
  | 'kettlebell'
  | 'crunch'
  | 'dip'
  | 'lunge';

function classifyPattern(name: string, muscleGroup: string): MovementPattern {
  const n = name.toLowerCase();
  if (/(crunch|sit[- ]?up|woodchopper|twist)/i.test(n)) return 'crunch';
  if (/(push[- ]?up|pike)/i.test(n)) return 'pushup';
  if (/(pull[- ]?up|chin[- ]?up|lat pulldown)/i.test(n)) return 'pullup';
  if (/(dip)/i.test(n)) return 'dip';
  if (/(hang|dead hang)/i.test(n)) return 'hang';
  if (/(plank|side plank|hollow)/i.test(n)) return 'plank';
  if (/(bench|fly)/i.test(n)) return 'bench';
  if (/(row)/i.test(n)) return 'row';
  if (/(squat|leg press|calf)/i.test(n)) return 'squat';
  if (/(lunge|split squat)/i.test(n)) return 'lunge';
  if (/(deadlift|rdl|hinge|swing)/i.test(n)) return 'hinge';
  if (/(kettlebell)/i.test(n)) return 'kettlebell';
  if (/(overhead|shoulder press|lateral raise|face pull)/i.test(n)) return 'overhead';
  if (/(curl)/i.test(n)) return 'curl';
  if (/(tricep|pushdown|extension)/i.test(n)) return 'tricep';

  const mg = muscleGroup.toLowerCase();
  if (mg.includes('chest')) return 'bench';
  if (mg.includes('back')) return 'row';
  if (mg.includes('leg')) return 'squat';
  if (mg.includes('shoulder')) return 'overhead';
  if (mg.includes('core')) return 'crunch';
  return 'curl';
}

export const ExerciseDiagram: React.FC<ExerciseDiagramProps> = ({
  name,
  muscleGroup,
  accent = '#F97316',
  className = 'w-14 h-14',
}) => {
  const pattern = classifyPattern(name, muscleGroup);

  return (
    <svg
      viewBox="0 0 64 64"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className={`${className} shrink-0`}
    >
      <rect
        x="2"
        y="2"
        width="60"
        height="60"
        rx="14"
        fill="var(--surface-2)"
        stroke="var(--border)"
        strokeWidth="1.5"
      />

      {/* 1. BENCH PRESS */}
      {pattern === 'bench' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="44" x2="52" y2="44" stroke="#64748B" strokeWidth="2" />
          <line x1="20" y1="44" x2="20" y2="52" stroke="#64748B" strokeWidth="2" />
          <line x1="44" y1="44" x2="44" y2="52" stroke="#64748B" strokeWidth="2" />
          <circle cx="16" cy="38" r="4" fill="#FFFFFF" />
          <path d="M20 39 L40 39" stroke="#FFFFFF" stroke-width="3" />
          <path d="M28 36 L36 36" stroke={accent} strokeWidth="5" strokeLinecap="round" />
          <path d="M20 39 L26 28 L32 22" stroke="#FFFFFF" strokeWidth="3" />
          <path d="M40 39 L38 28 L32 22" stroke="#FFFFFF" strokeWidth="3" />
          <line x1="14" y1="22" x2="50" y2="22" stroke="#64748B" strokeWidth="2" />
        </g>
      )}

      {/* 2. PUSH-UP */}
      {pattern === 'pushup' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="10" y1="50" x2="54" y2="50" stroke="#64748B" strokeWidth="2" />
          <circle cx="48" cy="26" r="4" fill="#FFFFFF" />
          <path d="M16 44 L44 32" stroke="#FFFFFF" stroke-width="3" />
          <path d="M30 38 L38 42" stroke={accent} strokeWidth="5" strokeLinecap="round" />
          <path d="M44 32 L44 50" stroke="#FFFFFF" stroke-width="3" />
          <path d="M16 44 L14 50" stroke="#FFFFFF" stroke-width="3" />
        </g>
      )}

      {/* 3. PULL-UP */}
      {pattern === 'pullup' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="10" y1="14" x2="54" y2="14" stroke="#64748B" strokeWidth="2" />
          <circle cx="32" cy="20" r="4" fill="#FFFFFF" />
          <path d="M22 14 L28 28" stroke="#FFFFFF" stroke-width="3" />
          <path d="M42 14 L36 28" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 24 L32 42" stroke="#FFFFFF" stroke-width="3" />
          <path d="M28 28 L36 28" stroke={accent} strokeWidth="5" strokeLinecap="round" />
          <path d="M32 42 L28 52" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 42 L36 52" stroke="#FFFFFF" stroke-width="3" />
        </g>
      )}

      {/* 4. DIPS */}
      {pattern === 'dip' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="16" y1="18" x2="16" y2="50" stroke="#64748B" strokeWidth="2" />
          <line x1="48" y1="18" x2="48" y2="50" stroke="#64748B" strokeWidth="2" />
          <circle cx="32" cy="22" r="4" fill="#FFFFFF" />
          <path d="M20 26 L44 26" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 26 L32 44" stroke="#FFFFFF" stroke-width="3" />
          <path d="M28 32 L36 32" stroke={accent} strokeWidth="5" strokeLinecap="round" />
          <path d="M32 44 L28 52" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 44 L36 52" stroke="#FFFFFF" stroke-width="3" />
        </g>
      )}

      {/* 5. DEAD HANG */}
      {pattern === 'hang' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="14" x2="52" y2="14" stroke="#64748B" strokeWidth="2" />
          <circle cx="32" cy="24" r="4" fill="#FFFFFF" />
          <path d="M26 14 L28 28" stroke={accent} strokeWidth="3" />
          <path d="M38 14 L36 28" stroke={accent} strokeWidth="3" />
          <path d="M32 28 L32 44" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 44 L30 52" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 44 L34 52" stroke="#FFFFFF" stroke-width="3" />
        </g>
      )}

      {/* 6. PLANK HOLD */}
      {pattern === 'plank' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="10" y1="48" x2="54" y2="48" stroke="#64748B" strokeWidth="2" />
          <circle cx="48" cy="30" r="4" fill="#FFFFFF" />
          <path d="M14 44 L44 34" stroke="#FFFFFF" stroke-width="3" />
          <path d="M28 32 L38 36" stroke={accent} strokeWidth="5" strokeLinecap="round" />
          <path d="M44 34 L46 48" stroke="#FFFFFF" stroke-width="3" />
          <path d="M14 44 L18 48" stroke="#FFFFFF" stroke-width="3" />
        </g>
      )}

      {/* 7. CRUNCHES */}
      {pattern === 'crunch' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="48" x2="52" y2="48" stroke="#64748B" strokeWidth="2" />
          <circle cx="22" cy="34" r="4" fill="#FFFFFF" />
          <path d="M22 38 Q 34 26 44 40" stroke="#FFFFFF" stroke-width="3" fill="none" />
          <path d="M30 32 L38 36" stroke={accent} strokeWidth="5" strokeLinecap="round" />
          <path d="M44 40 L48 48 L40 48" stroke="#FFFFFF" stroke-width="3" fill="none" />
        </g>
      )}

      {/* 8. ROW */}
      {pattern === 'row' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="50" x2="52" y2="50" stroke="#64748B" strokeWidth="2" />
          <circle cx="44" cy="22" r="4" fill="#FFFFFF" />
          <path d="M22 36 L42 26" stroke="#FFFFFF" stroke-width="3" />
          <path d="M26 30 L36 34" stroke={accent} strokeWidth="5" strokeLinecap="round" />
          <path d="M22 36 L18 50" stroke="#FFFFFF" stroke-width="3" />
          <path d="M22 36 L28 50" stroke="#FFFFFF" stroke-width="3" />
          <path d="M36 30 L38 42" stroke="#FFFFFF" stroke-width="3" />
        </g>
      )}

      {/* 9. SQUAT */}
      {pattern === 'squat' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="52" x2="52" y2="52" stroke="#64748B" strokeWidth="2" />
          <circle cx="32" cy="18" r="4" fill="#FFFFFF" />
          <path d="M32 22 L24 36" stroke="#FFFFFF" stroke-width="3" />
          <path d="M24 36 L40 36" stroke={accent} strokeWidth="5" strokeLinecap="round" />
          <path d="M40 36 L36 50" stroke="#FFFFFF" stroke-width="3" />
          <path d="M24 22 L18 18" stroke="#64748B" strokeWidth="2" />
          <path d="M40 22 L46 18" stroke="#64748B" strokeWidth="2" />
          <line x1="16" y1="18" x2="48" y2="18" stroke="#64748B" strokeWidth="2" />
        </g>
      )}

      {/* 10. LUNGE */}
      {pattern === 'lunge' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="50" x2="52" y2="50" stroke="#64748B" strokeWidth="2" />
          <circle cx="32" cy="18" r="4" fill="#FFFFFF" />
          <path d="M32 22 L32 38" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 38 L20 48" stroke={accent} strokeWidth="4" strokeLinecap="round" />
          <path d="M32 38 L44 48" stroke="#FFFFFF" stroke-width="3" />
        </g>
      )}

      {/* 11. HINGE / DEADLIFT */}
      {pattern === 'hinge' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="52" x2="52" y2="52" stroke="#64748B" strokeWidth="2" />
          <circle cx="44" cy="24" r="4" fill="#FFFFFF" />
          <path d="M22 34 L42 26" stroke="#FFFFFF" stroke-width="3" />
          <path d="M24 32 L30 36" stroke={accent} strokeWidth="5" strokeLinecap="round" />
          <path d="M22 34 L25 50" stroke="#FFFFFF" stroke-width="3" />
          <path d="M40 30 L38 46" stroke="#FFFFFF" stroke-width="3" />
          <circle cx="38" cy="48" r="3" fill="#64748B" />
        </g>
      )}

      {/* 12. OVERHEAD PRESS */}
      {pattern === 'overhead' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="14" y1="16" x2="50" y2="16" stroke="#64748B" strokeWidth="2" />
          <circle cx="32" cy="24" r="4" fill="#FFFFFF" />
          <path d="M32 28 L32 44" stroke="#FFFFFF" stroke-width="3" />
          <path d="M28 26 L36 26" stroke={accent} strokeWidth="5" strokeLinecap="round" />
          <path d="M32 28 L24 16" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 28 L40 16" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 44 L28 52" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 44 L36 52" stroke="#FFFFFF" stroke-width="3" />
        </g>
      )}

      {/* 13. BICEP CURL */}
      {pattern === 'curl' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <circle cx="32" cy="18" r="4" fill="#FFFFFF" />
          <path d="M32 22 L32 42" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 42 L28 52" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 42 L36 52" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 26 L38 34 L43 26" stroke="#FFFFFF" stroke-width="3" />
          <circle cx="43" cy="24" r="3.5" fill={accent} />
        </g>
      )}

      {/* 14. TRICEP EXTENSION */}
      {pattern === 'tricep' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="16" y1="20" x2="48" y2="20" stroke="#64748B" strokeWidth="2" />
          <circle cx="32" cy="24" r="4" fill="#FFFFFF" />
          <path d="M32 28 L32 44" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 28 L38 20 L42 28" stroke="#FFFFFF" stroke-width="3" />
          <circle cx="42" cy="30" r="3.5" fill={accent} />
          <path d="M32 44 L28 52" stroke="#FFFFFF" stroke-width="3" />
          <path d="M32 44 L36 52" stroke="#FFFFFF" stroke-width="3" />
        </g>
      )}

      {/* 15. KETTLEBELL SWING */}
      {pattern === 'kettlebell' && (
        <g strokeLinecap="round" strokeLinejoin="round">
          <line x1="12" y1="52" x2="52" y2="52" stroke="#64748B" strokeWidth="2" />
          <circle cx="30" cy="20" r="4" fill="#FFFFFF" />
          <path d="M26 34 L30 24" stroke="#FFFFFF" stroke-width="3" />
          <path d="M26 34 L22 50" stroke="#FFFFFF" stroke-width="3" />
          <path d="M26 34 L30 50" stroke="#FFFFFF" stroke-width="3" />
          <path d="M30 26 L44 32" stroke="#FFFFFF" stroke-width="3" />
          <circle cx="46" cy="34" r="4.5" fill={accent} />
        </g>
      )}
    </svg>
  );
};
