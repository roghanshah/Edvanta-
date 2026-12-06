import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { buildAdaptivePlan } from '../src/server/adaptiveEngine.ts';
import {
  buildResourceCacheKey,
  isEligibleForConceptCache,
  resourceConceptCache,
} from '../src/server/conceptCache.ts';
import { SlidingWindowRateLimiter } from '../src/server/rateLimiter.ts';
import { createShareCard, getShareCardByToken } from '../src/server/shareCardService.ts';
import { DEMO_KNOWLEDGE_CATALOG } from '../src/data/knowledgeCatalog.ts';
import { evaluateQuizAnswer } from '../src/utils/quizGrading.ts';

async function runBenchmark() {
  console.log('=== Edvanta Genius Phase 7 E2E & Security Benchmark ===\n');

  // ------------------------------------------------------------------
  // 1. 10-Question E2E Adaptive Routing & Visual Engine Benchmark
  // ------------------------------------------------------------------
  const tenQuestions = [
    {
      id: 1,
      prompt: 'What is Newton second law of motion in short?',
      check: (plan: ReturnType<typeof buildAdaptivePlan>) => {
        assert.equal(plan.renderFormat, 'direct_answer');
      },
    },
    {
      id: 2,
      prompt: 'Explain the working of an electric motor with a diagram',
      check: (plan: ReturnType<typeof buildAdaptivePlan>) => {
        assert.equal(plan.visual.needsVisual, true);
        assert.equal(plan.visual.interactivePreset, 'electric_motor');
      },
    },
    {
      id: 3,
      prompt: 'Explain photosynthesis step by step with labeled diagram',
      check: (plan: ReturnType<typeof buildAdaptivePlan>) => {
        assert.equal(plan.visual.needsVisual, true);
        assert.equal(plan.visual.interactivePreset, 'photosynthesis');
      },
    },
    {
      id: 4,
      prompt: 'Solve 2x^2 - 5x + 2 = 0 step by step',
      check: (plan: ReturnType<typeof buildAdaptivePlan>) => {
        assert.equal(plan.renderFormat, 'math_solution');
      },
    },
    {
      id: 5,
      prompt: 'Draw a graph of y = x^2 from -4 to 4',
      check: (plan: ReturnType<typeof buildAdaptivePlan>) => {
        assert.equal(plan.visual.needsVisual, true);
        assert.equal(plan.visual.visualType, 'math_graph');
      },
    },
    {
      id: 6,
      prompt: 'Write a formal leave application to the principal for 2 days sick leave',
      check: (plan: ReturnType<typeof buildAdaptivePlan>) => {
        assert.equal(plan.renderFormat, 'correspondence');
      },
    },
    {
      id: 7,
      prompt: 'Compare mitosis vs meiosis in a clear table',
      check: (plan: ReturnType<typeof buildAdaptivePlan>) => {
        assert.equal(plan.renderFormat, 'table');
      },
    },
    {
      id: 8,
      prompt: 'Create a 20 marks Grade 5 Fractions worksheet without answers',
      check: (plan: ReturnType<typeof buildAdaptivePlan>) => {
        assert.equal(plan.renderFormat, 'assessment');
        assert.equal(plan.overrides.omitAnswers, true);
      },
    },
    {
      id: 9,
      prompt: 'Write a well structured essay on renewable energy for Grade 9',
      check: (plan: ReturnType<typeof buildAdaptivePlan>) => {
        assert.equal(plan.renderFormat, 'prose_blocks');
      },
    },
    {
      id: 10,
      prompt: 'Translate into Urdu: Water is essential for all living organisms.',
      check: (plan: ReturnType<typeof buildAdaptivePlan>) => {
        assert.equal(plan.renderFormat, 'translation');
        assert.equal(plan.language, 'Urdu');
      },
    },
  ];

  for (const item of tenQuestions) {
    const plan = buildAdaptivePlan({ prompt: item.prompt });
    item.check(plan);
    console.log(
      `[Q${item.id}/10 OK] "${item.prompt.slice(0, 42)}..." -> format=${plan.renderFormat}, visual=${plan.visual.needsVisual ? plan.visual.visualType : 'none'}`
    );
  }

  // ------------------------------------------------------------------
  // 2. Sliding-Window Rate Limiter Verification
  // ------------------------------------------------------------------
  const limiter = new SlidingWindowRateLimiter(60_000, 3);
  const t0 = 1_700_000_000_000;
  assert.equal(limiter.check('ai:127.0.0.1', t0).allowed, true);
  assert.equal(limiter.check('ai:127.0.0.1', t0 + 100).allowed, true);
  assert.equal(limiter.check('ai:127.0.0.1', t0 + 200).allowed, true);
  const blocked = limiter.check('ai:127.0.0.1', t0 + 300);
  assert.equal(blocked.allowed, false);
  assert.ok(blocked.retryAfterSeconds >= 1);
  // Different IP remains unaffected
  assert.equal(limiter.check('ai:10.0.0.2', t0 + 300).allowed, true);
  // Resets after 60s window
  assert.equal(limiter.check('ai:127.0.0.1', t0 + 61_000).allowed, true);
  console.log('[PASS] Rate limiter burst protection + per-IP isolation + window recovery');

  // ------------------------------------------------------------------
  // 3. Non-Personal Concept Cache Isolation & TTL Verification
  // ------------------------------------------------------------------
  assert.equal(
    isEligibleForConceptCache({ prompt: 'Explain Newton first law' }),
    true,
    'Public concept explanation must be eligible for concept cache'
  );
  assert.equal(
    isEligibleForConceptCache({ prompt: 'Explain Newton first law', hasImages: true }),
    false,
    'Uploaded photos must NEVER enter shared concept cache'
  );
  assert.equal(
    isEligibleForConceptCache({
      prompt: 'Create quiz from Chapter 2',
      selectedSource: DEMO_KNOWLEDGE_CATALOG[0],
    }),
    false,
    'Institution/textbook grounded prompts must NEVER enter shared concept cache'
  );
  assert.equal(
    isEligibleForConceptCache({
      prompt: 'Explain photosynthesis',
      preferences: { displayName: 'Ayesha Khan' },
    }),
    false,
    'Prompts carrying teacher PII preferences must NEVER enter shared cache'
  );
  assert.equal(
    isEligibleForConceptCache({
      prompt: 'Write a leave application to the Principal from Ali',
    }),
    false,
    'Personal correspondence prompts must NEVER enter shared cache'
  );

  const keyA = buildResourceCacheKey({ prompt: '  Explain   Ohms Law ', explanationDepth: 'school' });
  const keyB = buildResourceCacheKey({ prompt: 'explain ohms law', explanationDepth: 'school' });
  assert.equal(keyA, keyB, 'Canonical cache key normalizes spacing and case');

  resourceConceptCache.clear();
  resourceConceptCache.set(
    keyA,
    {
      status: 'ready',
      extractedParams: {
        grade: 'Grade 10',
        subject: 'Physics',
        board: 'General',
        textbook: 'None',
        chaptersOrTopics: "Ohm's Law",
        difficulty: 'Medium',
        totalMarks: 0,
        questionFormats: [],
        documentType: 'Explanation',
        language: 'English',
      },
    },
    t0
  );
  assert.ok(resourceConceptCache.get(keyA, t0 + 5000));
  assert.equal(resourceConceptCache.get(keyA, t0 + 31 * 60 * 1000), null, 'Cache entry expires cleanly after TTL');
  console.log('[PASS] Concept cache excludes PII/photos/sources and honors canonical keys + TTL');

  // ------------------------------------------------------------------
  // 4. Zero-PII Genius Card + Interactive Challenge Grading Check
  // ------------------------------------------------------------------
  const createdCard = createShareCard({
    cardType: 'formula_card',
    title: 'Quadratic Formula Reference',
    subject: 'Mathematics',
    grade: 'Grade 10',
    keySummary: 'Finds the roots of ax^2 + bx + c = 0 cleanly.',
    formulaOrHighlight: 'x = (-b ± √(b² - 4ac)) / (2a)',
    challengeQuestion: {
      prompt: 'What is the discriminant of ax^2 + bx + c = 0?',
      type: 'short_answer',
      correctAnswer: 'b^2 - 4ac',
      explanation: 'The discriminant Δ = b² - 4ac determines the nature of the roots.',
    },
    // Inject extra PII keys to prove allowlist strips them
    ...({ userId: 'secret-123', email: 'teacher@school.edu.pk', schoolName: 'Beacon School' } as Record<string, unknown>),
  });
  const retrieved = getShareCardByToken(createdCard.shareToken);
  assert.ok(retrieved);
  const serialized = JSON.stringify(retrieved);
  assert.equal(serialized.includes('secret-123'), false);
  assert.equal(serialized.includes('teacher@school.edu.pk'), false);
  assert.equal(serialized.includes('Beacon School'), false);
  assert.equal(
    evaluateQuizAnswer(
      {
        id: 'c1',
        number: 1,
        type: 'short_answer',
        prompt: retrieved.challengeQuestion!.prompt,
        correctAnswer: retrieved.challengeQuestion!.correctAnswer,
        acceptedKeywords: ['b^2', '4ac'],
        explanation: retrieved.challengeQuestion!.explanation,
        conceptTag: 'Discriminant',
      },
      'b^2 - 4ac'
    ),
    true
  );
  console.log('[PASS] Genius Card PII sanitization + Challenge grading verified');

  // ------------------------------------------------------------------
  // 5. Supabase 21-Table Schema & Complete RLS Coverage Audit
  // ------------------------------------------------------------------
  const schemaPath = path.resolve(process.cwd(), 'supabase/schema.sql');
  const schemaSql = fs.readFileSync(schemaPath, 'utf8');
  const expectedTables = [
    'schools',
    'users',
    'teacher_profiles',
    'permissions_consent',
    'textbooks',
    'chapters',
    'documents',
    'source_references',
    'verification_records',
    'generated_resources',
    'community_posts',
    'comments',
    'votes',
    'reports',
    'usage_subscriptions',
    'learning_sessions',
    'question_history',
    'quiz_attempts',
    'weak_topics',
    'genius_cards',
    'concept_cache',
  ];

  for (const table of expectedTables) {
    assert.ok(
      new RegExp(`create table if not exists public\\.${table}\\b`, 'i').test(schemaSql),
      `Missing table definition: public.${table}`
    );
    assert.ok(
      new RegExp(`alter table public\\.${table} enable row level security`, 'i').test(schemaSql),
      `Missing RLS enablement on public.${table}`
    );
    assert.ok(
      new RegExp(`on public\\.${table}\\b`, 'i').test(schemaSql),
      `Missing RLS create policy on public.${table}`
    );
  }
  console.log(`[PASS] Verified all ${expectedTables.length} Supabase tables have RLS enabled & policies`);

  console.log('\nALL PHASE 7 E2E & SECURITY BENCHMARK CHECKS PASSED.');
}

runBenchmark().catch((err) => {
  console.error('Benchmark failed:', err);
  process.exit(1);
});
