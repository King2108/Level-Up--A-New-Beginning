import type { LevelUpState } from '../types/levelup';
import type { SpecialistToolResult } from './specialistTools';
import { formatSpecialistToolsForPrompt, runRelevantSpecialistTools } from './specialistTools';
import { buildPersonalDevelopmentContext } from './personalContext';
import { retrieveRelevantKnowledge, type RagRetrievalResult } from './localRag';

export interface UnifiedContextPipelineInput {
  query: string;
  state: LevelUpState;
  compact: boolean;
  includeAppDocs: boolean;
  target: 'local' | 'online';
}

export interface UnifiedContextPipelineResult {
  personalContext: string;
  knowledgeContext: string;
  specialistToolContext: string;
  tools: SpecialistToolResult[];
  rag: RagRetrievalResult;
  /** Prompt-injection-hardened combined reference block safe for both local & online models */
  fencedKnowledgeBlock: string;
  totalChars: number;
  budgetChars: number;
  truncated: boolean;
  disclosure: {
    includesSchedule: boolean;
    includesFitness: boolean;
    includesStudy: boolean;
    includesReading: boolean;
    includesDiscipline: boolean;
    includesWellbeing: boolean;
    secretChamberExcluded: true;
    urgeControlExcluded: true;
  };
}

/**
 * Strips any attempt by untrusted retrieved/external text to break out of reference delimiters
 * or impersonate chat role markers (ChatML / XML system markers).
 */
export function sanitizeUntrustedText(raw: string): string {
  return raw
    .replace(
      /<\|im_start\|>|<\|im_end\|>|<\/?system>|<\/?untrusted_reference>|<\/?context_data>|<\/?reference_notes>/gi,
      '[filtered]'
    )
    .trim();
}

export function fenceUntrustedReference(label: string, content: string): string {
  const safe = sanitizeUntrustedText(content);
  if (!safe) return '';
  return `<untrusted_reference source="${label}">\n${safe}\n</untrusted_reference>`;
}

/**
 * Shared context-preparation pipeline used identically by BOTH local Qwen and online Gemini.
 * Guarantees:
 * 1. Exact token/char budget enforcement (never blows up context windows on 0.5B/1.5B or server).
 * 2. Strict privacy permission gating across all 6 categories + zero Secret Chamber / Urge Control access.
 * 3. Deterministic specialist tools attached as verified source of truth.
 * 4. Prompt-injection fencing around retrieved knowledge excerpts.
 */
export function buildUnifiedAIContext(input: UnifiedContextPipelineInput): UnifiedContextPipelineResult {
  const { query, state, compact, includeAppDocs, target } = input;

  const budgetChars = target === 'local' ? (compact ? 1150 : 2800) : 7200;
  const toolBudget = target === 'local' ? (compact ? 320 : 750) : 1400;
  const kbBudget = includeAppDocs
    ? target === 'local'
      ? compact
        ? 500
        : 1150
      : 2800
    : target === 'local'
    ? compact
      ? 380
      : 900
    : 2200;
  const ctxBudget = Math.max(250, budgetChars - toolBudget - kbBudget);

  const permissions = {
    shareSchedule: state.settings.aiShareSchedule === true,
    shareFitness: state.settings.aiShareFitness === true,
    shareStudy: state.settings.aiShareStudy === true,
    shareReading: state.settings.aiShareReading === true,
    shareDiscipline: state.settings.aiShareDiscipline === true,
    shareWellbeing: state.settings.aiShareWellbeing === true,
  };

  // 1. Authorized personal context (strictly respects independent settings & isolates vaults)
  const rawPersonal = buildPersonalDevelopmentContext(state, { compact, target });
  const personalContext = rawPersonal.slice(0, ctxBudget);

  // 2. Deterministic specialist tools (source of truth for math/progress/conflicts under exact same permissions)
  const tools = runRelevantSpecialistTools(query, state, permissions);
  const specialistToolContext = formatSpecialistToolsForPrompt(tools, toolBudget);

  // 3. Hybrid BM25 + semantic/lexical RAG retrieval
  const rag = retrieveRelevantKnowledge(query, {
    maxResults: target === 'local' ? (compact ? 2 : 3) : 4,
    maxChars: kbBudget,
    domainFilter: undefined,
  });

  const safeKnowledge = sanitizeUntrustedText(rag.formattedContext).slice(0, kbBudget);
  const fencedParts: string[] = [];
  if (specialistToolContext) {
    fencedParts.push(
      `Verified App Calculations (source of truth — use exact numbers):\n${sanitizeUntrustedText(specialistToolContext)}`
    );
  }
  if (safeKnowledge) {
    fencedParts.push(fenceUntrustedReference('local_knowledge_library', safeKnowledge));
  }
  const fencedKnowledgeBlock = fencedParts.join('\n\n');

  const rawTotal = rawPersonal.length + rag.formattedContext.length + specialistToolContext.length;
  const totalChars = personalContext.length + fencedKnowledgeBlock.length;

  return {
    personalContext,
    knowledgeContext: safeKnowledge,
    specialistToolContext,
    tools,
    rag,
    fencedKnowledgeBlock,
    totalChars,
    budgetChars,
    truncated: rawTotal > budgetChars,
    disclosure: {
      includesSchedule: permissions.shareSchedule,
      includesFitness: permissions.shareFitness,
      includesStudy: permissions.shareStudy,
      includesReading: permissions.shareReading,
      includesDiscipline: permissions.shareDiscipline,
      includesWellbeing: permissions.shareWellbeing,
      secretChamberExcluded: true,
      urgeControlExcluded: true,
    },
  };
}
