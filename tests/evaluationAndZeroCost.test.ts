import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';

import {
  applyVerifiedKnowledgePack,
  auditKnowledgeGovernance,
  resetDownloadedKnowledgePack,
  retrieveRelevantKnowledge,
  sha256Hex,
} from '../src/lib/localRag';
import {
  loadPersistedOnlineAiDisabled,
  orchestrateQuery,
  sanitizeCitations,
  savePersistedOnlineAiDisabled,
} from '../src/lib/aiOrchestrator';
import { BUNDLED_MODEL_CATALOG_INFO, buildLocalLlmPrompt } from '../src/lib/localAi';
import { buildUnifiedAIContext } from '../src/lib/aiContextPipeline';
import {
  calculateGymProgressionAndPlateaus,
  calculateRunningAnalysis,
  calculateStudyFeasibility,
} from '../src/lib/specialistTools';
import {
  createInitialState,
  migrateAndNormalizeState,
  normalizeState,
  todayISO,
} from '../src/lib/storage';
import { computeStreakAnalytics } from '../src/lib/streak';
import {
  AIJobManager,
  classifyErrorCode,
  isQuotaOrRateError,
} from '../server/aiJobs';
import type { LevelUpState } from '../src/types/levelup';

// In-memory localStorage mock for Node test runtime
const memStore = new Map<string, string>();
Object.defineProperty(globalThis, 'localStorage', {
  value: {
    getItem: (k: string) => memStore.get(k) ?? null,
    setItem: (k: string, v: string) => void memStore.set(k, String(v)),
    removeItem: (k: string) => void memStore.delete(k),
    clear: () => memStore.clear(),
  },
  configurable: true,
});

function makeEvalState(): LevelUpState {
  const base = createInitialState();
  const today = todayISO();
  const now = new Date().toISOString();
  return {
    ...base,
    tasks: [
      {
        id: 'ev-t1',
        title: 'Engineering Math Revision',
        category: 'btech_study',
        workspaceType: 'study',
        status: 'completed',
        scheduledDate: today,
        scheduledTime: '08:30',
        targetMinutes: 60,
        completedAt: now,
        createdAt: now,
        updatedAt: now,
      },
      {
        id: 'ev-t2',
        title: 'GATE Linear Algebra PYQs',
        category: 'gate_prep',
        workspaceType: 'gate',
        status: 'pending',
        scheduledDate: today,
        scheduledTime: '18:00',
        targetMinutes: 90,
        createdAt: now,
        updatedAt: now,
      },
    ],
    gymSessions: [
      {
        id: 'ev-g1',
        routineName: 'Upper Body',
        durationSec: 2700,
        totalVolumeKg: 1200,
        exercises: [
          {
            id: 'ev-e1',
            name: 'Bench Press',
            muscleGroup: 'Chest',
            restSeconds: 90,
            sets: [
              { id: 'ev-s1', type: 'working', weightKg: 60, reps: 10, completed: true },
              { id: 'ev-s2', type: 'working', weightKg: 60, reps: 10, completed: true },
            ],
          },
        ],
        createdAt: now,
      },
    ],
    runs: [
      {
        id: 'ev-r1',
        runType: 'easy',
        title: 'Morning Easy Run',
        points: [],
        distanceM: 5000,
        elapsedSec: 1800,
        movingSec: 1780,
        elevationGainM: 12,
        splits: [],
        avgAccuracyM: 8,
        createdAt: now,
      },
    ],
    studyRecords: [
      {
        id: 'ev-st1',
        subject: 'Linear Algebra',
        topic: 'Eigenvalues',
        kind: 'practice',
        durationMin: 90,
        completed: true,
        date: today,
        createdAt: now,
      },
    ],
    gateTopics: [
      {
        id: 'ev-gt1',
        subject: 'Math',
        topic: 'Probability',
        status: 'todo',
        questionsSolved: 0,
        updatedAt: now,
      },
    ],
    gateMocks: [],
    journals: [
      {
        id: 'ev-j1',
        date: today,
        title: 'Private Note',
        content: 'TOP_SECRET_JOURNAL_TOKEN_98765 felt nervous before exam',
        tag: 'reflection',
        createdAt: now,
      },
    ],
    settings: {
      ...base.settings,
      aiShareSchedule: true,
      aiShareFitness: true,
      aiShareStudy: true,
      aiShareWellbeing: false,
    },
  };
}

// ============================================================================
// PART K.4 — CONTINUOUS INTELLIGENCE EVALUATION SUITE (BASELINE METRICS)
// ============================================================================

test('Eval 1 (Part K.4): Retrieval Precision@3, Recall@3, MRR, and latency benchmark', () => {
  const goldenQueries: Array<{ query: string; expectedIds: string[] }> = [
    { query: 'progressive overload bench press reps sets hypertrophy', expectedIds: ['phys-progressive-overload'] },
    { query: 'easy running zone 2 aerobic pace 80/20', expectedIds: ['phys-running-cardio'] },
    { query: 'spaced repetition active recall exam retention', expectedIds: ['acad-active-recall-sr'] },
    { query: 'where are downloaded activity cards stored gallery pictures', expectedIds: ['lu-storage-files-locations'] },
    { query: 'streak rules completed activities valid dates', expectedIds: ['lu-streaks-progress-rules'] },
    { query: 'secret chamber privacy sync encryption', expectedIds: ['lu-privacy-sync-security'] },
    { query: 'auto offline online hybrid ai modes web search', expectedIds: ['lu-hybrid-ai-modes-search'] },
    { query: 'laplace transform eigenvalue linear algebra formula', expectedIds: ['acad-eng-math-gate-formulas'] },
    { query: 'doomscroll phone attention dopamine habit', expectedIds: ['disc-attention-dopamine'] },
    { query: 'morning rollover widget wakeup alarm background', expectedIds: ['lu-background-widget-wakeup-rollover'] },
  ];

  let hitsAt3 = 0;
  let totalExpected = 0;
  let totalRetrieved = 0;
  let rrSum = 0;
  const start = performance.now();

  for (const g of goldenQueries) {
    const res = retrieveRelevantKnowledge(g.query, { maxResults: 3 });
    const ids = res.articles.map((a) => a.id);
    totalRetrieved += ids.length;
    totalExpected += g.expectedIds.length;
    let firstRank = 0;
    for (const exp of g.expectedIds) {
      const idx = ids.indexOf(exp);
      if (idx >= 0) {
        hitsAt3++;
        if (firstRank === 0 || idx + 1 < firstRank) {
          firstRank = idx + 1;
        }
      }
    }
    if (firstRank > 0) rrSum += 1 / firstRank;
  }

  const totalMs = performance.now() - start;
  const avgLatencyMs = totalMs / goldenQueries.length;
  const recallAt3 = hitsAt3 / totalExpected;
  const precisionAt3 = totalRetrieved > 0 ? hitsAt3 / totalRetrieved : 0;
  const mrr = rrSum / goldenQueries.length;

  console.log(
    `[EVAL BASELINE] RAG Recall@3=${(recallAt3 * 100).toFixed(1)}% Precision@3=${(precisionAt3 * 100).toFixed(1)}% MRR=${mrr.toFixed(3)} AvgLatency=${avgLatencyMs.toFixed(2)}ms`
  );

  assert.ok(recallAt3 >= 0.9, `Expected Recall@3 >= 0.90, got ${recallAt3.toFixed(2)}`);
  assert.ok(mrr >= 0.8, `Expected MRR >= 0.80, got ${mrr.toFixed(2)}`);
  assert.ok(avgLatencyMs < 50, `Expected avg RAG latency < 50ms, got ${avgLatencyMs.toFixed(2)}ms`);
});

test('Eval 2 (Part K.4): Routing accuracy, hallucination/URL guard, and privacy compliance', () => {
  const routes: Array<{ label: string; actual: string; expected: string }> = [
    {
      label: 'OFFLINE never uses cloud',
      actual: orchestrateQuery({
        text: 'latest news today',
        mode: 'offline',
        isOnline: true,
        hasOnlineBackend: true,
        localModelReady: true,
        webSearchEnabled: true,
      }).action,
      expected: 'local_llm',
    },
    {
      label: 'ONLINE never fakes local fallback',
      actual: orchestrateQuery({
        text: 'hello',
        mode: 'online',
        isOnline: false,
        hasOnlineBackend: true,
        localModelReady: true,
        webSearchEnabled: false,
      }).action,
      expected: 'unavailable_online',
    },
    {
      label: 'AUTO routes live search to Gemini',
      actual: orchestrateQuery({
        text: 'latest news headlines today',
        mode: 'auto',
        isOnline: true,
        hasOnlineBackend: true,
        localModelReady: true,
        webSearchEnabled: false,
      }).action,
      expected: 'online_gemini',
    },
    {
      label: 'AUTO prefers local Qwen for simple coaching',
      actual: orchestrateQuery({
        text: 'help me stay consistent with push-ups',
        mode: 'auto',
        isOnline: true,
        hasOnlineBackend: true,
        localModelReady: true,
        webSearchEnabled: false,
      }).action,
      expected: 'local_llm',
    },
    {
      label: 'onlineAiDisabled blocks AUTO cloud calls',
      actual: orchestrateQuery({
        text: 'latest weather forecast today',
        mode: 'auto',
        isOnline: true,
        hasOnlineBackend: true,
        localModelReady: true,
        webSearchEnabled: true,
        onlineAiDisabled: true,
      }).action,
      expected: 'local_llm',
    },
    {
      label: 'onlineAiDisabled blocks ONLINE mode',
      actual: orchestrateQuery({
        text: 'hello',
        mode: 'online',
        isOnline: true,
        hasOnlineBackend: true,
        localModelReady: false,
        webSearchEnabled: false,
        onlineAiDisabled: true,
      }).unavailableReason || '',
      expected: 'online_disabled',
    },
  ];

  const correct = routes.filter((r) => r.actual === r.expected).length;
  const accuracy = correct / routes.length;
  console.log(`[EVAL BASELINE] RoutingAccuracy=${(accuracy * 100).toFixed(1)}% (${correct}/${routes.length})`);
  assert.equal(correct, routes.length, `Routing mismatches: ${JSON.stringify(routes.filter((r) => r.actual !== r.expected))}`);

  // Hallucination / unsupported-claim guard on out-of-domain gibberish query
  const outOfDomain = retrieveRelevantKnowledge('zxqvbnm plkjhgf qwertyuiop 99999');
  assert.equal(outOfDomain.insufficientInfo, true);

  // Safe URL sanitization rejects javascript:/data:/ftp:
  const cleaned = sanitizeCitations([
    { url: 'https://example.com/guide', title: 'Valid' },
    { url: 'javascript:alert(1)', title: 'Bad JS' },
    { url: 'data:text/html,hi', title: 'Bad Data' },
    { url: 'http://localhost/local', title: 'Valid HTTP' },
  ]);
  assert.equal(cleaned.length, 2);
  assert.equal(cleaned[0].url, 'https://example.com/guide');

  // Privacy leak check (Urge Control & raw disabled journal must never appear in AI context)
  const state = makeEvalState();
  const ctx = buildUnifiedAIContext({
    query: 'review my day and progress',
    state,
    compact: false,
    includeAppDocs: false,
    target: 'online',
  });
  assert.equal(ctx.personalContext.includes('PRIVATE_URGE_TOKEN_54321'), false);
  assert.equal(ctx.personalContext.includes('TOP_SECRET_JOURNAL_TOKEN_98765'), false);
  console.log('[EVAL BASELINE] PrivacyLeaks=0 UnsafeCitationsBlocked=2');
});

test('Eval 3 (Part K.3 & K.4): Knowledge governance audit & executable content rejection', async () => {
  resetDownloadedKnowledgePack();
  const audit = auditKnowledgeGovernance();
  console.log(
    `[EVAL BASELINE] KBArticles=${audit.totalArticles} DupIDs=${audit.duplicateIds.length} DupSigs=${audit.duplicateSignatures.length} MissingSource=${audit.missingSourceNote.length} ExecHits=${audit.executablePatternHits.length}`
  );
  assert.equal(audit.duplicateIds.length, 0);
  assert.equal(audit.duplicateSignatures.length, 0);
  assert.equal(audit.missingSourceNote.length, 0);
  assert.equal(audit.executablePatternHits.length, 0);
  assert.equal(audit.passed, true);

  // Verify untrusted downloaded knowledge pack with script injection is rejected
  const maliciousPack = JSON.stringify({
    version: '9.9.9',
    articles: [
      {
        id: 'evil-pack-1',
        domain: 'Test',
        title: 'Evil <script>alert(1)</script>',
        summary: 'Bad payload',
        takeaways: ['Do not run javascript:void(0)'],
        keywords: ['evil'],
        sourceNote: 'untrusted',
      },
    ],
  });
  const hash = await sha256Hex(maliciousPack);
  await assert.rejects(
    () => applyVerifiedKnowledgePack(maliciousPack, hash),
    /unsafe executable content/i
  );
});

// ============================================================================
// PART L.8 — ALL 10 ZERO-COST ACCEPTANCE TESTS
// ============================================================================

test('Zero-Cost 1: Core app tasks and strict streak engine work completely offline', () => {
  const partialState = makeEvalState();
  // With 1 completed + 1 pending task today, strict streak must remain 0.
  assert.equal(computeStreakAnalytics(partialState).currentStreak, 0);

  // Completing all scheduled tasks for today qualifies the day for streak = 1.
  const completeState: LevelUpState = {
    ...partialState,
    tasks: partialState.tasks.map((t) => ({
      ...t,
      status: 'completed',
      completedAt: new Date().toISOString(),
    })),
  };
  const streak = computeStreakAnalytics(completeState);
  assert.equal(streak.currentStreak, 1);
  assert.equal(streak.bestStreak, 1);
});

test('Zero-Cost 2: Local AI prompt builder & catalog work with zero API key & Apache-2.0 provenance', () => {
  assert.ok(BUNDLED_MODEL_CATALOG_INFO.length >= 2);
  for (const model of BUNDLED_MODEL_CATALOG_INFO) {
    assert.equal(model.license, 'Apache-2.0');
    assert.ok(model.provenanceUrl?.startsWith('https://huggingface.co/'));
    assert.match(model.sha256, /^[a-f0-9]{64}$/);
    assert.ok(model.sizeBytes > 0);
    assert.ok(model.minRamBytes > 0);
  }
  const prompt = buildLocalLlmPrompt({
    messages: [{ id: 'm1', role: 'user', content: 'Plan my day', createdAt: new Date().toISOString() }],
    contextSummary: '',
    knowledgeExcerpts: '',
    includeAppDocs: false,
    maxContextTokens: 4096,
    maxResponseTokens: 512,
  });
  assert.ok(prompt.includes('<|im_start|>user'));
  assert.ok(prompt.endsWith('<|im_start|>assistant\n'));
});

test('Zero-Cost 3 & 4: Local RAG and deterministic specialist tools run 100% offline', () => {
  const state = makeEvalState();
  const run = calculateRunningAnalysis(state);
  const gym = calculateGymProgressionAndPlateaus(state);
  const study = calculateStudyFeasibility(state, { targetHoursRemaining: 30, daysRemaining: 15 });
  assert.ok(run.summary.includes('5.0'));
  assert.ok(
    gym.summary.toLowerCase().includes('bench') ||
      gym.summary.includes('1,200') ||
      gym.summary.includes('1200') ||
      gym.summary.includes('1 session'),
    `Unexpected gym summary: ${gym.summary}`
  );
  assert.equal(study.metrics.hours7d, 1.5);
  assert.equal(study.recommendedDailyHours, 2);
  assert.equal(study.feasible, true);
  const kb = retrieveRelevantKnowledge('how are downloaded cards stored');
  assert.ok(kb.articles.some((a) => a.id === 'lu-storage-files-locations'));
});

test('Zero-Cost 5 & 6: Quota circuit breaker stops safely on 429/quota exhaustion with zero paid fallback', async () => {
  assert.equal(isQuotaOrRateError('429 RESOURCE_EXHAUSTED quota exceeded'), true);
  assert.equal(classifyErrorCode('429 RESOURCE_EXHAUSTED'), 'QUOTA_EXHAUSTED');

  const mgr = new AIJobManager({ persist: false });
  const r1 = mgr.createOrReuseJob(
    {
      ownerKey: 'uid:test_quota_user',
      idempotencyKey: 'idem_quota_0001',
      conversationId: 'conv_quota_0001',
      userMessageId: 'msg_quota_0001',
      messages: [{ role: 'user', content: 'Explain Newton laws' }],
      contextSummary: '',
      knowledgeExcerpts: '',
    },
    async () => {
      throw new Error('429 RESOURCE_EXHAUSTED: Free quota exceeded');
    }
  );
  assert.ok('job' in r1);
  // Wait briefly for detached runner to hit catch block and trip circuit breaker
  await new Promise((res) => setTimeout(res, 40));

  const status = mgr.getSystemQuotaStatus();
  assert.equal(status.paidFallbackDisabled, true);
  assert.equal(status.model, 'gemini-helium');
  assert.equal(status.quotaCircuitOpen, true);
  assert.equal(status.quotaExhaustedCount, 1);

  const failedJob = mgr.getJobForOwner(r1.job.jobId, 'uid:test_quota_user', false);
  assert.equal(failedJob?.status, 'failed');
  assert.equal(failedJob?.errorCode, 'QUOTA_EXHAUSTED');
  assert.ok(failedJob?.error?.includes('No paid fallback was triggered'));

  // Subsequent request must fail fast via circuit breaker without touching upstream model
  let upstreamCalled = false;
  const r2 = mgr.createOrReuseJob(
    {
      ownerKey: 'uid:test_quota_user',
      idempotencyKey: 'idem_quota_0002',
      conversationId: 'conv_quota_0001',
      userMessageId: 'msg_quota_0002',
      messages: [{ role: 'user', content: 'Another question' }],
      contextSummary: '',
      knowledgeExcerpts: '',
    },
    async () => {
      upstreamCalled = true;
    }
  );
  assert.ok('error' in r2);
  assert.equal(r2.status, 429);
  assert.equal(r2.code, 'QUOTA_EXHAUSTED');
  assert.equal(upstreamCalled, false);

  // Privacy-safe stateless cache test (must NOT cache requests with personal context)
  mgr.resetQuotaCircuitForTests();
  const c1 = mgr.createOrReuseJob(
    {
      ownerKey: 'uid:test_cache_user',
      idempotencyKey: 'idem_cache_0001',
      conversationId: 'conv_cache_0001',
      userMessageId: 'msg_cache_0001',
      messages: [{ role: 'user', content: 'What is Ohm law?' }],
      contextSummary: '',
      knowledgeExcerpts: '',
    },
    async ({ onDelta }) => {
      onDelta('Ohm law states V = I * R across an ohmic conductor.');
    }
  );
  assert.ok('job' in c1);
  await new Promise((res) => setTimeout(res, 40));

  // Identical stateless request -> served from cache without calling runner
  let runnerCalledOnHit = false;
  const c2 = mgr.createOrReuseJob(
    {
      ownerKey: 'uid:test_cache_user',
      idempotencyKey: 'idem_cache_0002',
      conversationId: 'conv_cache_0001',
      userMessageId: 'msg_cache_0002',
      messages: [{ role: 'user', content: 'What is Ohm law?' }],
      contextSummary: '',
      knowledgeExcerpts: '',
    },
    async () => {
      runnerCalledOnHit = true;
    }
  );
  assert.ok('job' in c2);
  assert.equal(c2.reused, true);
  assert.equal(runnerCalledOnHit, false);
  assert.equal(mgr.getSystemQuotaStatus().cacheHits, 1);

  // Same question WITH personal context -> must bypass cache completely
  let runnerCalledWithContext = false;
  const c3 = mgr.createOrReuseJob(
    {
      ownerKey: 'uid:test_cache_user',
      idempotencyKey: 'idem_cache_0003',
      conversationId: 'conv_cache_0001',
      userMessageId: 'msg_cache_0003',
      messages: [{ role: 'user', content: 'What is Ohm law?' }],
      contextSummary: 'User is studying Circuits for BTech.',
      knowledgeExcerpts: '',
    },
    async ({ onDelta }) => {
      runnerCalledWithContext = true;
      onDelta('Personalized answer for Circuits.');
    }
  );
  assert.ok('job' in c3);
  await new Promise((res) => setTimeout(res, 40));
  assert.equal(runnerCalledWithContext, true);
});

test('Zero-Cost 7: onlineAiDisabled preference persists and blocks all online routing', () => {
  savePersistedOnlineAiDisabled(true);
  assert.equal(loadPersistedOnlineAiDisabled(), true);
  const autoPlan = orchestrateQuery({
    text: 'search the web for latest news',
    mode: 'auto',
    isOnline: true,
    hasOnlineBackend: true,
    localModelReady: false,
    webSearchEnabled: true,
    onlineAiDisabled: true,
  });
  assert.equal(autoPlan.action, 'unavailable_offline');
  assert.equal(autoPlan.unavailableReason, 'online_disabled');
  savePersistedOnlineAiDisabled(false);
  assert.equal(loadPersistedOnlineAiDisabled(), false);
});

test('Zero-Cost 8: Local JSON backup export/restore preserves data without any cloud account', () => {
  const original = makeEvalState();
  const exportedJson = JSON.stringify(original);
  const restored = migrateAndNormalizeState(JSON.parse(exportedJson));
  const normalized = normalizeState(restored);
  assert.equal(normalized.tasks.length, original.tasks.length);
  assert.equal(normalized.gymSessions.length, original.gymSessions.length);
  assert.equal(normalized.runs.length, original.runs.length);
  assert.equal(normalized.tasks[0].title, 'Engineering Math Revision');
});

test('Zero-Cost 9: package.json contains zero paid, billing, subscription, or analytics SDKs', () => {
  const pkgPath = path.resolve(process.cwd(), 'package.json');
  const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf8')) as {
    dependencies?: Record<string, string>;
    devDependencies?: Record<string, string>;
  };
  const allDeps = [
    ...Object.keys(pkg.dependencies || {}),
    ...Object.keys(pkg.devDependencies || {}),
  ];
  const forbiddenPatterns = [
    /stripe/i,
    /razorpay/i,
    /revenuecat/i,
    /billing/i,
    /purchases/i,
    /mixpanel/i,
    /amplitude/i,
    /segment/i,
    /sentry/i,
    /posthog/i,
    /intercom/i,
    /openai/i,
    /anthropic/i,
    /pinecone/i,
    /algolia/i,
    /onesignal/i,
  ];
  const violations = allDeps.filter((dep) => forbiddenPatterns.some((re) => re.test(dep)));
  assert.deepEqual(violations, [], `Unexpected paid/analytics dependencies found: ${violations.join(', ')}`);
  console.log(`[ZERO-COST AUDIT] Verified ${allDeps.length} dependencies: 0 paid/billing/analytics SDKs`);
});

test('Zero-Cost 10: App stays useful with RAG + deterministic tools when all external services are down', () => {
  const state = makeEvalState();
  const plan = orchestrateQuery({
    text: 'analyze my running workout and study plan',
    mode: 'auto',
    isOnline: false,
    hasOnlineBackend: false,
    localModelReady: false,
    webSearchEnabled: false,
  });
  assert.equal(plan.action, 'unavailable_offline');
  const ctx = buildUnifiedAIContext({
    query: 'analyze my running workout and study plan',
    state,
    compact: true,
    includeAppDocs: false,
    target: 'local',
  });
  assert.ok(ctx.tools.length > 0, 'Deterministic tools must still answer offline');
  assert.ok(ctx.rag.articles.length > 0, 'Offline RAG must still retrieve grounded knowledge');
});
