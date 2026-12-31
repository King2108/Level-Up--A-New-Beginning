import assert from 'node:assert/strict';
import test from 'node:test';
import {
  PlankHoldTracker,
  POSE_LM,
  PushUpRepCounter,
  SquatRepCounter,
  type RawLandmark,
} from '../src/lib/poseAnalysis';
import {
  computeNextAlarmTriggerMs,
  createDefaultWakeUpSettings,
  createWakeUpAlarm,
  normalizeWakeUpAlarm,
  selectRandomizedMission,
  shouldTriggerAlarmNow,
} from '../src/lib/wakeupEngine';
import {
  AIJobManager,
  optimizeChatHistory,
  resolveCallerOwnerKey,
  sanitizeWebUrl,
} from '../server/aiJobs';

function makeLandmarks(overrides: Record<number, RawLandmark>): RawLandmark[] {
  const arr: RawLandmark[] = Array.from({ length: 33 }, () => ({ x: 0, y: 0, visibility: 0 }));
  for (const [k, v] of Object.entries(overrides)) {
    arr[Number(k)] = v;
  }
  return arr;
}

function makePushUpFrame(elbowAngleStage: 'top' | 'mid' | 'bottom'): RawLandmark[] {
  // Horizontal body facing sideways: shoulder left (0.25), hip mid (0.55), ankle right (0.85)
  const shoulderY = elbowAngleStage === 'top' ? 0.50 : elbowAngleStage === 'mid' ? 0.54 : 0.66;
  const elbowX = elbowAngleStage === 'top' ? 0.25 : elbowAngleStage === 'mid' ? 0.20 : 0.14;
  const elbowY = elbowAngleStage === 'top' ? 0.63 : elbowAngleStage === 'mid' ? 0.65 : 0.70;
  return makeLandmarks({
    [POSE_LM.LEFT_SHOULDER]: { x: 0.25, y: shoulderY, visibility: 0.95 },
    [POSE_LM.LEFT_ELBOW]: { x: elbowX, y: elbowY, visibility: 0.95 },
    [POSE_LM.LEFT_WRIST]: { x: 0.25, y: 0.76, visibility: 0.95 },
    [POSE_LM.LEFT_HIP]: { x: 0.55, y: shoulderY + 0.02, visibility: 0.95 },
    [POSE_LM.LEFT_ANKLE]: { x: 0.85, y: shoulderY + 0.04, visibility: 0.95 },
  });
}

function makeSquatFrame(stage: 'standing' | 'mid' | 'bottom' | 'shallow'): RawLandmark[] {
  if (stage === 'standing') {
    return makeLandmarks({
      [POSE_LM.LEFT_SHOULDER]: { x: 0.5, y: 0.18, visibility: 0.95 },
      [POSE_LM.LEFT_HIP]: { x: 0.5, y: 0.45, visibility: 0.95 },
      [POSE_LM.LEFT_KNEE]: { x: 0.5, y: 0.68, visibility: 0.95 },
      [POSE_LM.LEFT_ANKLE]: { x: 0.5, y: 0.91, visibility: 0.95 },
    });
  }
  if (stage === 'mid') {
    return makeLandmarks({
      [POSE_LM.LEFT_SHOULDER]: { x: 0.48, y: 0.26, visibility: 0.95 },
      [POSE_LM.LEFT_HIP]: { x: 0.46, y: 0.51, visibility: 0.95 },
      [POSE_LM.LEFT_KNEE]: { x: 0.56, y: 0.69, visibility: 0.95 },
      [POSE_LM.LEFT_ANKLE]: { x: 0.50, y: 0.91, visibility: 0.95 },
    });
  }
  if (stage === 'shallow') {
    return makeLandmarks({
      [POSE_LM.LEFT_SHOULDER]: { x: 0.49, y: 0.24, visibility: 0.95 },
      [POSE_LM.LEFT_HIP]: { x: 0.47, y: 0.50, visibility: 0.95 },
      [POSE_LM.LEFT_KNEE]: { x: 0.54, y: 0.69, visibility: 0.95 },
      [POSE_LM.LEFT_ANKLE]: { x: 0.5, y: 0.91, visibility: 0.95 },
    });
  }
  // bottom (parallel thigh depth)
  return makeLandmarks({
    [POSE_LM.LEFT_SHOULDER]: { x: 0.46, y: 0.38, visibility: 0.95 },
    [POSE_LM.LEFT_HIP]: { x: 0.35, y: 0.65, visibility: 0.95 },
    [POSE_LM.LEFT_KNEE]: { x: 0.58, y: 0.68, visibility: 0.95 },
    [POSE_LM.LEFT_ANKLE]: { x: 0.52, y: 0.91, visibility: 0.95 },
  });
}

test('PushUpRepCounter verifies a full controlled rep and rejects shallow or standing arm bends', () => {
  const counter = new PushUpRepCounter();
  let ts = 1000;

  // Standing vertical arm bend must be rejected (operator precedence regression test)
  const standing = makeLandmarks({
    [POSE_LM.LEFT_SHOULDER]: { x: 0.5, y: 0.40, visibility: 0.95 },
    [POSE_LM.LEFT_ELBOW]: { x: 0.52, y: 0.55, visibility: 0.95 },
    [POSE_LM.LEFT_WRIST]: { x: 0.5, y: 0.68, visibility: 0.95 },
    [POSE_LM.LEFT_HIP]: { x: 0.5, y: 0.64, visibility: 0.95 },
    [POSE_LM.LEFT_ANKLE]: { x: 0.5, y: 0.94, visibility: 0.95 },
  });
  const standingRes = counter.update(standing, ts);
  assert.equal(standingRes.formValid, false);
  assert.equal(standingRes.repsCompleted, 0);

  // Full push-up cycle
  assert.equal(counter.update(makePushUpFrame('top'), (ts += 200)).repsCompleted, 0);
  assert.equal(counter.update(makePushUpFrame('mid'), (ts += 200)).repsCompleted, 0);
  assert.equal(counter.update(makePushUpFrame('bottom'), (ts += 250)).repsCompleted, 0);
  assert.equal(counter.update(makePushUpFrame('mid'), (ts += 200)).repsCompleted, 0);
  const done = counter.update(makePushUpFrame('top'), (ts += 250));
  assert.equal(done.repsCompleted, 1);
  assert.equal(done.justIncremented, true);

  // Shallow push-up must NOT increment
  counter.update(makePushUpFrame('mid'), (ts += 250));
  const shallowReturn = counter.update(makePushUpFrame('top'), (ts += 250));
  assert.equal(shallowReturn.repsCompleted, 1);
});

test('SquatRepCounter verifies valid upright squat and rejects horizontal or shallow reps', () => {
  const counter = new SquatRepCounter();
  let ts = 1000;

  // Horizontal lying pose rejected
  const lying = makeLandmarks({
    [POSE_LM.LEFT_SHOULDER]: { x: 0.2, y: 0.6, visibility: 0.95 },
    [POSE_LM.LEFT_HIP]: { x: 0.45, y: 0.6, visibility: 0.95 },
    [POSE_LM.LEFT_KNEE]: { x: 0.68, y: 0.58, visibility: 0.95 },
    [POSE_LM.LEFT_ANKLE]: { x: 0.88, y: 0.62, visibility: 0.95 },
  });
  assert.equal(counter.update(lying, ts).formValid, false);

  // Full squat cycle
  counter.update(makeSquatFrame('standing'), (ts += 200));
  counter.update(makeSquatFrame('mid'), (ts += 200));
  counter.update(makeSquatFrame('bottom'), (ts += 250));
  counter.update(makeSquatFrame('mid'), (ts += 200));
  const done = counter.update(makeSquatFrame('standing'), (ts += 250));
  assert.equal(done.repsCompleted, 1);
  assert.equal(done.justIncremented, true);

  // Shallow squat must NOT increment
  counter.update(makeSquatFrame('shallow'), (ts += 250));
  assert.equal(counter.update(makeSquatFrame('standing'), (ts += 250)).repsCompleted, 1);
});

test('PlankHoldTracker accumulates steady horizontal holds and pauses on occlusion or form break', () => {
  const tracker = new PlankHoldTracker();
  const aligned = makePushUpFrame('top');
  let ts = 5000;

  assert.equal(tracker.update(aligned, ts).activeHoldSec, 0);
  tracker.update(aligned, (ts += 300));
  tracker.update(aligned, (ts += 300));
  tracker.update(aligned, (ts += 300));
  tracker.update(aligned, (ts += 300));
  assert.equal(tracker.getHoldSeconds(), 1);

  // Occlusion pauses timer without losing accumulated seconds
  const paused = tracker.update([], (ts += 1000));
  assert.equal(paused.formValid, false);
  assert.equal(paused.activeHoldSec, 1);
});

test('WakeUpEngine preserves repeating alarm schedule when snoozed and prevents duplicate triggers', () => {
  const settings = createDefaultWakeUpSettings();
  const alarm = createWakeUpAlarm(settings, {
    time: '06:30',
    enabled: true,
    repeatDays: [1, 2, 3, 4, 5],
  });

  const baseNow = new Date(2026, 0, 5, 6, 30, 0, 0); // Monday 06:30
  const regularKey = shouldTriggerAlarmNow(alarm, baseNow);
  assert.equal(regularKey, '2026-01-05_06:30');
  assert.equal(shouldTriggerAlarmNow({ ...alarm, lastTriggeredKey: regularKey! }, baseNow), null);

  // Snooze preserves original 06:30 repeating time
  const snoozeUntilMs = baseNow.getTime() + 5 * 60_000;
  const snoozed = normalizeWakeUpAlarm({
    ...alarm,
    snoozeUntilMs,
    snoozeCount: 1,
  });
  assert.ok(snoozed);
  assert.equal(snoozed.time, '06:30');
  assert.equal(snoozed.snoozeCount, 1);
  assert.equal(computeNextAlarmTriggerMs(snoozed, baseNow), snoozeUntilMs);
  assert.equal(shouldTriggerAlarmNow(snoozed, new Date(baseNow.getTime() + 60_000)), null);
  assert.equal(
    shouldTriggerAlarmNow(snoozed, new Date(snoozeUntilMs + 10_000)),
    `snooze_${snoozeUntilMs}`
  );

  // Randomized mission avoids repeating lastMissionType when >1 option exists
  const picked = selectRandomizedMission({ ...alarm, lastMissionType: 'pushup' }, () => 0);
  assert.notEqual(picked, 'pushup');
});

test('server/aiJobs enforces auth toggle, sanitizes URLs, trims history, and prevents duplicate jobs', async () => {
  const prevFlag = process.env.REQUIRE_FIREBASE_AUTH_FOR_AI;
  try {
    delete process.env.REQUIRE_FIREBASE_AUTH_FOR_AI;
    const guest = await resolveCallerOwnerKey({ clientId: 'lucli_0123456789abcdef0123' });
    assert.ok('ownerKey' in guest && guest.ownerKey.startsWith('dev:') && !guest.isAuthenticated);

    process.env.REQUIRE_FIREBASE_AUTH_FOR_AI = 'true';
    const blocked = await resolveCallerOwnerKey({ clientId: 'lucli_0123456789abcdef0123' });
    assert.ok('error' in blocked && blocked.status === 401);
  } finally {
    if (prevFlag === undefined) delete process.env.REQUIRE_FIREBASE_AUTH_FOR_AI;
    else process.env.REQUIRE_FIREBASE_AUTH_FOR_AI = prevFlag;
  }

  assert.equal(sanitizeWebUrl('javascript:alert(1)'), null);
  assert.equal(sanitizeWebUrl('data:text/html,hi'), null);
  assert.equal(sanitizeWebUrl('https://example.com/guide'), 'https://example.com/guide');

  const trimmed = optimizeChatHistory(
    Array.from({ length: 16 }, (_, idx) => ({
      role: idx % 2 === 0 ? 'user' : 'assistant',
      content: `Turn ${idx}: ${'x'.repeat(200)}`,
    }))
  );
  assert.ok(trimmed.length <= 13);
  assert.ok(trimmed[0].content.includes('[Earlier topic context]'));

  const mgr = new AIJobManager({ persist: false });
  const first = mgr.createOrReuseJob(
    {
      ownerKey: 'uid:userA',
      idempotencyKey: 'idem_test_0001',
      conversationId: 'conv_test_0001',
      userMessageId: 'msg_u_0001',
      messages: [{ role: 'user', content: 'Hello' }],
      contextSummary: '',
      knowledgeExcerpts: '',
    },
    async ({ onDelta }) => {
      onDelta('Hi there');
    }
  );
  assert.ok('job' in first && first.reused === false);

  const dup = mgr.createOrReuseJob({
    ownerKey: 'uid:userA',
    idempotencyKey: 'idem_test_0001',
    conversationId: 'conv_test_0001',
    userMessageId: 'msg_u_0001',
    messages: [{ role: 'user', content: 'Hello' }],
    contextSummary: '',
    knowledgeExcerpts: '',
  });
  assert.ok('job' in dup && dup.reused === true && dup.job.jobId === first.job.jobId);

  // Cross-owner isolation
  assert.equal(mgr.getJobForOwner(first.job.jobId, 'uid:userB'), null);
  assert.equal(mgr.cancelJob(first.job.jobId, 'uid:userB'), null);

  await new Promise((r) => setTimeout(r, 30));
  const fetched = mgr.getJobForOwner(first.job.jobId, 'uid:userA');
  assert.equal(fetched?.status, 'completed');
  assert.equal(fetched?.content, 'Hi there');
});
