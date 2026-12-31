import type { ExerciseDefinition, ExerciseGoalId } from '../types/levelup';

export interface ExerciseGoalMeta {
  id: ExerciseGoalId;
  label: string;
  shortLabel: string;
  description: string;
  scienceNote: string;
}

export const EXERCISE_GOAL_LIST: ExerciseGoalMeta[] = [
  {
    id: 'v_taper',
    label: 'V-Taper Development',
    shortLabel: 'V-Taper',
    description: 'Emphasises lat width, side/rear deltoids, and balanced upper-back development.',
    scienceNote:
      'A V-taper appearance reflects lat and shoulder development alongside overall body composition and bone structure—no single exercise guarantees a specific silhouette.',
  },
  {
    id: 'six_pack_abs',
    label: 'Six-Pack Abs Development',
    shortLabel: 'Abs & Core',
    description: 'Strengthens and builds the rectus abdominis, obliques, and trunk stabilisers.',
    scienceNote:
      'Abdominal exercises build and thicken core muscles, but they cannot selectively burn belly fat. Visible definition depends on overall body fat levels, nutrition, sleep, and genetics.',
  },
  {
    id: 'hypertrophy',
    label: 'Muscle Hypertrophy',
    shortLabel: 'Hypertrophy',
    description: 'Effective multi-joint and isolation movements for muscle growth with progressive overload.',
    scienceNote:
      'Hypertrophy is supported by taking sets close to fatigue across manageable weekly volume, steady progression, adequate protein, and recovery between sessions.',
  },
  {
    id: 'strength',
    label: 'Strength Development',
    shortLabel: 'Strength',
    description: 'Foundational compound lifts and progressions suited to increasing force output.',
    scienceNote:
      'Strength gains depend on progressive loading, technical consistency, adequate rest intervals, and appropriate recovery relative to experience level.',
  },
  {
    id: 'fat_loss_support',
    label: 'Fat Loss Support',
    shortLabel: 'Fat Loss Support',
    description: 'Higher-energy-cost conditioning and compound resistance movements that support calorie expenditure and muscle retention.',
    scienceNote:
      'Fat loss depends on overall sustained energy balance, nutrition, sleep, and daily activity—no exercise can selectively target fat from one body area.',
  },
  {
    id: 'chest',
    label: 'Chest Development',
    shortLabel: 'Chest',
    description: 'Horizontal and incline pressing and adduction movements targeting the pectoralis major.',
    scienceNote:
      'Balancing flat, incline, and fly/push-up angles while managing shoulder comfort supports balanced chest development.',
  },
  {
    id: 'broad_shoulders',
    label: 'Broad Shoulder Development',
    shortLabel: 'Shoulders',
    description: 'Lateral, vertical, and rear-deltoid work supporting deltoid width and balanced shoulder shape.',
    scienceNote:
      'Prioritise lateral and rear delts alongside controlled pressing and scapular health drills so shoulder joints tolerate training volume well.',
  },
  {
    id: 'back',
    label: 'Back Development',
    shortLabel: 'Back',
    description: 'Vertical pulling, horizontal rowing, and scapular work targeting lats, rhomboids, and traps.',
    scienceNote:
      'Pairing vertical pulls (pull-ups, pulldowns) with horizontal rows develops both lat width and mid-back thickness.',
  },
  {
    id: 'arms',
    label: 'Bigger Arms',
    shortLabel: 'Arms',
    description: 'Direct biceps, brachialis, triceps, and forearm movements complementing heavy compound lifts.',
    scienceNote:
      'Arms receive substantial stimulus from presses and rows; targeted isolation adds volume without requiring excessive fatigue.',
  },
  {
    id: 'legs',
    label: 'Leg Development',
    shortLabel: 'Legs',
    description: 'Squat, hinge, lunge, leg-machine, and calf exercises for lower-body mass and strength.',
    scienceNote:
      'Combining knee-dominant movements, hip hinges, unilateral work, and calf training develops balanced lower-body strength and stability.',
  },
  {
    id: 'glutes',
    label: 'Glute Development',
    shortLabel: 'Glutes',
    description: 'Hip extension, hinge, split-squat, and bridge exercises targeting glute strength and size.',
    scienceNote:
      'Glute progression responds well to full-range hip extension and knee-dominant movements performed with stable pelvis control.',
  },
  {
    id: 'athletic_performance',
    label: 'Athletic Performance',
    shortLabel: 'Athletic',
    description: 'Explosive power, unilateral stability, loaded carries, and conditioning drills.',
    scienceNote:
      'Power and agility drills should be performed fresh with crisp technique and plenty of rest, scaled to joint readiness and training capacity.',
  },
  {
    id: 'calisthenics_skills',
    label: 'Calisthenics Skills',
    shortLabel: 'Calisthenics',
    description: 'Bodyweight strength, progressions, and static skill holds using relative strength.',
    scienceNote:
      'Skill holds (levers, planche, handstands, muscle-ups) require patient tendon adaptation and solid pull-up/push-up/dip foundations.',
  },
  {
    id: 'flexibility_mobility',
    label: 'Flexibility and Mobility',
    shortLabel: 'Mobility',
    description: 'Active joint range-of-motion drills, dynamic flows, and calm static stretches.',
    scienceNote:
      'Consistent, pain-free active mobility and gentle holds gradually improve usable range of motion better than forcing aggressive stretches.',
  },
  {
    id: 'movement_posture',
    label: 'Better Movement and Posture',
    shortLabel: 'Posture',
    description: 'Scapular control, thoracic rotation, core stability, and gentle joint balance drills.',
    scienceNote:
      'Good movement comfort comes from strong, adaptable positions and regular breaks from prolonged sitting—not chasing one rigid posture.',
  },
  {
    id: 'general_fitness',
    label: 'General Fitness',
    shortLabel: 'General Fitness',
    description: 'Accessible full-body strength, low-impact cardio, balance, and daily movement health.',
    scienceNote:
      'Consistent moderate resistance work, aerobic activity, and basic mobility align with general adult physical-activity guidelines.',
  },
];

export const EXERCISE_GOAL_META: Record<ExerciseGoalId, ExerciseGoalMeta> =
  Object.fromEntries(EXERCISE_GOAL_LIST.map((g) => [g.id, g])) as Record<
    ExerciseGoalId,
    ExerciseGoalMeta
  >;

/**
 * Biomechanically grounded, manually reviewed goal associations for all 135 bundled exercises.
 * Every tag reflects actual primary/secondary muscle action, energy system, or movement purpose.
 */
export const EXERCISE_GOAL_MAP: Record<string, ExerciseGoalId[]> = {
  // === CHEST ===
  ex_bench_press: ['chest', 'strength', 'hypertrophy', 'arms'],
  ex_incline_db_press: ['chest', 'hypertrophy', 'broad_shoulders'],
  ex_incline_bb_press: ['chest', 'strength', 'hypertrophy', 'broad_shoulders'],
  ex_decline_bench_press: ['chest', 'hypertrophy'],
  ex_machine_chest_press: ['chest', 'hypertrophy', 'general_fitness'],
  ex_band_chest_press: ['chest', 'general_fitness', 'movement_posture'],
  ex_pushups: ['chest', 'calisthenics_skills', 'general_fitness', 'fat_loss_support'],
  ex_incline_pushup: ['chest', 'calisthenics_skills', 'general_fitness'],
  ex_wide_pushup: ['chest', 'calisthenics_skills', 'hypertrophy'],
  ex_decline_pushup: ['chest', 'broad_shoulders', 'calisthenics_skills'],
  ex_archer_pushup: ['chest', 'calisthenics_skills', 'strength'],
  ex_dips: ['chest', 'arms', 'hypertrophy', 'strength', 'calisthenics_skills'],
  ex_cable_fly: ['chest', 'hypertrophy'],
  ex_plyo_pushup: ['chest', 'athletic_performance', 'calisthenics_skills'],

  // === BACK ===
  ex_pullups: ['back', 'v_taper', 'calisthenics_skills', 'strength', 'hypertrophy'],
  ex_chin_up: ['back', 'v_taper', 'arms', 'calisthenics_skills', 'strength', 'hypertrophy'],
  ex_scapular_pullup: ['back', 'v_taper', 'calisthenics_skills', 'movement_posture'],
  ex_lat_pulldown: ['back', 'v_taper', 'hypertrophy', 'general_fitness'],
  ex_barbell_row: ['back', 'strength', 'hypertrophy', 'v_taper', 'movement_posture'],
  ex_db_row: ['back', 'hypertrophy', 'v_taper', 'movement_posture', 'general_fitness'],
  ex_seated_cable_row: ['back', 'hypertrophy', 'movement_posture', 'general_fitness'],
  ex_band_row: ['back', 'movement_posture', 'general_fitness'],
  ex_inverted_row: ['back', 'calisthenics_skills', 'movement_posture', 'general_fitness'],
  ex_db_pullover: ['back', 'v_taper', 'hypertrophy', 'flexibility_mobility'],
  ex_barbell_shrug: ['back', 'hypertrophy', 'strength'],
  ex_front_lever_tuck: ['back', 'v_taper', 'calisthenics_skills', 'six_pack_abs', 'strength'],
  ex_back_lever_tuck: ['back', 'calisthenics_skills', 'broad_shoulders', 'strength'],

  // === SHOULDERS ===
  ex_ohp: ['broad_shoulders', 'strength', 'hypertrophy', 'v_taper'],
  ex_db_shoulder_press: ['broad_shoulders', 'hypertrophy', 'v_taper', 'general_fitness'],
  ex_lateral_raise: ['broad_shoulders', 'v_taper', 'hypertrophy'],
  ex_rear_delt_fly: ['broad_shoulders', 'v_taper', 'movement_posture', 'hypertrophy'],
  ex_face_pull: ['broad_shoulders', 'movement_posture', 'back', 'general_fitness'],
  ex_band_pull_apart: ['broad_shoulders', 'movement_posture', 'flexibility_mobility'],
  ex_pike_pushups: ['broad_shoulders', 'calisthenics_skills', 'strength', 'v_taper'],
  ex_wall_handstand: ['broad_shoulders', 'calisthenics_skills', 'movement_posture'],
  ex_hspu_prog: ['broad_shoulders', 'calisthenics_skills', 'strength', 'v_taper'],
  ex_planche_lean: ['broad_shoulders', 'calisthenics_skills', 'six_pack_abs'],

  // === LEGS & GLUTES ===
  ex_back_squat: ['legs', 'glutes', 'strength', 'hypertrophy', 'athletic_performance'],
  ex_goblet_squat: ['legs', 'glutes', 'general_fitness', 'movement_posture'],
  ex_bodyweight_squat: ['legs', 'glutes', 'general_fitness', 'fat_loss_support'],
  ex_pistol_squat: ['legs', 'glutes', 'calisthenics_skills', 'athletic_performance'],
  ex_rdl: ['legs', 'glutes', 'strength', 'hypertrophy', 'movement_posture'],
  ex_sumo_deadlift: ['legs', 'glutes', 'strength', 'hypertrophy'],
  ex_barbell_hip_thrust: ['glutes', 'legs', 'hypertrophy', 'strength', 'athletic_performance'],
  ex_bulgarian_split_squat: ['legs', 'glutes', 'hypertrophy', 'athletic_performance'],
  ex_walking_lunges: ['legs', 'glutes', 'fat_loss_support', 'athletic_performance', 'general_fitness'],
  ex_step_ups: ['legs', 'glutes', 'general_fitness', 'athletic_performance'],
  ex_leg_press: ['legs', 'glutes', 'hypertrophy', 'strength'],
  ex_leg_extension: ['legs', 'hypertrophy'],
  ex_leg_curl: ['legs', 'hypertrophy'],
  ex_calf_raise: ['legs', 'hypertrophy', 'general_fitness'],
  ex_seated_calf_raise: ['legs', 'hypertrophy'],
  ex_glute_bridge_pose: ['glutes', 'movement_posture', 'general_fitness'],

  // === ARMS ===
  ex_bicep_curl: ['arms', 'hypertrophy'],
  ex_hammer_curl: ['arms', 'hypertrophy'],
  ex_tricep_pushdown: ['arms', 'hypertrophy'],
  ex_overhead_tricep: ['arms', 'hypertrophy'],
  ex_diamond_pushup: ['arms', 'chest', 'calisthenics_skills'],
  ex_wrist_curl: ['arms', 'hypertrophy'],
  ex_reverse_wrist_curl: ['arms', 'hypertrophy', 'movement_posture'],

  // === CORE / ABS ===
  ex_plank: ['six_pack_abs', 'movement_posture', 'general_fitness'],
  ex_side_plank: ['six_pack_abs', 'movement_posture', 'general_fitness'],
  ex_dead_hang: ['back', 'calisthenics_skills', 'flexibility_mobility', 'movement_posture'],
  ex_hanging_leg_raise: ['six_pack_abs', 'calisthenics_skills', 'hypertrophy'],
  ex_lying_leg_raise: ['six_pack_abs', 'general_fitness'],
  ex_ab_wheel: ['six_pack_abs', 'strength', 'hypertrophy'],
  ex_cable_crunch: ['six_pack_abs', 'hypertrophy'],
  ex_weighted_crunch: ['six_pack_abs', 'hypertrophy'],
  ex_bicycle_crunch: ['six_pack_abs', 'fat_loss_support'],
  ex_russian_twist: ['six_pack_abs', 'athletic_performance'],
  ex_cable_woodchopper: ['six_pack_abs', 'athletic_performance', 'movement_posture'],
  ex_l_sit: ['six_pack_abs', 'calisthenics_skills', 'strength'],
  ex_v_sit: ['six_pack_abs', 'calisthenics_skills', 'flexibility_mobility'],
  ex_human_flag_prog: ['six_pack_abs', 'calisthenics_skills', 'broad_shoulders', 'v_taper'],
  ex_bird_dog: ['six_pack_abs', 'movement_posture', 'general_fitness'],
  ex_dead_bug: ['six_pack_abs', 'movement_posture', 'general_fitness'],

  // === FULL BODY / CONDITIONING / PLYOMETRICS ===
  ex_kb_swing: ['glutes', 'athletic_performance', 'fat_loss_support', 'general_fitness', 'strength'],
  ex_farmers_carry: ['strength', 'athletic_performance', 'movement_posture', 'general_fitness'],
  ex_muscle_up_prog: ['calisthenics_skills', 'back', 'v_taper', 'athletic_performance'],
  ex_brisk_walking: ['fat_loss_support', 'general_fitness', 'movement_posture'],
  ex_easy_jogging: ['fat_loss_support', 'general_fitness', 'athletic_performance'],
  ex_steady_running: ['fat_loss_support', 'athletic_performance', 'general_fitness'],
  ex_interval_sprinting: ['fat_loss_support', 'athletic_performance'],
  ex_cycling: ['fat_loss_support', 'general_fitness', 'legs'],
  ex_jump_rope: ['fat_loss_support', 'athletic_performance', 'general_fitness'],
  ex_jumping_jacks: ['fat_loss_support', 'general_fitness'],
  ex_high_knees: ['fat_loss_support', 'athletic_performance'],
  ex_mountain_climbers: ['fat_loss_support', 'six_pack_abs', 'general_fitness'],
  ex_burpees: ['fat_loss_support', 'athletic_performance', 'general_fitness'],
  ex_stair_climbing: ['fat_loss_support', 'legs', 'glutes', 'general_fitness'],
  ex_jump_squat: ['athletic_performance', 'legs', 'fat_loss_support'],
  ex_box_jump: ['athletic_performance', 'legs'],
  ex_broad_jump: ['athletic_performance', 'legs', 'glutes'],
  ex_skater_hops: ['athletic_performance', 'legs', 'glutes'],

  // === MOBILITY, FLEXIBILITY, BALANCE, YOGA & REHAB ED ===
  ex_shoulder_circles: ['flexibility_mobility', 'movement_posture', 'general_fitness'],
  ex_shoulder_rolls: ['flexibility_mobility', 'movement_posture', 'general_fitness'],
  ex_arm_circles: ['flexibility_mobility', 'movement_posture'],
  ex_shoulder_cars: ['flexibility_mobility', 'movement_posture'],
  ex_wall_slides: ['flexibility_mobility', 'movement_posture', 'broad_shoulders'],
  ex_wall_angels: ['flexibility_mobility', 'movement_posture'],
  ex_scapular_retraction: ['movement_posture', 'flexibility_mobility', 'back'],
  ex_scapular_pushup: ['movement_posture', 'flexibility_mobility', 'calisthenics_skills'],
  ex_shoulder_flexion_mob: ['flexibility_mobility', 'movement_posture'],
  ex_shoulder_ext_mob: ['flexibility_mobility', 'movement_posture'],
  ex_shoulder_ext_rot: ['movement_posture', 'flexibility_mobility', 'broad_shoulders'],
  ex_shoulder_int_rot: ['flexibility_mobility', 'movement_posture'],
  ex_cross_body_stretch: ['flexibility_mobility'],
  ex_doorway_chest_stretch: ['flexibility_mobility', 'movement_posture'],
  ex_overhead_stretch: ['flexibility_mobility', 'movement_posture'],
  ex_thoracic_rotation: ['flexibility_mobility', 'movement_posture'],
  ex_thread_the_needle: ['flexibility_mobility', 'movement_posture'],
  ex_pendulum_swing: ['flexibility_mobility', 'movement_posture'],
  ex_neck_side_stretch: ['flexibility_mobility', 'movement_posture'],
  ex_cat_cow: ['flexibility_mobility', 'movement_posture', 'general_fitness'],
  ex_childs_pose: ['flexibility_mobility', 'movement_posture'],
  ex_hip_90_90: ['flexibility_mobility', 'movement_posture', 'athletic_performance'],
  ex_hip_flexor_stretch: ['flexibility_mobility', 'movement_posture'],
  ex_standing_quad_stretch: ['flexibility_mobility'],
  ex_hamstring_stretch: ['flexibility_mobility'],
  ex_figure_4_stretch: ['flexibility_mobility', 'glutes'],
  ex_calf_wall_stretch: ['flexibility_mobility'],
  ex_ankle_dorsiflexion: ['flexibility_mobility', 'movement_posture'],
  ex_worlds_greatest_stretch: ['flexibility_mobility', 'movement_posture', 'athletic_performance'],
  ex_single_leg_stand: ['movement_posture', 'general_fitness', 'flexibility_mobility'],
  ex_y_balance_reach: ['movement_posture', 'athletic_performance', 'legs'],
  ex_heel_toe_walk: ['movement_posture', 'general_fitness'],
  ex_downward_dog: ['flexibility_mobility', 'movement_posture', 'general_fitness'],
  ex_warrior_2: ['legs', 'flexibility_mobility', 'movement_posture'],
  ex_cobra_pose: ['flexibility_mobility', 'movement_posture'],
  ex_supine_twist: ['flexibility_mobility', 'movement_posture'],

  // === PELVIC FLOOR EDUCATION (quiet, conservative mapping) ===
  ex_pf_awareness: ['movement_posture', 'general_fitness'],
  ex_pf_gentle_hold: ['movement_posture', 'general_fitness'],
  ex_pf_quick_release: ['movement_posture', 'general_fitness'],
  ex_pf_relaxation: ['flexibility_mobility', 'movement_posture'],
  ex_pf_breathing_coord: ['movement_posture', 'flexibility_mobility', 'general_fitness'],
};

/**
 * Returns biomechanically grounded goal associations for any exercise.
 * Uses explicit exercise.goals first, then EXERCISE_GOAL_MAP, then conservative
 * fallback purely for user-created custom exercises.
 */
export function getExerciseGoals(ex: ExerciseDefinition): ExerciseGoalId[] {
  if (Array.isArray(ex.goals) && ex.goals.length > 0) {
    return Array.from(new Set(ex.goals));
  }
  const mapped = EXERCISE_GOAL_MAP[ex.id];
  if (mapped && mapped.length > 0) {
    return mapped;
  }
  // Conservative fallback for custom exercises created by the user
  const fallback: ExerciseGoalId[] = [];
  if (ex.muscleGroup === 'Chest') fallback.push('chest');
  else if (ex.muscleGroup === 'Back') fallback.push('back');
  else if (ex.muscleGroup === 'Shoulders') fallback.push('broad_shoulders');
  else if (ex.muscleGroup === 'Arms') fallback.push('arms');
  else if (ex.muscleGroup === 'Legs') fallback.push('legs');
  else if (ex.muscleGroup === 'Core') fallback.push('six_pack_abs');
  else fallback.push('general_fitness');

  if (ex.category === 'mobility' || ex.category === 'flexibility' || ex.category === 'yoga') {
    fallback.push('flexibility_mobility');
  } else if (ex.category === 'calisthenics') {
    fallback.push('calisthenics_skills');
  } else if (ex.category === 'cardio') {
    fallback.push('fat_loss_support', 'general_fitness');
  } else if (ex.category === 'plyometrics') {
    fallback.push('athletic_performance');
  }
  return Array.from(new Set(fallback));
}

// === Push-Up / Pull-Up Consolidation Helpers ===

const PUSHUP_VARIATION_BY_ID: Record<string, string> = {
  ex_pushups: 'Standard',
  ex_diamond_pushup: 'Diamond',
  ex_decline_pushup: 'Decline',
  ex_wide_pushup: 'Wide-Grip',
  ex_archer_pushup: 'Archer',
  ex_incline_pushup: 'Incline',
  ex_pike_pushups: 'Standard',
  ex_plyo_pushup: 'Standard',
};

const PULLUP_VARIATION_BY_ID: Record<string, string> = {
  ex_pullups: 'Standard Overhand',
  ex_chin_up: 'Chin-Up',
  ex_scapular_pullup: 'Standard Overhand',
};

export function getCalisthenicsTrackerKind(
  ex: Pick<ExerciseDefinition, 'id' | 'name'>
): 'pushup' | 'pullup' | null {
  if (ex.id in PUSHUP_VARIATION_BY_ID) return 'pushup';
  if (ex.id in PULLUP_VARIATION_BY_ID) return 'pullup';
  const n = ex.name.toLowerCase();
  if (/push-?up/.test(n) && !/scapular|handstand/.test(n)) return 'pushup';
  if (/pull-?up|chin-?up/.test(n)) return 'pullup';
  return null;
}

export function resolveCalisthenicsVariation(
  ex: Pick<ExerciseDefinition, 'id' | 'name'>
): string {
  if (ex.id in PUSHUP_VARIATION_BY_ID) return PUSHUP_VARIATION_BY_ID[ex.id];
  if (ex.id in PULLUP_VARIATION_BY_ID) return PULLUP_VARIATION_BY_ID[ex.id];
  if (/chin-?up/i.test(ex.name)) return 'Chin-Up';
  if (/diamond/i.test(ex.name)) return 'Diamond';
  if (/decline/i.test(ex.name)) return 'Decline';
  if (/incline/i.test(ex.name)) return 'Incline';
  if (/wide/i.test(ex.name)) return 'Wide-Grip';
  if (/archer/i.test(ex.name)) return 'Archer';
  if (/neutral/i.test(ex.name)) return 'Neutral Grip';
  if (/commando/i.test(ex.name)) return 'Commando';
  return getCalisthenicsTrackerKind(ex) === 'pullup' ? 'Standard Overhand' : 'Standard';
}
