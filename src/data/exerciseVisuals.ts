import type { ExerciseDefinition, ExerciseIllustrationStyle } from '../types/levelup';
import { VISUAL_SPECS_MOBILITY } from './visualSpecsMobility';
import { VISUAL_SPECS_STRENGTH } from './visualSpecsStrength';
import {
  EXERCISE_STYLE_META,
  frontPose,
  make3Frame,
  type ExerciseVisualSpec,
  type MuscleZoneId,
  type StyleMeta,
} from './visualTypes';

export { EXERCISE_STYLE_META };
export type { ExerciseVisualSpec, MuscleZoneId, StyleMeta };

export const EXERCISE_VISUAL_SPECS: Record<string, ExerciseVisualSpec> = {
  ...VISUAL_SPECS_STRENGTH,
  ...VISUAL_SPECS_MOBILITY,
};

const NAME_FALLBACK_MAP: Array<[RegExp, string]> = [
  [/bench press/i, 'ex_bench_press'],
  [/incline.*dumbbell/i, 'ex_incline_db_press'],
  [/incline.*barbell/i, 'ex_incline_bb_press'],
  [/decline.*bench/i, 'ex_decline_bench_press'],
  [/diamond.*push/i, 'ex_diamond_pushup'],
  [/wide.*push/i, 'ex_wide_pushup'],
  [/decline.*push/i, 'ex_decline_pushup'],
  [/incline.*push/i, 'ex_incline_pushup'],
  [/archer.*push/i, 'ex_archer_pushup'],
  [/pike.*push/i, 'ex_pike_pushups'],
  [/plyo.*push/i, 'ex_plyo_pushup'],
  [/scapular.*push/i, 'ex_scapular_pushup'],
  [/push[- ]?up/i, 'ex_pushups'],
  [/chin[- ]?up/i, 'ex_chin_up'],
  [/scapular.*pull/i, 'ex_scapular_pullup'],
  [/pull[- ]?up/i, 'ex_pullups'],
  [/inverted.*row|australian/i, 'ex_inverted_row'],
  [/seated.*cable.*row/i, 'ex_seated_cable_row'],
  [/band.*row/i, 'ex_band_row'],
  [/dumbbell.*row|db.*row/i, 'ex_db_row'],
  [/barbell.*row|bent[- ]?over/i, 'ex_barbell_row'],
  [/lat.*pulldown/i, 'ex_lat_pulldown'],
  [/dip/i, 'ex_dips'],
  [/fly/i, 'ex_cable_fly'],
  [/overhead.*tricep/i, 'ex_overhead_tricep'],
  [/overhead.*press|ohp|military/i, 'ex_ohp'],
  [/db.*shoulder|dumbbell.*shoulder/i, 'ex_db_shoulder_press'],
  [/lateral.*raise/i, 'ex_lateral_raise'],
  [/face.*pull/i, 'ex_face_pull'],
  [/pull[- ]?apart/i, 'ex_band_pull_apart'],
  [/hip.*thrust/i, 'ex_barbell_hip_thrust'],
  [/sumo.*deadlift/i, 'ex_sumo_deadlift'],
  [/romanian|rdl|deadlift/i, 'ex_rdl'],
  [/bulgarian|split squat/i, 'ex_bulgarian_split_squat'],
  [/lunge/i, 'ex_walking_lunges'],
  [/step[- ]?up/i, 'ex_step_ups'],
  [/pistol/i, 'ex_pistol_squat'],
  [/goblet/i, 'ex_goblet_squat'],
  [/bodyweight.*squat/i, 'ex_bodyweight_squat'],
  [/jump.*squat/i, 'ex_jump_squat'],
  [/squat/i, 'ex_back_squat'],
  [/leg.*press/i, 'ex_leg_press'],
  [/leg.*extension/i, 'ex_leg_extension'],
  [/leg.*curl/i, 'ex_leg_curl'],
  [/calf.*stretch/i, 'ex_calf_wall_stretch'],
  [/seated.*calf/i, 'ex_seated_calf_raise'],
  [/calf/i, 'ex_calf_raise'],
  [/hammer.*curl/i, 'ex_hammer_curl'],
  [/reverse.*wrist/i, 'ex_reverse_wrist_curl'],
  [/wrist.*curl/i, 'ex_wrist_curl'],
  [/curl/i, 'ex_bicep_curl'],
  [/pushdown/i, 'ex_tricep_pushdown'],
  [/side.*plank/i, 'ex_side_plank'],
  [/plank/i, 'ex_plank'],
  [/hanging.*leg/i, 'ex_hanging_leg_raise'],
  [/lying.*leg/i, 'ex_lying_leg_raise'],
  [/dead.*hang/i, 'ex_dead_hang'],
  [/russian/i, 'ex_russian_twist'],
  [/bicycle/i, 'ex_bicycle_crunch'],
  [/cable.*crunch/i, 'ex_cable_crunch'],
  [/crunch/i, 'ex_weighted_crunch'],
  [/ab.*wheel/i, 'ex_ab_wheel'],
  [/woodchop/i, 'ex_cable_woodchopper'],
  [/kettlebell|swing/i, 'ex_kb_swing'],
  [/wall.*angel/i, 'ex_wall_angels'],
  [/wall.*slide/i, 'ex_wall_slides'],
  [/car/i, 'ex_shoulder_cars'],
  [/arm.*circle/i, 'ex_arm_circles'],
  [/shoulder.*circle/i, 'ex_shoulder_circles'],
  [/shoulder.*roll/i, 'ex_shoulder_rolls'],
  [/cross[- ]?body/i, 'ex_cross_body_stretch'],
  [/doorway/i, 'ex_doorway_chest_stretch'],
  [/thread.*needle/i, 'ex_thread_the_needle'],
  [/open[- ]?book|thoracic/i, 'ex_thoracic_rotation'],
  [/pendulum/i, 'ex_pendulum_swing'],
  [/cat[- ]?cow/i, 'ex_cat_cow'],
  [/child/i, 'ex_childs_pose'],
  [/pelvic|kegel/i, 'ex_pf_awareness'],
  [/burpee/i, 'ex_burpees'],
  [/mountain/i, 'ex_mountain_climbers'],
  [/high.*knee/i, 'ex_high_knees'],
  [/jump.*rope/i, 'ex_jump_rope'],
  [/jumping.*jack/i, 'ex_jumping_jacks'],
  [/cycl/i, 'ex_cycling'],
  [/sprint/i, 'ex_interval_sprinting'],
  [/jog/i, 'ex_easy_jogging'],
  [/walk/i, 'ex_brisk_walking'],
  [/run/i, 'ex_steady_running'],
];

const GENERIC_FALLBACK = make3Frame(
  'generic',
  'front',
  ['abs'],
  ['front_delts', 'quads'],
  {
    j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 10, ely: 30, wrx: 11, wry: 39, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
  },
  {
    j: frontPose({ hy: 13, sx: 7, sy: 21, elx: 14, ely: 24, wrx: 19, wry: 20, hipx: 4.5, hipy: 38, knx: 5, kny: 49, anx: 5, any: 58 }),
  },
  { props: ['floor'] }
);

function musclesForGroup(muscleGroup: string): { primary: MuscleZoneId[]; secondary: MuscleZoneId[] } {
  const g = muscleGroup.toLowerCase();
  if (g.includes('chest')) return { primary: ['chest'], secondary: ['front_delts', 'triceps'] };
  if (g.includes('back')) return { primary: ['lats', 'upper_back'], secondary: ['biceps', 'rear_delts'] };
  if (g.includes('shoulder')) return { primary: ['side_delts', 'front_delts'], secondary: ['upper_back'] };
  if (g.includes('leg')) return { primary: ['quads', 'glutes'], secondary: ['hamstrings', 'calves'] };
  if (g.includes('arm')) return { primary: ['biceps', 'triceps'], secondary: ['forearms'] };
  if (g.includes('core')) return { primary: ['abs'], secondary: ['obliques', 'lower_back'] };
  return { primary: ['quads', 'chest', 'lats'], secondary: ['abs', 'front_delts'] };
}

export function resolveExerciseVisualSpec(
  idOrName: { id?: string; name?: string; muscleGroup?: string }
): { spec: ExerciseVisualSpec; isDedicated: boolean } {
  if (idOrName.id && EXERCISE_VISUAL_SPECS[idOrName.id]) {
    return { spec: EXERCISE_VISUAL_SPECS[idOrName.id], isDedicated: true };
  }
  const n = (idOrName.name || '').trim();
  for (const [re, targetId] of NAME_FALLBACK_MAP) {
    if (re.test(n) && EXERCISE_VISUAL_SPECS[targetId]) {
      return { spec: EXERCISE_VISUAL_SPECS[targetId], isDedicated: true };
    }
  }
  const m = musclesForGroup(idOrName.muscleGroup || '');
  return {
    spec: { ...GENERIC_FALLBACK, primaryMuscles: m.primary, secondaryMuscles: m.secondary },
    isDedicated: false,
  };
}

export interface VisualCoverageAudit {
  totalExercises: number;
  dedicatedSpecs: number;
  missingIds: string[];
  multiFrameCount: number;
  stylesSupported: ExerciseIllustrationStyle[];
}

export function getVisualCoverageAudit(exercises: ExerciseDefinition[]): VisualCoverageAudit {
  const missingIds: string[] = [];
  let multiFrameCount = 0;
  for (const ex of exercises) {
    const spec = EXERCISE_VISUAL_SPECS[ex.id];
    if (!spec) {
      missingIds.push(ex.id);
    } else if (spec.frames.length >= 3) {
      multiFrameCount++;
    }
  }
  return {
    totalExercises: exercises.length,
    dedicatedSpecs: exercises.length - missingIds.length,
    missingIds,
    multiFrameCount,
    stylesSupported: EXERCISE_STYLE_META.map((s) => s.id),
  };
}
