import crypto from 'node:crypto';
import type {
  ConversationContextSummary,
  ExplanationDepth,
  GenerateResponse,
  InteractiveQuizSet,
  KnowledgeSource,
  TeacherPreferences,
} from '../types/edvanta.ts';

const MAX_CACHE_ENTRIES = 200;
const DEFAULT_TTL_MS = 30 * 60 * 1000;

interface CacheEntry<T> {
  value: T;
  expiresAt: number;
}

class LruTtlCache<T> {
  private readonly maxEntries: number;
  private readonly ttlMs: number;
  private readonly store = new Map<string, CacheEntry<T>>();

  constructor(maxEntries = MAX_CACHE_ENTRIES, ttlMs = DEFAULT_TTL_MS) {
    this.maxEntries = maxEntries;
    this.ttlMs = ttlMs;
  }

  get(key: string, now = Date.now()): T | null {
    const entry = this.store.get(key);
    if (!entry) return null;
    if (entry.expiresAt <= now) {
      this.store.delete(key);
      return null;
    }
    // Refresh LRU order
    this.store.delete(key);
    this.store.set(key, entry);
    return entry.value;
  }

  set(key: string, value: T, now = Date.now()): void {
    if (this.store.has(key)) {
      this.store.delete(key);
    } else if (this.store.size >= this.maxEntries) {
      const oldestKey = this.store.keys().next().value;
      if (oldestKey) this.store.delete(oldestKey);
    }
    this.store.set(key, {
      value,
      expiresAt: now + this.ttlMs,
    });
  }

  clear(): void {
    this.store.clear();
  }

  size(): number {
    return this.store.size;
  }
}

export const resourceConceptCache = new LruTtlCache<GenerateResponse>(200, DEFAULT_TTL_MS);
export const quizConceptCache = new LruTtlCache<InteractiveQuizSet>(150, DEFAULT_TTL_MS);

export function isEligibleForConceptCache(params: {
  prompt: string;
  selectedSource?: KnowledgeSource | null;
  preferences?: Partial<TeacherPreferences> | null;
  conversationContext?: ConversationContextSummary | null;
  hasImages?: boolean;
}): boolean {
  if (params.hasImages) return false;
  if (params.selectedSource) return false;
  if (
    params.preferences?.displayName?.trim() ||
    params.preferences?.schoolName?.trim() ||
    params.preferences?.city?.trim()
  ) {
    return false;
  }
  if (
    params.conversationContext?.lastResourceTitle ||
    (params.conversationContext?.recentPrompts && params.conversationContext.recentPrompts.length > 0)
  ) {
    return false;
  }

  const normalized = params.prompt.trim();
  if (!normalized || normalized.length > 260) return false;

  // Never cache correspondence/letters mentioning recipient names or personal context
  if (/\b(my name|i am|dear |to the principal|student name|roll no)\b/i.test(normalized)) {
    return false;
  }

  return true;
}

export function buildResourceCacheKey(params: {
  prompt: string;
  explanationDepth?: ExplanationDepth | null;
  preferredLanguage?: string | null;
  learningMode?: string | null;
  defaultGrade?: string | null;
  defaultSubject?: string | null;
}): string {
  const canonical = JSON.stringify({
    v: 1,
    p: params.prompt.toLowerCase().replace(/\s+/g, ' ').trim(),
    d: params.explanationDepth || 'school',
    l: (params.preferredLanguage || 'English').toLowerCase(),
    m: (params.learningMode || 'teacher').toLowerCase(),
    g: (params.defaultGrade || '').toLowerCase(),
    s: (params.defaultSubject || '').toLowerCase(),
  });
  return `res:${crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 24)}`;
}

export function buildQuizCacheKey(params: {
  topic: string;
  subject: string;
  grade: string;
  difficulty: string;
  questionCount: number;
  language: string;
}): string {
  const canonical = JSON.stringify({
    v: 1,
    t: params.topic.toLowerCase().replace(/\s+/g, ' ').trim(),
    s: params.subject.toLowerCase().trim(),
    g: params.grade.toLowerCase().trim(),
    d: params.difficulty.toLowerCase(),
    n: params.questionCount,
    l: params.language.toLowerCase(),
  });
  return `quiz:${crypto.createHash('sha256').update(canonical).digest('hex').slice(0, 24)}`;
}
