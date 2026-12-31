import type { ExerciseDefinition, ExerciseInputMode } from '../types/levelup';
import { enrichExerciseWithGuidelines } from './exerciseGuidelines';
import { RESTORED_AND_EXPANDED_EXERCISES } from './exerciseLibraryExpanded';

const BASE_EXERCISES: ExerciseDefinition[] = [
  // Chest
  {
    id: 'ex_bench_press',
    name: 'Barbell Bench Press',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Triceps', 'Front Delts'],
    equipment: 'Barbell',
    inputMode: 'weight_reps',
    restSeconds: 120,
    instructions: [
      'Retract shoulder blades gently into the bench and plant both feet flat.',
      'Lower the bar under control to mid-chest with elbows around 45 degrees.',
      'Drive upward smoothly without bouncing the bar off the sternum.',
    ],
  },
  {
    id: 'ex_incline_db_press',
    name: 'Incline Dumbbell Press',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Shoulders', 'Triceps'],
    equipment: 'Dumbbell',
    inputMode: 'weight_reps',
    restSeconds: 90,
    instructions: [
      'Set the bench to 30 degrees to bias upper chest without straining shoulders.',
      'Lower dumbbells beside upper chest until forearms remain vertical.',
      'Press up cleanly in a slight arc without clanking bells together.',
    ],
  },
  {
    id: 'ex_pushups',
    name: 'Push-Ups',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Core', 'Triceps'],
    equipment: 'Bodyweight',
    inputMode: 'bodyweight_reps',
    restSeconds: 60,
    variations: ['Standard', 'Diamond', 'Decline', 'Incline', 'Wide-Grip', 'Archer'],
    instructions: [
      'Keep a straight plank line from heels to crown with ribs braced.',
      'Lower chest close to the floor with elbows tucked ~45 degrees.',
      'Press away explosively while maintaining core tension.',
    ],
  },
  {
    id: 'ex_dips',
    name: 'Parallel Bar Dips',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Triceps', 'Shoulders'],
    equipment: 'Bodyweight',
    inputMode: 'weighted_or_assisted',
    restSeconds: 90,
    variations: ['Bodyweight', 'Chest Lean', 'Bench Dip'],
    instructions: [
      'Support weight on straight arms with depressed shoulders.',
      'Descend with control until upper arms are roughly parallel to the floor.',
      'Press back up cleanly without shrugging ears toward shoulders.',
    ],
  },
  {
    id: 'ex_cable_fly',
    name: 'Cable Chest Fly',
    muscleGroup: 'Chest',
    secondaryMuscles: ['Front Delts'],
    equipment: 'Cable',
    inputMode: 'weight_reps',
    restSeconds: 60,
    instructions: [
      'Step forward into a stable staggered stance with soft elbows.',
      'Bring handles together in front of lower sternum by squeezing pecs.',
      'Control the stretch back without letting shoulders roll forward.',
    ],
  },

  // Back
  {
    id: 'ex_pullups',
    name: 'Pull-Ups',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps', 'Forearms'],
    equipment: 'Bodyweight',
    inputMode: 'weighted_or_assisted',
    restSeconds: 105,
    variations: ['Standard Overhand', 'Chin-Up', 'Neutral Grip', 'Wide-Grip', 'Commando'],
    instructions: [
      'Start from an active dead hang with shoulder blades pulled slightly down.',
      'Pull chest toward the bar while driving elbows down toward hips.',
      'Lower under control all the way to full elbow extension.',
    ],
  },
  {
    id: 'ex_barbell_row',
    name: 'Barbell Bent-Over Row',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps', 'Posterior Chain'],
    equipment: 'Barbell',
    inputMode: 'weight_reps',
    restSeconds: 90,
    instructions: [
      'Hinge at the hips with a neutral spine until torso sits around 45 degrees.',
      'Row the bar cleanly toward lower ribs/navel, pausing briefly at the top.',
      'Avoid jerking with the lower back on heavier sets.',
    ],
  },
  {
    id: 'ex_db_row',
    name: 'One-Arm Dumbbell Row',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps', 'Rear Delts'],
    equipment: 'Dumbbell',
    inputMode: 'weight_reps',
    restSeconds: 75,
    instructions: [
      'Brace non-working hand firmly on bench with flat back.',
      'Sweep the dumbbell back toward the hip rather than straight up to shoulder.',
      'Stretch fully at the bottom before the next rep.',
    ],
  },
  {
    id: 'ex_lat_pulldown',
    name: 'Lat Pulldown',
    muscleGroup: 'Back',
    secondaryMuscles: ['Biceps'],
    equipment: 'Cable',
    inputMode: 'weight_reps',
    restSeconds: 75,
    instructions: [
      'Lock thighs under pad and grip slightly wider than shoulder width.',
      'Pull bar to upper chest while keeping torso mostly upright.',
      'Control the eccentric return to stretch the lats fully.',
    ],
  },
  {
    id: 'ex_seated_cable_row',
    name: 'Seated Cable Row',
    muscleGroup: 'Back',
    secondaryMuscles: ['Rear Delts', 'Biceps'],
    equipment: 'Cable',
    inputMode: 'weight_reps',
    restSeconds: 75,
    instructions: [
      'Sit tall with knees slightly bent and chest lifted.',
      'Pull handle toward midsection while squeezing shoulder blades together.',
      'Return slowly forward without rounding the lumbar spine.',
    ],
  },

  // Shoulders
  {
    id: 'ex_ohp',
    name: 'Overhead Press',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Triceps', 'Core'],
    equipment: 'Barbell',
    inputMode: 'weight_reps',
    restSeconds: 105,
    instructions: [
      'Grip just outside shoulder width, brace glutes and abs.',
      'Press vertically past the face and lock out directly over mid-foot.',
      'Lower back to upper chest without excessive lumbar arch.',
    ],
  },
  {
    id: 'ex_db_shoulder_press',
    name: 'Seated Dumbbell Press',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Triceps'],
    equipment: 'Dumbbell',
    inputMode: 'weight_reps',
    restSeconds: 90,
    instructions: [
      'Sit tall with elbows angled slightly in front of torso.',
      'Press smoothly overhead without touching dumbbells together aggressively.',
      'Lower until bells reach ear height.',
    ],
  },
  {
    id: 'ex_lateral_raise',
    name: 'Dumbbell Lateral Raise',
    muscleGroup: 'Shoulders',
    equipment: 'Dumbbell',
    inputMode: 'weight_reps',
    restSeconds: 60,
    instructions: [
      'Start with slight forward torso lean and soft elbows.',
      'Raise arms out toward side walls up to shoulder height.',
      'Control the lowering phase for steady deltoid tension.',
    ],
  },
  {
    id: 'ex_face_pull',
    name: 'Cable Face Pull',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Upper Back'],
    equipment: 'Cable',
    inputMode: 'weight_reps',
    restSeconds: 60,
    instructions: [
      'Set rope attachment at upper-chest height.',
      'Pull rope toward forehead while externally rotating hands back.',
      'Hold briefly at peak contraction for shoulder health.',
    ],
  },
  {
    id: 'ex_pike_pushups',
    name: 'Pike Push-Ups',
    muscleGroup: 'Shoulders',
    secondaryMuscles: ['Triceps'],
    equipment: 'Bodyweight',
    inputMode: 'bodyweight_reps',
    restSeconds: 75,
    variations: ['Floor Pike', 'Elevated Feet'],
    instructions: [
      'Set hands shoulder-width in an inverted V pike posture.',
      'Lower forehead forward in front of hands rather than straight down.',
      'Press back through palms to full extension.',
    ],
  },

  // Legs
  {
    id: 'ex_back_squat',
    name: 'Back Squat',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes', 'Core'],
    equipment: 'Barbell',
    inputMode: 'weight_reps',
    restSeconds: 150,
    instructions: [
      'Brace midsection deeply before descending.',
      'Sit hips down and track knees cleanly over toes to desired depth.',
      'Drive through full foot to stand strong.',
    ],
  },
  {
    id: 'ex_goblet_squat',
    name: 'Goblet Squat',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Core', 'Glutes'],
    equipment: 'Dumbbell',
    inputMode: 'weight_reps',
    restSeconds: 90,
    instructions: [
      'Hold dumbbell/kettlebell vertically tight against upper chest.',
      'Keep elbows tucked inside knees at the bottom.',
      'Stand upright smoothly without heels lifting.',
    ],
  },
  {
    id: 'ex_rdl',
    name: 'Romanian Deadlift',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Hamstrings', 'Glutes', 'Lower Back'],
    equipment: 'Barbell',
    inputMode: 'weight_reps',
    restSeconds: 120,
    instructions: [
      'Unlock knees slightly and keep bar/dumbbells shaving thighs.',
      'Push hips straight back until a strong hamstring stretch is felt.',
      'Drive hips forward cleanly without hyperextending lower back.',
    ],
  },
  {
    id: 'ex_bulgarian_split_squat',
    name: 'Bulgarian Split Squat',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes'],
    equipment: 'Dumbbell',
    inputMode: 'weight_reps',
    restSeconds: 90,
    instructions: [
      'Place rear laces lightly on bench; most weight remains on front leg.',
      'Lower straight down until front thigh is parallel to floor.',
      'Drive smoothly through front mid-foot.',
    ],
  },
  {
    id: 'ex_leg_press',
    name: 'Leg Press',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes'],
    equipment: 'Machine',
    inputMode: 'weight_reps',
    restSeconds: 105,
    instructions: [
      'Keep lower back and hips pressed flush against the pad.',
      'Lower sled until knees reach deep flexion without tailbone tucking.',
      'Press evenly without locking knees forcefully.',
    ],
  },
  {
    id: 'ex_calf_raise',
    name: 'Standing Calf Raise',
    muscleGroup: 'Legs',
    equipment: 'Bodyweight',
    inputMode: 'weighted_or_assisted',
    restSeconds: 45,
    variations: ['Two-Leg', 'Single-Leg'],
    instructions: [
      'Pause 1 second in the full bottom stretch on every rep.',
      'Rise smoothly onto balls of feet and squeeze at the top.',
    ],
  },
  {
    id: 'ex_bodyweight_squat',
    name: 'Bodyweight Squats',
    muscleGroup: 'Legs',
    secondaryMuscles: ['Glutes'],
    equipment: 'Bodyweight',
    inputMode: 'bodyweight_reps',
    restSeconds: 60,
    variations: ['Standard', 'Jump Squat', 'Tempo 3-1-1'],
    instructions: [
      'Set feet shoulder-width and keep chest tall.',
      'Lower hips below parallel cleanly, then stand upright.',
    ],
  },

  // Arms
  {
    id: 'ex_bicep_curl',
    name: 'Dumbbell Bicep Curls',
    muscleGroup: 'Arms',
    secondaryMuscles: ['Forearms'],
    equipment: 'Dumbbell',
    inputMode: 'weight_reps',
    restSeconds: 60,
    instructions: [
      'Pin elbows softly beside ribcage without swinging torso.',
      'Curl smoothly with palms rotating up; lower for 2 full seconds.',
    ],
  },
  {
    id: 'ex_hammer_curl',
    name: 'Hammer Curls',
    muscleGroup: 'Arms',
    secondaryMuscles: ['Forearms'],
    equipment: 'Dumbbell',
    inputMode: 'weight_reps',
    restSeconds: 60,
    instructions: [
      'Maintain neutral palms facing inward throughout the lift.',
      'Keep upper arms steady while curling to shoulder level.',
    ],
  },
  {
    id: 'ex_tricep_pushdown',
    name: 'Tricep Rope Pushdown',
    muscleGroup: 'Arms',
    equipment: 'Cable',
    inputMode: 'weight_reps',
    restSeconds: 60,
    instructions: [
      'Keep upper arms locked beside torso.',
      'Extend forearms down and spread rope handles slightly at bottom lockout.',
    ],
  },
  {
    id: 'ex_overhead_tricep',
    name: 'Overhead Dumbbell Tricep Extension',
    muscleGroup: 'Arms',
    equipment: 'Dumbbell',
    inputMode: 'weight_reps',
    restSeconds: 60,
    instructions: [
      'Brace ribs down and keep elbows pointing upward.',
      'Lower behind head slowly for a long-head stretch, then extend cleanly.',
    ],
  },

  // Core / Isometrics
  {
    id: 'ex_plank',
    name: 'Plank Hold',
    muscleGroup: 'Core',
    equipment: 'Bodyweight',
    inputMode: 'timed_hold',
    restSeconds: 45,
    variations: ['Forearm Plank', 'High Plank', 'Side Plank', 'RKC Plank'],
    instructions: [
      'Squeeze glutes and brace abs as if preparing for a gentle tap.',
      'Keep neck neutral and avoid letting hips sag toward the mat.',
    ],
  },
  {
    id: 'ex_dead_hang',
    name: 'Dead Hang',
    muscleGroup: 'Core',
    secondaryMuscles: ['Back', 'Forearms'],
    equipment: 'Bodyweight',
    inputMode: 'timed_hold',
    restSeconds: 60,
    variations: ['Relaxed Shoulder Stretch', 'Active Scapular Hang'],
    instructions: [
      'Grip bar firmly with thumbs wrapped around.',
      'Breathe steadily through nose and control shoulder stability.',
    ],
  },
  {
    id: 'ex_hanging_leg_raise',
    name: 'Hanging Knee / Leg Raises',
    muscleGroup: 'Core',
    equipment: 'Bodyweight',
    inputMode: 'bodyweight_reps',
    restSeconds: 60,
    variations: ['Bent Knee', 'Straight Leg', 'Toes to Bar'],
    instructions: [
      'Control swing first, then curl pelvis upward—not just hip flexors.',
      'Lower slowly to prevent swinging.',
    ],
  },
  {
    id: 'ex_russian_twist',
    name: 'Russian Twists',
    muscleGroup: 'Core',
    equipment: 'Kettlebell',
    inputMode: 'weight_reps',
    restSeconds: 45,
    instructions: [
      'Sit balanced on sit-bones with chest lifted and torso hinged back.',
      'Rotate ribcage calmly side to side rather than whipping arms.',
    ],
  },
  {
    id: 'ex_cable_crunch',
    name: 'Cable Kneeling Crunches',
    muscleGroup: 'Core',
    equipment: 'Cable',
    inputMode: 'weight_reps',
    restSeconds: 45,
    variations: ['Rope Crunch', 'Straight Bar Crunch', 'Single Arm Cable Crunch'],
    instructions: [
      'Kneel facing cable stack holding rope attachment beside ears.',
      'Flex spine downward, bringing ribcage toward pelvis rather than just hinging hips.',
      'Return with control maintaining constant tension on abdominals.',
    ],
  },
  {
    id: 'ex_weighted_crunch',
    name: 'Weighted Floor Crunches',
    muscleGroup: 'Core',
    equipment: 'Dumbbell',
    inputMode: 'weight_reps',
    restSeconds: 45,
    variations: ['Plate Chest Crunch', 'Decline Bench Crunch'],
    instructions: [
      'Hold plate or dumbbell across chest securely.',
      'Lift shoulder blades off floor by contracting upper abs, breathing out as you crunch.',
    ],
  },
  {
    id: 'ex_bicycle_crunch',
    name: 'Bicycle Crunches',
    muscleGroup: 'Core',
    equipment: 'Bodyweight',
    inputMode: 'bodyweight_reps',
    restSeconds: 45,
    variations: ['Slow Controlled', 'Standard Pace'],
    instructions: [
      'Lie flat with hands gently behind ears and knees raised to 90 degrees.',
      'Rotate opposite elbow toward opposing knee while extending the other leg fully.',
      'Focus on ribcage rotation rather than yoking your neck.',
    ],
  },
  {
    id: 'ex_side_plank',
    name: 'Side Plank Hold',
    muscleGroup: 'Core',
    equipment: 'Bodyweight',
    inputMode: 'timed_hold',
    restSeconds: 45,
    variations: ['Forearm Side Plank', 'Raised Leg Side Plank', 'Knee Side Plank'],
    instructions: [
      'Support body on forearm with elbow directly beneath shoulder.',
      'Lift hips so body forms a straight diagonal line from head to feet.',
    ],
  },
  {
    id: 'ex_lying_leg_raise',
    name: 'Lying Leg Raises',
    muscleGroup: 'Core',
    equipment: 'Bodyweight',
    inputMode: 'bodyweight_reps',
    restSeconds: 45,
    variations: ['Flat Bench Leg Raises', 'Floor Leg Raises', 'Flutter Kicks'],
    instructions: [
      'Lie flat on back with hands under glutes or gripping bench edges.',
      'Raise straight legs upward under control until vertical, then lower without arching lower back.',
    ],
  },
];

const LEGACY_EXERCISE_ALIASES: Record<string, string> = {
  'overhead barbell press': 'ex_ohp',
  'lateral raises': 'ex_lateral_raise',
  'tricep rope pushdowns': 'ex_tricep_pushdown',
  'lat pulldowns': 'ex_lat_pulldown',
  'calf raises': 'ex_calf_raise',
  'hanging leg raises': 'ex_hanging_leg_raise',
  'kettlebell swing': 'ex_kb_swing',
  'ab wheel rollout': 'ex_ab_wheel',
  'pull ups': 'ex_pullups',
  'pull-ups': 'ex_pullups',
  'push ups': 'ex_pushups',
  'push-ups': 'ex_pushups',
};

export const BUNDLED_EXERCISE_LIBRARY: ExerciseDefinition[] = [
  ...BASE_EXERCISES,
  ...RESTORED_AND_EXPANDED_EXERCISES,
].map(enrichExerciseWithGuidelines);

export function inferExerciseDefinition(
  name: string,
  customExercises: ExerciseDefinition[] = []
): ExerciseDefinition {
  const lower = name.trim().toLowerCase();
  const all = [...customExercises, ...BUNDLED_EXERCISE_LIBRARY];
  const exact = all.find((e) => e.name.toLowerCase() === lower);
  if (exact) return exact;
  const aliasId = LEGACY_EXERCISE_ALIASES[lower];
  if (aliasId) {
    const aliased = BUNDLED_EXERCISE_LIBRARY.find((e) => e.id === aliasId);
    if (aliased) return aliased;
  }

  // Smart heuristic inference for user-created or historical exercises
  let inputMode: ExerciseInputMode = 'weight_reps';
  if (/(plank|hold|hang|wall sit|isometric|hollow)/i.test(lower)) {
    inputMode = 'timed_hold';
  } else if (/(pull[- ]?up|chin[- ]?up|dip)/i.test(lower)) {
    inputMode = 'weighted_or_assisted';
  } else if (/(push[- ]?up|burpee|sit[- ]?up|crunch|leg raise|pike|jumping)/i.test(lower)) {
    inputMode = 'bodyweight_reps';
  }

  let muscleGroup = 'Strength';
  if (/(bench|chest|pec|push[- ]?up|fly)/i.test(lower)) muscleGroup = 'Chest';
  else if (/(row|pull[- ]?up|chin[- ]?up|lat|pulldown)/i.test(lower)) muscleGroup = 'Back';
  else if (/(squat|leg|rdl|deadlift|lunge|calf|hamstring)/i.test(lower)) muscleGroup = 'Legs';
  else if (/(press|shoulder|delt|lateral|face pull|pike)/i.test(lower)) muscleGroup = 'Shoulders';
  else if (/(curl|tricep|bicep|arm|dip)/i.test(lower)) muscleGroup = 'Arms';
  else if (/(plank|ab|core|twist|leg raise|hang)/i.test(lower)) muscleGroup = 'Core';

  const equipment =
    inputMode === 'bodyweight_reps' || inputMode === 'timed_hold'
      ? 'Bodyweight'
      : /(dumbbell|db)/i.test(lower)
      ? 'Dumbbell'
      : /(cable|pulldown|pushdown|rope)/i.test(lower)
      ? 'Cable'
      : /(machine|leg press)/i.test(lower)
      ? 'Machine'
      : /(kettlebell|kb)/i.test(lower)
      ? 'Kettlebell'
      : 'Barbell';

  return {
    id: `inferred_${lower.replace(/[^a-z0-9]+/g, '_')}`,
    name: name.trim(),
    muscleGroup,
    equipment,
    inputMode,
    restSeconds: inputMode === 'timed_hold' ? 45 : 75,
  };
}
