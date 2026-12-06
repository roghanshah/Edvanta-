import assert from 'node:assert/strict';
import {
  EdvantaAiError,
  FALLBACK_GEMINI_MODEL,
  PRIMARY_GEMINI_MODEL,
  type GenerateContentExecutor,
} from '../src/server/geminiService.ts';
import { generateInteractiveQuiz } from '../src/server/quizService.ts';
import {
  EMPTY_LEARNING_PROGRESS,
  applyQuizAttempt,
  applyTopicExplored,
  clearStoredLearningProgress,
  computeLearningSummary,
} from '../src/services/learningProgressService.ts';
import { evaluateQuizAnswer, gradeQuizSubmission } from '../src/utils/quizGrading.ts';
import type { AcademicResource } from '../src/types/edvanta.ts';

const MOCK_QUIZ_RESPONSE = JSON.stringify({
  topic: "Newton's Second Law",
  subject: 'Physics',
  grade: 'Grade 9',
  questions: [
    {
      type: 'mcq',
      prompt: 'Which formula expresses Newton’s Second Law of Motion?',
      options: ['A. F = ma', 'B. v = u + at', 'C. E = mc²', 'D. P = VI'],
      correctAnswer: 'A',
      explanation: 'Force equals mass multiplied by acceleration (F = ma).',
      conceptTag: 'Force-Mass Relationship',
    },
    {
      type: 'true_false',
      prompt: 'Doubling the net force while keeping mass constant doubles the acceleration.',
      options: ['True', 'False'],
      correctAnswer: 'True',
      explanation: 'Acceleration is directly proportional to net force when mass stays constant.',
      conceptTag: 'Proportional Acceleration',
    },
    {
      type: 'short_answer',
      prompt: 'Calculate the force needed to accelerate a 4 kg box at 3 m/s².',
      correctAnswer: '12 N',
      acceptedKeywords: ['12', '12 N'],
      explanation: 'F = m × a = 4 kg × 3 m/s² = 12 N.',
      conceptTag: 'Force Calculation',
    },
  ],
});

async function runTests() {
  // Test 1: Primary quiz generation normalizes prefixed MCQ options & letter answers
  {
    const quiz = await generateInteractiveQuiz(
      {
        topic: "Newton's Second Law",
        subject: 'Physics',
        grade: 'Grade 9',
        difficulty: 'Medium',
        questionCount: 3,
      },
      {
        executor: async () => ({ text: MOCK_QUIZ_RESPONSE }),
        silentLogs: true,
      }
    );

    assert.equal(quiz.questions.length, 3);
    assert.equal(quiz.modelUsed, PRIMARY_GEMINI_MODEL);
    assert.equal(quiz.usedFallback, false);
    assert.equal(quiz.questions[0].options?.[0], 'F = ma');
    assert.equal(quiz.questions[0].correctAnswer, 'F = ma');
    assert.equal(quiz.questions[1].type, 'true_false');
    assert.equal(quiz.questions[2].type, 'short_answer');
    console.log('PASS [Quiz 1]: Interactive quiz normalized MCQ options, letter answer, True/False, and Short Answer.');
  }

  // Test 2: Quiz generation falls back to gemini-3.1-flash-lite on primary HTTP 503
  {
    const calls: string[] = [];
    const mockExecutor: GenerateContentExecutor = async ({ model }) => {
      calls.push(model);
      if (model === PRIMARY_GEMINI_MODEL) {
        const err = new Error('503 Overloaded') as Error & { status: number };
        err.status = 503;
        throw err;
      }
      return { text: MOCK_QUIZ_RESPONSE };
    };

    const quiz = await generateInteractiveQuiz(
      { topic: 'Force and Motion', difficulty: 'Hard', questionCount: 4 },
      {
        executor: mockExecutor,
        sleep: async () => {},
        baseDelayMs: 5,
        maxAttempts: 2,
        silentLogs: true,
      }
    );

    assert.equal(quiz.modelUsed, FALLBACK_GEMINI_MODEL);
    assert.equal(quiz.usedFallback, true);
    assert.deepEqual(calls, [PRIMARY_GEMINI_MODEL, PRIMARY_GEMINI_MODEL, FALLBACK_GEMINI_MODEL]);
    console.log('PASS [Quiz 2]: Interactive quiz endpoint falls back cleanly on primary 503.');
  }

  // Test 3: Empty topic rejects with clear non-retryable EdvantaAiError
  {
    await assert.rejects(
      () => generateInteractiveQuiz({ topic: '   ' }),
      (err: unknown) => err instanceof EdvantaAiError && err.code === 'MISSING_QUIZ_TOPIC'
    );
    console.log('PASS [Quiz 3]: Empty quiz topic rejected cleanly.');
  }

  // Test 4: Deterministic grading for MCQ, True/False, Short Answer, and Retry-Incorrect subset
  {
    const quiz = await generateInteractiveQuiz(
      { topic: "Newton's Second Law", difficulty: 'Medium', questionCount: 3 },
      { executor: async () => ({ text: MOCK_QUIZ_RESPONSE }), silentLogs: true }
    );

    const qMcq = quiz.questions[0];
    const qTf = quiz.questions[1];
    const qShort = quiz.questions[2];

    assert.equal(evaluateQuizAnswer(qMcq, 'F = ma'), true);
    assert.equal(evaluateQuizAnswer(qTf, 'true'), true);
    assert.equal(evaluateQuizAnswer(qShort, '12'), true);
    assert.equal(evaluateQuizAnswer(qShort, '99 N'), false);

    const graded = gradeQuizSubmission(quiz, {
      [qMcq.id]: 'F = ma',
      [qTf.id]: 'False',
      [qShort.id]: '12 N',
    });

    assert.equal(graded.score, 2);
    assert.equal(graded.total, 3);
    assert.equal(graded.accuracyPercent, 67);
    assert.deepEqual(graded.incorrectQuestionIds, [qTf.id]);
    assert.deepEqual(graded.weakConcepts, ['Proportional Acceleration']);

    // Retry incorrect subset
    const retried = gradeQuizSubmission(
      quiz,
      { [qTf.id]: 'True' },
      graded.incorrectQuestionIds
    );
    assert.equal(retried.score, 1);
    assert.equal(retried.total, 1);
    assert.equal(retried.accuracyPercent, 100);
    assert.deepEqual(retried.weakConcepts, []);
    console.log('PASS [Quiz 4]: Grading, weak concept detection, and retry-incorrect subset verified.');
  }

  // Test 5: Learning Progress tracking, weak topic aggregation, and consent clear
  {
    const dummyResource = {
      id: 'res-1',
      title: "Newton's Second Law",
      subtitle: 'Physics',
      intent: 'detailed_explanation',
      renderFormat: 'prose_blocks',
      audience: 'student',
      extractedParams: {
        grade: 'Grade 9',
        subject: 'Physics',
        board: 'PCTB',
        textbook: 'General',
        chaptersOrTopics: "Newton's Second Law",
        difficulty: 'Medium',
        totalMarks: 0,
        questionFormats: [],
        documentType: 'Explanation',
        language: 'English',
      },
      instructions: [],
      learningObjectives: [],
      sections: [],
      answerKey: [],
      markingSchemeNotes: '',
      groundingLevel: 'general_curriculum_draft',
      groundingSourceId: null,
      groundingSourceLabel: null,
      groundingNotice: '',
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    } as AcademicResource;

    let state = applyTopicExplored(EMPTY_LEARNING_PROGRESS, dummyResource);
    state = applyQuizAttempt(state, {
      id: 'att-1',
      quizId: 'quiz-1',
      topic: "Newton's Second Law",
      subject: 'Physics',
      grade: 'Grade 9',
      difficulty: 'Medium',
      score: 2,
      total: 3,
      accuracyPercent: 67,
      weakConcepts: ['Proportional Acceleration'],
      completedAt: new Date().toISOString(),
    });

    const summary = computeLearningSummary(state);
    assert.equal(summary.topicsCount, 1);
    assert.equal(summary.quizzesCompleted, 1);
    assert.equal(summary.averageAccuracy, 67);
    assert.equal(summary.weakTopics.length, 1);
    assert.equal(summary.weakTopics[0].concept, 'Proportional Acceleration');

    const cleared = clearStoredLearningProgress();
    assert.equal(cleared.consentTrackProgress, false);
    assert.equal(cleared.topicsExplored.length, 0);
    assert.equal(cleared.quizHistory.length, 0);
    console.log('PASS [Quiz 5]: Learning progress mastery, weak topic summary, and progress wipe verified.');
  }

  console.log('ALL 5 QUIZ & LEARNING PROGRESS TESTS PASSED');
}

runTests().catch((err) => {
  console.error('Quiz & learning test failed:', err);
  process.exit(1);
});
