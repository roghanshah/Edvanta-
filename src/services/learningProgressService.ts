import type {
  AcademicResource,
  LearningProgressState,
  QuizAttemptSummary,
  TopicMasteryRecord,
} from '../types/edvanta';

const PROGRESS_STORAGE_KEY = 'edvanta_learning_progress_v1';

export const EMPTY_LEARNING_PROGRESS: LearningProgressState = {
  consentTrackProgress: false,
  topicsExplored: [],
  quizHistory: [],
};

export function makeTopicKey(subject: string, topic: string): string {
  const s = subject.trim().toLowerCase() || 'general';
  const t = topic.trim().toLowerCase() || 'concept';
  return `${s}::${t}`;
}

export function loadLearningProgress(): LearningProgressState {
  try {
    if (typeof window === 'undefined' || !window.localStorage) {
      return EMPTY_LEARNING_PROGRESS;
    }
    const raw = window.localStorage.getItem(PROGRESS_STORAGE_KEY);
    if (!raw) return EMPTY_LEARNING_PROGRESS;
    const parsed = JSON.parse(raw) as Partial<LearningProgressState>;
    if (!parsed.consentTrackProgress) {
      return EMPTY_LEARNING_PROGRESS;
    }
    return {
      consentTrackProgress: true,
      topicsExplored: Array.isArray(parsed.topicsExplored) ? parsed.topicsExplored : [],
      quizHistory: Array.isArray(parsed.quizHistory) ? parsed.quizHistory : [],
    };
  } catch {
    return EMPTY_LEARNING_PROGRESS;
  }
}

export function persistLearningProgress(state: LearningProgressState): void {
  try {
    if (typeof window === 'undefined' || !window.localStorage) return;
    if (!state.consentTrackProgress) {
      window.localStorage.removeItem(PROGRESS_STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(PROGRESS_STORAGE_KEY, JSON.stringify(state));
  } catch {
    // Ignore storage quota issues gracefully
  }
}

export function clearStoredLearningProgress(): LearningProgressState {
  try {
    if (typeof window !== 'undefined' && window.localStorage) {
      window.localStorage.removeItem(PROGRESS_STORAGE_KEY);
    }
  } catch {
    // Ignore
  }
  return {
    consentTrackProgress: false,
    topicsExplored: [],
    quizHistory: [],
  };
}

export function applyTopicExplored(
  state: LearningProgressState,
  resource: AcademicResource
): LearningProgressState {
  const topic =
    resource.extractedParams.chaptersOrTopics?.trim() || resource.title.trim();
  const subject = resource.extractedParams.subject?.trim() || 'General';
  const grade = resource.extractedParams.grade?.trim() || 'General';
  const key = makeTopicKey(subject, topic);
  const now = new Date().toISOString();

  const existingIdx = state.topicsExplored.findIndex((item) => item.key === key);
  let nextTopics: TopicMasteryRecord[];
  if (existingIdx >= 0) {
    nextTopics = state.topicsExplored.map((item, idx) =>
      idx === existingIdx
        ? {
            ...item,
            exploredCount: item.exploredCount + 1,
            lastActivityAt: now,
          }
        : item
    );
  } else {
    const newRecord: TopicMasteryRecord = {
      key,
      topic,
      subject,
      grade,
      exploredCount: 1,
      quizAttempts: 0,
      bestScorePercent: null,
      latestScorePercent: null,
      weakConcepts: [],
      lastActivityAt: now,
    };
    nextTopics = [newRecord, ...state.topicsExplored].slice(0, 40);
  }

  const nextState: LearningProgressState = {
    ...state,
    topicsExplored: nextTopics,
  };
  persistLearningProgress(nextState);
  return nextState;
}

export function applyQuizAttempt(
  state: LearningProgressState,
  attempt: QuizAttemptSummary
): LearningProgressState {
  const key = makeTopicKey(attempt.subject, attempt.topic);
  const existingIdx = state.topicsExplored.findIndex((item) => item.key === key);

  let nextTopics: TopicMasteryRecord[];
  if (existingIdx >= 0) {
    nextTopics = state.topicsExplored.map((item, idx) => {
      if (idx !== existingIdx) return item;
      const mergedWeak =
        attempt.accuracyPercent >= 80 && attempt.weakConcepts.length === 0
          ? []
          : Array.from(new Set([...attempt.weakConcepts]));
      return {
        ...item,
        quizAttempts: item.quizAttempts + 1,
        bestScorePercent:
          item.bestScorePercent === null
            ? attempt.accuracyPercent
            : Math.max(item.bestScorePercent, attempt.accuracyPercent),
        latestScorePercent: attempt.accuracyPercent,
        weakConcepts: mergedWeak,
        lastActivityAt: attempt.completedAt,
      };
    });
  } else {
    const newRecord: TopicMasteryRecord = {
      key,
      topic: attempt.topic,
      subject: attempt.subject,
      grade: attempt.grade,
      exploredCount: 1,
      quizAttempts: 1,
      bestScorePercent: attempt.accuracyPercent,
      latestScorePercent: attempt.accuracyPercent,
      weakConcepts: attempt.weakConcepts,
      lastActivityAt: attempt.completedAt,
    };
    nextTopics = [newRecord, ...state.topicsExplored].slice(0, 40);
  }

  const nextState: LearningProgressState = {
    ...state,
    topicsExplored: nextTopics,
    quizHistory: [attempt, ...state.quizHistory].slice(0, 30),
  };
  persistLearningProgress(nextState);
  return nextState;
}

export function computeLearningSummary(state: LearningProgressState): {
  topicsCount: number;
  quizzesCompleted: number;
  averageAccuracy: number | null;
  weakTopics: Array<{ concept: string; subject: string; topic: string; latestScore: number | null }>;
} {
  const quizzesCompleted = state.quizHistory.length;
  const averageAccuracy =
    quizzesCompleted > 0
      ? Math.round(
          state.quizHistory.reduce((sum, q) => sum + q.accuracyPercent, 0) / quizzesCompleted
        )
      : null;

  const weakTopics: Array<{
    concept: string;
    subject: string;
    topic: string;
    latestScore: number | null;
  }> = [];
  const seenConcepts = new Set<string>();

  for (const record of state.topicsExplored) {
    if (record.weakConcepts.length > 0) {
      for (const concept of record.weakConcepts) {
        const dedupeKey = `${record.subject.toLowerCase()}::${concept.toLowerCase()}`;
        if (!seenConcepts.has(dedupeKey)) {
          seenConcepts.add(dedupeKey);
          weakTopics.push({
            concept,
            subject: record.subject,
            topic: record.topic,
            latestScore: record.latestScorePercent,
          });
        }
      }
    } else if (record.latestScorePercent !== null && record.latestScorePercent < 70) {
      const dedupeKey = `${record.subject.toLowerCase()}::${record.topic.toLowerCase()}`;
      if (!seenConcepts.has(dedupeKey)) {
        seenConcepts.add(dedupeKey);
        weakTopics.push({
          concept: record.topic,
          subject: record.subject,
          topic: record.topic,
          latestScore: record.latestScorePercent,
        });
      }
    }
  }

  return {
    topicsCount: state.topicsExplored.length,
    quizzesCompleted,
    averageAccuracy,
    weakTopics,
  };
}
