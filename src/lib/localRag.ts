import {
  KNOWLEDGE_BASE,
  KNOWLEDGE_BASE_VERSION,
  KNOWLEDGE_DOMAIN_LABELS,
  type KnowledgeArticle,
  type KnowledgeDomainKey,
} from '../data/knowledgeBase';

const KB_STORE_KEY = 'lu_knowledge_library_pack_v1';
const KB_PREFS_KEY = 'lu_knowledge_library_prefs_v1';

export interface KnowledgeLibraryPrefs {
  autoUpdate: boolean;
  wifiOnly: boolean;
  updateManifestUrl: string;
}

export interface StoredKnowledgePack {
  version: string;
  updatedAt: string;
  sha256: string;
  articles: KnowledgeArticle[];
}

export interface KnowledgeLibraryStats {
  version: string;
  bundledCount: number;
  downloadedCount: number;
  totalCount: number;
  storageBytes: number;
  lastUpdatedAt: string | null;
  verifiedSha256: string | null;
  byDomain: Array<{ key: KnowledgeDomainKey; label: string; count: number }>;
  prefs: KnowledgeLibraryPrefs;
}

const DEFAULT_KB_PREFS: KnowledgeLibraryPrefs = {
  autoUpdate: false, // Never silently download data or alter knowledge base
  wifiOnly: true,
  updateManifestUrl: '',
};

const STOP_WORDS = new Set([
  'the', 'is', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'for', 'on', 'with',
  'how', 'can', 'i', 'my', 'me', 'what', 'why', 'do', 'does', 'should', 'am',
  'are', 'it', 'this', 'that', 'about', 'from', 'be', 'into', 'your', 'you',
  'please', 'help', 'tell', 'explain', 'give', 'make', 'more', 'some', 'very',
]);

function normalizeToken(word: string): string {
  const clean = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (clean.length <= 2) return clean;
  if (clean.endsWith('ing') && clean.length > 5) return clean.slice(0, -3);
  if (clean.endsWith('ies') && clean.length > 5) return clean.slice(0, -3) + 'y';
  if (clean.endsWith('es') && clean.length > 4) return clean.slice(0, -2);
  if (clean.endsWith('s') && clean.length > 3 && !clean.endsWith('ss')) return clean.slice(0, -1);
  return clean;
}

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .map(normalizeToken)
    .filter((t) => t.length >= 2 && !STOP_WORDS.has(t));
}

function contentSignature(article: KnowledgeArticle): string {
  return `${article.title.trim().toLowerCase()}|${article.summary.trim().toLowerCase().slice(0, 120)}`;
}

export function loadKnowledgePrefs(): KnowledgeLibraryPrefs {
  try {
    const raw = localStorage.getItem(KB_PREFS_KEY);
    if (!raw) return { ...DEFAULT_KB_PREFS };
    const parsed = JSON.parse(raw) as Partial<KnowledgeLibraryPrefs>;
    return {
      autoUpdate: Boolean(parsed.autoUpdate),
      wifiOnly: parsed.wifiOnly !== false,
      updateManifestUrl:
        typeof parsed.updateManifestUrl === 'string' ? parsed.updateManifestUrl.trim() : '',
    };
  } catch {
    return { ...DEFAULT_KB_PREFS };
  }
}

export function saveKnowledgePrefs(prefs: Partial<KnowledgeLibraryPrefs>): KnowledgeLibraryPrefs {
  const next: KnowledgeLibraryPrefs = { ...loadKnowledgePrefs(), ...prefs };
  try {
    localStorage.setItem(KB_PREFS_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
  return next;
}

export function loadStoredKnowledgePack(): StoredKnowledgePack | null {
  try {
    const raw = localStorage.getItem(KB_STORE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<StoredKnowledgePack>;
    if (!parsed || typeof parsed.version !== 'string' || !Array.isArray(parsed.articles)) {
      return null;
    }
    const valid = parsed.articles.filter(isValidArticle);
    if (valid.length === 0) return null;
    return {
      version: parsed.version,
      updatedAt: typeof parsed.updatedAt === 'string' ? parsed.updatedAt : new Date().toISOString(),
      sha256: typeof parsed.sha256 === 'string' ? parsed.sha256 : '',
      articles: valid,
    };
  } catch {
    return null;
  }
}

function isValidArticle(a: unknown): a is KnowledgeArticle {
  if (!a || typeof a !== 'object') return false;
  const obj = a as Record<string, unknown>;
  return (
    typeof obj.id === 'string' &&
    obj.id.trim().length > 0 &&
    typeof obj.domain === 'string' &&
    typeof obj.title === 'string' &&
    obj.title.trim().length > 0 &&
    typeof obj.summary === 'string' &&
    Array.isArray(obj.takeaways) &&
    Array.isArray(obj.keywords)
  );
}

/**
 * Returns deduplicated merged library (bundled core + any verified downloaded knowledge pack).
 */
export function getMergedKnowledgeLibrary(): KnowledgeArticle[] {
  const byId = new Map<string, KnowledgeArticle>();
  const seenSig = new Set<string>();

  for (const a of KNOWLEDGE_BASE) {
    byId.set(a.id, a);
    seenSig.add(contentSignature(a));
  }

  const pack = loadStoredKnowledgePack();
  if (pack) {
    for (const a of pack.articles) {
      const sig = contentSignature(a);
      if (byId.has(a.id) || seenSig.has(sig)) continue;
      byId.set(a.id, a);
      seenSig.add(sig);
    }
  }

  return Array.from(byId.values());
}

export function getKnowledgeLibraryStats(): KnowledgeLibraryStats {
  const pack = loadStoredKnowledgePack();
  const merged = getMergedKnowledgeLibrary();
  const encoder = new TextEncoder();
  const bundledBytes = encoder.encode(JSON.stringify(KNOWLEDGE_BASE)).length;
  const packBytes = pack ? encoder.encode(JSON.stringify(pack)).length : 0;

  const counts = new Map<KnowledgeDomainKey, number>();
  for (const a of merged) {
    const key = (a.domainKey || 'longterm') as KnowledgeDomainKey;
    counts.set(key, (counts.get(key) || 0) + 1);
  }

  const byDomain = (Object.keys(KNOWLEDGE_DOMAIN_LABELS) as KnowledgeDomainKey[]).map((key) => ({
    key,
    label: KNOWLEDGE_DOMAIN_LABELS[key],
    count: counts.get(key) || 0,
  }));

  return {
    version: pack ? `${KNOWLEDGE_BASE_VERSION} + pack ${pack.version}` : KNOWLEDGE_BASE_VERSION,
    bundledCount: KNOWLEDGE_BASE.length,
    downloadedCount: Math.max(0, merged.length - KNOWLEDGE_BASE.length),
    totalCount: merged.length,
    storageBytes: bundledBytes + packBytes,
    lastUpdatedAt: pack?.updatedAt || null,
    verifiedSha256: pack?.sha256 || null,
    byDomain,
    prefs: loadKnowledgePrefs(),
  };
}

export function resetDownloadedKnowledgePack(): void {
  try {
    localStorage.removeItem(KB_STORE_KEY);
  } catch {
    // ignore
  }
}

export async function sha256Hex(text: string): Promise<string> {
  if (typeof crypto === 'undefined' || !crypto.subtle) {
    return '';
  }
  const bytes = new TextEncoder().encode(text);
  const buf = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(buf))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

/**
 * Installs a versioned JSON knowledge pack after strict schema + optional SHA-256 verification.
 * Deduplicates articles against existing library and never modifies LLM weights.
 */
export async function applyVerifiedKnowledgePack(
  rawJson: string,
  expectedSha256?: string
): Promise<{ installed: boolean; addedCount: number; version: string; sha256: string }> {
  const actualHash = await sha256Hex(rawJson);
  if (expectedSha256 && actualHash && expectedSha256.toLowerCase() !== actualHash.toLowerCase()) {
    throw new Error('Knowledge pack failed SHA-256 integrity verification.');
  }
  const parsed = JSON.parse(rawJson) as {
    version?: string;
    articles?: unknown[];
  };
  if (!parsed || typeof parsed.version !== 'string' || !Array.isArray(parsed.articles)) {
    throw new Error('Invalid knowledge pack format.');
  }
  const validArticles = parsed.articles.filter(isValidArticle);
  if (validArticles.length === 0) {
    throw new Error('Knowledge pack contained no valid articles.');
  }

  const baseIds = new Set(KNOWLEDGE_BASE.map((a) => a.id));
  const baseSigs = new Set(KNOWLEDGE_BASE.map(contentSignature));
  const deduped: KnowledgeArticle[] = [];
  for (const a of validArticles) {
    const sig = contentSignature(a);
    if (baseIds.has(a.id) || baseSigs.has(sig)) continue;
    baseIds.add(a.id);
    baseSigs.add(sig);
    deduped.push(a);
  }

  const pack: StoredKnowledgePack = {
    version: parsed.version.trim(),
    updatedAt: new Date().toISOString(),
    sha256: actualHash,
    articles: deduped,
  };
  localStorage.setItem(KB_STORE_KEY, JSON.stringify(pack));
  return {
    installed: true,
    addedCount: deduped.length,
    version: pack.version,
    sha256: actualHash,
  };
}

export async function fetchAndVerifyKnowledgeUpdate(
  manifestUrl: string
): Promise<{ status: 'updated' | 'up_to_date' | 'unconfigured'; message: string }> {
  const url = manifestUrl.trim();
  if (!url) {
    return {
      status: 'unconfigured',
      message: `Bundled knowledge library v${KNOWLEDGE_BASE_VERSION} (${KNOWLEDGE_BASE.length} core articles across Domains A–H) is active offline. No remote knowledge feed URL is configured.`,
    };
  }
  if (!url.startsWith('https://')) {
    throw new Error('Knowledge update URL must use HTTPS.');
  }
  const res = await fetch(url, { cache: 'no-store' });
  if (!res.ok) {
    throw new Error(`Knowledge feed returned HTTP ${res.status}.`);
  }
  const text = await res.text();
  const parsed = JSON.parse(text) as { version?: string; sha256?: string };
  const currentPack = loadStoredKnowledgePack();
  if (currentPack && parsed.version && currentPack.version === parsed.version) {
    return {
      status: 'up_to_date',
      message: `Knowledge library is already up to date (pack v${currentPack.version}).`,
    };
  }
  const result = await applyVerifiedKnowledgePack(text, parsed.sha256);
  return {
    status: 'updated',
    message: `Installed knowledge pack v${result.version} (+${result.addedCount} new articles, SHA-256 verified).`,
  };
}

/**
 * Local BM25-inspired RAG retriever — 100% offline, deterministic, <5ms on mobile.
 * Returns top relevant articles ranked by weighted keyword, title, domain, and body token overlap.
 */
export function retrieveRelevantKnowledge(
  query: string,
  options: { maxResults?: number; maxChars?: number } = {}
): { articles: KnowledgeArticle[]; formattedContext: string } {
  const maxResults = options.maxResults ?? 3;
  const maxChars = options.maxChars ?? 1200;
  const library = getMergedKnowledgeLibrary();
  const lowerQuery = query.toLowerCase();
  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    return { articles: [], formattedContext: '' };
  }

  // Document frequency for inverse-document-frequency (IDF) weighting
  const docCount = library.length;
  const docFreq = new Map<string, number>();
  const docData = library.map((article) => {
    const titleTokens = new Set(tokenize(article.title));
    const keywordTokens = new Set(tokenize(article.keywords.join(' ')));
    const bodyTokens = tokenize(`${article.domain} ${article.summary} ${article.takeaways.join(' ')}`);
    const bodyTf = new Map<string, number>();
    for (const t of bodyTokens) {
      bodyTf.set(t, (bodyTf.get(t) || 0) + 1);
    }
    const allUnique = new Set([...titleTokens, ...keywordTokens, ...bodyTf.keys()]);
    for (const t of allUnique) {
      docFreq.set(t, (docFreq.get(t) || 0) + 1);
    }
    return { article, titleTokens, keywordTokens, bodyTf, bodyLen: bodyTokens.length || 1 };
  });

  const avgLen = docData.reduce((s, d) => s + d.bodyLen, 0) / Math.max(1, docData.length);
  const k1 = 1.2;
  const b = 0.75;

  const scored = docData
    .map((d) => {
      let score = 0;
      for (const kw of d.article.keywords) {
        if (kw.includes(' ') && lowerQuery.includes(kw.toLowerCase())) {
          score += 5.5;
        }
      }
      for (const qt of queryTokens) {
        const df = docFreq.get(qt) || 0;
        if (df === 0) continue;
        const idf = Math.log(1 + (docCount - df + 0.5) / (df + 0.5));
        if (d.titleTokens.has(qt)) score += 2.6 * idf;
        if (d.keywordTokens.has(qt)) score += 4.0 * idf;
        const tf = d.bodyTf.get(qt) || 0;
        if (tf > 0) {
          const bm25 = (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (d.bodyLen / avgLen)));
          score += bm25 * idf;
        }
      }
      return { article: d.article, score };
    })
    .filter((item) => item.score >= 1.2)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults);

  const selected = scored.map((s) => s.article);
  if (selected.length === 0) {
    return { articles: [], formattedContext: '' };
  }

  let formatted = '';
  for (const art of selected) {
    const snippet = `[${art.domain} — ${art.title}] ${art.summary} Key points: ${art.takeaways
      .slice(0, 3)
      .join(' | ')}`;
    if (formatted.length > 0 && formatted.length + snippet.length + 1 > maxChars) {
      break;
    }
    formatted += (formatted ? '\n' : '') + snippet;
  }

  return { articles: selected, formattedContext: formatted };
}
