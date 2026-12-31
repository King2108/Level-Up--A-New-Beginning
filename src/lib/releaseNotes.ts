import bundledNotes from '../../release-notes.json';

export interface StructuredReleaseNotes {
  version?: string;
  versionCode?: number;
  date: string;
  title: string;
  summary: string;
  newFeatures: string[];
  improvements: string[];
  bugFixes: string[];
  technicalChanges?: string[];
}

const LAST_SEEN_CODE_KEY = 'lu_release_notes_last_seen_code_v1';
const LAST_SEEN_VERSION_KEY = 'lu_release_notes_last_seen_version_v1';
const CACHED_HISTORY_KEY = 'lu_release_notes_history_v1';

function localTodayYMD(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function normalizeStringList(raw: unknown): string[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .map((item) => (typeof item === 'string' ? item.trim() : ''))
    .filter((item) => item.length > 0);
}

export function normalizeStructuredNotes(raw: unknown): StructuredReleaseNotes | null {
  if (!raw || typeof raw !== 'object') return null;
  const obj = raw as Record<string, unknown>;
  const newFeatures = normalizeStringList(obj.newFeatures);
  const improvements = normalizeStringList(obj.improvements);
  const bugFixes = normalizeStringList(obj.bugFixes);
  const technicalChanges = normalizeStringList(obj.technicalChanges);
  const summary = typeof obj.summary === 'string' ? obj.summary.trim() : '';
  const title = typeof obj.title === 'string' ? obj.title.trim() : '';
  if (!summary && !title && newFeatures.length === 0 && improvements.length === 0 && bugFixes.length === 0 && technicalChanges.length === 0) {
    return null;
  }
  return {
    version: typeof obj.version === 'string' ? obj.version.trim() : undefined,
    versionCode:
      typeof obj.versionCode === 'number' && Number.isFinite(obj.versionCode)
        ? obj.versionCode
        : undefined,
    date: typeof obj.date === 'string' && obj.date.trim() ? obj.date.trim() : localTodayYMD(),
    title: title || 'LEVEL UP Update',
    summary: summary || 'Latest improvements and fixes for LEVEL UP.',
    newFeatures,
    improvements,
    bugFixes,
    technicalChanges,
  };
}

/**
 * Parses GitHub Release Markdown body (when structured JSON isn't present) into clean categories.
 * Never invents items that aren't actually present in the release text.
 */
export function parseMarkdownReleaseNotes(
  body: string,
  meta: { version?: string; versionCode?: number; date?: string }
): StructuredReleaseNotes | null {
  const clean = body.trim();
  if (!clean) return null;

  const newFeatures: string[] = [];
  const improvements: string[] = [];
  const bugFixes: string[] = [];
  const technicalChanges: string[] = [];
  const summaryLines: string[] = [];

  type Bucket = 'summary' | 'new' | 'imp' | 'fix' | 'tech';
  let bucket: Bucket = 'summary';

  for (const rawLine of clean.split(/\r?\n/)) {
    const line = rawLine.trim();
    if (!line) continue;

    if (/^#{1,4}\s*new\s*features?/i.test(line)) {
      bucket = 'new';
      continue;
    }
    if (/^#{1,4}\s*improvements?/i.test(line)) {
      bucket = 'imp';
      continue;
    }
    if (/^#{1,4}\s*bug\s*fix/i.test(line) || /^#{1,4}\s*fixes/i.test(line)) {
      bucket = 'fix';
      continue;
    }
    if (/^#{1,4}\s*technical/i.test(line)) {
      bucket = 'tech';
      continue;
    }
    if (/^#{1,4}\s+/.test(line)) {
      continue;
    }

    const bullet = line.replace(/^[-*•]\s+/, '').trim();
    if (bucket === 'new') newFeatures.push(bullet);
    else if (bucket === 'imp') improvements.push(bullet);
    else if (bucket === 'fix') bugFixes.push(bullet);
    else if (bucket === 'tech') technicalChanges.push(bullet);
    else if (summaryLines.length < 2) summaryLines.push(bullet);
  }

  // Filter out generic boilerplate auto-generated commit sentence if other real items exist
  const filteredSummary = summaryLines
    .filter((s) => !/^installable android apk built automatically/i.test(s))
    .filter((s) => !/^your installed app checks/i.test(s))
    .join(' ')
    .trim();

  return normalizeStructuredNotes({
    version: meta.version,
    versionCode: meta.versionCode,
    date: meta.date ? meta.date.slice(0, 10) : localTodayYMD(),
    title: meta.version ? `LEVEL UP v${meta.version}` : 'LEVEL UP Update',
    summary: filteredSummary || 'Latest updates and fixes for LEVEL UP.',
    newFeatures,
    improvements,
    bugFixes,
    technicalChanges,
  });
}

export function getBundledCurrentReleaseNotes(version: string, versionCode: number): StructuredReleaseNotes {
  const cur = normalizeStructuredNotes((bundledNotes as Record<string, unknown>).current);
  if (cur) {
    return {
      ...cur,
      version,
      versionCode,
    };
  }
  return {
    version,
    versionCode,
    date: localTodayYMD(),
    title: `LEVEL UP v${version}`,
    summary: 'Includes the latest refinements and reliability updates.',
    newFeatures: [],
    improvements: [],
    bugFixes: [],
    technicalChanges: [],
  };
}

export function getBundledReleaseHistory(): StructuredReleaseNotes[] {
  const hist = (bundledNotes as Record<string, unknown>).history;
  if (!Array.isArray(hist)) return [];
  return hist
    .map(normalizeStructuredNotes)
    .filter((item): item is StructuredReleaseNotes => item !== null);
}

export function mergeReleaseHistory(
  current: StructuredReleaseNotes | null,
  extra: StructuredReleaseNotes[]
): StructuredReleaseNotes[] {
  let cached: StructuredReleaseNotes[] = [];
  try {
    const raw = localStorage.getItem(CACHED_HISTORY_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        cached = parsed
          .map(normalizeStructuredNotes)
          .filter((x): x is StructuredReleaseNotes => x !== null);
      }
    }
  } catch {
    // Ignore storage read errors
  }

  const map = new Map<string, StructuredReleaseNotes>();
  const add = (entry: StructuredReleaseNotes | null) => {
    if (!entry) return;
    const key =
      typeof entry.versionCode === 'number' && entry.versionCode > 0
        ? `code:${entry.versionCode}`
        : `ver:${entry.version || entry.date}`;
    if (!map.has(key)) {
      map.set(key, entry);
    }
  };

  add(current);
  for (const item of extra) add(item);
  for (const item of cached) add(item);
  for (const item of getBundledReleaseHistory()) add(item);

  return Array.from(map.values()).sort((a, b) => {
    const ac = a.versionCode || 0;
    const bc = b.versionCode || 0;
    if (ac !== bc) return bc - ac;
    return (b.date || '').localeCompare(a.date || '');
  });
}

export function persistReleaseHistory(entries: StructuredReleaseNotes[]): void {
  try {
    const trimmed = entries.slice(0, 20);
    localStorage.setItem(CACHED_HISTORY_KEY, JSON.stringify(trimmed));
  } catch {
    // Ignore storage errors
  }
}

export function getLastSeenReleaseCode(): number {
  try {
    const raw = localStorage.getItem(LAST_SEEN_CODE_KEY);
    const parsed = raw ? Number(raw) : 0;
    return Number.isFinite(parsed) && parsed > 0 ? parsed : 0;
  } catch {
    return 0;
  }
}

export function getLastSeenReleaseVersion(): string {
  try {
    return localStorage.getItem(LAST_SEEN_VERSION_KEY) || '';
  } catch {
    return '';
  }
}

export function markReleaseNotesSeen(version: string, versionCode: number): void {
  try {
    if (versionCode > 0) {
      localStorage.setItem(LAST_SEEN_CODE_KEY, String(versionCode));
    }
    if (version) {
      localStorage.setItem(LAST_SEEN_VERSION_KEY, version);
    }
  } catch {
    // Ignore storage errors
  }
}

/**
 * Returns true strictly on the first launch after a real version upgrade (never on every launch,
 * and seeds silently on brand-new installs so first-time users aren't interrupted unnecessarily).
 */
export function shouldShowPostUpdateWhatsNew(installedVersion: string, installedVersionCode: number): boolean {
  if (installedVersionCode <= 0) return false;
  const lastCode = getLastSeenReleaseCode();
  const lastVer = getLastSeenReleaseVersion();
  if (lastCode === 0 && !lastVer) {
    // Seed current version on first-ever run so future upgrades trigger cleanly
    markReleaseNotesSeen(installedVersion, installedVersionCode);
    return false;
  }
  return installedVersionCode > lastCode;
}
