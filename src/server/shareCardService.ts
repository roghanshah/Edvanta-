import crypto from 'node:crypto';
import { dbCreateShareCard, dbGetShareCardByToken } from './supabaseServer.ts';
import type {
  AcademicResource,
  GeniusCardQuestion,
  GeniusCardRecord,
  GeniusCardType,
} from '../types/edvanta.ts';

const MAX_CARDS_IN_MEMORY = 500;
const TOKEN_REGEX = /^[A-Za-z0-9_-]{6,32}$/;

const shareCardStore = new Map<string, GeniusCardRecord>();

export interface CreateShareCardInput {
  cardType?: GeniusCardType | string;
  title: string;
  subject?: string;
  grade?: string;
  keySummary: string;
  formulaOrHighlight?: string;
  bulletPoints?: string[];
  challengeQuestion?: GeniusCardQuestion | null;
  visualTitle?: string;
  visualType?: string;
}

function clampText(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

function normalizeCardType(raw?: string): GeniusCardType {
  if (
    raw === 'formula_card' ||
    raw === 'quiz_challenge' ||
    raw === 'study_milestone' ||
    raw === 'concept_card'
  ) {
    return raw;
  }
  return 'concept_card';
}

function sanitizeChallengeQuestion(
  raw?: GeniusCardQuestion | null
): GeniusCardQuestion | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const prompt = clampText(raw.prompt, 240);
  const correctAnswer = clampText(raw.correctAnswer, 120);
  const explanation = clampText(raw.explanation, 280);
  if (!prompt || !correctAnswer) return undefined;

  const type: 'mcq' | 'true_false' | 'short_answer' =
    raw.type === 'true_false'
      ? 'true_false'
      : raw.type === 'short_answer'
      ? 'short_answer'
      : 'mcq';
  const options =
    type === 'true_false'
      ? ['True', 'False']
      : type === 'mcq' && Array.isArray(raw.options)
      ? raw.options.map((o) => clampText(o, 100)).filter(Boolean).slice(0, 4)
      : undefined;

  if (type === 'mcq' && (!options || options.length < 2)) return undefined;

  return {
    prompt,
    type,
    ...(options ? { options } : {}),
    correctAnswer,
    explanation: explanation || 'Review the core concept summary on this Genius Card.',
  };
}

/**
 * Strictly allowlists non-personal educational fields so zero PII
 * (userId, email, teacher name, school, city, phone) can ever leak onto public /challenge/:token links.
 */
export function buildSanitizedCardPayload(input: CreateShareCardInput): Omit<GeniusCardRecord, 'shareToken' | 'createdAt'> {
  const title = clampText(input.title, 140);
  const keySummary = clampText(input.keySummary, 360);
  if (!title || !keySummary) {
    throw new Error('Title and key summary are required to create a Genius Card.');
  }

  const subject = clampText(input.subject, 60) || 'General';
  const grade = clampText(input.grade, 40) || 'General';
  const formulaOrHighlight = clampText(input.formulaOrHighlight, 200) || undefined;
  const visualTitle = clampText(input.visualTitle, 100) || undefined;
  const visualType = clampText(input.visualType, 50) || undefined;

  const bulletPoints = Array.isArray(input.bulletPoints)
    ? input.bulletPoints
        .map((b) => clampText(b, 140))
        .filter(Boolean)
        .slice(0, 3)
    : [];

  const challengeQuestion = sanitizeChallengeQuestion(input.challengeQuestion);

  return {
    cardType: normalizeCardType(input.cardType),
    title,
    subject,
    grade,
    keySummary,
    ...(formulaOrHighlight ? { formulaOrHighlight } : {}),
    bulletPoints,
    ...(challengeQuestion ? { challengeQuestion } : {}),
    ...(visualTitle ? { visualTitle } : {}),
    ...(visualType ? { visualType } : {}),
  };
}

export function generateShareToken(): string {
  return crypto.randomBytes(6).toString('base64url');
}

export function createShareCard(input: CreateShareCardInput): GeniusCardRecord {
  const sanitized = buildSanitizedCardPayload(input);
  let token = generateShareToken();
  while (shareCardStore.has(token)) {
    token = generateShareToken();
  }

  const record: GeniusCardRecord = {
    shareToken: token,
    ...sanitized,
    createdAt: new Date().toISOString(),
  };

  if (shareCardStore.size >= MAX_CARDS_IN_MEMORY) {
    const oldestKey = shareCardStore.keys().next().value;
    if (oldestKey) {
      shareCardStore.delete(oldestKey);
    }
  }
  shareCardStore.set(token, record);
  return record;
}

export function getShareCardByToken(token: string): GeniusCardRecord | null {
  const trimmed = (token || '').trim();
  if (!TOKEN_REGEX.test(trimmed)) return null;
  return shareCardStore.get(trimmed) ?? null;
}

export async function createShareCardPersistent(
  input: CreateShareCardInput
): Promise<GeniusCardRecord> {
  const record = createShareCard(input);
  await dbCreateShareCard(record);
  return record;
}

export async function getShareCardByTokenPersistent(
  token: string
): Promise<GeniusCardRecord | null> {
  const local = getShareCardByToken(token);
  if (local) return local;
  const trimmed = (token || '').trim();
  if (!TOKEN_REGEX.test(trimmed)) return null;
  const fromDb = await dbGetShareCardByToken(trimmed);
  if (fromDb) {
    shareCardStore.set(trimmed, fromDb);
    return fromDb;
  }
  return null;
}

/**
 * Helper used on the client/tests to derive a clean Genius Card draft from an AcademicResource
 * without copying any personal/session metadata.
 */
export function buildCardDraftFromResource(
  resource: AcademicResource,
  preferredType?: GeniusCardType
): CreateShareCardInput {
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
    keySummary = `${resource.mathSolution.required || resource.title} — Answer: ${resource.mathSolution.finalAnswer}`;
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
          explanation: answerMatch.markingNote || 'Check the worked solution.',
        };
      }
    }
  }

  return {
    cardType,
    title: resource.title,
    subject: resource.extractedParams.subject,
    grade: resource.extractedParams.grade,
    keySummary: clampText(keySummary, 320),
    formulaOrHighlight: formulaOrHighlight ? clampText(formulaOrHighlight, 180) : undefined,
    bulletPoints: bullets.map((b) => clampText(b, 130)).filter(Boolean).slice(0, 3),
    challengeQuestion,
    visualTitle: resource.visualSpec?.title,
    visualType: resource.visualSpec?.visualType,
  };
}
