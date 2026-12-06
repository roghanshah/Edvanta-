import type { PlanTierDefinition, PlanTierId, UsageQuotaSummary } from '../types/edvanta.ts';
import {
  dbGetMonthlyUsage,
  dbIncrementMonthlyUsage,
  getSupabaseServerClient,
} from './supabaseServer.ts';

export const BILLING_ENABLED = process.env.EDVANTA_BILLING_ENABLED === 'true';

export const PLAN_TIERS: Record<PlanTierId, PlanTierDefinition> = {
  free: {
    id: 'free',
    name: 'Free',
    audienceLabel: 'Free-to-try for students & teachers',
    monthlyAiLimit: 40,
    maxImagesPerQuestion: 4,
    exportsEnabled: true,
    teamSeatsIncluded: 1,
    billingActive: false,
    summary: 'Multimodal Q&A, interactive visual models, 3-5 question quizzes, Genius Cards & PDF/DOCX exports.',
  },
  genius_plus: {
    id: 'genius_plus',
    name: 'Genius Plus',
    audienceLabel: 'Independent learners & exam candidates',
    monthlyAiLimit: 300,
    maxImagesPerQuestion: 4,
    exportsEnabled: true,
    teamSeatsIncluded: 1,
    billingActive: BILLING_ENABLED,
    summary: 'Expanded monthly AI generations, deeper exam-prep drills, and full history archive.',
  },
  teacher: {
    id: 'teacher',
    name: 'Teacher',
    audienceLabel: 'Classroom educators & tutors',
    monthlyAiLimit: 600,
    maxImagesPerQuestion: 4,
    exportsEnabled: true,
    teamSeatsIncluded: 1,
    billingActive: BILLING_ENABLED,
    summary: 'High-volume worksheets, exam papers, lesson plans, and curriculum-aligned community publishing.',
  },
  school: {
    id: 'school',
    name: 'School',
    audienceLabel: 'Departments & educational institutions',
    monthlyAiLimit: 3000,
    maxImagesPerQuestion: 4,
    exportsEnabled: true,
    teamSeatsIncluded: 25,
    billingActive: BILLING_ENABLED,
    summary: 'Institution-wide seats, shared textbook verification workflows, and centralized quota controls.',
  },
};

export function normalizePlanTier(raw?: string | null): PlanTierId {
  switch (String(raw || '').toLowerCase()) {
    case 'genius_plus':
      return 'genius_plus';
    case 'teacher':
      return 'teacher';
    case 'school':
    case 'school_standard':
    case 'organization':
      return 'school';
    case 'free':
    case 'free_teacher':
    default:
      return 'free';
  }
}

export function getCurrentPeriodStart(): string {
  const now = new Date();
  const y = now.getUTCFullYear();
  const m = String(now.getUTCMonth() + 1).padStart(2, '0');
  return `${y}-${m}-01`;
}

// Ephemeral in-memory fallback tracker for guest/local sessions when Supabase service role isn't attached
const guestMonthlyUsage = new Map<string, { periodStart: string; count: number }>();

export async function getUserUsageSummary(opts: {
  userId?: string | null;
  guestId?: string | null;
}): Promise<UsageQuotaSummary> {
  const periodStart = getCurrentPeriodStart();

  if (opts.userId && getSupabaseServerClient()) {
    const dbUsage = await dbGetMonthlyUsage(opts.userId, periodStart);
    const tierId = normalizePlanTier(dbUsage?.planTier);
    const tier = PLAN_TIERS[tierId];
    const used = dbUsage?.monthlyAiGenerations ?? 0;
    return {
      tierId,
      tierName: tier.name,
      usedThisMonth: used,
      monthlyLimit: tier.monthlyAiLimit,
      remainingThisMonth: Math.max(0, tier.monthlyAiLimit - used),
      periodStart,
      billingEnabled: BILLING_ENABLED,
      isAuthenticated: true,
    };
  }

  const key = opts.userId ? `user:${opts.userId}` : `guest:${opts.guestId || 'anon'}`;
  const local = guestMonthlyUsage.get(key);
  const used = local && local.periodStart === periodStart ? local.count : 0;
  const tier = PLAN_TIERS.free;
  return {
    tierId: 'free',
    tierName: tier.name,
    usedThisMonth: used,
    monthlyLimit: tier.monthlyAiLimit,
    remainingThisMonth: Math.max(0, tier.monthlyAiLimit - used),
    periodStart,
    billingEnabled: BILLING_ENABLED,
    isAuthenticated: Boolean(opts.userId),
  };
}

export async function checkAndConsumeAiQuota(opts: {
  userId?: string | null;
  guestId?: string | null;
}): Promise<{ allowed: boolean; summary: UsageQuotaSummary }> {
  const summary = await getUserUsageSummary(opts);
  if (summary.usedThisMonth >= summary.monthlyLimit) {
    return { allowed: false, summary };
  }

  const periodStart = summary.periodStart;
  if (opts.userId && getSupabaseServerClient()) {
    const updated = await dbIncrementMonthlyUsage(opts.userId, periodStart, summary.tierId);
    if (updated !== null) {
      return {
        allowed: true,
        summary: {
          ...summary,
          usedThisMonth: updated,
          remainingThisMonth: Math.max(0, summary.monthlyLimit - updated),
        },
      };
    }
  }

  const key = opts.userId ? `user:${opts.userId}` : `guest:${opts.guestId || 'anon'}`;
  if (guestMonthlyUsage.size > 5000) {
    const firstKey = guestMonthlyUsage.keys().next().value;
    if (firstKey) guestMonthlyUsage.delete(firstKey);
  }
  const nextCount = summary.usedThisMonth + 1;
  guestMonthlyUsage.set(key, { periodStart, count: nextCount });
  return {
    allowed: true,
    summary: {
      ...summary,
      usedThisMonth: nextCount,
      remainingThisMonth: Math.max(0, summary.monthlyLimit - nextCount),
    },
  };
}
