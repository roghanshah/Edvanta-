export type ScreenId = 'workspace' | 'visuals' | 'learning' | 'preview' | 'knowledge' | 'connect' | 'profile';

export type VerificationStatus =
  | 'Uploaded'
  | 'Processing'
  | 'Awaiting review'
  | 'Verified'
  | 'Rejected'
  | 'Incomplete'
  | 'Rights not cleared';

export type OcrStatus = 'Not started' | 'Processing' | 'Extracted' | 'Partial' | 'Failed';

export type CopyrightStatus =
  | 'Open / Government Curriculum'
  | 'Publisher Permission Cleared'
  | 'Rights not cleared'
  | 'Teacher Original (CC BY-NC)';

export interface ChapterRecord {
  number: number;
  title: string;
  status: VerificationStatus;
  pageRange?: string;
  notes?: string;
}

export interface KnowledgeSource {
  id: string;
  board: string;
  publisher: string;
  grade: string;
  subject: string;
  textbookTitle: string;
  edition: string;
  publicationYear: number;
  totalChapters: number;
  chapters: ChapterRecord[];
  missingChapters: number[];
  sourceReference: string;
  copyrightStatus: CopyrightStatus;
  permissionNote: string;
  ocrStatus: OcrStatus;
  verificationStatus: VerificationStatus;
  reviewerName: string | null;
  reviewDate: string | null;
  isDemo: boolean;
}

export type DocumentType =
  | 'Worksheet'
  | 'Examination Paper'
  | 'Lesson Plan'
  | 'Classroom Activity'
  | 'Revision Exercise'
  | 'Competency Assessment'
  | string;

export type IntentCategory =
  | 'general_question'
  | 'short_answer'
  | 'detailed_explanation'
  | 'definition'
  | 'translation'
  | 'essay'
  | 'paragraph'
  | 'story'
  | 'application'
  | 'letter'
  | 'email'
  | 'notice'
  | 'speech'
  | 'dialogue'
  | 'debate'
  | 'lesson_plan'
  | 'worksheet'
  | 'question_paper'
  | 'quiz'
  | 'mcqs'
  | 'homework'
  | 'assignment'
  | 'classroom_activity'
  | 'brainstorming'
  | 'project'
  | 'presentation'
  | 'summary'
  | 'notes'
  | 'comparison'
  | 'table'
  | 'mathematical_problem'
  | 'science_practical'
  | 'programming_task'
  | 'educational_assessment'
  | 'creative_writing'
  | 'other';

export type RenderFormat =
  | 'direct_answer'
  | 'prose_blocks'
  | 'correspondence'
  | 'lesson_plan'
  | 'assessment'
  | 'math_solution'
  | 'science_practical'
  | 'table'
  | 'translation';

export type AudienceType = 'teacher' | 'student' | 'parent' | 'professional';

export type GradeBand =
  | 'kg_2'
  | 'grade_3_5'
  | 'grade_6_8'
  | 'grade_9_12'
  | 'university_professional'
  | 'unspecified';

export type DifficultyLevel = 'Easy' | 'Medium' | 'Hard' | 'Mixed';

export type QuestionFormat =
  | 'MCQ'
  | 'Short Question'
  | 'Long Question'
  | 'Word Problem'
  | 'Activity Step'
  | 'Rubric Criteria';

export interface ExtractedParameters {
  grade: string;
  subject: string;
  board: string;
  textbook: string;
  chaptersOrTopics: string;
  difficulty: DifficultyLevel | string;
  totalMarks: number;
  questionFormats: string[];
  documentType: DocumentType;
  language: 'English' | 'Urdu' | 'Roman Urdu' | 'Bilingual' | string;
}

export interface ResourceQuestion {
  id: string;
  number: number;
  format: QuestionFormat | string;
  prompt: string;
  marks: number;
  options?: string[];
  competencyTag?: string;
}

export interface ResourceSection {
  id: string;
  title: string;
  instructions: string;
  sectionMarks: number;
  questions: ResourceQuestion[];
}

export interface AnswerKeyItem {
  questionNumber: string;
  answer: string;
  markingNote: string;
}

export interface ContentBlock {
  type:
    | 'heading'
    | 'paragraph'
    | 'bullet_list'
    | 'numbered_list'
    | 'callout'
    | 'dialogue_turn'
    | 'code_block';
  heading?: string;
  text?: string;
  items?: string[];
  speaker?: string;
  language?: string;
}

export interface CorrespondenceBlock {
  date?: string;
  recipient: string;
  sender?: string;
  subjectLine: string;
  salutation: string;
  bodyParagraphs: string[];
  closing: string;
  signaturePlaceholder: string;
}

export interface LessonPlanBlock {
  classGrade: string;
  subject: string;
  topic: string;
  duration: string;
  learningObjectives: string[];
  teachingResources: string[];
  previousKnowledge: string;
  starterActivity: string;
  teachingProcedure: string[];
  studentParticipation: string;
  assessment: string;
  differentiation?: string;
  homework?: string;
}

export type ExplanationDepth = 'school' | 'exam' | 'university';

export type SubjectDomain =
  | 'physics'
  | 'biology'
  | 'chemistry'
  | 'mathematics'
  | 'history'
  | 'geography'
  | 'computer_science'
  | 'general';

export interface SubjectTemplateBlock {
  domain: SubjectDomain;
  keyFormulaOrRule?: string;
  unitsAndConditions?: string;
  workedExample?: {
    problem: string;
    steps: string[];
    result: string;
  };
  realWorldApplication?: string;
  stagesOrMechanism?: string[];
  chronologyOrCauses?: Array<{
    label: string;
    detail: string;
  }>;
  pseudocodeOrCode?: {
    language: string;
    code: string;
    expectedOutput: string;
  };
  commonMistakes?: string[];
  conceptCheck?: {
    question: string;
    answer: string;
  };
}

export interface MathSolutionBlock {
  given: string[];
  required: string;
  formula?: string;
  substitution?: string;
  steps: string[];
  finalAnswer: string;
  alternativeCheck?: string;
  commonMistakes?: string[];
}

export interface SciencePracticalBlock {
  objective: string;
  apparatus: string[];
  procedure: string[];
  observations: string;
  result: string;
  precautions: string[];
}

export interface TableBlock {
  caption?: string;
  headers: string[];
  rows: string[][];
}

export type GroundingLevel =
  | 'general_curriculum_draft'
  | 'source_referenced_unverified'
  | 'verified_textbook';

export type VisualType =
  | 'flowchart'
  | 'block_diagram'
  | 'scientific_schematic'
  | 'electrical_circuit'
  | 'math_graph'
  | 'geometry_diagram'
  | 'statistical_chart'
  | 'timeline'
  | 'concept_map'
  | 'process_diagram'
  | 'biological_model'
  | 'physics_model'
  | 'chemical_molecular_model'
  | 'computer_architecture'
  | 'engineering_system'
  | 'geography_map'
  | 'educational_illustration'
  | 'comparison_diagram';

export type InteractivePresetId =
  | 'none'
  | 'circuit_dc'
  | 'electric_motor'
  | 'transformer'
  | 'photosynthesis'
  | 'digestive_system'
  | 'water_cycle'
  | 'ipo_computer'
  | 'bohr_atom'
  | 'math_graph'
  | 'geometry'
  | 'step_process';

export interface VisualNode {
  id: string;
  label: string;
  sublabel?: string;
  type?: 'source' | 'input' | 'process' | 'channel' | 'storage' | 'decision' | 'output' | 'destination' | 'component';
  group?: string;
}

export interface VisualConnection {
  from: string;
  to: string;
  label?: string;
  style?: 'solid' | 'dashed' | 'bidirectional';
}

export interface MathParameterSpec {
  name: string;
  label: string;
  defaultVal: number;
  min: number;
  max: number;
  step: number;
}

export interface MathEquationSpec {
  expr: string;
  label?: string;
  color?: string;
}

export interface MathPlotSpec {
  equations: MathEquationSpec[];
  xMin: number;
  xMax: number;
  yMin: number;
  yMax: number;
  xAxisLabel?: string;
  yAxisLabel?: string;
  parameters?: MathParameterSpec[];
  notablePoints?: Array<{ x: number; y: number; label: string }>;
}

export interface ChartSpec {
  chartType: 'bar' | 'line' | 'pie' | 'doughnut';
  labels: string[];
  datasets: Array<{
    label: string;
    data: number[];
    color?: string;
  }>;
  xAxisLabel?: string;
  yAxisLabel?: string;
}

export interface GeometrySpec {
  shape: 'right_triangle' | 'triangle' | 'circle' | 'rectangle' | 'angle';
  base?: number;
  height?: number;
  radius?: number;
  angleDeg?: number;
  labels?: string[];
  theoremNote?: string;
}

export interface AtomicSpec {
  elementName: string;
  symbol: string;
  atomicNumber: number;
  massNumber: number;
  protons: number;
  neutrons: number;
  electrons: number;
  shells: number[];
}

export interface TimelineEventSpec {
  dateOrOrder: string;
  title: string;
  detail: string;
}

export interface IllustrationPrimitive {
  shape: 'rect' | 'circle' | 'ellipse' | 'line' | 'arrow' | 'polygon' | 'path' | 'text';
  x?: number;
  y?: number;
  x2?: number;
  y2?: number;
  width?: number;
  height?: number;
  r?: number;
  rx?: number;
  ry?: number;
  points?: string;
  d?: string;
  text?: string;
  fill?: string;
  stroke?: string;
  label?: string;
}

export interface VisualComponentItem {
  name: string;
  role: string;
}

export interface VisualPracticeQuestion {
  prompt: string;
  answer: string;
  hint?: string;
}

export interface ComparisonSide {
  name: string;
  badge?: string;
  points: string[];
}

export interface ComparisonDiagramSpec {
  left: ComparisonSide;
  right: ComparisonSide;
  sharedBasis?: string[];
}

export interface VisualSpec {
  visualType: VisualType;
  interactivePreset: InteractivePresetId;
  title: string;
  summary: string;
  canRenderReliably: boolean;
  limitationNote?: string;
  nodes?: VisualNode[];
  connections?: VisualConnection[];
  mermaidCode?: string;
  mathPlot?: MathPlotSpec;
  chartData?: ChartSpec;
  geometrySpec?: GeometrySpec;
  atomicSpec?: AtomicSpec;
  timelineEvents?: TimelineEventSpec[];
  comparisonSpec?: ComparisonDiagramSpec;
  illustrationElements?: IllustrationPrimitive[];
  circuitMode?: 'series' | 'parallel' | 'both';
  components: VisualComponentItem[];
  operationSteps: string[];
  keyTakeaway: string;
  practiceQuestion?: VisualPracticeQuestion;
}

export type ImageInputKind =
  | 'textbook_page'
  | 'handwritten_problem'
  | 'math_equation'
  | 'scientific_diagram'
  | 'general_photo';

export interface ImageAttachment {
  id: string;
  name: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  base64Data: string;
  previewUrl: string;
  width: number;
  height: number;
  sizeBytes: number;
}

export interface ImageAttachmentPayload {
  name?: string;
  mimeType: 'image/jpeg' | 'image/png' | 'image/webp';
  base64Data: string;
}

export interface ImageAnalysisSummary {
  detectedKind: ImageInputKind;
  extractedTextSummary: string;
  readability: 'clear' | 'partial' | 'unreadable';
  imageCount: number;
}

export interface AcademicResource {
  id: string;
  title: string;
  subtitle: string;
  intent: IntentCategory;
  renderFormat: RenderFormat;
  audience: AudienceType;
  subjectDomain?: SubjectDomain;
  explanationDepth?: ExplanationDepth;
  assumptionsNote?: string;
  imageAnalysis?: ImageAnalysisSummary;
  extractedParams: ExtractedParameters;
  directAnswer?: string;
  blocks?: ContentBlock[];
  subjectTemplate?: SubjectTemplateBlock;
  correspondence?: CorrespondenceBlock;
  lessonPlan?: LessonPlanBlock;
  mathSolution?: MathSolutionBlock;
  sciencePractical?: SciencePracticalBlock;
  tableData?: TableBlock;
  visualSpec?: VisualSpec;
  visualLimitation?: string;
  showStudentHeader?: boolean;
  showMarks?: boolean;
  instructions: string[];
  learningObjectives: string[];
  sections: ResourceSection[];
  answerKey: AnswerKeyItem[];
  markingSchemeNotes: string;
  groundingLevel: GroundingLevel;
  groundingSourceId: string | null;
  groundingSourceLabel: string | null;
  groundingNotice: string;
  createdAt: string;
  updatedAt: string;
}

export interface ConversationContextSummary {
  grade?: string;
  subject?: string;
  board?: string;
  textbook?: string;
  chaptersOrTopics?: string;
  preferredLanguage?: string;
  preferredDepth?: ExplanationDepth;
  documentType?: string;
  totalMarks?: number;
  duration?: string;
  lastResourceTitle?: string;
  recentPrompts?: string[];
}

export interface GenerateResponse {
  status: 'ready' | 'clarification_needed' | 'grounding_blocked';
  intent?: IntentCategory;
  renderFormat?: RenderFormat;
  extractedParams: ExtractedParameters;
  clarificationQuestion?: string;
  imageAnalysis?: ImageAnalysisSummary;
  groundingWarning?: {
    title: string;
    explanation: string;
    sourceStatus: VerificationStatus;
    missingChapters: number[];
    canProceedAsGeneralDraft: boolean;
  };
  resource?: AcademicResource;
  modelUsed?: string;
  usedFallback?: boolean;
  fallbackReason?: string;
}

export interface GenerationErrorState {
  message: string;
  retryable: boolean;
  code?: string;
}

export type ConnectCategory =
  | 'Classroom Ideas'
  | 'Teaching Challenges'
  | 'Learning Resources'
  | 'Product Suggestions';

export type IdeaLifecycleStage =
  | 'Proposed'
  | 'Community feedback'
  | 'AI analysis'
  | 'Expert review'
  | 'Approved resource or implementation'
  | 'Impact feedback';

export interface ConnectComment {
  id: string;
  authorName: string;
  authorRole: string;
  text: string;
  createdAt: string;
}

export interface ConnectPost {
  id: string;
  category: ConnectCategory;
  title: string;
  body: string;
  authorName: string;
  authorLocation: string;
  gradeSubject: string;
  lifecycleStage: IdeaLifecycleStage;
  aiSummaryNote: string | null;
  votes: number;
  hasVoted: boolean;
  comments: ConnectComment[];
  attributionLicense: string;
  createdAt: string;
  isDemo: boolean;
}

export interface ContentReport {
  id: string;
  postId: string;
  reason: string;
  details: string;
  createdAt: string;
}

export interface TeacherPreferences {
  displayName: string;
  schoolName: string;
  city: string;
  defaultBoard: string;
  defaultGrade: string;
  defaultSubject: string;
  preferredLanguage: 'English' | 'Urdu' | 'Bilingual';
  learningMode?: 'teacher' | 'learner';
  preferredDepth?: ExplanationDepth;
  consentRemember: boolean;
}

export interface SystemHealth {
  ok: boolean;
  geminiConfigured: boolean;
  supabaseConfigured: boolean;
  model: string;
  fallbackModel?: string;
  environment: string;
}

export type QuizDifficulty = 'Easy' | 'Medium' | 'Hard';

export type InteractiveQuizQuestionType = 'mcq' | 'true_false' | 'short_answer';

export interface InteractiveQuizQuestion {
  id: string;
  number: number;
  type: InteractiveQuizQuestionType;
  prompt: string;
  options?: string[];
  correctAnswer: string;
  acceptedKeywords?: string[];
  explanation: string;
  conceptTag: string;
}

export interface InteractiveQuizSet {
  id: string;
  topic: string;
  subject: string;
  grade: string;
  difficulty: QuizDifficulty;
  language: string;
  questions: InteractiveQuizQuestion[];
  modelUsed?: string;
  usedFallback?: boolean;
  createdAt: string;
}

export interface QuizQuestionGradeResult {
  questionId: string;
  isCorrect: boolean;
  userAnswer: string;
  correctAnswer: string;
  explanation: string;
  conceptTag: string;
}

export interface QuizAttemptSummary {
  id: string;
  quizId: string;
  topic: string;
  subject: string;
  grade: string;
  difficulty: QuizDifficulty;
  score: number;
  total: number;
  accuracyPercent: number;
  weakConcepts: string[];
  completedAt: string;
}

export interface TopicMasteryRecord {
  key: string;
  topic: string;
  subject: string;
  grade: string;
  exploredCount: number;
  quizAttempts: number;
  bestScorePercent: number | null;
  latestScorePercent: number | null;
  weakConcepts: string[];
  lastActivityAt: string;
}

export interface LearningProgressState {
  consentTrackProgress: boolean;
  topicsExplored: TopicMasteryRecord[];
  quizHistory: QuizAttemptSummary[];
}

export type GeniusCardType =
  | 'concept_card'
  | 'formula_card'
  | 'quiz_challenge'
  | 'study_milestone';

export interface GeniusCardQuestion {
  prompt: string;
  type: 'mcq' | 'true_false' | 'short_answer';
  options?: string[];
  correctAnswer: string;
  explanation: string;
}

export interface GeniusCardRecord {
  shareToken: string;
  cardType: GeniusCardType;
  title: string;
  subject: string;
  grade: string;
  keySummary: string;
  formulaOrHighlight?: string;
  bulletPoints: string[];
  challengeQuestion?: GeniusCardQuestion;
  visualTitle?: string;
  visualType?: string;
  createdAt: string;
}

export type PlanTierId = 'free' | 'genius_plus' | 'teacher' | 'school';

export interface PlanTierDefinition {
  id: PlanTierId;
  name: string;
  audienceLabel: string;
  monthlyAiLimit: number;
  maxImagesPerQuestion: number;
  exportsEnabled: boolean;
  teamSeatsIncluded: number;
  billingActive: boolean;
  summary: string;
}

export interface UsageQuotaSummary {
  tierId: PlanTierId;
  tierName: string;
  usedThisMonth: number;
  monthlyLimit: number;
  remainingThisMonth: number;
  periodStart: string;
  billingEnabled: boolean;
  isAuthenticated: boolean;
}

