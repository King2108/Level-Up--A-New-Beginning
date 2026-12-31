import type {
  PostureConfidenceLevel,
  PostureIndicator,
  PostureLandmarkSnapshot,
  PostureScanRecord,
  PostureViewMode,
} from '../types/levelup';
import { makeId } from './storage';

// Standard MediaPipe 33-point Pose Landmark indices
export const POSE_LM = {
  NOSE: 0,
  LEFT_EAR: 7,
  RIGHT_EAR: 8,
  LEFT_SHOULDER: 11,
  RIGHT_SHOULDER: 12,
  LEFT_ELBOW: 13,
  RIGHT_ELBOW: 14,
  LEFT_WRIST: 15,
  RIGHT_WRIST: 16,
  LEFT_HIP: 23,
  RIGHT_HIP: 24,
  LEFT_KNEE: 25,
  RIGHT_KNEE: 26,
  LEFT_ANKLE: 27,
  RIGHT_ANKLE: 28,
} as const;

export const POSE_LM_NAMES: Record<number, string> = {
  [POSE_LM.NOSE]: 'Head / Nose',
  [POSE_LM.LEFT_EAR]: 'Left Ear',
  [POSE_LM.RIGHT_EAR]: 'Right Ear',
  [POSE_LM.LEFT_SHOULDER]: 'Left Shoulder',
  [POSE_LM.RIGHT_SHOULDER]: 'Right Shoulder',
  [POSE_LM.LEFT_ELBOW]: 'Left Elbow',
  [POSE_LM.RIGHT_ELBOW]: 'Right Elbow',
  [POSE_LM.LEFT_WRIST]: 'Left Wrist',
  [POSE_LM.RIGHT_WRIST]: 'Right Wrist',
  [POSE_LM.LEFT_HIP]: 'Left Hip',
  [POSE_LM.RIGHT_HIP]: 'Right Hip',
  [POSE_LM.LEFT_KNEE]: 'Left Knee',
  [POSE_LM.RIGHT_KNEE]: 'Right Knee',
  [POSE_LM.LEFT_ANKLE]: 'Left Ankle',
  [POSE_LM.RIGHT_ANKLE]: 'Right Ankle',
};

export interface RawLandmark {
  x: number;
  y: number;
  z?: number;
  visibility?: number;
}

export function isVisible(lm: RawLandmark | undefined, minVis = 0.5): lm is RawLandmark {
  if (!lm) return false;
  const vis = typeof lm.visibility === 'number' ? lm.visibility : 1;
  return (
    vis >= minVis &&
    Number.isFinite(lm.x) &&
    Number.isFinite(lm.y) &&
    lm.x >= 0.02 &&
    lm.x <= 0.98 &&
    lm.y >= 0.02 &&
    lm.y <= 0.98
  );
}

/**
 * Computes joint angle ABC in degrees (0..180).
 */
export function angleBetweenDeg(a: RawLandmark, b: RawLandmark, c: RawLandmark): number {
  const abX = a.x - b.x;
  const abY = a.y - b.y;
  const cbX = c.x - b.x;
  const cbY = c.y - b.y;
  const dot = abX * cbX + abY * cbY;
  const magA = Math.hypot(abX, abY);
  const magC = Math.hypot(cbX, cbY);
  if (magA < 1e-5 || magC < 1e-5) return 180;
  const cosVal = Math.min(1, Math.max(-1, dot / (magA * magC)));
  return (Math.acos(cosVal) * 180) / Math.PI;
}

/**
 * Temporal EMA smoother to eliminate single-frame jitter in live pose detection.
 */
export class LandmarkSmoother {
  private prev: RawLandmark[] | null = null;
  private readonly alpha: number;

  constructor(alpha = 0.45) {
    this.alpha = Math.min(0.95, Math.max(0.1, alpha));
  }

  reset() {
    this.prev = null;
  }

  smooth(current: RawLandmark[]): RawLandmark[] {
    if (!this.prev || this.prev.length !== current.length) {
      this.prev = current.map((l) => ({ ...l }));
      return this.prev;
    }
    const next = current.map((lm, i) => {
      const p = this.prev![i];
      const vis = typeof lm.visibility === 'number' ? lm.visibility : 1;
      if (vis < 0.25) return { ...lm };
      return {
        x: p.x * (1 - this.alpha) + lm.x * this.alpha,
        y: p.y * (1 - this.alpha) + lm.y * this.alpha,
        z: typeof lm.z === 'number' && typeof p.z === 'number' ? p.z * (1 - this.alpha) + lm.z * this.alpha : lm.z,
        visibility: typeof lm.visibility === 'number' && typeof p.visibility === 'number'
          ? p.visibility * (1 - this.alpha) + lm.visibility * this.alpha
          : lm.visibility,
      };
    });
    this.prev = next;
    return next;
  }
}

function pickSideTriplet(
  landmarks: RawLandmark[],
  leftIdx: [number, number, number],
  rightIdx: [number, number, number],
  minVis = 0.52
): { points: [RawLandmark, RawLandmark, RawLandmark]; visibility: number; side: 'left' | 'right' } | null {
  const l = [landmarks[leftIdx[0]], landmarks[leftIdx[1]], landmarks[leftIdx[2]]];
  const r = [landmarks[rightIdx[0]], landmarks[rightIdx[1]], landmarks[rightIdx[2]]];

  const lValid = l.every((p) => isVisible(p, minVis));
  const rValid = r.every((p) => isVisible(p, minVis));

  const avgVis = (arr: RawLandmark[]) =>
    arr.reduce((sum, p) => sum + (typeof p.visibility === 'number' ? p.visibility : 1), 0) / arr.length;

  const lVis = lValid ? avgVis(l) : 0;
  const rVis = rValid ? avgVis(r) : 0;

  if (!lValid && !rValid) return null;
  if (lVis >= rVis) {
    return { points: [l[0], l[1], l[2]], visibility: lVis, side: 'left' };
  }
  return { points: [r[0], r[1], r[2]], visibility: rVis, side: 'right' };
}

export interface ExerciseFrameEvaluation {
  repsCompleted: number;
  activeHoldSec: number;
  phaseLabel: string;
  feedback: string;
  formValid: boolean;
  bodyVisible: boolean;
  confidence: number;
  justIncremented: boolean;
}

// ============================================================================
// 1. Push-Up Rep Detector State Machine
// ============================================================================

export type PushUpPhase = 'waiting_plank' | 'top' | 'descending' | 'bottom' | 'ascending';

export class PushUpRepCounter {
  private phase: PushUpPhase = 'waiting_plank';
  private reps = 0;
  private lastPhaseChangeMs = 0;
  private minElbowReached = 180;

  reset() {
    this.phase = 'waiting_plank';
    this.reps = 0;
    this.lastPhaseChangeMs = 0;
    this.minElbowReached = 180;
  }

  getReps(): number {
    return this.reps;
  }

  update(landmarks: RawLandmark[], timestampMs: number): ExerciseFrameEvaluation {
    const arm = pickSideTriplet(
      landmarks,
      [POSE_LM.LEFT_SHOULDER, POSE_LM.LEFT_ELBOW, POSE_LM.LEFT_WRIST],
      [POSE_LM.RIGHT_SHOULDER, POSE_LM.RIGHT_ELBOW, POSE_LM.RIGHT_WRIST],
      0.5
    );
    const body = pickSideTriplet(
      landmarks,
      [POSE_LM.LEFT_SHOULDER, POSE_LM.LEFT_HIP, POSE_LM.LEFT_ANKLE],
      [POSE_LM.RIGHT_SHOULDER, POSE_LM.RIGHT_HIP, POSE_LM.RIGHT_ANKLE],
      0.45
    );

    if (!arm) {
      return {
        repsCompleted: this.reps,
        activeHoldSec: 0,
        phaseLabel: 'Reposition',
        feedback: 'Shoulder, elbow, and wrist are not clearly visible. Place phone to your side with good lighting.',
        formValid: false,
        bodyVisible: false,
        confidence: 0,
        justIncremented: false,
      };
    }

    const [shoulder, elbow, wrist] = arm.points;
    const elbowAngle = angleBetweenDeg(shoulder, elbow, wrist);

    // Check prone/plank orientation so standing arm bends are never falsely counted as push-ups
    let horizontalCheck = true;
    let bodyLineOk = true;
    if (body) {
      const [bShoulder, bHip, bAnkle] = body.points;
      const dx = Math.abs(bShoulder.x - bAnkle.x);
      const dy = Math.abs(bShoulder.y - bAnkle.y);
      // Strict prone/plank orientation: horizontal torso span with hands supporting at/below shoulder height
      horizontalCheck = dx >= dy * 0.75 && wrist.y >= bShoulder.y - 0.08;
      const hipAngle = angleBetweenDeg(bShoulder, bHip, bAnkle);
      bodyLineOk = hipAngle >= 132;
    } else {
      // Fallback when ankle is occluded: require shoulder-to-elbow horizontal-ish support & wrist below shoulder
      const armDx = Math.abs(shoulder.x - wrist.x);
      const armDy = Math.abs(shoulder.y - wrist.y);
      horizontalCheck = wrist.y >= shoulder.y + 0.02 && shoulder.y >= 0.25 && armDy >= armDx * 0.35;
    }

    if (!horizontalCheck) {
      return {
        repsCompleted: this.reps,
        activeHoldSec: 0,
        phaseLabel: 'Get into plank',
        feedback: 'Assume a push-up plank position facing sideways to the camera.',
        formValid: false,
        bodyVisible: true,
        confidence: arm.visibility,
        justIncremented: false,
      };
    }

    if (!bodyLineOk) {
      return {
        repsCompleted: this.reps,
        activeHoldSec: 0,
        phaseLabel: 'Fix alignment',
        feedback: 'Keep your hips steady in a straight plank line instead of sagging or piking.',
        formValid: false,
        bodyVisible: true,
        confidence: arm.visibility,
        justIncremented: false,
      };
    }

    const elapsed = timestampMs - this.lastPhaseChangeMs;
    let justIncremented = false;
    let feedback = 'Controlled form — keep moving smoothly.';

    switch (this.phase) {
      case 'waiting_plank':
      case 'top':
        if (elbowAngle >= 150) {
          this.phase = 'top';
          this.minElbowReached = elbowAngle;
          feedback = 'Ready at top — bend elbows and lower your chest.';
        } else if (this.phase === 'top' && elbowAngle < 142 && elapsed >= 120) {
          this.phase = 'descending';
          this.minElbowReached = elbowAngle;
          this.lastPhaseChangeMs = timestampMs;
          feedback = 'Lowering — keep lowering toward the bottom.';
        } else {
          feedback = 'Extend arms into the top plank position to begin.';
        }
        break;

      case 'descending':
        this.minElbowReached = Math.min(this.minElbowReached, elbowAngle);
        if (elbowAngle <= 104 && elapsed >= 160) {
          this.phase = 'bottom';
          this.lastPhaseChangeMs = timestampMs;
          feedback = 'Good depth — now press straight back up!';
        } else if (elbowAngle >= 152 && this.minElbowReached > 108) {
          // Reject shallow partial push-up
          this.phase = 'top';
          this.lastPhaseChangeMs = timestampMs;
          feedback = 'Too shallow — lower deeper (~90° elbow bend) for the rep to count.';
        } else {
          feedback = 'Lower your chest a little further.';
        }
        break;

      case 'bottom':
        this.minElbowReached = Math.min(this.minElbowReached, elbowAngle);
        if (elbowAngle > 118 && elapsed >= 120) {
          this.phase = 'ascending';
          this.lastPhaseChangeMs = timestampMs;
          feedback = 'Pressing up — extend arms cleanly.';
        } else {
          feedback = 'Hold control at the bottom, then press up.';
        }
        break;

      case 'ascending':
        if (elbowAngle >= 150 && elapsed >= 160) {
          this.reps += 1;
          justIncremented = true;
          this.phase = 'top';
          this.lastPhaseChangeMs = timestampMs;
          this.minElbowReached = elbowAngle;
          feedback = `Rep ${this.reps} verified!`;
        } else if (elbowAngle <= 100) {
          this.phase = 'bottom';
          this.lastPhaseChangeMs = timestampMs;
          feedback = 'Press all the way up to lock out.';
        } else {
          feedback = 'Almost there — straighten your arms at the top.';
        }
        break;
    }

    return {
      repsCompleted: this.reps,
      activeHoldSec: 0,
      phaseLabel: this.phase.replace('_', ' '),
      feedback,
      formValid: true,
      bodyVisible: true,
      confidence: arm.visibility,
      justIncremented,
    };
  }
}

// ============================================================================
// 2. Squat Rep Detector State Machine
// ============================================================================

export type SquatPhase = 'waiting_stand' | 'standing' | 'descending' | 'bottom' | 'ascending';

export class SquatRepCounter {
  private phase: SquatPhase = 'waiting_stand';
  private reps = 0;
  private lastPhaseChangeMs = 0;
  private minKneeReached = 180;

  reset() {
    this.phase = 'waiting_stand';
    this.reps = 0;
    this.lastPhaseChangeMs = 0;
    this.minKneeReached = 180;
  }

  getReps(): number {
    return this.reps;
  }

  update(landmarks: RawLandmark[], timestampMs: number): ExerciseFrameEvaluation {
    const leg = pickSideTriplet(
      landmarks,
      [POSE_LM.LEFT_HIP, POSE_LM.LEFT_KNEE, POSE_LM.LEFT_ANKLE],
      [POSE_LM.RIGHT_HIP, POSE_LM.RIGHT_KNEE, POSE_LM.RIGHT_ANKLE],
      0.52
    );

    if (!leg) {
      return {
        repsCompleted: this.reps,
        activeHoldSec: 0,
        phaseLabel: 'Step back',
        feedback: 'Hips, knees, and ankles need to be in view. Step back ~2m so your full legs appear.',
        formValid: false,
        bodyVisible: false,
        confidence: 0,
        justIncremented: false,
      };
    }

    const [hip, knee, ankle] = leg.points;
    // Reject horizontal/lying poses where ankles are not below hips/knees
    if (ankle.y <= hip.y + 0.08 || ankle.y < knee.y - 0.05) {
      return {
        repsCompleted: this.reps,
        activeHoldSec: 0,
        phaseLabel: 'Stand upright',
        feedback: 'Stand facing the camera with hips above your knees and ankles.',
        formValid: false,
        bodyVisible: true,
        confidence: leg.visibility,
        justIncremented: false,
      };
    }

    // If upper body is visible, verify upright torso orientation so lying/seated poses are rejected
    const torso = pickSideTriplet(
      landmarks,
      [POSE_LM.LEFT_SHOULDER, POSE_LM.LEFT_HIP, POSE_LM.LEFT_KNEE],
      [POSE_LM.RIGHT_SHOULDER, POSE_LM.RIGHT_HIP, POSE_LM.RIGHT_KNEE],
      0.48
    );
    if (torso) {
      const [tShoulder, tHip] = torso.points;
      const torsoDy = tHip.y - tShoulder.y;
      const torsoDx = Math.abs(tHip.x - tShoulder.x);
      if (torsoDy < 0.05 || torsoDy < torsoDx * 0.55) {
        return {
          repsCompleted: this.reps,
          activeHoldSec: 0,
          phaseLabel: 'Upright torso',
          feedback: 'Keep your chest upright and stand tall facing the camera before squatting.',
          formValid: false,
          bodyVisible: true,
          confidence: Math.min(leg.visibility, torso.visibility),
          justIncremented: false,
        };
      }
    }

    const kneeAngle = angleBetweenDeg(hip, knee, ankle);
    const legSpan = Math.max(0.08, Math.abs(ankle.y - hip.y));
    const hipToKneeRatio = (knee.y - hip.y) / legSpan; // smaller at deeper squat

    const elapsed = timestampMs - this.lastPhaseChangeMs;
    let justIncremented = false;
    let feedback = 'Controlled squat form.';

    switch (this.phase) {
      case 'waiting_stand':
      case 'standing':
        if (kneeAngle >= 155) {
          this.phase = 'standing';
          this.minKneeReached = kneeAngle;
          feedback = 'Standing ready — sit hips back and squat down.';
        } else if (this.phase === 'standing' && kneeAngle < 145 && elapsed >= 120) {
          this.phase = 'descending';
          this.minKneeReached = kneeAngle;
          this.lastPhaseChangeMs = timestampMs;
          feedback = 'Descending — bend knees smoothly.';
        } else {
          feedback = 'Stand tall with full legs visible to start.';
        }
        break;

      case 'descending':
        this.minKneeReached = Math.min(this.minKneeReached, kneeAngle);
        if (kneeAngle <= 112 && hipToKneeRatio <= 0.62 && elapsed >= 160) {
          this.phase = 'bottom';
          this.lastPhaseChangeMs = timestampMs;
          feedback = 'Depth reached — drive through heels to stand!';
        } else if (kneeAngle >= 158 && this.minKneeReached > 116) {
          this.phase = 'standing';
          this.lastPhaseChangeMs = timestampMs;
          feedback = 'Shallow squat ignored — sink closer to thigh-parallel depth.';
        } else {
          feedback = 'Lower hips deeper.';
        }
        break;

      case 'bottom':
        this.minKneeReached = Math.min(this.minKneeReached, kneeAngle);
        if (kneeAngle > 125 && elapsed >= 120) {
          this.phase = 'ascending';
          this.lastPhaseChangeMs = timestampMs;
          feedback = 'Rising — stand all the way up.';
        } else {
          feedback = 'Push back up cleanly.';
        }
        break;

      case 'ascending':
        if (kneeAngle >= 155 && elapsed >= 160) {
          this.reps += 1;
          justIncremented = true;
          this.phase = 'standing';
          this.lastPhaseChangeMs = timestampMs;
          this.minKneeReached = kneeAngle;
          feedback = `Rep ${this.reps} verified!`;
        } else if (kneeAngle <= 108) {
          this.phase = 'bottom';
          this.lastPhaseChangeMs = timestampMs;
          feedback = 'Finish standing tall to count the rep.';
        } else {
          feedback = 'Stand upright at the top.';
        }
        break;
    }

    return {
      repsCompleted: this.reps,
      activeHoldSec: 0,
      phaseLabel: this.phase.replace('_', ' '),
      feedback,
      formValid: true,
      bodyVisible: true,
      confidence: leg.visibility,
      justIncremented,
    };
  }
}

// ============================================================================
// 3. Plank Hold Tracker (pauses on form loss or occlusion)
// ============================================================================

export class PlankHoldTracker {
  private accumulatedMs = 0;
  private lastTickMs: number | null = null;
  private alignedStreakFrames = 0;

  reset() {
    this.accumulatedMs = 0;
    this.lastTickMs = null;
    this.alignedStreakFrames = 0;
  }

  getHoldSeconds(): number {
    return Math.floor(this.accumulatedMs / 1000);
  }

  update(landmarks: RawLandmark[], timestampMs: number): ExerciseFrameEvaluation {
    const body = pickSideTriplet(
      landmarks,
      [POSE_LM.LEFT_SHOULDER, POSE_LM.LEFT_HIP, POSE_LM.LEFT_ANKLE],
      [POSE_LM.RIGHT_SHOULDER, POSE_LM.RIGHT_HIP, POSE_LM.RIGHT_ANKLE],
      0.5
    );

    if (!body) {
      this.lastTickMs = null;
      this.alignedStreakFrames = 0;
      return {
        repsCompleted: 0,
        activeHoldSec: this.getHoldSeconds(),
        phaseLabel: 'Paused',
        feedback: 'Timer paused — show shoulders, hips, and ankles from the side.',
        formValid: false,
        bodyVisible: false,
        confidence: 0,
        justIncremented: false,
      };
    }

    const [shoulder, hip, ankle] = body.points;
    const dx = Math.abs(shoulder.x - ankle.x);
    const dy = Math.abs(shoulder.y - ankle.y);
    const isHorizontal = dx >= dy * 1.15;
    const bodyAngle = angleBetweenDeg(shoulder, hip, ankle);
    const isStraight = bodyAngle >= 148;

    if (!isHorizontal) {
      this.lastTickMs = null;
      this.alignedStreakFrames = 0;
      return {
        repsCompleted: 0,
        activeHoldSec: this.getHoldSeconds(),
        phaseLabel: 'Paused',
        feedback: 'Timer paused — get horizontal on elbows or hands in plank position.',
        formValid: false,
        bodyVisible: true,
        confidence: body.visibility,
        justIncremented: false,
      };
    }

    if (!isStraight) {
      this.lastTickMs = null;
      this.alignedStreakFrames = 0;
      const cue = hip.y < (shoulder.y + ankle.y) / 2
        ? 'Timer paused — lower hips slightly out of pike.'
        : 'Timer paused — brace core and lift hips out of sag.';
      return {
        repsCompleted: 0,
        activeHoldSec: this.getHoldSeconds(),
        phaseLabel: 'Form break',
        feedback: cue,
        formValid: false,
        bodyVisible: true,
        confidence: body.visibility,
        justIncremented: false,
      };
    }

    // Require 2 consecutive stable frames (~100ms) before starting clock so fleeting noise doesn't count
    this.alignedStreakFrames += 1;
    const prevSec = this.getHoldSeconds();
    if (this.alignedStreakFrames >= 2 && this.lastTickMs !== null) {
      const delta = Math.max(0, Math.min(400, timestampMs - this.lastTickMs));
      this.accumulatedMs += delta;
    }
    this.lastTickMs = timestampMs;
    const nextSec = this.getHoldSeconds();

    return {
      repsCompleted: 0,
      activeHoldSec: nextSec,
      phaseLabel: 'Holding steady',
      feedback: `Aligned (~${Math.round(bodyAngle)}° straight line) — keep breathing steadily!`,
      formValid: true,
      bodyVisible: true,
      confidence: body.visibility,
      justIncremented: nextSec > prevSec,
    };
  }
}

// ============================================================================
// 4. Body & Posture Analysis (Cautious, Confidence-Gated, Non-Medical)
// ============================================================================

const POSTURE_MIN_VIS = 0.52;

function avgConfidence(points: (RawLandmark | undefined)[]): number {
  const valid = points.filter((p): p is RawLandmark => Boolean(p));
  if (valid.length === 0) return 0;
  return valid.reduce((s, p) => s + (typeof p.visibility === 'number' ? p.visibility : 0.7), 0) / valid.length;
}

export function extractKeyLandmarks(landmarks: RawLandmark[]): PostureLandmarkSnapshot[] {
  const keys = Object.values(POSE_LM);
  const out: PostureLandmarkSnapshot[] = [];
  for (const id of keys) {
    const lm = landmarks[id];
    if (!lm) continue;
    out.push({
      id,
      name: POSE_LM_NAMES[id] || `Point ${id}`,
      x: Number(lm.x.toFixed(4)),
      y: Number(lm.y.toFixed(4)),
      visibility: Number((typeof lm.visibility === 'number' ? lm.visibility : 0.8).toFixed(3)),
    });
  }
  return out;
}

export function analyzePostureFromLandmarks(
  landmarks: RawLandmark[],
  viewMode: PostureViewMode
): Omit<PostureScanRecord, 'createdAt' | 'id' | 'hasStoredPhoto'> & { id: string; createdAt: string } {
  const nowIso = new Date().toISOString();
  const warnings: string[] = [];
  const missingLandmarks: string[] = [];

  const requiredIds = [
    POSE_LM.NOSE,
    POSE_LM.LEFT_SHOULDER,
    POSE_LM.RIGHT_SHOULDER,
    POSE_LM.LEFT_HIP,
    POSE_LM.RIGHT_HIP,
    POSE_LM.LEFT_KNEE,
    POSE_LM.RIGHT_KNEE,
    POSE_LM.LEFT_ANKLE,
    POSE_LM.RIGHT_ANKLE,
  ];

  for (const id of requiredIds) {
    if (!isVisible(landmarks[id], POSTURE_MIN_VIS)) {
      missingLandmarks.push(POSE_LM_NAMES[id] || `Landmark ${id}`);
    }
  }

  const keyLms = extractKeyLandmarks(landmarks);
  const visibleCount = requiredIds.length - missingLandmarks.length;
  const overallConfidence = Math.min(
    1,
    Math.max(0, Number(avgConfidence(requiredIds.map((id) => landmarks[id])).toFixed(2)))
  );

  const confidenceLevel: PostureConfidenceLevel =
    overallConfidence >= 0.78 && missingLandmarks.length <= 2
      ? 'high'
      : overallConfidence >= 0.52 && visibleCount >= 4
        ? 'moderate'
        : 'low';

  if (missingLandmarks.length > 0) {
    warnings.push(
      `Some landmarks were occluded or low confidence (${missingLandmarks.slice(0, 4).join(', ')}${missingLandmarks.length > 4 ? '...' : ''}). Unavailable regions are marked honestly rather than guessed.`
    );
  }
  if (confidenceLevel === 'low') {
    warnings.push('Overall pose confidence is low. Try stepping back 2m into bright, even lighting with a plain background.');
  }

  const indicators: PostureIndicator[] = [];
  const metrics: PostureScanRecord['metrics'] = {};
  const recommendedExerciseSet = new Set<string>();

  const lShoulder = landmarks[POSE_LM.LEFT_SHOULDER];
  const rShoulder = landmarks[POSE_LM.RIGHT_SHOULDER];
  const lHip = landmarks[POSE_LM.LEFT_HIP];
  const rHip = landmarks[POSE_LM.RIGHT_HIP];
  const lKnee = landmarks[POSE_LM.LEFT_KNEE];
  const rKnee = landmarks[POSE_LM.RIGHT_KNEE];
  const lAnkle = landmarks[POSE_LM.LEFT_ANKLE];
  const rAnkle = landmarks[POSE_LM.RIGHT_ANKLE];
  const nose = landmarks[POSE_LM.NOSE];
  const lEar = landmarks[POSE_LM.LEFT_EAR];
  const rEar = landmarks[POSE_LM.RIGHT_EAR];

  if (viewMode === 'front') {
    // 1. Head alignment (front)
    if (isVisible(nose, POSTURE_MIN_VIS) && isVisible(lShoulder, POSTURE_MIN_VIS) && isVisible(rShoulder, POSTURE_MIN_VIS)) {
      const shoulderMidX = (lShoulder.x + rShoulder.x) / 2;
      const shoulderWidth = Math.max(0.08, Math.abs(rShoulder.x - lShoulder.x));
      const headOffsetRatio = Math.abs(nose.x - shoulderMidX) / shoulderWidth;
      const conf = Number(avgConfidence([nose, lShoulder, rShoulder]).toFixed(2));
      const status =
        headOffsetRatio <= 0.1
          ? 'balanced'
          : headOffsetRatio <= 0.2
            ? 'slight_variation'
            : 'notable_variation';
      const exIds = status === 'balanced' ? ['ex_neck_side_stretch'] : ['ex_neck_side_stretch', 'ex_wall_angels'];
      exIds.forEach((e) => recommendedExerciseSet.add(e));
      indicators.push({
        key: 'head_position',
        label: 'Head Centering',
        status,
        metricLabel: status === 'balanced' ? 'Centered over midline' : `${Math.round(headOffsetRatio * 100)}% lateral offset`,
        observation:
          status === 'balanced'
            ? 'Head appears reasonably centered above the shoulder midpoint.'
            : 'Head appears slightly shifted to one side relative to the shoulder line (verify camera levelness).',
        confidence: conf,
        recommendedExerciseIds: exIds,
      });
    } else {
      indicators.push({
        key: 'head_position',
        label: 'Head Centering',
        status: 'unavailable',
        metricLabel: 'Landmarks not visible',
        observation: 'Head or both shoulders were not cleanly detected.',
        confidence: 0,
        recommendedExerciseIds: [],
      });
    }

    // 2. Shoulder alignment
    if (isVisible(lShoulder, POSTURE_MIN_VIS) && isVisible(rShoulder, POSTURE_MIN_VIS)) {
      const dx = Math.abs(rShoulder.x - lShoulder.x);
      const dy = rShoulder.y - lShoulder.y; // + means right shoulder appears lower in image
      const tiltDeg = Number((Math.abs((Math.atan2(dy, Math.max(0.05, dx)) * 180) / Math.PI)).toFixed(1));
      metrics.shoulderTiltDeg = tiltDeg;
      const conf = Number(avgConfidence([lShoulder, rShoulder]).toFixed(2));
      const higherSide = dy > 0.012 ? 'left shoulder appears slightly higher' : dy < -0.012 ? 'right shoulder appears slightly higher' : 'shoulders appear level';
      const status = tiltDeg <= 2.5 ? 'balanced' : tiltDeg <= 5.5 ? 'slight_variation' : 'notable_variation';
      const exIds = status === 'balanced'
        ? ['ex_shoulder_rolls', 'ex_wall_slides']
        : ['ex_wall_angels', 'ex_scapular_retraction', 'ex_doorway_chest_stretch'];
      exIds.forEach((e) => recommendedExerciseSet.add(e));
      indicators.push({
        key: 'shoulder_alignment',
        label: 'Shoulder Alignment',
        status,
        metricLabel: `~${tiltDeg}° tilt`,
        observation:
          status === 'balanced'
            ? 'Shoulder height looks generally balanced within normal stance variation.'
            : `Possible shoulder height difference: ${higherSide} (~${tiltDeg}°). Upper-back mobility work may help symmetry.`,
        confidence: conf,
        recommendedExerciseIds: exIds,
      });
    } else {
      indicators.push({
        key: 'shoulder_alignment',
        label: 'Shoulder Alignment',
        status: 'unavailable',
        metricLabel: 'Shoulders not visible',
        observation: 'Both left and right shoulders must appear cleanly in frame.',
        confidence: 0,
        recommendedExerciseIds: [],
      });
    }

    // 3. Hip alignment
    if (isVisible(lHip, POSTURE_MIN_VIS) && isVisible(rHip, POSTURE_MIN_VIS)) {
      const dx = Math.abs(rHip.x - lHip.x);
      const dy = rHip.y - lHip.y;
      const tiltDeg = Number((Math.abs((Math.atan2(dy, Math.max(0.04, dx)) * 180) / Math.PI)).toFixed(1));
      metrics.hipTiltDeg = tiltDeg;
      const conf = Number(avgConfidence([lHip, rHip]).toFixed(2));
      const status = tiltDeg <= 2.8 ? 'balanced' : tiltDeg <= 6 ? 'slight_variation' : 'notable_variation';
      const exIds = status === 'balanced'
        ? ['ex_glute_bridge_pose']
        : ['ex_glute_bridge_pose', 'ex_hip_90_90', 'ex_dead_bug'];
      exIds.forEach((e) => recommendedExerciseSet.add(e));
      indicators.push({
        key: 'hip_alignment',
        label: 'Hip Alignment',
        status,
        metricLabel: `~${tiltDeg}° tilt`,
        observation:
          status === 'balanced'
            ? 'Pelvic landmarks appear generally level from this angle.'
            : `A slight hip level variation (~${tiltDeg}°) appears visible. Note that weight shift on one leg often causes this.`,
        confidence: conf,
        recommendedExerciseIds: exIds,
      });
    } else {
      indicators.push({
        key: 'hip_alignment',
        label: 'Hip Alignment',
        status: 'unavailable',
        metricLabel: 'Hips not visible',
        observation: 'Wear fitted clothing or step back so hip landmarks are detectable.',
        confidence: 0,
        recommendedExerciseIds: [],
      });
    }

    // 4. Trunk lateral centering
    if (isVisible(lShoulder, POSTURE_MIN_VIS) && isVisible(rShoulder, POSTURE_MIN_VIS) && isVisible(lHip, POSTURE_MIN_VIS) && isVisible(rHip, POSTURE_MIN_VIS)) {
      const sMidX = (lShoulder.x + rShoulder.x) / 2;
      const sMidY = (lShoulder.y + rShoulder.y) / 2;
      const hMidX = (lHip.x + rHip.x) / 2;
      const hMidY = (lHip.y + rHip.y) / 2;
      const leanDeg = Number(Math.abs((Math.atan2(sMidX - hMidX, Math.max(0.05, hMidY - sMidY)) * 180) / Math.PI).toFixed(1));
      metrics.trunkLeanDeg = leanDeg;
      const conf = Number(avgConfidence([lShoulder, rShoulder, lHip, rHip]).toFixed(2));
      const status = leanDeg <= 3 ? 'balanced' : leanDeg <= 6.5 ? 'slight_variation' : 'notable_variation';
      const exIds = ['ex_bird_dog', 'ex_plank', 'ex_thoracic_rotation'];
      exIds.forEach((e) => recommendedExerciseSet.add(e));
      indicators.push({
        key: 'trunk_alignment',
        label: 'Torso Vertical Line',
        status,
        metricLabel: `~${leanDeg}° lateral lean`,
        observation:
          status === 'balanced'
            ? 'Torso midline appears stacked squarely above the pelvis.'
            : `Torso appears to lean slightly (~${leanDeg}°) relative to pelvis.`,
        confidence: conf,
        recommendedExerciseIds: exIds,
      });
    } else {
      indicators.push({
        key: 'trunk_alignment',
        label: 'Torso Vertical Line',
        status: 'unavailable',
        metricLabel: 'Torso points incomplete',
        observation: 'Requires visible shoulders and hips together.',
        confidence: 0,
        recommendedExerciseIds: [],
      });
    }

    // 5. Knee & 6. Ankle symmetry
    if (isVisible(lKnee, POSTURE_MIN_VIS) && isVisible(rKnee, POSTURE_MIN_VIS) && isVisible(lHip, POSTURE_MIN_VIS) && isVisible(rHip, POSTURE_MIN_VIS)) {
      const hipW = Math.max(0.06, Math.abs(rHip.x - lHip.x));
      const kneeW = Math.abs(rKnee.x - lKnee.x);
      const ratioPct = Math.round(((kneeW - hipW) / hipW) * 100);
      metrics.kneeSymmetryDeltaPct = ratioPct;
      const conf = Number(avgConfidence([lKnee, rKnee]).toFixed(2));
      const status = Math.abs(ratioPct) <= 22 ? 'balanced' : 'slight_variation';
      const exIds = ['ex_glute_bridge_pose', 'ex_bodyweight_squat'];
      exIds.forEach((e) => recommendedExerciseSet.add(e));
      indicators.push({
        key: 'knee_alignment',
        label: 'Knee Tracking & Spacing',
        status,
        metricLabel: `${ratioPct >= 0 ? '+' : ''}${ratioPct}% vs hip width`,
        observation:
          status === 'balanced'
            ? 'Knee spacing looks consistent with natural hip alignment.'
            : ratioPct < -22
              ? 'Knees appear slightly narrower than hip width in this stance.'
              : 'Knees appear wider than hip width in this stance.',
        confidence: conf,
        recommendedExerciseIds: exIds,
      });
    } else {
      indicators.push({
        key: 'knee_alignment',
        label: 'Knee Tracking & Spacing',
        status: 'unavailable',
        metricLabel: 'Knees not visible',
        observation: 'Step back so both knees appear clearly in frame.',
        confidence: 0,
        recommendedExerciseIds: [],
      });
    }

    if (isVisible(lAnkle, POSTURE_MIN_VIS) && isVisible(rAnkle, POSTURE_MIN_VIS)) {
      const dyPct = Math.round(Math.abs(lAnkle.y - rAnkle.y) * 100);
      metrics.ankleSymmetryDeltaPct = dyPct;
      const conf = Number(avgConfidence([lAnkle, rAnkle]).toFixed(2));
      const status = dyPct <= 3 ? 'balanced' : 'slight_variation';
      const exIds = ['ex_ankle_dorsiflexion', 'ex_calf_wall_stretch'];
      exIds.forEach((e) => recommendedExerciseSet.add(e));
      indicators.push({
        key: 'ankle_alignment',
        label: 'Ankle & Stance Symmetry',
        status,
        metricLabel: dyPct <= 3 ? 'Even stance' : `~${dyPct}% stance offset`,
        observation:
          status === 'balanced'
            ? 'Feet and ankles appear evenly grounded.'
            : 'One foot may be staggered slightly ahead of the other, which affects hip readings.',
        confidence: conf,
        recommendedExerciseIds: exIds,
      });
    } else {
      indicators.push({
        key: 'ankle_alignment',
        label: 'Ankle & Stance Symmetry',
        status: 'unavailable',
        metricLabel: 'Ankles not visible',
        observation: 'Frame your feet/ankles inside the lower guide box.',
        confidence: 0,
        recommendedExerciseIds: [],
      });
    }
  } else {
    // SIDE VIEW ANALYSIS (ear -> shoulder -> hip -> knee -> ankle plumb-line awareness)
    const sideEar = isVisible(lEar, POSTURE_MIN_VIS) && (!isVisible(rEar, POSTURE_MIN_VIS) || (lEar.visibility || 0) >= (rEar.visibility || 0)) ? lEar : rEar;
    const sideShoulder = isVisible(lShoulder, POSTURE_MIN_VIS) && (!isVisible(rShoulder, POSTURE_MIN_VIS) || (lShoulder.visibility || 0) >= (rShoulder.visibility || 0)) ? lShoulder : rShoulder;
    const sideHip = isVisible(lHip, POSTURE_MIN_VIS) && (!isVisible(rHip, POSTURE_MIN_VIS) || (lHip.visibility || 0) >= (rHip.visibility || 0)) ? lHip : rHip;
    const sideKnee = isVisible(lKnee, POSTURE_MIN_VIS) && (!isVisible(rKnee, POSTURE_MIN_VIS) || (lKnee.visibility || 0) >= (rKnee.visibility || 0)) ? lKnee : rKnee;
    const sideAnkle = isVisible(lAnkle, POSTURE_MIN_VIS) && (!isVisible(rAnkle, POSTURE_MIN_VIS) || (lAnkle.visibility || 0) >= (rAnkle.visibility || 0)) ? lAnkle : rAnkle;

    const headRef = isVisible(sideEar, POSTURE_MIN_VIS) ? sideEar : nose;
    if (isVisible(headRef, POSTURE_MIN_VIS) && isVisible(sideShoulder, POSTURE_MIN_VIS) && isVisible(sideHip, POSTURE_MIN_VIS)) {
      const torsoLen = Math.max(0.1, Math.hypot(sideShoulder.x - sideHip.x, sideShoulder.y - sideHip.y));
      const headForwardRatio = Number((Math.abs(headRef.x - sideShoulder.x) / torsoLen).toFixed(2));
      metrics.forwardHeadOffsetRatio = headForwardRatio;
      const conf = Number(avgConfidence([headRef, sideShoulder]).toFixed(2));
      const status = headForwardRatio <= 0.12 ? 'balanced' : headForwardRatio <= 0.24 ? 'slight_variation' : 'notable_variation';
      const exIds = status === 'balanced'
        ? ['ex_wall_angels', 'ex_neck_side_stretch']
        : ['ex_wall_angels', 'ex_scapular_retraction', 'ex_doorway_chest_stretch', 'ex_neck_side_stretch'];
      exIds.forEach((e) => recommendedExerciseSet.add(e));
      indicators.push({
        key: 'head_position',
        label: 'Head & Neck Carriage (Side)',
        status,
        metricLabel: `${Math.round(headForwardRatio * 100)}% torso offset`,
        observation:
          status === 'balanced'
            ? 'Ear/head appears well stacked over the shoulder point.'
            : 'Possible forward-head carry relative to shoulder alignment; gentle thoracic and upper-back mobility exercises may support comfort.',
        confidence: conf,
        recommendedExerciseIds: exIds,
      });
    } else {
      indicators.push({
        key: 'head_position',
        label: 'Head & Neck Carriage (Side)',
        status: 'unavailable',
        metricLabel: 'Side head/shoulder missing',
        observation: 'Stand sideways so ear and shoulder landmarks are visible.',
        confidence: 0,
        recommendedExerciseIds: [],
      });
    }

    if (isVisible(sideShoulder, POSTURE_MIN_VIS) && isVisible(sideHip, POSTURE_MIN_VIS)) {
      const trunkLeanDeg = Number(
        Math.abs((Math.atan2(sideShoulder.x - sideHip.x, Math.max(0.06, sideHip.y - sideShoulder.y)) * 180) / Math.PI).toFixed(1)
      );
      metrics.trunkLeanDeg = trunkLeanDeg;
      const conf = Number(avgConfidence([sideShoulder, sideHip]).toFixed(2));
      const status = trunkLeanDeg <= 4 ? 'balanced' : trunkLeanDeg <= 8.5 ? 'slight_variation' : 'notable_variation';
      const exIds = ['ex_cat_cow', 'ex_thread_the_needle', 'ex_plank', 'ex_hip_flexor_stretch'];
      exIds.forEach((e) => recommendedExerciseSet.add(e));
      indicators.push({
        key: 'trunk_alignment',
        label: 'Upper Trunk Stack (Side)',
        status,
        metricLabel: `~${trunkLeanDeg}° from vertical`,
        observation:
          status === 'balanced'
            ? 'Shoulder and hip appear aligned along a vertical plumb line.'
            : `Torso appears slightly angled (~${trunkLeanDeg}°) relative to the pelvis. Core bracing and hip mobility work may assist balance.`,
        confidence: conf,
        recommendedExerciseIds: exIds,
      });
    } else {
      indicators.push({
        key: 'trunk_alignment',
        label: 'Upper Trunk Stack (Side)',
        status: 'unavailable',
        metricLabel: 'Shoulder/hip not visible',
        observation: 'Side shoulder and hip were not cleanly detected.',
        confidence: 0,
        recommendedExerciseIds: [],
      });
    }

    if (isVisible(sideHip, POSTURE_MIN_VIS) && isVisible(sideKnee, POSTURE_MIN_VIS) && isVisible(sideAnkle, POSTURE_MIN_VIS)) {
      const kneeAngle = Math.round(angleBetweenDeg(sideHip, sideKnee, sideAnkle));
      const conf = Number(avgConfidence([sideHip, sideKnee, sideAnkle]).toFixed(2));
      const status = kneeAngle >= 166 ? 'balanced' : 'slight_variation';
      const exIds = ['ex_ankle_dorsiflexion', 'ex_hamstring_stretch', 'ex_standing_quad_stretch'];
      exIds.forEach((e) => recommendedExerciseSet.add(e));
      indicators.push({
        key: 'knee_alignment',
        label: 'Knee Stack (Side)',
        status,
        metricLabel: `${kneeAngle}° angle`,
        observation:
          status === 'balanced'
            ? 'Lower limb alignment appears naturally extended without excessive bend.'
            : `Knees appear slightly bent (~${kneeAngle}°) during standing capture.`,
        confidence: conf,
        recommendedExerciseIds: exIds,
      });
    } else {
      indicators.push({
        key: 'knee_alignment',
        label: 'Knee Stack (Side)',
        status: 'unavailable',
        metricLabel: 'Lower limb not visible',
        observation: 'Frame hip, knee, and ankle together from the side.',
        confidence: 0,
        recommendedExerciseIds: [],
      });
    }
  }

  // Overall cautious summary (strictly non-diagnostic)
  const measured = indicators.filter((i) => i.status !== 'unavailable');
  const balancedCount = measured.filter((i) => i.status === 'balanced').length;
  const variationCount = measured.filter((i) => i.status === 'slight_variation' || i.status === 'notable_variation').length;

  let summary = '';
  if (measured.length === 0) {
    summary = 'Not enough body landmarks were clearly visible to form reliable posture observations. Try better lighting and full-body framing.';
  } else if (variationCount === 0) {
    summary = `Across ${measured.length} observable alignment checks (${viewMode} view), posture landmarks appear generally balanced under current camera conditions.`;
  } else {
    summary = `Observed ${variationCount} mild alignment variation${variationCount > 1 ? 's' : ''} and ${balancedCount} balanced indicator${balancedCount === 1 ? '' : 's'} (${viewMode} view). These are visual pose estimates—not medical assessments—and linked mobility exercises below may help general movement awareness.`;
  }

  const visibilitySummary = `${visibleCount}/${requiredIds.length} core body landmarks detected (${confidenceLevel} confidence)`;

  return {
    id: makeId('pos'),
    viewMode,
    createdAt: nowIso,
    overallConfidence,
    confidenceLevel,
    visibilitySummary,
    missingLandmarks,
    warnings,
    landmarks: keyLms,
    metrics,
    indicators,
    summary,
    recommendedExerciseIds: Array.from(recommendedExerciseSet).slice(0, 6),
  };
}

export interface PostureComparisonSummary {
  comparable: boolean;
  caveat: string;
  changes: { label: string; earlierVal: string; latestVal: string; note: string }[];
}

export function comparePostureScans(
  earlier: PostureScanRecord,
  latest: PostureScanRecord
): PostureComparisonSummary {
  if (earlier.viewMode !== latest.viewMode) {
    return {
      comparable: false,
      caveat: `Earlier scan used ${earlier.viewMode} view while latest used ${latest.viewMode} view. Compare matching camera views for meaningful visual checks.`,
      changes: [],
    };
  }

  const changes: PostureComparisonSummary['changes'] = [];
  if (typeof earlier.metrics.shoulderTiltDeg === 'number' && typeof latest.metrics.shoulderTiltDeg === 'number') {
    const diff = Number((latest.metrics.shoulderTiltDeg - earlier.metrics.shoulderTiltDeg).toFixed(1));
    changes.push({
      label: 'Shoulder Tilt Estimate',
      earlierVal: `~${earlier.metrics.shoulderTiltDeg}°`,
      latestVal: `~${latest.metrics.shoulderTiltDeg}°`,
      note:
        Math.abs(diff) < 1
          ? 'Appears similar between captures'
          : diff < 0
            ? `Tilt estimate decreased by ~${Math.abs(diff)}°`
            : `Tilt estimate differed by +${diff}°`,
    });
  }
  if (typeof earlier.metrics.hipTiltDeg === 'number' && typeof latest.metrics.hipTiltDeg === 'number') {
    const diff = Number((latest.metrics.hipTiltDeg - earlier.metrics.hipTiltDeg).toFixed(1));
    changes.push({
      label: 'Hip Tilt Estimate',
      earlierVal: `~${earlier.metrics.hipTiltDeg}°`,
      latestVal: `~${latest.metrics.hipTiltDeg}°`,
      note:
        Math.abs(diff) < 1
          ? 'Appears similar between captures'
          : diff < 0
            ? `Hip tilt estimate narrowed by ~${Math.abs(diff)}°`
            : `Hip tilt estimate shifted by +${diff}°`,
    });
  }
  if (typeof earlier.metrics.trunkLeanDeg === 'number' && typeof latest.metrics.trunkLeanDeg === 'number') {
    const diff = Number((latest.metrics.trunkLeanDeg - earlier.metrics.trunkLeanDeg).toFixed(1));
    changes.push({
      label: 'Trunk Alignment Angle',
      earlierVal: `~${earlier.metrics.trunkLeanDeg}°`,
      latestVal: `~${latest.metrics.trunkLeanDeg}°`,
      note:
        Math.abs(diff) < 1
          ? 'Steady between captures'
          : diff < 0
            ? `Closer to vertical by ~${Math.abs(diff)}°`
            : `Angled ~${diff}° more than earlier capture`,
    });
  }
  if (typeof earlier.metrics.forwardHeadOffsetRatio === 'number' && typeof latest.metrics.forwardHeadOffsetRatio === 'number') {
    const ePct = Math.round(earlier.metrics.forwardHeadOffsetRatio * 100);
    const lPct = Math.round(latest.metrics.forwardHeadOffsetRatio * 100);
    changes.push({
      label: 'Head Offset Ratio',
      earlierVal: `${ePct}%`,
      latestVal: `${lPct}%`,
      note:
        Math.abs(lPct - ePct) <= 3
          ? 'Similar head position estimate'
          : lPct < ePct
            ? `Appears ${ePct - lPct}% closer to shoulder line`
            : `Appears ${lPct - ePct}% further forward`,
    });
  }

  return {
    comparable: changes.length > 0,
    caveat:
      'Visual comparisons depend heavily on phone height, distance, camera tilt, footwear, and lighting. Treat small shifts cautiously rather than as guaranteed physical change.',
    changes,
  };
}
