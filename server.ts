import 'dotenv/config';
import express from 'express';
import path from 'path';
import fs from 'fs';
import { GoogleGenAI } from '@google/genai';
import {
  AIJobManager,
  buildLevelUpSystemInstruction,
  getClientIpKey,
  getSharedGeminiClient,
  isActiveStatus,
  optimizeChatHistory,
  resolveCallerOwnerKey,
  type ChatTurnInput,
} from './server/aiJobs';

const PORT = Number(process.env.PORT) || 3000;
const isProd = process.env.NODE_ENV === 'production';

function getGeminiClient(): GoogleGenAI | null {
  return getSharedGeminiClient();
}

const aiJobManager = new AIJobManager();

const ALLOWED_NATIVE_ORIGINS = new Set([
  'https://localhost',
  'http://localhost',
  'capacitor://localhost',
  'ionic://localhost',
]);

function isAllowedCorsOrigin(origin: string | undefined, host: string | undefined): boolean {
  if (!origin) return false;
  if (ALLOWED_NATIVE_ORIGINS.has(origin)) return true;
  if (host) {
    try {
      const parsed = new URL(origin);
      if (parsed.host === host) return true;
    } catch {
      return false;
    }
  }
  const configured = process.env.ALLOWED_APP_ORIGIN?.trim();
  if (configured && origin === configured) return true;
  return false;
}

const TASK_CATEGORIES = [
  'btech_study',
  'gate_prep',
  'reading',
  'running_jog',
  'running_sprint',
  'gym',
  'meditation',
  'health_habit',
  'family',
  'relationship',
  'social',
  'general',
] as const;

const WORKSPACE_TYPES = [
  'study',
  'gate',
  'reading',
  'running',
  'gym',
  'meditation',
  'health',
  'social',
  'general',
] as const;

async function startServer() {
  const app = express();
  app.use('/api/ai/outfit-scan', express.json({ limit: '2mb' }));
  app.use(express.json({ limit: '1mb' }));

  // Scoped CORS for Capacitor Android WebView & same-origin API requests (never wildcard on auth routes)
  app.use('/api', (req, res, next) => {
    const origin = req.headers.origin;
    if (origin && isAllowedCorsOrigin(origin, req.headers.host)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.setHeader('Vary', 'Origin');
      res.setHeader('Access-Control-Allow-Methods', 'GET,POST,OPTIONS');
      res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization,X-LevelUp-Client-Id');
    }
    if (req.method === 'OPTIONS') {
      res.status(204).end();
      return;
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      aiConfigured: !!getGeminiClient(),
      backgroundJobs: true,
      streaming: true,
      quotaStatus: aiJobManager.getSystemQuotaStatus(),
    });
  });

  app.get('/api/ai/capabilities', (_req, res) => {
    res.json({
      onlineConfigured: !!getGeminiClient(),
      model: 'gemini-helium',
      paidFallbackDisabled: true,
      googleSearchSupported: true,
      thinkingLevels: ['minimal', 'low', 'medium', 'high'],
      xhighSupported: false,
      xhighNote: 'Requires @google/genai >= 3.1.0 (installed SDK is 2.4.0).',
      authRequired:
        process.env.REQUIRE_FIREBASE_AUTH === 'true' ||
        process.env.REQUIRE_FIREBASE_AUTH_FOR_AI === 'true',
      streaming: true,
      backgroundJobs: true,
      quotaStatus: aiJobManager.getSystemQuotaStatus(),
    });
  });

  async function authenticateJobRequest(req: express.Request, res: express.Response) {
    const resolved = await resolveCallerOwnerKey({
      authorization: req.headers.authorization,
      clientId: typeof req.headers['x-levelup-client-id'] === 'string'
        ? req.headers['x-levelup-client-id']
        : undefined,
    });
    if ('error' in resolved) {
      res.status(resolved.status).json({ error: resolved.error, code: 'AUTH_REQUIRED' });
      return null;
    }
    return resolved;
  }

  async function authorizeAndCheckEndpoint(req: express.Request, res: express.Response) {
    const caller = await authenticateJobRequest(req, res);
    if (!caller) return null;
    const accessErr = aiJobManager.checkEndpointAccess(caller.ownerKey, getClientIpKey(req));
    if (accessErr) {
      res.status(accessErr.status).json({ error: accessErr.error, code: accessErr.code });
      return null;
    }
    return caller;
  }

  // Create or idempotently reuse a detached background AI generation job
  app.post('/api/ai/chat/jobs', async (req, res) => {
    const caller = await authenticateJobRequest(req, res);
    if (!caller) return;

    const rawMessages = Array.isArray(req.body?.messages) ? req.body.messages : [];
    const messages: ChatTurnInput[] = rawMessages
      .filter((m: unknown): m is { role?: string; content?: string; offline?: boolean } =>
        Boolean(m && typeof m === 'object')
      )
      .map((m: { role?: string; content?: string; offline?: boolean }) => ({
        role: m.role === 'assistant' ? 'assistant' : 'user',
        content: typeof m.content === 'string' ? m.content : '',
        offline: Boolean(m.offline),
      }));

    const contextSummary =
      typeof req.body?.contextSummary === 'string' ? req.body.contextSummary.slice(0, 6000) : '';
    const knowledgeExcerpts =
      typeof req.body?.knowledgeExcerpts === 'string' ? req.body.knowledgeExcerpts.slice(0, 4000) : '';
    const idempotencyKey =
      typeof req.body?.idempotencyKey === 'string' ? req.body.idempotencyKey.trim() : '';
    const conversationId =
      typeof req.body?.conversationId === 'string' ? req.body.conversationId.trim() : '';
    const userMessageId =
      typeof req.body?.userMessageId === 'string' ? req.body.userMessageId.trim() : '';
    const assistantMessageId =
      typeof req.body?.assistantMessageId === 'string' ? req.body.assistantMessageId.trim() : undefined;
    const retry = Boolean(req.body?.retry);
    const searchEnabled = Boolean(req.body?.searchEnabled);
    const escalatedFrom =
      typeof req.body?.escalatedFrom === 'string' ? req.body.escalatedFrom.trim().slice(0, 60) : undefined;
    const toolsUsed = Array.isArray(req.body?.toolsUsed)
      ? req.body.toolsUsed.filter((t: unknown): t is string => typeof t === 'string' && t.length <= 48).slice(0, 8)
      : undefined;
    const ipKey = getClientIpKey(req);

    const result = aiJobManager.createOrReuseJob({
      ownerKey: caller.ownerKey,
      ipKey,
      idempotencyKey,
      conversationId,
      userMessageId,
      assistantMessageId,
      messages,
      contextSummary,
      knowledgeExcerpts,
      retry,
      searchEnabled,
      escalatedFrom,
      toolsUsed,
    });

    if ('error' in result) {
      res.status(result.status).json({
        error: result.error,
        code: result.code || (result.status === 429 ? 'RATE_LIMITED' : 'INVALID_REQUEST'),
      });
      return;
    }

    res.status(result.reused ? 200 : 202).json(result);
  });

  // List active background jobs owned by caller
  app.get('/api/ai/chat/jobs', async (req, res) => {
    const caller = await authenticateJobRequest(req, res);
    if (!caller) return;

    const conversationId =
      typeof req.query.conversationId === 'string' ? req.query.conversationId.trim() : undefined;
    const jobs = aiJobManager.listActiveJobsForOwner(caller.ownerKey, conversationId);
    res.json({ jobs });
  });

  // Batch status lookup when user returns to app or reconnects
  app.post('/api/ai/chat/jobs/batch', async (req, res) => {
    const caller = await authenticateJobRequest(req, res);
    if (!caller) return;

    const jobIds = Array.isArray(req.body?.jobIds)
      ? req.body.jobIds.filter((id: unknown): id is string => typeof id === 'string')
      : [];
    const jobs = aiJobManager.getJobsBatchForOwner(jobIds, caller.ownerKey);
    res.json({ jobs });
  });

  // Fetch single job status & recoverable content
  app.get('/api/ai/chat/jobs/:jobId', async (req, res) => {
    const caller = await authenticateJobRequest(req, res);
    if (!caller) return;

    const job = aiJobManager.getJobForOwner(req.params.jobId, caller.ownerKey, true);
    if (!job) {
      res.status(404).json({ error: 'Generation job not found or expired.', code: 'JOB_NOT_FOUND' });
      return;
    }
    res.json({ job });
  });

  // Explicit user cancellation (never triggered by client disconnect/backgrounding)
  app.post('/api/ai/chat/jobs/:jobId/cancel', async (req, res) => {
    const caller = await authenticateJobRequest(req, res);
    if (!caller) return;

    const job = aiJobManager.cancelJob(req.params.jobId, caller.ownerKey);
    if (!job) {
      res.status(404).json({ error: 'Generation job not found.', code: 'JOB_NOT_FOUND' });
      return;
    }
    res.json({ job });
  });

  // Live SSE stream for a background job.
  // Disconnecting closes ONLY this response stream — server-side generation keeps running.
  app.get('/api/ai/chat/jobs/:jobId/stream', async (req, res) => {
    const caller = await authenticateJobRequest(req, res);
    if (!caller) return;

    const job = aiJobManager.getJobForOwner(req.params.jobId, caller.ownerKey, true);
    if (!job) {
      res.status(404).json({ error: 'Generation job not found or expired.', code: 'JOB_NOT_FOUND' });
      return;
    }

    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no');
    res.flushHeaders?.();

    const writeEvent = (event: string, data: unknown) => {
      if (res.writableEnded) return;
      res.write(`event: ${event}\ndata: ${JSON.stringify(data)}\n\n`);
    };

    // Always send full current snapshot immediately so reconnecting clients recover missed tokens
    writeEvent('snapshot', { job });

    if (!isActiveStatus(job.status)) {
      writeEvent('done', { job });
      res.end();
      return;
    }

    const heartbeat = setInterval(() => {
      if (!res.writableEnded) {
        res.write(': ping\n\n');
      }
    }, 15000);

    const unsubscribe = aiJobManager.subscribe(job.jobId, (payload) => {
      if (res.writableEnded) return;
      if (payload.type === 'status') {
        writeEvent('status', { job: payload.job });
      } else if (payload.type === 'delta') {
        writeEvent('delta', payload);
      } else if (payload.type === 'done') {
        writeEvent('done', { job: payload.job });
        cleanup();
        res.end();
      }
    });

    const cleanup = () => {
      clearInterval(heartbeat);
      unsubscribe();
    };

    req.on('close', cleanup);
    res.on('close', cleanup);
  });

  // Scoped aggregate performance metrics for verification/monitoring
  app.get('/api/ai/metrics', async (req, res) => {
    const caller = await authenticateJobRequest(req, res);
    if (!caller) return;
    res.json(aiJobManager.getMetricsForOwner(caller.ownerKey));
  });

  // Intelligent natural-language task classifier
  app.post('/api/ai/classify', async (req, res) => {
    if (!(await authorizeAndCheckEndpoint(req, res))) return;

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    if (!rawText || rawText.length > 400) {
      res.status(400).json({ error: 'Please enter a concise task description (1–400 characters).' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Online AI is not configured right now. You can continue using offline classification.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You classify personal development tasks for the LEVEL UP app.
Understand purpose, not just keywords:
- Personal books/novels/non-fiction (e.g. "Read Atomic Habits") -> category "reading", workspaceType "reading".
- Engineering coursework/lectures/assignments (e.g. "Study Engineering Mathematics") -> category "btech_study", workspaceType "study".
- Competitive exam preparation (e.g. "Prepare for GATE", "GATE mock test") -> category "gate_prep", workspaceType "gate".
- Easy jog / endurance distance run -> category "running_jog", workspaceType "running", runType "easy" or "endurance".
- Sprint / interval / speed workout -> category "running_sprint", workspaceType "running", runType "sprint" or "interval".
- Gym, strength, push-ups, pull-ups -> category "gym", workspaceType "gym".
- Meditation / breathing -> category "meditation", workspaceType "meditation".
- Sleep, hydration, hygiene, recovery -> category "health_habit", workspaceType "health".
- Calling/visiting/time with family (mother, father, parents, siblings) -> category "family", workspaceType "social".
- Time with girlfriend/boyfriend/partner -> category "relationship", workspaceType "social".
- Meeting friends / group social activity -> category "social", workspaceType "social".
- Other errands, hobbies, journaling, skills -> category "general", workspaceType "general".

Ask a clarificationQuestion ONLY if essential information is genuinely ambiguous or missing. Otherwise leave it as an empty string "".
Keep "reason" concise (1 short sentence).`,
        input: `Classify this activity: "${rawText}"`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              category: { type: 'string', enum: [...TASK_CATEGORIES] },
              workspaceType: { type: 'string', enum: [...WORKSPACE_TYPES] },
              confidence: { type: 'number' },
              reason: { type: 'string' },
              targetMinutes: { type: 'integer' },
              targetDistanceKm: { type: 'number' },
              runType: { type: 'string', enum: ['easy', 'endurance', 'tempo', 'interval', 'sprint', ''] },
              clarificationQuestion: { type: 'string' },
            },
            required: [
              'title',
              'category',
              'workspaceType',
              'confidence',
              'reason',
              'targetMinutes',
              'targetDistanceKm',
              'runType',
              'clarificationQuestion',
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawJson);
      res.json(parsed);
    } catch (err) {
      const handled = aiJobManager.handleUpstreamError(err, 'Classification failed.');
      console.error('AI classify error:', handled.code);
      res.status(handled.status).json({ error: handled.message, code: handled.code });
    }
  });

  // Conversational AI Companion chat (stateless history replay with privacy-scoped context)
  app.post('/api/ai/chat', async (req, res) => {
    if (!(await authorizeAndCheckEndpoint(req, res))) return;

    const messages = Array.isArray(req.body?.messages) ? req.body.messages.slice(-16) : [];
    const contextSummary =
      typeof req.body?.contextSummary === 'string' ? req.body.contextSummary.slice(0, 6000) : '';
    const knowledgeExcerpts =
      typeof req.body?.knowledgeExcerpts === 'string' ? req.body.knowledgeExcerpts.slice(0, 4000) : '';

    if (messages.length === 0) {
      res.status(400).json({ error: 'Message history cannot be empty.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Online AI is not configured. Try again once connected or browse the offline knowledge base.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    try {
      const optimized = optimizeChatHistory(
        messages.map((m: { role?: string; content?: string; offline?: boolean }) => ({
          role: m.role === 'assistant' ? 'assistant' : 'user',
          content: String(m.content || ''),
          offline: Boolean(m.offline),
        }))
      );
      const formattedInput = optimized.map((m) => ({
        type: (m.role === 'assistant' ? 'model_output' : 'user_input') as 'model_output' | 'user_input',
        content: [{ type: 'text' as const, text: m.content }],
      }));

      const systemInstruction = buildLevelUpSystemInstruction(contextSummary, knowledgeExcerpts);

      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: systemInstruction,
        input: formattedInput,
        generation_config: { thinking_level: 'minimal' },
      });

      res.json({
        reply: interaction.output_text?.trim() || 'I could not generate a response right now. Please try again.',
      });
    } catch (err) {
      const handled = aiJobManager.handleUpstreamError(err, 'AI chat failed.');
      console.error('AI chat error:', handled.code);
      res.status(handled.status).json({ error: handled.message, code: handled.code });
    }
  });

  // Cautious evidence-based Health AI strictly for Secret Chamber educational Q&A
  app.post('/api/ai/health', async (req, res) => {
    if (!(await authorizeAndCheckEndpoint(req, res))) return;

    const question = typeof req.body?.question === 'string' ? req.body.question.trim().slice(0, 1200) : '';
    const profileType = req.body?.profileType === 'female' ? 'female' : 'male';
    const contextNote = typeof req.body?.contextNote === 'string' ? req.body.contextNote.slice(0, 1500) : '';

    if (!question) {
      res.status(400).json({ error: 'Please enter a health question.' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Online Health AI is unavailable right now. Please consult a qualified clinician for personal questions.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You provide cautious, neutral, evidence-based health education inside a private personal health log (${profileType} profile).
Mandatory safety rules:
- Never diagnose medical conditions or interpret a single lab value in isolation without emphasizing units, lab reference ranges, symptoms, and medical evaluation.
- Never promote myths. Explicitly clarify when relevant that masturbation frequency is NOT a reliable measurement of testosterone, there is NO universal medically established ideal frequency, and neither abstinence nor increased frequency is a guaranteed hormone optimization method.
- For menstrual/ovulation questions, never assume regular cycles and clearly label estimates as approximate.
- Consider holistic factors: sleep, stress, recovery, nutrition, and persistent symptoms.
- Encourage consulting a qualified healthcare professional for persistent symptoms, abnormal lab results, pain, or pregnancy care.
- Keep responses calm, respectful, non-judgmental, and concise.`,
        input: contextNote ? `Optional user context (explicitly shared for this question): ${contextNote}\n\nQuestion: ${question}` : question,
        generation_config: { thinking_level: 'low' },
      });

      res.json({
        reply: interaction.output_text?.trim() || 'Unable to provide an answer right now.',
      });
    } catch (err) {
      const handled = aiJobManager.handleUpstreamError(err, 'Health AI request failed.');
      console.error('AI health error:', handled.code);
      res.status(handled.status).json({ error: handled.message, code: handled.code });
    }
  });

  // Intelligent natural-language free-form progress parser (never invents missing facts)
  app.post('/api/ai/parse-progress', async (req, res) => {
    if (!(await authorizeAndCheckEndpoint(req, res))) return;

    const rawText = typeof req.body?.text === 'string' ? req.body.text.trim() : '';
    const customCategories = Array.isArray(req.body?.existingCategories)
      ? req.body.existingCategories.filter((c: unknown): c is string => typeof c === 'string').slice(0, 30)
      : [];

    if (!rawText || rawText.length > 600) {
      res.status(400).json({ error: 'Please enter a progress description (1–600 characters).' });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Online AI is not configured right now. Offline parsing will be used.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You parse free-form personal progress entries for the LEVEL UP app.
CRITICAL RULES:
- Extract ONLY information explicitly present in the user's text. NEVER invent, estimate, or hallucinate missing numbers, units, sets, durations, dates, books, or subjects.
- If a numeric field is not explicitly mentioned, return 0.
- If a string field is not explicitly mentioned, return "".
- Categories are completely optional suggestions (e.g. "Fitness", "Running", "Gym", "Academics", "Reading", "Skill", "Hobby", "Family", "Wellbeing", "Creativity", "Personal" or any fitting short label${customCategories.length ? `; user's existing custom categories: ${customCategories.join(', ')}` : ''}). If unclear, return "".
- Set isAchievement to true only when the user describes a milestone, personal record, completion, or breakthrough.
- Keep activityName concise and faithful to the user's own wording (e.g. "Push-ups", "Engineering Mathematics", "Personal reading", "Drawing practice").
- Preserve nuance in "note" only if helpful (1 short phrase), otherwise "".`,
        input: `Parse this accomplished progress entry: "${rawText}"`,
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              activityName: { type: 'string' },
              categorySuggestion: { type: 'string' },
              quantity: { type: 'number' },
              unit: { type: 'string' },
              sets: { type: 'integer' },
              durationMin: { type: 'integer' },
              subjectOrBook: { type: 'string' },
              pages: { type: 'integer' },
              isAchievement: { type: 'boolean' },
              achievementTitle: { type: 'string' },
              confidence: { type: 'number' },
              note: { type: 'string' },
            },
            required: [
              'activityName',
              'categorySuggestion',
              'quantity',
              'unit',
              'sets',
              'durationMin',
              'subjectOrBook',
              'pages',
              'isAchievement',
              'achievementTitle',
              'confidence',
              'note',
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawJson);
      res.json(parsed);
    } catch (err) {
      const handled = aiJobManager.handleUpstreamError(err, 'Progress parsing failed.');
      console.error('AI parse-progress error:', handled.code);
      res.status(handled.status).json({ error: handled.message, code: handled.code });
    }
  });

  // Multimodal consent-gated Outfit & Style Scan (stateless, store: false)
  app.post('/api/ai/outfit-scan', async (req, res) => {
    if (!(await authorizeAndCheckEndpoint(req, res))) return;

    if (req.body?.consentConfirmed !== true) {
      res.status(400).json({
        error: 'Explicit external AI consent is required before uploading an outfit photo.',
        code: 'CONSENT_REQUIRED',
      });
      return;
    }

    const rawDataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(rawDataUrl);
    if (!match) {
      res.status(400).json({
        error: 'Please provide a valid JPEG, PNG, or WebP photo for outfit analysis.',
        code: 'INVALID_IMAGE',
      });
      return;
    }

    const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    const base64Data = match[2];
    if (base64Data.length > 950_000) {
      res.status(400).json({
        error: 'Image is too large after compression. Please use a clearer resized photo under 950KB.',
        code: 'IMAGE_TOO_LARGE',
      });
      return;
    }

    const allowedOccasions = new Set([
      'casual',
      'smart_casual',
      'formal',
      'gym_activewear',
      'streetwear',
      'everyday',
      'special_occasion',
    ]);
    const occasion =
      typeof req.body?.occasion === 'string' && allowedOccasions.has(req.body.occasion)
        ? req.body.occasion
        : 'casual';

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Online Outfit AI is not configured right now. Connect online or check server configuration.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You are a practical, constructive personal stylist analyzing a single user-submitted outfit photo for the selected occasion ("${occasion.replace('_', ' ')}").
MANDATORY GROUNDING & SAFETY RULES:
- Describe ONLY clothing, footwear, accessories, fit, layering, and colors clearly visible in the photo. NEVER invent off-screen garments, brands, or hidden footwear.
- If footwear or lower half is cropped/blurry/shadowed, state that clearly in imageQualityNote and base feedback solely on what is visible.
- NEVER rate personal attractiveness, judge body shape/weight, or infer sensitive personal attributes.
- Keep advice constructive, practical, respectful, and tailored to the "${occasion.replace('_', ' ')}" occasion.
- Give concrete, actionable tips (e.g., color balance, cuff/hem proportion, contrasting layer, cleaner shoe pairing).`,
        input: [
          {
            type: 'image',
            data: base64Data,
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: `Analyze this outfit strictly from the visible image for the occasion: "${occasion}". Fill every field of the JSON response concisely and honestly.`,
          },
        ],
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              visibleItems: { type: 'array', items: { type: 'string' } },
              colorAnalysis: { type: 'string' },
              fitAndProportions: { type: 'string' },
              layeringAndAccessories: { type: 'string' },
              whatWorksWell: { type: 'array', items: { type: 'string' } },
              improvements: { type: 'array', items: { type: 'string' } },
              alternativeIdeas: { type: 'array', items: { type: 'string' } },
              imageQualityNote: { type: 'string' },
            },
            required: [
              'visibleItems',
              'colorAnalysis',
              'fitAndProportions',
              'layeringAndAccessories',
              'whatWorksWell',
              'improvements',
              'alternativeIdeas',
              'imageQualityNote',
            ],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || '{}';
      const parsed = JSON.parse(rawJson);
      res.json(parsed);
    } catch (err) {
      const handled = aiJobManager.handleUpstreamError(err, 'Outfit AI analysis failed.');
      console.error('AI outfit-scan error:', handled.code);
      res.status(handled.status).json({ error: handled.message, code: handled.code });
    }
  });

  // Multimodal consent-gated Screenshot-to-Task extraction (stateless, store: false, never logs contents)
  app.post('/api/ai/screenshot-tasks', async (req, res) => {
    if (!(await authorizeAndCheckEndpoint(req, res))) return;

    if (req.body?.consentConfirmed !== true) {
      res.status(400).json({
        error: 'Explicit consent is required before sending a screenshot for online AI processing.',
        code: 'CONSENT_REQUIRED',
      });
      return;
    }

    const rawDataUrl = typeof req.body?.dataUrl === 'string' ? req.body.dataUrl.trim() : '';
    const match = /^data:(image\/(?:jpeg|jpg|png|webp));base64,([A-Za-z0-9+/=]+)$/.exec(rawDataUrl);
    if (!match) {
      res.status(400).json({
        error: 'Please provide a valid JPEG, PNG, or WebP screenshot.',
        code: 'INVALID_IMAGE',
      });
      return;
    }

    const mimeType = match[1] === 'image/jpg' ? 'image/jpeg' : match[1];
    const base64Data = match[2];
    if (base64Data.length > 2_000_000) {
      res.status(400).json({
        error: 'Screenshot is too large after compression. Please crop or use a smaller image.',
        code: 'IMAGE_TOO_LARGE',
      });
      return;
    }

    const refDate =
      typeof req.body?.referenceDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(req.body.referenceDate)
        ? req.body.referenceDate
        : new Date().toISOString().slice(0, 10);

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error: 'Online AI backend is not configured. Falling back to on-device OCR.',
        code: 'AI_UNAVAILABLE',
      });
      return;
    }

    try {
      const interaction = await ai.interactions.create({
        model: 'gemini-helium',
        store: false,
        system_instruction: `You extract structured LEVEL UP tasks from user screenshots (timetables, study plans, to-do lists, routines, workout plans, reading plans, running plans, assignments/exams, productivity plans).
Reference local date: ${refDate}.
STRICT ACCURACY RULES:
- NEVER fabricate missing dates, times, durations, descriptions, or priorities.
- If date is NOT visible in the screenshot, return "" for date and include "date" in uncertainFields.
- If start time is NOT visible, return "" for startTime and include "startTime" in uncertainFields.
- If duration is NOT visible (and cannot be computed from start/end times), return 0 for durationMin.
- If priority is NOT clearly indicated, return "" for priority.
- If category is uncertain, return "general" and include "category" in uncertainFields.
- Preserve the original meaning and wording concisely.
Allowed contentKind: timetable, study_plan, checklist, routine, workout, reading, running, deadline_exam, productivity_plan, general_tasks.
Allowed category: btech_study, gate_prep, reading, running_jog, running_sprint, gym, meditation, health_habit, family, relationship, social, general.
Allowed recurrence: none, daily, weekdays, weekly.
Allowed priority: "", low, medium, high.`,
        input: [
          {
            type: 'image',
            data: base64Data,
            mime_type: mimeType,
          },
          {
            type: 'text',
            text: 'Extract every clear task/event visible in this screenshot without inventing missing details. Return strict JSON.',
          },
        ],
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              contentKind: { type: 'string' },
              warnings: { type: 'array', items: { type: 'string' } },
              entries: {
                type: 'array',
                items: {
                  type: 'object',
                  properties: {
                    title: { type: 'string' },
                    description: { type: 'string' },
                    date: { type: 'string' },
                    startTime: { type: 'string' },
                    endTime: { type: 'string' },
                    durationMin: { type: 'number' },
                    recurrence: { type: 'string' },
                    category: { type: 'string' },
                    priority: { type: 'string' },
                    deadline: { type: 'string' },
                    uncertainFields: { type: 'array', items: { type: 'string' } },
                  },
                  required: ['title', 'category', 'recurrence'],
                },
              },
            },
            required: ['contentKind', 'entries'],
          },
        },
      });

      const rawJson = interaction.output_text?.trim() || '{"contentKind":"general_tasks","entries":[]}';
      const parsed = JSON.parse(rawJson);
      res.json(parsed);
    } catch (err) {
      // Never log screenshot content or extracted private task text
      const handled = aiJobManager.handleUpstreamError(
        err,
        'Online AI extraction failed. Using on-device OCR instead.'
      );
      console.error('AI screenshot-tasks request failed:', handled.code);
      res.status(handled.status).json({
        error: handled.code === 'QUOTA_EXHAUSTED' ? handled.message : 'Online AI extraction failed. Using on-device OCR instead.',
        code: handled.code,
      });
    }
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        res.sendFile(indexFile);
      } else {
        res.status(404).send('Build output not found. Run npm run build first.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`LEVEL UP server listening on http://localhost:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
