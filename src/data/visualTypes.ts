import type { ExerciseIllustrationStyle } from '../types/levelup';

export type MuscleZoneId =
  | 'chest'
  | 'upper_back'
  | 'lats'
  | 'lower_back'
  | 'front_delts'
  | 'side_delts'
  | 'rear_delts'
  | 'biceps'
  | 'triceps'
  | 'forearms'
  | 'abs'
  | 'obliques'
  | 'pelvic_floor'
  | 'glutes'
  | 'quads'
  | 'hamstrings'
  | 'calves'
  | 'hip_flexors'
  | 'neck';

export type Pt = [number, number];

export interface PoseJoints {
  head: Pt;
  shL: Pt;
  shR: Pt;
  elL: Pt;
  elR: Pt;
  wrL: Pt;
  wrR: Pt;
  hipL: Pt;
  hipR: Pt;
  knL: Pt;
  knR: Pt;
  anL: Pt;
  anR: Pt;
}

export type PropKind =
  | 'none'
  | 'floor'
  | 'mat'
  | 'bench_flat'
  | 'bench_incline'
  | 'bench_decline'
  | 'pullup_bar'
  | 'dip_bars'
  | 'wall_right'
  | 'wall_left'
  | 'doorway'
  | 'box_right'
  | 'box_left'
  | 'cable_high_right'
  | 'cable_high_left'
  | 'cable_low_right'
  | 'barbell_hands'
  | 'barbell_shoulders'
  | 'barbell_hips'
  | 'barbell_floor'
  | 'dumbbells'
  | 'kettlebell'
  | 'band_horizontal'
  | 'band_feet'
  | 'band_vertical'
  | 'leg_press_sled'
  | 'leg_ext_machine'
  | 'leg_curl_machine'
  | 'chest_press_machine'
  | 'bike'
  | 'stairs'
  | 'jump_rope'
  | 'ab_wheel'
  | 'chair_support'
  | 'vertical_pole';

export interface ArrowSpec {
  from: Pt;
  to: Pt;
  curved?: Pt; // optional quadratic control point
}

export interface AngleCallout {
  at: Pt;
  label: string;
}

export interface PoseFrame {
  j: PoseJoints;
  props?: PropKind[];
  arrows?: ArrowSpec[];
  angle?: AngleCallout;
  /** Optional circle path center/radius for shoulder circles, CARs, pendulum */
  orbit?: { cx: number; cy: number; r: number };
  /** Optional breathing wave indicator for pelvic floor / yoga */
  breathWave?: 'inhale' | 'exhale' | 'neutral';
  /** Optional custom bar/load point override */
  loadAt?: Pt;
}

export interface ExerciseVisualSpec {
  id: string;
  view: 'side' | 'front' | 'back' | 'diagonal';
  primaryMuscles: MuscleZoneId[];
  secondaryMuscles: MuscleZoneId[];
  frames: [PoseFrame, PoseFrame, PoseFrame];
  label?: string;
}

export interface StyleMeta {
  id: ExerciseIllustrationStyle;
  name: string;
  shortLabel: string;
  description: string;
  bestFor: string;
  techNote?: string;
}

export const EXERCISE_STYLE_META: StyleMeta[] = [
  {
    id: 'stickman',
    name: 'Stickman Illustration',
    shortLabel: 'Stickman',
    description: 'Clean minimalist geometric line figure with muted equipment guides and vivid orange target muscle highlight.',
    bestFor: 'Fast at-a-glance posture checks during workouts',
  },
  {
    id: 'muscle_anatomy',
    name: 'Muscular Human Illustration',
    shortLabel: 'Muscular',
    description: 'Bold fitness-comic muscular athlete physique with sculpted contours, cel-shaded depth, strong ink outlines, and active muscle definition.',
    bestFor: 'Full athletic form, posture, and visually motivating muscle definition',
  },
  {
    id: 'vector_2d',
    name: '2D Fitness Vector',
    shortLabel: '2D Vector',
    description: 'Modern flat fitness-manual character illustration with rounded athletic proportions, subtle apparel contrast, and floor shadow.',
    bestFor: 'Clear, approachable step-by-step form guides',
  },
  {
    id: 'model_3d',
    name: '3D Human Model',
    shortLabel: '3D Model',
    description: 'Volumetric shaded 3D-style mannequin with directional lighting, specular highlights, cast shadows, and depth-ordered limbs.',
    bestFor: 'Reading spatial depth, angles, and overlap clearly',
    techNote: 'Rendered offline as volumetric shaded 3D-style SVG mannequin for instant mobile performance.',
  },
  {
    id: 'biomechanics',
    name: 'Biomechanics Illustration',
    shortLabel: 'Biomech',
    description: 'Technical blueprint view featuring alignment grid, center-of-gravity plumb line, joint pivots, force arrows, and angle callouts.',
    bestFor: 'Analyzing leverage, joint angles, and force paths',
  },
  {
    id: 'muscle_map',
    name: 'Anatomical Muscle Map',
    shortLabel: 'Muscle Map',
    description: 'Dual Front & Rear body outline map pinpointing primary and secondary working muscles alongside a compact posture inset.',
    bestFor: 'Checking balanced muscle coverage across your split',
  },
  {
    id: 'hybrid',
    name: 'Hybrid Visualisation',
    shortLabel: 'Hybrid',
    description: 'Intelligently layers clean 2D athletic posture, subtle anatomical target-muscle glow, and key movement direction cues.',
    bestFor: 'Everyday training — clarity plus muscle insight',
  },
];

/** Helper to construct a symmetric front-facing pose from centerline x=32 */
export function frontPose(p: {
  hx?: number; hy: number;
  sx: number; sy: number;
  elx: number; ely: number;
  wrx: number; wry: number;
  hipx: number; hipy: number;
  knx: number; kny: number;
  anx: number; any: number;
}): PoseJoints {
  const cx = p.hx ?? 32;
  return {
    head: [cx, p.hy],
    shL: [32 - p.sx, p.sy],
    shR: [32 + p.sx, p.sy],
    elL: [32 - p.elx, p.ely],
    elR: [32 + p.elx, p.ely],
    wrL: [32 - p.wrx, p.wry],
    wrR: [32 + p.wrx, p.wry],
    hipL: [32 - p.hipx, p.hipy],
    hipR: [32 + p.hipx, p.hipy],
    knL: [32 - p.knx, p.kny],
    knR: [32 + p.knx, p.kny],
    anL: [32 - p.anx, p.any],
    anR: [32 + p.anx, p.any],
  };
}

/** Helper to construct a clean side-profile pose (L = far/left, R = near/right) */
export function sidePose(p: {
  head: Pt;
  sh: Pt;
  el: Pt;
  wr: Pt;
  hip: Pt;
  kn: Pt;
  an: Pt;
  shOff?: Pt;
  elOff?: Pt;
  wrOff?: Pt;
  knOff?: Pt;
  anOff?: Pt;
}): PoseJoints {
  const add = (a: Pt, b?: Pt): Pt => (b ? [a[0] + b[0], a[1] + b[1]] : [a[0], a[1]]);
  return {
    head: p.head,
    shL: add(p.sh, p.shOff ?? [-1.5, -0.5]),
    shR: p.sh,
    elL: add(p.el, p.elOff ?? [-2, -1]),
    elR: p.el,
    wrL: add(p.wr, p.wrOff ?? [-2, -1]),
    wrR: p.wr,
    hipL: [p.hip[0] - 1, p.hip[1]],
    hipR: p.hip,
    knL: add(p.kn, p.knOff ?? [-2, 0]),
    knR: p.kn,
    anL: add(p.an, p.anOff ?? [-2, 0]),
    anR: p.an,
  };
}

/** Helper to linearly interpolate two poses (useful for smooth mid-frame interpolation) */
export function lerpPose(a: PoseJoints, b: PoseJoints, t: number): PoseJoints {
  const l = (p1: Pt, p2: Pt): Pt => [p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t];
  return {
    head: l(a.head, b.head),
    shL: l(a.shL, b.shL),
    shR: l(a.shR, b.shR),
    elL: l(a.elL, b.elL),
    elR: l(a.elR, b.elR),
    wrL: l(a.wrL, b.wrL),
    wrR: l(a.wrR, b.wrR),
    hipL: l(a.hipL, b.hipL),
    hipR: l(a.hipR, b.hipR),
    knL: l(a.knL, b.knL),
    knR: l(a.knR, b.knR),
    anL: l(a.anL, b.anL),
    anR: l(a.anR, b.anR),
  };
}

/** Helper to create a 3-frame spec from start + end poses with automatic mid-frame */
export function make3Frame(
  id: string,
  view: ExerciseVisualSpec['view'],
  primaryMuscles: MuscleZoneId[],
  secondaryMuscles: MuscleZoneId[],
  start: PoseFrame,
  end: PoseFrame,
  opts?: {
    mid?: PoseFrame;
    props?: PropKind[];
    arrows?: ArrowSpec[];
    angle?: AngleCallout;
    orbit?: PoseFrame['orbit'];
    label?: string;
  }
): ExerciseVisualSpec {
  const sharedProps = opts?.props;
  const startF: PoseFrame = { ...start, props: start.props ?? sharedProps, orbit: start.orbit ?? opts?.orbit };
  const endF: PoseFrame = { ...end, props: end.props ?? sharedProps, orbit: end.orbit ?? opts?.orbit };
  const midF: PoseFrame = opts?.mid
    ? { ...opts.mid, props: opts.mid.props ?? sharedProps, orbit: opts.mid.orbit ?? opts?.orbit }
    : {
        j: lerpPose(start.j, end.j, 0.55),
        props: sharedProps,
        arrows: opts?.arrows ?? start.arrows,
        angle: opts?.angle ?? end.angle,
        orbit: opts?.orbit,
        breathWave: end.breathWave,
      };
  return {
    id,
    view,
    primaryMuscles,
    secondaryMuscles,
    frames: [startF, midF, endF],
    label: opts?.label,
  };
}
