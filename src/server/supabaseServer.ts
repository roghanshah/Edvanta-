import { createClient, type SupabaseClient } from '@supabase/supabase-js';
import type { GenerateResponse, GeniusCardRecord } from '../types/edvanta.ts';

let cachedServerClient: SupabaseClient | null = null;

export function isSupabaseServerConfigured(): boolean {
  const url = process.env.SUPABASE_URL?.trim();
  const key =
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_ANON_KEY?.trim();
  return Boolean(url && key);
}

export function getSupabaseServerClient(): SupabaseClient | null {
  if (!isSupabaseServerConfigured()) return null;
  if (cachedServerClient) return cachedServerClient;

  const url = process.env.SUPABASE_URL!.trim();
  const key = (
    process.env.SUPABASE_SERVICE_ROLE_KEY?.trim() || process.env.SUPABASE_ANON_KEY!.trim()
  );

  cachedServerClient = createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
  return cachedServerClient;
}

export function hasSupabaseServiceRole(): boolean {
  const url = process.env.SUPABASE_URL?.trim();
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY?.trim();
  return Boolean(url && serviceKey);
}

export async function dbCreateShareCard(record: GeniusCardRecord): Promise<boolean> {
  if (!hasSupabaseServiceRole()) return false;
  const client = getSupabaseServerClient();
  if (!client) return false;
  try {
    const { error } = await client.from('genius_cards').insert({
      share_token: record.shareToken,
      card_type: record.cardType,
      title: record.title,
      subject: record.subject,
      grade: record.grade,
      key_summary: record.keySummary,
      formula_or_highlight: record.formulaOrHighlight ?? null,
      bullet_points: record.bulletPoints ?? [],
      challenge_question: record.challengeQuestion ?? null,
      visual_title: record.visualTitle ?? null,
      visual_type: record.visualType ?? null,
      created_at: record.createdAt,
    });
    return !error;
  } catch {
    return false;
  }
}

export async function dbGetShareCardByToken(token: string): Promise<GeniusCardRecord | null> {
  const client = getSupabaseServerClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('genius_cards')
      .select(
        'share_token, card_type, title, subject, grade, key_summary, formula_or_highlight, bullet_points, challenge_question, visual_title, visual_type, created_at'
      )
      .eq('share_token', token)
      .maybeSingle();

    if (error || !data) return null;

    return {
      shareToken: data.share_token,
      cardType: data.card_type,
      title: data.title,
      subject: data.subject,
      grade: data.grade,
      keySummary: data.key_summary,
      formulaOrHighlight: data.formula_or_highlight ?? undefined,
      bulletPoints: Array.isArray(data.bullet_points) ? data.bullet_points : [],
      challengeQuestion: data.challenge_question ?? undefined,
      visualTitle: data.visual_title ?? undefined,
      visualType: data.visual_type ?? undefined,
      createdAt: data.created_at,
    };
  } catch {
    return null;
  }
}

export async function dbGetConceptCache(cacheKey: string): Promise<GenerateResponse | null> {
  const client = getSupabaseServerClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('concept_cache')
      .select('payload_json, expires_at')
      .eq('cache_key', cacheKey)
      .gt('expires_at', new Date().toISOString())
      .maybeSingle();

    if (error || !data?.payload_json) return null;
    return data.payload_json as GenerateResponse;
  } catch {
    return null;
  }
}

export async function dbSetConceptCache(
  cacheKey: string,
  response: GenerateResponse,
  ttlMs = 30 * 60 * 1000
): Promise<boolean> {
  if (!hasSupabaseServiceRole()) return false;
  const client = getSupabaseServerClient();
  if (!client || response.status !== 'ready' || !response.resource) return false;
  try {
    const expiresAt = new Date(Date.now() + ttlMs).toISOString();
    const { error } = await client.from('concept_cache').upsert(
      {
        cache_key: cacheKey,
        subject: response.extractedParams?.subject || 'General',
        render_format: response.renderFormat || 'direct_answer',
        payload_json: response,
        model_used: response.modelUsed || 'gemini-4-hydrogen',
        expires_at: expiresAt,
      },
      { onConflict: 'cache_key' }
    );
    return !error;
  } catch {
    return false;
  }
}

export async function dbGetMonthlyUsage(
  userId: string,
  periodStart: string
): Promise<{ planTier: string; monthlyAiGenerations: number } | null> {
  if (!hasSupabaseServiceRole()) return null;
  const client = getSupabaseServerClient();
  if (!client) return null;
  try {
    const { data, error } = await client
      .from('usage_subscriptions')
      .select('plan_tier, monthly_ai_generations')
      .eq('user_id', userId)
      .eq('period_start', periodStart)
      .maybeSingle();

    if (error || !data) return null;
    return {
      planTier: data.plan_tier,
      monthlyAiGenerations: Number(data.monthly_ai_generations || 0),
    };
  } catch {
    return null;
  }
}

export async function dbIncrementMonthlyUsage(
  userId: string,
  periodStart: string,
  planTier = 'free'
): Promise<number | null> {
  if (!hasSupabaseServiceRole()) return null;
  const client = getSupabaseServerClient();
  if (!client) return null;
  try {
    const existing = await dbGetMonthlyUsage(userId, periodStart);
    const nextCount = (existing?.monthlyAiGenerations ?? 0) + 1;
    const { error } = await client.from('usage_subscriptions').upsert(
      {
        user_id: userId,
        period_start: periodStart,
        plan_tier: existing?.planTier || planTier,
        monthly_ai_generations: nextCount,
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id,period_start' }
    );
    if (error) return null;
    return nextCount;
  } catch {
    return null;
  }
}

