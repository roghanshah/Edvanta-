import { ThinkingLevel, Type } from '@google/genai';
import { buildQuizCacheKey, quizConceptCache } from './conceptCache.ts';
import {
  EdvantaAiError,
  executeWithPrimaryAndFallback,
  type ReliabilityRuntimeOptions,
} from './geminiService.ts';
import type {
  AcademicResource,
  InteractiveQuizQuestion,
  InteractiveQuizQuestionType,
  InteractiveQuizSet,
  QuizDifficulty,
} from '../types/edvanta.ts';

export interface GenerateQuizInput {
  topic?: string;
  subject?: string;
  grade?: string;
  difficulty?: QuizDifficulty | string | null;
  questionCount?: number;
  language?: string;
  sourceResource?: AcademicResource | null;
}

const QUIZ_RESPONSE_SCHEMA: Record<string, unknown> = {
  type: Type.OBJECT,
  properties: {
    topic: { type: Type.STRING },
    subject: { type: Type.STRING },
    grade: { type: Type.STRING },
    questions: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          type: {
            type: Type.STRING,
            enum: ['mcq', 'true_false', 'short_answer'],
          },
          prompt: { type: Type.STRING },
          options: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          correctAnswer: { type: Type.STRING },
          acceptedKeywords: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          explanation: { type: Type.STRING },
          conceptTag: { type: Type.STRING },
        },
        required: ['type', 'prompt', 'correctAnswer', 'explanation', 'conceptTag'],
      },
    },
  },
  required: ['topic', 'subject', 'grade', 'questions'],
};

function normalizeDifficulty(raw?: string | null): QuizDifficulty {
  const lower = String(raw || '').toLowerCase();
  if (lower === 'easy') return 'Easy';
  if (lower === 'hard') return 'Hard';
  return 'Medium';
}

function summarizeSourceResource(resource: AcademicResource): string {
  const lines: string[] = [
    `Title: ${resource.title}`,
    `Subject: ${resource.extractedParams.subject}`,
    `Grade: ${resource.extractedParams.grade}`,
    `Topic: ${resource.extractedParams.chaptersOrTopics || resource.title}`,
  ];
  if (resource.directAnswer) {
    lines.push(`Core Explanation: ${resource.directAnswer.slice(0, 500)}`);
  }
  if (resource.blocks && resource.blocks.length > 0) {
    const snippets = resource.blocks
      .slice(0, 4)
      .map((b) => [b.heading, b.text, ...(b.items || [])].filter(Boolean).join(' '))
      .join(' | ');
    lines.push(`Content Highlights: ${snippets.slice(0, 700)}`);
  }
  if (resource.mathSolution) {
    lines.push(
      `Math Formula: ${resource.mathSolution.formula || 'N/A'} | Final Answer: ${resource.mathSolution.finalAnswer}`
    );
  }
  if (resource.visualSpec) {
    lines.push(
      `Visual Concept: ${resource.visualSpec.title} — ${resource.visualSpec.keyTakeaway}`
    );
  }
  return lines.join('\n');
}

function normalizeQuizQuestion(
  raw: Record<string, unknown>,
  idx: number,
  fallbackConcept: string
): InteractiveQuizQuestion | null {
  const prompt = String(raw.prompt || '').trim();
  if (!prompt) return null;

  const rawType = String(raw.type || 'mcq').toLowerCase() as InteractiveQuizQuestionType;
  const type: InteractiveQuizQuestionType =
    rawType === 'true_false' || rawType === 'short_answer' ? rawType : 'mcq';

  let options = Array.isArray(raw.options)
    ? raw.options.map((o) => String(o || '').trim()).filter(Boolean)
    : [];

  let correctAnswer = String(raw.correctAnswer || '').trim();
  const explanation =
    String(raw.explanation || '').trim() ||
    `Review the key principle for ${fallbackConcept}.`;
  const conceptTag = String(raw.conceptTag || '').trim() || fallbackConcept;

  if (type === 'true_false') {
    options = ['True', 'False'];
    const lowerAns = correctAnswer.toLowerCase();
    correctAnswer =
      lowerAns.startsWith('f') || lowerAns === 'false' || lowerAns === 'غلط'
        ? 'False'
        : 'True';
  } else if (type === 'mcq') {
    // Strip leading "A. " / "B) " prefixes cleanly for uniform comparison
    options = options
      .map((opt) => opt.replace(/^[A-D][).:\-]\s+/i, '').trim())
      .filter(Boolean);

    if (options.length < 2) {
      return null;
    }

    // Match letter-only answers ("A", "B", "C", "D") or prefixed answers to actual option text
    const strippedAnswer = correctAnswer.replace(/^[A-D][).:\-]\s+/i, '').trim();
    const letterOnly = correctAnswer.match(/^([A-D])$/i);
    if (letterOnly) {
      const optIdx = letterOnly[1].toUpperCase().charCodeAt(0) - 65;
      correctAnswer = options[optIdx] || options[0];
    } else {
      const exactOpt = options.find(
        (o) => o.toLowerCase() === strippedAnswer.toLowerCase()
      );
      correctAnswer = exactOpt || strippedAnswer || options[0];
      if (!exactOpt && !options.includes(correctAnswer)) {
        options[0] = correctAnswer;
      }
    }
  } else {
    options = undefined as unknown as string[];
    if (!correctAnswer) return null;
  }

  const acceptedKeywords =
    type === 'short_answer'
      ? Array.isArray(raw.acceptedKeywords) && raw.acceptedKeywords.length > 0
        ? raw.acceptedKeywords.map((k) => String(k || '').trim()).filter(Boolean)
        : correctAnswer
            .split(/[\s,;]+/)
            .map((w) => w.trim())
            .filter((w) => w.length >= 3)
            .slice(0, 4)
      : undefined;

  return {
    id: `quiz-q-${idx + 1}-${Math.random().toString(36).slice(2, 6)}`,
    number: idx + 1,
    type,
    prompt,
    ...(type !== 'short_answer' ? { options } : {}),
    correctAnswer,
    ...(acceptedKeywords ? { acceptedKeywords } : {}),
    explanation,
    conceptTag,
  };
}

export async function generateInteractiveQuiz(
  input: GenerateQuizInput,
  runtimeOptions?: ReliabilityRuntimeOptions
): Promise<InteractiveQuizSet> {
  const source = input.sourceResource || null;
  const topic =
    (input.topic || '').trim() ||
    source?.extractedParams.chaptersOrTopics ||
    source?.title ||
    '';

  if (!topic) {
    throw new EdvantaAiError(
      'Please provide a topic or open a learning resource to generate a quiz.',
      400,
      'MISSING_QUIZ_TOPIC',
      false
    );
  }

  const subject =
    (input.subject || '').trim() || source?.extractedParams.subject || 'General Science';
  const grade = (input.grade || '').trim() || source?.extractedParams.grade || 'Grade 8';
  const difficulty = normalizeDifficulty(input.difficulty);
  const language =
    (input.language || '').trim() || source?.extractedParams.language || 'English';
  const count = Math.min(5, Math.max(3, Math.round(Number(input.questionCount) || 4)));

  const systemInstruction = `You are Edvanta Genius Quiz Engine.
Generate an accurate, engaging ${count}-question interactive check-for-understanding quiz as strict JSON.

REQUIREMENTS:
1. Question Count: Exactly ${count} questions.
2. Question Variety: Include a mix of:
   - "mcq" (4 clear, plausible options; correctAnswer MUST match the exact text of one option without A/B/C prefix)
   - "true_false" (options: ["True", "False"]; correctAnswer MUST be "True" or "False")
   - "short_answer" (concise 1-6 word or numeric answer in correctAnswer + 2-4 acceptedKeywords)
3. Difficulty Calibration (${difficulty}):
   - Easy: foundational definitions, recall, straightforward single-step checks.
   - Medium: conceptual application, cause-effect, 2-step reasoning.
   - Hard: multi-step problem solving, edge-case analysis, synthesis.
4. Language: "${language}". (If Urdu, write prompts and explanations in Urdu script; keep "type" strictly as "mcq" | "true_false" | "short_answer").
5. Explanations & Concept Tags:
   - Every question MUST have a clear 1-2 sentence explanation of why the answer is right.
   - Every question MUST have a concise 2-4 word conceptTag (e.g., "Ohm's Law", "Light Reactions", "Quadratic Roots") for weakness tracking.`;

  const sourceContext = source ? `\n\nReference Lesson/Resource:\n${summarizeSourceResource(source)}` : '';
  const userPrompt = `Create a ${difficulty} difficulty ${count}-question interactive quiz on:
Topic: ${topic}
Subject: ${subject}
Grade Level: ${grade}
Output Language: ${language}${sourceContext}`;

  const useCache = !runtimeOptions?.executor && !source;
  const quizCacheKey = useCache
    ? buildQuizCacheKey({
        topic,
        subject,
        grade,
        difficulty,
        questionCount: count,
        language,
      })
    : null;

  if (quizCacheKey) {
    const cachedQuiz = quizConceptCache.get(quizCacheKey);
    if (cachedQuiz) {
      return cachedQuiz;
    }
  }

  const { parsed, modelUsed, usedFallback } = await executeWithPrimaryAndFallback(
    {
      contents: userPrompt,
      config: {
        systemInstruction,
        responseMimeType: 'application/json',
        responseSchema: QUIZ_RESPONSE_SCHEMA,
        thinkingConfig: { thinkingLevel: ThinkingLevel.LOW },
      },
    },
    runtimeOptions
  );

  const rawQuestions = Array.isArray(parsed.questions)
    ? (parsed.questions as Array<Record<string, unknown>>)
    : [];

  const questions = rawQuestions
    .slice(0, 5)
    .map((q, idx) => normalizeQuizQuestion(q, idx, topic))
    .filter((q): q is InteractiveQuizQuestion => q !== null)
    .map((q, idx) => ({ ...q, number: idx + 1 }));

  if (questions.length === 0) {
    throw new EdvantaAiError(
      'Edvanta AI could not build valid quiz questions for this topic. Please retry.',
      502,
      'INVALID_QUIZ_OUTPUT',
      true
    );
  }

  const quizSet: InteractiveQuizSet = {
    id: `quiz-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
    topic: String(parsed.topic || topic).trim(),
    subject: String(parsed.subject || subject).trim(),
    grade: String(parsed.grade || grade).trim(),
    difficulty,
    language,
    questions,
    modelUsed,
    usedFallback,
    createdAt: new Date().toISOString(),
  };

  if (quizCacheKey) {
    quizConceptCache.set(quizCacheKey, quizSet);
  }

  return quizSet;
}
