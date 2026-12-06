import assert from 'node:assert/strict';
import {
  formatResourceAsMarkdown,
  formatResourceAsPlainText,
  generateResourceDocxBlob,
} from '../src/services/export/docxExport.ts';
import { generateResourcePdfBlob } from '../src/services/export/pdfExport.ts';
import type { AcademicResource } from '../src/types/edvanta.ts';

async function runExportTests() {
  const sampleWorksheet: AcademicResource = {
    id: 'exp-1',
    title: 'Grade 5 Mathematics Worksheet',
    subtitle: 'Chapters 1–6 · Medium Difficulty',
    intent: 'worksheet',
    renderFormat: 'assessment',
    audience: 'teacher',
    extractedParams: {
      grade: 'Grade 5',
      subject: 'Mathematics',
      board: 'Punjab Textbook Board',
      textbook: 'Mathematics 5',
      chaptersOrTopics: 'Fractions & Decimals',
      difficulty: 'Medium',
      totalMarks: 10,
      questionFormats: ['MCQ', 'Short Question'],
      documentType: 'Worksheet',
      language: 'English',
    },
    showStudentHeader: true,
    showMarks: true,
    learningObjectives: ['Add and subtract fractions with unlike denominators'],
    instructions: ['Attempt all questions neatly.'],
    sections: [
      {
        id: 'sec-1',
        title: 'Section A: Multiple Choice',
        instructions: 'Choose the correct option.',
        sectionMarks: 4,
        questions: [
          {
            id: 'q-1',
            number: 1,
            format: 'MCQ',
            prompt: 'What is 1/2 + 1/4?',
            marks: 2,
            options: ['1/4', '3/4', '2/6', '1/8'],
          },
          {
            id: 'q-2',
            number: 2,
            format: 'Short Question',
            prompt: 'Convert 0.75 into a fraction in simplest form.',
            marks: 2,
          },
        ],
      },
    ],
    answerKey: [
      { questionNumber: '1', answer: 'B (3/4)', markingNote: '1 mark per correct choice' },
      { questionNumber: '2', answer: '3/4', markingNote: '1 mark method, 1 mark answer' },
    ],
    markingSchemeNotes: 'Award partial credit for valid steps.',
    visualSpec: {
      visualType: 'math_graph',
      interactivePreset: 'math_graph',
      title: 'Fraction Visualization',
      summary: 'Visual comparison of halves and quarters.',
      canRenderReliably: true,
      components: [{ name: 'Unit Whole', role: 'Represents 1 whole bar.' }],
      operationSteps: ['Divide into 4 equal parts', 'Shade 3 out of 4 parts'],
      keyTakeaway: '1/2 + 1/4 equals 3/4.',
      practiceQuestion: { prompt: 'What is 1/4 + 1/4?', answer: '1/2' },
    },
    groundingLevel: 'general_curriculum_draft',
    groundingSourceId: null,
    groundingSourceLabel: null,
    groundingNotice: 'General curriculum draft.',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const md = formatResourceAsMarkdown(sampleWorksheet);
  assert.ok(md.includes('Grade 5 Mathematics Worksheet'));
  assert.ok(md.includes('Visual Learning Guide: Fraction Visualization'));

  const txt = formatResourceAsPlainText(sampleWorksheet);
  assert.ok(txt.includes('What is 1/2 + 1/4?'));
  assert.ok(!txt.includes('##'));

  const docxBlob = await generateResourceDocxBlob(sampleWorksheet);
  const docxBytes = new Uint8Array(await docxBlob.arrayBuffer());
  assert.ok(docxBytes.byteLength > 1000, 'DOCX blob must be non-empty');
  assert.equal(docxBytes[0], 0x50, 'DOCX must be valid ZIP PK header (P)');
  assert.equal(docxBytes[1], 0x4b, 'DOCX must be valid ZIP PK header (K)');

  const pdfBlob = await generateResourcePdfBlob(sampleWorksheet);
  const pdfBytes = new Uint8Array(await pdfBlob.arrayBuffer());
  const pdfHeader = new TextDecoder().decode(pdfBytes.slice(0, 5));
  assert.ok(pdfBytes.byteLength > 1000, 'PDF blob must be non-empty');
  assert.equal(pdfHeader, '%PDF-', 'PDF must start with valid %PDF- header');

  console.log(
    `ALL EXPORT TESTS PASSED (DOCX=${docxBytes.byteLength} bytes, PDF=${pdfBytes.byteLength} bytes, MD=${md.length} chars)`
  );
}

runExportTests();
