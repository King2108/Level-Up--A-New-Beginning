import type { AIEngineMode, AICitation, AIThinkingLevel } from '../types/levelup';
import type { LocalModelLifecycleState } from './localAi';

const ENGINE_MODE_KEY = 'levelup_ai_engine_mode_v1';
const WEB_SEARCH_KEY = 'levelup_ai_web_search_enabled_v1';
const DISABLE_ONLINE_AI_KEY = 'levelup_ai_disable_online_v1';

export type QueryComplexity = 'simple' | 'moderate' | 'complex';

export interface OrchestratorInput {
  text: string;
  mode: AIEngineMode;
  isOnline: boolean;
  hasOnlineBackend: boolean;
  localModelReady: boolean;
  localModelLoaded?: boolean;
  localLifecycleState?: LocalModelLifecycleState;
  localModelName?: string;
  webSearchEnabled: boolean;
  onlineAiDisabled?: boolean;
  onlineQuotaExhausted?: boolean;
  alreadyEscalated?: boolean;
  hasPersonalContext?: boolean;
  localRagStrong?: boolean;
  localRagInsufficient?: boolean;
  toolsMatched?: string[];
  allowPrivacyEscalation?: boolean;
}

export type OrchestrationAction =
  | 'local_llm'
  | 'online_gemini'
  | 'offline_kb'
  | 'unavailable_offline'
  | 'unavailable_online';

export interface OrchestrationPlan {
  mode: AIEngineMode;
  action: OrchestrationAction;
  reason: string;
  complexity: QueryComplexity;
  needsLiveSearch: boolean;
  useGoogleSearch: boolean;
  thinkingLevel: AIThinkingLevel;
  canEscalateToOnline: boolean;
  allowLocalFallback: boolean;
  needsModelLoad?: boolean;
  privacyNotice: string;
  unavailableReason?:
    | 'missing_local_model'
    | 'missing_online_backend'
    | 'device_offline'
    | 'online_disabled'
    | 'quota_exhausted'
    | 'both_unavailable';
}

export interface LocalQualityEvaluation {
  shouldEscalate: boolean;
  reasons: string[];
}

export const LIVE_SEARCH_PATTERNS: RegExp[] = [
  /\b(today'?s?|current|latest|breaking|live|right now|this week'?s?|yesterday'?s?)\s+(news|headlines|weather|forecast|temperature|score|scores|match|price|stock|stocks|crypto|bitcoin|exchange rate|rate|election|results|standings|release|update|version)\b/i,
  /\b(weather|forecast)\s+(in|at|for|today|tomorrow|now)\b/i,
  /\bwhat\s+is\s+the\s+(current|latest|live)\b/i,
  /\b(who\s+won|latest\s+news|current\s+events|search\s+the\s+web|look\s+up\s+online|web\s+research|online\s+research|check\s+online|recent\s+news|verify\s+online|cite\s+sources?)\b/i,
  /\b(stock\s+price|share\s+price|nifty|sensex|usd\s+to\s+inr|crypto\s+price|btc\s+price)\b/i,
  /\b(2026|2027|2028)\s+(news|winner|champion|price|release|launch|exam\s+date|cutoff|syllabus\s+change)\b/i,
];

const COMPLEX_REASONING_PATTERNS: RegExp[] = [
  /\b(prove|derive|derivation|proof|eigenvalue|eigenvalues|eigenvector|laplace|fourier|z-transform|differential\s+equation|ode|pde|integral|matrix|jacobian|taylor\s+series|bayes|markov|dynamic\s+programming|graph\s+theory|complexity\s+analysis)\b/i,
  /\b(architecture|trade[- ]?offs?|compare|comparison|critique|debug|refactor|multi[- ]step|comprehensive|detailed\s+roadmap|full\s+plan|optimize|long[- ]term\s+strategy|research|synthesiz(?:e|ing)|cross[- ]domain)\b/i,
  /\b(analyze|analyse|plateau|root\s+cause|trend|forecast|periodization|mesocycle|gate\s+mock\s+strategy)\b/i,
];

const MODERATE_REASONING_PATTERNS: RegExp[] = [
  /\b(plan|schedule|routine|timetable|workout|split|study\s+plan|revision|explain|how\s+does|why\s+does|calculate|estimate|volume|pace|formula|code|python|java|typescript|sql|algorithm)\b/i,
];

const HIGH_UNCERTAINTY_LOCAL_PATTERNS: RegExp[] = [
  /\bi\s+(don'?t|do\s+not)\s+(know|have\s+(enough|access|current|live)|recall)\b/i,
  /\bi\s+cannot\s+(answer|verify|calculate|determine|confirm|access)\b/i,
  /\bi'?m\s+(not\s+sure|unable\s+to\s+(answer|verify|confirm))\b/i,
  /\bas\s+an\s+ai\s+(language\s+)?model\b/i,
  /\bplease\s+(provide\s+more\s+context|check\s+online|consult\s+an?\s+online)\b/i,
  /\binsufficient\s+information\b/i,
];

export function loadPersistedEngineMode(): AIEngineMode {
  try {
    const raw = localStorage.getItem(ENGINE_MODE_KEY);
    if (raw === 'auto' || raw === 'offline' || raw === 'online') {
      return raw;
    }
  } catch {
    // ignore storage failures (tests/private mode)
  }
  return 'auto';
}

export function savePersistedEngineMode(mode: AIEngineMode): void {
  try {
    localStorage.setItem(ENGINE_MODE_KEY, mode);
  } catch {
    // ignore
  }
}

export function loadPersistedWebSearchEnabled(): boolean {
  try {
    return localStorage.getItem(WEB_SEARCH_KEY) === 'true';
  } catch {
    return false;
  }
}

export function savePersistedWebSearchEnabled(enabled: boolean): void {
  try {
    localStorage.setItem(WEB_SEARCH_KEY, enabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function loadPersistedOnlineAiDisabled(): boolean {
  try {
    return localStorage.getItem(DISABLE_ONLINE_AI_KEY) === 'true';
  } catch {
    return false;
  }
}

export function savePersistedOnlineAiDisabled(disabled: boolean): void {
  try {
    localStorage.setItem(DISABLE_ONLINE_AI_KEY, disabled ? 'true' : 'false');
  } catch {
    // ignore
  }
}

export function detectNeedsLiveSearch(text: string): boolean {
  const q = text.trim();
  if (!q) return false;
  return LIVE_SEARCH_PATTERNS.some((re) => re.test(q));
}

export function detectQueryComplexity(text: string): QueryComplexity {
  const q = text.trim();
  if (!q) return 'simple';
  if (q.length > 420 || COMPLEX_REASONING_PATTERNS.some((re) => re.test(q))) {
    return 'complex';
  }
  if (q.length > 140 || MODERATE_REASONING_PATTERNS.some((re) => re.test(q))) {
    return 'moderate';
  }
  return 'simple';
}

export function selectAdaptiveThinkingLevel(params: {
  text: string;
  needsLiveSearch: boolean;
  hasToolResults?: boolean;
  escalated?: boolean;
}): AIThinkingLevel {
  const complexity = detectQueryComplexity(params.text);
  if (params.escalated) {
    return complexity === 'complex' ? 'high' : 'medium';
  }
  if (complexity === 'complex') {
    return params.needsLiveSearch || params.text.length > 700 ? 'high' : 'medium';
  }
  if (complexity === 'moderate' || params.needsLiveSearch || params.hasToolResults) {
    return 'low';
  }
  return 'minimal';
}

/**
 * Core hybrid AI orchestration policy.
 * Guarantees:
 * - OFFLINE never routes to Gemini or enables web search.
 * - ONLINE never silently falls back to local inference disguised as an online answer.
 * - AUTO evaluates availability, complexity, live-search need, RAG coverage, and privacy.
 */
export function orchestrateQuery(input: OrchestratorInput): OrchestrationPlan {
  const {
    text,
    mode,
    isOnline,
    hasOnlineBackend,
    localModelReady,
    localModelLoaded = false,
    webSearchEnabled,
    onlineAiDisabled = false,
    onlineQuotaExhausted = false,
    alreadyEscalated = false,
    hasPersonalContext = false,
    localRagInsufficient = false,
    toolsMatched = [],
  } = input;

  const canUseOnline = isOnline && hasOnlineBackend && !onlineAiDisabled && !onlineQuotaExhausted;
  const complexity = detectQueryComplexity(text);
  const needsLiveSearch = detectNeedsLiveSearch(text);
  const thinkingLevel = selectAdaptiveThinkingLevel({
    text,
    needsLiveSearch,
    hasToolResults: toolsMatched.length > 0,
  });

  // 1. Strict OFFLINE mode — never transmit to cloud AI or enable web search.
  if (mode === 'offline') {
    if (localModelReady) {
      return {
        mode,
        action: 'local_llm',
        reason: localModelLoaded
          ? 'OFFLINE mode: answering privately on-device with your loaded local model.'
          : 'OFFLINE mode: initializing and answering privately on-device with your installed local model.',
        complexity,
        needsLiveSearch,
        useGoogleSearch: false,
        thinkingLevel: 'minimal',
        canEscalateToOnline: false,
        allowLocalFallback: true,
        needsModelLoad: !localModelLoaded,
        privacyNotice: 'Stays strictly on this device.',
      };
    }
    return {
      mode,
      action: 'unavailable_offline',
      reason: 'OFFLINE mode selected, but no local Qwen model is ready on this device.',
      complexity,
      needsLiveSearch,
      useGoogleSearch: false,
      thinkingLevel: 'minimal',
      canEscalateToOnline: false,
      allowLocalFallback: true,
      privacyNotice: 'Stays strictly on this device. No cloud request sent.',
      unavailableReason: 'missing_local_model',
    };
  }

  // 2. Strict ONLINE mode — never silently pretend a local reply came from Gemini.
  if (mode === 'online') {
    if (canUseOnline) {
      const useGoogleSearch = webSearchEnabled || needsLiveSearch;
      return {
        mode,
        action: 'online_gemini',
        reason: useGoogleSearch
          ? 'ONLINE mode: sending to Gemini Helium with Google Search grounding.'
          : 'ONLINE mode: sending directly to Gemini Helium.',
        complexity,
        needsLiveSearch,
        useGoogleSearch,
        thinkingLevel,
        canEscalateToOnline: false,
        allowLocalFallback: false,
        privacyNotice: hasPersonalContext
          ? 'Authorized LEVEL UP context is sent over HTTPS to Gemini.'
          : 'Message is sent over HTTPS to Gemini without personal records.',
      };
    }
    return {
      mode,
      action: 'unavailable_online',
      reason: onlineAiDisabled
        ? 'Online AI is disabled in your settings. Enable it or switch to Offline/Auto mode.'
        : onlineQuotaExhausted
        ? 'Free online Gemini quota is cooling down right now. No paid fallback was triggered — try again shortly or use Offline mode.'
        : !isOnline
        ? 'ONLINE mode selected, but your device has no internet connection.'
        : 'ONLINE mode selected, but no online AI backend URL is configured for this build.',
      complexity,
      needsLiveSearch,
      useGoogleSearch: false,
      thinkingLevel,
      canEscalateToOnline: false,
      allowLocalFallback: false,
      privacyNotice: 'No message was sent online or silently answered locally.',
      unavailableReason: onlineAiDisabled
        ? 'online_disabled'
        : onlineQuotaExhausted
        ? 'quota_exhausted'
        : !isOnline
        ? 'device_offline'
        : 'missing_online_backend',
    };
  }

  // 3. AUTO mode — intelligent hybrid routing.
  // 3a. User explicitly enabled Web Search or query clearly requires live/current web info.
  if ((webSearchEnabled || needsLiveSearch) && canUseOnline) {
    return {
      mode,
      action: 'online_gemini',
      reason: webSearchEnabled
        ? 'AUTO mode: Web Search is enabled, routing to Gemini Helium with Google Search.'
        : 'AUTO mode: live or current information detected, routing to Gemini Helium with Google Search.',
      complexity,
      needsLiveSearch,
      useGoogleSearch: true,
      thinkingLevel: selectAdaptiveThinkingLevel({
        text,
        needsLiveSearch: true,
        hasToolResults: toolsMatched.length > 0,
      }),
      canEscalateToOnline: false,
      allowLocalFallback: localModelReady,
      privacyNotice: hasPersonalContext
        ? 'Sent to Gemini Helium + Google Search with authorized context only.'
        : 'Sent to Gemini Helium + Google Search.',
    };
  }

  // 3b. Complex multi-step reasoning when local knowledge is insufficient, model is cold/unloaded, & online is ready.
  if (complexity === 'complex' && canUseOnline && (!localModelReady || localRagInsufficient || !localModelLoaded)) {
    return {
      mode,
      action: 'online_gemini',
      reason: 'AUTO mode: complex reasoning query routed to Gemini Helium for higher accuracy.',
      complexity,
      needsLiveSearch,
      useGoogleSearch: false,
      thinkingLevel,
      canEscalateToOnline: false,
      allowLocalFallback: localModelReady,
      privacyNotice: hasPersonalContext
        ? 'Sent to Gemini Helium with authorized context only.'
        : 'Sent to Gemini Helium.',
    };
  }

  // 3c. Local-first when Qwen is installed and ready.
  if (localModelReady) {
    return {
      mode,
      action: 'local_llm',
      reason: needsLiveSearch
        ? 'AUTO mode: online unavailable, answering locally with a live-info caveat.'
        : localModelLoaded
        ? 'AUTO mode: handling fast and privately on-device with your loaded local model.'
        : 'AUTO mode: handling privately on-device (initializing installed local model).',
      complexity,
      needsLiveSearch,
      useGoogleSearch: false,
      thinkingLevel,
      canEscalateToOnline: canUseOnline && !alreadyEscalated,
      allowLocalFallback: true,
      needsModelLoad: !localModelLoaded,
      privacyNotice: canUseOnline && !alreadyEscalated
        ? 'Runs locally first; may escalate to Gemini only if local output is weak.'
        : 'Runs strictly on-device.',
    };
  }

  // 3d. No local model installed -> use online Gemini if available.
  if (canUseOnline) {
    return {
      mode,
      action: 'online_gemini',
      reason: 'AUTO mode: no local model installed, using Gemini Helium.',
      complexity,
      needsLiveSearch,
      useGoogleSearch: webSearchEnabled || needsLiveSearch,
      thinkingLevel,
      canEscalateToOnline: false,
      allowLocalFallback: false,
      privacyNotice: hasPersonalContext
        ? 'Sent to Gemini Helium with authorized context only.'
        : 'Sent to Gemini Helium.',
    };
  }

  // 3e. Neither engine available — honestly identify the actual blocker.
  const unavailableReason = onlineAiDisabled
    ? 'online_disabled'
    : onlineQuotaExhausted
    ? 'quota_exhausted'
    : !isOnline
    ? 'device_offline'
    : !hasOnlineBackend && !localModelReady
    ? 'missing_online_backend'
    : 'both_unavailable';
  return {
    mode,
    action: 'unavailable_offline',
    reason: onlineAiDisabled
      ? 'Online AI is turned off in your controls and no local model is ready yet.'
      : onlineQuotaExhausted
      ? 'Free online Gemini quota is cooling down and no local model is ready yet.'
      : !hasOnlineBackend
      ? 'No online AI backend URL is configured in this build and no local model is ready yet.'
      : 'You are offline and no local AI model is ready on this device yet.',
    complexity,
    needsLiveSearch,
    useGoogleSearch: false,
    thinkingLevel: 'minimal',
    canEscalateToOnline: false,
    allowLocalFallback: false,
    privacyNotice: 'No message left this device.',
    unavailableReason,
  };
}

/**
 * Evaluates a local model response using measurable, deterministic quality signals
 * (never fake LLM confidence scores) to decide whether AUTO mode should escalate to Gemini.
 */
export function evaluateLocalAnswerQuality(params: {
  query: string;
  answer: string;
  complexity: QueryComplexity;
  needsLiveSearch: boolean;
  localRagInsufficient?: boolean;
  requiredToolNumbers?: string[];
  timedOut?: boolean;
}): LocalQualityEvaluation {
  const reasons: string[] = [];
  const trimmed = params.answer.trim();

  if (params.timedOut) {
    reasons.push('local generation timed out');
    return { shouldEscalate: true, reasons };
  }

  if (!trimmed || trimmed.length < 24) {
    reasons.push('local response was empty or too short');
  }

  if (params.needsLiveSearch) {
    reasons.push('query needs live or current information');
  }

  if (HIGH_UNCERTAINTY_LOCAL_PATTERNS.some((re) => re.test(trimmed))) {
    reasons.push('local response expressed inability or uncertainty');
  }

  if (params.complexity === 'complex' && trimmed.length < 140) {
    reasons.push('complex question received an overly brief local answer');
  }

  if (params.localRagInsufficient && params.complexity !== 'simple') {
    reasons.push('insufficient local knowledge coverage for non-trivial question');
  }

  // Detect obvious repetition loops common in small quantized models.
  const sentences = trimmed
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim().toLowerCase())
    .filter((s) => s.length >= 25);
  if (sentences.length >= 3) {
    const unique = new Set(sentences);
    if (unique.size <= Math.floor(sentences.length / 2)) {
      reasons.push('local response contained repeated sentences');
    }
  }

  // Detect abrupt unclosed code fence or trailing truncation.
  const fenceCount = (trimmed.match(/```/g) || []).length;
  if (fenceCount % 2 === 1) {
    reasons.push('local response appears truncated inside a code block');
  }

  // If deterministic specialist tool provided key numbers, verify they weren't completely dropped on a calc query.
  if (
    params.requiredToolNumbers &&
    params.requiredToolNumbers.length > 0 &&
    /\b(how many|how much|calculate|total|average|pace|ratio|volume|hours|conflicts?)\b/i.test(params.query)
  ) {
    const matchedAny = params.requiredToolNumbers.some((n) => n && trimmed.includes(n));
    if (!matchedAny) {
      reasons.push('local response omitted required calculated tool values');
    }
  }

  return {
    shouldEscalate: reasons.length > 0,
    reasons,
  };
}

/**
 * Produces an honest, unambiguous badge identifying the exact engine that generated a message.
 * Examples:
 * - "OFFLINE · Qwen2.5 1.5B"
 * - "ONLINE · Gemini Helium"
 * - "ONLINE · Gemini Helium · Google Search"
 * - "AUTO · Local Qwen"
 * - "AUTO · Escalated to Gemini"
 * - "OFFLINE · Knowledge Library"
 */
export function formatEngineBadge(params: {
  source?: 'local_llm' | 'online_server' | 'offline_kb';
  engineMode?: AIEngineMode;
  modelName?: string;
  escalatedFrom?: string;
  searchUsed?: boolean;
}): string {
  const mode: AIEngineMode = params.engineMode || (params.source === 'online_server' ? 'online' : 'offline');
  const shortModel = simplifyModelName(params.modelName, params.source);

  if (params.source === 'offline_kb') {
    return `${mode === 'auto' ? 'AUTO' : 'OFFLINE'} · Knowledge Library`;
  }

  if (params.source === 'local_llm') {
    if (mode === 'auto') {
      return shortModel ? `AUTO · Local ${shortModel.split(' ')[0]}` : 'AUTO · Local Qwen';
    }
    return `OFFLINE · ${shortModel || 'Local Model'}`;
  }

  if (params.source === 'online_server') {
    const searchSuffix = params.searchUsed ? ' · Google Search' : '';
    if (params.escalatedFrom) {
      return `AUTO · Escalated to Gemini${searchSuffix}`;
    }
    const baseModel = shortModel || 'Gemini Helium';
    const prefix = mode === 'auto' ? 'AUTO' : 'ONLINE';
    return `${prefix} · ${baseModel}${searchSuffix}`;
  }

  return 'LEVEL UP AI';
}

function simplifyModelName(modelName?: string, source?: 'local_llm' | 'online_server' | 'offline_kb'): string {
  if (!modelName) {
    if (source === 'online_server') return 'Gemini Helium';
    if (source === 'local_llm') return 'Qwen2.5';
    return '';
  }
  const lower = modelName.toLowerCase();
  if (lower === 'gemini-helium' || lower.includes('helium')) return 'Gemini Helium';
  if (lower.includes('qwen2.5-1.5b') || lower.includes('1.5b')) return 'Qwen2.5 1.5B';
  if (lower.includes('qwen2.5-0.5b') || lower.includes('0.5b')) return 'Qwen2.5 0.5B';
  return modelName.slice(0, 28);
}

/** Validates external citation links so only safe https:// or http:// links are rendered. */
export function sanitizeCitations(raw: unknown): AICitation[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const out: AICitation[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const url = typeof (item as { url?: unknown }).url === 'string'
      ? (item as { url: string }).url.trim()
      : '';
    if (!url || seen.has(url)) continue;
    try {
      const parsed = new URL(url);
      if (parsed.protocol !== 'https:' && parsed.protocol !== 'http:') continue;
      const titleRaw = typeof (item as { title?: unknown }).title === 'string'
        ? (item as { title: string }).title.trim()
        : '';
      seen.add(url);
      out.push({
        url: parsed.toString(),
        title: titleRaw ? titleRaw.slice(0, 120) : parsed.hostname.replace(/^www\./, ''),
      });
    } catch {
      continue;
    }
    if (out.length >= 8) break;
  }
  return out;
}
