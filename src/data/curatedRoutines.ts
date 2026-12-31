import type { ExerciseSet, GymRoutine, WorkoutExercise } from '../types/levelup';
import { BUNDLED_EXERCISE_LIBRARY } from './exerciseLibrary';
import { makeId } from '../lib/storage';

export type CuratedRoutineGroup = 'strength' | 'mobility' | 'timed';

export interface CuratedRoutineItem {
  id: string;
  sets: number;
  reps?: number;
  durationSec?: number;
}

export interface CuratedRoutine {
  id: string;
  name: string;
  group: CuratedRoutineGroup;
  estimatedMinutes: number;
  difficulty: 'Beginner' | 'Intermediate' | 'All Levels';
  focus: string;
  description: string;
  items: CuratedRoutineItem[];
}

export const CURATED_ROUTINES: CuratedRoutine[] = [
  // ===== STRENGTH & CONDITIONING =====
  {
    id: 'cur_beginner_full_body',
    name: 'Beginner Full Body',
    group: 'strength',
    estimatedMinutes: 35,
    difficulty: 'Beginner',
    focus: 'Balanced strength foundation',
    description: 'Simple full-body strength session covering squat, push, pull, hinge, and core stability.',
    items: [
      { id: 'ex_goblet_squat', sets: 3, reps: 10 },
      { id: 'ex_incline_pushup', sets: 3, reps: 10 },
      { id: 'ex_inverted_row', sets: 3, reps: 8 },
      { id: 'ex_glute_bridge_pose', sets: 3, durationSec: 30 },
      { id: 'ex_dead_bug', sets: 2, reps: 10 },
    ],
  },
  {
    id: 'cur_upper_body',
    name: 'Upper Body Strength',
    group: 'strength',
    estimatedMinutes: 45,
    difficulty: 'Intermediate',
    focus: 'Chest, back, shoulders & arms',
    description: 'Balanced horizontal and vertical pushing/pulling with shoulder health support.',
    items: [
      { id: 'ex_bench_press', sets: 3, reps: 8 },
      { id: 'ex_barbell_row', sets: 3, reps: 8 },
      { id: 'ex_db_shoulder_press', sets: 3, reps: 10 },
      { id: 'ex_lat_pulldown', sets: 3, reps: 10 },
      { id: 'ex_face_pull', sets: 2, reps: 15 },
      { id: 'ex_bicep_curl', sets: 2, reps: 12 },
    ],
  },
  {
    id: 'cur_lower_body',
    name: 'Lower Body Strength',
    group: 'strength',
    estimatedMinutes: 45,
    difficulty: 'Intermediate',
    focus: 'Quads, glutes, hamstrings & calves',
    description: 'Complete lower-body session pairing knee-dominant, hinge, and single-leg work.',
    items: [
      { id: 'ex_back_squat', sets: 3, reps: 8 },
      { id: 'ex_rdl', sets: 3, reps: 10 },
      { id: 'ex_walking_lunges', sets: 3, reps: 10 },
      { id: 'ex_leg_curl', sets: 2, reps: 12 },
      { id: 'ex_calf_raise', sets: 3, reps: 15 },
    ],
  },
  {
    id: 'cur_push_day',
    name: 'Push Day',
    group: 'strength',
    estimatedMinutes: 45,
    difficulty: 'Intermediate',
    focus: 'Chest, shoulders & triceps',
    description: 'Classic compound-to-isolation push workout ending with controlled triceps work.',
    items: [
      { id: 'ex_bench_press', sets: 3, reps: 8 },
      { id: 'ex_incline_db_press', sets: 3, reps: 10 },
      { id: 'ex_ohp', sets: 3, reps: 8 },
      { id: 'ex_lateral_raise', sets: 3, reps: 15 },
      { id: 'ex_tricep_pushdown', sets: 3, reps: 12 },
    ],
  },
  {
    id: 'cur_pull_day',
    name: 'Pull Day',
    group: 'strength',
    estimatedMinutes: 45,
    difficulty: 'Intermediate',
    focus: 'Lats, upper back, rear delts & biceps',
    description: 'Vertical and horizontal pulling balanced with rear-delt scapular conditioning.',
    items: [
      { id: 'ex_pullups', sets: 3, reps: 8 },
      { id: 'ex_seated_cable_row', sets: 3, reps: 10 },
      { id: 'ex_db_row', sets: 3, reps: 10 },
      { id: 'ex_face_pull', sets: 3, reps: 15 },
      { id: 'ex_hammer_curl', sets: 3, reps: 12 },
    ],
  },
  {
    id: 'cur_leg_day',
    name: 'Leg Day',
    group: 'strength',
    estimatedMinutes: 50,
    difficulty: 'Intermediate',
    focus: 'Strength & balanced leg development',
    description: 'Focused squat, hip thrust, unilateral split squat, isolation, and calf work.',
    items: [
      { id: 'ex_back_squat', sets: 4, reps: 6 },
      { id: 'ex_barbell_hip_thrust', sets: 3, reps: 10 },
      { id: 'ex_bulgarian_split_squat', sets: 3, reps: 10 },
      { id: 'ex_leg_extension', sets: 2, reps: 12 },
      { id: 'ex_seated_calf_raise', sets: 3, reps: 15 },
    ],
  },
  {
    id: 'cur_calisthenics',
    name: 'Calisthenics Foundations',
    group: 'strength',
    estimatedMinutes: 35,
    difficulty: 'All Levels',
    focus: 'Bodyweight control & progression',
    description: 'No-weights bodyweight session targeting pushing, pulling, squats, and hollow control.',
    items: [
      { id: 'ex_pushups', sets: 3, reps: 12 },
      { id: 'ex_inverted_row', sets: 3, reps: 10 },
      { id: 'ex_scapular_pullup', sets: 2, reps: 10 },
      { id: 'ex_bodyweight_squat', sets: 3, reps: 15 },
      { id: 'ex_l_sit', sets: 3, durationSec: 20 },
      { id: 'ex_plank', sets: 2, durationSec: 45 },
    ],
  },
  {
    id: 'cur_core_training',
    name: 'Core Training',
    group: 'strength',
    estimatedMinutes: 20,
    difficulty: 'All Levels',
    focus: 'Anti-extension, rotation & trunk stability',
    description: 'Well-rounded core routine covering front abs, obliques, lower back, and deep bracing.',
    items: [
      { id: 'ex_dead_bug', sets: 2, reps: 10 },
      { id: 'ex_plank', sets: 3, durationSec: 40 },
      { id: 'ex_side_plank', sets: 2, durationSec: 30 },
      { id: 'ex_bird_dog', sets: 2, reps: 10 },
      { id: 'ex_lying_leg_raise', sets: 3, reps: 12 },
      { id: 'ex_russian_twist', sets: 2, reps: 16 },
    ],
  },

  // ===== MOBILITY, STRETCHING & RECOVERY COLLECTIONS =====
  {
    id: 'cur_shoulder_mobility',
    name: 'Shoulder Mobility',
    group: 'mobility',
    estimatedMinutes: 12,
    difficulty: 'All Levels',
    focus: 'Scapular control, rotation & joint comfort',
    description: 'Gentle active shoulder mobility flow ideal before pressing workouts or after desk time.',
    items: [
      { id: 'ex_shoulder_circles', sets: 2, reps: 10 },
      { id: 'ex_scapular_retraction', sets: 2, reps: 10 },
      { id: 'ex_wall_slides', sets: 2, reps: 10 },
      { id: 'ex_wall_angels', sets: 2, reps: 8 },
      { id: 'ex_shoulder_cars', sets: 1, reps: 6 },
      { id: 'ex_doorway_chest_stretch', sets: 2, durationSec: 25 },
    ],
  },
  {
    id: 'cur_upper_stretching',
    name: 'Upper-Body Stretching',
    group: 'mobility',
    estimatedMinutes: 12,
    difficulty: 'Beginner',
    focus: 'Chest, shoulders, neck & thoracic spine',
    description: 'Calm upper-body flexibility session to ease stiffness in the shoulders, neck, and upper back.',
    items: [
      { id: 'ex_neck_side_stretch', sets: 2, durationSec: 20 },
      { id: 'ex_cross_body_stretch', sets: 2, durationSec: 25 },
      { id: 'ex_doorway_chest_stretch', sets: 2, durationSec: 25 },
      { id: 'ex_overhead_stretch', sets: 2, durationSec: 20 },
      { id: 'ex_thread_the_needle', sets: 2, durationSec: 25 },
      { id: 'ex_childs_pose', sets: 1, durationSec: 45 },
    ],
  },
  {
    id: 'cur_full_body_mobility',
    name: 'Full-Body Mobility',
    group: 'mobility',
    estimatedMinutes: 15,
    difficulty: 'All Levels',
    focus: 'Spine, shoulders, hips & ankles',
    description: 'Dynamic joint-by-joint mobility sequence for daily movement quality and warm-ups.',
    items: [
      { id: 'ex_cat_cow', sets: 2, reps: 8 },
      { id: 'ex_thoracic_rotation', sets: 2, reps: 8 },
      { id: 'ex_arm_circles', sets: 2, reps: 10 },
      { id: 'ex_hip_90_90', sets: 2, reps: 8 },
      { id: 'ex_worlds_greatest_stretch', sets: 2, reps: 6 },
      { id: 'ex_ankle_dorsiflexion', sets: 2, reps: 10 },
    ],
  },
  {
    id: 'cur_morning_mobility',
    name: 'Morning Mobility Flow',
    group: 'mobility',
    estimatedMinutes: 8,
    difficulty: 'Beginner',
    focus: 'Wake up joints gently',
    description: 'Low-effort morning sequence to loosen stiffness without heavy strain.',
    items: [
      { id: 'ex_shoulder_rolls', sets: 2, reps: 10 },
      { id: 'ex_cat_cow', sets: 2, reps: 8 },
      { id: 'ex_childs_pose', sets: 1, durationSec: 30 },
      { id: 'ex_hip_flexor_stretch', sets: 1, durationSec: 25 },
      { id: 'ex_overhead_stretch', sets: 2, durationSec: 20 },
    ],
  },
  {
    id: 'cur_post_workout_cooldown',
    name: 'Post-Workout Cooldown',
    group: 'mobility',
    estimatedMinutes: 10,
    difficulty: 'Beginner',
    focus: 'Downshift heart rate & stretch',
    description: 'Calm static stretching and breathing sequence to finish any gym or running session.',
    items: [
      { id: 'ex_doorway_chest_stretch', sets: 1, durationSec: 30 },
      { id: 'ex_cross_body_stretch', sets: 1, durationSec: 30 },
      { id: 'ex_hamstring_stretch', sets: 2, durationSec: 30 },
      { id: 'ex_standing_quad_stretch', sets: 2, durationSec: 25 },
      { id: 'ex_calf_wall_stretch', sets: 2, durationSec: 25 },
      { id: 'ex_supine_twist', sets: 1, durationSec: 30 },
    ],
  },
  {
    id: 'cur_recovery_flexibility',
    name: 'Recovery & Flexibility',
    group: 'mobility',
    estimatedMinutes: 20,
    difficulty: 'Beginner',
    focus: 'Restorative rest-day session',
    description: 'Slow, unhurried recovery flow ideal for rest days and easing tight hips or shoulders.',
    items: [
      { id: 'ex_pf_breathing_coord', sets: 1, durationSec: 60 },
      { id: 'ex_cat_cow', sets: 2, reps: 8 },
      { id: 'ex_childs_pose', sets: 2, durationSec: 45 },
      { id: 'ex_figure_4_stretch', sets: 2, durationSec: 30 },
      { id: 'ex_hamstring_stretch', sets: 2, durationSec: 30 },
      { id: 'ex_thread_the_needle', sets: 2, durationSec: 30 },
      { id: 'ex_supine_twist', sets: 2, durationSec: 35 },
    ],
  },

  // ===== SHORT TIMED ROUTINES =====
  {
    id: 'cur_timed_5m_morning',
    name: '5-Minute Morning Mobility',
    group: 'timed',
    estimatedMinutes: 5,
    difficulty: 'Beginner',
    focus: 'Quick wake-up reset',
    description: 'Fast 5-minute joint wake-up right after getting out of bed.',
    items: [
      { id: 'ex_shoulder_circles', sets: 1, reps: 10 },
      { id: 'ex_neck_side_stretch', sets: 1, durationSec: 20 },
      { id: 'ex_cat_cow', sets: 1, reps: 8 },
      { id: 'ex_overhead_stretch', sets: 1, durationSec: 20 },
      { id: 'ex_ankle_dorsiflexion', sets: 1, reps: 8 },
    ],
  },
  {
    id: 'cur_timed_10m_shoulder',
    name: '10-Minute Shoulder Mobility',
    group: 'timed',
    estimatedMinutes: 10,
    difficulty: 'Beginner',
    focus: 'Focused shoulder care',
    description: 'Short dedicated shoulder mobility and scapular control break.',
    items: [
      { id: 'ex_pendulum_swing', sets: 1, durationSec: 30 },
      { id: 'ex_scapular_retraction', sets: 2, reps: 10 },
      { id: 'ex_wall_slides', sets: 2, reps: 8 },
      { id: 'ex_shoulder_ext_rot', sets: 2, reps: 10 },
      { id: 'ex_cross_body_stretch', sets: 2, durationSec: 25 },
      { id: 'ex_doorway_chest_stretch', sets: 2, durationSec: 25 },
    ],
  },
  {
    id: 'cur_timed_10m_upper_stretch',
    name: '10-Minute Upper-Body Stretching',
    group: 'timed',
    estimatedMinutes: 10,
    difficulty: 'Beginner',
    focus: 'Desk posture relief',
    description: 'Gentle 10-minute reset for neck, shoulders, chest, and upper back.',
    items: [
      { id: 'ex_shoulder_rolls', sets: 2, reps: 10 },
      { id: 'ex_neck_side_stretch', sets: 2, durationSec: 20 },
      { id: 'ex_doorway_chest_stretch', sets: 2, durationSec: 25 },
      { id: 'ex_cross_body_stretch', sets: 2, durationSec: 25 },
      { id: 'ex_thoracic_rotation', sets: 1, reps: 8 },
    ],
  },
  {
    id: 'cur_timed_10m_full_mob',
    name: '10-Minute Full-Body Mobility',
    group: 'timed',
    estimatedMinutes: 10,
    difficulty: 'All Levels',
    focus: 'Daily active movement',
    description: 'Compact full-body mobility checklist touching spine, hips, shoulders, and ankles.',
    items: [
      { id: 'ex_cat_cow', sets: 1, reps: 10 },
      { id: 'ex_wall_angels', sets: 2, reps: 8 },
      { id: 'ex_worlds_greatest_stretch', sets: 1, reps: 6 },
      { id: 'ex_hip_90_90', sets: 1, reps: 8 },
      { id: 'ex_downward_dog', sets: 2, durationSec: 30 },
    ],
  },
  {
    id: 'cur_timed_15m_flex',
    name: '15-Minute Full-Body Flexibility',
    group: 'timed',
    estimatedMinutes: 15,
    difficulty: 'Beginner',
    focus: 'Calm static stretching',
    description: 'Relaxed 15-minute stretching session across all major tight muscle groups.',
    items: [
      { id: 'ex_childs_pose', sets: 2, durationSec: 40 },
      { id: 'ex_doorway_chest_stretch', sets: 2, durationSec: 25 },
      { id: 'ex_hip_flexor_stretch', sets: 2, durationSec: 30 },
      { id: 'ex_hamstring_stretch', sets: 2, durationSec: 30 },
      { id: 'ex_figure_4_stretch', sets: 2, durationSec: 30 },
      { id: 'ex_calf_wall_stretch', sets: 2, durationSec: 25 },
    ],
  },
];

export function instantiateCuratedExercises(routine: CuratedRoutine): WorkoutExercise[] {
  const byId = new Map(BUNDLED_EXERCISE_LIBRARY.map((e) => [e.id, e]));
  const result: WorkoutExercise[] = [];
  for (const item of routine.items) {
    const def = byId.get(item.id);
    if (!def) continue;
    const sets: ExerciseSet[] = Array.from({ length: item.sets }, () => ({
      id: makeId('s'),
      type: 'working',
      weightKg: 0,
      reps: def.inputMode === 'timed_hold' ? 0 : item.reps ?? 10,
      durationSec: def.inputMode === 'timed_hold' ? item.durationSec ?? 30 : undefined,
      completed: false,
      variation: def.variations?.[0],
    }));
    result.push({
      id: makeId('ex'),
      name: def.name,
      muscleGroup: def.muscleGroup,
      equipment: def.equipment,
      inputMode: def.inputMode,
      restSeconds: def.restSeconds,
      sets,
    });
  }
  return result;
}

export function curatedToSavedRoutine(routine: CuratedRoutine): GymRoutine {
  return {
    id: makeId('rt'),
    name: routine.name,
    notes: `${routine.estimatedMinutes} min · ${routine.focus}`,
    exercises: instantiateCuratedExercises(routine),
    updatedAt: new Date().toISOString(),
  };
}
