import assert from 'node:assert/strict';
import {
  EdvantaAiError,
  generateAcademicResource,
  validateImagePayloads,
  type GenerateContentExecutor,
  type MultimodalContents,
} from '../src/server/geminiService.ts';
import { computeScaledDimensions } from '../src/utils/imageCompression.ts';

const SAMPLE_BASE64 = 'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==';

async function runTests() {
  // Test 1: validateImagePayloads enforces count, MIME, strips data URI prefix
  {
    const cleaned = validateImagePayloads([
      {
        name: 'notebook-page.jpg',
        mimeType: 'image/jpeg',
        base64Data: `data:image/jpeg;base64,${SAMPLE_BASE64}`,
      },
    ]);
    assert.equal(cleaned.length, 1);
    assert.equal(cleaned[0].base64Data, SAMPLE_BASE64);
    assert.equal(cleaned[0].mimeType, 'image/jpeg');

    assert.throws(
      () =>
        validateImagePayloads(
          Array.from({ length: 5 }, (_, idx) => ({
            name: `img-${idx}.jpg`,
            mimeType: 'image/jpeg' as const,
            base64Data: SAMPLE_BASE64,
          }))
        ),
      (err: unknown) => err instanceof EdvantaAiError && err.code === 'TOO_MANY_IMAGES'
    );

    assert.throws(
      () =>
        validateImagePayloads([
          {
            name: 'document.pdf',
            mimeType: 'application/pdf' as unknown as 'image/jpeg',
            base64Data: SAMPLE_BASE64,
          },
        ]),
      (err: unknown) => err instanceof EdvantaAiError && err.code === 'UNSUPPORTED_IMAGE_MIME'
    );

    assert.throws(
      () =>
        validateImagePayloads([
          {
            name: 'empty.png',
            mimeType: 'image/png',
            base64Data: '   ',
          },
        ]),
      (err: unknown) => err instanceof EdvantaAiError && err.code === 'IMAGE_SIZE_INVALID'
    );

    console.log('PASS [Test 1]: validateImagePayloads validates count, MIME, emptiness, and strips prefixes.');
  }

  // Test 2: generateAcademicResource with imageAttachments + empty prompt builds inlineData + text parts
  {
    const capturedPayloads: MultimodalContents[] = [];
    const mockExecutor: GenerateContentExecutor = async ({ contents }) => {
      capturedPayloads.push(contents);
      return {
        text: JSON.stringify({
          status: 'ready',
          clarificationQuestion: '',
          intent: 'mathematical_problem',
          renderFormat: 'math_solution',
          audience: 'student',
          assumptionsNote: '',
          imageAnalysis: {
            detectedKind: 'handwritten_problem',
            extractedTextSummary: 'Handwritten algebra problem: Solve 2x + 5 = 13.',
            readability: 'clear',
          },
          extractedParams: {
            grade: 'Grade 7',
            subject: 'Mathematics',
            board: 'General',
            textbook: 'Uploaded Photo',
            chaptersOrTopics: 'Linear Equations',
            difficulty: 'Medium',
            totalMarks: 0,
            questionFormats: [],
            documentType: 'Math Solution',
            language: 'English',
          },
          title: 'Step-by-Step Solution: 2x + 5 = 13',
          subtitle: 'Extracted from handwritten problem photo',
          mathSolution: {
            given: ['2x + 5 = 13'],
            required: 'Find the value of x',
            formula: 'ax + b = c => x = (c - b) / a',
            substitution: '2x = 13 - 5',
            steps: ['Subtract 5 from both sides: 2x = 8', 'Divide both sides by 2: x = 4'],
            finalAnswer: 'x = 4',
            alternativeCheck: 'Substitute x = 4: 2(4) + 5 = 8 + 5 = 13 (verified)',
            commonMistakes: ['Adding 5 instead of subtracting 5 when moving across the equals sign.'],
          },
        }),
      };
    };

    const res = await generateAcademicResource(
      {
        prompt: '',
        imageAttachments: [
          {
            name: 'homework.jpg',
            mimeType: 'image/jpeg',
            base64Data: `data:image/jpeg;base64,${SAMPLE_BASE64}`,
          },
        ],
      },
      { executor: mockExecutor, silentLogs: true }
    );

    const capturedContents = capturedPayloads[0];
    assert.ok(capturedContents && typeof capturedContents === 'object' && 'parts' in capturedContents);
    assert.equal(capturedContents.parts.length, 2);
    assert.deepEqual(capturedContents.parts[0], {
      inlineData: { mimeType: 'image/jpeg', data: SAMPLE_BASE64 },
    });
    assert.ok('text' in capturedContents.parts[1] && capturedContents.parts[1].text.length > 0);

    assert.equal(res.status, 'ready');
    assert.equal(res.imageAnalysis?.detectedKind, 'handwritten_problem');
    assert.equal(res.imageAnalysis?.imageCount, 1);
    assert.equal(res.resource?.imageAnalysis?.detectedKind, 'handwritten_problem');
    assert.equal(res.resource?.mathSolution?.finalAnswer, 'x = 4');
    console.log('PASS [Test 2]: Image-only submission sends multimodal inlineData parts and returns normalized imageAnalysis.');
  }

  // Test 3: Blurry / unreadable photo safeguard preserves clarification_needed without guessing
  {
    const mockExecutor: GenerateContentExecutor = async () => ({
      text: JSON.stringify({
        status: 'clarification_needed',
        clarificationQuestion: 'The equation on the left margin is out of focus. Could you upload a sharper photo?',
        imageAnalysis: {
          detectedKind: 'handwritten_problem',
          extractedTextSummary: 'Low-contrast blurry photo; handwritten symbols illegible.',
          readability: 'unreadable',
        },
        extractedParams: {
          grade: 'General',
          subject: 'General',
          board: 'General',
          textbook: 'Uploaded Photo',
          chaptersOrTopics: 'General',
          difficulty: 'Medium',
          totalMarks: 0,
          questionFormats: [],
          documentType: 'Explanation',
          language: 'English',
        },
        title: 'Photo Needs Clearer Image',
        subtitle: 'Clarification needed',
      }),
    });

    const res = await generateAcademicResource(
      {
        prompt: 'Solve this',
        imageAttachments: [
          {
            name: 'blurry.png',
            mimeType: 'image/png',
            base64Data: SAMPLE_BASE64,
          },
        ],
      },
      { executor: mockExecutor, silentLogs: true }
    );

    assert.equal(res.status, 'clarification_needed');
    assert.equal(res.imageAnalysis?.readability, 'unreadable');
    assert.equal(res.imageAnalysis?.imageCount, 1);
    assert.ok(res.clarificationQuestion && res.clarificationQuestion.includes('sharper'));
    assert.equal(res.resource, undefined);
    console.log('PASS [Test 3]: Blurry photo safeguard returns clarification_needed with unreadable imageAnalysis.');
  }

  // Test 4: computeScaledDimensions preserves aspect ratio within 1600px
  {
    const landscape = computeScaledDimensions(4000, 3000, 1600);
    assert.deepEqual(landscape, { width: 1600, height: 1200 });

    const portrait = computeScaledDimensions(2400, 3200, 1600);
    assert.deepEqual(portrait, { width: 1200, height: 1600 });

    const alreadySmall = computeScaledDimensions(1024, 768, 1600);
    assert.deepEqual(alreadySmall, { width: 1024, height: 768 });
    console.log('PASS [Test 4]: computeScaledDimensions scales proportionally within max 1600px.');
  }

  console.log('ALL 4 MULTIMODAL TESTS PASSED');
}

runTests().catch((err) => {
  console.error('Multimodal test failed:', err);
  process.exit(1);
});
