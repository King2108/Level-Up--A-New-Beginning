import type { PersonalMemoryCategory, PersonalMemoryEntry } from '../types/levelup';
import { sanitizeUntrustedText } from './intelligenceVerify';
import { toLocalDateKey } from './streak';

function localTodayKey(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(now.getDate()).padStart(2, '0')}`;
}

const VALID_CATEGORIES = new Set<PersonalMemoryCategory>([
  'correction',
  'long_term_goal',
  'preference',
  'constraint',
  'temporary',
]);

const CATEGORY_PRIORITY: Record<PersonalMemoryCategory, number> = {
  correction: 0,
  constraint: 1,
  long_term_goal: 2,
  preference: 3,
  temporary: 4,
};

const CATEGORY_LABEL: Record<PersonalMemoryCategory, string> = {
  correction: 'CORRECTION',
  constraint: 'USER-PROVIDED constraint',
  long_term_goal: 'USER-PROVIDED goal',
  preference: 'USER-PROVIDED preference',
  temporary: 'USER-PROVIDED temporary note',
};

const MAX_MEMORY_ENTRIES = 60;
const MAX_CONTENT_LEN = 220;

/**
 * Sanitizes, validates, deduplicates, and sorts personal memory entries.
 * Never accepts Secret Chamber/prompt-injection control sequences.
 */
export function normalizePersonalMemory(raw: unknown): PersonalMemoryEntry[] {
  if (!Array.isArray(raw)) return [];
  const byKey = new Map<string, PersonalMemoryEntry>();
  const nowIso = new Date().toISOString();

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Partial<PersonalMemoryEntry>;
    const content = sanitizeUntrustedText(rec.content, MAX_CONTENT_LEN);
    if (!content) continue;
    const category: PersonalMemoryCategory =
      rec.category && VALID_CATEGORIES.has(rec.category) ? rec.category : 'preference';
    const expiresAt = rec.expiresAt ? toLocalDateKey(rec.expiresAt) || undefined : undefined;
    const id = typeof rec.id === 'string' && rec.id.trim() ? rec.id.trim() : `mem_${byKey.size}`;
    const updatedAt = typeof rec.updatedAt === 'string' && rec.updatedAt ? rec.updatedAt : nowIso;
    const createdAt = typeof rec.createdAt === 'string' && rec.createdAt ? rec.createdAt : updatedAt;
    const dedupeKey = `${category}:${content.toLowerCase().replace(/\s+/g, ' ')}`;

    const existing = byKey.get(dedupeKey);
    if (!existing || updatedAt > existing.updatedAt) {
      byKey.set(dedupeKey, {
        id,
        category,
        content,
        ...(expiresAt ? { expiresAt } : {}),
        createdAt,
        updatedAt,
      });
    }
  }

  return Array.from(byKey.values())
    .sort((a, b) => {
      const pDiff = CATEGORY_PRIORITY[a.category] - CATEGORY_PRIORITY[b.category];
      if (pDiff !== 0) return pDiff;
      return b.updatedAt.localeCompare(a.updatedAt);
    })
    .slice(0, MAX_MEMORY_ENTRIES);
}

/**
 * Returns non-expired memory entries sorted so explicit user corrections come first.
 */
export function getActivePersonalMemory(
  entries: ReadonlyArray<PersonalMemoryEntry> | undefined,
  todayKey = localTodayKey()
): PersonalMemoryEntry[] {
  if (!entries || entries.length === 0) return [];
  return normalizePersonalMemory(entries).filter((entry) => {
    if (entry.category === 'temporary' && entry.expiresAt && entry.expiresAt < todayKey) {
      return false;
    }
    return true;
  });
}

/**
 * Adds or updates a personal memory entry while avoiding duplicate text inside the same category.
 */
export function upsertPersonalMemory(
  existing: ReadonlyArray<PersonalMemoryEntry> | undefined,
  input: {
    id?: string;
    category: PersonalMemoryCategory;
    content: string;
    expiresAt?: string;
  }
): PersonalMemoryEntry[] {
  const cleanContent = sanitizeUntrustedText(input.content, MAX_CONTENT_LEN);
  if (!cleanContent) return normalizePersonalMemory(existing);
  const nowIso = new Date().toISOString();
  const nextItem: PersonalMemoryEntry = {
    id: input.id && input.id.trim() ? input.id.trim() : `mem_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`,
    category: VALID_CATEGORIES.has(input.category) ? input.category : 'preference',
    content: cleanContent,
    ...(input.expiresAt && toLocalDateKey(input.expiresAt) ? { expiresAt: toLocalDateKey(input.expiresAt)! } : {}),
    createdAt: nowIso,
    updatedAt: nowIso,
  };
  const filtered = (existing || []).filter((e) => e.id !== nextItem.id);
  return normalizePersonalMemory([nextItem, ...filtered]);
}

/**
 * Formats active personal memory entries concisely for prompt context with explicit epistemic tags.
 */
export function formatPersonalMemoryContext(
  entries: ReadonlyArray<PersonalMemoryEntry> | undefined,
  options: { compact?: boolean; todayKey?: string } = {}
): string | null {
  const active = getActivePersonalMemory(entries, options.todayKey);
  if (active.length === 0) return null;
  const maxItems = options.compact ? 4 : 10;
  const lines = active.slice(0, maxItems).map((m) => `[${CATEGORY_LABEL[m.category]}] ${m.content}`);
  return `Personal Memory (user-controlled, prioritize corrections over older habits): ${lines.join(' | ')}`;
}
