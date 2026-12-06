import type {
  InteractiveQuizQuestion,
  InteractiveQuizSet,
  QuizQuestionGradeResult,
} from '../types/edvanta.ts';

function normalizeToken(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/^[a-d][).:\-]\s+/i, '')
    .replace(/[.,!?;:"'`]+$/g, '')
    .replace(/\s+/g, ' ');
}

function extractNumbers(value: string): string[] {
  const matches = value.match(/-?\d+(?:\.\d+)?(?:\/\d+)?/g);
  return matches ? matches.map((m) => m.trim()) : [];
}

export function evaluateQuizAnswer(
  question: InteractiveQuizQuestion,
  rawUserAnswer: string
): boolean {
  const userNorm = normalizeToken(rawUserAnswer || '');
  if (!userNorm) return false;

  const correctNorm = normalizeToken(question.correctAnswer || '');
  if (!correctNorm) return false;

  if (question.type === 'true_false') {
    const trueAliases = new Set(['true', 't', 'yes', 'correct', 'صحیح']);
    const falseAliases = new Set(['false', 'f', 'no', 'incorrect', 'غلط']);
    const userIsTrue = trueAliases.has(userNorm);
    const userIsFalse = falseAliases.has(userNorm);
    const correctIsTrue = trueAliases.has(correctNorm);
    const correctIsFalse = falseAliases.has(correctNorm);
    if (userIsTrue && correctIsTrue) return true;
    if (userIsFalse && correctIsFalse) return true;
    return userNorm === correctNorm;
  }

  if (question.type === 'mcq') {
    if (userNorm === correctNorm) return true;
    // Also check if user passed an option index letter like "A" or "B" matching correctAnswer's option
    const letterMatch = rawUserAnswer.trim().match(/^([A-D])$/i);
    if (letterMatch && question.options && question.options.length > 0) {
      const idx = letterMatch[1].toUpperCase().charCodeAt(0) - 65;
      const optionAtIdx = question.options[idx];
      if (optionAtIdx && normalizeToken(optionAtIdx) === correctNorm) {
        return true;
      }
    }
    return false;
  }

  // short_answer
  if (userNorm === correctNorm) return true;
  if (correctNorm.length >= 3 && userNorm.includes(correctNorm)) return true;
  if (userNorm.length >= 4 && correctNorm.includes(userNorm)) {
    const correctNums = extractNumbers(correctNorm);
    const userNums = extractNumbers(userNorm);
    if (correctNums.length === 0 || JSON.stringify(correctNums) === JSON.stringify(userNums)) {
      return true;
    }
  }

  // Numeric equivalence (e.g. user enters "4" when correct answer is "x = 4" or "4 m/s")
  const correctNums = extractNumbers(correctNorm);
  const userNums = extractNumbers(userNorm);
  if (
    correctNums.length > 0 &&
    userNums.length === correctNums.length &&
    correctNums.every((n, i) => n === userNums[i]) &&
    correctNorm.replace(/[^a-z\u0600-\u06ff]/g, '').length <= 6
  ) {
    return true;
  }

  const keywords = (question.acceptedKeywords || [])
    .map((kw) => normalizeToken(kw))
    .filter((kw) => kw.length >= 2);
  if (keywords.length > 0) {
    const matched = keywords.filter((kw) => userNorm.includes(kw));
    if (matched.length >= Math.max(1, Math.ceil(keywords.length * 0.5))) {
      return true;
    }
  }

  return false;
}

export function gradeQuizSubmission(
  quiz: InteractiveQuizSet,
  answersByQuestionId: Record<string, string>,
  questionIdsFilter?: string[]
): {
  score: number;
  total: number;
  accuracyPercent: number;
  results: QuizQuestionGradeResult[];
  weakConcepts: string[];
  incorrectQuestionIds: string[];
} {
  const targetQuestions =
    questionIdsFilter && questionIdsFilter.length > 0
      ? quiz.questions.filter((q) => questionIdsFilter.includes(q.id))
      : quiz.questions;

  const results: QuizQuestionGradeResult[] = targetQuestions.map((q) => {
    const userAnswer = (answersByQuestionId[q.id] ?? '').trim();
    const isCorrect = evaluateQuizAnswer(q, userAnswer);
    return {
      questionId: q.id,
      isCorrect,
      userAnswer,
      correctAnswer: q.correctAnswer,
      explanation: q.explanation,
      conceptTag: q.conceptTag,
    };
  });

  const score = results.filter((r) => r.isCorrect).length;
  const total = results.length;
  const accuracyPercent = total > 0 ? Math.round((score / total) * 100) : 0;

  const weakSet = new Set<string>();
  const incorrectQuestionIds: string[] = [];
  for (const r of results) {
    if (!r.isCorrect) {
      incorrectQuestionIds.push(r.questionId);
      if (r.conceptTag.trim()) {
        weakSet.add(r.conceptTag.trim());
      }
    }
  }

  return {
    score,
    total,
    accuracyPercent,
    results,
    weakConcepts: Array.from(weakSet),
    incorrectQuestionIds,
  };
}
