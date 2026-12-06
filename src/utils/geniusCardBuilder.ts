import type {
  AcademicResource,
  GeniusCardQuestion,
  GeniusCardType,
  LearningProgressState,
} from '../types/edvanta';
import { computeLearningSummary } from '../services/learningProgressService';

export interface GeniusCardDraft {
  cardType: GeniusCardType;
  title: string;
  subject: string;
  grade: string;
  keySummary: string;
  formulaOrHighlight?: string;
  bulletPoints: string[];
  challengeQuestion?: GeniusCardQuestion;
  visualTitle?: string;
  visualType?: string;
}

function clamp(value: string | undefined, maxLen: number): string {
  if (!value) return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function buildGeniusCardDraftFromResource(
  resource: AcademicResource,
  preferredType?: GeniusCardType
): GeniusCardDraft {
  let cardType: GeniusCardType = preferredType || 'concept_card';
  if (!preferredType) {
    if (resource.renderFormat === 'math_solution' || resource.mathSolution?.formula) {
      cardType = 'formula_card';
    } else if (resource.visualSpec?.practiceQuestion) {
      cardType = 'quiz_challenge';
    }
  }

  let keySummary = '';
  if (resource.directAnswer) {
    keySummary = resource.directAnswer;
  } else if (resource.mathSolution) {
    keySummary = `${resource.mathSolution.required || resource.title} — Final Answer: ${resource.mathSolution.finalAnswer}`;
  } else if (resource.visualSpec?.summary) {
    keySummary = resource.visualSpec.summary;
  } else if (resource.blocks && resource.blocks.length > 0) {
    const firstText = resource.blocks.find((b) => b.text)?.text || '';
    keySummary = firstText || resource.subtitle;
  } else if (resource.sciencePractical) {
    keySummary = resource.sciencePractical.result || resource.sciencePractical.objective;
  } else if (resource.lessonPlan) {
    keySummary = resource.lessonPlan.learningObjectives[0] || resource.subtitle;
  } else {
    keySummary = resource.subtitle || resource.title;
  }

  const formulaOrHighlight =
    resource.mathSolution?.formula ||
    resource.subjectTemplate?.keyFormulaOrRule ||
    resource.visualSpec?.keyTakeaway ||
    undefined;

  const bullets: string[] = [];
  if (resource.learningObjectives.length > 0) {
    bullets.push(...resource.learningObjectives.slice(0, 3));
  } else if (resource.visualSpec?.operationSteps.length) {
    bullets.push(...resource.visualSpec.operationSteps.slice(0, 3));
  } else if (resource.mathSolution?.steps.length) {
    bullets.push(...resource.mathSolution.steps.slice(0, 3));
  } else if (resource.blocks?.length) {
    for (const block of resource.blocks) {
      if (block.items?.length) {
        bullets.push(...block.items.slice(0, 3 - bullets.length));
      } else if (block.heading && bullets.length < 3) {
        bullets.push(block.heading);
      }
      if (bullets.length >= 3) break;
    }
  }

  let challengeQuestion: GeniusCardQuestion | undefined;
  if (resource.visualSpec?.practiceQuestion) {
    const pq = resource.visualSpec.practiceQuestion;
    challengeQuestion = {
      prompt: pq.prompt,
      type: 'short_answer',
      correctAnswer: pq.answer,
      explanation: pq.hint || resource.visualSpec.keyTakeaway,
    };
  } else {
    const firstMcq = resource.sections
      .flatMap((s) => s.questions)
      .find((q) => q.options && q.options.length >= 2);
    if (firstMcq && firstMcq.options) {
      const answerMatch = resource.answerKey.find(
        (a) => String(a.questionNumber) === String(firstMcq.number)
      );
      if (answerMatch) {
        challengeQuestion = {
          prompt: firstMcq.prompt,
          type: 'mcq',
          options: firstMcq.options.slice(0, 4),
          correctAnswer: answerMatch.answer.replace(/^[A-D]\s*\((.+)\)$/i, '$1').trim(),
          explanation: answerMatch.markingNote || 'Review the full explanation.',
        };
      }
    }
  }

  return {
    cardType,
    title: clamp(resource.title, 130) || 'Edvanta Study Concept',
    subject: clamp(resource.extractedParams.subject, 50) || 'General',
    grade: clamp(resource.extractedParams.grade, 40) || 'General',
    keySummary: clamp(keySummary, 300) || clamp(resource.title, 130),
    formulaOrHighlight: formulaOrHighlight ? clamp(formulaOrHighlight, 170) : undefined,
    bulletPoints: bullets.map((b) => clamp(b, 120)).filter(Boolean).slice(0, 3),
    challengeQuestion,
    visualTitle: resource.visualSpec?.title,
    visualType: resource.visualSpec?.visualType,
  };
}

export function buildMilestoneCardDraft(progress: LearningProgressState): GeniusCardDraft {
  const summary = computeLearningSummary(progress);
  const latestQuiz = progress.quizHistory[0];

  const title = latestQuiz
    ? `Mastery Check: ${latestQuiz.topic}`
    : 'Study Milestone on Edvanta Genius';

  const keySummary = latestQuiz
    ? `Scored ${latestQuiz.score}/${latestQuiz.total} (${latestQuiz.accuracyPercent}%) on a ${latestQuiz.difficulty} ${latestQuiz.subject} quiz. Can you beat this challenge?`
    : `Explored ${summary.topicsCount} topics with Edvanta Genius visual explanations and interactive models.`;

  const bullets: string[] = [
    `Topics explored: ${summary.topicsCount}`,
    `Quizzes completed: ${summary.quizzesCompleted}`,
    ...(summary.averageAccuracy !== null
      ? [`Average quiz accuracy: ${summary.averageAccuracy}%`]
      : []),
  ];

  return {
    cardType: 'study_milestone',
    title: clamp(title, 130),
    subject: latestQuiz?.subject || 'Multi-Subject',
    grade: latestQuiz?.grade || 'Learner',
    keySummary: clamp(keySummary, 300),
    formulaOrHighlight:
      summary.averageAccuracy !== null
        ? `${summary.averageAccuracy}% Average Accuracy · ${summary.quizzesCompleted} Quiz${summary.quizzesCompleted === 1 ? '' : 'zes'}`
        : `${summary.topicsCount} Topics Studied`,
    bulletPoints: bullets.slice(0, 3),
  };
}
