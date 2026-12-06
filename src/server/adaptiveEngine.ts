import { Type } from '@google/genai';
import type {
  AcademicResource,
  AudienceType,
  ContentBlock,
  ConversationContextSummary,
  CorrespondenceBlock,
  ExplanationDepth,
  ExtractedParameters,
  GradeBand,
  ImageAnalysisSummary,
  ImageInputKind,
  IntentCategory,
  KnowledgeSource,
  LessonPlanBlock,
  MathSolutionBlock,
  RenderFormat,
  SciencePracticalBlock,
  SubjectDomain,
  SubjectTemplateBlock,
  TableBlock,
  TeacherPreferences,
  VisualSpec,
} from '../types/edvanta.ts';
import { validateVisualSpec } from '../utils/visualValidator.ts';
import {
  buildVisualSpecSchema,
  classifyVisualNeed,
  type VisualClassification,
} from './visualClassifier.ts';

export interface ExplicitOverrides {
  onlyAnswer: boolean;
  inTableForm: boolean;
  shortLength: boolean;
  detailedLength: boolean;
  formalStructure: boolean;
  omitAnswers: boolean;
  printable: boolean;
  noBullets: boolean;
  wantsBullets: boolean;
  includeMoral: boolean;
  requestedLanguage: 'English' | 'Urdu' | 'Roman Urdu' | 'Bilingual' | string | null;
}

export interface AdaptivePlan {
  intent: IntentCategory;
  renderFormat: RenderFormat;
  audience: AudienceType;
  subjectDomain: SubjectDomain;
  explanationDepth: ExplanationDepth;
  gradeLabel: string;
  gradeBand: GradeBand;
  language: string;
  overrides: ExplicitOverrides;
  requiresTextbookGrounding: boolean;
  contextSummary: string;
  visual: VisualClassification;
  hasImages: boolean;
}

export function detectExplicitOverrides(prompt: string): ExplicitOverrides {
  const lower = prompt.toLowerCase();

  let requestedLanguage: ExplicitOverrides['requestedLanguage'] = null;
  if (/\broman\s*urdu\b/i.test(prompt)) {
    requestedLanguage = 'Roman Urdu';
  } else if (/\bbilingual\b|\benglish\s*(and|&|\/|\+)\s*urdu\b|\burdu\s*(and|&|\/|\+)\s*english\b/i.test(prompt)) {
    requestedLanguage = 'Bilingual';
  } else if (/\bin\s+urdu\b|\burdu\s+(mein|main|me|translation|version|essay|story|application|letter|worksheet|notes)\b|\btranslate\s+(?:this|it|into|to)?\s*urdu\b/i.test(prompt) || /[\u0600-\u06FF]/.test(prompt)) {
    requestedLanguage = 'Urdu';
  } else if (/\bin\s+english\b|\btranslate\s+(?:into|to)\s+english\b/i.test(prompt)) {
    requestedLanguage = 'English';
  } else {
    const otherLangMatch = prompt.match(/\b(?:in|into|to)\s+(Arabic|French|Spanish|Sindhi|Pashto|Punjabi|Chinese|German)\b/i);
    if (otherLangMatch) {
      requestedLanguage = otherLangMatch[1];
    }
  }

  return {
    onlyAnswer: /\bonly\s+answer\b|\bjust\s+the\s+answer\b|\bdirect\s+answer\b|\bno\s+intro/i.test(lower),
    inTableForm: /\bin\s+table\s+form\b|\bas\s+a\s+table\b|\bcomparison\s+table\b|\btabular\b|\btable\s+of\b/i.test(lower),
    shortLength: /\bmake\s+it\s+short\b|\bshort\s+answer\b|\bbrief(?:ly)?\b|\bconcise\b|\b2[-–]3\s+sentences\b|\bin\s+short\b/i.test(lower),
    detailedLength: /\bexplain\s+in\s+detail\b|\bdetailed\s+(?:answer|explanation|notes)\b|\bcomprehensive\b|\bin[- ]depth\b/i.test(lower),
    formalStructure: /\bformal\s+application\b|\bformal\s+letter\b|\bformal\s+email\b|\bto\s+the\s+principal\b/i.test(lower),
    omitAnswers: /\bwithout\s+answers?\b|\bno\s+answer\s*key\b|\bstudent\s+test\b|\bfor\s+students\s+to\s+solve\b|\bhide\s+answers?\b/i.test(lower),
    printable: /\bprintable\b|\bprint[- ]friendly\b|\bready\s+to\s+print\b|\bspace\s+for\s+answers\b/i.test(lower),
    noBullets: /\bno\s+bullet\b|\bwithout\s+bullet\b|\bin\s+(?:a\s+)?paragraphs?\b/i.test(lower),
    wantsBullets: /\bbullet\s*points?\b|\bin\s+bullets?\b|\buse\s+bullets?\b|\bbulleted\b/i.test(lower),
    includeMoral: /\bwith\s+(?:a\s+)?moral\b|\bmoral\s+of\s+the\s+story\b/i.test(lower),
    requestedLanguage,
  };
}

export function detectIntent(prompt: string, overrides: ExplicitOverrides): IntentCategory {
  const lower = prompt.toLowerCase();

  // High-specificity document types first
  if (/\bemail\b/i.test(lower)) {
    return 'email';
  }
  if (/\bapplication\b|\bleave\s+request\b|\bsick\s+leave\b|\bfee\s+concession\b/i.test(lower) || (/\bto\s+the\s+principal\b/i.test(lower) && !/\bletter\b/i.test(lower))) {
    return 'application';
  }
  if (/\btranslate\b|\btranslation\b/i.test(lower)) {
    return 'translation';
  }
  if (/\blesson\s+plan\b/i.test(lower)) {
    return 'lesson_plan';
  }
  if (/\bscience\s+practical\b|\blab\s+practical\b|\bexperiment\b.*\b(?:apparatus|procedure|observations)\b|\bpractical\s+(?:of|on|for)\b/i.test(lower)) {
    return 'science_practical';
  }
  if (/\bquestion\s+paper\b|\bexam(?:ination)?\s+paper\b|\bterm\s+paper\b|\bmid[- ]?term\b|\bfinal\s+exam\b/i.test(lower)) {
    return 'question_paper';
  }
  if (/\bworksheet\b/i.test(lower)) {
    return 'worksheet';
  }
  if (/\bmcqs?\b|\bmultiple\s+choice\b/i.test(lower)) {
    return 'mcqs';
  }
  if (/\bquiz\b/i.test(lower)) {
    return 'quiz';
  }
  if (/\bhomework\b/i.test(lower)) {
    return 'homework';
  }
  if (/\bassignment\b/i.test(lower)) {
    return 'assignment';
  }
  if (/\bclassroom\s+activity\b|\bclass\s+activity\b|\bgroup\s+activity\b/i.test(lower)) {
    return 'classroom_activity';
  }
  if (/\bassessment\b|\brubric\b|\bslo\b|\bcompetency[- ]based\b/i.test(lower)) {
    return 'educational_assessment';
  }
  if (/\bcomparison\b|\bcompare\b|\bdifference\s+between\b|\bdistinguish\s+between\b|\bvs\.?\b/i.test(lower)) {
    return 'comparison';
  }
  if (overrides.inTableForm || /\btable\b/i.test(lower)) {
    return 'table';
  }
  if (/\bessay\b/i.test(lower)) {
    return 'essay';
  }
  if (/\bparagraph\b/i.test(lower)) {
    return 'paragraph';
  }
  if (/\bstory\b|\bfable\b|\bnarrative\b/i.test(lower)) {
    return 'story';
  }
  if (/\bletter\b/i.test(lower)) {
    return 'letter';
  }
  if (/\bemail\b/i.test(lower)) {
    return 'email';
  }
  if (/\bnotice\b|\bcircular\b|\bannouncement\b/i.test(lower)) {
    return 'notice';
  }
  if (/\bspeech\b/i.test(lower)) {
    return 'speech';
  }
  if (/\bdialogue\b|\bconversation\s+between\b/i.test(lower)) {
    return 'dialogue';
  }
  if (/\bdebate\b/i.test(lower)) {
    return 'debate';
  }
  if (/\bbrainstorm\b|\bideas\s+for\b/i.test(lower)) {
    return 'brainstorming';
  }
  if (/\bpresentation\b|\bslides?\b/i.test(lower)) {
    return 'presentation';
  }
  if (/\bproject\b/i.test(lower)) {
    return 'project';
  }
  if (/\bsummar(?:y|ize|ise)\b/i.test(lower)) {
    return 'summary';
  }
  if (/\bnotes\b|\brevision\s+notes\b|\bstudy\s+guide\b/i.test(lower)) {
    return 'notes';
  }
  if (/\bcode\b|\bprogram(?:ming)?\b|\bpython\b|\bjavascript\b|\bhtml\b|\bc\+\+\b|\bsql\b|\balgorithm\b/i.test(lower)) {
    return 'programming_task';
  }
  if (/\bsolve\b|\bcalculate\b|\bevaluate\b|\bfind\s+the\s+(?:value|area|volume|perimeter|speed|force|interest|roots|lcm|hcf)\b|\bword\s+problem\b|\bequation\b|\bmath\s+problem\b/i.test(lower)) {
    return 'mathematical_problem';
  }
  if (/\bdefine\b|\bdefinition\s+of\b|\bwhat\s+does\s+.+\s+mean\b/i.test(lower)) {
    return 'definition';
  }
  if (overrides.shortLength || overrides.onlyAnswer) {
    return 'short_answer';
  }
  if (overrides.detailedLength || /\bexplain\b|\bhow\s+does\b|\bwhy\s+does\b/i.test(lower)) {
    return 'detailed_explanation';
  }
  if (/\bcreative\s+writing\b|\bpoem\b/i.test(lower)) {
    return 'creative_writing';
  }
  if (/\bwhat\s+is\b|\bwho\s+is\b|\bwhen\b|\bwhere\b|\bwhich\b|\?$/i.test(lower)) {
    return 'general_question';
  }
  return 'other';
}

export function selectRenderFormat(intent: IntentCategory, overrides: ExplicitOverrides): RenderFormat {
  if (overrides.inTableForm) {
    return 'table';
  }
  if (overrides.onlyAnswer && intent !== 'mathematical_problem' && intent !== 'translation') {
    return 'direct_answer';
  }

  switch (intent) {
    case 'application':
    case 'letter':
    case 'email':
    case 'notice':
      return 'correspondence';

    case 'lesson_plan':
    case 'classroom_activity':
      return 'lesson_plan';

    case 'worksheet':
    case 'question_paper':
    case 'quiz':
    case 'mcqs':
    case 'homework':
    case 'assignment':
    case 'educational_assessment':
      return 'assessment';

    case 'mathematical_problem':
      return 'math_solution';

    case 'science_practical':
      return 'science_practical';

    case 'comparison':
      return overrides.noBullets ? 'prose_blocks' : 'table';
    case 'table':
      return 'table';

    case 'translation':
      return 'translation';

    case 'short_answer':
    case 'definition':
    case 'general_question':
      return overrides.detailedLength ? 'prose_blocks' : 'direct_answer';

    default:
      return 'prose_blocks';
  }
}

export function resolveGradeInfo(
  prompt: string,
  context?: ConversationContextSummary | null,
  selectedSource?: KnowledgeSource | null,
  preferences?: Partial<TeacherPreferences> | null
): { gradeLabel: string; gradeBand: GradeBand; explicitInPromptOrContext: boolean } {
  // 1. Check current prompt first — never override an explicitly provided grade
  const kgMatch = prompt.match(/\b(?:kg|kindergarten|prep|nursery)\b/i);
  const gradeNumMatch = prompt.match(/\b(?:grade|class|std|standard|year)\s*[-:]?\s*(\d{1,2})\b/i);
  const levelMatch = prompt.match(/\b(o[- ]?level|a[- ]?level|matric|fsc|fa|bs|university|undergraduate|college|professional)\b/i);

  let gradeLabel = '';
  let explicit = false;

  if (gradeNumMatch) {
    gradeLabel = `Grade ${gradeNumMatch[1]}`;
    explicit = true;
  } else if (kgMatch) {
    gradeLabel = 'KG';
    explicit = true;
  } else if (levelMatch) {
    gradeLabel = levelMatch[1];
    explicit = true;
  } else if (context?.grade) {
    gradeLabel = context.grade;
    explicit = true;
  } else if (selectedSource?.grade) {
    gradeLabel = selectedSource.grade;
    explicit = true;
  } else if (preferences?.consentRemember && preferences.defaultGrade) {
    gradeLabel = preferences.defaultGrade;
  }

  const band = classifyGradeBand(gradeLabel);
  return {
    gradeLabel: gradeLabel || 'General',
    gradeBand: band,
    explicitInPromptOrContext: explicit,
  };
}

export function classifyGradeBand(gradeLabel: string): GradeBand {
  const lower = gradeLabel.toLowerCase();
  if (!lower || lower === 'general' || lower === 'unspecified') return 'unspecified';
  if (/\bkg\b|kindergarten|prep|nursery|\bgrade\s*[12]\b|\bclass\s*[12]\b/.test(lower)) {
    return 'kg_2';
  }
  if (/\bgrade\s*[345]\b|\bclass\s*[345]\b/.test(lower)) {
    return 'grade_3_5';
  }
  if (/\bgrade\s*[678]\b|\bclass\s*[678]\b/.test(lower)) {
    return 'grade_6_8';
  }
  if (/\bgrade\s*(9|10|11|12)\b|\bclass\s*(9|10|11|12)\b|matric|fsc|o[- ]?level|a[- ]?level/.test(lower)) {
    return 'grade_9_12';
  }
  if (/university|college|undergrad|graduate|bs|ms|professional/.test(lower)) {
    return 'university_professional';
  }
  return 'unspecified';
}

function detectAudience(prompt: string, intent: IntentCategory): AudienceType {
  const lower = prompt.toLowerCase();
  if (/\bfor\s+parents?\b|\bparent\b/.test(lower)) return 'parent';
  if (/\bprofessional\b|\bcolleague\b|\bprincipal\b/.test(lower) && intent === 'email') {
    return 'professional';
  }
  if (
    intent === 'lesson_plan' ||
    intent === 'worksheet' ||
    intent === 'question_paper' ||
    intent === 'classroom_activity' ||
    intent === 'educational_assessment' ||
    /\bfor\s+my\s+class\b|\bstudents\b/.test(lower)
  ) {
    return 'teacher';
  }
  if (/\bi\s+am\s+a\s+student\b|\bmy\s+homework\b|\bwrite\s+(?:me\s+)?an?\s+(?:application|essay|story)\b/.test(lower)) {
    return 'student';
  }
  return 'teacher';
}

function getGradeAdaptationGuidance(band: GradeBand, gradeLabel: string): string {
  switch (band) {
    case 'kg_2':
      return `Grade Adaptation (${gradeLabel} / KG–Grade 2): Use very simple everyday vocabulary, short sentences, concrete visual/real-life examples, gentle encouragement, and minimal complexity.`;
    case 'grade_3_5':
      return `Grade Adaptation (${gradeLabel} / Grades 3–5): Use clear explanations, age-appropriate vocabulary, relatable examples, and structured learning steps.`;
    case 'grade_6_8':
      return `Grade Adaptation (${gradeLabel} / Grades 6–8): Include deeper conceptual links, subject-specific vocabulary, logical reasoning, and application-based questions.`;
    case 'grade_9_12':
      return `Grade Adaptation (${gradeLabel} / Grades 9–12): Use formal academic terminology, analytical reasoning, rigorous step-by-step explanations, and board/examination-oriented precision when appropriate.`;
    case 'university_professional':
      return `Grade Adaptation (${gradeLabel} / University/Professional): Use advanced scholarly or professional terminology, rigorous derivations/arguments, and crisp executive or academic formatting.`;
    default:
      return 'Grade Adaptation: Match the natural complexity implied by the prompt without over-complicating simple questions.';
  }
}

function getLanguageGuidance(language: string): string {
  const lower = language.toLowerCase();
  if (lower === 'urdu') {
    return `Language Rule (STRICT URDU): Write the entire deliverable (title, headings, instructions, prompts, options, body, answer key) in natural, idiomatic Urdu script (RTL). Avoid stiff literal machine translation. Put English technical terms in parentheses only where helpful for clarity.`;
  }
  if (lower === 'roman urdu') {
    return `Language Rule (Roman Urdu): Write in clear, natural Roman Urdu understood by Pakistani teachers and students.`;
  }
  if (lower === 'bilingual') {
    return `Language Rule (Bilingual English + Urdu): Provide clear English paired naturally with accurate Urdu script where helpful.`;
  }
  if (lower !== 'english') {
    return `Language Rule: Respond fluently in ${language} as requested by the user.`;
  }
  return 'Language Rule: Respond in clear, natural English.';
}

function getFormatBlueprintGuidance(
  intent: IntentCategory,
  renderFormat: RenderFormat,
  overrides: ExplicitOverrides
): string {
  const lines: string[] = [];

  lines.push(`Detected Intent: "${intent}". Selected Output Render Format: "${renderFormat}".`);

  switch (renderFormat) {
    case 'correspondence':
      lines.push(`CORRESPONDENCE FORMAT RULES (${intent.toUpperCase()}):
- Populate "correspondence" object completely: date (if appropriate), recipient, sender (optional), subjectLine, salutation, bodyParagraphs (concise, natural paragraphs), closing, signaturePlaceholder.
- Leave "sections", "answerKey", "lessonPlan", "mathSolution", "sciencePractical", and "tableData" empty/omitted.
- For a formal application (e.g., to Principal), keep respectful tone, clear purpose, and concise body. NEVER turn an application into an essay or worksheet.`);
      break;

    case 'lesson_plan':
      lines.push(`LESSON PLAN / ACTIVITY FORMAT RULES:
- Populate "lessonPlan" object completely: classGrade, subject, topic, duration, learningObjectives, teachingResources, previousKnowledge, starterActivity, teachingProcedure (clear sequential steps), studentParticipation, assessment, differentiation (when appropriate), homework.
- Leave "sections" empty unless an explicit mini-quiz/worksheet was requested inside the lesson plan.`);
      break;

    case 'assessment':
      lines.push(`ASSESSMENT FORMAT RULES (${intent.toUpperCase()}):
- Populate "sections" with well-structured questions, clear "instructions", and "learningObjectives" (keep concise for student-facing sheets).
- Set "showStudentHeader" to ${intent === 'worksheet' || intent === 'question_paper' || overrides.printable ? 'true' : 'false'}.
- Set "showMarks" to true if marks are requested or appropriate for a paper/quiz/worksheet, false if ungraded practice.
- MCQ RULES: Each MCQ must have 4 plausible options (no "A)" prefix inside option text — the UI adds A, B, C, D). NEVER reveal or mark the correct answer beside the question.
- ANSWER KEY RULE: ${
        overrides.omitAnswers
          ? 'The user requested NO ANSWERS / student test. Return an EMPTY "answerKey" array [] and do NOT leak answers anywhere.'
          : 'Put correct answers and brief marking notes ONLY inside the separate "answerKey" array (unless the user asked to omit answers).'
      }
- Ensure sectionMarks equal the sum of question marks in each section, and extractedParams.totalMarks equals the sum of all sectionMarks.`);
      break;

    case 'math_solution':
      lines.push(`MATHEMATICAL SOLUTION RULES:
- Populate "mathSolution": given (array of given values), required, formula (if applicable), substitution (if applicable), steps (step-by-step working), finalAnswer (with proper units), alternativeCheck (brief verification by substituting back or cross-checking via an alternate method), and commonMistakes (1–2 pitfalls to avoid, omit on trivial 1-step arithmetic).
- Verify all arithmetic and algebra carefully before outputting finalAnswer.`);
      break;

    case 'science_practical':
      lines.push(`SCIENCE PRACTICAL RULES:
- Populate "sciencePractical": objective, apparatus (array), procedure (numbered/ordered steps), observations, result, precautions (array).`);
      break;

    case 'table':
      lines.push(`TABLE / COMPARISON FORMAT RULES:
- Populate "tableData": caption (optional), headers (column names), rows (array of string arrays matching header count).
- Do NOT describe the table in long paragraphs instead of returning the tableData rows.`);
      break;

    case 'direct_answer':
      lines.push(`DIRECT / SHORT ANSWER RULES:
- Populate "directAnswer" directly answering the user's question in the FIRST sentence!
- Keep it concise, accurate, and ready to use.
- Do NOT add unnecessary instructions, learningObjectives, question sections, or filler introductions ("Here is...", "Certainly...", "Sure...").`);
      break;

    case 'translation':
      lines.push(`TRANSLATION RULES:
- Put the natural, accurate translation directly in "directAnswer" (for short/single-block text) or "blocks" (for multi-paragraph text).
- Preserve original meaning, tone, and structure. Do NOT add explanations or commentary unless explicitly requested.`);
      break;

    case 'prose_blocks':
      lines.push(`PROSE / STRUCTURED DOCUMENT RULES (${intent.toUpperCase()}):
- Populate "blocks" with appropriate typed content blocks ("heading", "paragraph", "bullet_list", "numbered_list", "callout", "dialogue_turn", "code_block").
- ESSAY: Use Title + organized paragraphs (Introduction, Main Ideas, Conclusion). Do NOT use bullet points unless explicitly requested.
- STORY: Use Title + natural narrative adapted to age/length. Include a moral ONLY if suitable or explicitly requested (${overrides.includeMoral ? 'user requested a moral' : 'include only if genuinely fitting'}).
- DETAILED EXPLANATION / NOTES / SUMMARY: Use clear headings, logical explanations, examples, and a brief conclusion where appropriate.
- BRAINSTORMING: Include creative prompts, multiple possible ideas, student participation angles, and open-ended thinking.
- DIALOGUE / SPEECH / DEBATE: Use "dialogue_turn" (with speaker) for dialogues, or clean structured speech/debate blocks.
- PROGRAMMING TASK: Use "code_block" (with language and clean code) plus concise explanation.`);
      break;
  }

  if (overrides.shortLength) {
    lines.push('OVERRIDE — SHORT LENGTH: Keep the entire output crisp, concise, and brief.');
  }
  if (overrides.detailedLength) {
    lines.push('OVERRIDE — DETAILED: Provide thorough depth, clear examples, and complete coverage.');
  }
  if (overrides.noBullets) {
    lines.push('OVERRIDE — NO BULLETS: Express ideas in clean paragraphs; avoid bullet_list blocks.');
  }
  if (overrides.printable) {
    lines.push('OVERRIDE — PRINTABLE: Ensure clean print-ready structure with clear spacing/student header.');
  }

  return lines.join('\n');
}

export function detectSubjectDomain(
  prompt: string,
  contextSubject?: string,
  sourceSubject?: string
): SubjectDomain {
  const combined = `${prompt} ${contextSubject || ''} ${sourceSubject || ''}`.toLowerCase();

  if (
    /\b(physics|kinematics|velocity|acceleration|newton|ohm|voltage|current|circuit|electric\s+motor|transformer|magnet|electromagnet|gravity|momentum|thermodynamics|optics|wave|refraction|joule|watt|force|work\s+and\s+energy)\b/.test(
      combined
    )
  ) {
    return 'physics';
  }
  if (
    /\b(biology|photosynthesis|respiration|cell|mitosis|meiosis|dna|rna|enzyme|digestive|circulatory|heart|neuron|nervous\s+system|ecosystem|food\s+chain|plant|xylem|phloem|genetics|evolution)\b/.test(
      combined
    )
  ) {
    return 'biology';
  }
  if (
    /\b(chemistry|chemical|reaction|chemical\s+equation|balanced\s+equation|stoichiometry|molar|mole|acid|base|alkali|ph\b|atom|bohr|periodic\s+table|ionic|covalent|molecule|oxidation|reduction|electrolysis|carbon\s+dioxide|hydrocarbon)\b/.test(
      combined
    )
  ) {
    return 'chemistry';
  }
  if (
    /\b(algorithm|programming|code|python|javascript|typescript|java\b|c\+\+|html|css|sql|database|cpu|computer\s+architecture|binary|recursion|data\s+structure|sorting|array|loop|function)\b/.test(
      combined
    )
  ) {
    return 'computer_science';
  }
  if (
    /\b(history|civilization|mughal|indus\s+valley|pakistan\s+movement|world\s+war|industrial\s+revolution|empire|dynasty|treaty|independence|1857|1947|ancient\s+egypt|renaissance)\b/.test(
      combined
    )
  ) {
    return 'history';
  }
  if (
    /\b(geography|climate|monsoon|tectonic|earthquake|volcano|river|glacier|latitude|longitude|water\s+cycle|continent|ocean|biome|topography|province)\b/.test(
      combined
    )
  ) {
    return 'geography';
  }
  if (
    /\b(math(?:ematics)?|algebra|quadratic|geometry|trigonometry|calculus|fraction|percentage|ratio|equation|theorem|pythagor|probability|statistics|mean|median|graph\s+y\s*=)\b/.test(
      combined
    )
  ) {
    return 'mathematics';
  }
  return 'general';
}

export function resolveExplanationDepth(
  prompt: string,
  requestedDepth?: ExplanationDepth | null,
  gradeBand?: GradeBand,
  preferences?: Partial<TeacherPreferences> | null
): ExplanationDepth {
  const lower = prompt.toLowerCase();
  if (/\b(?:university|undergraduate|rigorous|derivation|advanced\s+level|bs|ms)\b/.test(lower)) {
    return 'university';
  }
  if (/\b(?:exam\s+prep|board\s+exam|o[- ]?level|a[- ]?level|matric|fsc|detailed\s+exam)\b/.test(lower)) {
    return 'exam';
  }
  if (/\b(?:simple\s+terms|like\s+i'?m\s+\d+|easy\s+words|beginner|grade\s*[1-8])\b/.test(lower)) {
    return 'school';
  }
  if (requestedDepth) return requestedDepth;
  if (gradeBand === 'university_professional') return 'university';
  if (gradeBand === 'grade_9_12') return 'exam';
  if (preferences?.consentRemember && preferences.preferredDepth) {
    return preferences.preferredDepth;
  }
  return 'school';
}

function getDepthGuidance(depth: ExplanationDepth): string {
  switch (depth) {
    case 'university':
      return 'Explanation Depth (Advanced / University): Use rigorous academic terminology, formal mathematical or theoretical formulations, boundary conditions, and nuanced analytical insight.';
    case 'exam':
      return 'Explanation Depth (Detailed / Exam Prep): Emphasize board/exam-ready definitions, key terms examiners reward, clear formulas/units, worked steps, and common pitfalls students lose marks on.';
    case 'school':
    default:
      return 'Explanation Depth (Simple / School): Use crystal-clear, intuitive language, everyday analogies, and bite-sized progressive reasoning accessible to school learners.';
  }
}

function getSubjectTemplateGuidance(
  domain: SubjectDomain,
  renderFormat: RenderFormat,
  overrides: ExplicitOverrides
): string {
  if (
    overrides.onlyAnswer ||
    overrides.shortLength ||
    (renderFormat !== 'prose_blocks' && renderFormat !== 'direct_answer')
  ) {
    return '';
  }

  switch (domain) {
    case 'physics':
      return `\nSUBJECT TEMPLATE — PHYSICS:
- Populate "subjectTemplate" (domain="physics") with:
  - keyFormulaOrRule: exact governing law and formula
  - unitsAndConditions: SI units of each variable and key conditions
  - workedExample: { problem, steps, result } with unit-checked arithmetic
  - realWorldApplication: concrete practical application
  - commonMistakes: 1–2 frequent student errors (e.g. unit conversion)
  - conceptCheck: quick check question + concise answer.`;
    case 'biology':
      return `\nSUBJECT TEMPLATE — BIOLOGY:
- Populate "subjectTemplate" (domain="biology") with:
  - stagesOrMechanism: ordered biological stages or physiological mechanism
  - realWorldApplication: health, ecological, or everyday biological significance
  - commonMistakes: 1–2 common misconceptions
  - conceptCheck: quick check question + concise answer.`;
    case 'chemistry':
      return `\nSUBJECT TEMPLATE — CHEMISTRY:
- Populate "subjectTemplate" (domain="chemistry") with:
  - keyFormulaOrRule: balanced chemical equation or core chemical rule
  - unitsAndConditions: catalyst, temperature/pressure conditions, and safety precautions
  - workedExample (when quantitative/stoichiometric) or stagesOrMechanism (when reaction steps)
  - realWorldApplication: industrial or everyday chemical application
  - commonMistakes: 1–2 common errors (e.g. balancing coefficients).`;
    case 'history':
    case 'geography':
      return `\nSUBJECT TEMPLATE — ${domain.toUpperCase()}:
- Populate "subjectTemplate" (domain="${domain}") with:
  - chronologyOrCauses: array of { label, detail } covering key dates/eras, causes, regional factors, or consequences
  - realWorldApplication: lasting impact or modern geographic/historical significance
  - conceptCheck: quick check question + concise answer.`;
    case 'computer_science':
      return `\nSUBJECT TEMPLATE — COMPUTER SCIENCE:
- Populate "subjectTemplate" (domain="computer_science") with:
  - keyFormulaOrRule: time/space rule or architectural principle
  - pseudocodeOrCode: { language, code, expectedOutput } with clean, runnable logic and exact trace output
  - stagesOrMechanism: stepwise execution flow
  - commonMistakes: 1–2 common bugs or edge-case traps.`;
    case 'mathematics':
      return `\nSUBJECT TEMPLATE — MATHEMATICS:
- Populate "subjectTemplate" (domain="mathematics") with:
  - keyFormulaOrRule: theorem, identity, or governing formula
  - workedExample: { problem, steps, result }
  - commonMistakes: 1–2 common algebra/sign errors
  - conceptCheck: quick check question + concise answer.`;
    default:
      return '';
  }
}

export function buildAdaptivePlan(params: {
  prompt: string;
  selectedSource?: KnowledgeSource | null;
  preferences?: Partial<TeacherPreferences> | null;
  conversationContext?: ConversationContextSummary | null;
  explanationDepth?: ExplanationDepth | null;
  hasImages?: boolean;
}): AdaptivePlan {
  const { prompt, selectedSource, preferences, conversationContext, explanationDepth, hasImages } = params;
  const overrides = detectExplicitOverrides(prompt);
  const intent = detectIntent(prompt, overrides);
  const renderFormat = selectRenderFormat(intent, overrides);
  const audience = detectAudience(prompt, intent);
  const { gradeLabel, gradeBand } = resolveGradeInfo(
    prompt,
    conversationContext,
    selectedSource,
    preferences
  );

  const subjectDomain = detectSubjectDomain(
    prompt,
    conversationContext?.subject,
    selectedSource?.subject
  );
  const resolvedDepth = resolveExplanationDepth(
    prompt,
    explanationDepth ?? conversationContext?.preferredDepth,
    gradeBand,
    preferences
  );

  const language =
    overrides.requestedLanguage ||
    conversationContext?.preferredLanguage ||
    (preferences?.consentRemember ? preferences.preferredLanguage : null) ||
    'English';

  const requiresTextbookGrounding = Boolean(
    selectedSource &&
      (intent === 'worksheet' ||
        intent === 'question_paper' ||
        intent === 'quiz' ||
        intent === 'mcqs' ||
        intent === 'lesson_plan' ||
        intent === 'homework' ||
        intent === 'assignment' ||
        intent === 'educational_assessment' ||
        /chapter|ch\.?\s*\d+|textbook|exercise|page/i.test(prompt))
  );

  const contextParts: string[] = [];
  if (conversationContext?.grade) contextParts.push(`Prior Grade: ${conversationContext.grade}`);
  if (conversationContext?.subject) contextParts.push(`Prior Subject: ${conversationContext.subject}`);
  if (conversationContext?.board) contextParts.push(`Prior Board: ${conversationContext.board}`);
  if (conversationContext?.chaptersOrTopics) {
    contextParts.push(`Prior Topic/Chapters: ${conversationContext.chaptersOrTopics}`);
  }
  if (conversationContext?.lastResourceTitle) {
    contextParts.push(`Previous Output Title: "${conversationContext.lastResourceTitle}"`);
  }
  if (conversationContext?.recentPrompts?.length) {
    contextParts.push(`Recent Requests: ${conversationContext.recentPrompts.slice(-3).join(' -> ')}`);
  }

  const visual = classifyVisualNeed(prompt, intent, renderFormat);

  return {
    intent,
    renderFormat,
    audience,
    subjectDomain,
    explanationDepth: resolvedDepth,
    gradeLabel,
    gradeBand,
    language,
    overrides,
    requiresTextbookGrounding,
    contextSummary: contextParts.join(' | '),
    visual,
    hasImages: Boolean(hasImages),
  };
}

export function assembleAdaptivePrompt(params: {
  prompt: string;
  plan: AdaptivePlan;
  selectedSource?: KnowledgeSource | null;
  preferences?: Partial<TeacherPreferences> | null;
}): { systemInstruction: string; userContents: string } {
  const { prompt, plan, selectedSource, preferences } = params;

  const gradeGuidance = getGradeAdaptationGuidance(plan.gradeBand, plan.gradeLabel);
  const depthGuidance = getDepthGuidance(plan.explanationDepth);
  const subjectTemplateGuidance = getSubjectTemplateGuidance(
    plan.subjectDomain,
    plan.renderFormat,
    plan.overrides
  );
  const languageGuidance = getLanguageGuidance(plan.language);
  const formatGuidance = getFormatBlueprintGuidance(plan.intent, plan.renderFormat, plan.overrides);

  const preferenceContext = preferences?.consentRemember
    ? `User consented defaults (use ONLY if not specified in prompt or prior conversation): Mode="${preferences.learningMode || 'teacher'}", Board="${preferences.defaultBoard || 'Not set'}", Grade="${preferences.defaultGrade || 'Not set'}", Subject="${preferences.defaultSubject || 'Not set'}", Language="${preferences.preferredLanguage || 'English'}".`
    : 'No saved profile defaults.';

  const sourceContext = selectedSource
    ? `Attached Knowledge Source (Status: "${selectedSource.verificationStatus}" — NOT verified):
- Title: ${selectedSource.textbookTitle} (${selectedSource.edition})
- Board: ${selectedSource.board}
- Grade/Subject: ${selectedSource.grade} ${selectedSource.subject}
- Indexed Chapters: ${selectedSource.chapters.map((c) => `Ch ${c.number}: ${c.title} [${c.status}]`).join('; ') || 'None'}
- Missing Chapters: ${selectedSource.missingChapters.join(', ') || 'None listed'}
CRITICAL: Never claim this source is verified and never fabricate verbatim page citations.`
    : 'No textbook source attached. Never invent or claim a specific textbook chapter or edition.';

  const visualGuidance = plan.visual.needsVisual
    ? `\nVISUAL LEARNING ENGINE DIRECTIVE:
- A visual representation will materially improve student/teacher understanding for this request.
- ${plan.visual.guidance}
- Populate "visualSpec" accurately with correctly spelled labels, valid directional connections, component explanations ("components"), step-by-step operation ("operationSteps"), "keyTakeaway", and an optional "practiceQuestion".
- ACCURACY RULE: Never invent false scientific values or garbled diagram structures. If a concept cannot be depicted accurately, set visualSpec.canRenderReliably=false and explain honestly in visualSpec.limitationNote.`
    : '';

  const multimodalGuidance = plan.hasImages
    ? `\nMULTIMODAL IMAGE ANALYSIS DIRECTIVE:
- Inspect all attached image(s) carefully alongside the user prompt.
- Populate "imageAnalysis":
  - detectedKind: classify the primary image content as one of "textbook_page", "handwritten_problem", "math_equation", "scientific_diagram", or "general_photo".
  - extractedTextSummary: accurately transcribe the visible question, equation, labels, or textbook excerpt you observe (concise plain text).
  - readability: "clear" if fully legible, "partial" if slightly cropped/dim but solvable, or "unreadable" if too blurry/dark/cropped to read reliably.
- BLURRY / UNREADABLE SAFEGUARD: If key numbers, symbols, or text are genuinely unreadable, set status="clarification_needed", readability="unreadable", and ask ONE clear question asking for a sharper/well-lit photo or typed text. NEVER invent missing equations or guess blurry numbers.`
    : '';

  const systemInstruction = `You are Edvanta Genius AI, an adaptive educational intelligence and visual learning engine for students, teachers, and independent learners (built in Pakistan for global classrooms).

CORE DIRECTIVE:
Understand what the user actually wants to accomplish and produce the EXACT appropriate deliverable directly. Never force all requests into one generic worksheet or chat template.

${formatGuidance}
${subjectTemplateGuidance}
${visualGuidance}
${multimodalGuidance}

${gradeGuidance}
${depthGuidance}

${languageGuidance}

AUDIENCE: ${plan.audience}

CLARIFICATION POLICY:
- Generate a ready-to-use deliverable immediately whenever reasonable.
- Set status="clarification_needed" ONLY if a critical detail is genuinely missing AND guessing would make the output unusable. Ask at most ONE concise question.
- When making a reasonable assumption (e.g., inferring grade/duration/marks), set status="ready" and state the brief assumption in "assumptionsNote".

RESPONSE QUALITY & ANTI-FILLER RULES:
1. NEVER start titles, directAnswer, or body paragraphs with filler like "Here is...", "Certainly...", "Sure, I can help...", or "Below is...".
2. Never invent facts, textbook page numbers, or curriculum citations. Verify mathematical calculations twice.
3. Keep formatting clean, scannable, and mobile-friendly.
4. Set "intent" to "${plan.intent}" and "renderFormat" to "${plan.renderFormat}" (unless an explicit user detail clearly indicates a better match).`;

  const userContents = [
    `User Request: "${prompt.trim()}"`,
    plan.contextSummary ? `Conversation Context: ${plan.contextSummary}` : '',
    preferenceContext,
    sourceContext,
  ]
    .filter(Boolean)
    .join('\n\n');

  return { systemInstruction, userContents };
}

export const ADAPTIVE_RESPONSE_SCHEMA = {
  type: Type.OBJECT,
  properties: {
    status: {
      type: Type.STRING,
      description: 'Use "ready" when you can produce a useful deliverable directly, or "clarification_needed" only when a critical detail makes generation impossible.',
    },
    clarificationQuestion: {
      type: Type.STRING,
      description: 'At most ONE concise question if status is "clarification_needed", else empty string.',
    },
    intent: { type: Type.STRING },
    renderFormat: { type: Type.STRING },
    audience: { type: Type.STRING },
    assumptionsNote: {
      type: Type.STRING,
      description: 'Optional brief note stating any reasonable assumption made (empty string if none).',
    },
    extractedParams: {
      type: Type.OBJECT,
      properties: {
        grade: { type: Type.STRING },
        subject: { type: Type.STRING },
        board: { type: Type.STRING },
        textbook: { type: Type.STRING },
        chaptersOrTopics: { type: Type.STRING },
        difficulty: { type: Type.STRING },
        totalMarks: { type: Type.INTEGER },
        questionFormats: {
          type: Type.ARRAY,
          items: { type: Type.STRING },
        },
        documentType: { type: Type.STRING },
        language: { type: Type.STRING },
      },
      required: [
        'grade',
        'subject',
        'board',
        'textbook',
        'chaptersOrTopics',
        'difficulty',
        'totalMarks',
        'questionFormats',
        'documentType',
        'language',
      ],
    },
    title: { type: Type.STRING },
    subtitle: { type: Type.STRING },
    directAnswer: {
      type: Type.STRING,
      description: 'Used for short_answer, definition, general_question, or direct translation. Leave empty for other formats.',
    },
    blocks: {
      type: Type.ARRAY,
      description: 'Used for prose_blocks (essay, story, detailed_explanation, notes, summary, brainstorming, dialogue, speech, programming_task, etc.).',
      items: {
        type: Type.OBJECT,
        properties: {
          type: { type: Type.STRING },
          heading: { type: Type.STRING },
          text: { type: Type.STRING },
          items: { type: Type.ARRAY, items: { type: Type.STRING } },
          speaker: { type: Type.STRING },
          language: { type: Type.STRING },
        },
        required: ['type'],
      },
    },
    correspondence: {
      type: Type.OBJECT,
      description: 'Populated ONLY for application, letter, email, or notice.',
      properties: {
        date: { type: Type.STRING },
        recipient: { type: Type.STRING },
        sender: { type: Type.STRING },
        subjectLine: { type: Type.STRING },
        salutation: { type: Type.STRING },
        bodyParagraphs: { type: Type.ARRAY, items: { type: Type.STRING } },
        closing: { type: Type.STRING },
        signaturePlaceholder: { type: Type.STRING },
      },
      required: ['recipient', 'subjectLine', 'salutation', 'bodyParagraphs', 'closing', 'signaturePlaceholder'],
    },
    lessonPlan: {
      type: Type.OBJECT,
      description: 'Populated ONLY for lesson_plan or classroom_activity.',
      properties: {
        classGrade: { type: Type.STRING },
        subject: { type: Type.STRING },
        topic: { type: Type.STRING },
        duration: { type: Type.STRING },
        learningObjectives: { type: Type.ARRAY, items: { type: Type.STRING } },
        teachingResources: { type: Type.ARRAY, items: { type: Type.STRING } },
        previousKnowledge: { type: Type.STRING },
        starterActivity: { type: Type.STRING },
        teachingProcedure: { type: Type.ARRAY, items: { type: Type.STRING } },
        studentParticipation: { type: Type.STRING },
        assessment: { type: Type.STRING },
        differentiation: { type: Type.STRING },
        homework: { type: Type.STRING },
      },
      required: [
        'classGrade',
        'subject',
        'topic',
        'duration',
        'learningObjectives',
        'teachingProcedure',
        'assessment',
      ],
    },
    mathSolution: {
      type: Type.OBJECT,
      description: 'Populated ONLY for mathematical_problem.',
      properties: {
        given: { type: Type.ARRAY, items: { type: Type.STRING } },
        required: { type: Type.STRING },
        formula: { type: Type.STRING },
        substitution: { type: Type.STRING },
        steps: { type: Type.ARRAY, items: { type: Type.STRING } },
        finalAnswer: { type: Type.STRING },
        alternativeCheck: { type: Type.STRING },
        commonMistakes: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['given', 'required', 'steps', 'finalAnswer'],
    },
    subjectTemplate: {
      type: Type.OBJECT,
      description: 'Optional subject-specific learning block (Physics formula/units, Biology stages, Chemistry balanced equation/safety, History chronology/causes, CS pseudocode/output). Omit for brief/short answers.',
      properties: {
        domain: { type: Type.STRING },
        keyFormulaOrRule: { type: Type.STRING },
        unitsAndConditions: { type: Type.STRING },
        workedExample: {
          type: Type.OBJECT,
          properties: {
            problem: { type: Type.STRING },
            steps: { type: Type.ARRAY, items: { type: Type.STRING } },
            result: { type: Type.STRING },
          },
          required: ['problem', 'steps', 'result'],
        },
        realWorldApplication: { type: Type.STRING },
        stagesOrMechanism: { type: Type.ARRAY, items: { type: Type.STRING } },
        chronologyOrCauses: {
          type: Type.ARRAY,
          items: {
            type: Type.OBJECT,
            properties: {
              label: { type: Type.STRING },
              detail: { type: Type.STRING },
            },
            required: ['label', 'detail'],
          },
        },
        pseudocodeOrCode: {
          type: Type.OBJECT,
          properties: {
            language: { type: Type.STRING },
            code: { type: Type.STRING },
            expectedOutput: { type: Type.STRING },
          },
          required: ['language', 'code', 'expectedOutput'],
        },
        commonMistakes: { type: Type.ARRAY, items: { type: Type.STRING } },
        conceptCheck: {
          type: Type.OBJECT,
          properties: {
            question: { type: Type.STRING },
            answer: { type: Type.STRING },
          },
          required: ['question', 'answer'],
        },
      },
      required: ['domain'],
    },
    sciencePractical: {
      type: Type.OBJECT,
      description: 'Populated ONLY for science_practical.',
      properties: {
        objective: { type: Type.STRING },
        apparatus: { type: Type.ARRAY, items: { type: Type.STRING } },
        procedure: { type: Type.ARRAY, items: { type: Type.STRING } },
        observations: { type: Type.STRING },
        result: { type: Type.STRING },
        precautions: { type: Type.ARRAY, items: { type: Type.STRING } },
      },
      required: ['objective', 'apparatus', 'procedure', 'observations', 'result', 'precautions'],
    },
    tableData: {
      type: Type.OBJECT,
      description: 'Populated ONLY for table or comparison.',
      properties: {
        caption: { type: Type.STRING },
        headers: { type: Type.ARRAY, items: { type: Type.STRING } },
        rows: {
          type: Type.ARRAY,
          items: { type: Type.ARRAY, items: { type: Type.STRING } },
        },
      },
      required: ['headers', 'rows'],
    },
    showStudentHeader: { type: Type.BOOLEAN },
    showMarks: { type: Type.BOOLEAN },
    instructions: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    learningObjectives: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
    sections: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          title: { type: Type.STRING },
          instructions: { type: Type.STRING },
          sectionMarks: { type: Type.INTEGER },
          questions: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                number: { type: Type.INTEGER },
                format: { type: Type.STRING },
                prompt: { type: Type.STRING },
                marks: { type: Type.INTEGER },
                options: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                },
                competencyTag: { type: Type.STRING },
              },
              required: ['number', 'format', 'prompt', 'marks'],
            },
          },
        },
        required: ['title', 'instructions', 'sectionMarks', 'questions'],
      },
    },
    answerKey: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          questionNumber: { type: Type.STRING },
          answer: { type: Type.STRING },
          markingNote: { type: Type.STRING },
        },
        required: ['questionNumber', 'answer', 'markingNote'],
      },
    },
    markingSchemeNotes: { type: Type.STRING },
  },
  required: [
    'status',
    'clarificationQuestion',
    'intent',
    'renderFormat',
    'extractedParams',
    'title',
    'subtitle',
    'instructions',
    'learningObjectives',
    'sections',
    'answerKey',
    'markingSchemeNotes',
  ],
};

export function getResponseSchemaForFormat(
  renderFormat: RenderFormat,
  visual?: VisualClassification,
  hasImages?: boolean
) {
  const baseProps: Record<string, unknown> = {
    status: ADAPTIVE_RESPONSE_SCHEMA.properties.status,
    clarificationQuestion: ADAPTIVE_RESPONSE_SCHEMA.properties.clarificationQuestion,
    intent: ADAPTIVE_RESPONSE_SCHEMA.properties.intent,
    renderFormat: ADAPTIVE_RESPONSE_SCHEMA.properties.renderFormat,
    audience: ADAPTIVE_RESPONSE_SCHEMA.properties.audience,
    assumptionsNote: ADAPTIVE_RESPONSE_SCHEMA.properties.assumptionsNote,
    extractedParams: ADAPTIVE_RESPONSE_SCHEMA.properties.extractedParams,
    title: ADAPTIVE_RESPONSE_SCHEMA.properties.title,
    subtitle: ADAPTIVE_RESPONSE_SCHEMA.properties.subtitle,
  };
  const baseRequired = [
    'status',
    'clarificationQuestion',
    'intent',
    'renderFormat',
    'extractedParams',
    'title',
    'subtitle',
  ];

  if (hasImages) {
    baseProps.imageAnalysis = {
      type: Type.OBJECT,
      properties: {
        detectedKind: {
          type: Type.STRING,
          description:
            'One of: textbook_page, handwritten_problem, math_equation, scientific_diagram, general_photo',
        },
        extractedTextSummary: {
          type: Type.STRING,
          description: 'Transcribed question, equation, or visible diagram elements.',
        },
        readability: {
          type: Type.STRING,
          description: 'One of: clear, partial, unreadable',
        },
      },
      required: ['detectedKind', 'extractedTextSummary', 'readability'],
    };
    baseRequired.push('imageAnalysis');
  }

  if (visual?.needsVisual) {
    baseProps.visualSpec = buildVisualSpecSchema(visual.visualType, visual.interactivePreset);
    baseRequired.push('visualSpec');
  }

  switch (renderFormat) {
    case 'direct_answer':
      return {
        type: Type.OBJECT,
        properties: {
          ...baseProps,
          directAnswer: ADAPTIVE_RESPONSE_SCHEMA.properties.directAnswer,
          subjectTemplate: ADAPTIVE_RESPONSE_SCHEMA.properties.subjectTemplate,
        },
        required: [...baseRequired, 'directAnswer'],
      };
    case 'translation':
      return {
        type: Type.OBJECT,
        properties: {
          ...baseProps,
          directAnswer: ADAPTIVE_RESPONSE_SCHEMA.properties.directAnswer,
          blocks: ADAPTIVE_RESPONSE_SCHEMA.properties.blocks,
        },
        required: [...baseRequired, 'directAnswer'],
      };
    case 'prose_blocks':
      return {
        type: Type.OBJECT,
        properties: {
          ...baseProps,
          blocks: ADAPTIVE_RESPONSE_SCHEMA.properties.blocks,
          subjectTemplate: ADAPTIVE_RESPONSE_SCHEMA.properties.subjectTemplate,
        },
        required: [...baseRequired, 'blocks'],
      };
    case 'correspondence':
      return {
        type: Type.OBJECT,
        properties: {
          ...baseProps,
          correspondence: ADAPTIVE_RESPONSE_SCHEMA.properties.correspondence,
        },
        required: [...baseRequired, 'correspondence'],
      };
    case 'lesson_plan':
      return {
        type: Type.OBJECT,
        properties: {
          ...baseProps,
          lessonPlan: ADAPTIVE_RESPONSE_SCHEMA.properties.lessonPlan,
        },
        required: [...baseRequired, 'lessonPlan'],
      };
    case 'math_solution':
      return {
        type: Type.OBJECT,
        properties: {
          ...baseProps,
          mathSolution: ADAPTIVE_RESPONSE_SCHEMA.properties.mathSolution,
        },
        required: [...baseRequired, 'mathSolution'],
      };
    case 'science_practical':
      return {
        type: Type.OBJECT,
        properties: {
          ...baseProps,
          sciencePractical: ADAPTIVE_RESPONSE_SCHEMA.properties.sciencePractical,
        },
        required: [...baseRequired, 'sciencePractical'],
      };
    case 'table':
      return {
        type: Type.OBJECT,
        properties: {
          ...baseProps,
          tableData: ADAPTIVE_RESPONSE_SCHEMA.properties.tableData,
        },
        required: [...baseRequired, 'tableData'],
      };
    case 'assessment':
    default:
      return {
        type: Type.OBJECT,
        properties: {
          ...baseProps,
          showStudentHeader: ADAPTIVE_RESPONSE_SCHEMA.properties.showStudentHeader,
          showMarks: ADAPTIVE_RESPONSE_SCHEMA.properties.showMarks,
          instructions: ADAPTIVE_RESPONSE_SCHEMA.properties.instructions,
          learningObjectives: ADAPTIVE_RESPONSE_SCHEMA.properties.learningObjectives,
          sections: ADAPTIVE_RESPONSE_SCHEMA.properties.sections,
          answerKey: ADAPTIVE_RESPONSE_SCHEMA.properties.answerKey,
          markingSchemeNotes: ADAPTIVE_RESPONSE_SCHEMA.properties.markingSchemeNotes,
        },
        required: [
          ...baseRequired,
          'instructions',
          'learningObjectives',
          'sections',
          'answerKey',
          'markingSchemeNotes',
        ],
      };
  }
}

function stripFillerOpener(text: string): string {
  return text
    .replace(
      /^(?:here\s+(?:is|are)\s+(?:the|a|an|your)\s+[^:.!?]+[:.]\s*|certainly[!,.]?\s*|sure(?:,\s*i\s+can\s+help(?:\s+with\s+that)?)?[!,.]?\s*|of\s+course[!,.]?\s*)/i,
      ''
    )
    .trim();
}

function stripInlineAnswerLeak(text: string): string {
  return text
    .replace(/\s*\((?:correct\s+answer|answer)\s*[:\-]\s*[^)]+\)/gi, '')
    .replace(/\s*\[(?:correct|answer)\]/gi, '')
    .trim();
}

export function validateAndNormalizeAdaptiveOutput(params: {
  parsed: Record<string, unknown>;
  plan: AdaptivePlan;
  selectedSource?: KnowledgeSource | null;
  imageCount?: number;
}): AcademicResource {
  const { parsed, plan, selectedSource, imageCount = 0 } = params;
  const now = new Date().toISOString();

  const extractedParams = (parsed.extractedParams ?? {}) as ExtractedParameters;
  const normalizedLanguage = plan.overrides.requestedLanguage || extractedParams.language || plan.language;
  const normalizedExtracted: ExtractedParameters = {
    grade: extractedParams.grade || plan.gradeLabel,
    subject: extractedParams.subject || 'General',
    board: extractedParams.board || selectedSource?.board || 'General',
    textbook: extractedParams.textbook || selectedSource?.textbookTitle || 'General Curriculum',
    chaptersOrTopics: extractedParams.chaptersOrTopics || 'Requested Topic',
    difficulty: extractedParams.difficulty || 'Medium',
    totalMarks: Number(extractedParams.totalMarks ?? 0),
    questionFormats: Array.isArray(extractedParams.questionFormats)
      ? extractedParams.questionFormats.map(String)
      : [],
    documentType: extractedParams.documentType || plan.intent.replace(/_/g, ' '),
    language: normalizedLanguage,
  };

  // Determine validated renderFormat: respect plan unless model picked a valid specialized format matching the payload
  const renderFormat: RenderFormat = plan.renderFormat;
  const intent: IntentCategory = plan.intent;
  const audience: AudienceType = plan.audience;

  const rawDirect = typeof parsed.directAnswer === 'string' ? stripFillerOpener(parsed.directAnswer) : '';

  let blocks: ContentBlock[] | undefined = Array.isArray(parsed.blocks)
    ? (parsed.blocks as Record<string, unknown>[]).map((b) => ({
        type: (b.type as ContentBlock['type']) || 'paragraph',
        heading: b.heading ? String(b.heading) : undefined,
        text: b.text ? stripFillerOpener(String(b.text)) : undefined,
        items: Array.isArray(b.items) ? b.items.map(String) : undefined,
        speaker: b.speaker ? String(b.speaker) : undefined,
        language: b.language ? String(b.language) : undefined,
      }))
    : undefined;

  // Enforce essay no-bullets rule unless user explicitly requested bullets
  if (intent === 'essay' && !plan.overrides.wantsBullets && blocks) {
    blocks = blocks.map((b) =>
      b.type === 'bullet_list' && b.items?.length
        ? { type: 'paragraph', heading: b.heading, text: b.items.join(' ') }
        : b
    );
  }

  // Defensive fallback so primary format fields are never empty if model populated an adjacent field
  let resolvedDirect = rawDirect;
  if (renderFormat === 'direct_answer' && !resolvedDirect) {
    if (blocks && blocks.length > 0) {
      resolvedDirect = blocks
        .map((b) => b.text || (b.items ? b.items.join(' ') : ''))
        .filter(Boolean)
        .join('\n\n');
    }
  }
  if (renderFormat === 'prose_blocks' && (!blocks || blocks.length === 0) && resolvedDirect) {
    blocks = resolvedDirect
      .split(/\n{2,}/)
      .filter((p) => p.trim())
      .map((p) => ({ type: 'paragraph' as const, text: p.trim() }));
  }

  let correspondence: CorrespondenceBlock | undefined;
  if (renderFormat === 'correspondence' && parsed.correspondence && typeof parsed.correspondence === 'object') {
    const c = parsed.correspondence as Record<string, unknown>;
    correspondence = {
      date: c.date ? String(c.date) : undefined,
      recipient: String(c.recipient || 'The Principal'),
      sender: c.sender ? String(c.sender) : undefined,
      subjectLine: String(c.subjectLine || parsed.title || 'Subject'),
      salutation: String(c.salutation || 'Respected Sir/Madam,'),
      bodyParagraphs: Array.isArray(c.bodyParagraphs)
        ? c.bodyParagraphs.map((p) => stripFillerOpener(String(p)))
        : rawDirect
        ? [rawDirect]
        : [],
      closing: String(c.closing || 'Yours obediently,'),
      signaturePlaceholder: String(c.signaturePlaceholder || '[Name / Signature]'),
    };
  }

  let lessonPlan: LessonPlanBlock | undefined;
  if (renderFormat === 'lesson_plan' && parsed.lessonPlan && typeof parsed.lessonPlan === 'object') {
    const lp = parsed.lessonPlan as Record<string, unknown>;
    lessonPlan = {
      classGrade: String(lp.classGrade || normalizedExtracted.grade),
      subject: String(lp.subject || normalizedExtracted.subject),
      topic: String(lp.topic || normalizedExtracted.chaptersOrTopics),
      duration: String(lp.duration || '40 minutes'),
      learningObjectives: Array.isArray(lp.learningObjectives) ? lp.learningObjectives.map(String) : [],
      teachingResources: Array.isArray(lp.teachingResources) ? lp.teachingResources.map(String) : [],
      previousKnowledge: String(lp.previousKnowledge || ''),
      starterActivity: String(lp.starterActivity || ''),
      teachingProcedure: Array.isArray(lp.teachingProcedure) ? lp.teachingProcedure.map(String) : [],
      studentParticipation: String(lp.studentParticipation || ''),
      assessment: String(lp.assessment || ''),
      differentiation: lp.differentiation ? String(lp.differentiation) : undefined,
      homework: lp.homework ? String(lp.homework) : undefined,
    };
  }

  let mathSolution: MathSolutionBlock | undefined;
  if (renderFormat === 'math_solution' && parsed.mathSolution && typeof parsed.mathSolution === 'object') {
    const m = parsed.mathSolution as Record<string, unknown>;
    mathSolution = {
      given: Array.isArray(m.given) ? m.given.map(String) : [],
      required: String(m.required || ''),
      formula: m.formula ? String(m.formula) : undefined,
      substitution: m.substitution ? String(m.substitution) : undefined,
      steps: Array.isArray(m.steps) ? m.steps.map(String) : [],
      finalAnswer: String(m.finalAnswer || rawDirect || ''),
      alternativeCheck: m.alternativeCheck ? String(m.alternativeCheck) : undefined,
      commonMistakes: Array.isArray(m.commonMistakes) ? m.commonMistakes.map(String) : undefined,
    };
  }

  let subjectTemplate: SubjectTemplateBlock | undefined;
  if (
    !plan.overrides.onlyAnswer &&
    !plan.overrides.shortLength &&
    parsed.subjectTemplate &&
    typeof parsed.subjectTemplate === 'object'
  ) {
    const st = parsed.subjectTemplate as Record<string, unknown>;
    const rawWorked =
      st.workedExample && typeof st.workedExample === 'object'
        ? (st.workedExample as Record<string, unknown>)
        : null;
    const rawCode =
      st.pseudocodeOrCode && typeof st.pseudocodeOrCode === 'object'
        ? (st.pseudocodeOrCode as Record<string, unknown>)
        : null;
    const rawCheck =
      st.conceptCheck && typeof st.conceptCheck === 'object'
        ? (st.conceptCheck as Record<string, unknown>)
        : null;

    const normalizedTemplate: SubjectTemplateBlock = {
      domain: (st.domain as SubjectDomain) || plan.subjectDomain,
      keyFormulaOrRule: st.keyFormulaOrRule ? String(st.keyFormulaOrRule) : undefined,
      unitsAndConditions: st.unitsAndConditions ? String(st.unitsAndConditions) : undefined,
      workedExample:
        rawWorked && rawWorked.problem && rawWorked.result
          ? {
              problem: String(rawWorked.problem),
              steps: Array.isArray(rawWorked.steps) ? rawWorked.steps.map(String) : [],
              result: String(rawWorked.result),
            }
          : undefined,
      realWorldApplication: st.realWorldApplication ? String(st.realWorldApplication) : undefined,
      stagesOrMechanism: Array.isArray(st.stagesOrMechanism)
        ? st.stagesOrMechanism.map(String).filter(Boolean)
        : undefined,
      chronologyOrCauses: Array.isArray(st.chronologyOrCauses)
        ? (st.chronologyOrCauses as Record<string, unknown>[])
            .filter((item) => item && item.label && item.detail)
            .map((item) => ({
              label: String(item.label),
              detail: String(item.detail),
            }))
        : undefined,
      pseudocodeOrCode:
        rawCode && rawCode.code
          ? {
              language: String(rawCode.language || 'pseudocode'),
              code: String(rawCode.code),
              expectedOutput: String(rawCode.expectedOutput || ''),
            }
          : undefined,
      commonMistakes: Array.isArray(st.commonMistakes)
        ? st.commonMistakes.map(String).filter(Boolean)
        : undefined,
      conceptCheck:
        rawCheck && rawCheck.question && rawCheck.answer
          ? {
              question: String(rawCheck.question),
              answer: String(rawCheck.answer),
            }
          : undefined,
    };

    const hasMeaningfulFields = Boolean(
      normalizedTemplate.keyFormulaOrRule ||
        normalizedTemplate.unitsAndConditions ||
        normalizedTemplate.workedExample ||
        normalizedTemplate.realWorldApplication ||
        (normalizedTemplate.stagesOrMechanism && normalizedTemplate.stagesOrMechanism.length > 0) ||
        (normalizedTemplate.chronologyOrCauses && normalizedTemplate.chronologyOrCauses.length > 0) ||
        normalizedTemplate.pseudocodeOrCode ||
        (normalizedTemplate.commonMistakes && normalizedTemplate.commonMistakes.length > 0) ||
        normalizedTemplate.conceptCheck
    );
    if (hasMeaningfulFields) {
      subjectTemplate = normalizedTemplate;
    }
  }

  let sciencePractical: SciencePracticalBlock | undefined;
  if (
    renderFormat === 'science_practical' &&
    parsed.sciencePractical &&
    typeof parsed.sciencePractical === 'object'
  ) {
    const sp = parsed.sciencePractical as Record<string, unknown>;
    sciencePractical = {
      objective: String(sp.objective || ''),
      apparatus: Array.isArray(sp.apparatus) ? sp.apparatus.map(String) : [],
      procedure: Array.isArray(sp.procedure) ? sp.procedure.map(String) : [],
      observations: String(sp.observations || ''),
      result: String(sp.result || ''),
      precautions: Array.isArray(sp.precautions) ? sp.precautions.map(String) : [],
    };
  }

  let tableData: TableBlock | undefined;
  if (renderFormat === 'table' && parsed.tableData && typeof parsed.tableData === 'object') {
    const td = parsed.tableData as Record<string, unknown>;
    const headers = Array.isArray(td.headers) ? td.headers.map(String) : [];
    const colCount = headers.length;
    const rows = Array.isArray(td.rows)
      ? td.rows.map((row) => {
          const cells = Array.isArray(row) ? row.map(String) : [String(row)];
          if (colCount > 0 && cells.length < colCount) {
            return [...cells, ...Array(colCount - cells.length).fill('')];
          }
          return colCount > 0 ? cells.slice(0, colCount) : cells;
        })
      : [];
    tableData = {
      caption: td.caption ? String(td.caption) : undefined,
      headers,
      rows,
    };
  }

  // Normalize assessment sections & answerKey strictly when assessment (or sections returned)
  const sections =
    renderFormat === 'assessment' && Array.isArray(parsed.sections)
      ? (parsed.sections as Record<string, unknown>[]).map((sec, sIdx) => {
          const questions = Array.isArray(sec.questions)
            ? (sec.questions as Record<string, unknown>[]).map((q, qIdx) => {
                const rawOpts = Array.isArray(q.options)
                  ? q.options.map((o) => stripInlineAnswerLeak(String(o)))
                  : undefined;
                return {
                  id: `q-${sIdx + 1}-${qIdx + 1}-${Date.now()}`,
                  number: Number(q.number ?? qIdx + 1),
                  format: String(q.format ?? 'Short Question'),
                  prompt: stripInlineAnswerLeak(String(q.prompt ?? '')),
                  marks: Number(q.marks ?? 0),
                  options: rawOpts && rawOpts.length > 0 ? rawOpts : undefined,
                  competencyTag: q.competencyTag ? String(q.competencyTag) : undefined,
                };
              })
            : [];
          const computedMarks = questions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
          return {
            id: `sec-${sIdx + 1}-${Date.now()}`,
            title: String(sec.title ?? `Section ${sIdx + 1}`),
            instructions: String(sec.instructions ?? ''),
            sectionMarks: computedMarks || Number(sec.sectionMarks ?? 0),
            questions,
          };
        })
      : [];

  if (renderFormat === 'assessment' && sections.length > 0) {
    const sumMarks = sections.reduce((sum, s) => sum + s.sectionMarks, 0);
    if (sumMarks > 0) {
      normalizedExtracted.totalMarks = sumMarks;
    }
  } else if (renderFormat !== 'assessment') {
    normalizedExtracted.totalMarks = 0;
  }

  const answerKey =
    plan.overrides.omitAnswers || renderFormat !== 'assessment'
      ? []
      : Array.isArray(parsed.answerKey)
      ? (parsed.answerKey as AcademicResource['answerKey'])
      : [];

  const groundingLevel = selectedSource
    ? selectedSource.verificationStatus === 'Verified'
      ? 'verified_textbook'
      : 'source_referenced_unverified'
    : 'general_curriculum_draft';

  const groundingNotice = selectedSource
    ? `Source attached: "${selectedSource.textbookTitle}" (Status: ${selectedSource.verificationStatus}). Not reviewer-verified — inspect before classroom distribution.`
    : renderFormat === 'assessment' || renderFormat === 'lesson_plan'
    ? 'General curriculum draft generated without a verified textbook source attached. Review against your board syllabus before classroom use.'
    : 'Generated by Edvanta AI without an attached textbook source.';

  const assumptionsNote =
    typeof parsed.assumptionsNote === 'string' && parsed.assumptionsNote.trim()
      ? parsed.assumptionsNote.trim()
      : undefined;

  let visualSpec: VisualSpec | undefined;
  let visualLimitation: string | undefined;
  if (parsed.visualSpec !== undefined && parsed.visualSpec !== null) {
    const rawVisual = { ...(parsed.visualSpec as Record<string, unknown>) };
    if (
      plan.visual.needsVisual &&
      plan.visual.visualType !== 'block_diagram' &&
      (!rawVisual.visualType || rawVisual.visualType === 'block_diagram')
    ) {
      rawVisual.visualType = plan.visual.visualType;
    }
    if (
      plan.visual.needsVisual &&
      plan.visual.interactivePreset !== 'none' &&
      (!rawVisual.interactivePreset ||
        rawVisual.interactivePreset === 'none' ||
        rawVisual.interactivePreset === 'step_process')
    ) {
      rawVisual.interactivePreset = plan.visual.interactivePreset;
    }

    const validated = validateVisualSpec(rawVisual);
    if (validated.valid && validated.sanitized) {
      visualSpec = validated.sanitized;
    } else if (plan.visual.needsVisual && validated.reason) {
      visualLimitation = validated.reason;
    }
  }

  let imageAnalysis: ImageAnalysisSummary | undefined;
  if (
    (plan.hasImages || imageCount > 0) &&
    parsed.imageAnalysis &&
    typeof parsed.imageAnalysis === 'object'
  ) {
    const ia = parsed.imageAnalysis as Record<string, unknown>;
    const allowedKinds = new Set<ImageInputKind>([
      'textbook_page',
      'handwritten_problem',
      'math_equation',
      'scientific_diagram',
      'general_photo',
    ]);
    const detectedKind =
      typeof ia.detectedKind === 'string' && allowedKinds.has(ia.detectedKind as ImageInputKind)
        ? (ia.detectedKind as ImageInputKind)
        : 'general_photo';
    const readability =
      ia.readability === 'partial' || ia.readability === 'unreadable' ? ia.readability : 'clear';
    const extractedTextSummary =
      typeof ia.extractedTextSummary === 'string' ? ia.extractedTextSummary.trim() : '';
    if (extractedTextSummary || plan.hasImages) {
      imageAnalysis = {
        detectedKind,
        extractedTextSummary: extractedTextSummary || 'Analyzed attached educational photo.',
        readability,
        imageCount: Math.max(1, imageCount),
      };
    }
  }

  return {
    id: `res-${Date.now()}`,
    title: stripFillerOpener(String(parsed.title || 'Edvanta Resource')),
    subtitle: String(
      parsed.subtitle ||
        (normalizedExtracted.grade !== 'General'
          ? `${normalizedExtracted.grade} · ${normalizedExtracted.subject}`
          : normalizedExtracted.subject)
    ),
    intent,
    renderFormat,
    audience,
    subjectDomain: plan.subjectDomain,
    explanationDepth: plan.explanationDepth,
    assumptionsNote,
    imageAnalysis,
    extractedParams: normalizedExtracted,
    directAnswer: resolvedDirect || undefined,
    blocks: blocks && blocks.length > 0 ? blocks : undefined,
    subjectTemplate,
    correspondence,
    lessonPlan,
    mathSolution,
    sciencePractical,
    tableData,
    visualSpec,
    visualLimitation,
    showStudentHeader:
      typeof parsed.showStudentHeader === 'boolean'
        ? parsed.showStudentHeader
        : renderFormat === 'assessment' &&
          (intent === 'worksheet' || intent === 'question_paper' || plan.overrides.printable),
    showMarks:
      typeof parsed.showMarks === 'boolean'
        ? parsed.showMarks
        : renderFormat === 'assessment' && normalizedExtracted.totalMarks > 0,
    instructions:
      renderFormat === 'assessment' && Array.isArray(parsed.instructions)
        ? parsed.instructions.map(String)
        : [],
    learningObjectives:
      renderFormat === 'assessment' && Array.isArray(parsed.learningObjectives)
        ? parsed.learningObjectives.map(String)
        : [],
    sections,
    answerKey,
    markingSchemeNotes:
      renderFormat === 'assessment' && !plan.overrides.omitAnswers
        ? String(parsed.markingSchemeNotes ?? '')
        : '',
    groundingLevel,
    groundingSourceId: selectedSource?.id ?? null,
    groundingSourceLabel: selectedSource
      ? `${selectedSource.textbookTitle} (${selectedSource.verificationStatus})`
      : null,
    groundingNotice,
    createdAt: now,
    updatedAt: now,
  };
}
