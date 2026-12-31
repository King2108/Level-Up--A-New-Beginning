import type {
  ExerciseCategory,
  ExerciseClassification,
  ExerciseDefinition,
  ExerciseDifficulty,
  ExerciseReference,
} from '../types/levelup';
import { VERIFIED_REFS } from './exerciseReferences';

function inferCategory(ex: ExerciseDefinition): ExerciseCategory {
  if (ex.category) return ex.category;
  const n = ex.name.toLowerCase();
  if (/pelvic|kegel/.test(n)) return 'pelvic_floor';
  if (/pendulum|external rotation|internal rotation|scapular retraction/.test(n)) return 'rehab_education';
  if (/push-up|pushup|pull-up|pullup|chin-up|dip|dead hang|handstand|l-sit|v-sit|lever|planche|pistol|human flag|muscle-up|inverted/.test(n)) {
    return 'calisthenics';
  }
  if (/circle|roll|car|wall slide|wall angel|cat-cow|open-book|thread the needle|90\/90|dorsiflexion|greatest stretch/.test(n)) {
    return 'mobility';
  }
  if (/stretch|child's pose/.test(n)) return 'flexibility';
  if (/walk|jog|run|sprint|cycl|jump rope|jumping jack|high knee|mountain climber|burpee|stair/.test(n)) {
    return 'cardio';
  }
  if (/jump|hop|plyo/.test(n)) return 'plyometrics';
  if (/balance|bird-dog|dead bug|heel-to-toe/.test(n)) return 'balance';
  if (/downward|warrior|cobra|supine|bridge/.test(n)) return 'yoga';
  return 'strength';
}

function inferDifficulty(ex: ExerciseDefinition, cat: ExerciseCategory): ExerciseDifficulty {
  if (ex.difficulty) return ex.difficulty;
  const n = ex.name.toLowerCase();
  if (/archer|muscle-up|pistol|planche|lever|human flag|handstand push|v-sit|plyo|sprint/.test(n)) {
    return 'advanced';
  }
  if (/barbell|bulgarian|hanging leg|pull-up|dip|romanian|overhead press|incline|decline|hip thrust|sumo|l-sit|box jump|burpee|ab wheel|kb swing|kettlebell/.test(n)) {
    return 'intermediate';
  }
  if (cat === 'mobility' || cat === 'flexibility' || cat === 'pelvic_floor' || cat === 'balance') {
    return 'beginner';
  }
  return 'beginner';
}

function inferClassification(ex: ExerciseDefinition, cat: ExerciseCategory): ExerciseClassification {
  if (ex.classification) return ex.classification;
  if (cat === 'pelvic_floor' || cat === 'rehab_education') return 'rehab_education';
  if (cat === 'mobility') return 'mobility';
  if (cat === 'flexibility' || cat === 'yoga') return 'flexibility';
  return 'general_fitness';
}

function inferReferences(ex: ExerciseDefinition, cat: ExerciseCategory): ExerciseReference[] {
  if (ex.references && ex.references.length > 0) return ex.references;
  const n = ex.name.toLowerCase();
  if (cat === 'pelvic_floor') {
    return [VERIFIED_REFS.nhs_pelvic, VERIFIED_REFS.mayo_kegel_men, VERIFIED_REFS.mayo_kegel_women];
  }
  if (cat === 'rehab_education' || /shoulder|wall slide|wall angel|doorway|cross-body|pendulum|scapular|rotat/.test(n)) {
    return [VERIFIED_REFS.aaos_shoulder, VERIFIED_REFS.nhs_shoulder, VERIFIED_REFS.harvard_shoulder];
  }
  if (cat === 'mobility' || cat === 'flexibility' || cat === 'yoga') {
    return [VERIFIED_REFS.mayo_stretching, VERIFIED_REFS.mayo_basic_stretches, VERIFIED_REFS.acsm_guidelines];
  }
  if (cat === 'cardio') {
    return [VERIFIED_REFS.who_activity, VERIFIED_REFS.cdc_adults];
  }
  return [VERIFIED_REFS.mayo_strength, VERIFIED_REFS.mayo_weight_form, VERIFIED_REFS.cdc_adults];
}

function inferPrescription(ex: ExerciseDefinition, cat: ExerciseCategory, diff: ExerciseDifficulty): string {
  if (ex.recommendedPrescription) return ex.recommendedPrescription;
  switch (cat) {
    case 'pelvic_floor':
      return ex.inputMode === 'timed_hold'
        ? '1–2 gentle sets of 5–8 slow cycles (stop early if tired or tense)'
        : '1–2 gentle sets of 6–10 crisp contract-and-relax reps';
    case 'rehab_education':
      return ex.inputMode === 'timed_hold'
        ? '2–3 gentle holds of 20–30 sec in a pain-free range'
        : '1–2 light sets of 8–12 controlled pain-free reps';
    case 'mobility':
      return ex.inputMode === 'timed_hold'
        ? '2 rounds of 20–30 sec per side, smooth tempo'
        : '1–2 sets of 8–12 slow, controlled reps per side';
    case 'flexibility':
    case 'yoga':
      return '2–3 gentle holds of 20–30 sec (or 45–60 sec relaxed total per side)';
    case 'cardio':
      return /sprint/.test(ex.name.toLowerCase())
        ? '4–6 intervals of 15–20 sec fast + 60–90 sec easy walk recovery'
        : /walk|jog|run|cycl|stair/.test(ex.name.toLowerCase())
          ? '15–30 min steady comfortable effort (conversational for easy sessions)'
          : '3–4 intervals of 30–45 sec work / 30–45 sec easy rest';
    case 'plyometrics':
      return '2–4 low-rep sets of 4–6 crisp jumps · Full 60–90 sec recovery';
    case 'balance':
      return ex.inputMode === 'timed_hold'
        ? '2–3 holds of 20–45 sec per side'
        : '2–3 slow controlled sets of 6–10 reps per side';
    case 'calisthenics':
      if (ex.inputMode === 'timed_hold') {
        return diff === 'advanced' ? '3–5 holds of 5–12 sec with crisp form' : '2–4 holds of 15–30 sec';
      }
      return diff === 'beginner' ? '2–3 sets of 6–12 reps' : '3–4 sets of 5–10 controlled reps';
    default:
      return ex.inputMode === 'timed_hold'
        ? '3 sets of 30–45 sec steady hold'
        : diff === 'intermediate'
          ? '3–4 sets of 6–12 controlled reps'
          : '2–3 sets of 8–12 controlled reps';
  }
}

function inferBreathing(ex: ExerciseDefinition, cat: ExerciseCategory): string {
  if (ex.breathing) return ex.breathing;
  if (cat === 'pelvic_floor') {
    return 'Never hold your breath. Inhale gently into the lower belly to relax/lengthen; exhale softly during light engagement or natural recoil.';
  }
  if (cat === 'mobility' || cat === 'flexibility' || cat === 'yoga') {
    return 'Breathe slowly and steadily through the nose. Exhale softly to release excess muscle tension — never brace rigidly.';
  }
  if (cat === 'cardio') {
    return 'Keep breathing rhythmic and unforced. For easy/moderate sessions, aim for a pace where you can speak short sentences comfortably.';
  }
  if (ex.inputMode === 'timed_hold') {
    return 'Maintain calm, continuous shallow-to-moderate breaths while keeping light trunk stability — avoid breath-holding.';
  }
  return 'Inhale smoothly during the controlled lowering/setup phase; exhale steadily during the lifting/pushing effort phase.';
}

function inferPurpose(ex: ExerciseDefinition, cat: ExerciseCategory): string {
  if (ex.purpose) return ex.purpose;
  const target = ex.muscleGroup.toLowerCase();
  const sec = ex.secondaryMuscles?.length ? ` and ${ex.secondaryMuscles.slice(0, 2).join(', ').toLowerCase()}` : '';
  switch (cat) {
    case 'pelvic_floor':
      return `Builds discreet awareness, healthy breath coordination, and balanced contraction-relaxation control of the pelvic floor and deep core.`;
    case 'rehab_education':
      return `Supports gentle, pain-free ${target} control, scapular awareness, and joint comfort${sec}.`;
    case 'mobility':
      return `Improves active, controlled range of motion and joint lubrication around the ${target}${sec}.`;
    case 'flexibility':
      return `Gently lengthens tight tissues around the ${target}${sec} to ease stiffness and support comfortable posture.`;
    case 'yoga':
      return `Combines calm breathing, controlled alignment, and steady ${target} strength or flexibility${sec}.`;
    case 'cardio':
      return `Builds aerobic endurance, circulation, and work capacity using rhythmic ${target} movement.`;
    case 'plyometrics':
      return `Develops explosive power, elastic force, and safe athletic landing mechanics for the ${target}${sec}.`;
    case 'balance':
      return `Strengthens proprioception, ankle/hip/trunk stability, and coordinated control across ${target}${sec}.`;
    case 'calisthenics':
      return `Builds relative bodyweight strength, joint control, and movement mastery targeting the ${target}${sec}.`;
    default:
      return `Builds progressive muscular strength, control, and resilience in the ${target}${sec}.`;
  }
}

function inferSafetyNotes(ex: ExerciseDefinition, cat: ExerciseCategory): string[] {
  if (ex.safetyNotes && ex.safetyNotes.length > 0) return ex.safetyNotes;
  if (cat === 'pelvic_floor') {
    return [
      'Stop if you feel pain, pelvic pressure, cramping, or difficulty fully releasing the muscles.',
      'Do not practice while actively emptying your bladder on the toilet.',
      'Not everyone needs strengthening exercises — consult a healthcare professional or pelvic health physiotherapist for personalized guidance.',
    ];
  }
  if (cat === 'rehab_education') {
    return [
      'Work strictly inside a pain-free range — mild stretching or light fatigue is fine, sharp or pinching pain is a stop cue.',
      'Do not force movement if soreness lingers more than 2 hours afterward or worsens the next day.',
      'General educational guide only: consult a doctor or physiotherapist after injury, dislocation, or surgery.',
    ];
  }
  if (cat === 'mobility' || cat === 'flexibility' || cat === 'yoga') {
    return [
      'Warm up lightly for 3–5 minutes before deeper static stretches.',
      'Stretch only to mild, comfortable tension — never bounce or push through sharp joint pain.',
      'Stop immediately if you notice numbness, tingling, or joint catching.',
    ];
  }
  if (cat === 'plyometrics') {
    return [
      'Stop sets early if landing mechanics become loud, stiff, or knees collapse inward.',
      'Warm up joints and calves thoroughly; avoid hard concrete surfaces when possible.',
      'Master controlled bodyweight squats/push-ups before progressing jump intensity.',
    ];
  }
  return [
    'Use controlled tempo and stop any set immediately if you feel sharp joint pain, dizziness, or loss of spinal alignment.',
    'Choose a weight or variation that leaves 1–3 clean repetitions in reserve while learning form.',
    'Warm up the working joints with 1–2 lighter prep sets before heavier working effort.',
  ];
}

function inferCommonMistakes(ex: ExerciseDefinition, cat: ExerciseCategory): string[] {
  if (ex.commonMistakes && ex.commonMistakes.length > 0) return ex.commonMistakes;
  if (cat === 'pelvic_floor') {
    return [
      'Holding the breath or straining downward instead of lifting gently.',
      'Clenching buttocks, inner thighs, or jaw instead of isolating softly.',
      'Skipping the full relaxation phase between contractions.',
    ];
  }
  if (cat === 'mobility' || cat === 'flexibility' || cat === 'rehab_education') {
    return [
      'Arching the lower back or shrugging shoulders to fake extra range.',
      'Rushing through reps instead of pausing gently at end range.',
      'Pushing into sharp pain instead of staying in mild comfortable stretch.',
    ];
  }
  if (cat === 'cardio') {
    return [
      'Starting too fast without warming up.',
      'Hunching shoulders upward and losing relaxed posture when tired.',
      'Ignoring recovery intervals or skipping a brief cooldown.',
    ];
  }
  return [
    'Using momentum or bouncing instead of controlling the lowering phase.',
    'Losing neutral spine alignment or shrugging shoulders toward the ears.',
    'Choosing too much load/difficulty before mastering smooth range of motion.',
  ];
}

function inferBeginnerMod(ex: ExerciseDefinition, cat: ExerciseCategory): string {
  if (ex.beginnerModification) return ex.beginnerModification;
  const n = ex.name.toLowerCase();
  if (/pull-up|chin-up|muscle-up/.test(n)) return 'Use a resistance band, assisted machine, slow eccentrics, or inverted rows.';
  if (/push-up|pushup/.test(n)) return 'Elevate hands on a sturdy bench or wall (Incline Push-Up) to reduce load.';
  if (/barbell/.test(n)) return 'Start with an empty bar, light dumbbells, or a stable machine alternative until form feels effortless.';
  if (/pistol/.test(n)) return 'Hold a doorway/ring for balance and squat to a chair or bench.';
  if (/handstand/.test(n)) return 'Practice pike holds on the floor or short chest-to-wall holds with feet stepped lower.';
  if (/lever|planche|human flag/.test(n)) return 'Build foundational hollow holds, scapular push-ups, and plank leans first.';
  if (cat === 'pelvic_floor') return 'Begin lying comfortably on your back with knees bent, focusing only on breath and gentle 2–3 sec lifts.';
  if (cat === 'mobility' || cat === 'flexibility') return 'Reduce range of motion slightly, use a towel/strap or wall support, and keep holds shorter (15 sec).';
  if (cat === 'cardio') return 'Lower speed/impact (e.g., brisk march or step-out instead of jumping) and extend rest periods.';
  return 'Reduce load, shorten range of motion slightly to a pain-free angle, or perform fewer clean reps with longer rest.';
}

function inferProgressions(ex: ExerciseDefinition, cat: ExerciseCategory): string[] {
  if (ex.progressions && ex.progressions.length > 0) return ex.progressions;
  if (cat === 'pelvic_floor') {
    return [
      'Gradually extend relaxed holds from 3 sec to 6–8 sec while breathing calmly.',
      'Practice discreetly seated and standing during calm daily routines.',
    ];
  }
  if (cat === 'mobility' || cat === 'flexibility' || cat === 'rehab_education') {
    return [
      'Slow down the tempo to build stronger active end-range control.',
      'Progress into light band resistance or larger pain-free circles only once smooth.',
    ];
  }
  if (cat === 'cardio') {
    return [
      'Add 2–5 minutes of steady duration or slightly shorter recovery walks gradually.',
      'Track outdoor runs and pace progression inside the Running workspace.',
    ];
  }
  return [
    'Add 1–2 controlled reps per set before increasing weight or leverage.',
    'Slow the lowering (eccentric) tempo to 3 seconds or move to a harder variation.',
  ];
}

function inferDirectionAndRom(ex: ExerciseDefinition, cat: ExerciseCategory): { dir: string; rom: string } {
  if (ex.movementDirection && ex.rangeOfMotion) {
    return { dir: ex.movementDirection, rom: ex.rangeOfMotion };
  }
  const n = ex.name.toLowerCase();
  if (/circle|roll|car/.test(n)) {
    return { dir: 'Smooth circular arc in both forward & backward directions', rom: 'Largest comfortable, pain-free circle without torso compensation' };
  }
  if (/twist|rotation|open-book|thread|woodchopper/.test(n)) {
    return { dir: 'Controlled rotational arc through the torso/shoulder', rom: 'Smooth end range keeping hips or opposite shoulder grounded' };
  }
  if (/press|push-up|pushup|dip|overhead/.test(n)) {
    return { dir: 'Controlled lowering toward body, smooth pressing away', rom: 'Full comfortable bend to soft lockout without shrugging' };
  }
  if (/row|pull-up|chin-up|pulldown|curl|face pull|pull-apart/.test(n)) {
    return { dir: 'Smooth pulling toward torso/body, slow return', rom: 'Full controlled stretch at bottom to clean peak squeeze' };
  }
  if (/squat|lunge|step-up|leg press|jump|box/.test(n)) {
    return { dir: 'Vertical lowering/loading & upward drive through midfoot', rom: 'Depth where heels stay grounded and spine stays neutral' };
  }
  if (/deadlift|hinge|rdl|swing|hip thrust|bridge/.test(n)) {
    return { dir: 'Hip hinge back & forward drive into neutral lockout', rom: 'End range with flat back and glute squeeze (no hyperextension)' };
  }
  if (cat === 'flexibility' || cat === 'yoga') {
    return { dir: 'Gentle static lengthen & calm hold', rom: 'Mild comfortable stretch sensation (3–5/10 intensity), zero sharp pain' };
  }
  if (cat === 'pelvic_floor') {
    return { dir: 'Gentle inward/upward lift → complete downward softening', rom: 'Sub-maximal comfortable lift with 100% release between reps' };
  }
  return { dir: 'Controlled steady movement along the intended joint path', rom: 'Pain-free range with stable torso and smooth tempo' };
}

function inferStartingPosition(ex: ExerciseDefinition): string {
  if (ex.startingPosition) return ex.startingPosition;
  if (ex.instructions && ex.instructions.length > 0) return ex.instructions[0];
  return `Set up in a stable, balanced ${ex.equipment.toLowerCase()} posture with spine neutral and shoulders relaxed.`;
}

function inferFrameLabels(cat: ExerciseCategory): [string, string, string] {
  if (cat === 'flexibility' || cat === 'yoga') return ['Setup', 'Gentle Hold', 'Release'];
  if (cat === 'pelvic_floor') return ['Neutral', 'Gentle Lift', 'Full Relax'];
  if (cat === 'mobility' || cat === 'rehab_education') return ['Start', 'Mid Range', 'End Range'];
  return ['Start', 'Execution', 'Finish'];
}

/**
 * Enriches any ExerciseDefinition with all 18 structured guideline fields
 * while preserving every existing property untouched.
 */
export function enrichExerciseWithGuidelines(ex: ExerciseDefinition): ExerciseDefinition {
  const category = inferCategory(ex);
  const difficulty = inferDifficulty(ex, category);
  const classification = inferClassification(ex, category);
  const { dir, rom } = inferDirectionAndRom(ex, category);

  return {
    ...ex,
    category,
    difficulty,
    classification,
    purpose: inferPurpose(ex, category),
    startingPosition: inferStartingPosition(ex),
    movementDirection: dir,
    rangeOfMotion: rom,
    breathing: inferBreathing(ex, category),
    recommendedPrescription: inferPrescription(ex, category, difficulty),
    commonMistakes: inferCommonMistakes(ex, category),
    safetyNotes: inferSafetyNotes(ex, category),
    beginnerModification: inferBeginnerMod(ex, category),
    progressions: inferProgressions(ex, category),
    references: inferReferences(ex, category),
    frameLabels: ex.frameLabels || inferFrameLabels(category),
    illustrationId: ex.illustrationId || ex.id,
  };
}

export const CATEGORY_LABELS: Record<ExerciseCategory, string> = {
  strength: 'Strength',
  calisthenics: 'Calisthenics',
  cardio: 'Cardio',
  mobility: 'Mobility',
  flexibility: 'Flexibility',
  plyometrics: 'Plyometrics',
  balance: 'Balance',
  yoga: 'Yoga',
  pelvic_floor: 'Pelvic Floor',
  rehab_education: 'Rehab Ed',
};

export const CLASSIFICATION_LABELS: Record<ExerciseClassification, string> = {
  general_fitness: 'General Fitness',
  mobility: 'Active Mobility',
  flexibility: 'Flexibility / Stretching',
  rehab_education: 'Gentle Education / Rehab-Style',
};
