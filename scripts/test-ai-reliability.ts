import assert from 'node:assert/strict';
import {
  EdvantaAiError,
  FALLBACK_GEMINI_MODEL,
  PRIMARY_GEMINI_MODEL,
  generateAcademicResource,
  reviseAcademicResource,
  type GenerateContentExecutor,
} from '../src/server/geminiService.ts';

const VALID_GENERATED_JSON = JSON.stringify({
  status: 'ready',
  clarificationQuestion: '',
  intent: 'worksheet',
  renderFormat: 'assessment',
  audience: 'teacher',
  assumptionsNote: '',
  extractedParams: {
    grade: 'Grade 5',
    subject: 'Mathematics',
    board: 'PCTB',
    textbook: 'General Curriculum',
    chaptersOrTopics: 'Fractions',
    difficulty: 'Medium',
    totalMarks: 10,
    questionFormats: ['MCQ', 'Short Question'],
    documentType: 'Worksheet',
    language: 'English',
  },
  title: 'Grade 5 Fractions Worksheet',
  subtitle: 'Mathematics · Medium Difficulty',
  instructions: ['Answer all questions carefully.'],
  learningObjectives: ['Add and compare unlike fractions.'],
  sections: [
    {
      title: 'Section A: MCQs',
      instructions: 'Choose the correct option.',
      sectionMarks: 2,
      questions: [
        {
          number: 1,
          format: 'MCQ',
          prompt: 'Which fraction is equivalent to 1/2?',
          marks: 2,
          options: ['2/4', '1/3', '3/4', '2/5'],
          competencyTag: 'Conceptual Understanding',
        },
      ],
    },
  ],
  answerKey: [
    {
      questionNumber: '1',
      answer: 'A (2/4)',
      markingNote: '2 marks for correct choice',
    },
  ],
  markingSchemeNotes: 'Award full marks for correct simplified answers.',
});

async function runTests() {
  // Test 1: Primary returns HTTP 503 across 3 retries -> automatic fallback to gemini-3.1-flash-lite succeeds
  {
    const calls: string[] = [];
    const delays: number[] = [];

    const mockExecutor: GenerateContentExecutor = async ({ model }) => {
      calls.push(model);
      if (model === PRIMARY_GEMINI_MODEL) {
        const err = new Error('{"error":{"code":503,"message":"Model overloaded","status":"UNAVAILABLE"}}') as Error & {
          status: number;
        };
        err.status = 503;
        throw err;
      }
      return { text: VALID_GENERATED_JSON };
    };

    const res = await generateAcademicResource(
      { prompt: 'Create a Grade 5 Math worksheet on fractions, 10 marks' },
      {
        executor: mockExecutor,
        sleep: async (ms) => {
          delays.push(ms);
        },
        baseDelayMs: 10,
        maxAttempts: 3,
        silentLogs: true,
      }
    );

    assert.equal(res.status, 'ready');
    assert.equal(res.modelUsed, FALLBACK_GEMINI_MODEL);
    assert.equal(res.usedFallback, true);
    assert.equal(res.resource?.title, 'Grade 5 Fractions Worksheet');
    assert.deepEqual(calls, [
      PRIMARY_GEMINI_MODEL,
      PRIMARY_GEMINI_MODEL,
      PRIMARY_GEMINI_MODEL,
      FALLBACK_GEMINI_MODEL,
    ]);
    assert.equal(delays.length, 2, 'Primary should wait between 3 retry attempts (2 sleeps)');
    console.log('PASS [Test 1]: Primary HTTP 503 retries (3 attempts) -> automatic fallback succeeded.');
  }

  // Test 2: Respect Retry-After header on HTTP 429 before succeeding on attempt 2
  {
    let attempt = 0;
    const delays: number[] = [];

    const mockExecutor: GenerateContentExecutor = async () => {
      attempt += 1;
      if (attempt === 1) {
        const err = new Error('Rate limited') as Error & {
          status: number;
          headers: Record<string, string>;
        };
        err.status = 429;
        err.headers = { 'retry-after': '2' };
        throw err;
      }
      return { text: VALID_GENERATED_JSON };
    };

    const res = await generateAcademicResource(
      { prompt: 'Grade 5 Math fractions quiz' },
      {
        executor: mockExecutor,
        sleep: async (ms) => {
          delays.push(ms);
        },
        baseDelayMs: 50,
        maxAttempts: 3,
      }
    );

    assert.equal(res.status, 'ready');
    assert.equal(res.modelUsed, PRIMARY_GEMINI_MODEL);
    assert.equal(res.usedFallback, false);
    assert.deepEqual(delays, [2000], 'Should respect Retry-After: 2 seconds -> 2000ms');
    console.log('PASS [Test 2]: Retry-After header respected on HTTP 429 and recovered on primary.');
  }

  // Test 3: Non-retryable authentication failure (403) fails immediately without retries or fallback
  {
    const calls: string[] = [];
    const mockExecutor: GenerateContentExecutor = async ({ model }) => {
      calls.push(model);
      const err = new Error('{"error":{"code":403,"message":"API_KEY_INVALID AIzaSyFakeKey123"}}') as Error & {
        status: number;
      };
      err.status = 403;
      throw err;
    };

    await assert.rejects(
      () =>
        generateAcademicResource(
          { prompt: 'Grade 6 Science worksheet' },
          {
            executor: mockExecutor,
            sleep: async () => {},
            baseDelayMs: 10,
            maxAttempts: 3,
          }
        ),
      (err: unknown) => {
        assert.ok(err instanceof EdvantaAiError);
        assert.equal(err.statusCode, 403);
        assert.equal(err.retryable, false);
        assert.ok(!err.message.includes('{'), 'Error message must not leak raw JSON');
        assert.ok(!err.message.includes('AIza'), 'Error message must not leak key fragments');
        return true;
      }
    );

    assert.deepEqual(calls, [PRIMARY_GEMINI_MODEL], 'Must not retry or fallback on 403 auth failure');
    console.log('PASS [Test 3]: Non-retryable 403 auth error failed immediately with friendly sanitized message.');
  }

  // Test 4: Both primary and fallback return HTTP 503 -> graceful friendly failure, zero fabricated output
  {
    const calls: string[] = [];
    const mockExecutor: GenerateContentExecutor = async ({ model }) => {
      calls.push(model);
      const err = new Error('{"error":{"code":503,"status":"UNAVAILABLE"}}') as Error & {
        status: number;
      };
      err.status = 503;
      throw err;
    };

    await assert.rejects(
      () =>
        generateAcademicResource(
          { prompt: 'Grade 8 English comprehension' },
          {
            executor: mockExecutor,
            sleep: async () => {},
            baseDelayMs: 10,
            maxAttempts: 3,
            silentLogs: true,
          }
        ),
      (err: unknown) => {
        assert.ok(err instanceof EdvantaAiError);
        assert.equal(err.statusCode, 503);
        assert.equal(err.retryable, true);
        assert.ok(!err.message.includes('{'), 'Must not expose raw JSON error blob');
        return true;
      }
    );

    assert.deepEqual(calls, [
      PRIMARY_GEMINI_MODEL,
      PRIMARY_GEMINI_MODEL,
      PRIMARY_GEMINI_MODEL,
      FALLBACK_GEMINI_MODEL,
      FALLBACK_GEMINI_MODEL,
      FALLBACK_GEMINI_MODEL,
    ]);
    console.log('PASS [Test 4]: Total outage across primary & fallback failed gracefully with friendly retryable error.');
  }

  // Test 5: Revision endpoint also supports automatic fallback on primary 503
  {
    const initial = await generateAcademicResource(
      { prompt: 'Grade 5 Math fractions' },
      {
        executor: async () => ({ text: VALID_GENERATED_JSON }),
      }
    );
    assert.ok(initial.resource);

    const revisionCalls: string[] = [];
    const revised = await reviseAcademicResource(
      initial.resource,
      'Make it more difficult',
      {
        executor: async ({ model }) => {
          revisionCalls.push(model);
          if (model === PRIMARY_GEMINI_MODEL) {
            const err = new Error('503 Unavailable') as Error & { status: number };
            err.status = 503;
            throw err;
          }
          return { text: VALID_GENERATED_JSON };
        },
        sleep: async () => {},
        baseDelayMs: 10,
        maxAttempts: 2,
        silentLogs: true,
      }
    );

    assert.equal(revised.status, 'ready');
    assert.equal(revised.modelUsed, FALLBACK_GEMINI_MODEL);
    assert.equal(revised.usedFallback, true);
    assert.deepEqual(revisionCalls, [
      PRIMARY_GEMINI_MODEL,
      PRIMARY_GEMINI_MODEL,
      FALLBACK_GEMINI_MODEL,
    ]);
    console.log('PASS [Test 5]: Revision flow falls back cleanly on primary HTTP 503.');
  }

  console.log('ALL 5 RELIABILITY TESTS PASSED');
}

runTests().catch((err) => {
  console.error('Reliability test failed:', err);
  process.exit(1);
});
