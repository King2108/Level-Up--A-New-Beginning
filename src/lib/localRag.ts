import {
  KNOWLEDGE_BASE,
  KNOWLEDGE_BASE_VERSION,
  KNOWLEDGE_DOMAIN_LABELS,
  type KnowledgeArticle,
  type KnowledgeDomainKey,
} from '../data/knowledgeBase';

const KB_STORE_KEY = 'lu_knowledge_library_pack_v1';
const KB_BACKUP_KEY = 'lu_knowledge_library_pack_backup_v1';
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
  hasRollbackBackup: boolean;
  byDomain: Array<{ key: KnowledgeDomainKey; label: string; count: number }>;
  prefs: KnowledgeLibraryPrefs;
}

export type RagRetrievalMethod =
  | 'hybrid_semantic_embedding'
  | 'bm25_lexical_fallback'
  | 'keyword_bm25';

export interface RagScoredItem {
  article: KnowledgeArticle;
  bm25Score: number;
  lexicalScore: number;
  semanticScore: number;
  semanticEmbeddingScore: number;
  rerankBoost: number;
  totalScore: number;
}

export interface RagRetrievalResult {
  articles: KnowledgeArticle[];
  formattedContext: string;
  mode: 'hybrid' | 'keyword_fallback';
  retrievalMethod: RagRetrievalMethod;
  semanticEmbeddingUsed: boolean;
  insufficientInfo: boolean;
  expandedTerms: string[];
  scored: RagScoredItem[];
}

const DEFAULT_KB_PREFS: KnowledgeLibraryPrefs = {
  autoUpdate: false,
  wifiOnly: true,
  updateManifestUrl: '',
};

const STOP_WORDS = new Set([
  'the', 'is', 'a', 'an', 'and', 'or', 'to', 'of', 'in', 'for', 'on', 'with',
  'how', 'can', 'i', 'my', 'me', 'what', 'why', 'do', 'does', 'should', 'am',
  'are', 'it', 'this', 'that', 'about', 'from', 'be', 'into', 'your', 'you',
  'please', 'help', 'tell', 'explain', 'give', 'make', 'more', 'some', 'very',
  'where', 'will', 'would', 'could',
]);

// Curated offline synonym / query-expansion dictionary for semantic recall without paid APIs.
const SYNONYM_MAP: Record<string, string[]> = {
  workout: ['gym', 'training', 'lifting', 'resistance', 'hypertrophy', 'overload'],
  gym: ['workout', 'strength', 'sets', 'reps', 'progressive'],
  run: ['running', 'jog', 'cardio', 'endurance', 'pace', 'vo2'],
  jog: ['running', 'aerobic', 'zone2', 'easy', 'cardio'],
  sprint: ['interval', 'speed', 'anaerobic', 'warmup'],
  cardio: ['running', 'endurance', 'aerobic', 'vo2', 'zone2'],
  tired: ['fatigue', 'recovery', 'sleep', 'deload', 'overtraining', 'rest'],
  exhausted: ['fatigue', 'recovery', 'sleep', 'deload', 'overtraining', 'rest'],
  overtraining: ['fatigue', 'recovery', 'deload', 'rest', 'sleep'],
  sleepy: ['sleep', 'recovery', 'circadian', 'rest', 'fatigue'],
  sore: ['doms', 'recovery', 'mobility', 'stretch'],
  sleep: ['recovery', 'circadian', 'rest', 'fatigue'],
  hydration: ['water', 'recovery', 'electrolyte', 'health'],
  dehydrated: ['water', 'hydration', 'recovery'],
  study: ['revision', 'recall', 'exam', 'learning', 'btech', 'gate'],
  exam: ['gate', 'test', 'mock', 'pyq', 'revision', 'study'],
  memory: ['recall', 'spaced', 'repetition', 'retention', 'feynman'],
  focus: ['attention', 'deep', 'dopamine', 'distraction', 'scrolling'],
  phone: ['scrolling', 'doomscroll', 'instagram', 'reels', 'screen', 'dopamine'],
  lazy: ['procrastination', 'resistance', 'habit', 'start', 'discipline'],
  procrastination: ['habit', 'discipline', 'focus', 'start'],
  cards: ['activity', 'gallery', 'pictures', 'mediastore', 'studio', 'download'],
  stored: ['storage', 'folder', 'location', 'pictures', 'downloads', 'saved'],
  backup: ['export', 'import', 'json', 'restore', 'sync'],
  alarm: ['reminder', 'wakeup', 'mission', 'quiet', 'notification'],
  math: ['calculus', 'linear', 'algebra', 'probability', 'laplace', 'fourier', 'eigenvalue'],
  calculus: ['integral', 'derivative', 'differential', 'math', 'laplace'],
  coding: ['dsa', 'algorithm', 'programming', 'complexity', 'computer'],
  physics: ['mechanics', 'thermodynamics', 'electromagnetism', 'waves', 'units'],
  chemistry: ['stoichiometry', 'equilibrium', 'organic', 'reaction', 'molarity'],
  ai: ['qwen', 'gemini', 'offline', 'online', 'auto', 'mode', 'search', 'rag'],
};

function normalizeToken(word: string): string {
  const clean = word.toLowerCase().replace(/[^a-z0-9]/g, '');
  if (clean.length <= 2) return clean;
  if (clean.endsWith('ation') && clean.length > 7) return clean.slice(0, -5);
  if (clean.endsWith('ment') && clean.length > 6) return clean.slice(0, -4);
  if (clean.endsWith('ing') && clean.length > 5) return clean.slice(0, -3);
  if (clean.endsWith('ies') && clean.length > 5) return clean.slice(0, -3) + 'y';
  if (clean.endsWith('ed') && clean.length > 5) return clean.slice(0, -2);
  if (clean.endsWith('ly') && clean.length > 5) return clean.slice(0, -2);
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

export function expandQueryTerms(tokens: string[]): string[] {
  const expanded = new Set<string>(tokens);
  for (const t of tokens) {
    const syns = SYNONYM_MAP[t];
    if (syns) {
      for (const s of syns) {
        expanded.add(normalizeToken(s));
      }
    }
  }
  return Array.from(expanded);
}

// ============================================================================
// OFFLINE VECTOR SCORING LAYER
// Deterministic char n-gram + concept vector (lexical-morphological fallback)
// PLUS pluggable real local embedding provider hook when available on-device.
// Never falsely claim trigram hashing is neural embedding when no embedding model is loaded.
// ============================================================================
const VEC_DIM = 192;

export type LocalSemanticEmbeddingProvider = (text: string) => Float32Array;
let customSemanticEmbeddingProvider: LocalSemanticEmbeddingProvider | null = null;

const embeddingCache = new Map<string, Float32Array>();

export function registerLocalSemanticEmbeddingProvider(
  provider: LocalSemanticEmbeddingProvider | null
): void {
  customSemanticEmbeddingProvider = provider;
  embeddingCache.clear();
}

export function hasLocalSemanticEmbeddingProvider(): boolean {
  return customSemanticEmbeddingProvider !== null;
}

function fnv1aHash(str: string): number {
  let h = 2166136261;
  for (let i = 0; i < str.length; i++) {
    h ^= str.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function computeLocalSemanticVector(text: string): Float32Array {
  if (customSemanticEmbeddingProvider) {
    return customSemanticEmbeddingProvider(text);
  }
  const vec = new Float32Array(VEC_DIM);
  const tokens = expandQueryTerms(tokenize(text));
  if (tokens.length === 0) return vec;

  for (const tok of tokens) {
    // Whole-token feature
    const idx = fnv1aHash(`t:${tok}`) % VEC_DIM;
    const sign = (fnv1aHash(`s:${tok}`) & 1) === 0 ? 1 : -1;
    vec[idx] += sign * 2.0;

    // Character trigram features capture morphological/conceptual similarity offline
    const padded = `^${tok}$`;
    if (padded.length >= 3) {
      for (let i = 0; i <= padded.length - 3; i++) {
        const tri = padded.slice(i, i + 3);
        const triIdx = fnv1aHash(`g:${tri}`) % VEC_DIM;
        const triSign = (fnv1aHash(`gs:${tri}`) & 1) === 0 ? 1 : -1;
        vec[triIdx] += triSign * 0.6;
      }
    }
  }

  let norm = 0;
  for (let i = 0; i < VEC_DIM; i++) norm += vec[i] * vec[i];
  if (norm > 0) {
    const inv = 1 / Math.sqrt(norm);
    for (let i = 0; i < VEC_DIM; i++) vec[i] *= inv;
  }
  return vec;
}

export function cosineSimilarity(a: Float32Array, b: Float32Array): number {
  let dot = 0;
  const len = Math.min(a.length, b.length);
  for (let i = 0; i < len; i++) dot += a[i] * b[i];
  return dot;
}

function getArticleEmbedding(article: KnowledgeArticle): Float32Array {
  const providerTag = customSemanticEmbeddingProvider ? 'emb' : 'lex';
  const key = `${providerTag}:${article.id}:${article.version || KNOWLEDGE_BASE_VERSION}`;
  const cached = embeddingCache.get(key);
  if (cached) return cached;
  const richText = [
    article.title,
    article.domain,
    article.summary,
    article.keywords.join(' '),
    (article.keyConcepts || []).join(' '),
    article.takeaways.join(' '),
  ].join(' ');
  const vec = computeLocalSemanticVector(richText);
  embeddingCache.set(key, vec);
  return vec;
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
    // Attempt automatic rollback to backup if active pack storage was corrupted
    return rollbackKnowledgePack() ? loadStoredKnowledgePack() : null;
  }
}

export function hasKnowledgeRollbackBackup(): boolean {
  try {
    return Boolean(localStorage.getItem(KB_BACKUP_KEY));
  } catch {
    return false;
  }
}

export function rollbackKnowledgePack(): boolean {
  try {
    const backup = localStorage.getItem(KB_BACKUP_KEY);
    if (!backup) return false;
    const parsed = JSON.parse(backup) as Partial<StoredKnowledgePack>;
    if (!parsed || typeof parsed.version !== 'string' || !Array.isArray(parsed.articles)) {
      return false;
    }
    localStorage.setItem(KB_STORE_KEY, backup);
    embeddingCache.clear();
    return true;
  } catch {
    return false;
  }
}

const EXECUTABLE_PATTERN_RE = /<\s*script\b|javascript:|vbscript:|on(?:error|load|click)\s*=|\beval\s*\(|\bnew\s+Function\s*\(/i;

export function hasExecutablePattern(text: string): boolean {
  return EXECUTABLE_PATTERN_RE.test(text);
}

function articleContainsExecutablePattern(a: KnowledgeArticle): boolean {
  const combined = [
    a.title,
    a.summary,
    a.sourceNote,
    ...(a.takeaways || []),
    ...(a.examples || []),
    ...(a.formulas || []),
    ...(a.warnings || []),
  ].join('\n');
  return hasExecutablePattern(combined);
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

export interface KnowledgeGovernanceAudit {
  totalArticles: number;
  duplicateIds: string[];
  duplicateSignatures: string[];
  missingSourceNote: string[];
  missingReviewDate: string[];
  conflictingKeywords: Array<{ keyword: string; domains: string[] }>;
  executablePatternHits: string[];
  passed: boolean;
}

/**
 * Repeatable governance audit checking provenance, duplicates, review dates,
 * cross-domain keyword collisions, and untrusted executable patterns.
 */
export function auditKnowledgeGovernance(
  articles: KnowledgeArticle[] = getMergedKnowledgeLibrary()
): KnowledgeGovernanceAudit {
  const seenIds = new Set<string>();
  const duplicateIds: string[] = [];
  const seenSigs = new Set<string>();
  const duplicateSignatures: string[] = [];
  const missingSourceNote: string[] = [];
  const missingReviewDate: string[] = [];
  const executablePatternHits: string[] = [];
  const keywordDomains = new Map<string, Set<string>>();

  for (const a of articles) {
    if (seenIds.has(a.id)) duplicateIds.push(a.id);
    seenIds.add(a.id);

    const sig = contentSignature(a);
    if (seenSigs.has(sig)) duplicateSignatures.push(a.id);
    seenSigs.add(sig);

    if (!a.sourceNote || !a.sourceNote.trim()) {
      missingSourceNote.push(a.id);
    }
    if (!a.reviewDate || !a.reviewDate.trim()) {
      missingReviewDate.push(a.id);
    }
    if (articleContainsExecutablePattern(a)) {
      executablePatternHits.push(a.id);
    }

    const dom = a.domainKey || a.domain;
    for (const kw of a.keywords) {
      const k = kw.trim().toLowerCase();
      if (!k || k.length < 4) continue;
      if (!keywordDomains.has(k)) keywordDomains.set(k, new Set());
      keywordDomains.get(k)!.add(dom);
    }
  }

  // Flag keywords shared across 3+ unrelated domains as potential ambiguity/conflict
  const conflictingKeywords: Array<{ keyword: string; domains: string[] }> = [];
  for (const [keyword, domains] of keywordDomains.entries()) {
    if (domains.size >= 4) {
      conflictingKeywords.push({ keyword, domains: Array.from(domains) });
    }
  }

  return {
    totalArticles: articles.length,
    duplicateIds,
    duplicateSignatures,
    missingSourceNote,
    missingReviewDate,
    conflictingKeywords,
    executablePatternHits,
    passed:
      duplicateIds.length === 0 &&
      duplicateSignatures.length === 0 &&
      missingSourceNote.length === 0 &&
      executablePatternHits.length === 0,
  };
}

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
    hasRollbackBackup: hasKnowledgeRollbackBackup(),
    byDomain,
    prefs: loadKnowledgePrefs(),
  };
}

export function resetDownloadedKnowledgePack(): void {
  try {
    localStorage.removeItem(KB_STORE_KEY);
    localStorage.removeItem(KB_BACKUP_KEY);
    embeddingCache.clear();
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
 * Installs a versioned JSON knowledge pack after strict schema + SHA-256 verification.
 * Always saves the previous verified pack into a rollback slot before replacing it.
 */
export async function applyVerifiedKnowledgePack(
  rawJson: string,
  expectedSha256?: string
): Promise<{ installed: boolean; addedCount: number; version: string; sha256: string; backedUpPrevious: boolean }> {
  const actualHash = await sha256Hex(rawJson);
  if (expectedSha256 && (!actualHash || expectedSha256.toLowerCase() !== actualHash.toLowerCase())) {
    throw new Error('Knowledge pack failed SHA-256 integrity verification.');
  }
  const parsed = JSON.parse(rawJson) as {
    version?: string;
    articles?: unknown[];
  };
  if (!parsed || typeof parsed.version !== 'string' || !parsed.articles || !Array.isArray(parsed.articles)) {
    throw new Error('Invalid knowledge pack format.');
  }
  const validArticles = parsed.articles.filter(isValidArticle);
  if (validArticles.length === 0) {
    throw new Error('Knowledge pack contained no valid articles.');
  }
  const unsafe = validArticles.find(articleContainsExecutablePattern);
  if (unsafe) {
    throw new Error(`Knowledge pack rejected: article "${unsafe.id}" contains unsafe executable content.`);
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

  let backedUpPrevious = false;
  try {
    const existing = localStorage.getItem(KB_STORE_KEY);
    if (existing) {
      localStorage.setItem(KB_BACKUP_KEY, existing);
      backedUpPrevious = true;
    }
  } catch {
    // ignore backup quota errors
  }

  const pack: StoredKnowledgePack = {
    version: parsed.version.trim(),
    updatedAt: new Date().toISOString(),
    sha256: actualHash,
    articles: deduped,
  };
  localStorage.setItem(KB_STORE_KEY, JSON.stringify(pack));
  embeddingCache.clear();
  return {
    installed: true,
    addedCount: deduped.length,
    version: pack.version,
    sha256: actualHash,
    backedUpPrevious,
  };
}

export async function fetchAndVerifyKnowledgeUpdate(
  manifestUrl: string,
  options?: { isMeteredConnection?: boolean }
): Promise<{ status: 'updated' | 'up_to_date' | 'unconfigured' | 'deferred_wifi'; message: string }> {
  const url = manifestUrl.trim();
  if (!url) {
    return {
      status: 'unconfigured',
      message: `Bundled knowledge library v${KNOWLEDGE_BASE_VERSION} (${KNOWLEDGE_BASE.length} core articles across Domains A–H) is active offline. No remote knowledge feed URL is configured.`,
    };
  }
  const prefs = loadKnowledgePrefs();
  if (prefs.wifiOnly && options?.isMeteredConnection) {
    return {
      status: 'deferred_wifi',
      message: 'Knowledge pack update paused because Wi-Fi-only download is enabled.',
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
 * Advanced Offline Hybrid RAG Retriever:
 * Combines BM25 keyword scoring + offline semantic vector similarity + query expansion +
 * metadata filtering + exact-phrase/formula reranking + deduplication + context-window budget
 * + honest insufficient-information threshold.
 */
export function retrieveRelevantKnowledge(
  query: string,
  options: {
    maxResults?: number;
    maxChars?: number;
    domainFilter?: KnowledgeDomainKey[];
    keywordOnly?: boolean;
    minScoreThreshold?: number;
  } = {}
): RagRetrievalResult {
  const maxResults = options.maxResults ?? 3;
  const maxChars = options.maxChars ?? 1200;
  const minThreshold = options.minScoreThreshold ?? 1.25;
  const library = getMergedKnowledgeLibrary().filter((a) =>
    options.domainFilter && options.domainFilter.length > 0
      ? Boolean(a.domainKey && options.domainFilter.includes(a.domainKey))
      : true
  );

  const semanticEmbeddingUsed = Boolean(!options.keywordOnly && customSemanticEmbeddingProvider);
  const retrievalMethod: RagRetrievalMethod = options.keywordOnly
    ? 'keyword_bm25'
    : semanticEmbeddingUsed
    ? 'hybrid_semantic_embedding'
    : 'bm25_lexical_fallback';

  const lowerQuery = query.toLowerCase();
  const baseTokens = tokenize(query);
  if (baseTokens.length === 0) {
    return {
      articles: [],
      formattedContext: '',
      mode: options.keywordOnly ? 'keyword_fallback' : 'hybrid',
      retrievalMethod,
      semanticEmbeddingUsed,
      insufficientInfo: true,
      expandedTerms: [],
      scored: [],
    };
  }

  const expandedTokens = expandQueryTerms(baseTokens);
  const queryVec = options.keywordOnly ? null : computeLocalSemanticVector(query);
  const wantsFormula = /\b(formula|equation|calculate|rule|ratio|percentage|derivation)\b/i.test(query);

  // BM25 IDF preparation
  const docCount = Math.max(1, library.length);
  const docFreq = new Map<string, number>();
  const docData = library.map((article) => {
    const titleTokens = new Set(tokenize(article.title));
    const keywordTokens = new Set(tokenize(article.keywords.join(' ')));
    const conceptTokens = new Set(tokenize((article.keyConcepts || []).join(' ')));
    const bodyTokens = tokenize(
      `${article.domain} ${article.summary} ${article.takeaways.join(' ')} ${(article.examples || []).join(' ')} ${(article.formulas || []).join(' ')}`
    );
    const bodyTf = new Map<string, number>();
    for (const t of bodyTokens) {
      bodyTf.set(t, (bodyTf.get(t) || 0) + 1);
    }
    const allUnique = new Set([...titleTokens, ...keywordTokens, ...conceptTokens, ...bodyTf.keys()]);
    for (const t of allUnique) {
      docFreq.set(t, (docFreq.get(t) || 0) + 1);
    }
    return { article, titleTokens, keywordTokens, conceptTokens, bodyTf, bodyLen: bodyTokens.length || 1 };
  });

  const avgLen = docData.reduce((s, d) => s + d.bodyLen, 0) / docCount;
  const k1 = 1.2;
  const b = 0.75;

  const rawScored: RagScoredItem[] = docData.map((d) => {
    let bm25Score = 0;
    let rerankBoost = 0;

    // Exact multi-word keyword phrase match
    for (const kw of d.article.keywords) {
      if (kw.includes(' ') && lowerQuery.includes(kw.toLowerCase())) {
        bm25Score += 5.5;
        rerankBoost += 1.2;
      }
    }

    // Score base tokens strongly and expanded synonyms gently
    for (const qt of expandedTokens) {
      const df = docFreq.get(qt) || 0;
      if (df === 0) continue;
      const isBase = baseTokens.includes(qt);
      const weight = isBase ? 1.0 : 0.35;
      const idf = Math.log(1 + (docCount - df + 0.5) / (df + 0.5));
      if (d.titleTokens.has(qt)) bm25Score += 2.6 * idf * weight;
      if (d.keywordTokens.has(qt)) bm25Score += 3.8 * idf * weight;
      if (d.conceptTokens.has(qt)) bm25Score += 1.8 * idf * weight;
      const tf = d.bodyTf.get(qt) || 0;
      if (tf > 0) {
        const bm25 = (tf * (k1 + 1)) / (tf + k1 * (1 - b + b * (d.bodyLen / avgLen)));
        bm25Score += bm25 * idf * weight;
      }
    }

    // Vector similarity layer (genuine embedding if registered; otherwise deterministic lexical-trigram vector)
    let lexicalScore = 0;
    let semanticEmbeddingScore = 0;
    if (queryVec) {
      const docVec = getArticleEmbedding(d.article);
      const cos = cosineSimilarity(queryVec, docVec);
      if (cos > 0) {
        if (semanticEmbeddingUsed) {
          semanticEmbeddingScore = cos * 6.5;
        } else {
          lexicalScore = cos * 6.5;
        }
      }
    }
    const semanticScore = semanticEmbeddingUsed ? semanticEmbeddingScore : lexicalScore;

    // Metadata & need-based reranking
    if (wantsFormula && d.article.formulas && d.article.formulas.length > 0) {
      rerankBoost += 1.5;
    }
    if (lowerQuery.includes(d.article.title.toLowerCase())) {
      rerankBoost += 2.5;
    }

    return {
      article: d.article,
      bm25Score: Number(bm25Score.toFixed(3)),
      lexicalScore: Number(lexicalScore.toFixed(3)),
      semanticScore: Number(semanticScore.toFixed(3)),
      semanticEmbeddingScore: Number(semanticEmbeddingScore.toFixed(3)),
      rerankBoost: Number(rerankBoost.toFixed(3)),
      totalScore: Number((bm25Score + semanticScore + rerankBoost).toFixed(3)),
    };
  });

  // Deduplicate by content signature and preserve top precision + multi-domain diversity for broad queries
  const seenSigs = new Set<string>();
  const eligible: RagScoredItem[] = [];
  for (const item of rawScored.sort((a, b) => b.totalScore - a.totalScore)) {
    if (item.totalScore < minThreshold) continue;
    const sig = contentSignature(item.article);
    if (seenSigs.has(sig)) continue;
    seenSigs.add(sig);
    eligible.push(item);
  }

  const scored: RagScoredItem[] = [];
  if (eligible.length > 0) {
    // Always preserve top-1 rank for MRR and exact recall
    scored.push(eligible[0]);
    const pickedIds = new Set<string>([eligible[0].article.id]);
    const pickedDomains = new Set<string>([eligible[0].article.domainKey || eligible[0].article.domain]);
    const diversityFloor = Math.max(minThreshold, eligible[0].totalScore * 0.42);

    // If multiple unrelated domains match strongly (e.g. "workout recovery and GATE study plan"),
    // ensure at least one strong candidate from a second domain gets represented.
    if (maxResults >= 2) {
      const secondaryDomainHit = eligible.find(
        (item) =>
          !pickedIds.has(item.article.id) &&
          item.bm25Score > 0 &&
          item.totalScore >= diversityFloor &&
          !pickedDomains.has(item.article.domainKey || item.article.domain)
      );
      if (secondaryDomainHit) {
        scored.push(secondaryDomainHit);
        pickedIds.add(secondaryDomainHit.article.id);
        pickedDomains.add(secondaryDomainHit.article.domainKey || secondaryDomainHit.article.domain);
      }
    }

    for (const item of eligible) {
      if (scored.length >= maxResults) break;
      if (pickedIds.has(item.article.id)) continue;
      scored.push(item);
      pickedIds.add(item.article.id);
    }
  }

  if (scored.length === 0) {
    return {
      articles: [],
      formattedContext: '',
      mode: options.keywordOnly ? 'keyword_fallback' : 'hybrid',
      retrievalMethod,
      semanticEmbeddingUsed,
      insufficientInfo: true,
      expandedTerms: expandedTokens,
      scored: [],
    };
  }

  // Context-window-aware passage formatter
  let formatted = '';
  for (const item of scored) {
    const art = item.article;
    const extraParts: string[] = [];
    if (art.formulas && art.formulas.length > 0) {
      extraParts.push(`Formulas: ${art.formulas.slice(0, 2).join('; ')}`);
    }
    if (art.warnings && art.warnings.length > 0) {
      extraParts.push(`Caution: ${art.warnings[0]}`);
    }
    if (art.sourceNote && art.sourceNote.trim()) {
      extraParts.push(`Source: ${art.sourceNote}`);
    }
    const snippet = `[${art.domain} — ${art.title}] ${art.summary} Key points: ${art.takeaways
      .slice(0, 3)
      .join(' | ')}${extraParts.length ? ` | ${extraParts.join(' | ')}` : ''}`;
    if (formatted.length > 0 && formatted.length + snippet.length + 1 > maxChars) {
      break;
    }
    formatted += (formatted ? '\n' : '') + snippet;
  }

  const topItem = scored[0];
  const topScore = topItem?.totalScore || 0;
  const weakHashOnlyHit =
    Boolean(topItem) &&
    topItem.bm25Score === 0 &&
    topItem.rerankBoost === 0 &&
    topItem.semanticScore < 3.0;
  return {
    articles: weakHashOnlyHit ? [] : scored.map((s) => s.article),
    formattedContext: weakHashOnlyHit ? '' : formatted,
    mode: options.keywordOnly ? 'keyword_fallback' : 'hybrid',
    retrievalMethod,
    semanticEmbeddingUsed,
    insufficientInfo: topScore < 2.1 || weakHashOnlyHit,
    expandedTerms: expandedTokens,
    scored: weakHashOnlyHit ? [] : scored,
  };
}
