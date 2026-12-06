import assert from 'node:assert/strict';
import {
  createShareCard,
  getShareCardByToken,
} from '../src/server/shareCardService.ts';
import {
  buildGeniusCardDraftFromResource,
  buildMilestoneCardDraft,
} from '../src/utils/geniusCardBuilder.ts';
import type { AcademicResource, LearningProgressState } from '../src/types/edvanta.ts';

async function runTests() {
  // Test 1: createShareCard strips all PII and retrieves via valid shareToken
  {
    const maliciousInput = {
      cardType: 'concept_card',
      title: 'How Electric Motors Work',
      subject: 'Physics',
      grade: 'Grade 10',
      keySummary: 'Current in a magnetic field experiences Lorentz force creating rotational torque.',
      formulaOrHighlight: 'F = B · I · L · sin(θ)',
      bulletPoints: [
        'Stator magnets create a steady magnetic field.',
        'Armature carries current through the coil.',
        'Split-ring commutator reverses current each half turn.',
        'Fourth point should be clamped away.',
      ],
      challengeQuestion: {
        prompt: 'What reverses current direction in a DC motor?',
        type: 'mcq' as const,
        options: ['Split-ring commutator', 'Voltmeter', 'Transformer', 'Diode'],
        correctAnswer: 'Split-ring commutator',
        explanation: 'The split-ring commutator reverses coil current every 180°.',
      },
      // Injected PII fields that MUST never appear in stored/returned card
      email: 'student@example.com',
      displayName: 'Ali Raza',
      schoolName: 'Lahore Public School',
      city: 'Lahore',
      userId: 'usr-12345',
    };

    const created = createShareCard(
      maliciousInput as unknown as Parameters<typeof createShareCard>[0]
    );

    assert.match(created.shareToken, /^[A-Za-z0-9_-]{6,32}$/);
    assert.equal(created.bulletPoints.length, 3);
    assert.equal(created.challengeQuestion?.correctAnswer, 'Split-ring commutator');

    const serialized = JSON.stringify(created);
    assert.ok(!serialized.includes('student@example.com'), 'Must strip email PII');
    assert.ok(!serialized.includes('Ali Raza'), 'Must strip displayName PII');
    assert.ok(!serialized.includes('Lahore Public School'), 'Must strip schoolName PII');
    assert.ok(!serialized.includes('usr-12345'), 'Must strip userId PII');

    const fetched = getShareCardByToken(created.shareToken);
    assert.deepEqual(fetched, created);
    console.log('PASS [Card 1]: createShareCard creates token, strips all PII, clamps bullets, and retrieves card.');
  }

  // Test 2: Invalid/unknown tokens return null and missing summary throws
  {
    assert.equal(getShareCardByToken('../etc/passwd'), null);
    assert.equal(getShareCardByToken('nonexistent-token'), null);
    assert.equal(getShareCardByToken('ab'), null);

    assert.throws(() =>
      createShareCard({
        title: '',
        keySummary: 'Missing title',
      })
    );
    console.log('PASS [Card 2]: Token traversal/unknown checks and empty validation verified.');
  }

  // Test 3: buildGeniusCardDraftFromResource & buildMilestoneCardDraft create clean drafts without PII
  {
    const mathResource: AcademicResource = {
      id: 'res-math-1',
      title: 'Quadratic Formula Solution',
      subtitle: 'Mathematics · Algebra',
      intent: 'mathematical_problem',
      renderFormat: 'math_solution',
      audience: 'student',
      extractedParams: {
        grade: 'Grade 9',
        subject: 'Mathematics',
        board: 'PCTB',
        textbook: 'General',
        chaptersOrTopics: 'Quadratic Equations',
        difficulty: 'Medium',
        totalMarks: 0,
        questionFormats: [],
        documentType: 'Math Solution',
        language: 'English',
      },
      mathSolution: {
        given: ['2x² - 7x + 3 = 0'],
        required: 'Solve for x',
        formula: 'x = (-b ± √(b² - 4ac)) / (2a)',
        steps: ['a = 2, b = -7, c = 3', 'Discriminant = 49 - 24 = 25', 'x = 3 or x = 1/2'],
        finalAnswer: 'x = 3, x = 0.5',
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
    };

    const draft = buildGeniusCardDraftFromResource(mathResource);
    assert.equal(draft.cardType, 'formula_card');
    assert.equal(draft.formulaOrHighlight, 'x = (-b ± √(b² - 4ac)) / (2a)');
    assert.equal(draft.bulletPoints.length, 3);

    const progressState: LearningProgressState = {
      consentTrackProgress: false,
      topicsExplored: [
        {
          key: 'mathematics::quadratic equations',
          topic: 'Quadratic Equations',
          subject: 'Mathematics',
          grade: 'Grade 9',
          exploredCount: 2,
          quizAttempts: 1,
          bestScorePercent: 100,
          latestScorePercent: 100,
          weakConcepts: [],
          lastActivityAt: new Date().toISOString(),
        },
      ],
      quizHistory: [
        {
          id: 'att-1',
          quizId: 'quiz-1',
          topic: 'Quadratic Equations',
          subject: 'Mathematics',
          grade: 'Grade 9',
          difficulty: 'Medium',
          score: 4,
          total: 4,
          accuracyPercent: 100,
          weakConcepts: [],
          completedAt: new Date().toISOString(),
        },
      ],
    };

    const milestone = buildMilestoneCardDraft(progressState);
    assert.equal(milestone.cardType, 'study_milestone');
    assert.ok(milestone.keySummary.includes('4/4 (100%)'));
    console.log('PASS [Card 3]: Resource card and study milestone draft builders verified.');
  }

  console.log('ALL 3 GENIUS CARD & SHARE TESTS PASSED');
}

runTests().catch((err) => {
  console.error('Genius card test failed:', err);
  process.exit(1);
});
