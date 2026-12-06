import assert from 'node:assert/strict';
import {
  assembleAdaptivePrompt,
  buildAdaptivePlan,
  detectSubjectDomain,
  resolveExplanationDepth,
  validateAndNormalizeAdaptiveOutput,
} from '../src/server/adaptiveEngine.ts';
import {
  generateAcademicResource,
  reviseAcademicResource,
  type GenerateContentExecutor,
} from '../src/server/geminiService.ts';
import type { KnowledgeSource } from '../src/types/edvanta.ts';

function runAdaptiveTests() {
  // 1. Short Question -> direct_answer (NOT forced into a worksheet)
  {
    const plan = buildAdaptivePlan({ prompt: 'What is photosynthesis? Give a short answer.' });
    assert.equal(plan.intent, 'short_answer');
    assert.equal(plan.renderFormat, 'direct_answer');
    assert.equal(plan.language, 'English');

    const resource = validateAndNormalizeAdaptiveOutput({
      plan,
      parsed: {
        title: 'Photosynthesis',
        subtitle: 'Science',
        extractedParams: {
          grade: 'General',
          subject: 'Science',
          board: 'General',
          textbook: 'General Curriculum',
          chaptersOrTopics: 'Photosynthesis',
          difficulty: 'Easy',
          totalMarks: 0,
          questionFormats: [],
          documentType: 'Short Answer',
          language: 'English',
        },
        directAnswer:
          'Here is the answer: Photosynthesis is the process by which green plants convert sunlight, water, and carbon dioxide into glucose and oxygen.',
      },
    });

    assert.equal(resource.renderFormat, 'direct_answer');
    assert.ok(
      resource.directAnswer?.startsWith('Photosynthesis is the process'),
      'Filler opener ("Here is the answer:") must be stripped cleanly'
    );
    assert.equal(resource.sections.length, 0);
    assert.equal(resource.answerKey.length, 0);
    console.log('PASS [Adaptive 1]: Short question uses direct_answer without filler or worksheet bloat.');
  }

  // 2. Formal Application -> correspondence
  {
    const plan = buildAdaptivePlan({
      prompt: 'Write a formal sick leave application to the Principal for 2 days.',
    });
    assert.equal(plan.intent, 'application');
    assert.equal(plan.renderFormat, 'correspondence');

    const resource = validateAndNormalizeAdaptiveOutput({
      plan,
      parsed: {
        title: 'Application for Sick Leave',
        subtitle: 'Formal Correspondence',
        extractedParams: {
          grade: 'General',
          subject: 'English',
          board: 'General',
          textbook: 'General Curriculum',
          chaptersOrTopics: 'Sick Leave',
          difficulty: 'Medium',
          totalMarks: 0,
          questionFormats: [],
          documentType: 'Application',
          language: 'English',
        },
        correspondence: {
          date: '18 November 2026',
          recipient: 'The Principal, Model High School',
          subjectLine: 'Application for Two Days Sick Leave',
          salutation: 'Respected Sir/Madam,',
          bodyParagraphs: [
            'Certainly! With due respect, I state that I am suffering from high fever and cannot attend school.',
          ],
          closing: 'Yours obediently,',
          signaturePlaceholder: '[Student Name, Class & Roll No.]',
        },
      },
    });

    assert.equal(resource.renderFormat, 'correspondence');
    assert.ok(resource.correspondence);
    assert.ok(resource.correspondence.bodyParagraphs[0].startsWith('With due respect'));
    console.log('PASS [Adaptive 2]: Application uses structured correspondence layout.');
  }

  // 3. Essay -> prose_blocks & removes unrequested bullets
  {
    const plan = buildAdaptivePlan({ prompt: 'Write an essay on Discipline for Grade 8 students.' });
    assert.equal(plan.intent, 'essay');
    assert.equal(plan.renderFormat, 'prose_blocks');
    assert.equal(plan.gradeBand, 'grade_6_8');

    const resource = validateAndNormalizeAdaptiveOutput({
      plan,
      parsed: {
        title: 'The Value of Discipline',
        subtitle: 'Grade 8 English Essay',
        extractedParams: {
          grade: 'Grade 8',
          subject: 'English',
          board: 'General',
          textbook: 'General Curriculum',
          chaptersOrTopics: 'Discipline',
          difficulty: 'Medium',
          totalMarks: 0,
          questionFormats: [],
          documentType: 'Essay',
          language: 'English',
        },
        blocks: [
          { type: 'heading', heading: 'Introduction' },
          { type: 'paragraph', text: 'Discipline is the foundation of personal and academic success.' },
          {
            type: 'bullet_list',
            items: ['It builds consistency.', 'It helps students manage time effectively.'],
          },
        ],
      },
    });

    assert.equal(resource.renderFormat, 'prose_blocks');
    assert.ok(
      resource.blocks?.every((b) => b.type !== 'bullet_list'),
      'Essay should convert unrequested bullet_list blocks into narrative paragraphs'
    );
    console.log('PASS [Adaptive 3]: Essay uses prose_blocks without unrequested bullets.');
  }

  // 4. Lesson Plan -> lesson_plan
  {
    const plan = buildAdaptivePlan({
      prompt: 'Create a 40-minute Grade 5 Science lesson plan on States of Matter.',
    });
    assert.equal(plan.intent, 'lesson_plan');
    assert.equal(plan.renderFormat, 'lesson_plan');
    assert.equal(plan.gradeBand, 'grade_3_5');
    console.log('PASS [Adaptive 4]: Lesson plan classifies accurately with Grade 3-5 band.');
  }

  // 5. Mathematical Problem -> math_solution
  {
    const plan = buildAdaptivePlan({
      prompt: 'Solve for Grade 9 Physics: A car moves at 20 m/s for 15 seconds. Find distance covered.',
    });
    assert.equal(plan.intent, 'mathematical_problem');
    assert.equal(plan.renderFormat, 'math_solution');
    assert.equal(plan.gradeBand, 'grade_9_12');
    console.log('PASS [Adaptive 5]: Math/Physics calculation classifies as math_solution.');
  }

  // 6. Science Practical -> science_practical
  {
    const plan = buildAdaptivePlan({
      prompt: 'Write a Grade 10 Chemistry science practical to prepare carbon dioxide gas.',
    });
    assert.equal(plan.intent, 'science_practical');
    assert.equal(plan.renderFormat, 'science_practical');
    console.log('PASS [Adaptive 6]: Science practical uses science_practical format.');
  }

  // 7. Comparison & Explicit Table Override -> table
  {
    const planCompare = buildAdaptivePlan({ prompt: 'Compare mitosis and meiosis.' });
    assert.equal(planCompare.intent, 'comparison');
    assert.equal(planCompare.renderFormat, 'table');

    const planOverride = buildAdaptivePlan({ prompt: 'Explain renewable vs non-renewable energy in table form.' });
    assert.equal(planOverride.renderFormat, 'table');
    console.log('PASS [Adaptive 7]: Comparison and "in table form" select table format.');
  }

  // 8. MCQs without answers + inline leak sanitization
  {
    const plan = buildAdaptivePlan({
      prompt: 'Make 5 Grade 7 History MCQs on the Indus Valley Civilization without answers.',
    });
    assert.equal(plan.intent, 'mcqs');
    assert.equal(plan.renderFormat, 'assessment');
    assert.equal(plan.overrides.omitAnswers, true);

    const resource = validateAndNormalizeAdaptiveOutput({
      plan,
      parsed: {
        title: 'Indus Valley Civilization MCQs',
        subtitle: 'Grade 7 History',
        extractedParams: {
          grade: 'Grade 7',
          subject: 'History',
          board: 'General',
          textbook: 'General Curriculum',
          chaptersOrTopics: 'Indus Valley',
          difficulty: 'Medium',
          totalMarks: 5,
          questionFormats: ['MCQ'],
          documentType: 'MCQs',
          language: 'English',
        },
        sections: [
          {
            title: 'MCQs',
            instructions: 'Choose the best option.',
            sectionMarks: 5,
            questions: [
              {
                number: 1,
                format: 'MCQ',
                prompt: 'Which ancient city had the Great Bath? (Answer: Mohenjo-daro)',
                marks: 1,
                options: ['Mohenjo-daro [correct]', 'Harappa', 'Taxila', 'Mehrgarh'],
              },
            ],
          },
        ],
        answerKey: [{ questionNumber: '1', answer: 'A', markingNote: '1 mark' }],
      },
    });

    assert.equal(resource.answerKey.length, 0, 'answerKey must be empty when omitAnswers is true');
    assert.ok(!resource.sections[0].questions[0].prompt.includes('Answer:'));
    assert.ok(!resource.sections[0].questions[0].options?.[0].includes('[correct]'));
    console.log('PASS [Adaptive 8]: "without answers" hides answerKey and strips inline MCQ answer leaks.');
  }

  // 9. Urdu Language Detection + Prompt Adaptation
  {
    const plan = buildAdaptivePlan({
      prompt: 'Grade 4 ke liye imandari par ek kahani in Urdu likhein with a moral.',
    });
    assert.equal(plan.language, 'Urdu');
    assert.equal(plan.overrides.includeMoral, true);
    assert.equal(plan.gradeBand, 'grade_3_5');

    const { systemInstruction } = assembleAdaptivePrompt({
      prompt: 'Grade 4 ke liye imandari par ek kahani in Urdu likhein with a moral.',
      plan,
    });
    assert.ok(systemInstruction.includes('STRICT URDU'));
    console.log('PASS [Adaptive 9]: Urdu script guidance and moral override detected.');
  }

  // 10. Context Inheritance & Explicit Prompt Override over Profile Defaults
  {
    const plan = buildAdaptivePlan({
      prompt: 'Make a short quiz on fractions for Grade 2.',
      preferences: { consentRemember: true, defaultGrade: 'Grade 9', preferredLanguage: 'English' },
      conversationContext: { grade: 'Grade 6', subject: 'Science' },
    });
    assert.equal(plan.gradeLabel, 'Grade 2', 'Explicit Grade 2 must override Grade 9 profile and Grade 6 context');
    assert.equal(plan.gradeBand, 'kg_2');

    const followUp = buildAdaptivePlan({
      prompt: 'Now summarize the main steps briefly.',
      conversationContext: { grade: 'Grade 7', subject: 'Geography', preferredLanguage: 'Urdu' },
    });
    assert.equal(followUp.gradeLabel, 'Grade 7', 'Follow-up inherits prior conversation grade');
    assert.equal(followUp.language, 'Urdu', 'Follow-up inherits prior language');
    console.log('PASS [Adaptive 10]: Context inheritance and explicit prompt grade override verified.');
  }

  // 11. Phase 2: Subject domain detection & Explanation Depth resolution
  {
    assert.equal(detectSubjectDomain('Explain Ohm law and current in a circuit'), 'physics');
    assert.equal(detectSubjectDomain('How does cellular respiration work in mitochondria?'), 'biology');
    assert.equal(detectSubjectDomain('Balance the chemical equation for oxidation of iron'), 'chemistry');
    assert.equal(detectSubjectDomain('Write a Python recursion algorithm for binary search'), 'computer_science');
    assert.equal(detectSubjectDomain('Causes of the 1857 War of Independence'), 'history');
    assert.equal(detectSubjectDomain('Solve quadratic equation 2x^2 + 5x - 3 = 0'), 'mathematics');

    assert.equal(resolveExplanationDepth('Explain Ohm law in simple terms'), 'school');
    assert.equal(resolveExplanationDepth('Explain Ohm law for board exam prep'), 'exam');
    assert.equal(resolveExplanationDepth('Provide a rigorous university derivation of Maxwell equations'), 'university');
    assert.equal(
      resolveExplanationDepth('Explain gravity', 'exam', 'grade_3_5', { consentRemember: true, preferredDepth: 'school' }),
      'exam'
    );
    console.log('PASS [Adaptive 11-P2]: Subject domain detection and explanation depth resolution verified.');
  }

  // 12. Phase 2: subjectTemplate normalization vs shortLength omission, plus mathSolution alternativeCheck
  {
    const detailedPlan = buildAdaptivePlan({
      prompt: 'Explain Ohm law with worked example for O-Level',
      explanationDepth: 'exam',
    });
    assert.equal(detailedPlan.subjectDomain, 'physics');
    assert.equal(detailedPlan.explanationDepth, 'exam');

    const detailedRes = validateAndNormalizeAdaptiveOutput({
      plan: detailedPlan,
      parsed: {
        title: "Ohm's Law",
        subtitle: 'O-Level Physics',
        extractedParams: {
          grade: 'O-Level',
          subject: 'Physics',
          board: 'Cambridge',
          textbook: 'General',
          chaptersOrTopics: "Ohm's Law",
          difficulty: 'Medium',
          totalMarks: 0,
          questionFormats: [],
          documentType: 'Explanation',
          language: 'English',
        },
        blocks: [{ type: 'paragraph', text: 'Voltage is directly proportional to current at constant temperature.' }],
        subjectTemplate: {
          domain: 'physics',
          keyFormulaOrRule: 'V = I × R',
          unitsAndConditions: 'V in Volts, I in Amperes, R in Ohms (constant temperature)',
          workedExample: {
            problem: 'Find V if I = 2 A and R = 6 Ω.',
            steps: ['V = 2 × 6', 'V = 12 V'],
            result: '12 V',
          },
          commonMistakes: ['Using mA instead of Amperes without converting.'],
        },
      },
    });
    assert.equal(detailedRes.subjectDomain, 'physics');
    assert.equal(detailedRes.explanationDepth, 'exam');
    assert.equal(detailedRes.subjectTemplate?.keyFormulaOrRule, 'V = I × R');
    assert.equal(detailedRes.subjectTemplate?.workedExample?.result, '12 V');

    // Verify shortLength omits subjectTemplate even if model emitted one
    const shortPlan = buildAdaptivePlan({
      prompt: 'Define photosynthesis briefly.',
    });
    const shortRes = validateAndNormalizeAdaptiveOutput({
      plan: shortPlan,
      parsed: {
        title: 'Photosynthesis',
        subtitle: 'Biology',
        extractedParams: {
          grade: 'General',
          subject: 'Biology',
          board: 'General',
          textbook: 'General',
          chaptersOrTopics: 'Photosynthesis',
          difficulty: 'Easy',
          totalMarks: 0,
          questionFormats: [],
          documentType: 'Short Answer',
          language: 'English',
        },
        directAnswer: 'Plants convert sunlight, water, and CO2 into glucose and oxygen.',
        subjectTemplate: {
          domain: 'biology',
          stagesOrMechanism: ['Light reaction', 'Calvin cycle'],
        },
      },
    });
    assert.equal(shortRes.subjectTemplate, undefined, 'shortLength must omit subjectTemplate bloat');

    // Verify mathSolution alternativeCheck & commonMistakes normalization
    const mathPlan = buildAdaptivePlan({ prompt: 'Solve 2x + 4 = 10' });
    const mathRes = validateAndNormalizeAdaptiveOutput({
      plan: mathPlan,
      parsed: {
        title: 'Linear Equation',
        subtitle: 'Mathematics',
        extractedParams: {
          grade: 'Grade 7',
          subject: 'Mathematics',
          board: 'General',
          textbook: 'General',
          chaptersOrTopics: 'Linear Equations',
          difficulty: 'Easy',
          totalMarks: 0,
          questionFormats: [],
          documentType: 'Math Solution',
          language: 'English',
        },
        mathSolution: {
          given: ['2x + 4 = 10'],
          required: 'x',
          steps: ['2x = 6', 'x = 3'],
          finalAnswer: 'x = 3',
          alternativeCheck: 'Substitute x = 3: 2(3) + 4 = 10 (Verified)',
          commonMistakes: ['Forgetting to change sign when moving +4 across equals.'],
        },
      },
    });
    assert.equal(mathRes.mathSolution?.alternativeCheck, 'Substitute x = 3: 2(3) + 4 = 10 (Verified)');
    assert.equal(mathRes.mathSolution?.commonMistakes?.length, 1);
    console.log('PASS [Adaptive 12-P2]: subjectTemplate normalization, short-answer omission, and math verification checks passed.');
  }
}

async function runAsyncIntegrationTests() {
  // 11. Translation revision on an existing worksheet preserves assessment renderFormat
  const mockAssessment = JSON.stringify({
    status: 'ready',
    clarificationQuestion: '',
    intent: 'worksheet',
    renderFormat: 'assessment',
    audience: 'teacher',
    assumptionsNote: '',
    extractedParams: {
      grade: 'Grade 5',
      subject: 'Science',
      board: 'General',
      textbook: 'General Curriculum',
      chaptersOrTopics: 'Plants',
      difficulty: 'Medium',
      totalMarks: 2,
      questionFormats: ['Short Question'],
      documentType: 'Worksheet',
      language: 'English',
    },
    title: 'Plants Worksheet',
    subtitle: 'Grade 5 Science',
    instructions: ['Answer briefly.'],
    learningObjectives: [],
    sections: [
      {
        title: 'Short Questions',
        instructions: 'Answer in 1-2 lines.',
        sectionMarks: 2,
        questions: [{ number: 1, format: 'Short Question', prompt: 'Define chlorophyll.', marks: 2 }],
      },
    ],
    answerKey: [{ questionNumber: '1', answer: 'Green pigment in leaves.', markingNote: '2 marks' }],
    markingSchemeNotes: '',
  });

  const mockExec: GenerateContentExecutor = async () => ({ text: mockAssessment });
  const initial = await generateAcademicResource(
    { prompt: 'Grade 5 Science worksheet on plants' },
    { executor: mockExec }
  );
  assert.ok(initial.resource);

  const revised = await reviseAcademicResource(initial.resource, 'Translate into Urdu', {
    executor: mockExec,
  });
  assert.equal(revised.resource?.renderFormat, 'assessment', 'Translating a worksheet must keep assessment format');
  assert.equal(revised.resource?.extractedParams.language, 'Urdu');
  console.log('PASS [Adaptive 11]: Translating an existing structured resource preserves its format.');

  // 12. Attached unverified source does NOT block non-textbook correspondence like a sick leave application
  const unverifiedSource: KnowledgeSource = {
    id: 'src-1',
    board: 'PCTB',
    publisher: 'Punjab Curriculum',
    grade: 'Grade 5',
    subject: 'Mathematics',
    textbookTitle: 'Mathematics 5 (Demo)',
    edition: '2024',
    publicationYear: 2024,
    totalChapters: 6,
    chapters: [{ number: 1, title: 'Whole Numbers', status: 'Awaiting review' }],
    missingChapters: [2],
    sourceReference: 'demo',
    copyrightStatus: 'Open / Government Curriculum',
    permissionNote: 'Demo record',
    ocrStatus: 'Partial',
    verificationStatus: 'Awaiting review',
    reviewerName: null,
    reviewDate: null,
    isDemo: true,
  };

  const appRes = await generateAcademicResource(
    {
      prompt: 'Write a sick leave application to the principal',
      selectedSource: unverifiedSource,
    },
    {
      executor: async () => ({
        text: JSON.stringify({
          status: 'ready',
          clarificationQuestion: '',
          intent: 'application',
          renderFormat: 'correspondence',
          extractedParams: {
            grade: 'General',
            subject: 'English',
            board: 'General',
            textbook: 'General Curriculum',
            chaptersOrTopics: 'Sick Leave',
            difficulty: 'Medium',
            totalMarks: 0,
            questionFormats: [],
            documentType: 'Application',
            language: 'English',
          },
          title: 'Sick Leave Application',
          subtitle: 'Formal Correspondence',
          correspondence: {
            recipient: 'The Principal',
            subjectLine: 'Application for Sick Leave',
            salutation: 'Respected Sir/Madam,',
            bodyParagraphs: ['I am unwell and request two days of leave.'],
            closing: 'Yours obediently,',
            signaturePlaceholder: '[Name]',
          },
          instructions: [],
          learningObjectives: [],
          sections: [],
          answerKey: [],
          markingSchemeNotes: '',
        }),
      }),
    }
  );
  assert.equal(appRes.status, 'ready');
  assert.equal(appRes.renderFormat, 'correspondence');
  console.log('PASS [Adaptive 12]: Unverified attached source does not block non-textbook correspondence.');
}

runAdaptiveTests();
runAsyncIntegrationTests()
  .then(() => {
    console.log('ALL 12 ADAPTIVE INTELLIGENCE TESTS PASSED');
  })
  .catch((err) => {
    console.error('Adaptive test failed:', err);
    process.exit(1);
  });
