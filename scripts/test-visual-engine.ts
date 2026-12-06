import assert from 'node:assert/strict';
import {
  evaluateMathExpression,
  normalizeMathExpression,
  validateMathExpression,
} from '../src/utils/mathExpression.ts';
import { validateMermaidCode, validateVisualSpec } from '../src/utils/visualValidator.ts';
import { classifyVisualNeed } from '../src/server/visualClassifier.ts';
import { buildAdaptivePlan } from '../src/server/adaptiveEngine.ts';
import { formatResourceAsMarkdown } from '../src/services/export/docxExport.ts';
import {
  buildTimelineSvgMarkup,
  sanitizeSvgForExport,
} from '../src/services/export/visualDownload.ts';
import type { AcademicResource } from '../src/types/edvanta.ts';

function runTests() {
  console.log('=== Edvanta Visual Learning Engine Unit Tests ===');

  // 1. Safe Math Expression Parser Tests (no eval)
  assert.equal(normalizeMathExpression('y = x²'), 'x^2');
  assert.equal(normalizeMathExpression('f(x) = 2x + 3'), '2x+3');
  assert.equal(evaluateMathExpression('x^2', 3), 9);
  assert.equal(evaluateMathExpression('x^2', -4), 16);
  assert.equal(evaluateMathExpression('2*x + 3', 5), 13);
  assert.equal(evaluateMathExpression('2x + 3', 5), 13);
  assert.equal(evaluateMathExpression('a*x^2 + b*x + c', 2, { a: 2, b: -1, c: 4 }), 10);
  assert.ok(Math.abs((evaluateMathExpression('sin(pi/2)', 0) ?? 0) - 1) < 1e-6);

  const badMath1 = validateMathExpression('alert(1)');
  assert.equal(badMath1.valid, false, 'Unsafe function call must be rejected');
  const badMath2 = validateMathExpression('2*(x+1');
  assert.equal(badMath2.valid, false, 'Unbalanced parenthesis must be rejected');
  console.log('PASS: Math expression parser & safety validation');

  // 2. Mermaid Safety Validator
  assert.equal(
    validateMermaidCode('flowchart TD\n  A[Start] --> B[End]').valid,
    true,
    'Valid flowchart Mermaid must pass'
  );
  assert.equal(
    validateMermaidCode('flowchart TD\n  A[<script>alert(1)</script>]').valid,
    false,
    'Mermaid XSS script tag must be rejected'
  );
  assert.equal(
    validateMermaidCode('random invalid header\n A --> B').valid,
    false,
    'Unknown Mermaid diagram type must be rejected'
  );
  console.log('PASS: Mermaid security & syntax validator');

  // 3. VisualSpec Structural Validation
  const commResult = validateVisualSpec({
    visualType: 'block_diagram',
    interactivePreset: 'step_process',
    title: 'Basic Communication System',
    summary: 'Shows how information travels from source to destination.',
    canRenderReliably: true,
    nodes: [
      { id: '1', label: 'Information Source', type: 'source' },
      { id: '2', label: 'Transmitter', type: 'process' },
      { id: '2', label: 'Duplicate Should Skip', type: 'process' },
      { id: '3', label: 'Channel', type: 'channel' },
    ],
    connections: [
      { from: '1', to: '2', label: 'Message' },
      { from: '2', to: '3', label: 'Signal' },
      { from: '2', to: '999', label: 'Dangling edge filtered' },
    ],
    components: [{ name: 'Transmitter', role: 'Encodes message into signal.' }],
    operationSteps: ['Source generates message', 'Transmitter modulates signal'],
    keyTakeaway: 'Every communication link converts messages into transmittable signals.',
  });
  assert.equal(commResult.valid, true);
  assert.equal(commResult.sanitized?.nodes?.length, 3, 'Duplicate node ID skipped cleanly');
  assert.equal(commResult.sanitized?.connections?.length, 2, 'Dangling edge filtered out');

  // Rejection on canRenderReliably: false
  const unreliable = validateVisualSpec({
    visualType: 'scientific_schematic',
    interactivePreset: 'none',
    title: 'Uncertain Complex Reaction',
    summary: 'N/A',
    canRenderReliably: false,
    limitationNote: 'Exact molecular bond angles require quantum data not provided.',
    components: [],
    operationSteps: [],
    keyTakeaway: '',
  });
  assert.equal(unreliable.valid, false);
  assert.match(unreliable.reason || '', /quantum data/i);

  // Bohr atom shell validation (Carbon: 6 electrons -> [2, 4])
  const atomResult = validateVisualSpec({
    visualType: 'chemical_molecular_model',
    interactivePreset: 'bohr_atom',
    title: 'Structure of Carbon Atom',
    summary: 'Carbon has 6 protons, 6 neutrons, and 6 electrons.',
    canRenderReliably: true,
    atomicSpec: {
      elementName: 'Carbon',
      symbol: 'C',
      atomicNumber: 6,
      massNumber: 12,
      protons: 6,
      neutrons: 6,
      electrons: 6,
      shells: [1, 5], // Incorrect shell input must be auto-corrected to [2, 4]
    },
    components: [{ name: 'Nucleus', role: 'Contains protons and neutrons.' }],
    operationSteps: ['2 electrons occupy K shell', '4 valence electrons occupy L shell'],
    keyTakeaway: 'Electrons fill inner shells first (2, 8, 8 rule).',
  });
  assert.equal(atomResult.valid, true);
  assert.deepEqual(atomResult.sanitized?.atomicSpec?.shells, [2, 4]);

  // Math plot validation: inverted bounds normalize cleanly; unsafe expression is rejected
  const normalizedBoundsPlot = validateVisualSpec({
    visualType: 'math_graph',
    interactivePreset: 'math_graph',
    title: 'Normalized Bounds Graph',
    summary: 'Test',
    canRenderReliably: true,
    mathPlot: {
      equations: [{ expr: 'x^2', label: 'y = x²' }],
      xMin: 10,
      xMax: -10,
      yMin: -5,
      yMax: 5,
    },
    components: [],
    operationSteps: [],
    keyTakeaway: '',
  });
  assert.equal(normalizedBoundsPlot.valid, true);
  assert.equal(normalizedBoundsPlot.sanitized?.mathPlot?.xMin, -10);
  assert.equal(normalizedBoundsPlot.sanitized?.mathPlot?.xMax, 10);

  const badPlot = validateVisualSpec({
    visualType: 'math_graph',
    interactivePreset: 'math_graph',
    title: 'Unsafe Expression Graph',
    summary: 'Test',
    canRenderReliably: true,
    mathPlot: {
      equations: [{ expr: 'alert(1)', label: 'bad' }],
      xMin: -5,
      xMax: 5,
      yMin: -5,
      yMax: 5,
    },
    components: [],
    operationSteps: [],
    keyTakeaway: '',
  });
  assert.equal(badPlot.valid, false, 'Unsafe math expression must fail validation');
  console.log('PASS: VisualSpec structural, Bohr shell & limitation validation');

  // 4. All 10 Required Educational Prompts Classifier Verification
  const requiredPrompts: Array<{
    name: string;
    prompt: string;
    expectedType: string;
    expectedPreset: string;
  }> = [
    {
      name: '1. Electric motor',
      prompt: 'Explain the working of an electric motor using a diagram.',
      expectedType: 'physics_model',
      expectedPreset: 'electric_motor',
    },
    {
      name: '2. Basic communication system',
      prompt: 'Draw a basic communication system block diagram.',
      expectedType: 'block_diagram',
      expectedPreset: 'step_process',
    },
    {
      name: '3. Photosynthesis',
      prompt: 'Explain photosynthesis using a labeled model.',
      expectedType: 'biological_model',
      expectedPreset: 'photosynthesis',
    },
    {
      name: '4. Human digestive system',
      prompt: 'Draw and explain the human digestive system.',
      expectedType: 'biological_model',
      expectedPreset: 'digestive_system',
    },
    {
      name: '5. Graph y = x²',
      prompt: 'Graph y = x².',
      expectedType: 'math_graph',
      expectedPreset: 'math_graph',
    },
    {
      name: '6. Series and parallel circuits',
      prompt: 'Explain series and parallel electrical circuits.',
      expectedType: 'electrical_circuit',
      expectedPreset: 'circuit_dc',
    },
    {
      name: '7. Water cycle',
      prompt: 'Explain the water cycle.',
      expectedType: 'process_diagram',
      expectedPreset: 'water_cycle',
    },
    {
      name: '8. Computer IPO model',
      prompt: 'Draw the input-process-output model of a computer.',
      expectedType: 'computer_architecture',
      expectedPreset: 'ipo_computer',
    },
    {
      name: '9. Structure of an atom',
      prompt: 'Explain the structure of an atom.',
      expectedType: 'chemical_molecular_model',
      expectedPreset: 'bohr_atom',
    },
    {
      name: '10. Working of a transformer',
      prompt: 'Explain the working of a transformer.',
      expectedType: 'physics_model',
      expectedPreset: 'transformer',
    },
  ];

  for (const tc of requiredPrompts) {
    const plan = buildAdaptivePlan({ prompt: tc.prompt });
    assert.equal(plan.visual.needsVisual, true, `${tc.name} must auto-enable visual`);
    assert.equal(plan.visual.visualType, tc.expectedType, `${tc.name} visualType`);
    assert.equal(plan.visual.interactivePreset, tc.expectedPreset, `${tc.name} interactivePreset`);
  }

  // Non-visual intents must NOT get forced diagrams
  assert.equal(
    classifyVisualNeed('Write a formal sick leave application to the Principal.', 'application', 'correspondence')
      .needsVisual,
    false
  );
  assert.equal(
    classifyVisualNeed('Translate this paragraph into Urdu.', 'translation', 'translation').needsVisual,
    false
  );
  assert.equal(
    classifyVisualNeed(
      'Prepare a Grade 5 Mathematics worksheet from chapters 1-6, 30 marks.',
      'worksheet',
      'assessment'
    ).needsVisual,
    false
  );
  console.log('PASS: All 10 visual prompt detections + non-visual filtering');

  // 5. Markdown Export Verification
  const dummyResource: AcademicResource = {
    id: 'test-1',
    title: 'Basic Communication System',
    subtitle: 'Physics / Engineering',
    intent: 'detailed_explanation',
    renderFormat: 'prose_blocks',
    audience: 'teacher',
    extractedParams: {
      grade: 'Grade 10',
      subject: 'Computer Science',
      board: 'General',
      textbook: 'General Curriculum',
      chaptersOrTopics: 'Communication',
      difficulty: 'Medium',
      totalMarks: 0,
      questionFormats: [],
      documentType: 'Visual Guide',
      language: 'English',
    },
    blocks: [{ type: 'paragraph', text: 'Signal transmission overview.' }],
    visualSpec: commResult.sanitized,
    instructions: [],
    learningObjectives: [],
    sections: [],
    answerKey: [],
    markingSchemeNotes: '',
    groundingLevel: 'general_curriculum_draft',
    groundingSourceId: null,
    groundingSourceLabel: null,
    groundingNotice: 'General draft',
    createdAt: new Date().toISOString(),
    updatedAt: new Date().toISOString(),
  };

  const md = formatResourceAsMarkdown(dummyResource);
  assert.ok(md.includes('Visual Learning Guide: Basic Communication System'));
  assert.ok(md.includes('Key Components'));
  assert.ok(md.includes('Key Takeaway'));
  console.log('PASS: Visual Markdown export integration');

  // 6. Phase 3: Comparison diagram detection, validation, and SVG/PNG serialization helpers
  const comparePlan = buildAdaptivePlan({
    prompt: 'Draw a comparison diagram of mitosis and meiosis.',
  });
  assert.equal(comparePlan.visual.needsVisual, true);
  assert.equal(comparePlan.visual.visualType, 'comparison_diagram');

  const compareVisual = validateVisualSpec({
    visualType: 'comparison_diagram',
    interactivePreset: 'step_process',
    title: 'Mitosis vs Meiosis',
    summary: 'Compares somatic cell division with gamete division.',
    canRenderReliably: true,
    comparisonSpec: {
      left: {
        name: 'Mitosis',
        badge: 'Diploid 2n',
        points: ['1 division', '2 identical daughter cells'],
      },
      right: {
        name: 'Meiosis',
        badge: 'Haploid n',
        points: ['2 divisions', '4 genetically distinct gametes'],
      },
      sharedBasis: ['Both replicate DNA before division'],
    },
    components: [{ name: 'Mitosis', role: 'Growth and tissue repair' }],
    operationSteps: ['Compare divisions', 'Compare ploidy'],
    keyTakeaway: 'Mitosis preserves chromosome count while meiosis halves it.',
  });
  assert.equal(compareVisual.valid, true);
  assert.equal(compareVisual.sanitized?.comparisonSpec?.left.name, 'Mitosis');

  const compareMd = formatResourceAsMarkdown({
    ...dummyResource,
    title: 'Mitosis vs Meiosis',
    visualSpec: compareVisual.sanitized,
  });
  assert.ok(compareMd.includes('Mitosis vs Meiosis'));
  assert.ok(compareMd.includes('2 identical daughter cells'));

  const rawSvg = '<svg viewBox="0 0 600 320" onclick="alert(1)"><script>bad()</script><rect x="10" y="10" width="80" height="40"/></svg>';
  const cleanSvg = sanitizeSvgForExport(rawSvg);
  assert.ok(cleanSvg.includes('xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(cleanSvg.includes('width="600" height="320"'));
  assert.ok(!cleanSvg.includes('<script'));
  assert.ok(!cleanSvg.includes('onclick='));

  const timelineSvg = buildTimelineSvgMarkup({
    visualType: 'timeline',
    interactivePreset: 'step_process',
    title: 'Pakistan Movement Timeline',
    summary: 'Key milestones',
    canRenderReliably: true,
    timelineEvents: [
      { dateOrOrder: '1940', title: 'Lahore Resolution', detail: 'Adopted at Minto Park.' },
      { dateOrOrder: '1947', title: 'Independence', detail: 'Creation of Pakistan.' },
    ],
    components: [],
    operationSteps: [],
    keyTakeaway: 'Constitutional milestones leading to 1947.',
  });
  assert.ok(timelineSvg.startsWith('<svg xmlns="http://www.w3.org/2000/svg"'));
  assert.ok(timelineSvg.includes('Lahore Resolution'));
  console.log('PASS [Phase 3]: Comparison diagram, SVG sanitizer & timeline SVG export verified');
  console.log('=== ALL VISUAL ENGINE UNIT TESTS PASSED ===');
}

runTests();
