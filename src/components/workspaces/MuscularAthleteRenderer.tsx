import React from 'react';
import type {
  ArrowSpec,
  MuscleZoneId,
  PoseFrame,
  PoseJoints,
  PropKind,
  Pt,
} from '../../data/visualTypes';

interface MuscularAthleteProps {
  uid: string;
  view: 'side' | 'front' | 'back' | 'diagonal';
  frame: PoseFrame;
  primaryMuscles: MuscleZoneId[];
  secondaryMuscles: MuscleZoneId[];
  markerId: string;
  renderEquipment: (props: PropKind[] | undefined, j: PoseJoints, loadAt?: Pt) => React.ReactNode;
  renderArrows: (arrows: ArrowSpec[] | undefined, color: string, markerId: string) => React.ReactNode;
  renderBreathWave: (wave: PoseFrame['breathWave']) => React.ReactNode;
  renderOrbit: (orbit: PoseFrame['orbit'], color: string) => React.ReactNode;
}

const INK = '#0B1120';
const SKIN_HI = '#F7C99C';
const SKIN_MID = '#D08853';
const SKIN_SHADOW = '#8C4B2A';
const SKIN_DEEP = '#4E2413';
const SKIN_RIM = '#FFEDD5';
const SHORTS_BASE = '#1E293B';
const SHORTS_SHADE = '#0F172A';
const SHORTS_TRIM = '#F97316';
const HAIR_INK = '#111827';
const PRIMARY_HOT = '#F97316';
const PRIMARY_CORE = '#EA580C';
const PRIMARY_DEEP = '#9A3412';
const PRIMARY_GLOW_HI = '#FED7AA';
const SECONDARY_AMBER = '#F59E0B';
const SECONDARY_DEEP = '#B45309';

const FOREGROUND_PROPS = new Set<PropKind>([
  'barbell_hands',
  'barbell_shoulders',
  'barbell_hips',
  'dumbbells',
  'kettlebell',
  'ab_wheel',
  'jump_rope',
  'band_horizontal',
  'band_feet',
]);

function add(a: Pt, b: Pt): Pt {
  return [a[0] + b[0], a[1] + b[1]];
}

function sub(a: Pt, b: Pt): Pt {
  return [a[0] - b[0], a[1] - b[1]];
}

function scale(v: Pt, s: number): Pt {
  return [v[0] * s, v[1] * s];
}

function mid(a: Pt, b: Pt): Pt {
  return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2];
}

function lerp(a: Pt, b: Pt, t: number): Pt {
  return [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t];
}

function len(v: Pt): number {
  return Math.hypot(v[0], v[1]);
}

function dot(a: Pt, b: Pt): number {
  return a[0] * b[0] + a[1] * b[1];
}

function norm(v: Pt, fallback: Pt = [1, 0]): Pt {
  const l = len(v);
  if (l < 0.001) return fallback;
  return [v[0] / l, v[1] / l];
}

function perp(u: Pt): Pt {
  return [-u[1], u[0]];
}

function fmt(p: Pt): string {
  return `${p[0].toFixed(2)} ${p[1].toFixed(2)}`;
}

function dist(a: Pt, b: Pt): number {
  return Math.hypot(b[0] - a[0], b[1] - a[1]);
}

/**
 * Determine which perpendicular side of the torso corresponds to the athlete's
 * anterior (chest/abs/quads) plane in side-profile poses.
 */
function getSideAnteriorNormal(j: PoseJoints): Pt {
  const shM = mid(j.shL, j.shR);
  const hipM = mid(j.hipL, j.hipR);
  const torsoDir = norm(sub(hipM, shM), [0, 1]);
  const n1 = perp(torsoDir);
  const n2: Pt = [-n1[0], -n1[1]];

  const wrM = mid(j.wrL, j.wrR);
  const armReach = sub(wrM, shM);
  const hipToAn = sub(j.anR, j.hipR);
  const hipToKn = sub(j.knR, j.hipR);
  const kneeProj = sub(hipToKn, scale(norm(hipToAn, [0, 1]), dot(hipToKn, norm(hipToAn, [0, 1]))));

  const horizontal = Math.abs(torsoDir[0]) > Math.abs(torsoDir[1]) * 1.15;
  const weightArm = horizontal ? 1.45 : 0.85;
  const weightKnee = horizontal ? 0.5 : 1.35;

  const s1 = dot(n1, armReach) * weightArm + dot(n1, kneeProj) * weightKnee;
  const s2 = dot(n2, armReach) * weightArm + dot(n2, kneeProj) * weightKnee;
  if (Math.abs(s1 - s2) < 0.35) {
    // Fallback toward head offset / right side
    return n1[0] >= 0 ? n1 : n2;
  }
  return s1 >= s2 ? n1 : n2;
}

type MuscleState = 'primary' | 'secondary' | 'none';

function muscleState(
  zones: MuscleZoneId[],
  primary: MuscleZoneId[],
  secondary: MuscleZoneId[]
): MuscleState {
  if (zones.some((z) => primary.includes(z))) return 'primary';
  if (zones.some((z) => secondary.includes(z))) return 'secondary';
  return 'none';
}

interface LimbSpec {
  a: Pt;
  b: Pt;
  rStart: number;
  rMidFront: number;
  rMidBack: number;
  rEnd: number;
  /** Optional anterior normal override (used for quads/biceps orientation) */
  frontDir?: Pt;
  peakT?: number;
  dim?: boolean;
  /** Separate anatomical belly highlight */
  frontState?: MuscleState;
  backState?: MuscleState;
  /** Draw internal muscular separation crease */
  showSplit?: boolean;
  /** Draw striation notches inside lit belly */
  showStriations?: boolean;
  /** Outline stroke width */
  strokeW?: number;
  /** Tint the whole limb as clothing (compression shorts thigh cuff) */
  isShortsCuff?: boolean;
}

function renderSculptedLimb(spec: LimbSpec, key: string) {
  const {
    a,
    b,
    rStart,
    rMidFront,
    rMidBack,
    rEnd,
    frontDir,
    peakT = 0.42,
    dim = false,
    frontState = 'none',
    backState = 'none',
    showSplit = true,
    showStriations = false,
    strokeW = 1.15,
    isShortsCuff = false,
  } = spec;

  const d = sub(b, a);
  const segLen = Math.max(2.2, len(d));
  const u = norm(d, [0, 1]);
  let n = perp(u);
  if (frontDir && dot(n, frontDir) < 0) {
    n = [-n[0], -n[1]];
  }

  const pStartF = add(a, scale(n, rStart));
  const pStartB = add(a, scale(n, -rStart * 0.92));
  const pEndF = add(b, scale(n, rEnd));
  const pEndB = add(b, scale(n, -rEnd * 0.92));

  const c1F = add(lerp(a, b, Math.max(0.18, peakT - 0.14)), scale(n, rMidFront));
  const c2F = add(lerp(a, b, Math.min(0.84, peakT + 0.2)), scale(n, rMidFront * 0.88));
  const c1B = add(lerp(a, b, Math.max(0.2, peakT - 0.1)), scale(n, -rMidBack));
  const c2B = add(lerp(a, b, Math.min(0.82, peakT + 0.24)), scale(n, -rMidBack * 0.82));

  const capStart = add(a, scale(u, -Math.min(1.6, rStart * 0.48)));
  const capEnd = add(b, scale(u, Math.min(1.3, rEnd * 0.45)));

  const outlinePath = [
    `M${fmt(pStartB)}`,
    `Q${fmt(capStart)} ${fmt(pStartF)}`,
    `C${fmt(c1F)}, ${fmt(c2F)}, ${fmt(pEndF)}`,
    `Q${fmt(capEnd)} ${fmt(pEndB)}`,
    `C${fmt(c2B)}, ${fmt(c1B)}, ${fmt(pStartB)}`,
    'Z',
  ].join(' ');

  const baseFill = isShortsCuff
    ? dim
      ? SHORTS_SHADE
      : SHORTS_BASE
    : dim
      ? '#A96B42'
      : SKIN_MID;

  // Cel shadow along posterior edge
  const shadowMid1 = add(lerp(a, b, 0.34), scale(n, -rMidBack * 0.18));
  const shadowMid2 = add(lerp(a, b, 0.68), scale(n, -rMidBack * 0.1));
  const shadowPath = [
    `M${fmt(lerp(a, pStartB, 0.45))}`,
    `C${fmt(shadowMid1)}, ${fmt(shadowMid2)}, ${fmt(lerp(b, pEndB, 0.4))}`,
    `L${fmt(pEndB)}`,
    `C${fmt(c2B)}, ${fmt(c1B)}, ${fmt(pStartB)}`,
    'Z',
  ].join(' ');

  // Muscle highlight / active belly overlays
  const bellyOverlay = (side: 'front' | 'back', st: MuscleState) => {
    if (st === 'none' || isShortsCuff) return null;
    const sgn = side === 'front' ? 1 : -1;
    const rPeak = side === 'front' ? rMidFront : rMidBack;
    const fill = st === 'primary' ? PRIMARY_CORE : SECONDARY_AMBER;
    const edge = st === 'primary' ? PRIMARY_DEEP : SECONDARY_DEEP;
    const op = dim ? (st === 'primary' ? 0.72 : 0.48) : st === 'primary' ? 0.92 : 0.66;

    const p0 = add(lerp(a, b, 0.16), scale(n, sgn * rStart * 0.18));
    const p1 = add(lerp(a, b, 0.8), scale(n, sgn * rEnd * 0.18));
    const cp1 = add(lerp(a, b, peakT - 0.1), scale(n, sgn * rPeak * 0.92));
    const cp2 = add(lerp(a, b, peakT + 0.18), scale(n, sgn * rPeak * 0.82));
    const in1 = add(lerp(a, b, 0.62), scale(n, sgn * rPeak * 0.04));
    const in2 = add(lerp(a, b, 0.34), scale(n, sgn * rPeak * 0.02));

    const striStart = add(lerp(a, b, peakT - 0.1), scale(n, sgn * rPeak * 0.3));
    const striEnd = add(lerp(a, b, peakT + 0.14), scale(n, sgn * rPeak * 0.62));
    const hiStart = add(lerp(a, b, peakT - 0.18), scale(n, sgn * rPeak * 0.52));
    const hiEnd = add(lerp(a, b, peakT + 0.14), scale(n, sgn * rPeak * 0.42));

    return (
      <g key={`${key}_${side}`} opacity={op}>
        <path
          d={`M${fmt(p0)} C${fmt(cp1)}, ${fmt(cp2)}, ${fmt(p1)} C${fmt(in1)}, ${fmt(in2)}, ${fmt(p0)} Z`}
          fill={fill}
          stroke={edge}
          strokeWidth="0.4"
        />
        {st === 'primary' && (
          <path
            d={`M${fmt(hiStart)} Q${fmt(add(lerp(a, b, peakT), scale(n, sgn * rPeak * 0.68)))} ${fmt(hiEnd)}`}
            stroke={PRIMARY_GLOW_HI}
            strokeWidth="0.6"
            strokeLinecap="round"
            fill="none"
            opacity="0.85"
          />
        )}
        {showStriations && segLen > 6.5 && (
          <line
            x1={striStart[0]}
            y1={striStart[1]}
            x2={striEnd[0]}
            y2={striEnd[1]}
            stroke={edge}
            strokeWidth="0.38"
            strokeLinecap="round"
            opacity="0.72"
          />
        )}
      </g>
    );
  };

  // Specular skin rim highlight along anterior belly
  const rimA = add(lerp(a, b, Math.max(0.18, peakT - 0.2)), scale(n, rMidFront * 0.58));
  const rimC = add(lerp(a, b, peakT), scale(n, rMidFront * 0.72));
  const rimB = add(lerp(a, b, Math.min(0.8, peakT + 0.22)), scale(n, rMidFront * 0.46));

  // Separation crease down center of muscle
  const splitA = add(lerp(a, b, 0.2), scale(n, 0.12));
  const splitB = add(lerp(a, b, 0.76), scale(n, 0.08));

  return (
    <g key={key}>
      <path d={outlinePath} fill={baseFill} />
      {/* Cel-shaded shadow contour */}
      {!isShortsCuff && (
        <path
          d={shadowPath}
          fill={dim ? SKIN_DEEP : SKIN_SHADOW}
          opacity={dim ? 0.58 : 0.62}
        />
      )}
      {isShortsCuff && (
        <path
          d={shadowPath}
          fill={SHORTS_SHADE}
          opacity="0.72"
        />
      )}
      {/* Sculpted muscle activation bellies */}
      {bellyOverlay('back', backState)}
      {bellyOverlay('front', frontState)}
      {/* Warm specular highlight streak */}
      {!isShortsCuff && !dim && (
        <path
          d={`M${fmt(rimA)} Q${fmt(rimC)} ${fmt(rimB)}`}
          stroke={frontState === 'primary' ? PRIMARY_GLOW_HI : SKIN_HI}
          strokeWidth="0.7"
          strokeLinecap="round"
          fill="none"
          opacity="0.78"
        />
      )}
      {/* Anatomical muscle separation groove */}
      {showSplit && !isShortsCuff && segLen > 6 && (
        <path
          d={`M${fmt(splitA)} Q${fmt(add(lerp(a, b, 0.48), scale(n, -0.35)))} ${fmt(splitB)}`}
          stroke={INK}
          strokeWidth="0.48"
          strokeLinecap="round"
          fill="none"
          opacity={dim ? 0.45 : 0.58}
        />
      )}
      {/* Shorts cuff trim stripe */}
      {isShortsCuff && (
        <line
          x1={pEndF[0]}
          y1={pEndF[1]}
          x2={pEndB[0]}
          y2={pEndB[1]}
          stroke={SHORTS_TRIM}
          strokeWidth="0.85"
          strokeLinecap="round"
          opacity="0.9"
        />
      )}
      {/* Bold comic ink outer outline */}
      <path
        d={outlinePath}
        fill="none"
        stroke={INK}
        strokeWidth={strokeW}
        strokeLinejoin="round"
        strokeLinecap="round"
      />
    </g>
  );
}

/** Sculpted 3D-looking capped shoulder deltoid with comic striation lines */
function renderDeltoid(
  pt: Pt,
  elbow: Pt,
  shMid: Pt,
  state: MuscleState,
  dim: boolean,
  radius: number,
  key: string
) {
  const outDir = norm(sub(pt, shMid), [1, 0]);
  const armDir = norm(sub(elbow, pt), [0, 1]);
  const center = add(pt, add(scale(outDir, 0.45), scale(armDir, 0.2)));

  const fill =
    state === 'primary'
      ? PRIMARY_CORE
      : state === 'secondary'
        ? SECONDARY_AMBER
        : dim
          ? '#A86A42'
          : SKIN_MID;
  const shade =
    state === 'primary'
      ? PRIMARY_DEEP
      : state === 'secondary'
        ? SECONDARY_DEEP
        : dim
          ? SKIN_DEEP
          : SKIN_SHADOW;
  const hi = state === 'primary' ? PRIMARY_GLOW_HI : SKIN_HI;

  const capAngle = (Math.atan2(armDir[1], armDir[0]) * 180) / Math.PI - 90;

  return (
    <g key={key} transform={`translate(${center[0].toFixed(2)} ${center[1].toFixed(2)}) rotate(${capAngle.toFixed(1)})`}>
      {/* Main rounded cannonball deltoid cap */}
      <path
        d={`M ${-radius} -0.5 C ${-radius * 1.05} ${-radius * 0.95}, ${radius * 1.05} ${-radius * 0.95}, ${radius} -0.5 C ${radius * 0.95} ${radius * 0.72}, ${radius * 0.42} ${radius * 1.15}, 0 ${radius * 1.24} C ${-radius * 0.42} ${radius * 1.15}, ${-radius * 0.95} ${radius * 0.72}, ${-radius} -0.5 Z`}
        fill={fill}
        stroke={INK}
        strokeWidth="1.05"
        strokeLinejoin="round"
      />
      {/* Lower-rear shadow crescent */}
      <path
        d={`M ${-radius * 0.88} 0.4 C ${-radius * 0.5} ${radius * 0.82}, ${radius * 0.55} ${radius * 0.85}, ${radius * 0.88} 0.2 C ${radius * 0.75} ${radius * 0.78}, ${radius * 0.3} ${radius * 1.12}, 0 ${radius * 1.18} C ${-radius * 0.35} ${radius * 1.1}, ${-radius * 0.78} ${radius * 0.7}, ${-radius * 0.88} 0.4 Z`}
        fill={shade}
        opacity={dim ? 0.6 : 0.72}
      />
      {/* Comic striation lines */}
      <path
        d={`M ${-radius * 0.42} ${-radius * 0.4} Q ${-radius * 0.22} ${radius * 0.25} 0 ${radius * 0.88}`}
        stroke={INK}
        strokeWidth="0.4"
        fill="none"
        opacity="0.42"
      />
      <path
        d={`M ${radius * 0.44} ${-radius * 0.35} Q ${radius * 0.24} ${radius * 0.25} 0.2 ${radius * 0.88}`}
        stroke={INK}
        strokeWidth="0.4"
        fill="none"
        opacity="0.36"
      />
      {/* Top specular highlight */}
      {!dim && (
        <path
          d={`M ${-radius * 0.52} ${-radius * 0.52} Q 0 ${-radius * 0.78} ${radius * 0.48} ${-radius * 0.48}`}
          stroke={hi}
          strokeWidth="0.65"
          strokeLinecap="round"
          fill="none"
          opacity="0.82"
        />
      )}
    </g>
  );
}

/** Clenched muscular athletic hand / fist */
function renderFist(wr: Pt, el: Pt, dim: boolean, key: string) {
  const dir = norm(sub(wr, el), [0, 1]);
  const pt = add(wr, scale(dir, 0.9));
  return (
    <g key={key}>
      <circle
        cx={pt[0]}
        cy={pt[1]}
        r={dim ? 1.85 : 2.05}
        fill={dim ? '#9E623C' : SKIN_MID}
        stroke={INK}
        strokeWidth="0.95"
      />
      {!dim && (
        <circle cx={pt[0] - 0.55} cy={pt[1] - 0.55} r="0.6" fill={SKIN_HI} opacity="0.7" />
      )}
    </g>
  );
}

/** Sculpted athletic training shoe anchored along movement plane */
function renderShoe(an: Pt, kn: Pt, toeDir: Pt, dim: boolean, key: string) {
  const dir = norm(toeDir, [1, 0]);
  const legDir = norm(sub(an, kn), [0, 1]);
  const heel = add(an, add(scale(dir, -1.7), scale(legDir, 0.9)));
  const toe = add(an, add(scale(dir, 3.6), scale(legDir, 1.3)));
  const top = add(an, scale(legDir, -0.5));
  const inst = add(an, add(scale(dir, 2.2), scale(legDir, 0.15)));

  const body = `M${fmt(heel)} L${fmt(toe)} Q${fmt(add(toe, scale(legDir, -0.95)))} ${fmt(inst)} L${fmt(top)} Z`;
  return (
    <g key={key} opacity={dim ? 0.78 : 1}>
      <path d={body} fill="#0F172A" stroke={INK} strokeWidth="0.9" strokeLinejoin="round" />
      <line
        x1={heel[0]}
        y1={heel[1]}
        x2={toe[0]}
        y2={toe[1]}
        stroke="#E2E8F0"
        strokeWidth="0.9"
        strokeLinecap="round"
      />
      <circle cx={heel[0] + dir[0] * 0.6} cy={heel[1] - 0.4} r="0.65" fill={PRIMARY_HOT} />
    </g>
  );
}

/** Sculpted heroic muscular neck & chiseled comic head */
function renderHeadAndNeck(
  head: Pt,
  shMid: Pt,
  view: MuscularAthleteProps['view'],
  antN: Pt,
  neckState: MuscleState,
  upperBackState: MuscleState
) {
  const upDir = norm(sub(head, shMid), [0, -1]);
  const rightDir = perp(upDir);
  const angle = (Math.atan2(upDir[1], upDir[0]) * 180) / Math.PI + 90;
  const isSide = view === 'side';
  const facingSign = isSide ? (dot(antN, rightDir) >= 0 ? 1 : -1) : 1;

  // Muscular trapezoid neck + traps yoke connecting shoulders seamlessly into skull
  const neckBaseL = add(shMid, scale(rightDir, isSide ? -2.9 : -4.4));
  const neckBaseR = add(shMid, scale(rightDir, isSide ? 2.9 : 4.4));
  const neckTopL = add(lerp(shMid, head, 0.56), scale(rightDir, -1.9));
  const neckTopR = add(lerp(shMid, head, 0.56), scale(rightDir, 1.9));

  const neckFill =
    neckState === 'primary'
      ? PRIMARY_CORE
      : neckState === 'secondary' || upperBackState === 'primary'
        ? '#D97736'
        : SKIN_MID;

  return (
    <g>
      {/* Thick muscular traps / neck bridge */}
      <path
        d={`M${fmt(neckBaseL)} Q${fmt(add(lerp(neckBaseL, neckTopL, 0.45), scale(rightDir, -0.7)))} ${fmt(neckTopL)} L${fmt(neckTopR)} Q${fmt(add(lerp(neckBaseR, neckTopR, 0.45), scale(rightDir, 0.7)))} ${fmt(neckBaseR)} Z`}
        fill={neckFill}
        stroke={INK}
        strokeWidth="1"
        strokeLinejoin="round"
      />
      {/* Sternocleidomastoid / trap contour line */}
      <line
        x1={lerp(neckTopL, neckTopR, isSide ? 0.55 : 0.35)[0]}
        y1={lerp(neckTopL, neckTopR, isSide ? 0.55 : 0.35)[1]}
        x2={lerp(neckBaseL, neckBaseR, 0.5)[0]}
        y2={lerp(neckBaseL, neckBaseR, 0.5)[1]}
        stroke={SKIN_SHADOW}
        strokeWidth="0.6"
        strokeLinecap="round"
      />

      {/* Sculpted angular comic athlete head */}
      <g transform={`translate(${head[0].toFixed(2)} ${head[1].toFixed(2)}) rotate(${angle.toFixed(1)})`}>
        {isSide ? (
          <g transform={`scale(${facingSign} 1)`}>
            {/* Cranium & chiseled jawline */}
            <path
              d="M -2.8 -3.8 C -0.4 -4.9, 3.2 -4.2, 3.5 -1.4 L 3.8 0.5 L 3.2 1.1 L 3.3 2.5 L 2.2 3.8 L -0.4 4.1 L -2.6 2.8 L -3.5 0.2 Z"
              fill={SKIN_MID}
              stroke={INK}
              strokeWidth="1.05"
              strokeLinejoin="round"
            />
            {/* Back-of-head cel shadow */}
            <path
              d="M -2.8 -3.6 C -3.8 -0.8, -3.2 2.2, -0.4 3.9 L 0.5 3.1 L -1.2 1.2 L -1.4 -2.2 Z"
              fill={SKIN_SHADOW}
              opacity="0.7"
            />
            {/* Athletic dark fade haircut cap */}
            <path
              d="M -3.1 -1.8 C -3.4 -4.4, -0.2 -5.2, 2.9 -4.0 L 3.3 -2.5 L 1.2 -2.9 L -0.8 -2.1 L -1.6 -0.2 L -2.7 0.2 Z"
              fill={HAIR_INK}
              stroke={INK}
              strokeWidth="0.65"
              strokeLinejoin="round"
            />
            {/* Strong brow ridge shadow */}
            <line x1="1.3" y1="-0.8" x2="3.2" y2="-0.6" stroke={INK} strokeWidth="0.65" strokeLinecap="round" />
            {/* Ear notch */}
            <path d="M -0.8 0.1 C -1.5 0.2, -1.5 1.4, -0.7 1.4" fill="none" stroke={INK} strokeWidth="0.55" />
            {/* Crown highlight */}
            <path d="M -1.1 -4.1 Q 0.8 -4.6 2.3 -3.7" stroke="#64748B" strokeWidth="0.55" strokeLinecap="round" fill="none" opacity="0.7" />
          </g>
        ) : view === 'back' ? (
          <g>
            <path
              d="M -3.4 -2.6 C -3.4 -4.9, 3.4 -4.9, 3.4 -2.6 L 3.2 1.8 L 1.8 3.9 L -1.8 3.9 L -3.2 1.8 Z"
              fill={SKIN_MID}
              stroke={INK}
              strokeWidth="1.05"
              strokeLinejoin="round"
            />
            <path
              d="M -3.3 -1.2 C -3.5 -4.9, 3.5 -4.9, 3.3 -1.2 L 2.2 0.8 L -2.2 0.8 Z"
              fill={HAIR_INK}
              stroke={INK}
              strokeWidth="0.6"
            />
            <path d="M -1.8 -3.8 Q 0 -4.5 1.8 -3.8" stroke="#64748B" strokeWidth="0.55" fill="none" opacity="0.65" />
          </g>
        ) : (
          <g>
            {/* Front heroic angular jawline */}
            <path
              d="M -3.4 -2.4 C -3.4 -4.8, 3.4 -4.8, 3.4 -2.4 L 3.1 1.6 L 1.9 3.6 L 0 4.3 L -1.9 3.6 L -3.1 1.6 Z"
              fill={SKIN_MID}
              stroke={INK}
              strokeWidth="1.05"
              strokeLinejoin="round"
            />
            {/* Cheek / jaw shadow */}
            <path
              d="M -2.8 0.4 L -1.9 3.4 L 0 4.1 L 1.9 3.4 L 2.8 0.4 L 1.9 2.2 L 0 2.9 L -1.9 2.2 Z"
              fill={SKIN_SHADOW}
              opacity="0.52"
            />
            {/* Athletic dark cropped hair */}
            <path
              d="M -3.4 -1.6 C -3.7 -4.9, 3.7 -4.9, 3.4 -1.6 L 2.6 -2.4 L 0.2 -1.9 L -2.5 -2.4 Z"
              fill={HAIR_INK}
              stroke={INK}
              strokeWidth="0.65"
              strokeLinejoin="round"
            />
            {/* Brow shadow line */}
            <line x1="-2.2" y1="-0.4" x2="-0.5" y2="-0.2" stroke={INK} strokeWidth="0.6" strokeLinecap="round" />
            <line x1="2.2" y1="-0.4" x2="0.5" y2="-0.2" stroke={INK} strokeWidth="0.6" strokeLinecap="round" />
            {/* Forehead highlight */}
            <path d="M -1.5 -1.4 Q 0 -1.9 1.5 -1.4" stroke={SKIN_HI} strokeWidth="0.6" strokeLinecap="round" fill="none" opacity="0.7" />
          </g>
        )}
      </g>
    </g>
  );
}

/** Bold sculpted muscular torso with V-taper, pecs / lats, 6-pack abs, obliques & compression shorts */
function renderMuscularTorso(
  j: PoseJoints,
  view: MuscularAthleteProps['view'],
  antN: Pt,
  primary: MuscleZoneId[],
  secondary: MuscleZoneId[],
  gradTorsoId: string
) {
  const shMid = mid(j.shL, j.shR);
  const hipMid = mid(j.hipL, j.hipR);
  const spine = sub(hipMid, shMid);
  const spineLen = Math.max(6, len(spine));
  const u = norm(spine, [0, 1]);
  const r = perp(u); // points right when standing straight

  const chestS = muscleState(['chest'], primary, secondary);
  const latsS = muscleState(['lats'], primary, secondary);
  const ubS = muscleState(['upper_back'], primary, secondary);
  const lbS = muscleState(['lower_back'], primary, secondary);
  const absS = muscleState(['abs'], primary, secondary);
  const obS = muscleState(['obliques'], primary, secondary);
  const gluteS = muscleState(['glutes'], primary, secondary);
  const pfS = muscleState(['pelvic_floor', 'hip_flexors'], primary, secondary);

  const fillFor = (st: MuscleState, fallback = SKIN_MID) =>
    st === 'primary' ? PRIMARY_CORE : st === 'secondary' ? SECONDARY_AMBER : fallback;
  const edgeFor = (st: MuscleState) =>
    st === 'primary' ? PRIMARY_DEEP : st === 'secondary' ? SECONDARY_DEEP : SKIN_DEEP;

  if (view === 'side') {
    const aN = antN; // points toward chest/abs
    const bN: Pt = [-aN[0], -aN[1]]; // points toward lats/back/glutes
    const chestHalf = Math.min(7.2, Math.max(5.2, spineLen * 0.36));
    const waistHalf = Math.min(4.8, Math.max(3.6, spineLen * 0.24));
    const gluteHalf = Math.min(6.4, Math.max(4.6, spineLen * 0.32));

    const shBack = add(shMid, add(scale(bN, chestHalf * 0.88), scale(u, -0.4)));
    const shFront = add(shMid, add(scale(aN, chestHalf * 0.72), scale(u, -0.2)));
    const pecApex = add(lerp(shMid, hipMid, 0.26), scale(aN, chestHalf * 1.12));
    const ribBottom = add(lerp(shMid, hipMid, 0.44), scale(aN, chestHalf * 0.86));
    const abWall = add(lerp(shMid, hipMid, 0.68), scale(aN, waistHalf * 0.96));
    const hipFront = add(hipMid, add(scale(aN, waistHalf * 0.98), scale(u, 1.4)));
    const latBack = add(lerp(shMid, hipMid, 0.36), scale(bN, chestHalf * 0.98));
    const lowerBack = add(lerp(shMid, hipMid, 0.72), scale(bN, waistHalf * 0.82));
    const glutePeak = add(hipMid, add(scale(bN, gluteHalf * 1.06), scale(u, 0.8)));
    const shortsBottomF = add(hipMid, add(scale(aN, waistHalf * 0.94), scale(u, 4.1)));
    const shortsBottomB = add(hipMid, add(scale(bN, gluteHalf * 0.96), scale(u, 4.2)));
    const waistF = add(lerp(shMid, hipMid, 0.84), scale(aN, waistHalf * 0.94));
    const waistB = add(lerp(shMid, hipMid, 0.84), scale(bN, waistHalf * 0.92));

    const torsoPath = [
      `M${fmt(shBack)}`,
      `Q${fmt(add(shMid, scale(u, -1.6)))} ${fmt(shFront)}`,
      `Q${fmt(pecApex)} ${fmt(ribBottom)}`,
      `Q${fmt(abWall)} ${fmt(hipFront)}`,
      `L${fmt(shortsBottomF)}`,
      `Q${fmt(add(hipMid, scale(u, 4.8)))} ${fmt(shortsBottomB)}`,
      `Q${fmt(glutePeak)} ${fmt(lowerBack)}`,
      `Q${fmt(latBack)} ${fmt(shBack)}`,
      'Z',
    ].join(' ');

    const shortsPath = [
      `M${fmt(waistF)}`,
      `L${fmt(shortsBottomF)}`,
      `Q${fmt(add(hipMid, scale(u, 4.8)))} ${fmt(shortsBottomB)}`,
      `Q${fmt(glutePeak)} ${fmt(waistB)}`,
      'Z',
    ].join(' ');

    // Muscular pectoral plate (side projection)
    const pecPath = [
      `M${fmt(add(lerp(shMid, hipMid, 0.08), scale(aN, chestHalf * 0.56)))}`,
      `Q${fmt(pecApex)} ${fmt(ribBottom)}`,
      `L${fmt(add(lerp(shMid, hipMid, 0.42), scale(aN, chestHalf * 0.2)))}`,
      `Q${fmt(add(lerp(shMid, hipMid, 0.22), scale(aN, chestHalf * 0.14)))} ${fmt(add(lerp(shMid, hipMid, 0.08), scale(aN, chestHalf * 0.56)))}`,
      'Z',
    ].join(' ');

    // Lat / upper-back flank
    const latPath = [
      `M${fmt(shBack)}`,
      `Q${fmt(latBack)} ${fmt(lowerBack)}`,
      `L${fmt(add(lerp(shMid, hipMid, 0.62), scale(bN, waistHalf * 0.18)))}`,
      `Q${fmt(add(lerp(shMid, hipMid, 0.28), scale(bN, chestHalf * 0.12)))} ${fmt(shBack)}`,
      'Z',
    ].join(' ');

    // Side ab / serratus block
    const abPath = [
      `M${fmt(ribBottom)}`,
      `Q${fmt(abWall)} ${fmt(waistF)}`,
      `L${fmt(add(lerp(shMid, hipMid, 0.8), scale(aN, waistHalf * 0.18)))}`,
      `L${fmt(add(lerp(shMid, hipMid, 0.44), scale(aN, chestHalf * 0.18)))}`,
      'Z',
    ].join(' ');

    return (
      <g>
        {/* Base muscular torso silhouette */}
        <path d={torsoPath} fill={`url(#${gradTorsoId})`} />
        {/* Back/lat shaded volume */}
        <path
          d={latPath}
          fill={ubS !== 'none' || latsS !== 'none' ? fillFor(latsS === 'primary' || ubS === 'primary' ? 'primary' : 'secondary') : SKIN_SHADOW}
          opacity={ubS !== 'none' || latsS !== 'none' ? 0.92 : 0.66}
          stroke={ubS !== 'none' || latsS !== 'none' ? edgeFor(latsS === 'primary' || ubS === 'primary' ? 'primary' : 'secondary') : INK}
          strokeWidth="0.45"
        />
        {/* Lower back highlight if active */}
        {lbS !== 'none' && (
          <path
            d={`M${fmt(add(lerp(shMid, hipMid, 0.54), scale(bN, waistHalf * 0.72)))} Q${fmt(lowerBack)} ${fmt(waistB)} L${fmt(add(lerp(shMid, hipMid, 0.8), scale(bN, waistHalf * 0.1)))} Z`}
            fill={fillFor(lbS)}
            stroke={edgeFor(lbS)}
            strokeWidth="0.45"
            opacity="0.9"
          />
        )}
        {/* Sculpted pectoral slab */}
        <path
          d={pecPath}
          fill={fillFor(chestS, '#DA9662')}
          stroke={INK}
          strokeWidth="0.58"
          opacity={chestS === 'none' ? 0.96 : 0.95}
        />
        {/* Pec highlight */}
        <path
          d={`M${fmt(add(lerp(shMid, hipMid, 0.13), scale(aN, chestHalf * 0.58)))} Q${fmt(add(lerp(shMid, hipMid, 0.24), scale(aN, chestHalf * 0.88)))} ${fmt(add(lerp(shMid, hipMid, 0.35), scale(aN, chestHalf * 0.64)))}`}
          stroke={chestS === 'primary' ? PRIMARY_GLOW_HI : SKIN_HI}
          strokeWidth="0.7"
          strokeLinecap="round"
          fill="none"
          opacity="0.82"
        />
        {/* Sculpted abs & serratus wall */}
        <path
          d={abPath}
          fill={absS !== 'none' ? fillFor(absS) : obS !== 'none' ? fillFor(obS) : SKIN_MID}
          opacity={absS !== 'none' || obS !== 'none' ? 0.9 : 0.72}
          stroke={absS !== 'none' ? edgeFor(absS) : INK}
          strokeWidth="0.38"
        />
        {/* Crisp ab horizontal separation cuts */}
        {[0.54, 0.65, 0.75].map((t) => (
          <line
            key={`ab_s_${t}`}
            x1={add(lerp(shMid, hipMid, t), scale(aN, waistHalf * 0.25))[0]}
            y1={add(lerp(shMid, hipMid, t), scale(aN, waistHalf * 0.25))[1]}
            x2={add(lerp(shMid, hipMid, t), scale(aN, waistHalf * 0.85))[0]}
            y2={add(lerp(shMid, hipMid, t), scale(aN, waistHalf * 0.85))[1]}
            stroke={INK}
            strokeWidth="0.52"
            strokeLinecap="round"
            opacity="0.62"
          />
        ))}
        {/* Compression shorts wrapping glutes & hips */}
        <path d={shortsPath} fill={SHORTS_BASE} stroke={INK} strokeWidth="0.95" strokeLinejoin="round" />
        {/* Waistband orange athletic trim */}
        <line
          x1={waistF[0]}
          y1={waistF[1]}
          x2={waistB[0]}
          y2={waistB[1]}
          stroke={SHORTS_TRIM}
          strokeWidth="1.05"
          strokeLinecap="round"
        />
        {/* Glute muscle activation glow overlay */}
        {gluteS !== 'none' && (
          <path
            d={`M${fmt(waistB)} Q${fmt(glutePeak)} ${fmt(shortsBottomB)} Q${fmt(add(hipMid, scale(bN, gluteHalf * 0.3)))} ${fmt(waistB)} Z`}
            fill={fillFor(gluteS)}
            opacity="0.78"
            stroke={edgeFor(gluteS)}
            strokeWidth="0.45"
          />
        )}
        {pfS !== 'none' && (
          <ellipse
            cx={hipMid[0]}
            cy={hipMid[1] + 1.8}
            rx="4.2"
            ry="2.2"
            fill={fillFor(pfS)}
            opacity="0.78"
          />
        )}
        {/* Bold comic ink torso contour */}
        <path d={torsoPath} fill="none" stroke={INK} strokeWidth="1.25" strokeLinejoin="round" />
      </g>
    );
  }

  // ===== FRONT / BACK / DIAGONAL HEROIC V-TAPER TORSO =====
  const measuredShW = Math.max(12, dist(j.shL, j.shR));
  const halfSh = Math.min(11.6, Math.max(8.2, measuredShW * 0.62));
  const halfLat = halfSh * 0.88;
  const halfWaist = Math.min(6.4, halfSh * 0.56);
  const halfHip = Math.min(7.6, halfWaist * 1.18);

  const shL = add(shMid, scale(r, -halfSh));
  const shR = add(shMid, scale(r, halfSh));
  const latL = add(lerp(shMid, hipMid, 0.34), scale(r, -halfLat));
  const latR = add(lerp(shMid, hipMid, 0.34), scale(r, halfLat));
  const waistL = add(lerp(shMid, hipMid, 0.78), scale(r, -halfWaist));
  const waistR = add(lerp(shMid, hipMid, 0.78), scale(r, halfWaist));
  const hipL = add(hipMid, add(scale(r, -halfHip), scale(u, 0.8)));
  const hipR = add(hipMid, add(scale(r, halfHip), scale(u, 0.8)));
  const cuffL = add(hipMid, add(scale(r, -halfHip * 0.96), scale(u, 4.1)));
  const cuffR = add(hipMid, add(scale(r, halfHip * 0.96), scale(u, 4.1)));
  const crotch = add(hipMid, scale(u, 3.8));

  const torsoPath = [
    `M${fmt(shL)}`,
    `Q${fmt(add(shMid, scale(u, -1.7)))} ${fmt(shR)}`,
    `C${fmt(latR)}, ${fmt(add(waistR, scale(u, -2.1)))}, ${fmt(waistR)}`,
    `Q${fmt(hipR)} ${fmt(cuffR)}`,
    `L${fmt(crotch)}`,
    `L${fmt(cuffL)}`,
    `Q${fmt(hipL)} ${fmt(waistL)}`,
    `C${fmt(add(waistL, scale(u, -2.1)))}, ${fmt(latL)}, ${fmt(shL)}`,
    'Z',
  ].join(' ');

  const shortsPath = [
    `M${fmt(waistL)}`,
    `L${fmt(waistR)}`,
    `Q${fmt(hipR)} ${fmt(cuffR)}`,
    `L${fmt(crotch)}`,
    `L${fmt(cuffL)}`,
    `Q${fmt(hipL)} ${fmt(waistL)}`,
    'Z',
  ].join(' ');

  const pOn = (tx: number, ty: number) =>
    add(lerp(shMid, hipMid, ty), scale(r, tx * halfSh));

  return (
    <g>
      {/* Base V-taper muscular torso */}
      <path d={torsoPath} fill={`url(#${gradTorsoId})`} />

      {/* Outer side cel shading for heroic 3D depth */}
      <path
        d={`M${fmt(shR)} C${fmt(latR)}, ${fmt(add(waistR, scale(u, -2.1)))}, ${fmt(waistR)} L${fmt(add(waistR, scale(r, -1.7)))} Q${fmt(add(latR, scale(r, -2.1)))} ${fmt(add(shR, scale(r, -2.4)))} Z`}
        fill={SKIN_SHADOW}
        opacity="0.58"
      />
      <path
        d={`M${fmt(shL)} C${fmt(latL)}, ${fmt(add(waistL, scale(u, -2.1)))}, ${fmt(waistL)} L${fmt(add(waistL, scale(r, 1.3)))} Q${fmt(add(latL, scale(r, 1.5)))} ${fmt(add(shL, scale(r, 1.6)))} Z`}
        fill={SKIN_HI}
        opacity="0.22"
      />

      {view === 'back' ? (
        <g>
          {/* Diamond Trapezius yoke */}
          <path
            d={`M${fmt(pOn(0, -0.06))} L${fmt(pOn(0.55, 0.14))} L${fmt(pOn(0, 0.44))} L${fmt(pOn(-0.55, 0.14))} Z`}
            fill={fillFor(ubS, '#C47E4D')}
            stroke={ubS === 'none' ? INK : edgeFor(ubS)}
            strokeWidth="0.55"
            opacity="0.94"
          />
          {/* Butterfly Lats */}
          <path
            d={`M${fmt(pOn(-0.14, 0.28))} L${fmt(pOn(-0.82, 0.26))} Q${fmt(pOn(-0.62, 0.54))} ${fmt(pOn(-0.22, 0.68))} Z`}
            fill={fillFor(latsS, '#B87243')}
            stroke={latsS === 'none' ? INK : edgeFor(latsS)}
            strokeWidth="0.55"
            opacity="0.94"
          />
          <path
            d={`M${fmt(pOn(0.14, 0.28))} L${fmt(pOn(0.82, 0.26))} Q${fmt(pOn(0.62, 0.54))} ${fmt(pOn(0.22, 0.68))} Z`}
            fill={fillFor(latsS, '#B87243')}
            stroke={latsS === 'none' ? INK : edgeFor(latsS)}
            strokeWidth="0.55"
            opacity="0.94"
          />
          {/* Erector spinae spinal valley */}
          <line
            x1={pOn(0, 0.08)[0]}
            y1={pOn(0, 0.08)[1]}
            x2={pOn(0, 0.78)[0]}
            y2={pOn(0, 0.78)[1]}
            stroke={INK}
            strokeWidth="0.72"
            opacity="0.7"
          />
          {/* Lower back / Christmas tree */}
          <path
            d={`M${fmt(pOn(-0.24, 0.54))} L${fmt(pOn(0.24, 0.54))} L${fmt(pOn(0.18, 0.78))} L${fmt(pOn(-0.18, 0.78))} Z`}
            fill={fillFor(lbS, '#B57042')}
            opacity={lbS === 'none' ? 0.55 : 0.92}
            stroke={lbS === 'none' ? INK : edgeFor(lbS)}
            strokeWidth="0.45"
          />
        </g>
      ) : (
        <g>
          {/* Lat flare visible beneath pecs */}
          <path
            d={`M${fmt(pOn(-0.84, 0.24))} Q${fmt(pOn(-0.74, 0.44))} ${fmt(pOn(-0.56, 0.56))} L${fmt(pOn(-0.46, 0.38))} Z`}
            fill={fillFor(latsS, '#B57042')}
            opacity={latsS === 'none' ? 0.78 : 0.95}
          />
          <path
            d={`M${fmt(pOn(0.84, 0.24))} Q${fmt(pOn(0.74, 0.44))} ${fmt(pOn(0.56, 0.56))} L${fmt(pOn(0.46, 0.38))} Z`}
            fill={fillFor(latsS, '#B57042')}
            opacity={latsS === 'none' ? 0.78 : 0.95}
          />

          {/* Armored Left & Right Pectoral Slabs */}
          <path
            d={`M${fmt(pOn(-0.04, 0.08))} L${fmt(pOn(-0.76, 0.1))} Q${fmt(pOn(-0.8, 0.29))} ${fmt(pOn(-0.42, 0.35))} L${fmt(pOn(-0.04, 0.34))} Z`}
            fill={fillFor(chestS, '#DD9762')}
            stroke={INK}
            strokeWidth="0.62"
            strokeLinejoin="round"
          />
          <path
            d={`M${fmt(pOn(0.04, 0.08))} L${fmt(pOn(0.76, 0.1))} Q${fmt(pOn(0.8, 0.29))} ${fmt(pOn(0.42, 0.35))} L${fmt(pOn(0.04, 0.34))} Z`}
            fill={fillFor(chestS, '#C98250')}
            stroke={INK}
            strokeWidth="0.62"
            strokeLinejoin="round"
          />
          {/* Pectoral specular highlight ridges */}
          <line
            x1={pOn(-0.62, 0.15)[0]}
            y1={pOn(-0.62, 0.15)[1]}
            x2={pOn(-0.18, 0.14)[0]}
            y2={pOn(-0.18, 0.14)[1]}
            stroke={chestS === 'primary' ? PRIMARY_GLOW_HI : SKIN_HI}
            strokeWidth="0.7"
            strokeLinecap="round"
            opacity="0.82"
          />
          <line
            x1={pOn(0.18, 0.14)[0]}
            y1={pOn(0.18, 0.14)[1]}
            x2={pOn(0.56, 0.15)[0]}
            y2={pOn(0.56, 0.15)[1]}
            stroke={chestS === 'primary' ? PRIMARY_GLOW_HI : SKIN_HI}
            strokeWidth="0.58"
            strokeLinecap="round"
            opacity="0.62"
          />
          {/* Upper chest clavicle line */}
          <path
            d={`M${fmt(pOn(-0.62, 0.03))} Q${fmt(pOn(0, 0.09))} ${fmt(pOn(0.62, 0.03))}`}
            stroke={INK}
            strokeWidth="0.52"
            fill="none"
            opacity="0.6"
          />

          {/* Carved 6-Pack Rectus Abdominis (3 paired tiers) */}
          {[
            [0.37, 0.49],
            [0.51, 0.62],
            [0.64, 0.75],
          ].map(([t0, t1], idx) => (
            <g key={`ab_${idx}`}>
              <path
                d={`M${fmt(pOn(-0.04, t0))} L${fmt(pOn(-0.27, t0))} L${fmt(pOn(-0.25, t1))} L${fmt(pOn(-0.04, t1))} Z`}
                fill={fillFor(absS, '#D48E5B')}
                stroke={absS === 'none' ? INK : edgeFor(absS)}
                strokeWidth="0.45"
                opacity="0.94"
              />
              <path
                d={`M${fmt(pOn(0.04, t0))} L${fmt(pOn(0.27, t0))} L${fmt(pOn(0.25, t1))} L${fmt(pOn(0.04, t1))} Z`}
                fill={fillFor(absS, '#C17A49')}
                stroke={absS === 'none' ? INK : edgeFor(absS)}
                strokeWidth="0.45"
                opacity="0.94"
              />
            </g>
          ))}

          {/* Sculpted Obliques / Serratus ribs */}
          <path
            d={`M${fmt(pOn(-0.5, 0.4))} L${fmt(pOn(-0.31, 0.42))} L${fmt(pOn(-0.29, 0.74))} L${fmt(pOn(-0.46, 0.72))} Z`}
            fill={fillFor(obS, '#C27B4A')}
            stroke={obS === 'none' ? INK : edgeFor(obS)}
            strokeWidth="0.4"
            opacity={obS === 'none' ? 0.65 : 0.92}
          />
          <path
            d={`M${fmt(pOn(0.5, 0.4))} L${fmt(pOn(0.31, 0.42))} L${fmt(pOn(0.29, 0.74))} L${fmt(pOn(0.46, 0.72))} Z`}
            fill={fillFor(obS, '#B06A3B')}
            stroke={obS === 'none' ? INK : edgeFor(obS)}
            strokeWidth="0.4"
            opacity={obS === 'none' ? 0.65 : 0.92}
          />
        </g>
      )}

      {/* Athletic dark compression shorts wrapping waist/hips */}
      <path d={shortsPath} fill={SHORTS_BASE} stroke={INK} strokeWidth="0.95" strokeLinejoin="round" />
      <line
        x1={waistL[0]}
        y1={waistL[1]}
        x2={waistR[0]}
        y2={waistR[1]}
        stroke={SHORTS_TRIM}
        strokeWidth="1.1"
        strokeLinecap="round"
      />
      {/* Shorts subtle vertical center seam & glute contour */}
      {view === 'back' && gluteS !== 'none' ? (
        <g opacity="0.82">
          <ellipse
            cx={lerp(hipL, hipMid, 0.46)[0]}
            cy={lerp(hipL, cuffL, 0.45)[1]}
            rx="3.4"
            ry="2.6"
            fill={fillFor(gluteS)}
            stroke={edgeFor(gluteS)}
            strokeWidth="0.45"
          />
          <ellipse
            cx={lerp(hipR, hipMid, 0.46)[0]}
            cy={lerp(hipR, cuffR, 0.45)[1]}
            rx="3.4"
            ry="2.6"
            fill={fillFor(gluteS)}
            stroke={edgeFor(gluteS)}
            strokeWidth="0.45"
          />
        </g>
      ) : (
        pfS !== 'none' && (
          <ellipse
            cx={hipMid[0]}
            cy={hipMid[1] + 1.8}
            rx="4.6"
            ry="2.1"
            fill={fillFor(pfS)}
            opacity="0.78"
          />
        )
      )}
      <line
        x1={add(hipMid, scale(u, -0.4))[0]}
        y1={add(hipMid, scale(u, -0.4))[1]}
        x2={crotch[0]}
        y2={crotch[1]}
        stroke={INK}
        strokeWidth="0.65"
        opacity="0.75"
      />

      {/* Bold comic ink torso silhouette outline */}
      <path d={torsoPath} fill="none" stroke={INK} strokeWidth="1.28" strokeLinejoin="round" />
    </g>
  );
}

/**
 * STYLE 2 — MUSCULAR HUMAN ILLUSTRATION (Fitness-Comic Aesthetic)
 * Renders a fully sculpted, bold-inked, visibly muscular athlete physique
 * accurately aligned to every exercise's exact 3-frame joint coordinates.
 */
export const MuscularAthleteIllustration: React.FC<MuscularAthleteProps> = ({
  uid,
  view,
  frame,
  primaryMuscles,
  secondaryMuscles,
  markerId,
  renderEquipment,
  renderArrows,
  renderBreathWave,
  renderOrbit,
}) => {
  const j = frame.j;
  const shMid = mid(j.shL, j.shR);
  const hipMid = mid(j.hipL, j.hipR);
  const isSide = view === 'side';
  const antN: Pt = isSide ? getSideAnteriorNormal(j) : [0, -1];

  const bgProps = frame.props?.filter((p) => !FOREGROUND_PROPS.has(p));
  const fgProps = frame.props?.filter((p) => FOREGROUND_PROPS.has(p));

  const gradBgId = `m2bg_${uid}`;
  const gradTorsoId = `m2torso_${uid}`;
  const clipId = `m2clip_${uid}`;

  // Muscle states
  const deltsS = muscleState(['front_delts', 'side_delts', 'rear_delts'], primaryMuscles, secondaryMuscles);
  const bicepsS = muscleState(['biceps'], primaryMuscles, secondaryMuscles);
  const tricepsS = muscleState(['triceps'], primaryMuscles, secondaryMuscles);
  const forearmsS = muscleState(['forearms'], primaryMuscles, secondaryMuscles);
  const quadsS = muscleState(['quads'], primaryMuscles, secondaryMuscles);
  const hamsS = muscleState(['hamstrings'], primaryMuscles, secondaryMuscles);
  const calvesS = muscleState(['calves'], primaryMuscles, secondaryMuscles);
  const neckS = muscleState(['neck'], primaryMuscles, secondaryMuscles);
  const ubS = muscleState(['upper_back'], primaryMuscles, secondaryMuscles);

  // Direction toes should point (for natural foot placement)
  const legToeDir = (hip: Pt, kn: Pt, an: Pt): Pt => {
    if (isSide) return antN;
    const out = norm(sub(an, hipMid), [0, 1]);
    return [out[0] * 0.65, 0.25];
  };

  // Orient bicep / tricep bulges relative to elbow bend so flexed arms pop naturally!
  const armFrontDir = (sh: Pt, el: Pt, wr: Pt): Pt => {
    if (isSide) return antN;
    const u = norm(sub(el, sh), [0, 1]);
    const n1 = perp(u);
    const n2: Pt = [-n1[0], -n1[1]];
    const towardWr = sub(wr, el);
    if (len(towardWr) > 2) {
      return dot(n1, towardWr) >= dot(n2, towardWr) ? n1 : n2;
    }
    return n1;
  };

  // Dynamic bicep peak grows when elbow is flexed
  const armPeakScale = (sh: Pt, el: Pt, wr: Pt): number => {
    const v1 = norm(sub(sh, el), [0, -1]);
    const v2 = norm(sub(wr, el), [0, 1]);
    const flex = Math.max(0, 1 - Math.abs(dot(v1, v2)));
    return 1 + flex * 0.35;
  };

  const thighAntDir = (hip: Pt, kn: Pt): Pt => {
    if (isSide) return antN;
    const u = norm(sub(kn, hip), [0, 1]);
    const n = perp(u);
    const outward = sub(hip, hipMid);
    return dot(n, outward) >= 0 ? n : [-n[0], -n[1]];
  };

  const renderLeg = (side: 'L' | 'R', dim: boolean) => {
    const hip = side === 'L' ? j.hipL : j.hipR;
    const kn = side === 'L' ? j.knL : j.knR;
    const an = side === 'L' ? j.anL : j.anR;
    const fDir = thighAntDir(hip, kn);
    const cuffEnd = lerp(hip, kn, 0.34);

    return (
      <g key={`leg_${side}`}>
        {/* Calf with diamond gastrocnemius */}
        {renderSculptedLimb(
          {
            a: kn,
            b: an,
            rStart: 2.35,
            rMidFront: 2.15,
            rMidBack: 3.15,
            rEnd: 1.45,
            frontDir: fDir,
            peakT: 0.32,
            dim,
            frontState: view === 'back' ? calvesS : 'none',
            backState: calvesS,
            showSplit: true,
            showStriations: calvesS === 'primary',
            strokeW: 1.08,
          },
          `calf_${side}`
        )}
        {/* Athletic shoe */}
        {renderShoe(an, kn, legToeDir(hip, kn, an), dim, `shoe_${side}`)}
        {/* Massive sweeping muscular thigh */}
        {renderSculptedLimb(
          {
            a: hip,
            b: kn,
            rStart: 3.55,
            rMidFront: 4.15,
            rMidBack: 3.25,
            rEnd: 2.45,
            frontDir: fDir,
            peakT: 0.44,
            dim,
            frontState: view === 'back' ? hamsS : quadsS,
            backState: view === 'back' ? quadsS : hamsS,
            showSplit: true,
            showStriations: quadsS === 'primary' || hamsS === 'primary',
            strokeW: 1.15,
          },
          `thigh_${side}`
        )}
        {/* Compression shorts cuff wrapping upper thigh */}
        {renderSculptedLimb(
          {
            a: hip,
            b: cuffEnd,
            rStart: 3.85,
            rMidFront: 3.9,
            rMidBack: 3.65,
            rEnd: 3.55,
            frontDir: fDir,
            peakT: 0.4,
            dim,
            showSplit: false,
            strokeW: 0.92,
            isShortsCuff: true,
          },
          `cuff_${side}`
        )}
        {/* Sculpted patella / knee highlight */}
        <circle
          cx={kn[0] + fDir[0] * 0.4}
          cy={kn[1] + fDir[1] * 0.4}
          r="1.35"
          fill={dim ? '#9E623C' : SKIN_HI}
          opacity={dim ? 0.35 : 0.48}
          stroke={INK}
          strokeWidth="0.45"
        />
      </g>
    );
  };

  const renderArm = (side: 'L' | 'R', dim: boolean) => {
    const sh = side === 'L' ? j.shL : j.shR;
    const el = side === 'L' ? j.elL : j.elR;
    const wr = side === 'L' ? j.wrL : j.wrR;
    const fDir = armFrontDir(sh, el, wr);
    const pScale = armPeakScale(sh, el, wr);

    return (
      <g key={`arm_${side}`}>
        {/* Upper arm: peaked bicep + horseshoe tricep */}
        {renderSculptedLimb(
          {
            a: sh,
            b: el,
            rStart: 2.75,
            rMidFront: 3.05 * pScale,
            rMidBack: 2.95,
            rEnd: 2.1,
            frontDir: fDir,
            peakT: 0.46,
            dim,
            frontState: view === 'back' ? tricepsS : bicepsS,
            backState: view === 'back' ? bicepsS : tricepsS,
            showSplit: true,
            showStriations: bicepsS === 'primary' || tricepsS === 'primary',
            strokeW: 1.08,
          },
          `uarm_${side}`
        )}
        {/* Muscular forearm tapering to athletic wrist */}
        {renderSculptedLimb(
          {
            a: el,
            b: wr,
            rStart: 2.15,
            rMidFront: 2.6,
            rMidBack: 2.25,
            rEnd: 1.35,
            frontDir: fDir,
            peakT: 0.28,
            dim,
            frontState: forearmsS,
            backState: forearmsS,
            showSplit: true,
            strokeW: 1.0,
          },
          `farm_${side}`
        )}
        {/* Clenched fist */}
        {renderFist(wr, el, dim, `fist_${side}`)}
      </g>
    );
  };

  const shadowCx = Math.min(48, Math.max(16, (j.anL[0] + j.anR[0] + hipMid[0]) / 3));

  return (
    <g>
      <defs>
        <clipPath id={clipId}>
          <rect x="0" y="0" width="64" height="64" rx="4" />
        </clipPath>
        <radialGradient id={gradBgId} cx="50%" cy="42%" r="65%">
          <stop offset="0%" stopColor="#3B1D14" stopOpacity="0.95" />
          <stop offset="55%" stopColor="#1B1620" stopOpacity="0.98" />
          <stop offset="100%" stopColor="#0D111A" stopOpacity="1" />
        </radialGradient>
        <linearGradient id={gradTorsoId} x1="0%" y1="0%" x2="100%" y2="100%">
          <stop offset="0%" stopColor={SKIN_HI} />
          <stop offset="48%" stopColor={SKIN_MID} />
          <stop offset="100%" stopColor={SKIN_SHADOW} />
        </linearGradient>
      </defs>

      <g clipPath={`url(#${clipId})`}>
        {/* Energetic comic-book spotlight backdrop */}
        <rect x="0" y="0" width="64" height="64" fill={`url(#${gradBgId})`} />
        {/* Subtle diagonal kinetic slash */}
        <polygon points="0,44 64,14 64,28 0,58" fill="#F97316" opacity="0.09" />
        <polygon points="0,56 64,26 64,31 0,61" fill="#F59E0B" opacity="0.06" />

        {/* Ground contact shadow */}
        <ellipse cx={shadowCx} cy="59" rx="17" ry="2.4" fill="#000000" opacity="0.52" />

        {/* Background equipment (benches, racks, walls, cables, bars, mats) */}
        <g opacity="0.95">{renderEquipment(bgProps, j, frame.loadAt)}</g>
        {renderOrbit(frame.orbit, PRIMARY_HOT)}
        {renderBreathWave(frame.breathWave)}

        {/* Depth-ordered sculpted muscular athlete */}
        {isSide ? (
          <g>
            {/* Far limbs (depth shaded) */}
            {renderLeg('L', true)}
            {renderArm('L', true)}
            {renderDeltoid(j.shL, j.elL, shMid, deltsS, true, 3.05, 'delt_L')}
            {/* Muscular torso & hips */}
            {renderMuscularTorso(j, view, antN, primaryMuscles, secondaryMuscles, gradTorsoId)}
            {/* Muscular neck & sculpted comic head */}
            {renderHeadAndNeck(j.head, shMid, view, antN, neckS, ubS)}
            {/* Near limbs (bright cel-lit foreground) */}
            {renderLeg('R', false)}
            {renderArm('R', false)}
            {/* Capped near deltoid over shoulder insertion */}
            {renderDeltoid(j.shR, j.elR, shMid, deltsS, false, 3.65, 'delt_R')}
          </g>
        ) : (
          <g>
            {/* Legs underneath shorts waist */}
            {renderLeg('L', false)}
            {renderLeg('R', false)}
            {/* Heroic V-taper muscular torso */}
            {renderMuscularTorso(j, view, antN, primaryMuscles, secondaryMuscles, gradTorsoId)}
            {/* Thick muscular neck & sculpted head */}
            {renderHeadAndNeck(j.head, shMid, view, antN, neckS, ubS)}
            {/* Full arms & cannonball deltoids */}
            {renderArm('L', false)}
            {renderArm('R', false)}
            {renderDeltoid(j.shL, j.elL, shMid, deltsS, false, 3.35, 'delt_L')}
            {renderDeltoid(j.shR, j.elR, shMid, deltsS, false, 3.35, 'delt_R')}
          </g>
        )}

        {/* Foreground equipment (barbells, dumbbells, kettlebells, bands) */}
        {renderEquipment(fgProps, j, frame.loadAt)}

        {/* Crisp motion direction arrows */}
        {renderArrows(frame.arrows, PRIMARY_HOT, markerId)}

        {/* Subtle comic rim border */}
        <rect
          x="0.5"
          y="0.5"
          width="63"
          height="63"
          rx="4"
          fill="none"
          stroke={PRIMARY_HOT}
          strokeWidth="0.6"
          opacity="0.28"
        />
      </g>
    </g>
  );
};
