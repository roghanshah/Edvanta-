import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Loader2,
  RefreshCw,
  RotateCcw,
  Sparkles,
} from 'lucide-react';
import { ApiError, generateInteractiveQuizRequest } from '../services/apiClient';
import { gradeQuizSubmission } from '../utils/quizGrading';
import type {
  AcademicResource,
  InteractiveQuizSet,
  QuizAttemptSummary,
  QuizDifficulty,
  QuizQuestionGradeResult,
} from '../types/edvanta';

interface InteractiveQuizPanelProps {
  defaultTopic?: string;
  defaultSubject?: string;
  defaultGrade?: string;
  defaultLanguage?: string;
  sourceResource?: AcademicResource | null;
  onQuizCompleted?: (attempt: QuizAttemptSummary) => void;
  onOpenMyLearning?: () => void;
  allowCustomTopicInput?: boolean;
  autoLaunchSignal?: {
    topic: string;
    subject: string;
    grade: string;
    nonce: number;
  } | null;
}

const DIFFICULTIES: QuizDifficulty[] = ['Easy', 'Medium', 'Hard'];
const COUNTS: number[] = [3, 4, 5];

export const InteractiveQuizPanel: React.FC<InteractiveQuizPanelProps> = ({
  defaultTopic = '',
  defaultSubject = 'General Science',
  defaultGrade = 'Grade 8',
  defaultLanguage = 'English',
  sourceResource = null,
  onQuizCompleted,
  onOpenMyLearning,
  allowCustomTopicInput = false,
  autoLaunchSignal = null,
}) => {
  const [topicInput, setTopicInput] = useState(defaultTopic);
  const [difficulty, setDifficulty] = useState<QuizDifficulty>('Medium');
  const [questionCount, setQuestionCount] = useState<number>(4);
  const [quiz, setQuiz] = useState<InteractiveQuizSet | null>(null);
  const [activeSubsetIds, setActiveSubsetIds] = useState<string[] | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [gradedResults, setGradedResults] = useState<{
    score: number;
    total: number;
    accuracyPercent: number;
    resultsById: Record<string, QuizQuestionGradeResult>;
    weakConcepts: string[];
    incorrectQuestionIds: string[];
  } | null>(null);
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  // Reset quiz when sourceResource changes
  useEffect(() => {
    setQuiz(null);
    setActiveSubsetIds(null);
    setAnswers({});
    setGradedResults(null);
    setErrorMsg(null);
    if (defaultTopic) {
      setTopicInput(defaultTopic);
    }
  }, [sourceResource?.id, defaultTopic]);

  const runGenerateQuiz = async (
    overrideTopic?: string,
    overrideSubject?: string,
    overrideGrade?: string
  ) => {
    if (isLoading) return;
    const effectiveTopic =
      (overrideTopic ?? topicInput).trim() ||
      sourceResource?.extractedParams.chaptersOrTopics ||
      sourceResource?.title ||
      '';

    if (!effectiveTopic) {
      setErrorMsg('Enter a topic above to generate a practice quiz.');
      return;
    }

    setIsLoading(true);
    setErrorMsg(null);
    try {
      const { quiz: generated } = await generateInteractiveQuizRequest({
        topic: effectiveTopic,
        subject: overrideSubject || sourceResource?.extractedParams.subject || defaultSubject,
        grade: overrideGrade || sourceResource?.extractedParams.grade || defaultGrade,
        difficulty,
        questionCount,
        language: sourceResource?.extractedParams.language || defaultLanguage,
        sourceResource,
      });
      setQuiz(generated);
      setActiveSubsetIds(null);
      setAnswers({});
      setGradedResults(null);
    } catch (err) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : 'Unable to build interactive quiz right now. Please try again.'
      );
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (!autoLaunchSignal) return;
    setTopicInput(autoLaunchSignal.topic);
    void runGenerateQuiz(
      autoLaunchSignal.topic,
      autoLaunchSignal.subject,
      autoLaunchSignal.grade
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoLaunchSignal?.nonce]);

  const displayedQuestions = useMemo(() => {
    if (!quiz) return [];
    if (!activeSubsetIds || activeSubsetIds.length === 0) return quiz.questions;
    return quiz.questions.filter((q) => activeSubsetIds.includes(q.id));
  }, [quiz, activeSubsetIds]);

  const allAnswered =
    displayedQuestions.length > 0 &&
    displayedQuestions.every((q) => Boolean((answers[q.id] || '').trim()));

  const handleCheckAnswers = (e: React.FormEvent) => {
    e.preventDefault();
    if (!quiz || displayedQuestions.length === 0) return;

    const subsetIds = activeSubsetIds ?? undefined;
    const evaluation = gradeQuizSubmission(quiz, answers, subsetIds);
    const resultsById: Record<string, QuizQuestionGradeResult> = {};
    for (const r of evaluation.results) {
      resultsById[r.questionId] = r;
    }

    setGradedResults({
      score: evaluation.score,
      total: evaluation.total,
      accuracyPercent: evaluation.accuracyPercent,
      resultsById,
      weakConcepts: evaluation.weakConcepts,
      incorrectQuestionIds: evaluation.incorrectQuestionIds,
    });

    if (onQuizCompleted) {
      onQuizCompleted({
        id: `attempt-${Date.now()}`,
        quizId: quiz.id,
        topic: quiz.topic,
        subject: quiz.subject,
        grade: quiz.grade,
        difficulty: quiz.difficulty,
        score: evaluation.score,
        total: evaluation.total,
        accuracyPercent: evaluation.accuracyPercent,
        weakConcepts: evaluation.weakConcepts,
        completedAt: new Date().toISOString(),
      });
    }
  };

  const handleRetryIncorrect = () => {
    if (!gradedResults || gradedResults.incorrectQuestionIds.length === 0) return;
    const retryIds = gradedResults.incorrectQuestionIds;
    setActiveSubsetIds(retryIds);
    setAnswers((prev) => {
      const next = { ...prev };
      for (const id of retryIds) {
        delete next[id];
      }
      return next;
    });
    setGradedResults(null);
  };

  return (
    <section className="no-print rounded-2xl border border-[#E5E2DA] bg-white p-5 sm:p-6 space-y-4">
      <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#F0EDE6] pb-4">
        <div className="space-y-1">
          <p className="text-xs font-medium text-[#5B4FE9]">Interactive Assessment</p>
          <h2 className="text-base font-bold text-[#111C35]">
            {sourceResource ? 'Quiz Me on This Topic' : 'Interactive Practice Quiz'}
          </h2>
          <p className="text-xs text-[#4B556B]">
            Generate 3–5 mixed questions (MCQ, True/False, Short Answer) with instant explanations.
          </p>
        </div>
      </div>

      {/* Controls: Optional topic input + Difficulty + Count + Launch */}
      <div className="space-y-3">
        {allowCustomTopicInput && (
          <div>
            <label htmlFor="quiz-topic-input" className="block text-xs font-semibold text-[#111C35] mb-1">
              Topic or Concept
            </label>
            <input
              id="quiz-topic-input"
              type="text"
              value={topicInput}
              onChange={(e) => setTopicInput(e.target.value)}
              disabled={isLoading}
              placeholder="e.g., Newton's Second Law, Photosynthesis, Quadratic Equations..."
              className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 text-sm text-[#111C35] focus:border-[#5B4FE9] focus:outline-none"
            />
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Quiz difficulty"
              className="inline-flex rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-0.5"
            >
              {DIFFICULTIES.map((lvl) => {
                const active = difficulty === lvl;
                return (
                  <button
                    key={lvl}
                    type="button"
                    disabled={isLoading}
                    onClick={() => setDifficulty(lvl)}
                    className={`min-h-[38px] rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active ? 'bg-[#111C35] text-white' : 'text-[#4B556B] hover:text-[#111C35]'
                    }`}
                  >
                    {lvl}
                  </button>
                );
              })}
            </div>

            <div
              role="group"
              aria-label="Number of questions"
              className="inline-flex rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-0.5"
            >
              {COUNTS.map((n) => {
                const active = questionCount === n;
                return (
                  <button
                    key={n}
                    type="button"
                    disabled={isLoading}
                    onClick={() => setQuestionCount(n)}
                    className={`min-h-[38px] rounded-lg px-2.5 py-1 font-mono-tabular text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                      active ? 'bg-[#111C35] text-white' : 'text-[#4B556B] hover:text-[#111C35]'
                    }`}
                  >
                    {n} Qs
                  </button>
                );
              })}
            </div>
          </div>

          <button
            type="button"
            disabled={isLoading}
            onClick={() => void runGenerateQuiz()}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#5B4FE9] px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-[#4A3ED6] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            {isLoading ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Building Quiz...</span>
              </>
            ) : quiz ? (
              <>
                <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                <span>New Quiz</span>
              </>
            ) : (
              <>
                <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                <span>Start Quiz</span>
              </>
            )}
          </button>
        </div>
      </div>

      {errorMsg && (
        <div
          role="alert"
          className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-900"
        >
          <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
          <span>{errorMsg}</span>
        </div>
      )}

      {/* Active Quiz Questions */}
      {quiz && displayedQuestions.length > 0 && (
        <form onSubmit={handleCheckAnswers} className="space-y-4 pt-2 border-t border-[#F0EDE6]">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B556B]">
            <span>
              {quiz.topic} · {quiz.subject} · {quiz.difficulty}
            </span>
            {activeSubsetIds && (
              <span className="font-semibold text-[#5B4FE9]">
                Review Mode: {displayedQuestions.length} missed question
                {displayedQuestions.length === 1 ? '' : 's'}
              </span>
            )}
          </div>

          {/* Score Summary Banner after grading */}
          {gradedResults && (
            <div
              role="status"
              className={`rounded-xl border p-4 space-y-2 ${
                gradedResults.accuracyPercent >= 80
                  ? 'border-emerald-200 bg-emerald-50/70 text-emerald-950'
                  : 'border-amber-200 bg-amber-50/70 text-amber-950'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {gradedResults.accuracyPercent >= 80 ? (
                    <CheckCircle2 className="h-5 w-5 text-emerald-700" aria-hidden="true" />
                  ) : (
                    <AlertCircle className="h-5 w-5 text-amber-700" aria-hidden="true" />
                  )}
                  <span className="text-sm font-bold">
                    Score: <span className="font-mono-tabular">{gradedResults.score}/{gradedResults.total}</span>{' '}
                    (<span className="font-mono-tabular">{gradedResults.accuracyPercent}%</span>)
                  </span>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {gradedResults.incorrectQuestionIds.length > 0 && (
                    <button
                      type="button"
                      onClick={handleRetryIncorrect}
                      className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-amber-300 bg-white px-3 py-1.5 text-xs font-semibold text-amber-950 hover:bg-amber-100 whitespace-nowrap"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>Retry Incorrect ({gradedResults.incorrectQuestionIds.length})</span>
                    </button>
                  )}
                  {onOpenMyLearning && (
                    <button
                      type="button"
                      onClick={onOpenMyLearning}
                      className="inline-flex min-h-[38px] items-center rounded-lg bg-[#111C35] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#1D2B4F] whitespace-nowrap"
                    >
                      View My Learning
                    </button>
                  )}
                </div>
              </div>
              {gradedResults.weakConcepts.length > 0 && (
                <p className="text-xs leading-relaxed">
                  Focus areas flagged: {gradedResults.weakConcepts.join(', ')}
                </p>
              )}
            </div>
          )}

          {/* Questions List */}
          <div className="space-y-4">
            {displayedQuestions.map((q) => {
              const result = gradedResults?.resultsById[q.id];
              const currentValue = answers[q.id] ?? '';

              return (
                <div
                  key={q.id}
                  className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-3"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B556B]">
                    <span>
                      Question {q.number} ·{' '}
                      {q.type === 'mcq'
                        ? 'Multiple Choice'
                        : q.type === 'true_false'
                        ? 'True / False'
                        : 'Short Answer'}{' '}
                      · {q.conceptTag}
                    </span>
                    {result && (
                      <span
                        className={`inline-flex items-center gap-1 font-semibold ${
                          result.isCorrect ? 'text-emerald-700' : 'text-rose-700'
                        }`}
                      >
                        {result.isCorrect ? (
                          <>
                            <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Correct</span>
                          </>
                        ) : (
                          <>
                            <AlertCircle className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Needs Review</span>
                          </>
                        )}
                      </span>
                    )}
                  </div>

                  <p className="text-sm font-semibold leading-relaxed text-[#111C35]">
                    {q.prompt}
                  </p>

                  {q.type === 'mcq' && q.options && (
                    <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                      {q.options.map((opt, optIdx) => {
                        const isSelected = currentValue === opt;
                        const isCorrectOpt = result && opt.toLowerCase() === result.correctAnswer.toLowerCase();
                        return (
                          <button
                            key={optIdx}
                            type="button"
                            disabled={Boolean(gradedResults)}
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [q.id]: opt }))
                            }
                            className={`min-h-[44px] rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                              result
                                ? isCorrectOpt
                                  ? 'border-emerald-400 bg-emerald-50 text-emerald-950 font-semibold'
                                  : isSelected && !result.isCorrect
                                  ? 'border-rose-300 bg-rose-50 text-rose-950'
                                  : 'border-[#E5E2DA] bg-white text-[#4B556B]'
                                : isSelected
                                ? 'border-[#5B4FE9] bg-[#5B4FE9]/10 text-[#111C35] font-semibold'
                                : 'border-[#E5E2DA] bg-white text-[#111C35] hover:border-[#5B4FE9]/50'
                            }`}
                          >
                            <span className="font-mono-tabular mr-2 font-semibold text-[#4B556B]">
                              {String.fromCharCode(65 + optIdx)}.
                            </span>
                            {opt}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {q.type === 'true_false' && (
                    <div className="grid grid-cols-2 gap-2.5">
                      {(['True', 'False'] as const).map((choice) => {
                        const isSelected = currentValue === choice;
                        const isCorrectOpt =
                          result && choice.toLowerCase() === result.correctAnswer.toLowerCase();
                        return (
                          <button
                            key={choice}
                            type="button"
                            disabled={Boolean(gradedResults)}
                            onClick={() =>
                              setAnswers((prev) => ({ ...prev, [q.id]: choice }))
                            }
                            className={`min-h-[44px] rounded-xl border px-4 py-2 text-xs font-semibold transition-colors ${
                              result
                                ? isCorrectOpt
                                  ? 'border-emerald-400 bg-emerald-50 text-emerald-950'
                                  : isSelected && !result.isCorrect
                                  ? 'border-rose-300 bg-rose-50 text-rose-950'
                                  : 'border-[#E5E2DA] bg-white text-[#4B556B]'
                                : isSelected
                                ? 'border-[#5B4FE9] bg-[#5B4FE9]/10 text-[#111C35]'
                                : 'border-[#E5E2DA] bg-white text-[#111C35] hover:border-[#5B4FE9]/50'
                            }`}
                          >
                            {choice}
                          </button>
                        );
                      })}
                    </div>
                  )}

                  {q.type === 'short_answer' && (
                    <input
                      type="text"
                      disabled={Boolean(gradedResults)}
                      value={currentValue}
                      onChange={(e) =>
                        setAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))
                      }
                      placeholder="Type a concise answer or numeric value..."
                      className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-white px-3.5 text-sm text-[#111C35] focus:border-[#5B4FE9] focus:outline-none disabled:opacity-80"
                    />
                  )}

                  {result && (
                    <div className="rounded-xl border border-[#E5E2DA] bg-white px-3.5 py-2.5 text-xs space-y-1">
                      {!result.isCorrect && (
                        <p className="font-semibold text-[#111C35]">
                          Expected Answer: {result.correctAnswer}
                        </p>
                      )}
                      <p className="leading-relaxed text-[#4B556B]">{result.explanation}</p>
                    </div>
                  )}
                </div>
              );
            })}
          </div>

          {!gradedResults && (
            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <p className="text-xs text-[#4B556B]">
                {allAnswered
                  ? 'All questions answered — ready to grade.'
                  : 'Answer every question above to check your score.'}
              </p>
              <button
                type="submit"
                disabled={!allAnswered}
                className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#111C35] px-5 py-2 text-xs font-semibold text-white hover:bg-[#1D2B4F] disabled:cursor-not-allowed disabled:opacity-45 whitespace-nowrap"
              >
                <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                <span>Check Answers</span>
              </button>
            </div>
          )}
        </form>
      )}
    </section>
  );
};
