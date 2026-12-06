import React, { useEffect, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Loader2,
  Sparkles,
} from 'lucide-react';
import { ApiError, fetchShareCardRequest } from '../services/apiClient';
import { evaluateQuizAnswer } from '../utils/quizGrading';
import type { GeniusCardRecord } from '../types/edvanta';

interface ChallengeShareScreenProps {
  shareToken: string;
  onBackHome: () => void;
  onExploreTopicInAi: (prompt: string) => void;
}

export const ChallengeShareScreen: React.FC<ChallengeShareScreenProps> = ({
  shareToken,
  onBackHome,
  onExploreTopicInAi,
}) => {
  const [card, setCard] = useState<GeniusCardRecord | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [selectedOption, setSelectedOption] = useState<string>('');
  const [hasChecked, setHasChecked] = useState(false);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setErrorMsg(null);
    setSelectedOption('');
    setHasChecked(false);

    fetchShareCardRequest(shareToken)
      .then((res) => {
        if (!cancelled) setCard(res.card);
      })
      .catch((err) => {
        if (!cancelled) {
          setErrorMsg(
            err instanceof ApiError
              ? err.message
              : 'This Genius Card challenge was not found or has expired.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [shareToken]);

  const challenge = card?.challengeQuestion;
  const isCorrect =
    Boolean(hasChecked && challenge) &&
    evaluateQuizAnswer(
      {
        id: 'challenge-q',
        number: 1,
        type: challenge!.type,
        prompt: challenge!.prompt,
        options: challenge!.options,
        correctAnswer: challenge!.correctAnswer,
        explanation: challenge!.explanation,
        conceptTag: card?.title || 'Challenge',
      },
      selectedOption
    );

  return (
    <div className="min-h-screen bg-[#FAF9F6] text-[#111C35]">
      <header className="border-b border-[#E5E2DA] bg-white/90 backdrop-blur-md">
        <div className="mx-auto flex h-14 max-w-4xl items-center justify-between gap-4 px-4 sm:px-6">
          <button
            type="button"
            onClick={onBackHome}
            className="text-lg font-bold tracking-tight text-[#111C35] whitespace-nowrap"
          >
            Edvanta Genius
          </button>
          <button
            type="button"
            onClick={onBackHome}
            className="inline-flex min-h-[40px] items-center gap-1.5 rounded-xl bg-[#111C35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D2B4F] whitespace-nowrap"
          >
            <span>Open Workspace</span>
            <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6 md:py-12 space-y-6">
        {isLoading ? (
          <div className="rounded-2xl border border-[#E5E2DA] bg-white p-10 text-center space-y-3">
            <Loader2 className="mx-auto h-6 w-6 animate-spin text-[#5B4FE9]" aria-hidden="true" />
            <p className="text-sm text-[#4B556B]">Loading shared Genius Card...</p>
          </div>
        ) : errorMsg || !card ? (
          <div className="rounded-2xl border border-[#E5E2DA] bg-white p-8 text-center space-y-4">
            <AlertCircle className="mx-auto h-7 w-7 text-amber-700" aria-hidden="true" />
            <h1 className="text-xl font-bold text-[#111C35]">Challenge Card Unavailable</h1>
            <p className="text-sm text-[#4B556B]">
              {errorMsg || 'This shared card link is no longer active.'}
            </p>
            <button
              type="button"
              onClick={onBackHome}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#5B4FE9] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4A3ED6]"
            >
              <ArrowLeft className="h-4 w-4" aria-hidden="true" />
              <span>Explore Edvanta Genius</span>
            </button>
          </div>
        ) : (
          <>
            <article className="overflow-hidden rounded-2xl border border-[#E5E2DA] bg-white">
              <div className="bg-[#111C35] px-6 py-5 text-white space-y-1">
                <p className="text-xs font-semibold uppercase tracking-wider text-indigo-200">
                  {card.cardType.replace(/_/g, ' ')} · {card.subject} · {card.grade}
                </p>
                <h1 className="text-xl font-bold sm:text-2xl text-balance">{card.title}</h1>
              </div>

              <div className="p-6 space-y-5">
                <p className="text-sm sm:text-base leading-relaxed text-[#334155]">
                  {card.keySummary}
                </p>

                {card.formulaOrHighlight && (
                  <div className="rounded-xl border border-indigo-200 bg-[#F5F4FF] p-4 space-y-1">
                    <p className="text-xs font-semibold uppercase tracking-wider text-[#5B4FE9]">
                      Key Formula / Takeaway
                    </p>
                    <p className="font-mono-tabular text-sm font-bold text-[#111C35]">
                      {card.formulaOrHighlight}
                    </p>
                  </div>
                )}

                {card.bulletPoints.length > 0 && (
                  <div className="space-y-2">
                    <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                      Core Highlights
                    </h2>
                    <ul className="list-disc pl-5 space-y-1.5 text-sm text-[#111C35]">
                      {card.bulletPoints.map((pt, idx) => (
                        <li key={idx}>{pt}</li>
                      ))}
                    </ul>
                  </div>
                )}
              </div>
            </article>

            {/* Interactive Shared Challenge */}
            {challenge && (
              <section className="rounded-2xl border border-[#E5E2DA] bg-white p-6 space-y-4">
                <div className="space-y-1">
                  <p className="text-xs font-semibold text-[#5B4FE9]">Quick Concept Challenge</p>
                  <h2 className="text-base font-bold text-[#111C35]">{challenge.prompt}</h2>
                </div>

                {challenge.type === 'short_answer' || !challenge.options?.length ? (
                  <input
                    type="text"
                    disabled={hasChecked}
                    value={selectedOption}
                    onChange={(e) => setSelectedOption(e.target.value)}
                    placeholder="Type your answer..."
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 text-sm text-[#111C35] focus:border-[#5B4FE9] focus:outline-none disabled:opacity-80"
                  />
                ) : (
                  <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
                    {challenge.options.map((opt, idx) => {
                      const isSelected = selectedOption === opt;
                      const isRightOpt =
                        hasChecked &&
                        opt.trim().toLowerCase() === challenge.correctAnswer.trim().toLowerCase();
                      return (
                        <button
                          key={idx}
                          type="button"
                          disabled={hasChecked}
                          onClick={() => setSelectedOption(opt)}
                          className={`min-h-[44px] rounded-xl border px-3.5 py-2.5 text-left text-xs font-medium transition-colors ${
                            hasChecked
                              ? isRightOpt
                                ? 'border-emerald-400 bg-emerald-50 font-semibold text-emerald-950'
                                : isSelected && !isCorrect
                                ? 'border-rose-300 bg-rose-50 text-rose-950'
                                : 'border-[#E5E2DA] bg-[#FAF9F6] text-[#4B556B]'
                              : isSelected
                              ? 'border-[#5B4FE9] bg-[#5B4FE9]/10 font-semibold text-[#111C35]'
                              : 'border-[#E5E2DA] bg-[#FAF9F6] text-[#111C35] hover:border-[#5B4FE9]/50'
                          }`}
                        >
                          {challenge.type === 'mcq' && (
                            <span className="font-mono-tabular mr-2 font-semibold text-[#4B556B]">
                              {String.fromCharCode(65 + idx)}.
                            </span>
                          )}
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}

                {!hasChecked ? (
                  <button
                    type="button"
                    disabled={!selectedOption}
                    onClick={() => setHasChecked(true)}
                    className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#5B4FE9] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#4A3ED6] disabled:opacity-50"
                  >
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Check Challenge Answer</span>
                  </button>
                ) : (
                  <div
                    role="status"
                    className={`rounded-xl border p-4 text-xs space-y-1.5 ${
                      isCorrect
                        ? 'border-emerald-200 bg-emerald-50/80 text-emerald-950'
                        : 'border-amber-200 bg-amber-50/80 text-amber-950'
                    }`}
                  >
                    <p className="inline-flex items-center gap-1.5 font-bold">
                      {isCorrect ? (
                        <>
                          <CheckCircle2 className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                          <span>Correct! Great understanding.</span>
                        </>
                      ) : (
                        <>
                          <AlertCircle className="h-4 w-4 text-amber-700" aria-hidden="true" />
                          <span>Expected answer: {challenge.correctAnswer}</span>
                        </>
                      )}
                    </p>
                    <p className="leading-relaxed">{challenge.explanation}</p>
                  </div>
                )}
              </section>
            )}

            {/* Try It Yourself CTA */}
            <section className="rounded-2xl border border-[#E5E2DA] bg-white p-6 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="space-y-1">
                <h2 className="text-sm font-bold text-[#111C35]">
                  Want to explore this visually or ask your own question?
                </h2>
                <p className="text-xs text-[#4B556B]">
                  Understand Anything. Visualize Everything. — Edvanta Genius
                </p>
              </div>
              <button
                type="button"
                onClick={() =>
                  onExploreTopicInAi(
                    `Explain "${card.title}" (${card.subject}, ${card.grade}) clearly with an interactive visual diagram and examples.`
                  )
                }
                className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#5B4FE9] px-5 py-2.5 text-xs font-semibold text-white hover:bg-[#4A3ED6] whitespace-nowrap shrink-0"
              >
                <Sparkles className="h-4 w-4" aria-hidden="true" />
                <span>Explore in Edvanta Genius</span>
              </button>
            </section>
          </>
        )}
      </main>
    </div>
  );
};
