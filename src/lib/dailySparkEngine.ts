import {
  DAILY_SPARK_BY_ID,
  DAILY_SPARK_CATALOG,
  type DailySparkEntry,
  type SparkCategory,
} from '../data/dailySparkQuotes';
import { dateKeyToDayNumber, toLocalDateKey } from './streak';

export const DAILY_SPARK_STORAGE_KEY = 'levelup_daily_spark_v2';
const MAX_HISTORY_RECORDS = 120;

export interface DailySparkHistoryItem {
  date: string; // YYYY-MM-DD local calendar day
  quoteId: string;
  category: SparkCategory;
}

export interface DailySparkPersistence {
  version: 2;
  assignedByDate: Record<string, string>;
  history: DailySparkHistoryItem[];
}

export interface StorageAdapter {
  getItem: (key: string) => string | null;
  setItem: (key: string, value: string) => void;
}

function getDefaultStorage(): StorageAdapter | null {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      return window.localStorage;
    }
  } catch {
    // Ignore storage access restrictions
  }
  return null;
}

export function createEmptyPersistence(): DailySparkPersistence {
  return {
    version: 2,
    assignedByDate: {},
    history: [],
  };
}

export function loadDailySparkPersistence(storage?: StorageAdapter | null): DailySparkPersistence {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return createEmptyPersistence();
  try {
    const raw = store.getItem(DAILY_SPARK_STORAGE_KEY);
    if (!raw) return createEmptyPersistence();
    const parsed = JSON.parse(raw) as Partial<DailySparkPersistence>;
    if (!parsed || typeof parsed !== 'object') return createEmptyPersistence();

    const assignedByDate: Record<string, string> = {};
    if (parsed.assignedByDate && typeof parsed.assignedByDate === 'object') {
      for (const [k, v] of Object.entries(parsed.assignedByDate)) {
        const cleanDate = toLocalDateKey(k);
        if (cleanDate && typeof v === 'string' && DAILY_SPARK_BY_ID[v]) {
          assignedByDate[cleanDate] = v;
        }
      }
    }

    const history: DailySparkHistoryItem[] = [];
    const seenDates = new Set<string>();
    if (Array.isArray(parsed.history)) {
      for (const item of parsed.history) {
        if (!item || typeof item !== 'object') continue;
        const cleanDate = toLocalDateKey(item.date);
        const quote = typeof item.quoteId === 'string' ? DAILY_SPARK_BY_ID[item.quoteId] : undefined;
        if (cleanDate && quote && !seenDates.has(cleanDate)) {
          seenDates.add(cleanDate);
          history.push({
            date: cleanDate,
            quoteId: quote.id,
            category: quote.category,
          });
        }
      }
    }
    history.sort((a, b) => b.date.localeCompare(a.date));

    return {
      version: 2,
      assignedByDate,
      history: history.slice(0, MAX_HISTORY_RECORDS),
    };
  } catch {
    return createEmptyPersistence();
  }
}

export function saveDailySparkPersistence(
  data: DailySparkPersistence,
  storage?: StorageAdapter | null
): void {
  const store = storage === undefined ? getDefaultStorage() : storage;
  if (!store) return;
  try {
    store.setItem(DAILY_SPARK_STORAGE_KEY, JSON.stringify(data));
  } catch {
    // Ignore quota errors gracefully; in-memory assignment still works
  }
}

/**
 * Deterministic stable hash for tie-breaking when selecting a fresh cycle quote.
 */
function deterministicOffset(dateKey: string): number {
  const dayNum = dateKeyToDayNumber(dateKey);
  return Math.abs(dayNum) % DAILY_SPARK_CATALOG.length;
}

/**
 * Picks the next non-repeating quote for `dateKey` ensuring:
 * 1. Never repeats any quote shown in the current unexhausted 30-quote cycle.
 * 2. Never shares the same emotional category as the immediately preceding displayed day.
 * 3. Deterministic for a given dateKey + prior history.
 */
function pickFreshQuoteForDate(
  dateKey: string,
  history: DailySparkHistoryItem[]
): DailySparkEntry {
  const catalogSize = DAILY_SPARK_CATALOG.length;
  const startIdx = deterministicOffset(dateKey);

  // Sort prior history newest-first strictly before today
  const prior = history
    .filter((h) => h.date < dateKey)
    .sort((a, b) => b.date.localeCompare(a.date));

  const lastCategory: SparkCategory | null = prior.length > 0 ? prior[0].category : null;

  // Determine quotes used in the current unexhausted cycle
  const cycleUsedCount = prior.length % catalogSize;
  const currentCycleIds = new Set(prior.slice(0, cycleUsedCount).map((h) => h.quoteId));

  // Also avoid the most recent 6 quotes across a cycle wrap boundary
  const recentGuardIds = new Set(prior.slice(0, Math.min(6, catalogSize - 2)).map((h) => h.quoteId));

  // Pass 1: fresh in current cycle AND different emotional category than previous day
  for (let i = 0; i < catalogSize; i++) {
    const candidate = DAILY_SPARK_CATALOG[(startIdx + i) % catalogSize];
    if (
      !currentCycleIds.has(candidate.id) &&
      !recentGuardIds.has(candidate.id) &&
      candidate.category !== lastCategory
    ) {
      return candidate;
    }
  }

  // Pass 2: fresh in current cycle AND different emotional category (relaxed recent guard)
  for (let i = 0; i < catalogSize; i++) {
    const candidate = DAILY_SPARK_CATALOG[(startIdx + i) % catalogSize];
    if (!currentCycleIds.has(candidate.id) && candidate.category !== lastCategory) {
      return candidate;
    }
  }

  // Pass 3: fresh in current cycle
  for (let i = 0; i < catalogSize; i++) {
    const candidate = DAILY_SPARK_CATALOG[(startIdx + i) % catalogSize];
    if (!currentCycleIds.has(candidate.id)) {
      return candidate;
    }
  }

  // Pass 4: absolute fallback — deterministic entry avoiding lastCategory
  for (let i = 0; i < catalogSize; i++) {
    const candidate = DAILY_SPARK_CATALOG[(startIdx + i) % catalogSize];
    if (candidate.category !== lastCategory) {
      return candidate;
    }
  }

  return DAILY_SPARK_CATALOG[startIdx];
}

export interface ResolvedDailySpark {
  dateKey: string;
  entry: DailySparkEntry;
  dayIndexInCatalog: number;
  historyCount: number;
  persistence: DailySparkPersistence;
  wasNewlyAssigned: boolean;
}

/**
 * Gets or permanently assigns today's Quote of the Day in local calendar time.
 * Re-calling on the same local date ALWAYS returns the exact same entry without
 * mutating history or shifting selection.
 */
export function resolveDailySparkForDate(
  referenceDate: Date | string = new Date(),
  storage?: StorageAdapter | null
): ResolvedDailySpark {
  const dateKey = toLocalDateKey(referenceDate) || toLocalDateKey(new Date()) || '2027-01-01';
  const current = loadDailySparkPersistence(storage);

  const existingId = current.assignedByDate[dateKey];
  if (existingId && DAILY_SPARK_BY_ID[existingId]) {
    const entry = DAILY_SPARK_BY_ID[existingId];
    return {
      dateKey,
      entry,
      dayIndexInCatalog: DAILY_SPARK_CATALOG.findIndex((q) => q.id === entry.id),
      historyCount: current.history.length,
      persistence: current,
      wasNewlyAssigned: false,
    };
  }

  const chosen = pickFreshQuoteForDate(dateKey, current.history);
  const nextAssigned: Record<string, string> = {
    ...current.assignedByDate,
    [dateKey]: chosen.id,
  };

  // Keep assignedByDate bounded to the most recent 180 dates
  const sortedDates = Object.keys(nextAssigned).sort((a, b) => b.localeCompare(a));
  const boundedAssigned: Record<string, string> = {};
  for (const d of sortedDates.slice(0, 180)) {
    boundedAssigned[d] = nextAssigned[d];
  }

  const nextHistory: DailySparkHistoryItem[] = [
    {
      date: dateKey,
      quoteId: chosen.id,
      category: chosen.category,
    },
    ...current.history.filter((h) => h.date !== dateKey),
  ]
    .sort((a, b) => b.date.localeCompare(a.date))
    .slice(0, MAX_HISTORY_RECORDS);

  const updated: DailySparkPersistence = {
    version: 2,
    assignedByDate: boundedAssigned,
    history: nextHistory,
  };

  saveDailySparkPersistence(updated, storage);

  return {
    dateKey,
    entry: chosen,
    dayIndexInCatalog: DAILY_SPARK_CATALOG.findIndex((q) => q.id === chosen.id),
    historyCount: updated.history.length,
    persistence: updated,
    wasNewlyAssigned: true,
  };
}

/**
 * Pure read-only preview helper for manual browsing (Next/Prev).
 * NEVER modifies today's designated Daily Spark assignment or history.
 */
export function getPreviewSparkEntry(todayEntryId: string, previewOffset: number): DailySparkEntry {
  const baseIdx = DAILY_SPARK_CATALOG.findIndex((q) => q.id === todayEntryId);
  const safeBase = baseIdx >= 0 ? baseIdx : 0;
  const len = DAILY_SPARK_CATALOG.length;
  const targetIdx = ((safeBase + previewOffset) % len + len) % len;
  return DAILY_SPARK_CATALOG[targetIdx];
}
