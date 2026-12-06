import { GoogleGenAI, ThinkingLevel } from '@google/genai';
import {
  assembleAdaptivePrompt,
  buildAdaptivePlan,
  detectExplicitOverrides,
  getResponseSchemaForFormat,
  selectRenderFormat,
  validateAndNormalizeAdaptiveOutput,
} from './adaptiveEngine.ts';
import {
  buildResourceCacheKey,
  isEligibleForConceptCache,
  resourceConceptCache,
} from './conceptCache.ts';
import { dbGetConceptCache, dbSetConceptCache } from './supabaseServer.ts';
import type {
  AcademicResource,
  ConversationContextSummary,
  ExplanationDepth,
  GenerateResponse,
  ImageAnalysisSummary,
  ImageAttachmentPayload,
  KnowledgeSource,
  TeacherPreferences,
} from '../types/edvanta.ts';

export const PRIMARY_GEMINI_MODEL = 'gemini-4-hydrogen';
export const FALLBACK_GEMINI_MODEL = 'gemini-3.1-flash-lite';
export const GEMINI_MODEL = PRIMARY_GEMINI_MODEL;

const MAX_RETRY_ATTEMPTS = 3;
const DEFAULT_BASE_DELAY_MS = 600;
const MAX_RETRY_AFTER_MS = 10_000;
const DEFAULT_GEMINI_TIMEOUT_MS = 45_000;

export type MultimodalContents =
  | string
  | {
      parts: Array<{ text: string } | { inlineData: { mimeType: string; data: string } }>;
    };

export type GenerateContentExecutor = (params: {
  model: string;
  contents: MultimodalContents;
  config: {
    systemInstruction: string;
    responseMimeType: string;
    responseSchema: Record<string, unknown>;
    thinkingConfig: { thinkingLevel: ThinkingLevel };
  };
}) => Promise<{ text?: string }>;

export interface ReliabilityRuntimeOptions {
  executor?: GenerateContentExecutor;
  sleep?: (ms: number) => Promise<void>;
  baseDelayMs?: number;
  maxAttempts?: number;
  timeoutMs?: number;
  silentLogs?: boolean;
}

export class EdvantaAiError extends Error {
  statusCode: number;
  code: string;
  retryable: boolean;

  constructor(message: string, statusCode: number, code: string, retryable: boolean) {
    super(message);
    this.name = 'EdvantaAiError';
    this.statusCode = statusCode;
    this.code = code;
    this.retryable = retryable;
  }
}

export function isGeminiConfigured(): boolean {
  const key = process.env.GEMINI_API_KEY?.trim();
  return Boolean(key && key !== 'MY_GEMINI_API_KEY');
}

function getClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') {
    throw new EdvantaAiError(
      'Edvanta AI is not configured yet because GEMINI_API_KEY is missing on the server.',
      503,
      'GEMINI_NOT_CONFIGURED',
      false
    );
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function defaultSleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

interface ClassifiedError {
  status: number;
  code: string;
  retryable: boolean;
  shouldFallback: boolean;
  retryAfterMs: number | null;
  friendlyMessage: string;
}

function extractRetryAfterMs(err: unknown): number | null {
  if (!err || typeof err !== 'object') return null;
  const e = err as Record<string, unknown>;

  let rawHeader: string | number | undefined;
  const headers = e.headers as
    | Record<string, unknown>
    | { get?: (k: string) => string | null }
    | undefined;
  if (headers) {
    if (typeof (headers as { get?: (k: string) => string | null }).get === 'function') {
      rawHeader =
        (headers as { get: (k: string) => string | null }).get('retry-after') ?? undefined;
    } else {
      const hObj = headers as Record<string, unknown>;
      rawHeader = (hObj['retry-after'] ?? hObj['Retry-After']) as string | number | undefined;
    }
  }

  if (rawHeader === undefined && e.response && typeof e.response === 'object') {
    const respHeaders = (e.response as Record<string, unknown>).headers as
      | Record<string, unknown>
      | { get?: (k: string) => string | null }
      | undefined;
    if (respHeaders) {
      if (typeof (respHeaders as { get?: (k: string) => string | null }).get === 'function') {
        rawHeader =
          (respHeaders as { get: (k: string) => string | null }).get('retry-after') ?? undefined;
      } else {
        const hObj = respHeaders as Record<string, unknown>;
        rawHeader = (hObj['retry-after'] ?? hObj['Retry-After']) as
          | string
          | number
          | undefined;
      }
    }
  }

  if (rawHeader === undefined && typeof e.retryAfter === 'number') {
    rawHeader = e.retryAfter;
  }

  if (rawHeader === undefined || rawHeader === null) return null;

  if (typeof rawHeader === 'number' && Number.isFinite(rawHeader) && rawHeader >= 0) {
    return Math.min(rawHeader * 1000, MAX_RETRY_AFTER_MS);
  }

  const str = String(rawHeader).trim();
  const numericSeconds = Number(str);
  if (!Number.isNaN(numericSeconds) && numericSeconds >= 0) {
    return Math.min(numericSeconds * 1000, MAX_RETRY_AFTER_MS);
  }

  const parsedDate = Date.parse(str);
  if (!Number.isNaN(parsedDate)) {
    const delta = parsedDate - Date.now();
    return delta > 0 ? Math.min(delta, MAX_RETRY_AFTER_MS) : 0;
  }

  return null;
}

function extractStatusCode(err: unknown): number {
  if (!err || typeof err !== 'object') return 500;
  const e = err as Record<string, unknown>;
  const direct = Number(e.status ?? e.statusCode ?? e.code);
  if (Number.isInteger(direct) && direct >= 400 && direct <= 599) {
    return direct;
  }

  const msg = typeof e.message === 'string' ? e.message : '';
  const jsonMatch = msg.match(/"code"\s*:\s*(\d{3})/);
  if (jsonMatch) {
    return Number(jsonMatch[1]);
  }
  const statusMatch = msg.match(/\b(400|401|403|404|429|500|502|503|504)\b/);
  if (statusMatch) {
    return Number(statusMatch[1]);
  }
  return 500;
}

export function classifyGeminiError(err: unknown): ClassifiedError {
  if (err instanceof EdvantaAiError) {
    return {
      status: err.statusCode,
      code: err.code,
      retryable: err.retryable,
      shouldFallback: err.statusCode === 503 || err.statusCode === 429,
      retryAfterMs: null,
      friendlyMessage: err.message,
    };
  }

  const status = extractStatusCode(err);
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const upper = rawMessage.toUpperCase();
  const retryAfterMs = extractRetryAfterMs(err);

  if (
    status === 401 ||
    status === 403 ||
    upper.includes('API_KEY_INVALID') ||
    upper.includes('PERMISSION_DENIED') ||
    upper.includes('UNAUTHENTICATED')
  ) {
    return {
      status: status === 401 ? 401 : 403,
      code: 'AI_AUTH_ERROR',
      retryable: false,
      shouldFallback: false,
      retryAfterMs: null,
      friendlyMessage:
        'Edvanta AI could not authenticate with the Gemini API. Please check your server API key configuration in Settings > Secrets.',
    };
  }

  if (status === 400 || upper.includes('INVALID_ARGUMENT')) {
    return {
      status: 400,
      code: 'AI_INVALID_REQUEST',
      retryable: false,
      shouldFallback: false,
      retryAfterMs: null,
      friendlyMessage:
        'Edvanta AI could not understand the structure of that request. Please adjust your prompt slightly and try again.',
    };
  }

  if (status === 429 || upper.includes('RESOURCE_EXHAUSTED') || upper.includes('RATE_LIMIT')) {
    return {
      status: 429,
      code: 'AI_RATE_LIMITED',
      retryable: true,
      shouldFallback: true,
      retryAfterMs,
      friendlyMessage:
        'Edvanta AI is experiencing high demand right now. Your prompt and attached source have been preserved — please retry in a few moments.',
    };
  }

  const isTemporaryAvailability =
    status === 503 ||
    status === 502 ||
    status === 504 ||
    upper.includes('UNAVAILABLE') ||
    upper.includes('OVERLOADED') ||
    upper.includes('TEMPORARILY') ||
    upper.includes('ECONNRESET') ||
    upper.includes('ETIMEDOUT') ||
    upper.includes('FETCH FAILED');

  if (isTemporaryAvailability) {
    return {
      status: 503,
      code: 'AI_TEMPORARILY_UNAVAILABLE',
      retryable: true,
      shouldFallback: true,
      retryAfterMs,
      friendlyMessage:
        'Edvanta AI models are temporarily unavailable after automatic retries and fallback. Your prompt and attached source are safe — click Retry to try again.',
    };
  }

  if (status === 404 || upper.includes('NOT_FOUND')) {
    return {
      status: 503,
      code: 'AI_MODEL_UNAVAILABLE',
      retryable: true,
      shouldFallback: true,
      retryAfterMs: null,
      friendlyMessage:
        'The requested AI model is temporarily unavailable. Please retry in a moment.',
    };
  }

  if (status >= 500 || err instanceof SyntaxError) {
    return {
      status: 503,
      code: 'AI_UPSTREAM_ERROR',
      retryable: true,
      shouldFallback: true,
      retryAfterMs,
      friendlyMessage:
        'Edvanta AI encountered a temporary service interruption. Your prompt and source remain intact — please try again.',
    };
  }

  return {
    status: 500,
    code: 'AI_GENERATION_FAILED',
    retryable: true,
    shouldFallback: false,
    retryAfterMs: null,
    friendlyMessage:
      'Unable to complete your request right now. Your prompt and attached source are preserved so you can retry.',
  };
}

function computeBackoffDelay(
  attempt: number,
  baseDelayMs: number,
  retryAfterMs: number | null
): number {
  if (retryAfterMs !== null && retryAfterMs >= 0) {
    return retryAfterMs;
  }
  const exponential = baseDelayMs * Math.pow(2, attempt - 1);
  const jitter = Math.floor(exponential * 0.2 * Math.random());
  return exponential + jitter;
}

async function runModelWithSmartRetry(
  model: string,
  request: {
    contents: MultimodalContents;
    config: {
      systemInstruction: string;
      responseMimeType: string;
      responseSchema: Record<string, unknown>;
      thinkingConfig: { thinkingLevel: ThinkingLevel };
    };
  },
  executor: GenerateContentExecutor,
  options: { sleep: (ms: number) => Promise<void>; baseDelayMs: number; maxAttempts: number }
): Promise<{ parsed: Record<string, unknown>; attempts: number }> {
  let lastClassified: ClassifiedError | null = null;

  for (let attempt = 1; attempt <= options.maxAttempts; attempt += 1) {
    try {
      const response = await executor({
        model,
        contents: request.contents,
        config: request.config,
      });
      const rawText = (response.text ?? '{}').trim();
      const parsed = JSON.parse(rawText) as Record<string, unknown>;
      return { parsed, attempts: attempt };
    } catch (err) {
      const classified = classifyGeminiError(err);
      lastClassified = classified;

      if (!classified.retryable || attempt >= options.maxAttempts) {
        throw classified;
      }

      const waitMs = computeBackoffDelay(attempt, options.baseDelayMs, classified.retryAfterMs);
      await options.sleep(waitMs);
    }
  }

  throw lastClassified ?? classifyGeminiError(new Error('Model execution failed.'));
}

export async function executeWithPrimaryAndFallback(
  request: {
    contents: MultimodalContents;
    config: {
      systemInstruction: string;
      responseMimeType: string;
      responseSchema: Record<string, unknown>;
      thinkingConfig: { thinkingLevel: ThinkingLevel };
    };
  },
  runtimeOptions?: ReliabilityRuntimeOptions
): Promise<{
  parsed: Record<string, unknown>;
  modelUsed: string;
  usedFallback: boolean;
  fallbackReason?: string;
}> {
  const sleep = runtimeOptions?.sleep ?? defaultSleep;
  const baseDelayMs = runtimeOptions?.baseDelayMs ?? DEFAULT_BASE_DELAY_MS;
  const maxAttempts = runtimeOptions?.maxAttempts ?? MAX_RETRY_ATTEMPTS;

  const timeoutMs = runtimeOptions?.timeoutMs ?? DEFAULT_GEMINI_TIMEOUT_MS;

  const executor: GenerateContentExecutor =
    runtimeOptions?.executor ??
    (async (params) => {
      const ai = getClient();
      let timer: ReturnType<typeof setTimeout> | undefined;
      try {
        const timeoutPromise = new Promise<never>((_, reject) => {
          timer = setTimeout(() => {
            reject(
              new EdvantaAiError(
                'Edvanta AI took too long to respond. Your prompt and source remain intact — please retry.',
                503,
                'ETIMEDOUT',
                true
              )
            );
          }, timeoutMs);
        });
        return await Promise.race([ai.models.generateContent(params), timeoutPromise]);
      } finally {
        if (timer) clearTimeout(timer);
      }
    });

  try {
    const primaryResult = await runModelWithSmartRetry(PRIMARY_GEMINI_MODEL, request, executor, {
      sleep,
      baseDelayMs,
      maxAttempts,
    });
    return {
      parsed: primaryResult.parsed,
      modelUsed: PRIMARY_GEMINI_MODEL,
      usedFallback: false,
    };
  } catch (primaryErr) {
    const classifiedPrimary =
      primaryErr && typeof primaryErr === 'object' && 'shouldFallback' in primaryErr
        ? (primaryErr as ClassifiedError)
        : classifyGeminiError(primaryErr);

    if (!classifiedPrimary.shouldFallback) {
      throw new EdvantaAiError(
        classifiedPrimary.friendlyMessage,
        classifiedPrimary.status,
        classifiedPrimary.code,
        classifiedPrimary.retryable
      );
    }

    if (!runtimeOptions?.silentLogs) {
      console.info(
        `[Edvanta AI] Primary model "${PRIMARY_GEMINI_MODEL}" unavailable (${classifiedPrimary.code}, HTTP ${classifiedPrimary.status}); switching to fallback "${FALLBACK_GEMINI_MODEL}".`
      );
    }

    try {
      const fallbackResult = await runModelWithSmartRetry(
        FALLBACK_GEMINI_MODEL,
        request,
        executor,
        {
          sleep,
          baseDelayMs,
          maxAttempts,
        }
      );
      return {
        parsed: fallbackResult.parsed,
        modelUsed: FALLBACK_GEMINI_MODEL,
        usedFallback: true,
        fallbackReason: `Primary model temporarily unavailable (${classifiedPrimary.status}); completed automatically with ${FALLBACK_GEMINI_MODEL}.`,
      };
    } catch (fallbackErr) {
      const classifiedFallback =
        fallbackErr && typeof fallbackErr === 'object' && 'friendlyMessage' in fallbackErr
          ? (fallbackErr as ClassifiedError)
          : classifyGeminiError(fallbackErr);

      throw new EdvantaAiError(
        classifiedFallback.friendlyMessage,
        classifiedFallback.status,
        classifiedFallback.code,
        classifiedFallback.retryable
      );
    }
  }
}

function parseRequestedChapterNumbers(prompt: string): number[] {
  const numbers = new Set<number>();
  const rangeRegex = /(?:chapters?|ch\.?)\s*(\d+)\s*(?:-|–|—|to)\s*(\d+)/gi;
  let match: RegExpExecArray | null;
  while ((match = rangeRegex.exec(prompt)) !== null) {
    const start = parseInt(match[1], 10);
    const end = parseInt(match[2], 10);
    if (!Number.isNaN(start) && !Number.isNaN(end) && end >= start && end - start <= 30) {
      for (let i = start; i <= end; i += 1) {
        numbers.add(i);
      }
    }
  }
  const singleRegex = /(?:chapter|ch\.?)\s*(\d+)/gi;
  while ((match = singleRegex.exec(prompt)) !== null) {
    const num = parseInt(match[1], 10);
    if (!Number.isNaN(num) && num > 0 && num <= 50) {
      numbers.add(num);
    }
  }
  return Array.from(numbers).sort((a, b) => a - b);
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_SERVER_IMAGES = 4;
// 4 x 2.8M base64 chars <= 11.2MB total, fitting safely inside Express 12mb JSON payload cap
const MAX_BASE64_CHARS_PER_IMAGE = 2_800_000;

export function validateImagePayloads(
  rawImages?: ImageAttachmentPayload[] | null
): ImageAttachmentPayload[] {
  if (!rawImages || !Array.isArray(rawImages) || rawImages.length === 0) return [];
  if (rawImages.length > MAX_SERVER_IMAGES) {
    throw new EdvantaAiError(
      `Please attach at most ${MAX_SERVER_IMAGES} images per question.`,
      400,
      'TOO_MANY_IMAGES',
      false
    );
  }

  return rawImages.map((img, idx) => {
    if (!img || typeof img !== 'object') {
      throw new EdvantaAiError('Invalid image attachment payload.', 400, 'INVALID_IMAGE', false);
    }
    const mimeType = String(img.mimeType || '').toLowerCase();
    if (!ALLOWED_IMAGE_MIMES.has(mimeType)) {
      throw new EdvantaAiError(
        `Unsupported image format on attachment ${idx + 1}. Please upload JPG, PNG, or WebP.`,
        400,
        'UNSUPPORTED_IMAGE_MIME',
        false
      );
    }
    const rawData = typeof img.base64Data === 'string' ? img.base64Data.trim() : '';
    const cleanedBase64 = rawData.replace(/^data:image\/[a-z0-9.+-]+;base64,/i, '');
    if (!cleanedBase64 || cleanedBase64.length > MAX_BASE64_CHARS_PER_IMAGE) {
      throw new EdvantaAiError(
        `Image ${idx + 1} is empty or too large after compression. Please retake or upload a smaller photo.`,
        400,
        'IMAGE_SIZE_INVALID',
        false
      );
    }
    return {
      name: img.name ? String(img.name).slice(0, 80) : `image-${idx + 1}.jpg`,
      mimeType: mimeType as ImageAttachmentPayload['mimeType'],
      base64Data: cleanedBase64,
    };
  });
}

interface GenerateInput {
  prompt: string;
  selectedSource?: KnowledgeSource | null;
  preferences?: Partial<TeacherPreferences> | null;
  conversationContext?: ConversationContextSummary | null;
  allowGeneralDraft?: boolean;
  explanationDepth?: ExplanationDepth | null;
  imageAttachments?: ImageAttachmentPayload[] | null;
}

export async function generateAcademicResource(
  input: GenerateInput,
  runtimeOptions?: ReliabilityRuntimeOptions
): Promise<GenerateResponse> {
  const {
    prompt,
    selectedSource,
    preferences,
    conversationContext,
    allowGeneralDraft,
    explanationDepth,
    imageAttachments,
  } = input;

  const validImages = validateImagePayloads(imageAttachments);
  const hasImages = validImages.length > 0;
  const rawPrompt = typeof prompt === 'string' ? prompt.trim() : '';
  const trimmedPrompt =
    rawPrompt ||
    (hasImages
      ? 'Inspect the attached image(s), identify whether it is a textbook page, handwritten problem, math equation, or scientific diagram, extract the question/problem text, and solve or explain it step by step.'
      : '');

  if (!trimmedPrompt) {
    throw new EdvantaAiError(
      'Please enter an instruction or attach an image to analyze.',
      400,
      'EMPTY_PROMPT',
      false
    );
  }

  // 1. Run Adaptive Intelligence Planning (Intent, Format, Grade, Language, Overrides, Context)
  const plan = buildAdaptivePlan({
    prompt: trimmedPrompt,
    selectedSource,
    preferences,
    conversationContext,
    explanationDepth,
    hasImages,
  });

  // 2. Deterministic Edvanta Knowledge reliability check when textbook grounding applies
  if (selectedSource && !allowGeneralDraft && plan.requiresTextbookGrounding) {
    const requestedChapters = parseRequestedChapterNumbers(trimmedPrompt);
    const missingFromSource = requestedChapters.filter(
      (ch) =>
        selectedSource.missingChapters.includes(ch) ||
        !selectedSource.chapters.some((c) => c.number === ch)
    );
    const incompleteChapters = requestedChapters.filter((ch) =>
      selectedSource.chapters.some((c) => c.number === ch && c.status !== 'Verified')
    );

    const isUnverified = selectedSource.verificationStatus !== 'Verified';
    if (isUnverified || missingFromSource.length > 0 || incompleteChapters.length > 0) {
      const reasons: string[] = [];
      if (selectedSource.verificationStatus === 'Rights not cleared') {
        reasons.push(
          `"${selectedSource.textbookTitle}" currently has status "Rights not cleared". Edvanta cannot reproduce or ground questions in copyrighted material without publisher permission or teacher-authorized excerpts.`
        );
      } else if (selectedSource.verificationStatus === 'Rejected') {
        reasons.push(
          `"${selectedSource.textbookTitle}" was marked "Rejected" (${selectedSource.permissionNote}).`
        );
      } else if (missingFromSource.length > 0) {
        reasons.push(
          `Requested Chapter(s) ${missingFromSource.join(', ')} are missing from "${selectedSource.textbookTitle}" (${selectedSource.permissionNote}).`
        );
      } else {
        reasons.push(
          `"${selectedSource.textbookTitle}" (${selectedSource.board}) currently has verification status "${selectedSource.verificationStatus}" and has not been signed off by a subject reviewer.`
        );
      }

      return {
        status: 'grounding_blocked',
        intent: plan.intent,
        renderFormat: plan.renderFormat,
        extractedParams: {
          grade: selectedSource.grade,
          subject: selectedSource.subject,
          board: selectedSource.board,
          textbook: selectedSource.textbookTitle,
          chaptersOrTopics: requestedChapters.length
            ? `Chapters ${requestedChapters.join(', ')}`
            : 'Selected source',
          difficulty: 'Medium',
          totalMarks: 30,
          questionFormats: ['MCQ', 'Short Question', 'Word Problem'],
          documentType: plan.intent.replace(/_/g, ' '),
          language: plan.language,
        },
        groundingWarning: {
          title: `Source Limitation: ${selectedSource.verificationStatus}`,
          explanation:
            reasons.join(' ') +
            ' Edvanta will not invent textbook-verified claims or substitute another edition silently. You can attach another authorized source, or proceed with a clearly labeled General Curriculum Draft (Unverified).',
          sourceStatus: selectedSource.verificationStatus,
          missingChapters: missingFromSource,
          canProceedAsGeneralDraft: true,
        },
      };
    }
  }

  const useCache =
    !runtimeOptions?.executor &&
    isEligibleForConceptCache({
      prompt: trimmedPrompt,
      selectedSource,
      preferences,
      conversationContext,
      hasImages,
    });
  const cacheKey = useCache
    ? buildResourceCacheKey({
        prompt: trimmedPrompt,
        explanationDepth: explanationDepth || preferences?.preferredDepth || 'school',
        preferredLanguage: preferences?.preferredLanguage || 'English',
        learningMode: preferences?.learningMode || 'teacher',
        defaultGrade: preferences?.defaultGrade,
        defaultSubject: preferences?.defaultSubject,
      })
    : null;

  if (cacheKey) {
    const cachedMemory = resourceConceptCache.get(cacheKey);
    if (cachedMemory) {
      return cachedMemory;
    }
    const cachedDb = await dbGetConceptCache(cacheKey);
    if (cachedDb) {
      resourceConceptCache.set(cacheKey, cachedDb);
      return cachedDb;
    }
  }

  // 3. Assemble adaptive prompt & execute with smart retry + fallback
  const { systemInstruction, userContents } = assembleAdaptivePrompt({
    prompt: trimmedPrompt,
    plan,
    selectedSource,
    preferences,
  });

  const multimodalContents: MultimodalContents = hasImages
    ? {
        parts: [
          ...validImages.map((img) => ({
            inlineData: {
              mimeType: img.mimeType,
              data: img.base64Data,
            },
          })),
          { text: userContents },
        ],
      }
    : userContents;

  const { parsed, modelUsed, usedFallback, fallbackReason } = await executeWithPrimaryAndFallback(
    {
      contents: multimodalContents,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: getResponseSchemaForFormat(plan.renderFormat, plan.visual, hasImages),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    },
    runtimeOptions
  );

  const extractedParams = parsed.extractedParams as GenerateResponse['extractedParams'];
  const parsedImageAnalysis =
    hasImages && parsed.imageAnalysis && typeof parsed.imageAnalysis === 'object'
      ? (parsed.imageAnalysis as Omit<ImageAnalysisSummary, 'imageCount'>)
      : undefined;

  if (parsed.status === 'clarification_needed') {
    return {
      status: 'clarification_needed',
      intent: plan.intent,
      renderFormat: plan.renderFormat,
      extractedParams,
      imageAnalysis: parsedImageAnalysis
        ? {
            detectedKind: parsedImageAnalysis.detectedKind || 'general_photo',
            extractedTextSummary:
              parsedImageAnalysis.extractedTextSummary ||
              'Image appears blurry or partially unreadable.',
            readability: parsedImageAnalysis.readability || 'unreadable',
            imageCount: validImages.length,
          }
        : undefined,
      clarificationQuestion:
        String(parsed.clarificationQuestion || '') ||
        (hasImages
          ? 'Could you retake a sharper, well-lit photo or type the question text?'
          : 'Which grade or topic would you like me to tailor this for?'),
      modelUsed,
      usedFallback,
      fallbackReason,
    };
  }

  // 4. Validate & normalize structured output for the chosen format
  const resource = validateAndNormalizeAdaptiveOutput({
    parsed,
    plan,
    selectedSource,
    imageCount: validImages.length,
  });

  const readyResponse: GenerateResponse = {
    status: 'ready',
    intent: resource.intent,
    renderFormat: resource.renderFormat,
    extractedParams: resource.extractedParams,
    imageAnalysis: resource.imageAnalysis,
    resource,
    modelUsed,
    usedFallback,
    fallbackReason,
  };

  if (cacheKey) {
    resourceConceptCache.set(cacheKey, readyResponse);
    void dbSetConceptCache(cacheKey, readyResponse);
  }

  return readyResponse;
}

export async function reviseAcademicResource(
  currentResource: AcademicResource,
  revisionInstruction: string,
  runtimeOptions?: ReliabilityRuntimeOptions
): Promise<GenerateResponse> {
  const trimmed = revisionInstruction.trim();
  if (!trimmed) {
    throw new EdvantaAiError(
      'Please enter a revision instruction.',
      400,
      'EMPTY_REVISION',
      false
    );
  }

  // Detect whether the revision changes format/intent (e.g. "Make a lesson plan from this", "In table form") or keeps current format
  const overrides = detectExplicitOverrides(trimmed);
  const revisionPlan = buildAdaptivePlan({
    prompt: trimmed,
    conversationContext: {
      grade: currentResource.extractedParams.grade,
      subject: currentResource.extractedParams.subject,
      board: currentResource.extractedParams.board,
      textbook: currentResource.extractedParams.textbook,
      chaptersOrTopics: currentResource.extractedParams.chaptersOrTopics,
      preferredLanguage: currentResource.extractedParams.language,
      documentType: currentResource.extractedParams.documentType,
      totalMarks: currentResource.extractedParams.totalMarks,
      lastResourceTitle: currentResource.title,
    },
  });

  // Preserve current intent/format if revision is a modifier ("translate into Urdu", "make it harder", "add 5 MCQs", "make it shorter")
  const isFormatTransform =
    revisionPlan.intent !== 'other' &&
    revisionPlan.intent !== 'general_question' &&
    revisionPlan.intent !== 'short_answer' &&
    revisionPlan.intent !== 'translation';

  const effectiveIntent = isFormatTransform ? revisionPlan.intent : currentResource.intent;
  const effectiveRenderFormat = overrides.inTableForm
    ? 'table'
    : isFormatTransform
    ? selectRenderFormat(effectiveIntent, overrides)
    : overrides.shortLength && currentResource.renderFormat === 'prose_blocks'
    ? 'prose_blocks'
    : currentResource.renderFormat;

  const effectivePlan = {
    ...revisionPlan,
    intent: effectiveIntent,
    renderFormat: effectiveRenderFormat,
    language: overrides.requestedLanguage || currentResource.extractedParams.language || 'English',
    visual:
      revisionPlan.visual.needsVisual
        ? revisionPlan.visual
        : currentResource.visualSpec
        ? {
            needsVisual: true,
            visualType: currentResource.visualSpec.visualType,
            interactivePreset: currentResource.visualSpec.interactivePreset,
            guidance: `Update the existing "${currentResource.visualSpec.visualType}" visualSpec to reflect the user's revision instruction (e.g., translate labels if Urdu was requested, adjust difficulty, or refine nodes/equations).`,
          }
        : revisionPlan.visual,
  };

  const { systemInstruction } = assembleAdaptivePrompt({
    prompt: trimmed,
    plan: effectivePlan,
  });

  const compactResource = {
    title: currentResource.title,
    subtitle: currentResource.subtitle,
    renderFormat: currentResource.renderFormat,
    audience: currentResource.audience,
    explanationDepth: currentResource.explanationDepth,
    extractedParams: currentResource.extractedParams,
    ...(currentResource.directAnswer ? { directAnswer: currentResource.directAnswer } : {}),
    ...(currentResource.blocks?.length ? { blocks: currentResource.blocks } : {}),
    ...(currentResource.correspondence ? { correspondence: currentResource.correspondence } : {}),
    ...(currentResource.lessonPlan ? { lessonPlan: currentResource.lessonPlan } : {}),
    ...(currentResource.mathSolution ? { mathSolution: currentResource.mathSolution } : {}),
    ...(currentResource.sciencePractical ? { sciencePractical: currentResource.sciencePractical } : {}),
    ...(currentResource.tableData ? { tableData: currentResource.tableData } : {}),
    ...(currentResource.subjectTemplate ? { subjectTemplate: currentResource.subjectTemplate } : {}),
    ...(currentResource.learningObjectives.length
      ? { learningObjectives: currentResource.learningObjectives }
      : {}),
    ...(currentResource.instructions.length ? { instructions: currentResource.instructions } : {}),
    ...(currentResource.sections.length ? { sections: currentResource.sections } : {}),
    ...(currentResource.answerKey.length ? { answerKey: currentResource.answerKey } : {}),
    ...(currentResource.markingSchemeNotes
      ? { markingSchemeNotes: currentResource.markingSchemeNotes }
      : {}),
    ...(currentResource.visualSpec
      ? {
          visualSpec: {
            visualType: currentResource.visualSpec.visualType,
            interactivePreset: currentResource.visualSpec.interactivePreset,
            title: currentResource.visualSpec.title,
            summary: currentResource.visualSpec.summary,
            components: currentResource.visualSpec.components,
            operationSteps: currentResource.visualSpec.operationSteps,
            keyTakeaway: currentResource.visualSpec.keyTakeaway,
            mermaidCode: currentResource.visualSpec.mermaidCode,
            mathPlot: currentResource.visualSpec.mathPlot,
            comparisonSpec: currentResource.visualSpec.comparisonSpec,
            timelineEvents: currentResource.visualSpec.timelineEvents,
          },
        }
      : {}),
  };

  const revisionPrompt = `You are revising an existing Edvanta deliverable.
Current Format: "${currentResource.renderFormat}" (Target Format after revision: "${effectiveRenderFormat}")
Target Language: "${effectivePlan.language}"

Current Resource JSON:
${JSON.stringify(compactResource)}

User Revision Instruction: "${trimmed}"

Apply the user's instruction accurately while keeping unrequested sections intact. If Target Format changed (e.g., worksheet -> lesson_plan or table), convert cleanly into the Target Format fields.`;

  const { parsed, modelUsed, usedFallback, fallbackReason } = await executeWithPrimaryAndFallback(
    {
      contents: revisionPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: getResponseSchemaForFormat(effectivePlan.renderFormat, effectivePlan.visual),
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    },
    runtimeOptions
  );

  const normalized = validateAndNormalizeAdaptiveOutput({
    parsed,
    plan: effectivePlan,
  });

  const updatedResource: AcademicResource = {
    ...normalized,
    id: currentResource.id,
    imageAnalysis: currentResource.imageAnalysis,
    visualSpec: normalized.visualSpec ?? currentResource.visualSpec,
    groundingLevel: currentResource.groundingLevel,
    groundingSourceId: currentResource.groundingSourceId,
    groundingSourceLabel: currentResource.groundingSourceLabel,
    groundingNotice: currentResource.groundingNotice,
    createdAt: currentResource.createdAt,
  };

  return {
    status: 'ready',
    intent: updatedResource.intent,
    renderFormat: updatedResource.renderFormat,
    extractedParams: updatedResource.extractedParams,
    imageAnalysis: updatedResource.imageAnalysis,
    resource: updatedResource,
    modelUsed,
    usedFallback,
    fallbackReason,
  };
}
