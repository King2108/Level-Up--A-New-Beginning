import assert from 'node:assert/strict';
import test from 'node:test';
import {
  DAILY_SPARK_CATALOG,
  SPARK_CATEGORY_LABELS,
  type SparkCategory,
} from '../src/data/dailySparkQuotes';
import {
  DAILY_SPARK_STORAGE_KEY,
  getPreviewSparkEntry,
  loadDailySparkPersistence,
  resolveDailySparkForDate,
  type StorageAdapter,
} from '../src/lib/dailySparkEngine';
import { addDaysToKey } from '../src/lib/streak';
import { computeProgressMetrics, createInitialState } from '../src/lib/storage';
import { SPARK_SCENE_REGISTRY } from '../src/components/spark';

function createMemoryStorage(): StorageAdapter & { dump: () => Record<string, string> } {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
    dump: () => Object.fromEntries(map.entries()),
  };
}

test('Daily Spark catalog has 30 unique quotes, 10 categories, full storyboards, and 1-to-1 dedicated animations', () => {
  assert.equal(DAILY_SPARK_CATALOG.length, 30);

  const ids = new Set<string>();
  const texts = new Set<string>();
  const sceneKeys = new Set<string>();
  const categoryCounts = new Map<SparkCategory, number>();

  for (const entry of DAILY_SPARK_CATALOG) {
    assert.ok(!ids.has(entry.id), `Duplicate id: ${entry.id}`);
    assert.ok(!texts.has(entry.text), `Duplicate text: ${entry.text}`);
    assert.ok(!sceneKeys.has(entry.sceneKey), `Duplicate sceneKey: ${entry.sceneKey}`);
    ids.add(entry.id);
    texts.add(entry.text);
    sceneKeys.add(entry.sceneKey);

    // Every sceneKey MUST have its own real dedicated animation component
    assert.equal(
      typeof SPARK_SCENE_REGISTRY[entry.sceneKey],
      'function',
      `Missing dedicated scene component for ${entry.sceneKey}`
    );

    // Complete 10-field storyboard metadata check
    assert.ok(entry.text.trim().length > 10);
    assert.ok(entry.categoryLabel.trim().length > 0);
    assert.ok(entry.dailyMood.trim().length > 0);
    assert.ok(entry.psychologicalImpact.trim().length > 10);
    assert.ok(entry.centralMessage.trim().length > 10);
    assert.ok(entry.visualMetaphor.trim().length > 15);
    assert.ok(entry.storyboard.opening.trim().length > 10);
    assert.ok(entry.storyboard.development.trim().length > 10);
    assert.ok(entry.storyboard.reveal.trim().length > 10);
    assert.ok(entry.storyboard.durationSec >= 5 && entry.storyboard.durationSec <= 10);
    assert.ok(entry.storyboard.pacing.trim().length > 5);

    // No fabricated external attributions
    assert.equal(entry.attribution, null, `Unexpected unverified attribution on ${entry.id}`);

    categoryCounts.set(entry.category, (categoryCounts.get(entry.category) || 0) + 1);
  }

  // Exact registry parity — no orphan unused scene components
  assert.equal(Object.keys(SPARK_SCENE_REGISTRY).length, DAILY_SPARK_CATALOG.length);

  // All 10 categories covered equally (3 each)
  const expectedCategories = Object.keys(SPARK_CATEGORY_LABELS) as SparkCategory[];
  assert.equal(expectedCategories.length, 10);
  for (const cat of expectedCategories) {
    assert.equal(categoryCounts.get(cat), 3, `Expected 3 quotes in category ${cat}`);
  }
});

test('Daily Spark stays locked on the same local calendar day across repeated opens and refreshes', () => {
  const store = createMemoryStorage();
  const first = resolveDailySparkForDate('2027-01-01', store);
  assert.equal(first.wasNewlyAssigned, true);
  assert.equal(first.historyCount, 1);

  const second = resolveDailySparkForDate('2027-01-01', store);
  assert.equal(second.wasNewlyAssigned, false);
  assert.equal(second.entry.id, first.entry.id);
  assert.equal(second.entry.sceneKey, first.entry.sceneKey);
  assert.equal(second.historyCount, 1);

  const raw = JSON.parse(store.dump()[DAILY_SPARK_STORAGE_KEY]);
  assert.equal(raw.history.length, 1);
  assert.equal(raw.assignedByDate['2027-01-01'], first.entry.id);
});

test('Daily Spark runs 30 consecutive days with zero quote repeats and zero consecutive duplicate categories', () => {
  const store = createMemoryStorage();
  const seenIds = new Set<string>();
  let prevCategory: SparkCategory | null = null;

  for (let i = 0; i < 30; i++) {
    const dateKey = addDaysToKey('2027-01-01', i);
    const res = resolveDailySparkForDate(dateKey, store);
    assert.ok(!seenIds.has(res.entry.id), `Quote ${res.entry.id} repeated on day ${i + 1} (${dateKey})`);
    if (prevCategory !== null) {
      assert.notEqual(
        res.entry.category,
        prevCategory,
        `Consecutive duplicate category ${prevCategory} on day ${i + 1} (${dateKey})`
      );
    }
    seenIds.add(res.entry.id);
    prevCategory = res.entry.category;
  }

  assert.equal(seenIds.size, 30);

  // Cycle wrap check (days 31–35) still avoids repeating immediately previous quotes or category
  const lastSixBeforeWrap = loadDailySparkPersistence(store)
    .history.slice(0, 6)
    .map((h) => h.quoteId);
  const day31 = resolveDailySparkForDate(addDaysToKey('2027-01-01', 30), store);
  assert.notEqual(day31.entry.category, prevCategory);
  assert.ok(!lastSixBeforeWrap.includes(day31.entry.id), 'Day 31 repeated one of the last 6 quotes');
});

test('Read-only preview browsing cycles all quotes without mutating daily assignment or history', () => {
  const store = createMemoryStorage();
  const today = resolveDailySparkForDate('2027-01-01', store);
  const snapshotBefore = store.dump()[DAILY_SPARK_STORAGE_KEY];

  const next1 = getPreviewSparkEntry(today.entry.id, 1);
  const prev1 = getPreviewSparkEntry(today.entry.id, -1);
  const wrapBack = getPreviewSparkEntry(today.entry.id, DAILY_SPARK_CATALOG.length);

  assert.notEqual(next1.id, today.entry.id);
  assert.notEqual(prev1.id, today.entry.id);
  assert.equal(wrapBack.id, today.entry.id);

  assert.equal(store.dump()[DAILY_SPARK_STORAGE_KEY], snapshotBefore);
});

test('Daily Spark works offline even when storage is unavailable', () => {
  const a = resolveDailySparkForDate('2027-02-14', null);
  const b = resolveDailySparkForDate('2027-02-14', null);
  assert.equal(a.entry.id, b.entry.id);
  assert.ok(SPARK_SCENE_REGISTRY[a.entry.sceneKey]);
});

test('Weekly Consistency distinguishes empty start, active days, rest days, and never marks future days missed', () => {
  const empty = createInitialState();
  const emptyMetrics = computeProgressMetrics(empty, new Date(2027, 0, 1, 12, 0, 0));
  assert.equal(emptyMetrics.activeWeekDays, 0);
  assert.equal(emptyMetrics.restWeekDays, 0);
  assert.equal(emptyMetrics.recordedWeekDays, 0);
  assert.equal(emptyMetrics.weekDays.filter((d) => d.isFuture).length, 0);
  assert.equal(emptyMetrics.weekDays.filter((d) => d.isToday).length, 1);

  // Add one legitimate rest/recovery note on today
  empty.habits['2027-01-01'] = {
    date: '2027-01-01',
    waterGlasses: 8,
    waterTarget: 8,
    sleepHours: 8,
    hygieneDone: [],
    recoveryNote: 'Planned active recovery walk',
  };
  const restMetrics = computeProgressMetrics(empty, new Date(2027, 0, 1, 12, 0, 0));
  assert.equal(restMetrics.restWeekDays, 1);
  const todayItem = restMetrics.weekDays.find((d) => d.isToday);
  assert.equal(todayItem?.isRestDay, true);
});
