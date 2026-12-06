import { getSupabaseBrowserClient } from '../lib/supabaseClient';
import type {
  AcademicResource,
  ConversationContextSummary,
  ExplanationDepth,
  GenerateResponse,
  GeniusCardQuestion,
  GeniusCardRecord,
  GeniusCardType,
  ImageAttachmentPayload,
  InteractiveQuizSet,
  KnowledgeSource,
  PlanTierDefinition,
  QuizDifficulty,
  SystemHealth,
  TeacherPreferences,
  UsageQuotaSummary,
} from '../types/edvanta';

export class ApiError extends Error {
  status: number;
  code: string;
  retryable: boolean;

  constructor(message: string, status: number, code = 'API_ERROR', retryable = true) {
    super(message);
    this.status = status;
    this.code = code;
    this.retryable = retryable;
  }
}

let cachedGuestSession: { token: string; expiresAt: number } | null = null;
let guestSessionPromise: Promise<string | null> | null = null;

async function ensureGuestSessionToken(forceRefresh = false): Promise<string | null> {
  if (!forceRefresh && cachedGuestSession && Date.now() < cachedGuestSession.expiresAt - 60_000) {
    return cachedGuestSession.token;
  }
  if (!forceRefresh && guestSessionPromise) {
    return guestSessionPromise;
  }
  guestSessionPromise = (async () => {
    try {
      const res = await fetch('/api/auth/session');
      if (!res.ok) return null;
      const data = (await res.json()) as { guestToken?: string; expiresAt?: number };
      if (data.guestToken) {
        cachedGuestSession = {
          token: data.guestToken,
          expiresAt: Number(data.expiresAt) || Date.now() + 3600_000,
        };
        return cachedGuestSession.token;
      }
      return null;
    } catch {
      return null;
    } finally {
      guestSessionPromise = null;
    }
  })();
  return guestSessionPromise;
}

async function buildActorHeaders(forceRefreshGuest = false): Promise<Record<string, string>> {
  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };

  const client = getSupabaseBrowserClient();
  if (client) {
    try {
      const { data } = await client.auth.getSession();
      const accessToken = data.session?.access_token;
      if (accessToken) {
        headers.Authorization = `Bearer ${accessToken}`;
        return headers;
      }
    } catch {
      // Fall back to signed guest session
    }
  }

  const guestToken = await ensureGuestSessionToken(forceRefreshGuest);
  if (guestToken) {
    headers['X-Edvanta-Guest'] = guestToken;
  }
  return headers;
}

async function fetchWithActor(
  url: string,
  init: Omit<RequestInit, 'headers'> & { headers?: Record<string, string> }
): Promise<Response> {
  const actorHeaders = await buildActorHeaders(false);
  const res = await fetch(url, {
    ...init,
    headers: { ...actorHeaders, ...(init.headers || {}) },
  });

  if (res.status === 401 && !actorHeaders.Authorization) {
    const refreshedHeaders = await buildActorHeaders(true);
    return fetch(url, {
      ...init,
      headers: { ...refreshedHeaders, ...(init.headers || {}) },
    });
  }
  return res;
}

async function parseErrorSafely(res: Response, fallbackMessage: string): Promise<ApiError> {
  try {
    const data = (await res.json()) as {
      error?: string;
      code?: string;
      retryable?: boolean;
    };
    const msg =
      typeof data.error === 'string' && data.error.trim() && !data.error.trim().startsWith('{')
        ? data.error
        : fallbackMessage;
    const retryable =
      typeof data.retryable === 'boolean'
        ? data.retryable
        : res.status === 429 || res.status >= 500;
    return new ApiError(msg, res.status, data.code || 'API_ERROR', retryable);
  } catch {
    return new ApiError(
      fallbackMessage,
      res.status,
      'API_ERROR',
      res.status === 429 || res.status >= 500
    );
  }
}

export async function fetchSystemHealth(): Promise<SystemHealth> {
  const res = await fetch('/api/health');
  if (!res.ok) {
    throw new ApiError('Unable to check server health.', res.status, 'HEALTH_ERROR', true);
  }
  return res.json();
}

export async function fetchUsageQuota(): Promise<{
  usage: UsageQuotaSummary;
  tiers: PlanTierDefinition[];
}> {
  const res = await fetchWithActor('/api/usage', { method: 'GET' });
  if (!res.ok) {
    throw await parseErrorSafely(res, 'Unable to load usage quota summary.');
  }
  return res.json();
}

export async function generateResourceRequest(params: {
  prompt: string;
  selectedSource: KnowledgeSource | null;
  preferences: TeacherPreferences;
  conversationContext?: ConversationContextSummary | null;
  allowGeneralDraft?: boolean;
  explanationDepth?: ExplanationDepth | null;
  imageAttachments?: ImageAttachmentPayload[] | null;
}): Promise<GenerateResponse> {
  const endpoint =
    !params.prompt.trim() && params.imageAttachments && params.imageAttachments.length > 0
      ? '/api/ai/analyze-image'
      : '/api/ai/generate';

  let res: Response;
  try {
    res = await fetchWithActor(endpoint, {
      method: 'POST',
      body: JSON.stringify(params),
    });
  } catch {
    throw new ApiError(
      'Unable to reach the Edvanta server. Check your internet connection and try again.',
      0,
      'NETWORK_ERROR',
      true
    );
  }

  if (!res.ok) {
    throw await parseErrorSafely(
      res,
      'Edvanta AI could not complete this request right now. Your prompt has been preserved so you can retry.'
    );
  }
  return res.json();
}

export async function reviseResourceRequest(params: {
  currentResource: AcademicResource;
  instruction: string;
}): Promise<GenerateResponse> {
  let res: Response;
  try {
    res = await fetchWithActor('/api/ai/revise', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  } catch {
    throw new ApiError(
      'Unable to reach the Edvanta server. Your existing resource is safe — please retry.',
      0,
      'NETWORK_ERROR',
      true
    );
  }

  if (!res.ok) {
    throw await parseErrorSafely(
      res,
      'Edvanta AI could not apply your revision right now. Your existing resource has been preserved.'
    );
  }
  return res.json();
}

export async function generateInteractiveQuizRequest(params: {
  topic?: string;
  subject?: string;
  grade?: string;
  difficulty?: QuizDifficulty;
  questionCount?: number;
  language?: string;
  sourceResource?: AcademicResource | null;
}): Promise<{ quiz: InteractiveQuizSet }> {
  let res: Response;
  try {
    res = await fetchWithActor('/api/ai/quiz', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  } catch {
    throw new ApiError(
      'Unable to reach the Edvanta server to build this quiz. Please try again.',
      0,
      'NETWORK_ERROR',
      true
    );
  }

  if (!res.ok) {
    throw await parseErrorSafely(
      res,
      'Edvanta AI could not generate the quiz right now. Please try again.'
    );
  }
  return res.json();
}

export async function createShareCardRequest(params: {
  cardType: GeniusCardType;
  title: string;
  subject: string;
  grade: string;
  keySummary: string;
  formulaOrHighlight?: string;
  bulletPoints?: string[];
  challengeQuestion?: GeniusCardQuestion | null;
  visualTitle?: string;
  visualType?: string;
}): Promise<{ card: GeniusCardRecord; sharePath: string }> {
  let res: Response;
  try {
    res = await fetchWithActor('/api/cards', {
      method: 'POST',
      body: JSON.stringify(params),
    });
  } catch {
    throw new ApiError(
      'Unable to reach the Edvanta server to create this share link.',
      0,
      'NETWORK_ERROR',
      true
    );
  }

  if (!res.ok) {
    throw await parseErrorSafely(
      res,
      'Unable to create a shareable Genius Card link right now.'
    );
  }
  return res.json();
}

export async function fetchShareCardRequest(
  token: string
): Promise<{ card: GeniusCardRecord }> {
  let res: Response;
  try {
    res = await fetch(`/api/share/${encodeURIComponent(token)}`);
  } catch {
    throw new ApiError(
      'Unable to connect to Edvanta to load this challenge card.',
      0,
      'NETWORK_ERROR',
      true
    );
  }

  if (!res.ok) {
    throw await parseErrorSafely(
      res,
      'This Genius Card link was not found or has expired.'
    );
  }
  return res.json();
}
