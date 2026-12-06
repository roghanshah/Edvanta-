import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  CheckCircle2,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { computeLearningSummary } from '../services/learningProgressService';
import type {
  LearningProgressState,
  QuizAttemptSummary,
  TeacherPreferences,
} from '../types/edvanta';
import { buildMilestoneCardDraft } from '../utils/geniusCardBuilder';
import { GeniusCardModal } from './GeniusCardModal';
import { InteractiveQuizPanel } from './InteractiveQuizPanel';

interface MyLearningScreenProps {
  progress: LearningProgressState;
  preferences: TeacherPreferences;
  onToggleConsent: (enabled: boolean) => void;
  onClearProgress: () => void;
  onRecordQuizAttempt: (attempt: QuizAttemptSummary) => void;
  onAskAiTopic: (prompt: string) => void;
  onOpenChallenge?: (shareToken: string) => void;
}

export const MyLearningScreen: React.FC<MyLearningScreenProps> = ({
  progress,
  preferences,
  onToggleConsent,
  onClearProgress,
  onRecordQuizAttempt,
  onAskAiTopic,
  onOpenChallenge,
}) => {
  const [practiceSignal, setPracticeSignal] = useState<{
    topic: string;
    subject: string;
    grade: string;
    nonce: number;
  } | null>(null);
  const [isMilestoneShareOpen, setIsMilestoneShareOpen] = useState(false);

  const summary = useMemo(() => computeLearningSummary(progress), [progress]);

  const handleLaunchWeakTopicQuiz = (topic: string, subject: string) => {
    setPracticeSignal({
      topic,
      subject,
      grade: preferences.defaultGrade || 'Grade 8',
      nonce: Date.now(),
    });
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-24 sm:px-6 md:py-10 md:pb-12 space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-2">
          <p className="text-xs font-medium tracking-wide text-[#5B4FE9]">
            Edvanta Genius · Learning &amp; Mastery Tracker
          </p>
          <h1 className="text-2xl font-bold tracking-tight text-[#111C35] sm:text-3xl text-balance">
            My Learning Progress &amp; Practice Quizzes
          </h1>
          <p className="text-sm leading-relaxed text-[#4B556B] max-w-2xl">
            Track topics you have studied, test understanding with adaptive quizzes, and revisit
            concepts that need practice.
          </p>
        </div>

        {(summary.topicsCount > 0 || summary.quizzesCompleted > 0) && (
          <button
            type="button"
            onClick={() => setIsMilestoneShareOpen(true)}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#111C35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D2B4F] whitespace-nowrap shrink-0"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>Share Milestone Card</span>
          </button>
        )}
      </header>

      {/* Consented Browser Storage Control */}
      <section className="rounded-2xl border border-[#E5E2DA] bg-white p-4 sm:p-5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <label className="flex items-start gap-3 cursor-pointer">
          <input
            type="checkbox"
            checked={progress.consentTrackProgress}
            onChange={(e) => onToggleConsent(e.target.checked)}
            className="mt-1 h-4 w-4 accent-[#5B4FE9]"
          />
          <div className="space-y-0.5 text-xs">
            <span className="font-semibold text-[#111C35] inline-flex items-center gap-1.5">
              <ShieldCheck className="h-3.5 w-3.5 text-[#5B4FE9]" aria-hidden="true" />
              Save my learning progress &amp; quiz scores locally
            </span>
            <p className="text-[#4B556B] leading-relaxed">
              {progress.consentTrackProgress
                ? 'Active: topics explored, quiz scores, and weak concepts are saved in this browser.'
                : 'Off: activity is tracked only for this open browser tab and erased when you leave.'}
            </p>
          </div>
        </label>

        {(progress.topicsExplored.length > 0 || progress.quizHistory.length > 0) && (
          <button
            type="button"
            onClick={onClearProgress}
            className="inline-flex min-h-[44px] items-center justify-center gap-1.5 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2 text-xs font-semibold text-[#4B556B] hover:border-rose-300 hover:text-rose-700 whitespace-nowrap shrink-0"
          >
            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
            <span>Clear History</span>
          </button>
        )}
      </section>

      {/* 4-Column Quantitative Summary Strip */}
      <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-2xl border border-[#E5E2DA] bg-white p-4">
          <p className="text-xs text-[#4B556B]">Topics Explored</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#111C35]">
            {summary.topicsCount}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E5E2DA] bg-white p-4">
          <p className="text-xs text-[#4B556B]">Quizzes Completed</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#111C35]">
            {summary.quizzesCompleted}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E5E2DA] bg-white p-4">
          <p className="text-xs text-[#4B556B]">Average Accuracy</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#111C35]">
            {summary.averageAccuracy !== null ? `${summary.averageAccuracy}%` : '—'}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E5E2DA] bg-white p-4">
          <p className="text-xs text-[#4B556B]">Focus Areas</p>
          <p className="mt-1 font-mono-tabular text-2xl font-bold text-[#111C35]">
            {summary.weakTopics.length}
          </p>
        </div>
      </section>

      {/* Main 2-Column Split: Practice Quiz Engine + Weak Topics / Mastery */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        <div className="lg:col-span-7 space-y-6">
          <InteractiveQuizPanel
            allowCustomTopicInput
            defaultSubject={preferences.defaultSubject || 'General Science'}
            defaultGrade={preferences.defaultGrade || 'Grade 8'}
            defaultLanguage={preferences.preferredLanguage || 'English'}
            onQuizCompleted={onRecordQuizAttempt}
            autoLaunchSignal={practiceSignal}
          />
        </div>

        <aside className="lg:col-span-5 space-y-5">
          {/* Weak Topics & Recommended Actions */}
          <section className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#111C35]">Focus Areas &amp; Review</h2>
              <span className="font-mono-tabular text-xs text-[#4B556B]">
                {summary.weakTopics.length}
              </span>
            </div>

            {summary.weakTopics.length === 0 ? (
              <div className="rounded-xl border border-[#F0EDE6] bg-[#FAF9F6] p-4 text-xs leading-relaxed text-[#4B556B]">
                {summary.quizzesCompleted > 0 ? (
                  <span className="inline-flex items-start gap-2 text-emerald-900">
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
                    <span>
                      Strong mastery so far — no weak topics flagged in your completed quizzes.
                    </span>
                  </span>
                ) : (
                  <span>
                    Take an interactive quiz on any topic. Missed concepts are highlighted here with
                    1-tap review drills.
                  </span>
                )}
              </div>
            ) : (
              <ul className="space-y-2.5">
                {summary.weakTopics.map((item) => (
                  <li
                    key={`${item.subject}-${item.concept}`}
                    className="rounded-xl border border-amber-200 bg-amber-50/50 p-3.5 space-y-2.5"
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-xs text-[#4B556B]">
                          {item.subject}
                          {item.latestScore !== null ? ` · Latest ${item.latestScore}%` : ''}
                        </p>
                        <p className="text-sm font-semibold text-[#111C35]">{item.concept}</p>
                      </div>
                      <AlertCircle className="h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
                    </div>
                    <div className="flex flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => handleLaunchWeakTopicQuiz(item.concept, item.subject)}
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#5B4FE9] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#4A3ED6] whitespace-nowrap"
                      >
                        <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Practice Quiz</span>
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          onAskAiTopic(
                            `Explain "${item.concept}" (${item.subject}) clearly with a simple example and visual diagram.`
                          )
                        }
                        className="inline-flex min-h-[38px] items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-white px-3 py-1.5 text-xs font-semibold text-[#111C35] hover:bg-[#F3F1EC] whitespace-nowrap"
                      >
                        <span>Explain Clearly</span>
                        <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Topics Explored */}
          <section className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-[#111C35]">Topics Explored</h2>
              <span className="font-mono-tabular text-xs text-[#4B556B]">
                {progress.topicsExplored.length}
              </span>
            </div>

            {progress.topicsExplored.length === 0 ? (
              <p className="text-xs leading-relaxed text-[#4B556B]">
                Questions you ask in Ask AI and quizzes you complete appear here with mastery
                scores.
              </p>
            ) : (
              <ul className="divide-y divide-[#F0EDE6]">
                {progress.topicsExplored.slice(0, 8).map((rec) => (
                  <li key={rec.key} className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-semibold text-[#111C35]">{rec.topic}</p>
                      <p className="text-[11px] text-[#4B556B]">
                        {rec.subject} · {rec.exploredCount}{' '}
                        {rec.exploredCount === 1 ? 'session' : 'sessions'}
                        {rec.quizAttempts > 0 ? ` · ${rec.quizAttempts} quiz` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      {rec.bestScorePercent !== null && (
                        <span className="font-mono-tabular text-xs font-semibold text-[#111C35]">
                          {rec.bestScorePercent}%
                        </span>
                      )}
                      <button
                        type="button"
                        onClick={() => handleLaunchWeakTopicQuiz(rec.topic, rec.subject)}
                        className="inline-flex min-h-[36px] items-center gap-1 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-xs font-medium text-[#111C35] hover:border-[#5B4FE9] hover:text-[#5B4FE9]"
                      >
                        <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Quiz</span>
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Recent Quiz Attempts */}
          {progress.quizHistory.length > 0 && (
            <section className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-3">
              <h2 className="text-sm font-bold text-[#111C35]">Recent Quiz Scores</h2>
              <ul className="divide-y divide-[#F0EDE6] text-xs">
                {progress.quizHistory.slice(0, 6).map((attempt) => (
                  <li
                    key={attempt.id}
                    className="py-2.5 first:pt-0 last:pb-0 flex items-center justify-between gap-3"
                  >
                    <div className="min-w-0">
                      <p className="truncate font-semibold text-[#111C35]">{attempt.topic}</p>
                      <p className="text-[11px] text-[#4B556B]">
                        {attempt.subject} · {attempt.difficulty}
                      </p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="font-mono-tabular font-bold text-[#111C35]">
                        {attempt.score}/{attempt.total} ({attempt.accuracyPercent}%)
                      </p>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      <GeniusCardModal
        isOpen={isMilestoneShareOpen}
        initialDraft={buildMilestoneCardDraft(progress)}
        onClose={() => setIsMilestoneShareOpen(false)}
        onOpenChallenge={(token) => onOpenChallenge?.(token)}
      />
    </div>
  );
};
