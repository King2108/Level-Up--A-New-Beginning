import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  buildPersonalDevelopmentContext,
} from '../src/lib/personalContext';
import { buildUnifiedAIContext } from '../src/lib/aiContextPipeline';
import {
  calculatePersonalConsistency,
  calculateRecoveryRecommendation,
  runRelevantSpecialistTools,
} from '../src/lib/specialistTools';
import {
  hasLocalSemanticEmbeddingProvider,
  registerLocalSemanticEmbeddingProvider,
  retrieveRelevantKnowledge,
} from '../src/lib/localRag';
import {
  createUnsupportedLocalAiState,
  getLocalModelLifecycleState,
  isLocalModelEligible,
  type LocalAiState,
} from '../src/lib/localAi';
import { orchestrateQuery } from '../src/lib/aiOrchestrator';
import { AIJobManager, resolveCallerOwnerKey } from '../server/aiJobs';
import type { LevelUpState } from '../src/types/levelup';

function makeRichState(overrides?: Partial<LevelUpState>): LevelUpState {
  const today = '2027-01-15'; // Friday
  const now = `${today}T08:00:00.000Z`;
  return {
    version: 1,
    updatedAt: now,
    deviceId: 'test-device',
    tasks: [
      {
        id: 't_schedule_1',
        title: 'SecretTaskTitleAlpha',
        category: 'general',
        workspaceType: 'general',
        status: 'pending',
        scheduledDate: today,
        scheduledTime: '10:00',
        targetMinutes: 90,
        createdAt: now,
        updatedAt: now,
      },
    ],
    goals: [
      {
        id: 'g1',
        title: 'SecretGoalNameBeta',
        scope: 'weekly',
        periodKey: '2027-W03',
        category: 'general',
        targetValue: 5,
        currentValue: 2,
        unit: 'tasks',
        completed: false,
        createdAt: now,
        updatedAt: now,
      },
    ],
    runs: [
      {
        id: 'run1',
        runType: 'tempo',
        title: 'Tempo Run',
        points: [],
        distanceM: 5000,
        elapsedSec: 1500,
        movingSec: 1450,
        elevationGainM: 15,
        splits: [],
        avgAccuracyM: 6,
        createdAt: new Date().toISOString(),
      },
    ],
    gymRoutines: [],
    gymSessions: [
      {
        id: 'gym1',
        routineName: 'Upper Strength',
        durationSec: 3600,
        totalVolumeKg: 3200,
        exercises: [
          {
            id: 'ex1',
            name: 'Incline Dumbbell Press',
            muscleGroup: 'Chest',
            restSeconds: 90,
            sets: [{ id: 's1', type: 'working', weightKg: 30, reps: 10, completed: true }],
          },
        ],
        createdAt: new Date().toISOString(),
      },
    ],
    calisthenicsLogs: [],
    studyRecords: [
      {
        id: 'study1',
        subject: 'Signals & Systems',
        topic: 'Laplace Transform',
        kind: 'practice',
        durationMin: 90,
        completed: true,
        date: new Date().toISOString().slice(0, 10),
        createdAt: new Date().toISOString(),
      },
    ],
    gateTopics: [
      {
        id: 'gt1',
        subject: 'Signals',
        topic: 'Laplace',
        status: 'mastered',
        questionsSolved: 30,
        updatedAt: now,
      },
    ],
    gateMocks: [],
    books: [
      {
        id: 'bk1',
        title: 'Deep Work NovelBookTitle',
        author: 'Cal Newport',
        totalPages: 300,
        currentPage: 120,
        totalChapters: 10,
        chaptersCompleted: 4,
        totalMinutes: 180,
        notes: [],
        finished: false,
        updatedAt: now,
      },
    ],
    meditations: [
      {
        id: 'med1',
        mode: 'box',
        durationSec: 600,
        createdAt: new Date().toISOString(),
      },
    ],
    habits: {
      [new Date().toISOString().slice(0, 10)]: {
        date: new Date().toISOString().slice(0, 10),
        waterGlasses: 4,
        waterTarget: 8,
        sleepHours: 5.2,
        hygieneDone: [],
      },
    },
    relationships: [],
    journals: [],
    alarms: [],
    achievements: [],
    chatHistory: [],
    discipline: {
      difficultyLevel: 2,
      focusSessions: [
        {
          id: 'fs1',
          presetMinutes: 50,
          actualMinutes: 50,
          startedAt: new Date().toISOString(),
          endedAt: new Date().toISOString(),
          completed: true,
        },
      ],
      routineLogs: [],
    } as unknown as LevelUpState['discipline'],
    weeklyWorkoutPlan: {
      id: 'wp1',
      name: 'Push Pull Legs',
      syncToTasks: false,
      updatedAt: now,
      days: {
        sun: { day: 'sun', label: 'Rest', isRestDay: true, exercises: [] },
        mon: { day: 'mon', label: 'Push', isRestDay: false, exercises: [{ id: 'e', name: 'BenchPressSecretName', muscleGroup: 'Chest', restSeconds: 90, sets: [] }] },
        tue: { day: 'tue', label: 'Pull', isRestDay: false, exercises: [{ id: 'e', name: 'RowSecretName', muscleGroup: 'Back', restSeconds: 90, sets: [] }] },
        wed: { day: 'wed', label: 'Legs', isRestDay: false, exercises: [{ id: 'e', name: 'SquatSecretName', muscleGroup: 'Legs', restSeconds: 90, sets: [] }] },
        thu: { day: 'thu', label: 'Upper', isRestDay: false, exercises: [{ id: 'e', name: 'OHPSecretName', muscleGroup: 'Shoulders', restSeconds: 90, sets: [] }] },
        fri: { day: 'fri', label: 'Lower', isRestDay: false, exercises: [{ id: 'e', name: 'DeadliftSecretName', muscleGroup: 'Posterior', restSeconds: 120, sets: [] }] },
        sat: { day: 'sat', label: 'Conditioning', isRestDay: false, exercises: [{ id: 'e', name: 'SledSecretName', muscleGroup: 'Full', restSeconds: 90, sets: [] }] },
      },
    },
    settings: {
      theme: 'dark',
      accent: 'purple',
      fontScale: 'comfortable',
      sparkStyle: 'dynamic_ai',
      sparkIntensity: 'balanced',
      sparkSpeed: 'normal',
      sparkBackground: 'adaptive',
      disableSparkAnimation: false,
      reduceMotion: false,
      dailyReminderEnabled: false,
      dailyReminderTime: '08:00',
      achievementNotifications: true,
      quietHoursEnabled: false,
      quietStart: '22:00',
      quietEnd: '07:00',
      alarmSound: 'bell',
      alarmVibrate: true,
      alarmSnoozeMin: 5,
      aiShareSchedule: true,
      aiShareFitness: true,
      aiShareStudy: true,
      aiShareReading: true,
      aiShareDiscipline: true,
      aiShareWellbeing: true,
      aiRecommendationTone: 'balanced',
      weekStart: 'monday',
      distanceUnit: 'km',
      weightUnit: 'kg',
      personalSignature: 'LEVEL UP',
      hideGpsOnCardsByDefault: false,
      showHealthCategoriesInStats: true,
      vaultBackupConsent: false,
    },
    reviewNotes: {},
    ...overrides,
  };
}

// ============================================================================
// PART 2A — GRANULAR PRIVACY PERMISSION BOUNDARIES
// ============================================================================

test('2A.1 Recovery tool isolates Fitness vs Wellbeing permissions with zero leakage', () => {
  const state = makeRichState();

  // Only Fitness allowed, Wellbeing denied -> MUST NOT read sleep or water
  const fitnessOnly = calculateRecoveryRecommendation(state, undefined, {
    shareFitness: true,
    shareWellbeing: false,
  });
  assert.equal(fitnessOnly.metrics.avgSleepHours, null);
  assert.equal(fitnessOnly.metrics.avgWaterGlasses, null);
  assert.ok(!fitnessOnly.summary.includes('5.2'));
  assert.ok(!fitnessOnly.summary.includes('Avg sleep'));
  assert.ok(!fitnessOnly.summary.toLowerCase().includes('water'));
  assert.ok(fitnessOnly.warnings.every((w) => !w.toLowerCase().includes('sleep')));
  assert.equal(fitnessOnly.metrics.gymSessions7d, 1);

  // Only Wellbeing allowed, Fitness denied -> MUST NOT read runs or gym sessions
  const wellbeingOnly = calculateRecoveryRecommendation(state, undefined, {
    shareFitness: false,
    shareWellbeing: true,
  });
  assert.equal(wellbeingOnly.metrics.runs7d, null);
  assert.equal(wellbeingOnly.metrics.gymSessions7d, null);
  assert.ok(!wellbeingOnly.summary.toLowerCase().includes('gym'));
  assert.ok(!wellbeingOnly.summary.toLowerCase().includes('hard session'));
  assert.equal(wellbeingOnly.metrics.avgSleepHours, 5.2);

  // Neither allowed -> nothing read
  const neither = calculateRecoveryRecommendation(state, undefined, {
    shareFitness: false,
    shareWellbeing: false,
  });
  assert.equal(neither.dataStatus, 'insufficient_data');
  assert.equal(neither.metrics.avgSleepHours, null);
  assert.equal(neither.metrics.gymSessions7d, null);
});

test('2A.2 All 6 AI context categories are independently gated across local & online pipelines', () => {
  const base = makeRichState();

  // Enable Study ONLY -> Reading must contribute ZERO records; Academic must exclude books
  const studyOnly = makeRichState({
    settings: {
      ...base.settings,
      aiShareSchedule: false,
      aiShareFitness: false,
      aiShareStudy: true,
      aiShareReading: false,
      aiShareDiscipline: false,
      aiShareWellbeing: false,
    },
  });
  const localStudyOnly = buildPersonalDevelopmentContext(studyOnly, { compact: false, target: 'local' });
  assert.ok(localStudyOnly.includes('BTech study:'));
  assert.ok(!localStudyOnly.includes('[VERIFIED] Reading:'));
  assert.ok(!localStudyOnly.includes('Deep Work NovelBookTitle'));
  assert.ok(!localStudyOnly.includes('Discipline:'));
  assert.ok(!localStudyOnly.includes('Physical:'));
  assert.ok(!localStudyOnly.includes('Schedule & Goals:'));
  assert.ok(!localStudyOnly.includes('Wellbeing:'));
  assert.ok(!localStudyOnly.includes('Five-pillar synthesis:'));

  // Enable Reading ONLY -> Academic study must contribute ZERO records
  const readingOnly = makeRichState({
    settings: {
      ...base.settings,
      aiShareSchedule: false,
      aiShareFitness: false,
      aiShareStudy: false,
      aiShareReading: true,
      aiShareDiscipline: false,
      aiShareWellbeing: false,
    },
  });
  const unifiedReading = buildUnifiedAIContext({
    query: 'check my reading books and recovery sleep and gym',
    state: readingOnly,
    compact: false,
    includeAppDocs: false,
    target: 'online',
  });
  assert.equal(unifiedReading.disclosure.includesReading, true);
  assert.equal(unifiedReading.disclosure.includesStudy, false);
  assert.equal(unifiedReading.disclosure.includesFitness, false);
  assert.equal(unifiedReading.disclosure.includesWellbeing, false);
  assert.ok(unifiedReading.personalContext.includes('[VERIFIED] Reading:'));
  assert.ok(!unifiedReading.personalContext.includes('BTech study:'));
  assert.ok(!unifiedReading.personalContext.includes('5.2'));
  assert.ok(unifiedReading.tools.every((t) => t.toolId === 'reading_summary'));

  // Enable Discipline ONLY -> Schedule tasks must contribute ZERO records
  const disciplineOnly = makeRichState({
    settings: {
      ...base.settings,
      aiShareSchedule: false,
      aiShareFitness: false,
      aiShareStudy: false,
      aiShareReading: false,
      aiShareDiscipline: true,
      aiShareWellbeing: false,
    },
  });
  const localDiscOnly = buildPersonalDevelopmentContext(disciplineOnly, { compact: false, target: 'local' });
  assert.ok(localDiscOnly.includes('Discipline:'));
  assert.ok(!localDiscOnly.includes('Schedule & Goals:'));
  assert.ok(!localDiscOnly.includes('SecretTaskTitleAlpha'));

  // Online data minimization omits granular task titles & exercise names
  const onlineAll = buildUnifiedAIContext({
    query: 'review my today schedule and workout',
    state: base,
    compact: false,
    includeAppDocs: false,
    target: 'online',
  });
  assert.ok(!onlineAll.personalContext.includes('SecretTaskTitleAlpha'));
  assert.ok(!onlineAll.personalContext.includes('SecretGoalNameBeta'));

  // Immediate permission toggle takes effect on next request cleanly
  const toggled = runRelevantSpecialistTools('recovery sleep water gym run', studyOnly);
  assert.equal(toggled.length, 0);
});

// ============================================================================
// PART 2B — REAL SCHEDULE AVAILABILITY CALCULATOR
// ============================================================================

test('2B.1 Schedule availability merges overlapping intervals, excludes completed tasks, handles overnight & unknowns honestly', () => {
  const today = '2027-02-02';
  const yesterday = '2027-02-01';
  const state = makeRichState({
    autoPlanPrefs: {
      dayStartTime: '08:00',
      dayEndTime: '20:00',
      bufferMin: 15,
      includeGate: true,
      includeBtech: true,
      includeWorkout: true,
      includeReading: true,
      updatedAt: `${today}T08:00:00.000Z`,
    },
    tasks: [
      // Task 1: 10:00 - 11:30 (90 min)
      {
        id: 'o1',
        title: 'Block A',
        category: 'btech_study',
        workspaceType: 'study',
        status: 'pending',
        scheduledDate: today,
        scheduledTime: '10:00',
        targetMinutes: 90,
        createdAt: today,
        updatedAt: today,
      },
      // Task 2 overlaps: 10:30 - 12:00 (90 min) -> merged window [10:00, 12:00] = 120 min total, NOT 180 min
      {
        id: 'o2',
        title: 'Block B',
        category: 'gate_prep',
        workspaceType: 'gate',
        status: 'pending',
        scheduledDate: today,
        scheduledTime: '10:30',
        targetMinutes: 90,
        createdAt: today,
        updatedAt: today,
      },
      // Task 3 completed: should NOT block remaining capacity
      {
        id: 'done1',
        title: 'Completed Warmup',
        category: 'gym',
        workspaceType: 'gym',
        status: 'completed',
        scheduledDate: today,
        scheduledTime: '14:00',
        targetMinutes: 60,
        createdAt: today,
        updatedAt: today,
      },
      // Yesterday task crossing midnight into today [23:00 - 09:00] -> overlaps [08:00 - 09:00] = 60 min occupied
      {
        id: 'overnight',
        title: 'Overnight Rest Window',
        category: 'health_habit',
        workspaceType: 'health',
        status: 'pending',
        scheduledDate: yesterday,
        scheduledTime: '23:00',
        targetMinutes: 600,
        createdAt: yesterday,
        updatedAt: yesterday,
      },
      // Daily recurring task starting earlier date at 16:00 for 60 min
      {
        id: 'rec1',
        title: 'Daily Reading',
        category: 'reading',
        workspaceType: 'reading',
        status: 'pending',
        scheduledDate: '2027-01-01',
        scheduledTime: '16:00',
        targetMinutes: 60,
        recurrence: 'daily',
        createdAt: '2027-01-01',
        updatedAt: '2027-01-01',
      },
    ],
  });

  // Evaluate at 08:00 (start of configured window 08:00–20:00 = 720 min)
  const res = calculatePersonalConsistency(state, today, { currentTimeMin: 8 * 60 });
  // Occupied: [08:00-09:00]=60 + [10:00-12:00]=120 + [16:00-17:00]=60 = 240 min
  assert.equal(res.occupiedMinutesToday, 240);
  assert.equal(res.availableMinutesToday, 720 - 240); // 480 min
  assert.equal(res.availabilityStatus, 'verified');

  // Adding a pending task with unknown duration downgrades status from verified -> estimated
  const withUnknown = makeRichState({
    ...state,
    tasks: [
      ...state.tasks,
      {
        id: 'unk',
        title: 'No Duration Errand',
        category: 'general',
        workspaceType: 'general',
        status: 'pending',
        scheduledDate: today,
        createdAt: today,
        updatedAt: today,
      },
    ],
  });
  const est = calculatePersonalConsistency(withUnknown, today, { currentTimeMin: 8 * 60 });
  assert.equal(est.unknownDurationTaskCount, 1);
  assert.equal(est.availabilityStatus, 'estimated');
  assert.ok(est.warnings.some((w) => w.includes('lack a duration')));
});

// ============================================================================
// PART 2C — LAYERED RAG & HONEST EMBEDDING PROVENANCE
// ============================================================================

test('2C.1 RAG reports lexical fallback honestly unless real embedding provider is registered and preserves multi-topic diversity', () => {
  try {
    registerLocalSemanticEmbeddingProvider(null);
    assert.equal(hasLocalSemanticEmbeddingProvider(), false);

    const lexRes = retrieveRelevantKnowledge('fatigue recovery sleep and GATE linear algebra eigenvalue', {
      maxResults: 3,
      maxChars: 2200,
    });
    assert.equal(lexRes.mode, 'hybrid');
    assert.equal(lexRes.semanticEmbeddingUsed, false);
    assert.equal(lexRes.retrievalMethod, 'bm25_lexical_fallback');
    assert.ok(lexRes.articles.length >= 2);
    const distinctDomains = new Set(lexRes.articles.map((a) => a.domainKey || a.domain));
    assert.ok(distinctDomains.size >= 2, 'Expected multi-domain diversity across fitness recovery & academic math');

    const kwRes = retrieveRelevantKnowledge('GATE eigenvalue', { keywordOnly: true, maxResults: 2 });
    assert.equal(kwRes.retrievalMethod, 'keyword_bm25');
    assert.equal(kwRes.semanticEmbeddingUsed, false);

    // Attach a deterministic 8-dim mock semantic embedding provider
    registerLocalSemanticEmbeddingProvider((txt) => {
      const v = new Float32Array(8);
      if (/sleep|recovery|fatigue/i.test(txt)) v[0] = 1;
      else if (/math|eigenvalue|gate/i.test(txt)) v[1] = 1;
      else v[2] = 1;
      return v;
    });
    const embRes = retrieveRelevantKnowledge('tired sleep recovery', { maxResults: 2 });
    assert.equal(embRes.semanticEmbeddingUsed, true);
    assert.equal(embRes.retrievalMethod, 'hybrid_semantic_embedding');
    assert.ok(embRes.scored[0].semanticEmbeddingScore > 0);
  } finally {
    registerLocalSemanticEmbeddingProvider(null);
  }
});

// ============================================================================
// PART 2D & 2E — LOCAL MODEL LIFECYCLE & AUTO ORCHESTRATION
// ============================================================================

test('2D & 2E.1 Local model eligibility, cold complex routing, quota exhaustion stop, and escalation loop guard', () => {
  const base = createUnsupportedLocalAiState();
  const readyState: LocalAiState = {
    ...base,
    supported: true,
    installedModelId: 'qwen2.5-1.5b-q8-4k',
    verified: true,
    device: {
      manufacturer: 'Xiaomi',
      model: 'POCO F7',
      device: 'f7',
      hardware: 'qcom',
      socModel: 'Snapdragon',
      androidVersion: '15',
      sdkInt: 35,
      abi: 'arm64-v8a',
      totalRamBytes: 12 * 1024 * 1024 * 1024,
      availableRamBytes: 7 * 1024 * 1024 * 1024,
      totalStorageBytes: 256 * 1024 * 1024 * 1024,
      availableStorageBytes: 100 * 1024 * 1024 * 1024,
      networkType: 'wifi',
    },
    catalog: base.catalog.map((m) =>
      m.id === 'qwen2.5-1.5b-q8-4k' ? { ...m, installed: true } : m
    ),
  };

  assert.equal(getLocalModelLifecycleState(readyState), 'installed_unloaded');
  assert.equal(isLocalModelEligible(readyState), true);

  // Unverified model is corrupt & NOT eligible
  const corrupt = { ...readyState, verified: false };
  assert.equal(getLocalModelLifecycleState(corrupt), 'corrupted');
  assert.equal(isLocalModelEligible(corrupt), false);

  // Low RAM device fails eligibility safely when unloaded
  const lowRam: LocalAiState = {
    ...readyState,
    device: { ...readyState.device!, totalRamBytes: 2 * 1024 * 1024 * 1024 },
  };
  assert.equal(getLocalModelLifecycleState(lowRam), 'incompatible_ram');
  assert.equal(isLocalModelEligible(lowRam), false);

  // Unloaded complex query routes to online Gemini instead of cold-loading 1.5B weights
  const coldComplex = orchestrateQuery({
    text: 'Derive the eigenvalue decomposition proof and optimize a multi-step mesocycle trade-off analysis',
    mode: 'auto',
    isOnline: true,
    hasOnlineBackend: true,
    localModelReady: true,
    localModelLoaded: false,
    webSearchEnabled: false,
    localRagInsufficient: false,
  });
  assert.equal(coldComplex.action, 'online_gemini');

  // Escalation loop guard prevents infinite local->online re-escalation
  const alreadyEscalated = orchestrateQuery({
    text: 'Summarize my notes',
    mode: 'auto',
    isOnline: true,
    hasOnlineBackend: true,
    localModelReady: true,
    localModelLoaded: true,
    webSearchEnabled: false,
    alreadyEscalated: true,
  });
  assert.equal(alreadyEscalated.action, 'local_llm');
  assert.equal(alreadyEscalated.canEscalateToOnline, false);

  // Quota exhaustion stops AUTO cleanly without hammering online Gemini
  const quotaBlocked = orchestrateQuery({
    text: 'Check status',
    mode: 'online',
    isOnline: true,
    hasOnlineBackend: true,
    localModelReady: true,
    webSearchEnabled: false,
    onlineQuotaExhausted: true,
  });
  assert.equal(quotaBlocked.action, 'unavailable_online');
  assert.equal(quotaBlocked.unavailableReason, 'quota_exhausted');
});

// ============================================================================
// PART 3 — BACKEND AUTH, CIRCUIT BREAKER, RATE LIMIT & ZERO SECRET LEAKAGE
// ============================================================================

test('3.1 Backend circuit breaker, rate limiting, auth guard, and zero client API key exposure', async () => {
  const mgr = new AIJobManager({ persist: false });

  // Upstream 429 quota error trips shared zero-cost circuit breaker
  const handled = mgr.handleUpstreamError(new Error('429 RESOURCE_EXHAUSTED: free tier quota reached'));
  assert.equal(handled.status, 429);
  assert.equal(handled.code, 'QUOTA_EXHAUSTED');

  const blocked = mgr.checkEndpointAccess('uid:alice', '10.0.0.1');
  assert.ok(blocked !== null);
  assert.equal(blocked!.status, 429);
  assert.equal(blocked!.code, 'QUOTA_EXHAUSTED');

  mgr.resetQuotaCircuitForTests();

  // Rate limit triggers after rapid burst
  for (let i = 0; i < 20; i++) {
    assert.equal(mgr.checkEndpointAccess('uid:alice', '10.0.0.1'), null);
  }
  const limited = mgr.checkEndpointAccess('uid:alice', '10.0.0.1');
  assert.ok(limited !== null);
  assert.equal(limited!.status, 429);
  assert.equal(limited!.code, 'RATE_LIMITED');

  // REQUIRE_FIREBASE_AUTH_FOR_AI rejects anonymous clientId
  const prev = process.env.REQUIRE_FIREBASE_AUTH_FOR_AI;
  process.env.REQUIRE_FIREBASE_AUTH_FOR_AI = 'true';
  try {
    const res = await resolveCallerOwnerKey({ clientId: 'anon_client_1234567890' });
    assert.ok('error' in res && res.status === 401);
  } finally {
    if (prev === undefined) delete process.env.REQUIRE_FIREBASE_AUTH_FOR_AI;
    else process.env.REQUIRE_FIREBASE_AUTH_FOR_AI = prev;
  }

  // Verify client source directory NEVER references GEMINI_API_KEY
  const srcRoot = path.resolve(process.cwd(), 'src');
  const walk = (dir: string): string[] => {
    const out: string[] = [];
    for (const ent of fs.readdirSync(dir, { withFileTypes: true })) {
      const full = path.join(dir, ent.name);
      if (ent.isDirectory()) out.push(...walk(full));
      else if (/\.(ts|tsx)$/.test(ent.name)) out.push(full);
    }
    return out;
  };
  for (const file of walk(srcRoot)) {
    const content = fs.readFileSync(file, 'utf8');
    assert.ok(!content.includes('GEMINI_API_KEY'), `Client file ${file} must never reference GEMINI_API_KEY`);
  }
});
