import type {
  ExerciseGoalId,
  ExerciseSet,
  GymRoutine,
  WeekdayKey,
  WeeklyWorkoutDay,
  WeeklyWorkoutPlan,
  WorkoutExercise,
} from '../types/levelup';
import { BUNDLED_EXERCISE_LIBRARY } from './exerciseLibrary';
import { makeId } from '../lib/storage';

export interface ProgramExerciseItem {
  id: string;
  sets: number;
  reps?: number;
  durationSec?: number;
  restSeconds?: number;
}

export interface ProgramDayTemplate {
  day: WeekdayKey;
  label: string;
  isRestDay: boolean;
  notes?: string;
  items: ProgramExerciseItem[];
}

export type ProgramEquipmentTag = 'full_gym' | 'dumbbells' | 'bodyweight' | 'minimal';

export interface WorkoutProgramDefinition {
  id: string;
  name: string;
  /** Clearly distinguishes adapted versions of published systems from classic training structures */
  sourceType: 'classic_structure' | 'adapted_from_published';
  originalSource: string;
  originalUrl: string;
  sourceAttributionNote: string;
  primaryObjective: string;
  goals: ExerciseGoalId[];
  experienceLevel: 'beginner' | 'intermediate' | 'advanced';
  prerequisites?: string;
  weeklyFrequency: number;
  splitLabel: string;
  estimatedMinutes: number;
  equipmentSummary: string;
  equipmentTag: ProgramEquipmentTag;
  shortDescription: string;
  rationale: string;
  strengths: string[];
  limitations: string[];
  progressionMethod: string;
  recoveryNotes: string;
  suitableFor: string[];
  avoidOrModify: string[];
  days: ProgramDayTemplate[];
}

/**
 * Established, evidence-informed workout programmes mapped exclusively to real
 * exercise IDs inside BUNDLED_EXERCISE_LIBRARY.
 *
 * Honesty guarantee:
 * - Programmes adapted from named published systems are explicitly labelled as
 *   adapted LEVEL UP versions and cite the original creator/source.
 * - No programme is presented as universally best or guaranteed to deliver identical outcomes.
 */
export const WORKOUT_PROGRAMS: WorkoutProgramDefinition[] = [
  {
    id: 'prog_beginner_general',
    name: 'Beginner General Fitness (3-Day)',
    sourceType: 'classic_structure',
    originalSource: 'ACSM / WHO Adult Physical Activity Guidelines',
    originalUrl: 'https://www.who.int/publications/i/item/9789240015128',
    sourceAttributionNote:
      'LEVEL UP full-body starter template aligned with general adult resistance & mobility guidelines.',
    primaryObjective: 'Build foundational strength, joint comfort, and sustainable exercise habits',
    goals: ['general_fitness', 'movement_posture', 'fat_loss_support', 'flexibility_mobility'],
    experienceLevel: 'beginner',
    weeklyFrequency: 3,
    splitLabel: 'Full Body · 3×/wk',
    estimatedMinutes: 35,
    equipmentSummary: 'Dumbbells, pull-up/low bar or band, mat/floor',
    equipmentTag: 'minimal',
    shortDescription:
      'Accessible 3-day full-body routine combining basic squat, push, pull, hip bridge, core, and brisk movement.',
    rationale:
      'Training each major movement pattern 3 times per week with modest volume reinforces motor learning quickly while giving a full rest day between sessions.',
    strengths: [
      'Low barrier to entry with simple, joint-friendly exercises',
      'Easy to reschedule if a training day is missed',
      'Includes recovery mobility and core stability',
    ],
    limitations: [
      'Lower single-muscle volume for experienced lifters seeking peak hypertrophy',
      'Conditioning days are light unless combined with daily walking/cardio',
    ],
    progressionMethod:
      'Double progression: once you complete all prescribed sets at the top of the rep range with clean form, increase load slightly or add 1–2 reps.',
    recoveryNotes:
      'Keep 1 rest day between sessions. Aim for 7–9 hours sleep and light walking on off days.',
    suitableFor: [
      'Beginners returning after time off',
      'Busy schedules wanting 3 reliable sessions weekly',
      'People building strength alongside running or study',
    ],
    avoidOrModify: [
      'Skip or regress any movement that causes sharp joint pain',
      'Swap incline push-ups to wall push-ups if wrists or shoulders feel overloaded',
    ],
    days: [
      {
        day: 'mon',
        label: 'Full Body A',
        isRestDay: false,
        items: [
          { id: 'ex_goblet_squat', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_incline_pushup', sets: 3, reps: 10, restSeconds: 60 },
          { id: 'ex_db_row', sets: 3, reps: 10, restSeconds: 60 },
          { id: 'ex_glute_bridge_pose', sets: 3, durationSec: 30, restSeconds: 45 },
          { id: 'ex_dead_bug', sets: 2, reps: 10, restSeconds: 45 },
          { id: 'ex_cat_cow', sets: 2, reps: 8, restSeconds: 30 },
        ],
      },
      { day: 'tue', label: 'Rest / Walking', isRestDay: true, items: [] },
      {
        day: 'wed',
        label: 'Full Body B',
        isRestDay: false,
        items: [
          { id: 'ex_bodyweight_squat', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_db_shoulder_press', sets: 3, reps: 10, restSeconds: 60 },
          { id: 'ex_band_row', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_step_ups', sets: 2, reps: 10, restSeconds: 60 },
          { id: 'ex_bird_dog', sets: 2, reps: 10, restSeconds: 45 },
          { id: 'ex_plank', sets: 2, durationSec: 30, restSeconds: 45 },
        ],
      },
      { day: 'thu', label: 'Rest / Mobility', isRestDay: true, items: [] },
      {
        day: 'fri',
        label: 'Full Body C',
        isRestDay: false,
        items: [
          { id: 'ex_goblet_squat', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_machine_chest_press', sets: 3, reps: 10, restSeconds: 60 },
          { id: 'ex_lat_pulldown', sets: 3, reps: 10, restSeconds: 60 },
          { id: 'ex_calf_raise', sets: 3, reps: 15, restSeconds: 45 },
          { id: 'ex_side_plank', sets: 2, durationSec: 25, restSeconds: 40 },
          { id: 'ex_brisk_walking', sets: 1, durationSec: 600, restSeconds: 30 },
        ],
      },
      { day: 'sat', label: 'Active Recovery', isRestDay: true, items: [] },
      { day: 'sun', label: 'Rest Day', isRestDay: true, items: [] },
    ],
  },
  {
    id: 'prog_full_body_strength',
    name: 'Full Body Training (3-Day)',
    sourceType: 'classic_structure',
    originalSource: 'NSCA Resistance Training Principles',
    originalUrl: 'https://www.nsca.com/',
    sourceAttributionNote:
      'LEVEL UP 3-day balanced A/B/C full-body strength & hypertrophy structure.',
    primaryObjective: 'Balanced total-body strength and muscle development in 3 days per week',
    goals: ['strength', 'hypertrophy', 'general_fitness', 'legs', 'back', 'chest'],
    experienceLevel: 'beginner',
    weeklyFrequency: 3,
    splitLabel: 'Full Body · 3×/wk',
    estimatedMinutes: 50,
    equipmentSummary: 'Full gym (barbell, dumbbells, cables/machines)',
    equipmentTag: 'full_gym',
    shortDescription:
      'Classic 3-day alternating full-body routine hitting compound strength lifts plus smart accessories.',
    rationale:
      'High-frequency compound practice (every 48–72 hours) distributes weekly volume evenly across sessions, preventing excessive single-day soreness.',
    strengths: [
      'Balanced push/pull and quad/hinge ratio',
      'Great time efficiency (3 sessions/week)',
      'Works well for both novices and busy intermediates',
    ],
    limitations: [
      'Individual workouts feel demanding as weights get heavier',
      'Limited isolation time for lagging small muscle groups',
    ],
    progressionMethod:
      'Add 2.5 kg to upper-body lifts and 2.5–5 kg to lower-body lifts when all sets are completed with crisp form and 1–2 reps in reserve.',
    recoveryNotes:
      'Leave 48 hours between lifting sessions. Avoid training to absolute failure on every set of squats or RDLs.',
    suitableFor: [
      'Lifters training 3 days/week',
      'Students or athletes balancing cardio/sports',
      'Anyone building balanced base strength',
    ],
    avoidOrModify: [
      'Swap barbell back squat for goblet squat or leg press if mobility or lower-back comfort limits form',
    ],
    days: [
      {
        day: 'mon',
        label: 'Full Body A',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 3, reps: 6, restSeconds: 150 },
          { id: 'ex_bench_press', sets: 3, reps: 6, restSeconds: 120 },
          { id: 'ex_barbell_row', sets: 3, reps: 8, restSeconds: 90 },
          { id: 'ex_lateral_raise', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_plank', sets: 2, durationSec: 45, restSeconds: 45 },
        ],
      },
      { day: 'tue', label: 'Rest Day', isRestDay: true, items: [] },
      {
        day: 'wed',
        label: 'Full Body B',
        isRestDay: false,
        items: [
          { id: 'ex_rdl', sets: 3, reps: 8, restSeconds: 120 },
          { id: 'ex_ohp', sets: 3, reps: 6, restSeconds: 120 },
          { id: 'ex_lat_pulldown', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_bulgarian_split_squat', sets: 2, reps: 10, restSeconds: 75 },
          { id: 'ex_bicep_curl', sets: 2, reps: 12, restSeconds: 60 },
        ],
      },
      { day: 'thu', label: 'Rest Day', isRestDay: true, items: [] },
      {
        day: 'fri',
        label: 'Full Body C',
        isRestDay: false,
        items: [
          { id: 'ex_leg_press', sets: 3, reps: 10, restSeconds: 105 },
          { id: 'ex_incline_db_press', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_seated_cable_row', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_face_pull', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_tricep_pushdown', sets: 2, reps: 12, restSeconds: 60 },
        ],
      },
      { day: 'sat', label: 'Rest Day', isRestDay: true, items: [] },
      { day: 'sun', label: 'Rest Day', isRestDay: true, items: [] },
    ],
  },
  {
    id: 'prog_5x5_classic',
    name: '5×5 Strength Training (3-Day)',
    sourceType: 'classic_structure',
    originalSource: 'Traditional 5×5 Linear Strength Model',
    originalUrl: 'https://www.nsca.com/',
    sourceAttributionNote:
      'LEVEL UP adapted 3-day 5×5 compound template emphasising steady barbell strength progression.',
    primaryObjective: 'Maximal compound strength and bar-speed mastery with low exercise clutter',
    goals: ['strength', 'legs', 'chest', 'back'],
    experienceLevel: 'beginner',
    weeklyFrequency: 3,
    splitLabel: 'Full Body A/B · 3×/wk',
    estimatedMinutes: 50,
    equipmentSummary: 'Barbell, squat rack, flat bench, pull-up bar / cable',
    equipmentTag: 'full_gym',
    shortDescription:
      'Simple alternating Workout A/B barbell programme using 5 sets of 5 reps on core compound lifts.',
    rationale:
      'Low rep ranges (5 reps) repeated across 5 sets give ample practice with moderate-heavy loads while keeping technique sharp.',
    strengths: [
      'Exceptionally simple to track and progress',
      'Strong focus on compound barbell coordination',
    ],
    limitations: [
      'Minimal direct arm, lateral-delt, calf, and abdominal work',
      'Linear jumps stall faster once past early novice stage',
    ],
    progressionMethod:
      'Linear progression: add 2.5 kg next session when all 5×5 sets are completed cleanly. Deload 10% after 3 failed attempts on a lift.',
    recoveryNotes:
      'Take 2–4 minutes between heavy working sets. Stop a set immediately if bar path or spine bracing breaks down.',
    suitableFor: [
      'Beginners and returning lifters with rack access',
      'Users prioritising measurable strength numbers',
    ],
    avoidOrModify: [
      'Not ideal without a rack/spotter safety bars or for lifters seeking mainly aesthetics/arm isolation',
    ],
    days: [
      {
        day: 'mon',
        label: '5×5 Workout A',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 5, reps: 5, restSeconds: 180 },
          { id: 'ex_bench_press', sets: 5, reps: 5, restSeconds: 150 },
          { id: 'ex_barbell_row', sets: 5, reps: 5, restSeconds: 120 },
        ],
      },
      { day: 'tue', label: 'Rest Day', isRestDay: true, items: [] },
      {
        day: 'wed',
        label: '5×5 Workout B',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 5, reps: 5, restSeconds: 180 },
          { id: 'ex_ohp', sets: 5, reps: 5, restSeconds: 150 },
          { id: 'ex_sumo_deadlift', sets: 1, reps: 5, restSeconds: 180 },
          { id: 'ex_pullups', sets: 3, reps: 6, restSeconds: 120 },
        ],
      },
      { day: 'thu', label: 'Rest Day', isRestDay: true, items: [] },
      {
        day: 'fri',
        label: '5×5 Workout A',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 5, reps: 5, restSeconds: 180 },
          { id: 'ex_bench_press', sets: 5, reps: 5, restSeconds: 150 },
          { id: 'ex_barbell_row', sets: 5, reps: 5, restSeconds: 120 },
        ],
      },
      { day: 'sat', label: 'Rest Day', isRestDay: true, items: [] },
      { day: 'sun', label: 'Rest Day', isRestDay: true, items: [] },
    ],
  },
  {
    id: 'prog_starting_strength_inspired',
    name: 'Starting Strength–Inspired (3-Day)',
    sourceType: 'adapted_from_published',
    originalSource: 'Mark Rippetoe — Starting Strength: Basic Barbell Training',
    originalUrl: 'https://startingstrength.com/',
    sourceAttributionNote:
      'Adapted LEVEL UP version inspired by Starting Strength Novice Linear Progression. Uses Romanian/Sumo hinge and pull-ups/rows in place of power cleans; it is not the verbatim published book routine.',
    primaryObjective: 'Rapid novice barbell strength through 3×5 heavy compound progression',
    goals: ['strength', 'legs', 'chest', 'back'],
    experienceLevel: 'beginner',
    prerequisites: 'Comfortable learning hip-hinge, squat, and overhead press mechanics.',
    weeklyFrequency: 3,
    splitLabel: 'Alternating A/B · 3×/wk',
    estimatedMinutes: 45,
    equipmentSummary: 'Barbell, squat rack, flat bench, pull-up bar',
    equipmentTag: 'full_gym',
    shortDescription:
      'Adapted 3×5 novice linear strength plan inspired by Starting Strength (uses pull-ups & hinge variations).',
    rationale:
      'Using 3 working sets of 5 allows higher intensity with lower fatigue accumulation than 5×5, helping novices sustain linear progression longer.',
    strengths: [
      'Very focused and quick to learn',
      'Balances lower-body strength with overhead press and horizontal/vertical pulls',
    ],
    limitations: [
      'Adapted version omits power cleans from the original programme',
      'Low upper-body isolation volume (minimal lateral delts/biceps)',
    ],
    progressionMethod:
      'Add small increments (2.5 kg) each successful session once 3×5 reps are achieved with controlled tempo and safe bracing.',
    recoveryNotes:
      'Warm up thoroughly with empty-bar ramp sets. Rest 3–5 minutes between top sets when loads feel heavy.',
    suitableFor: [
      'Early-stage barbell lifters wanting focused strength gain',
    ],
    avoidOrModify: [
      'Not suited if you have zero barbell/rack access or prefer machine-guided hypertrophy',
    ],
    days: [
      {
        day: 'mon',
        label: 'Workout A (3×5)',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 3, reps: 5, restSeconds: 180 },
          { id: 'ex_bench_press', sets: 3, reps: 5, restSeconds: 180 },
          { id: 'ex_sumo_deadlift', sets: 1, reps: 5, restSeconds: 180 },
        ],
      },
      { day: 'tue', label: 'Rest Day', isRestDay: true, items: [] },
      {
        day: 'wed',
        label: 'Workout B (3×5)',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 3, reps: 5, restSeconds: 180 },
          { id: 'ex_ohp', sets: 3, reps: 5, restSeconds: 180 },
          { id: 'ex_chin_up', sets: 3, reps: 6, restSeconds: 120 },
          { id: 'ex_barbell_row', sets: 3, reps: 8, restSeconds: 90 },
        ],
      },
      { day: 'thu', label: 'Rest Day', isRestDay: true, items: [] },
      {
        day: 'fri',
        label: 'Workout A (3×5)',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 3, reps: 5, restSeconds: 180 },
          { id: 'ex_bench_press', sets: 3, reps: 5, restSeconds: 180 },
          { id: 'ex_rdl', sets: 2, reps: 8, restSeconds: 120 },
        ],
      },
      { day: 'sat', label: 'Rest Day', isRestDay: true, items: [] },
      { day: 'sun', label: 'Rest Day', isRestDay: true, items: [] },
    ],
  },
  {
    id: 'prog_stronglifts_inspired',
    name: 'StrongLifts 5×5–Inspired (3-Day)',
    sourceType: 'adapted_from_published',
    originalSource: 'Mehdi Hadim — StrongLifts 5×5',
    originalUrl: 'https://stronglifts.com/5x5/',
    sourceAttributionNote:
      'Adapted LEVEL UP template inspired by StrongLifts 5×5. Uses our bundled barbell hinge (Sumo Deadlift / RDL) and adds optional rear-delt/core support; not the official StrongLifts app programme.',
    primaryObjective: 'Build barbell strength cleanly with alternating A/B 5×5 workouts',
    goals: ['strength', 'legs', 'chest', 'back'],
    experienceLevel: 'beginner',
    weeklyFrequency: 3,
    splitLabel: 'Alternating A/B · 3×/wk',
    estimatedMinutes: 55,
    equipmentSummary: 'Barbell, rack, bench, optional cable/band',
    equipmentTag: 'full_gym',
    shortDescription:
      '5×5 A/B barbell progression with small optional posture/core finishing work.',
    rationale:
      'Starting light and adding small increments each session lets tendons and technique adapt steadily before weights approach personal limits.',
    strengths: [
      'Predictable structure with clear pass/fail progression rules',
      'Optional face pulls/plank balance the heavy pressing',
    ],
    limitations: [
      'Squatting 3×/week at 5×5 can accumulate fatigue rapidly for intermediates',
      'Adapted from original using bundled exercises (e.g., Sumo Deadlift / RDL)',
    ],
    progressionMethod:
      'Complete 5×5 cleanly before increasing weight by the smallest available plate jump next session.',
    recoveryNotes:
      'Drop to 3×5 once recovery demands exceed 3 days/week progress. Prioritise sleep and warm-up sets.',
    suitableFor: ['Novice lifters who enjoy structured barbell progression'],
    avoidOrModify: ['Reduce squat sets to 3×5 if knee or lower-back fatigue accumulates'],
    days: [
      {
        day: 'mon',
        label: 'SL-Inspired A',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 5, reps: 5, restSeconds: 180 },
          { id: 'ex_bench_press', sets: 5, reps: 5, restSeconds: 150 },
          { id: 'ex_barbell_row', sets: 5, reps: 5, restSeconds: 120 },
          { id: 'ex_face_pull', sets: 2, reps: 15, restSeconds: 60 },
        ],
      },
      { day: 'tue', label: 'Rest Day', isRestDay: true, items: [] },
      {
        day: 'wed',
        label: 'SL-Inspired B',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 5, reps: 5, restSeconds: 180 },
          { id: 'ex_ohp', sets: 5, reps: 5, restSeconds: 150 },
          { id: 'ex_sumo_deadlift', sets: 1, reps: 5, restSeconds: 180 },
          { id: 'ex_plank', sets: 2, durationSec: 45, restSeconds: 45 },
        ],
      },
      { day: 'thu', label: 'Rest Day', isRestDay: true, items: [] },
      {
        day: 'fri',
        label: 'SL-Inspired A',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 5, reps: 5, restSeconds: 180 },
          { id: 'ex_bench_press', sets: 5, reps: 5, restSeconds: 150 },
          { id: 'ex_barbell_row', sets: 5, reps: 5, restSeconds: 120 },
          { id: 'ex_hanging_leg_raise', sets: 2, reps: 10, restSeconds: 60 },
        ],
      },
      { day: 'sat', label: 'Rest Day', isRestDay: true, items: [] },
      { day: 'sun', label: 'Rest Day', isRestDay: true, items: [] },
    ],
  },
  {
    id: 'prog_upper_lower',
    name: 'Upper / Lower Split (4-Day)',
    sourceType: 'adapted_from_published',
    originalSource: "Lyle McDonald's Generic Bulking Routine Principles",
    originalUrl: 'https://bodyrecomposition.com/',
    sourceAttributionNote:
      'Adapted LEVEL UP 4-day Upper/Lower split informed by classic 2×/week frequency hypertrophy frameworks.',
    primaryObjective: 'Balanced muscle growth and strength hitting every muscle twice weekly',
    goals: ['hypertrophy', 'strength', 'v_taper', 'chest', 'back', 'legs', 'broad_shoulders', 'arms'],
    experienceLevel: 'intermediate',
    prerequisites: '3–6 months of consistent resistance training recommended.',
    weeklyFrequency: 4,
    splitLabel: 'Upper / Lower · 4×/wk',
    estimatedMinutes: 55,
    equipmentSummary: 'Full gym (barbell, dumbbells, cables, leg machines)',
    equipmentTag: 'full_gym',
    shortDescription:
      'Well-rounded 4-day split pairing heavy compounds and focused hypertrophy work twice per week per muscle group.',
    rationale:
      'Training each muscle group twice per week distributes weekly volume effectively without requiring 6 days in the gym.',
    strengths: [
      'Strong balance of volume, frequency, and recovery (3 rest days)',
      'Easy to customise emphasis toward V-taper, glutes, or arms',
    ],
    limitations: [
      'Lower-body days can feel taxing if pushed close to failure every set',
    ],
    progressionMethod:
      'Double progression within each rep range (e.g. 8–12). Add load once all sets hit the upper target with solid form.',
    recoveryNotes:
      'Typical layout: Mon/Tue on, Wed rest, Thu/Fri on, Sat/Sun rest. Deload volume ~30–40% every 6–8 weeks if fatigued.',
    suitableFor: ['Intermediates targeting muscle growth & strength on 4 days/week'],
    avoidOrModify: ['Beginners can start with 2 sets per exercise instead of 3–4'],
    days: [
      {
        day: 'mon',
        label: 'Upper A (Strength Bias)',
        isRestDay: false,
        items: [
          { id: 'ex_bench_press', sets: 3, reps: 6, restSeconds: 120 },
          { id: 'ex_barbell_row', sets: 3, reps: 8, restSeconds: 90 },
          { id: 'ex_incline_db_press', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_lat_pulldown', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_lateral_raise', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_tricep_pushdown', sets: 2, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'tue',
        label: 'Lower A (Quad Bias)',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 3, reps: 6, restSeconds: 150 },
          { id: 'ex_rdl', sets: 3, reps: 8, restSeconds: 120 },
          { id: 'ex_leg_press', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_leg_curl', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_calf_raise', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_hanging_leg_raise', sets: 2, reps: 12, restSeconds: 60 },
        ],
      },
      { day: 'wed', label: 'Rest / Mobility', isRestDay: true, items: [] },
      {
        day: 'thu',
        label: 'Upper B (Hypertrophy & V-Taper)',
        isRestDay: false,
        items: [
          { id: 'ex_ohp', sets: 3, reps: 8, restSeconds: 105 },
          { id: 'ex_pullups', sets: 3, reps: 8, restSeconds: 90 },
          { id: 'ex_cable_fly', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_seated_cable_row', sets: 3, reps: 12, restSeconds: 75 },
          { id: 'ex_lateral_raise', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_face_pull', sets: 2, reps: 15, restSeconds: 60 },
          { id: 'ex_bicep_curl', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'fri',
        label: 'Lower B (Hinge & Glutes)',
        isRestDay: false,
        items: [
          { id: 'ex_barbell_hip_thrust', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_bulgarian_split_squat', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_leg_extension', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_leg_curl', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_seated_calf_raise', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_ab_wheel', sets: 3, reps: 10, restSeconds: 60 },
        ],
      },
      { day: 'sat', label: 'Rest Day', isRestDay: true, items: [] },
      { day: 'sun', label: 'Rest Day', isRestDay: true, items: [] },
    ],
  },
  {
    id: 'prog_phul_inspired',
    name: 'PHUL-Inspired Upper / Lower (4-Day)',
    sourceType: 'adapted_from_published',
    originalSource: 'Brandon Campbell — PHUL (Power Hypertrophy Upper Lower)',
    originalUrl: 'https://www.muscleandstrength.com/workouts/phul-workout',
    sourceAttributionNote:
      'Adapted LEVEL UP version inspired by Brandon Campbell’s PHUL structure: two Power days (lower reps, higher load) and two Hypertrophy days (higher reps, more accessory volume).',
    primaryObjective: 'Train both maximal strength and hypertrophy in one 4-day week',
    goals: ['strength', 'hypertrophy', 'v_taper', 'chest', 'back', 'legs', 'arms'],
    experienceLevel: 'intermediate',
    prerequisites: 'Consistent technique on barbell squats, presses, hinges, and rows.',
    weeklyFrequency: 4,
    splitLabel: 'Power / Hypertrophy · 4×/wk',
    estimatedMinutes: 60,
    equipmentSummary: 'Full gym (barbell, dumbbells, cables, machines)',
    equipmentTag: 'full_gym',
    shortDescription:
      'Combines heavy Power Upper/Lower days (Mon/Tue) with higher-rep Hypertrophy Upper/Lower days (Thu/Fri).',
    rationale:
      'Separating low-rep strength stress from higher-rep volume days allows focused performance in both qualities across the week.',
    strengths: [
      'Great hybrid for lifters who want both strength PRs and muscle size',
      'Preserves 3 full recovery days per week',
    ],
    limitations: [
      'Higher weekly volume demands solid sleep, nutrition, and fatigue management',
    ],
    progressionMethod:
      'On Power days, progress weight steadily once target reps are achieved. On Hypertrophy days, use double progression within 8–15 reps.',
    recoveryNotes:
      'Keep 1–2 reps in reserve on compound lifts so cumulative fatigue does not erode form late in the week.',
    suitableFor: ['Intermediate lifters training 4 days/week'],
    avoidOrModify: ['Avoid jumping straight into 4 high-volume days if brand new to lifting'],
    days: [
      {
        day: 'mon',
        label: 'Upper Power',
        isRestDay: false,
        items: [
          { id: 'ex_bench_press', sets: 4, reps: 5, restSeconds: 150 },
          { id: 'ex_incline_db_press', sets: 3, reps: 8, restSeconds: 90 },
          { id: 'ex_barbell_row', sets: 4, reps: 5, restSeconds: 120 },
          { id: 'ex_lat_pulldown', sets: 3, reps: 8, restSeconds: 90 },
          { id: 'ex_ohp', sets: 3, reps: 6, restSeconds: 120 },
          { id: 'ex_bicep_curl', sets: 2, reps: 10, restSeconds: 60 },
        ],
      },
      {
        day: 'tue',
        label: 'Lower Power',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 4, reps: 5, restSeconds: 180 },
          { id: 'ex_sumo_deadlift', sets: 3, reps: 5, restSeconds: 180 },
          { id: 'ex_leg_press', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_leg_curl', sets: 3, reps: 10, restSeconds: 60 },
          { id: 'ex_calf_raise', sets: 4, reps: 10, restSeconds: 60 },
        ],
      },
      { day: 'wed', label: 'Rest Day', isRestDay: true, items: [] },
      {
        day: 'thu',
        label: 'Upper Hypertrophy',
        isRestDay: false,
        items: [
          { id: 'ex_incline_bb_press', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_cable_fly', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_seated_cable_row', sets: 3, reps: 12, restSeconds: 75 },
          { id: 'ex_db_row', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_lateral_raise', sets: 4, reps: 15, restSeconds: 60 },
          { id: 'ex_tricep_pushdown', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_hammer_curl', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'fri',
        label: 'Lower Hypertrophy',
        isRestDay: false,
        items: [
          { id: 'ex_rdl', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_walking_lunges', sets: 3, reps: 12, restSeconds: 75 },
          { id: 'ex_leg_extension', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_leg_curl', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_seated_calf_raise', sets: 3, reps: 15, restSeconds: 60 },
        ],
      },
      { day: 'sat', label: 'Rest Day', isRestDay: true, items: [] },
      { day: 'sun', label: 'Rest Day', isRestDay: true, items: [] },
    ],
  },
  {
    id: 'prog_progressive_hypertrophy',
    name: 'Progressive Hypertrophy (4-Day)',
    sourceType: 'classic_structure',
    originalSource: 'Evidence-Informed Hypertrophy Volume Principles',
    originalUrl: 'https://www.acsm.org/',
    sourceAttributionNote:
      'LEVEL UP moderate-volume 4-day hypertrophy plan emphasising full range of motion, controlled eccentrics, and double progression.',
    primaryObjective: 'Targeted muscle growth across chest, back, shoulders, arms, legs, and abs',
    goals: ['hypertrophy', 'v_taper', 'six_pack_abs', 'chest', 'broad_shoulders', 'back', 'arms', 'legs', 'glutes'],
    experienceLevel: 'intermediate',
    weeklyFrequency: 4,
    splitLabel: 'Hypertrophy UL · 4×/wk',
    estimatedMinutes: 60,
    equipmentSummary: 'Full gym (cables, machines, dumbbells, barbell)',
    equipmentTag: 'full_gym',
    shortDescription:
      'Stable, joint-friendly hypertrophy programme using cables, machines, and compounds for controlled tension.',
    rationale:
      'Prioritising exercises with smooth resistance curves and high stability makes it easier to progress volume near fatigue with consistent form.',
    strengths: [
      'Great coverage of lats, side delts, rear delts, upper chest, legs, and abs',
      'Predictable double progression without chasing max singles',
    ],
    limitations: [
      'Less focused on maximal 1–5 rep barbell strength',
    ],
    progressionMethod:
      'Add reps across sets from bottom to top of the target range (e.g. 8→12), then bump load by the smallest step.',
    recoveryNotes:
      'Track soreness and performance trends weekly; if reps drop two sessions in a row, take a light recovery week.',
    suitableFor: ['Intermediate lifters seeking balanced physique & muscle growth'],
    avoidOrModify: ['Trim total sets per muscle by ~25% during high-stress academic or work weeks'],
    days: [
      {
        day: 'mon',
        label: 'Upper A (Width & Chest)',
        isRestDay: false,
        items: [
          { id: 'ex_incline_db_press', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_lat_pulldown', sets: 4, reps: 10, restSeconds: 75 },
          { id: 'ex_machine_chest_press', sets: 3, reps: 12, restSeconds: 75 },
          { id: 'ex_lateral_raise', sets: 4, reps: 15, restSeconds: 60 },
          { id: 'ex_rear_delt_fly', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_overhead_tricep', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'tue',
        label: 'Lower A & Core',
        isRestDay: false,
        items: [
          { id: 'ex_leg_press', sets: 4, reps: 10, restSeconds: 90 },
          { id: 'ex_rdl', sets: 3, reps: 10, restSeconds: 105 },
          { id: 'ex_leg_extension', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_leg_curl', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_cable_crunch', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_calf_raise', sets: 3, reps: 15, restSeconds: 45 },
        ],
      },
      { day: 'wed', label: 'Rest Day', isRestDay: true, items: [] },
      {
        day: 'thu',
        label: 'Upper B (Back & Arms)',
        isRestDay: false,
        items: [
          { id: 'ex_seated_cable_row', sets: 4, reps: 10, restSeconds: 75 },
          { id: 'ex_db_shoulder_press', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_cable_fly', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_pullups', sets: 3, reps: 8, restSeconds: 90 },
          { id: 'ex_lateral_raise', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_bicep_curl', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_tricep_pushdown', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'fri',
        label: 'Lower B (Glutes & Core)',
        isRestDay: false,
        items: [
          { id: 'ex_barbell_hip_thrust', sets: 4, reps: 10, restSeconds: 90 },
          { id: 'ex_bulgarian_split_squat', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_leg_curl', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_seated_calf_raise', sets: 4, reps: 15, restSeconds: 45 },
          { id: 'ex_hanging_leg_raise', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      { day: 'sat', label: 'Rest Day', isRestDay: true, items: [] },
      { day: 'sun', label: 'Rest Day', isRestDay: true, items: [] },
    ],
  },
  {
    id: 'prog_ppl_6day',
    name: 'Push / Pull / Legs (6-Day)',
    sourceType: 'classic_structure',
    originalSource: 'Classic Bodybuilding PPL Split',
    originalUrl: 'https://www.nsca.com/',
    sourceAttributionNote:
      'LEVEL UP 6-day Push/Pull/Legs template with dedicated rest day and balanced V-taper/hypertrophy volume.',
    primaryObjective: 'High-frequency muscle hypertrophy grouped by movement pattern',
    goals: ['hypertrophy', 'v_taper', 'chest', 'back', 'broad_shoulders', 'arms', 'legs', 'glutes'],
    experienceLevel: 'intermediate',
    prerequisites: 'At least 6+ months consistent training and reliable sleep/nutrition.',
    weeklyFrequency: 6,
    splitLabel: 'PPL · 6×/wk',
    estimatedMinutes: 55,
    equipmentSummary: 'Full gym (barbell, dumbbells, cables, machines)',
    equipmentTag: 'full_gym',
    shortDescription:
      'Six focused sessions grouping pushing, pulling, and leg muscles twice weekly with one full rest day.',
    rationale:
      'Separating overlapping pressing and pulling muscle groups reduces direct session-to-session interference while accumulating high weekly volume.',
    strengths: [
      'Shorter, laser-focused sessions compared to full-body workouts',
      'Strong stimulus for chest, lats, delts, arms, and legs',
    ],
    limitations: [
      'High schedule commitment (6 days/week)',
      'Easy to accumulate systemic fatigue if taken to failure too often',
    ],
    progressionMethod:
      'Double progression on main lifts; leave 1–2 reps in reserve on most working sets.',
    recoveryNotes:
      'If energy dips mid-week, insert an extra rest day and rotate PPL continuously rather than skipping legs.',
    suitableFor: ['Committed intermediates with time and recovery capacity for 6 days/week'],
    avoidOrModify: ['Beginners or high-stress weeks should use the 3–4 day Upper/Lower or Full Body plans instead'],
    days: [
      {
        day: 'mon',
        label: 'Push A',
        isRestDay: false,
        items: [
          { id: 'ex_bench_press', sets: 3, reps: 6, restSeconds: 120 },
          { id: 'ex_incline_db_press', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_db_shoulder_press', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_lateral_raise', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_tricep_pushdown', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'tue',
        label: 'Pull A (V-Taper Focus)',
        isRestDay: false,
        items: [
          { id: 'ex_pullups', sets: 3, reps: 8, restSeconds: 90 },
          { id: 'ex_barbell_row', sets: 3, reps: 8, restSeconds: 90 },
          { id: 'ex_seated_cable_row', sets: 3, reps: 12, restSeconds: 75 },
          { id: 'ex_face_pull', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_bicep_curl', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'wed',
        label: 'Legs A',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 3, reps: 6, restSeconds: 150 },
          { id: 'ex_rdl', sets: 3, reps: 8, restSeconds: 120 },
          { id: 'ex_leg_press', sets: 3, reps: 12, restSeconds: 90 },
          { id: 'ex_leg_curl', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_calf_raise', sets: 3, reps: 15, restSeconds: 45 },
        ],
      },
      {
        day: 'thu',
        label: 'Push B',
        isRestDay: false,
        items: [
          { id: 'ex_ohp', sets: 3, reps: 8, restSeconds: 105 },
          { id: 'ex_incline_bb_press', sets: 3, reps: 8, restSeconds: 90 },
          { id: 'ex_cable_fly', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_lateral_raise', sets: 4, reps: 15, restSeconds: 60 },
          { id: 'ex_overhead_tricep', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'fri',
        label: 'Pull B',
        isRestDay: false,
        items: [
          { id: 'ex_lat_pulldown', sets: 4, reps: 10, restSeconds: 75 },
          { id: 'ex_db_row', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_db_pullover', sets: 2, reps: 12, restSeconds: 60 },
          { id: 'ex_rear_delt_fly', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_hammer_curl', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'sat',
        label: 'Legs B & Abs',
        isRestDay: false,
        items: [
          { id: 'ex_barbell_hip_thrust', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_bulgarian_split_squat', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_leg_extension', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_seated_calf_raise', sets: 3, reps: 15, restSeconds: 45 },
          { id: 'ex_hanging_leg_raise', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      { day: 'sun', label: 'Rest Day', isRestDay: true, items: [] },
    ],
  },
  {
    id: 'prog_phat_inspired',
    name: 'PHAT-Inspired (5-Day)',
    sourceType: 'adapted_from_published',
    originalSource: 'Dr. Layne Norton — PHAT (Power Hypertrophy Adaptive Training)',
    originalUrl: 'https://biolayne.com/',
    sourceAttributionNote:
      'Adapted LEVEL UP 5-day version inspired by Layne Norton’s PHAT framework (2 heavy Power days + 3 higher-rep Hypertrophy days). Volume is moderated relative to the original.',
    primaryObjective: 'Blend upper/lower strength progression with high-volume hypertrophy days',
    goals: ['hypertrophy', 'strength', 'v_taper', 'broad_shoulders', 'back', 'chest', 'arms', 'legs'],
    experienceLevel: 'advanced',
    prerequisites: 'At least 12+ months structured lifting and proven recovery capacity.',
    weeklyFrequency: 5,
    splitLabel: 'Power / Hypertrophy · 5×/wk',
    estimatedMinutes: 65,
    equipmentSummary: 'Full gym (barbell, dumbbells, cables, machines)',
    equipmentTag: 'full_gym',
    shortDescription:
      'Two heavy Power days (Upper/Lower) paired with three hypertrophy sessions (Back/Shoulders, Lower, Chest/Arms).',
    rationale:
      'Alternating mechanical tension strength days with focused muscle-group hypertrophy sessions drives broad volume across all major muscles.',
    strengths: [
      'Comprehensive stimulus across strength and hypertrophy',
      'Dedicated Back/Shoulders and Chest/Arms days support V-taper & arm focus',
    ],
    limitations: [
      'Demanding workload; not recommended for beginners or poor-sleep weeks',
    ],
    progressionMethod:
      'Progress weight gradually on Power days; add reps/sets cautiously on Hypertrophy days while monitoring recovery.',
    recoveryNotes:
      'Schedule planned deloads every 6–8 weeks and avoid grinding failed reps.',
    suitableFor: ['Experienced intermediate/advanced lifters with strong recovery habits'],
    avoidOrModify: ['Beginners should select Beginner Full Body, 5×5, or 4-day Upper/Lower instead'],
    days: [
      {
        day: 'mon',
        label: 'Upper Body Power',
        isRestDay: false,
        items: [
          { id: 'ex_bench_press', sets: 3, reps: 5, restSeconds: 150 },
          { id: 'ex_barbell_row', sets: 3, reps: 5, restSeconds: 120 },
          { id: 'ex_pullups', sets: 3, reps: 8, restSeconds: 90 },
          { id: 'ex_ohp', sets: 3, reps: 6, restSeconds: 120 },
          { id: 'ex_bicep_curl', sets: 2, reps: 10, restSeconds: 60 },
          { id: 'ex_tricep_pushdown', sets: 2, reps: 10, restSeconds: 60 },
        ],
      },
      {
        day: 'tue',
        label: 'Lower Body Power',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 3, reps: 5, restSeconds: 180 },
          { id: 'ex_rdl', sets: 3, reps: 6, restSeconds: 150 },
          { id: 'ex_leg_press', sets: 3, reps: 8, restSeconds: 120 },
          { id: 'ex_leg_curl', sets: 3, reps: 8, restSeconds: 60 },
          { id: 'ex_calf_raise', sets: 3, reps: 10, restSeconds: 60 },
        ],
      },
      { day: 'wed', label: 'Rest Day', isRestDay: true, items: [] },
      {
        day: 'thu',
        label: 'Back & Shoulders Hypertrophy',
        isRestDay: false,
        items: [
          { id: 'ex_lat_pulldown', sets: 3, reps: 12, restSeconds: 75 },
          { id: 'ex_seated_cable_row', sets: 3, reps: 12, restSeconds: 75 },
          { id: 'ex_db_row', sets: 3, reps: 12, restSeconds: 75 },
          { id: 'ex_db_shoulder_press', sets: 3, reps: 12, restSeconds: 75 },
          { id: 'ex_lateral_raise', sets: 4, reps: 15, restSeconds: 60 },
          { id: 'ex_rear_delt_fly', sets: 3, reps: 15, restSeconds: 60 },
        ],
      },
      {
        day: 'fri',
        label: 'Lower Body Hypertrophy',
        isRestDay: false,
        items: [
          { id: 'ex_barbell_hip_thrust', sets: 3, reps: 12, restSeconds: 90 },
          { id: 'ex_bulgarian_split_squat', sets: 3, reps: 12, restSeconds: 75 },
          { id: 'ex_leg_extension', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_leg_curl', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_seated_calf_raise', sets: 3, reps: 15, restSeconds: 45 },
        ],
      },
      {
        day: 'sat',
        label: 'Chest & Arms Hypertrophy',
        isRestDay: false,
        items: [
          { id: 'ex_incline_db_press', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_cable_fly', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_dips', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_bicep_curl', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_hammer_curl', sets: 2, reps: 12, restSeconds: 60 },
          { id: 'ex_overhead_tricep', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      { day: 'sun', label: 'Rest Day', isRestDay: true, items: [] },
    ],
  },
  {
    id: 'prog_arnold_adapted',
    name: 'Arnold Split–Inspired (6-Day)',
    sourceType: 'adapted_from_published',
    originalSource: 'Arnold Schwarzenegger — The New Encyclopedia of Modern Bodybuilding',
    originalUrl: 'https://www.simonandschuster.com/',
    sourceAttributionNote:
      'Adapted LEVEL UP version inspired by the classic Chest/Back, Shoulders/Arms, Legs antagonist split. Total sets per workout are trimmed from the historical double-session volume for realistic recovery.',
    primaryObjective: 'High-volume upper-body hypertrophy with antagonist Chest/Back & Shoulders/Arms pairing',
    goals: ['v_taper', 'hypertrophy', 'chest', 'back', 'broad_shoulders', 'arms', 'legs'],
    experienceLevel: 'advanced',
    prerequisites: 'Strong training base (12+ months), good shoulder tolerance, and 6 days/week schedule.',
    weeklyFrequency: 6,
    splitLabel: 'Chest/Back · Shld/Arms · Legs',
    estimatedMinutes: 65,
    equipmentSummary: 'Full gym (barbell, dumbbells, cables, machines)',
    equipmentTag: 'full_gym',
    shortDescription:
      'Classic antagonist split pairing Chest with Back, Shoulders with Arms, and dedicated Legs twice per week.',
    rationale:
      'Pairing opposing muscle groups (chest/back, biceps/triceps) enables crisp focus on upper-body aesthetics and arms without cutting workout frequency.',
    strengths: [
      'Dedicated arm and shoulder volume every 3 days',
      'Engaging antagonist muscle pairings',
    ],
    limitations: [
      'High weekly frequency and joint demand (elbows/shoulders)',
      'Adapted downward in volume because the original golden-era routine exceeds most non-professional recovery budgets',
    ],
    progressionMethod:
      'Double progression across 8–15 reps. Prioritise strict tempo and shoulder-friendly angles over ego loading.',
    recoveryNotes:
      'Ensure adequate protein, hydration, and 7.5–9 hours sleep. Swap to a 4-day split if elbow or shoulder tenderness appears.',
    suitableFor: ['Advanced lifters seeking focused Chest, Back, Shoulder & Arm development'],
    avoidOrModify: ['Not suitable for beginners or anyone training fewer than 5 days/week'],
    days: [
      {
        day: 'mon',
        label: 'Chest & Back A',
        isRestDay: false,
        items: [
          { id: 'ex_bench_press', sets: 3, reps: 8, restSeconds: 120 },
          { id: 'ex_pullups', sets: 3, reps: 8, restSeconds: 90 },
          { id: 'ex_incline_db_press', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_barbell_row', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_cable_fly', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'tue',
        label: 'Shoulders & Arms A',
        isRestDay: false,
        items: [
          { id: 'ex_ohp', sets: 3, reps: 8, restSeconds: 105 },
          { id: 'ex_lateral_raise', sets: 4, reps: 15, restSeconds: 60 },
          { id: 'ex_rear_delt_fly', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_bicep_curl', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_tricep_pushdown', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'wed',
        label: 'Legs & Abs A',
        isRestDay: false,
        items: [
          { id: 'ex_back_squat', sets: 3, reps: 8, restSeconds: 150 },
          { id: 'ex_rdl', sets: 3, reps: 10, restSeconds: 105 },
          { id: 'ex_leg_extension', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_leg_curl', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_calf_raise', sets: 3, reps: 15, restSeconds: 45 },
          { id: 'ex_hanging_leg_raise', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'thu',
        label: 'Chest & Back B',
        isRestDay: false,
        items: [
          { id: 'ex_incline_bb_press', sets: 3, reps: 8, restSeconds: 105 },
          { id: 'ex_lat_pulldown', sets: 4, reps: 10, restSeconds: 75 },
          { id: 'ex_machine_chest_press', sets: 3, reps: 12, restSeconds: 75 },
          { id: 'ex_seated_cable_row', sets: 3, reps: 12, restSeconds: 75 },
          { id: 'ex_db_pullover', sets: 2, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'fri',
        label: 'Shoulders & Arms B',
        isRestDay: false,
        items: [
          { id: 'ex_db_shoulder_press', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_lateral_raise', sets: 4, reps: 15, restSeconds: 60 },
          { id: 'ex_face_pull', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_hammer_curl', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_overhead_tricep', sets: 3, reps: 12, restSeconds: 60 },
        ],
      },
      {
        day: 'sat',
        label: 'Legs & Abs B',
        isRestDay: false,
        items: [
          { id: 'ex_leg_press', sets: 3, reps: 12, restSeconds: 90 },
          { id: 'ex_barbell_hip_thrust', sets: 3, reps: 10, restSeconds: 90 },
          { id: 'ex_walking_lunges', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_seated_calf_raise', sets: 3, reps: 15, restSeconds: 45 },
          { id: 'ex_ab_wheel', sets: 3, reps: 10, restSeconds: 60 },
        ],
      },
      { day: 'sun', label: 'Rest Day', isRestDay: true, items: [] },
    ],
  },
  {
    id: 'prog_calisthenics_foundations',
    name: 'Bodyweight & Calisthenics (3-Day)',
    sourceType: 'classic_structure',
    originalSource: 'Progressive Bodyweight & Calisthenics Principles',
    originalUrl: 'https://www.acsm.org/',
    sourceAttributionNote:
      'LEVEL UP home/park calisthenics programme using push-up, pull-up, row, squat, and core hold progressions.',
    primaryObjective: 'Build relative strength, push-up/pull-up capacity, and body control without weights',
    goals: ['calisthenics_skills', 'v_taper', 'six_pack_abs', 'general_fitness', 'movement_posture'],
    experienceLevel: 'beginner',
    weeklyFrequency: 3,
    splitLabel: 'Calisthenics · 3×/wk',
    estimatedMinutes: 40,
    equipmentSummary: 'Pull-up bar (or sturdy low bar) & floor mat',
    equipmentTag: 'bodyweight',
    shortDescription:
      'Equipment-minimal bodyweight strength routine building cleanly toward strict push-ups, pull-ups, dips, and L-sits.',
    rationale:
      'Relative strength improves fastest with crisp full-range reps, scapular preparation, and gradual leverage progressions rather than sloppy volume.',
    strengths: [
      'Works anywhere with minimal equipment',
      'Directly tracks push-up & pull-up progressions',
    ],
    limitations: [
      'Harder to overload heavy lower-body hinge strength without external weights',
    ],
    progressionMethod:
      'Progress reps first, then move to harder leverage variations (e.g., Incline → Standard → Decline → Archer Push-Up).',
    recoveryNotes:
      'Rest 60–120 seconds between tough sets; allow full tendon recovery between high-tension skill holds.',
    suitableFor: ['Home/outdoor athletes, students, and bodyweight skill seekers'],
    avoidOrModify: ['Use assisted rows/scapular pull-ups before strict pull-ups'],
    days: [
      {
        day: 'mon',
        label: 'Push, Pull & Core A',
        isRestDay: false,
        items: [
          { id: 'ex_pushups', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_pullups', sets: 3, reps: 6, restSeconds: 105 },
          { id: 'ex_bodyweight_squat', sets: 3, reps: 15, restSeconds: 60 },
          { id: 'ex_scapular_pullup', sets: 2, reps: 10, restSeconds: 60 },
          { id: 'ex_l_sit', sets: 3, durationSec: 20, restSeconds: 60 },
        ],
      },
      { day: 'tue', label: 'Mobility / Rest', isRestDay: true, items: [] },
      {
        day: 'wed',
        label: 'Skills & Balance B',
        isRestDay: false,
        items: [
          { id: 'ex_pike_pushups', sets: 3, reps: 8, restSeconds: 90 },
          { id: 'ex_inverted_row', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_bulgarian_split_squat', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_diamond_pushup', sets: 2, reps: 10, restSeconds: 75 },
          { id: 'ex_plank', sets: 3, durationSec: 40, restSeconds: 45 },
        ],
      },
      { day: 'thu', label: 'Rest Day', isRestDay: true, items: [] },
      {
        day: 'fri',
        label: 'Push, Pull & Core C',
        isRestDay: false,
        items: [
          { id: 'ex_dips', sets: 3, reps: 8, restSeconds: 90 },
          { id: 'ex_chin_up', sets: 3, reps: 6, restSeconds: 105 },
          { id: 'ex_decline_pushup', sets: 3, reps: 10, restSeconds: 75 },
          { id: 'ex_lying_leg_raise', sets: 3, reps: 12, restSeconds: 60 },
          { id: 'ex_dead_hang', sets: 2, durationSec: 30, restSeconds: 60 },
        ],
      },
      { day: 'sat', label: 'Rest / Walk', isRestDay: true, items: [] },
      { day: 'sun', label: 'Rest Day', isRestDay: true, items: [] },
    ],
  },
];

export function instantiateProgramDayExercises(day: ProgramDayTemplate): WorkoutExercise[] {
  const byId = new Map(BUNDLED_EXERCISE_LIBRARY.map((e) => [e.id, e]));
  const result: WorkoutExercise[] = [];
  for (const item of day.items) {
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
      restSeconds: item.restSeconds ?? def.restSeconds,
      sets,
    });
  }
  return result;
}

export function buildRoutinesFromProgram(program: WorkoutProgramDefinition): GymRoutine[] {
  const now = new Date().toISOString();
  return program.days
    .filter((d) => !d.isRestDay && d.items.length > 0)
    .map((day) => ({
      id: makeId('rt'),
      name: `${program.name.split(' (')[0]} — ${day.label}`,
      notes: `${program.estimatedMinutes} min · ${program.splitLabel}`,
      programId: program.id,
      exercises: instantiateProgramDayExercises(day),
      updatedAt: now,
    }));
}

export function buildWeeklyPlanFromProgram(
  program: WorkoutProgramDefinition,
  syncToTasks = true
): WeeklyWorkoutPlan {
  const days = {} as Record<WeekdayKey, WeeklyWorkoutDay>;
  for (const d of program.days) {
    days[d.day] = {
      day: d.day,
      label: d.label,
      isRestDay: d.isRestDay,
      notes: d.notes || `${program.name} (${program.splitLabel})`,
      exercises: d.isRestDay ? [] : instantiateProgramDayExercises(d),
    };
  }
  return {
    id: makeId('wplan'),
    name: program.name,
    syncToTasks,
    days,
    updatedAt: new Date().toISOString(),
  };
}

export interface ProgramMatchResult {
  program: WorkoutProgramDefinition;
  score: number;
  reasons: string[];
  caution?: string;
}

/**
 * Intelligent, honest program recommendation helper.
 * Never pushes advanced programs to beginners without explaining prerequisites.
 */
export function rankProgramsForUser(params: {
  goal?: ExerciseGoalId | 'all';
  experience: 'beginner' | 'intermediate' | 'advanced';
  equipment: ProgramEquipmentTag | 'any';
  availableDays: number;
}): ProgramMatchResult[] {
  const expRank = { beginner: 0, intermediate: 1, advanced: 2 };
  const userExp = expRank[params.experience];

  return WORKOUT_PROGRAMS.map((program) => {
    let score = 0;
    const reasons: string[] = [];
    let caution: string | undefined;

    if (params.goal && params.goal !== 'all') {
      if (program.goals.includes(params.goal)) {
        score += 40;
        reasons.push('Matches selected goal');
      } else {
        score -= 10;
      }
    }

    const progExp = expRank[program.experienceLevel];
    if (progExp === userExp) {
      score += 25;
      reasons.push(`Designed for ${params.experience} lifters`);
    } else if (progExp < userExp) {
      score += 10;
    } else if (progExp > userExp) {
      score -= progExp - userExp === 2 ? 35 : 18;
      caution = `Requires ${program.experienceLevel} experience${
        program.prerequisites ? `: ${program.prerequisites}` : ''
      }`;
    }

    if (params.equipment !== 'any') {
      if (program.equipmentTag === params.equipment) {
        score += 20;
        reasons.push('Fits your equipment');
      } else if (params.equipment === 'full_gym') {
        score += 10;
      } else if (program.equipmentTag === 'full_gym') {
        score -= 25;
        caution = caution || 'Requires full gym equipment (rack/machines/cables)';
      }
    }

    if (program.weeklyFrequency <= params.availableDays) {
      score += 15;
      reasons.push(`Fits ${params.availableDays} days/wk`);
    } else {
      score -= 20;
      caution =
        caution ||
        `Calls for ${program.weeklyFrequency} days/wk (you selected ${params.availableDays})`;
    }

    return { program, score, reasons, caution };
  }).sort((a, b) => b.score - a.score);
}
