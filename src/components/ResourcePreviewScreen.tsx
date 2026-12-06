import React, { useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowLeft,
  Camera,
  Check,
  Copy,
  Download,
  Edit3,
  Eye,
  EyeOff,
  FileDown,
  FileText,
  Loader2,
  Plus,
  Printer,
  RefreshCw,
  Send,
  Share2,
  Trash2,
} from 'lucide-react';
import {
  DOCX_EXPORT_CAPABILITY,
  MARKDOWN_EXPORT_CAPABILITY,
  downloadResourceDocx,
  downloadResourceMarkdown,
  formatResourceAsPlainText,
} from '../services/export/docxExport';
import {
  PDF_DOWNLOAD_CAPABILITY,
  PDF_PRINT_CAPABILITY,
  downloadResourcePdf,
  printResourceToPdf,
} from '../services/export/pdfExport';
import type {
  AcademicResource,
  ContentBlock,
  CorrespondenceBlock,
  GenerationErrorState,
  ImageInputKind,
  LessonPlanBlock,
  MathSolutionBlock,
  QuizAttemptSummary,
  ResourceQuestion,
  SciencePracticalBlock,
  SubjectTemplateBlock,
  TableBlock,
} from '../types/edvanta';
import { buildGeniusCardDraftFromResource } from '../utils/geniusCardBuilder';
import { GeniusCardModal } from './GeniusCardModal';
import { InteractiveQuizPanel } from './InteractiveQuizPanel';
import { VisualLearningPanel } from './visuals/VisualLearningPanel';

const IMAGE_KIND_LABELS: Record<ImageInputKind, string> = {
  textbook_page: 'Textbook Page',
  handwritten_problem: 'Handwritten Problem',
  math_equation: 'Math Equation',
  scientific_diagram: 'Scientific Diagram',
  general_photo: 'Uploaded Photo',
};

interface ResourcePreviewScreenProps {
  resource: AcademicResource | null;
  onUpdateResource: (updated: AcademicResource) => void;
  onRevise: (instruction: string) => Promise<boolean>;
  onRetryRevise: () => Promise<void>;
  isRevising: boolean;
  reviseError: GenerationErrorState | null;
  onBackToWorkspace: () => void;
  onQuizCompleted?: (attempt: QuizAttemptSummary) => void;
  onOpenMyLearning?: () => void;
  onOpenChallenge?: (shareToken: string) => void;
}

const ASSESSMENT_REVISIONS = [
  'Make it more difficult',
  'Add five MCQs',
  'Translate into Urdu',
  'Add an answer key',
  'Change total marks to 50',
  'Make a lesson plan from this worksheet',
];

const GENERAL_REVISIONS = [
  'Make it shorter',
  'Explain in more detail',
  'Translate into Urdu',
  'Convert to a comparison table',
  'Adapt for Grade 5',
  'Create a 10-mark quiz from this',
];

export const ResourcePreviewScreen: React.FC<ResourcePreviewScreenProps> = ({
  resource,
  onUpdateResource,
  onRevise,
  onRetryRevise,
  isRevising,
  reviseError,
  onBackToWorkspace,
  onQuizCompleted,
  onOpenMyLearning,
  onOpenChallenge,
}) => {
  const [isEditing, setIsEditing] = useState(false);
  const [showAnswerKey, setShowAnswerKey] = useState(true);
  const [revisionInput, setRevisionInput] = useState('');
  const [exportNotice, setExportNotice] = useState<string | null>(null);
  const [exportingFormat, setExportingFormat] = useState<'pdf' | 'docx' | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [isShareModalOpen, setIsShareModalOpen] = useState(false);
  const sheetRef = useRef<HTMLElement | null>(null);

  if (!resource) {
    return (
      <div className="mx-auto max-w-4xl px-4 py-12 pb-24 sm:px-6 text-center space-y-4">
        <h1 className="text-xl font-bold text-[#111C35]">No resource selected yet</h1>
        <p className="text-sm text-[#4B556B]">
          Create a worksheet, lesson plan, essay, application, or explanation in the Edvanta AI
          Workspace to preview and edit it here.
        </p>
        <button
          type="button"
          onClick={onBackToWorkspace}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#5B4FE9] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#4A3ED6]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Go to Workspace</span>
        </button>
      </div>
    );
  }

  const isUrduPrimary = resource.extractedParams.language === 'Urdu';
  const rtlProps = isUrduPrimary ? { dir: 'rtl' as const } : { dir: 'ltr' as const };
  const rtlTextClass = isUrduPrimary ? 'font-urdu text-right' : '';
  const hasMarks =
    resource.renderFormat === 'assessment' &&
    (resource.showMarks ?? resource.extractedParams.totalMarks > 0);
  const hasAnswerKeySection =
    resource.renderFormat === 'assessment' &&
    (resource.answerKey.length > 0 || Boolean(resource.markingSchemeNotes));
  const quickRevisions =
    resource.renderFormat === 'assessment' ? ASSESSMENT_REVISIONS : GENERAL_REVISIONS;

  const touchUpdate = (patch: Partial<AcademicResource>) => {
    onUpdateResource({
      ...resource,
      ...patch,
      updatedAt: new Date().toISOString(),
    });
  };

  const handleTitleChange = (newTitle: string) => {
    touchUpdate({ title: newTitle });
  };

  const handleDirectAnswerChange = (value: string) => {
    touchUpdate({ directAnswer: value });
  };

  const handleBlockChange = (idx: number, patch: Partial<ContentBlock>) => {
    const blocks = [...(resource.blocks || [])];
    blocks[idx] = { ...blocks[idx], ...patch };
    touchUpdate({ blocks });
  };

  const handleCorrespondenceChange = (patch: Partial<CorrespondenceBlock>) => {
    if (!resource.correspondence) return;
    touchUpdate({
      correspondence: { ...resource.correspondence, ...patch },
    });
  };

  const handleLessonPlanChange = (patch: Partial<LessonPlanBlock>) => {
    if (!resource.lessonPlan) return;
    touchUpdate({
      lessonPlan: { ...resource.lessonPlan, ...patch },
    });
  };

  const handleMathSolutionChange = (patch: Partial<MathSolutionBlock>) => {
    if (!resource.mathSolution) return;
    touchUpdate({
      mathSolution: { ...resource.mathSolution, ...patch },
    });
  };

  const handleSciencePracticalChange = (patch: Partial<SciencePracticalBlock>) => {
    if (!resource.sciencePractical) return;
    touchUpdate({
      sciencePractical: { ...resource.sciencePractical, ...patch },
    });
  };

  const handleTableChange = (patch: Partial<TableBlock>) => {
    if (!resource.tableData) return;
    touchUpdate({
      tableData: { ...resource.tableData, ...patch },
    });
  };

  const handleQuestionChange = (
    sectionId: string,
    questionId: string,
    patch: Partial<ResourceQuestion>
  ) => {
    const updatedSections = resource.sections.map((sec) => {
      if (sec.id !== sectionId) return sec;
      const updatedQuestions = sec.questions.map((q) =>
        q.id === questionId ? { ...q, ...patch } : q
      );
      const sectionMarks = updatedQuestions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
      return { ...sec, questions: updatedQuestions, sectionMarks };
    });
    const totalMarks = updatedSections.reduce((sum, s) => sum + s.sectionMarks, 0);
    touchUpdate({
      sections: updatedSections,
      extractedParams: { ...resource.extractedParams, totalMarks },
    });
  };

  const handleDeleteQuestion = (sectionId: string, questionId: string) => {
    const updatedSections = resource.sections.map((sec) => {
      if (sec.id !== sectionId) return sec;
      const filtered = sec.questions
        .filter((q) => q.id !== questionId)
        .map((q, idx) => ({ ...q, number: idx + 1 }));
      const sectionMarks = filtered.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
      return { ...sec, questions: filtered, sectionMarks };
    });
    const totalMarks = updatedSections.reduce((sum, s) => sum + s.sectionMarks, 0);
    touchUpdate({
      sections: updatedSections,
      extractedParams: { ...resource.extractedParams, totalMarks },
    });
  };

  const handleAddQuestion = (sectionId: string) => {
    const updatedSections = resource.sections.map((sec) => {
      if (sec.id !== sectionId) return sec;
      const nextNum = sec.questions.length + 1;
      const newQ: ResourceQuestion = {
        id: `q-custom-${Date.now()}`,
        number: nextNum,
        format: 'Short Question',
        prompt: 'Write your question prompt here...',
        marks: 2,
      };
      const updatedQuestions = [...sec.questions, newQ];
      const sectionMarks = updatedQuestions.reduce((sum, q) => sum + (Number(q.marks) || 0), 0);
      return { ...sec, questions: updatedQuestions, sectionMarks };
    });
    const totalMarks = updatedSections.reduce((sum, s) => sum + s.sectionMarks, 0);
    touchUpdate({
      sections: updatedSections,
      extractedParams: { ...resource.extractedParams, totalMarks },
    });
  };

  const handleInstructionChange = (index: number, value: string) => {
    const next = [...resource.instructions];
    next[index] = value;
    touchUpdate({ instructions: next });
  };

  const handleRevisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revisionInput.trim() || isRevising) return;
    const ok = await onRevise(revisionInput);
    if (ok) {
      setRevisionInput('');
    }
  };

  const handlePrintPdf = () => {
    const result = printResourceToPdf(resource);
    setExportNotice(result.message);
  };

  const handleDownloadPdf = async () => {
    if (exportingFormat) return;
    setExportingFormat('pdf');
    setExportNotice(null);
    const result = await downloadResourcePdf(resource, sheetRef.current);
    setExportNotice(result.message);
    setExportingFormat(null);
  };

  const handleDownloadDocx = async () => {
    if (exportingFormat) return;
    setExportingFormat('docx');
    setExportNotice(null);
    try {
      await downloadResourceDocx(resource, sheetRef.current);
      setExportNotice('Downloaded formatted Microsoft Word (.docx) file.');
    } catch (err) {
      setExportNotice(
        err instanceof Error
          ? `Unable to export Word document (${err.message}).`
          : 'Unable to export Word document.'
      );
    } finally {
      setExportingFormat(null);
    }
  };

  const handleDownloadMarkdown = () => {
    downloadResourceMarkdown(resource);
    setExportNotice('Downloaded structured Markdown (.md) file.');
  };

  const handleCopyAllText = async () => {
    try {
      await navigator.clipboard.writeText(formatResourceAsPlainText(resource));
      setExportNotice('Copied full formatted resource text to clipboard.');
    } catch {
      setExportNotice('Clipboard permission unavailable in this browser frame — use Download PDF, Word, or Markdown instead.');
    }
  };

  const handleCopyText = async (text: string, key: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedKey(key);
      setTimeout(() => setCopiedKey(null), 1800);
    } catch {
      // Clipboard unavailable in restricted context
    }
  };

  const showCurriculumDisclosure =
    Boolean(resource.groundingSourceId) ||
    resource.renderFormat === 'assessment' ||
    resource.renderFormat === 'lesson_plan' ||
    resource.renderFormat === 'science_practical';

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-28 sm:px-6 md:py-8 md:pb-14">
      {/* Top Toolbar (Hidden when printing) */}
      <div className="no-print mb-5 flex flex-wrap items-center justify-between gap-3">
        <button
          type="button"
          onClick={onBackToWorkspace}
          className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E5E2DA] bg-white px-3.5 py-2 text-xs font-semibold text-[#111C35] hover:bg-[#F3F1EC]"
        >
          <ArrowLeft className="h-4 w-4" aria-hidden="true" />
          <span>Back to Workspace</span>
        </button>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setIsEditing((v) => !v)}
            className={`inline-flex min-h-[44px] items-center gap-2 rounded-xl border px-3.5 py-2 text-xs font-semibold transition-colors ${
              isEditing
                ? 'border-[#5B4FE9] bg-[#5B4FE9] text-white'
                : 'border-[#E5E2DA] bg-white text-[#111C35] hover:bg-[#F3F1EC]'
            }`}
          >
            {isEditing ? (
              <>
                <Check className="h-4 w-4" aria-hidden="true" />
                <span>Done Editing</span>
              </>
            ) : (
              <>
                <Edit3 className="h-4 w-4" aria-hidden="true" />
                <span>Edit Content</span>
              </>
            )}
          </button>

          {hasAnswerKeySection && (
            <button
              type="button"
              onClick={() => setShowAnswerKey((v) => !v)}
              className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E5E2DA] bg-white px-3.5 py-2 text-xs font-semibold text-[#111C35] hover:bg-[#F3F1EC]"
            >
              {showAnswerKey ? (
                <>
                  <EyeOff className="h-4 w-4" aria-hidden="true" />
                  <span>Hide Answer Key</span>
                </>
              ) : (
                <>
                  <Eye className="h-4 w-4" aria-hidden="true" />
                  <span>Show Answer Key</span>
                </>
              )}
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsShareModalOpen(true)}
            className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#111C35] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#1D2B4F] whitespace-nowrap"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>Share Card</span>
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left Column: Printable Resource Sheet + Interactive Practice Quiz */}
        <div className="lg:col-span-8 space-y-6">
        <article
          ref={sheetRef}
          className="print-only-sheet rounded-2xl border border-[#E5E2DA] bg-white p-5 sm:p-8 space-y-6"
        >
          {/* Honest Grounding / Verification Disclosure when relevant */}
          {showCurriculumDisclosure && (
            <div
              className={`no-print rounded-xl border px-4 py-3 text-xs leading-relaxed ${
                resource.groundingLevel === 'verified_textbook'
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-950'
                  : 'border-amber-200 bg-amber-50/70 text-amber-950'
              }`}
            >
              <span className="font-semibold">
                {resource.groundingLevel === 'verified_textbook'
                  ? 'Verified Textbook Grounding: '
                  : 'Unverified Draft Notice: '}
              </span>
              {resource.groundingNotice}
            </div>
          )}

          {/* Optional Brief Assumption Note */}
          {resource.assumptionsNote && (
            <p className="no-print rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-2.5 text-xs text-[#4B556B]">
              <span className="font-semibold text-[#111C35]">Note: </span>
              {resource.assumptionsNote}
            </p>
          )}

          {/* Document Header & Metadata */}
          <header className="border-b border-[#E5E2DA] pb-5 space-y-2.5">
            <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-[#4B556B] capitalize">
              <span>{resource.extractedParams.documentType}</span>
              {resource.extractedParams.grade && resource.extractedParams.grade !== 'General' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{resource.extractedParams.grade}</span>
                </>
              )}
              {resource.extractedParams.subject && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{resource.extractedParams.subject}</span>
                </>
              )}
              {resource.extractedParams.board && resource.extractedParams.board !== 'General' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{resource.extractedParams.board}</span>
                </>
              )}
              {resource.extractedParams.language && resource.extractedParams.language !== 'English' && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{resource.extractedParams.language}</span>
                </>
              )}
              {resource.explanationDepth && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>
                    {resource.explanationDepth === 'exam'
                      ? 'Exam Prep'
                      : resource.explanationDepth === 'university'
                      ? 'University'
                      : 'School'}
                  </span>
                </>
              )}
              {hasMarks && (
                <>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono-tabular font-medium text-[#111C35]">
                    Total Marks: {resource.extractedParams.totalMarks}
                  </span>
                </>
              )}
            </div>

            {isEditing ? (
              <input
                type="text"
                value={resource.title}
                onChange={(e) => handleTitleChange(e.target.value)}
                className="w-full rounded-xl border border-[#5B4FE9] bg-[#FAF9F6] px-3 py-2 text-xl font-bold text-[#111C35] focus:outline-none"
              />
            ) : (
              <h1
                className={`text-xl font-bold text-[#111C35] sm:text-2xl ${rtlTextClass}`}
                {...rtlProps}
              >
                {resource.title}
              </h1>
            )}

            {resource.subtitle && (
              <p className={`text-sm text-[#4B556B] ${rtlTextClass}`} {...rtlProps}>
                {resource.subtitle}
              </p>
            )}

            {/* Printable student details strip for worksheets & question papers */}
            {resource.showStudentHeader && (
              <div className="mt-3 grid grid-cols-1 gap-3 border-t border-[#F0EDE6] pt-3 text-xs text-[#4B556B] sm:grid-cols-3">
                <div>Student Name: ______________________</div>
                <div>Class / Section: ___________________</div>
                <div>Date: _____________________________</div>
              </div>
            )}
          </header>

          {/* Extracted From Uploaded Photo Summary */}
          {resource.imageAnalysis && (
            <section className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-2">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 text-xs font-semibold text-[#111C35]">
                  <Camera className="h-4 w-4 text-[#5B4FE9]" aria-hidden="true" />
                  <span>Extracted From Uploaded Photo</span>
                </div>
                <span className="text-xs text-[#4B556B]">
                  {IMAGE_KIND_LABELS[resource.imageAnalysis.detectedKind] || 'Uploaded Photo'} ·{' '}
                  {resource.imageAnalysis.imageCount}{' '}
                  {resource.imageAnalysis.imageCount === 1 ? 'photo' : 'photos'}
                </span>
              </div>
              <p className="text-xs leading-relaxed text-[#4B556B]">
                {resource.imageAnalysis.extractedTextSummary}
              </p>
              {resource.imageAnalysis.readability === 'partial' && (
                <p className="rounded-lg border border-amber-200 bg-amber-50/80 px-3 py-1.5 text-xs text-amber-950">
                  Some parts of the photo were partially unclear or low-contrast — verify the
                  extracted values above.
                </p>
              )}
            </section>
          )}

          {/* Honest Visual Limitation Notice if visual validation withheld a malformed diagram */}
          {!resource.visualSpec && resource.visualLimitation && (
            <div className="no-print rounded-xl border border-amber-200 bg-amber-50/70 px-4 py-3 text-xs leading-relaxed text-amber-950">
              <span className="font-semibold">Visual Diagram Limitation: </span>
              {resource.visualLimitation}
            </div>
          )}

          {/* Dedicated Visual Learning Panel (Overview | Explanation | Visual | Practice) */}
          {resource.visualSpec && resource.renderFormat === 'assessment' && (
            <VisualLearningPanel
              key={`${resource.id}:${resource.updatedAt}:${resource.visualSpec.visualType}`}
              spec={resource.visualSpec}
              isUrduPrimary={isUrduPrimary}
            />
          )}

          {(() => {
            const formatBody = (
              <>
                {/* FORMAT 1 & 2: DIRECT ANSWER & TRANSLATION */}
                {(resource.renderFormat === 'direct_answer' ||
                  resource.renderFormat === 'translation') && (
            <section className="space-y-4">
              {resource.directAnswer && (
                isEditing ? (
                  <textarea
                    rows={5}
                    value={resource.directAnswer}
                    onChange={(e) => handleDirectAnswerChange(e.target.value)}
                    className="w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-3.5 text-sm leading-relaxed text-[#111C35] focus:border-[#5B4FE9] focus:outline-none"
                  />
                ) : (
                  <div className="space-y-3">
                    <p
                      className={`whitespace-pre-line text-base leading-relaxed text-[#111C35] ${rtlTextClass}`}
                      {...rtlProps}
                    >
                      {resource.directAnswer}
                    </p>
                    <button
                      type="button"
                      onClick={() => handleCopyText(resource.directAnswer || '', 'direct')}
                      className="no-print inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-medium text-[#4B556B] hover:text-[#111C35]"
                    >
                      <Copy className="h-3.5 w-3.5" aria-hidden="true" />
                      <span>{copiedKey === 'direct' ? 'Copied' : 'Copy text'}</span>
                    </button>
                  </div>
                )
              )}

              {resource.blocks && resource.blocks.length > 0 && (
                <ProseBlocksRenderer
                  blocks={resource.blocks}
                  isEditing={isEditing}
                  isUrduPrimary={isUrduPrimary}
                  copiedKey={copiedKey}
                  onCopy={handleCopyText}
                  onBlockChange={handleBlockChange}
                />
              )}
            </section>
          )}

          {/* FORMAT 3: CORRESPONDENCE (Application, Letter, Email, Notice) */}
          {resource.renderFormat === 'correspondence' && resource.correspondence && (
            <section className={`space-y-4 text-sm leading-relaxed text-[#111C35] ${rtlTextClass}`} {...rtlProps}>
              <div className="space-y-1.5 rounded-xl border border-[#F0EDE6] bg-[#FDFCFA] p-4">
                {resource.correspondence.date && (
                  <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B556B]">
                    <span className="font-semibold text-[#111C35]">Date:</span>
                    {isEditing ? (
                      <input
                        type="text"
                        value={resource.correspondence.date}
                        onChange={(e) => handleCorrespondenceChange({ date: e.target.value })}
                        className="rounded border border-[#E5E2DA] bg-white px-2 py-1 text-xs"
                      />
                    ) : (
                      <span>{resource.correspondence.date}</span>
                    )}
                  </div>
                )}

                <div>
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#4B556B]">
                    To:{' '}
                  </span>
                  {isEditing ? (
                    <textarea
                      rows={2}
                      value={resource.correspondence.recipient}
                      onChange={(e) => handleCorrespondenceChange({ recipient: e.target.value })}
                      className="mt-1 w-full rounded-lg border border-[#E5E2DA] bg-white p-2 text-sm"
                    />
                  ) : (
                    <span className="whitespace-pre-line font-medium">
                      {resource.correspondence.recipient}
                    </span>
                  )}
                </div>

                {resource.correspondence.sender && (
                  <div>
                    <span className="text-xs font-semibold uppercase tracking-wide text-[#4B556B]">
                      From:{' '}
                    </span>
                    {isEditing ? (
                      <input
                        type="text"
                        value={resource.correspondence.sender}
                        onChange={(e) => handleCorrespondenceChange({ sender: e.target.value })}
                        className="rounded border border-[#E5E2DA] bg-white px-2 py-1 text-sm"
                      />
                    ) : (
                      <span>{resource.correspondence.sender}</span>
                    )}
                  </div>
                )}

                <div className="pt-1">
                  <span className="text-xs font-semibold uppercase tracking-wide text-[#4B556B]">
                    Subject:{' '}
                  </span>
                  {isEditing ? (
                    <input
                      type="text"
                      value={resource.correspondence.subjectLine}
                      onChange={(e) => handleCorrespondenceChange({ subjectLine: e.target.value })}
                      className="w-full rounded border border-[#E5E2DA] bg-white px-2.5 py-1 text-sm font-semibold"
                    />
                  ) : (
                    <span className="font-semibold">{resource.correspondence.subjectLine}</span>
                  )}
                </div>
              </div>

              <div className="space-y-3 pt-1">
                {isEditing ? (
                  <input
                    type="text"
                    value={resource.correspondence.salutation}
                    onChange={(e) => handleCorrespondenceChange({ salutation: e.target.value })}
                    className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-sm font-medium"
                  />
                ) : (
                  <p className="font-medium">{resource.correspondence.salutation}</p>
                )}

                {resource.correspondence.bodyParagraphs.map((para, idx) =>
                  isEditing ? (
                    <textarea
                      key={idx}
                      rows={3}
                      value={para}
                      onChange={(e) => {
                        const next = [...(resource.correspondence?.bodyParagraphs || [])];
                        next[idx] = e.target.value;
                        handleCorrespondenceChange({ bodyParagraphs: next });
                      }}
                      className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-2.5 text-sm"
                    />
                  ) : (
                    <p key={idx} className="leading-relaxed">
                      {para}
                    </p>
                  )
                )}

                <div className="pt-3 space-y-1">
                  {isEditing ? (
                    <>
                      <input
                        type="text"
                        value={resource.correspondence.closing}
                        onChange={(e) => handleCorrespondenceChange({ closing: e.target.value })}
                        className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-sm"
                      />
                      <input
                        type="text"
                        value={resource.correspondence.signaturePlaceholder}
                        onChange={(e) =>
                          handleCorrespondenceChange({ signaturePlaceholder: e.target.value })
                        }
                        className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-sm font-medium"
                      />
                    </>
                  ) : (
                    <>
                      <p>{resource.correspondence.closing}</p>
                      <p className="font-semibold whitespace-pre-line">
                        {resource.correspondence.signaturePlaceholder}
                      </p>
                    </>
                  )}
                </div>
              </div>
            </section>
          )}

          {/* FORMAT 4: LESSON PLAN */}
          {resource.renderFormat === 'lesson_plan' && resource.lessonPlan && (
            <section className={`space-y-5 text-sm text-[#111C35] ${rtlTextClass}`} {...rtlProps}>
              <div className="grid grid-cols-2 gap-3 rounded-xl border border-[#F0EDE6] bg-[#FAF9F6] p-4 sm:grid-cols-4 text-xs">
                <div>
                  <p className="text-[#4B556B]">Class / Grade</p>
                  <p className="mt-0.5 font-semibold text-[#111C35]">
                    {resource.lessonPlan.classGrade}
                  </p>
                </div>
                <div>
                  <p className="text-[#4B556B]">Subject</p>
                  <p className="mt-0.5 font-semibold text-[#111C35]">
                    {resource.lessonPlan.subject}
                  </p>
                </div>
                <div>
                  <p className="text-[#4B556B]">Topic</p>
                  <p className="mt-0.5 font-semibold text-[#111C35]">{resource.lessonPlan.topic}</p>
                </div>
                <div>
                  <p className="text-[#4B556B]">Duration</p>
                  {isEditing ? (
                    <input
                      type="text"
                      value={resource.lessonPlan.duration}
                      onChange={(e) => handleLessonPlanChange({ duration: e.target.value })}
                      className="mt-0.5 w-full rounded border border-[#E5E2DA] bg-white px-2 py-0.5 text-xs font-semibold"
                    />
                  ) : (
                    <p className="mt-0.5 font-semibold text-[#111C35]">
                      {resource.lessonPlan.duration}
                    </p>
                  )}
                </div>
              </div>

              {resource.lessonPlan.learningObjectives.length > 0 && (
                <div className="space-y-1.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Learning Objectives
                  </h2>
                  <ul className="list-disc pl-5 space-y-1">
                    {resource.lessonPlan.learningObjectives.map((obj, idx) => (
                      <li key={idx}>{obj}</li>
                    ))}
                  </ul>
                </div>
              )}

              {resource.lessonPlan.teachingResources.length > 0 && (
                <div className="space-y-1.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Teaching Resources
                  </h2>
                  <ul className="list-disc pl-5 space-y-1">
                    {resource.lessonPlan.teachingResources.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {resource.lessonPlan.previousKnowledge && (
                <div className="space-y-1">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Previous Knowledge Check
                  </h2>
                  {isEditing ? (
                    <textarea
                      rows={2}
                      value={resource.lessonPlan.previousKnowledge}
                      onChange={(e) =>
                        handleLessonPlanChange({ previousKnowledge: e.target.value })
                      }
                      className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-2 text-sm"
                    />
                  ) : (
                    <p className="leading-relaxed">{resource.lessonPlan.previousKnowledge}</p>
                  )}
                </div>
              )}

              {resource.lessonPlan.starterActivity && (
                <div className="rounded-xl border border-[#F0EDE6] bg-[#FDFCFA] p-4 space-y-1">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5B4FE9]">
                    Starter Activity
                  </h2>
                  {isEditing ? (
                    <textarea
                      rows={2}
                      value={resource.lessonPlan.starterActivity}
                      onChange={(e) => handleLessonPlanChange({ starterActivity: e.target.value })}
                      className="w-full rounded-lg border border-[#E5E2DA] bg-white p-2 text-sm"
                    />
                  ) : (
                    <p className="leading-relaxed">{resource.lessonPlan.starterActivity}</p>
                  )}
                </div>
              )}

              {resource.lessonPlan.teachingProcedure.length > 0 && (
                <div className="space-y-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Teaching Procedure
                  </h2>
                  <ol className="list-decimal pl-5 space-y-2">
                    {resource.lessonPlan.teachingProcedure.map((step, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {isEditing ? (
                          <textarea
                            rows={2}
                            value={step}
                            onChange={(e) => {
                              const next = [...(resource.lessonPlan?.teachingProcedure || [])];
                              next[idx] = e.target.value;
                              handleLessonPlanChange({ teachingProcedure: next });
                            }}
                            className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-2 text-sm"
                          />
                        ) : (
                          step
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              {resource.lessonPlan.studentParticipation && (
                <div className="space-y-1">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Student Participation
                  </h2>
                  <p className="leading-relaxed">{resource.lessonPlan.studentParticipation}</p>
                </div>
              )}

              {resource.lessonPlan.assessment && (
                <div className="space-y-1">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Assessment / Check for Understanding
                  </h2>
                  {isEditing ? (
                    <textarea
                      rows={2}
                      value={resource.lessonPlan.assessment}
                      onChange={(e) => handleLessonPlanChange({ assessment: e.target.value })}
                      className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-2 text-sm"
                    />
                  ) : (
                    <p className="leading-relaxed">{resource.lessonPlan.assessment}</p>
                  )}
                </div>
              )}

              {resource.lessonPlan.differentiation && (
                <div className="space-y-1">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Differentiation
                  </h2>
                  <p className="leading-relaxed">{resource.lessonPlan.differentiation}</p>
                </div>
              )}

              {resource.lessonPlan.homework && (
                <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-1">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Homework
                  </h2>
                  {isEditing ? (
                    <textarea
                      rows={2}
                      value={resource.lessonPlan.homework}
                      onChange={(e) => handleLessonPlanChange({ homework: e.target.value })}
                      className="w-full rounded-lg border border-[#E5E2DA] bg-white p-2 text-sm"
                    />
                  ) : (
                    <p className="leading-relaxed">{resource.lessonPlan.homework}</p>
                  )}
                </div>
              )}
            </section>
          )}

          {/* FORMAT 5: MATHEMATICAL SOLUTION */}
          {resource.renderFormat === 'math_solution' && resource.mathSolution && (
            <section className={`space-y-4 text-sm text-[#111C35] ${rtlTextClass}`} {...rtlProps}>
              {resource.mathSolution.given.length > 0 && (
                <div className="space-y-1.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Given Information
                  </h2>
                  <ul className="list-disc pl-5 space-y-1 font-mono-tabular">
                    {resource.mathSolution.given.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {resource.mathSolution.required && (
                <div>
                  <span className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Required:{' '}
                  </span>
                  <span>{resource.mathSolution.required}</span>
                </div>
              )}

              {resource.mathSolution.formula && (
                <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-3">
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Formula
                  </p>
                  <p className="mt-1 font-mono-tabular font-semibold text-[#111C35]">
                    {resource.mathSolution.formula}
                  </p>
                </div>
              )}

              {resource.mathSolution.substitution && (
                <div>
                  <p className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Substitution
                  </p>
                  <p className="mt-1 font-mono-tabular">{resource.mathSolution.substitution}</p>
                </div>
              )}

              {resource.mathSolution.steps.length > 0 && (
                <div className="space-y-2">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Step-by-Step Solution
                  </h2>
                  <ol className="list-decimal pl-5 space-y-2">
                    {resource.mathSolution.steps.map((step, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {isEditing ? (
                          <input
                            type="text"
                            value={step}
                            onChange={(e) => {
                              const next = [...(resource.mathSolution?.steps || [])];
                              next[idx] = e.target.value;
                              handleMathSolutionChange({ steps: next });
                            }}
                            className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-sm"
                          />
                        ) : (
                          step
                        )}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              <div className="rounded-xl border border-[#5B4FE9]/30 bg-[#5B4FE9]/5 p-4">
                <p className="text-xs font-semibold uppercase tracking-wider text-[#5B4FE9]">
                  Final Answer
                </p>
                {isEditing ? (
                  <input
                    type="text"
                    value={resource.mathSolution.finalAnswer}
                    onChange={(e) => handleMathSolutionChange({ finalAnswer: e.target.value })}
                    className="mt-1 w-full rounded border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-base font-bold text-[#111C35]"
                  />
                ) : (
                  <p className="mt-1 font-mono-tabular text-base font-bold text-[#111C35]">
                    {resource.mathSolution.finalAnswer}
                  </p>
                )}
              </div>

              {resource.mathSolution.alternativeCheck && (
                <div className="rounded-xl border border-emerald-200 bg-emerald-50/70 p-4 space-y-1">
                  <p className="text-xs font-semibold uppercase tracking-wider text-emerald-800">
                    Verification Check
                  </p>
                  <p className="text-xs leading-relaxed text-emerald-950 font-mono-tabular">
                    {resource.mathSolution.alternativeCheck}
                  </p>
                </div>
              )}

              {resource.mathSolution.commonMistakes &&
                resource.mathSolution.commonMistakes.length > 0 && (
                  <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-1.5">
                    <p className="text-xs font-semibold uppercase tracking-wider text-amber-900">
                      Common Mistakes to Avoid
                    </p>
                    <ul className="list-disc pl-5 space-y-1 text-xs text-amber-950">
                      {resource.mathSolution.commonMistakes.map((mistake, idx) => (
                        <li key={idx}>{mistake}</li>
                      ))}
                    </ul>
                  </div>
                )}
            </section>
          )}

          {/* FORMAT 6: SCIENCE PRACTICAL */}
          {resource.renderFormat === 'science_practical' && resource.sciencePractical && (
            <section className={`space-y-4 text-sm text-[#111C35] ${rtlTextClass}`} {...rtlProps}>
              <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-1">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                  Objective
                </h2>
                {isEditing ? (
                  <textarea
                    rows={2}
                    value={resource.sciencePractical.objective}
                    onChange={(e) => handleSciencePracticalChange({ objective: e.target.value })}
                    className="w-full rounded border border-[#E5E2DA] bg-white p-2 text-sm"
                  />
                ) : (
                  <p className="font-medium leading-relaxed">
                    {resource.sciencePractical.objective}
                  </p>
                )}
              </div>

              {resource.sciencePractical.apparatus.length > 0 && (
                <div className="space-y-1.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Apparatus &amp; Materials
                  </h2>
                  <ul className="list-disc pl-5 space-y-1">
                    {resource.sciencePractical.apparatus.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}

              {resource.sciencePractical.procedure.length > 0 && (
                <div className="space-y-1.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Procedure
                  </h2>
                  <ol className="list-decimal pl-5 space-y-1.5">
                    {resource.sciencePractical.procedure.map((step, idx) => (
                      <li key={idx} className="leading-relaxed">
                        {step}
                      </li>
                    ))}
                  </ol>
                </div>
              )}

              <div className="space-y-1">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                  Observations
                </h2>
                {isEditing ? (
                  <textarea
                    rows={2}
                    value={resource.sciencePractical.observations}
                    onChange={(e) => handleSciencePracticalChange({ observations: e.target.value })}
                    className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] p-2 text-sm"
                  />
                ) : (
                  <p className="leading-relaxed">{resource.sciencePractical.observations}</p>
                )}
              </div>

              <div className="rounded-xl border border-[#E5E2DA] bg-[#FDFCFA] p-4 space-y-1">
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5B4FE9]">
                  Result
                </h2>
                <p className="font-medium leading-relaxed">{resource.sciencePractical.result}</p>
              </div>

              {resource.sciencePractical.precautions.length > 0 && (
                <div className="space-y-1.5">
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Precautions
                  </h2>
                  <ul className="list-disc pl-5 space-y-1 text-[#4B556B]">
                    {resource.sciencePractical.precautions.map((item, idx) => (
                      <li key={idx}>{item}</li>
                    ))}
                  </ul>
                </div>
              )}
            </section>
          )}

          {/* FORMAT 7: TABLE / COMPARISON */}
          {resource.renderFormat === 'table' && resource.tableData && (
            <section className={`space-y-3 ${rtlTextClass}`} {...rtlProps}>
              {resource.tableData.caption && (
                <p className="text-xs text-[#4B556B]">{resource.tableData.caption}</p>
              )}
              <div className="overflow-x-auto rounded-xl border border-[#E5E2DA]">
                <table className="w-full border-collapse text-left text-sm">
                  <thead>
                    <tr className="border-b border-[#E5E2DA] bg-[#FAF9F6]">
                      {resource.tableData.headers.map((header, hIdx) => (
                        <th
                          key={hIdx}
                          className={`px-4 py-3 text-xs font-semibold uppercase tracking-wide text-[#111C35] ${rtlTextClass}`}
                        >
                          {isEditing ? (
                            <input
                              type="text"
                              value={header}
                              onChange={(e) => {
                                const nextHeaders = [...(resource.tableData?.headers || [])];
                                nextHeaders[hIdx] = e.target.value;
                                handleTableChange({ headers: nextHeaders });
                              }}
                              className="w-full rounded border border-[#E5E2DA] bg-white px-2 py-1 text-xs font-semibold"
                            />
                          ) : (
                            header
                          )}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#F0EDE6]">
                    {resource.tableData.rows.map((row, rIdx) => (
                      <tr key={rIdx} className="hover:bg-[#FDFCFA]">
                        {row.map((cell, cIdx) => (
                          <td
                            key={cIdx}
                            className={`px-4 py-3 align-top text-sm text-[#111C35] ${
                              cIdx === 0 ? 'font-medium' : ''
                            } ${rtlTextClass}`}
                          >
                            {isEditing ? (
                              <textarea
                                rows={2}
                                value={cell}
                                onChange={(e) => {
                                  const nextRows = (resource.tableData?.rows || []).map((r, ri) =>
                                    ri === rIdx
                                      ? r.map((c, ci) => (ci === cIdx ? e.target.value : c))
                                      : r
                                  );
                                  handleTableChange({ rows: nextRows });
                                }}
                                className="w-full rounded border border-[#E5E2DA] bg-white p-1.5 text-xs"
                              />
                            ) : (
                              cell
                            )}
                          </td>
                        ))}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          )}

          {/* FORMAT 8: PROSE BLOCKS (Essay, Story, Notes, Summary, Explanation, Dialogue, Speech, Code) */}
          {resource.renderFormat === 'prose_blocks' && resource.blocks && (
            <ProseBlocksRenderer
              blocks={resource.blocks}
              isEditing={isEditing}
              isUrduPrimary={isUrduPrimary}
              copiedKey={copiedKey}
              onCopy={handleCopyText}
              onBlockChange={handleBlockChange}
            />
          )}

          {/* SUBJECT-ADAPTIVE STRUCTURED BLOCKS */}
          {resource.subjectTemplate && (
            <SubjectTemplateRenderer
              template={resource.subjectTemplate}
              isUrduPrimary={isUrduPrimary}
              copiedKey={copiedKey}
              onCopy={handleCopyText}
            />
          )}
              </>
            );

            if (resource.visualSpec && resource.renderFormat !== 'assessment') {
              return (
                <VisualLearningPanel
                  key={`${resource.id}:${resource.updatedAt}:${resource.visualSpec.visualType}`}
                  spec={resource.visualSpec}
                  explanationSlot={formatBody}
                  isUrduPrimary={isUrduPrimary}
                />
              );
            }
            return formatBody;
          })()}

          {/* FORMAT 9: ASSESSMENT (Worksheet, Question Paper, Quiz, MCQs, Homework, Assignment) */}
          {resource.renderFormat === 'assessment' && (
            <>
              {resource.learningObjectives.length > 0 && (
                <section className={`space-y-2 ${rtlTextClass}`} {...rtlProps}>
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Learning Objectives &amp; Competencies
                  </h2>
                  <ul className="list-disc pl-5 space-y-1 text-sm text-[#111C35]">
                    {resource.learningObjectives.map((obj, idx) => (
                      <li key={idx}>{obj}</li>
                    ))}
                  </ul>
                </section>
              )}

              {resource.instructions.length > 0 && (
                <section
                  className={`rounded-xl bg-[#FAF9F6] p-4 space-y-2 border border-[#F0EDE6] ${rtlTextClass}`}
                  {...rtlProps}
                >
                  <h2 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
                    Instructions
                  </h2>
                  <ol className="list-decimal pl-5 space-y-1.5 text-sm text-[#111C35]">
                    {resource.instructions.map((inst, idx) => (
                      <li key={idx}>
                        {isEditing ? (
                          <input
                            type="text"
                            value={inst}
                            onChange={(e) => handleInstructionChange(idx, e.target.value)}
                            className="w-full rounded-lg border border-[#E5E2DA] bg-white px-2.5 py-1 text-sm focus:border-[#5B4FE9] focus:outline-none"
                          />
                        ) : (
                          <span>{inst}</span>
                        )}
                      </li>
                    ))}
                  </ol>
                </section>
              )}

              <div className="space-y-6">
                {resource.sections.map((section) => (
                  <section
                    key={section.id}
                    className="space-y-3 border-t border-[#F0EDE6] pt-5 first:border-t-0 first:pt-0"
                  >
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <div className={rtlTextClass} {...rtlProps}>
                        <h2 className="text-base font-bold text-[#111C35]">{section.title}</h2>
                        {section.instructions && (
                          <p className="text-xs text-[#4B556B] mt-0.5">{section.instructions}</p>
                        )}
                      </div>
                      {hasMarks && (
                        <span className="font-mono-tabular text-xs font-semibold text-[#111C35]">
                          {section.sectionMarks} marks
                        </span>
                      )}
                    </div>

                    <div className="space-y-4">
                      {section.questions.map((q) => (
                        <div
                          key={q.id}
                          className="rounded-xl border border-[#F0EDE6] bg-[#FDFCFA] p-4 space-y-2.5"
                        >
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex-1 space-y-1">
                              <div className="flex flex-wrap items-center gap-2 text-xs text-[#4B556B]">
                                <span className="font-mono-tabular font-semibold text-[#111C35]">
                                  Q{q.number}
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{q.format}</span>
                                {q.competencyTag && (
                                  <>
                                    <span aria-hidden="true">·</span>
                                    <span>{q.competencyTag}</span>
                                  </>
                                )}
                              </div>

                              {isEditing ? (
                                <textarea
                                  rows={2}
                                  value={q.prompt}
                                  onChange={(e) =>
                                    handleQuestionChange(section.id, q.id, {
                                      prompt: e.target.value,
                                    })
                                  }
                                  className="mt-1 w-full rounded-lg border border-[#E5E2DA] bg-white p-2 text-sm text-[#111C35] focus:border-[#5B4FE9] focus:outline-none"
                                />
                              ) : (
                                <p
                                  className={`text-sm leading-relaxed text-[#111C35] ${rtlTextClass}`}
                                  {...rtlProps}
                                >
                                  {q.prompt}
                                </p>
                              )}
                            </div>

                            <div className="flex items-center gap-2 shrink-0">
                              {isEditing ? (
                                <input
                                  type="number"
                                  min={0}
                                  max={100}
                                  value={q.marks}
                                  onChange={(e) =>
                                    handleQuestionChange(section.id, q.id, {
                                      marks: parseInt(e.target.value, 10) || 0,
                                    })
                                  }
                                  aria-label={`Marks for question ${q.number}`}
                                  className="w-16 rounded-lg border border-[#E5E2DA] bg-white px-2 py-1 text-right font-mono-tabular text-xs"
                                />
                              ) : (
                                hasMarks && (
                                  <span className="font-mono-tabular text-xs font-medium text-[#4B556B]">
                                    [{q.marks}]
                                  </span>
                                )
                              )}

                              {isEditing && (
                                <button
                                  type="button"
                                  onClick={() => handleDeleteQuestion(section.id, q.id)}
                                  aria-label={`Delete question ${q.number}`}
                                  className="min-h-[36px] min-w-[36px] flex items-center justify-center rounded-lg text-rose-700 hover:bg-rose-50"
                                >
                                  <Trash2 className="h-4 w-4" />
                                </button>
                              )}
                            </div>
                          </div>

                          {q.options && q.options.length > 0 && (
                            <div className="grid grid-cols-1 gap-2 sm:grid-cols-2 pt-1">
                              {q.options.map((opt, idx) => {
                                const letter = String.fromCharCode(65 + idx);
                                return isEditing ? (
                                  <input
                                    key={idx}
                                    type="text"
                                    value={opt}
                                    onChange={(e) => {
                                      const nextOpts = [...(q.options || [])];
                                      nextOpts[idx] = e.target.value;
                                      handleQuestionChange(section.id, q.id, { options: nextOpts });
                                    }}
                                    className="rounded-lg border border-[#E5E2DA] bg-white px-2.5 py-1.5 text-xs text-[#111C35]"
                                  />
                                ) : (
                                  <div
                                    key={idx}
                                    className={`rounded-lg border border-[#EAE6DD] bg-white px-3 py-2 text-xs text-[#111C35] ${rtlTextClass}`}
                                    {...rtlProps}
                                  >
                                    <span className="font-mono-tabular font-semibold text-[#5B4FE9] mr-1.5">
                                      {letter}.
                                    </span>
                                    <span>{opt}</span>
                                  </div>
                                );
                              })}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>

                    {isEditing && (
                      <button
                        type="button"
                        onClick={() => handleAddQuestion(section.id)}
                        className="no-print inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-dashed border-[#C7C2B6] px-4 py-2 text-xs font-semibold text-[#111C35] hover:border-[#5B4FE9] hover:text-[#5B4FE9]"
                      >
                        <Plus className="h-4 w-4" aria-hidden="true" />
                        <span>Add Question to {section.title}</span>
                      </button>
                    )}
                  </section>
                ))}
              </div>

              {/* Answer Key & Marking Scheme */}
              {showAnswerKey && hasAnswerKeySection && (
                <section className="border-t border-[#E5E2DA] pt-6 space-y-3">
                  <h2 className="text-base font-bold text-[#111C35]">
                    Answer Key &amp; Marking Scheme
                  </h2>
                  {resource.answerKey.length > 0 && (
                    <div className="divide-y divide-[#F0EDE6] rounded-xl border border-[#E5E2DA] bg-[#FAF9F6]">
                      {resource.answerKey.map((item, idx) => (
                        <div key={idx} className={`px-4 py-3 text-xs space-y-1 ${rtlTextClass}`} {...rtlProps}>
                          <p className="font-semibold text-[#111C35]">
                            Q{item.questionNumber}:{' '}
                            <span className="font-normal">{item.answer}</span>
                          </p>
                          <p className="text-[#4B556B]">Marking note: {item.markingNote}</p>
                        </div>
                      ))}
                    </div>
                  )}
                  {resource.markingSchemeNotes && (
                    <p className="text-xs leading-relaxed text-[#4B556B]">
                      <span className="font-semibold text-[#111C35]">Overall marking scheme: </span>
                      {resource.markingSchemeNotes}
                    </p>
                  )}
                </section>
              )}
            </>
          )}
        </article>

        <InteractiveQuizPanel
          sourceResource={resource}
          defaultTopic={resource.extractedParams.chaptersOrTopics || resource.title}
          defaultSubject={resource.extractedParams.subject}
          defaultGrade={resource.extractedParams.grade}
          defaultLanguage={resource.extractedParams.language}
          onQuizCompleted={onQuizCompleted}
          onOpenMyLearning={onOpenMyLearning}
        />
        </div>

        {/* Right Column: Conversational Revisions & Honest Export Controls */}
        <aside className="no-print lg:col-span-4 space-y-5">
          {/* Conversational Revision Box */}
          <div className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-4">
            <div>
              <h2 className="text-sm font-semibold text-[#111C35]">Revise with Edvanta AI</h2>
              <p className="mt-1 text-xs text-[#4B556B]">
                Ask for changes naturally — adjust length, translate to Urdu, switch format, or add
                questions.
              </p>
            </div>

            <form onSubmit={handleRevisionSubmit} className="space-y-2.5">
              <textarea
                rows={3}
                value={revisionInput}
                onChange={(e) => setRevisionInput(e.target.value)}
                placeholder="e.g., Translate into Urdu, make it shorter, or convert to a table..."
                className="w-full resize-none rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-3 text-sm text-[#111C35] placeholder:text-[#8A94A6] focus:border-[#5B4FE9] focus:outline-none"
              />
              <button
                type="submit"
                disabled={isRevising || !revisionInput.trim()}
                className="flex min-h-[44px] w-full items-center justify-center gap-2 rounded-xl bg-[#5B4FE9] px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4A3ED6] disabled:opacity-50"
              >
                {isRevising ? (
                  <>
                    <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                    <span>Applying revision...</span>
                  </>
                ) : (
                  <>
                    <Send className="h-4 w-4" aria-hidden="true" />
                    <span>Apply Revision</span>
                  </>
                )}
              </button>
            </form>

            {isRevising && (
              <div
                role="status"
                aria-live="polite"
                className="flex items-center gap-2 rounded-xl border border-[#5B4FE9]/20 bg-[#5B4FE9]/5 px-3 py-2 text-xs text-[#111C35]"
              >
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#5B4FE9]" aria-hidden="true" />
                <span>Revising resource (preserving current draft until complete)...</span>
              </div>
            )}

            {reviseError && (
              <div
                role="alert"
                className="space-y-2 rounded-xl border border-rose-200 bg-rose-50 p-3 text-xs text-rose-900"
              >
                <div className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
                  <span>{reviseError.message}</span>
                </div>
                {reviseError.retryable && (
                  <button
                    type="button"
                    disabled={isRevising}
                    onClick={onRetryRevise}
                    className="inline-flex min-h-[36px] items-center gap-1.5 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-900 hover:bg-rose-100 disabled:opacity-50"
                  >
                    <RefreshCw className="h-3 w-3" aria-hidden="true" />
                    <span>Retry Revision</span>
                  </button>
                )}
              </div>
            )}

            <div className="space-y-1.5 pt-1">
              <p className="text-xs font-medium text-[#4B556B]">One-tap revisions</p>
              <div className="flex flex-wrap gap-1.5">
                {quickRevisions.map((rev) => (
                  <button
                    key={rev}
                    type="button"
                    disabled={isRevising}
                    onClick={() => onRevise(rev)}
                    className="min-h-[36px] rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1.5 text-xs font-medium text-[#111C35] transition-colors hover:border-[#5B4FE9] hover:text-[#5B4FE9] disabled:opacity-50"
                  >
                    {rev}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Export Controls */}
          <div className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-3">
            <div>
              <h2 className="text-sm font-semibold text-[#111C35]">Export options</h2>
              <p className="mt-0.5 text-xs text-[#4B556B]">
                Download formatted documents or copy text for classroom distribution.
              </p>
            </div>

            <div className="space-y-2">
              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={handleDownloadPdf}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[#5B4FE9]/30 bg-[#5B4FE9]/5 px-3.5 py-2.5 text-left transition-colors hover:bg-[#5B4FE9]/10 disabled:opacity-60"
              >
                <div className="flex items-center gap-2.5">
                  {exportingFormat === 'pdf' ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#5B4FE9]" aria-hidden="true" />
                  ) : (
                    <FileDown className="h-4 w-4 text-[#5B4FE9]" aria-hidden="true" />
                  )}
                  <div>
                    <p className="text-xs font-semibold text-[#111C35]">
                      {PDF_DOWNLOAD_CAPABILITY.label}
                    </p>
                    <p className="text-[11px] text-[#4B556B]">{PDF_DOWNLOAD_CAPABILITY.note}</p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                disabled={exportingFormat !== null}
                onClick={handleDownloadDocx}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2.5 text-left transition-colors hover:bg-[#F3F1EC] disabled:opacity-60"
              >
                <div className="flex items-center gap-2.5">
                  {exportingFormat === 'docx' ? (
                    <Loader2 className="h-4 w-4 animate-spin text-[#2563EB]" aria-hidden="true" />
                  ) : (
                    <FileText className="h-4 w-4 text-[#2563EB]" aria-hidden="true" />
                  )}
                  <div>
                    <p className="text-xs font-semibold text-[#111C35]">
                      {DOCX_EXPORT_CAPABILITY.label}
                    </p>
                    <p className="text-[11px] text-[#4B556B]">{DOCX_EXPORT_CAPABILITY.note}</p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={handleDownloadMarkdown}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2.5 text-left transition-colors hover:bg-[#F3F1EC]"
              >
                <div className="flex items-center gap-2.5">
                  <Download className="h-4 w-4 text-[#111C35]" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold text-[#111C35]">
                      {MARKDOWN_EXPORT_CAPABILITY.label}
                    </p>
                    <p className="text-[11px] text-[#4B556B]">{MARKDOWN_EXPORT_CAPABILITY.note}</p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={handleCopyAllText}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2.5 text-left transition-colors hover:bg-[#F3F1EC]"
              >
                <div className="flex items-center gap-2.5">
                  <Copy className="h-4 w-4 text-[#4B556B]" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold text-[#111C35]">Copy Full Text</p>
                    <p className="text-[11px] text-[#4B556B]">Paste into Google Docs or WhatsApp.</p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={handlePrintPdf}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2.5 text-left transition-colors hover:bg-[#F3F1EC]"
              >
                <div className="flex items-center gap-2.5">
                  <Printer className="h-4 w-4 text-[#4B556B]" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold text-[#111C35]">
                      {PDF_PRINT_CAPABILITY.label}
                    </p>
                    <p className="text-[11px] text-[#4B556B]">{PDF_PRINT_CAPABILITY.note}</p>
                  </div>
                </div>
              </button>

              <button
                type="button"
                onClick={() => setIsShareModalOpen(true)}
                className="flex min-h-[44px] w-full items-center justify-between rounded-xl border border-[#5B4FE9]/30 bg-[#5B4FE9]/5 px-3.5 py-2.5 text-left transition-colors hover:bg-[#5B4FE9]/10"
              >
                <div className="flex items-center gap-2.5">
                  <Share2 className="h-4 w-4 text-[#5B4FE9]" aria-hidden="true" />
                  <div>
                    <p className="text-xs font-semibold text-[#111C35]">Share Genius Card</p>
                    <p className="text-[11px] text-[#4B556B]">
                      Export PNG card, WhatsApp, or public challenge link.
                    </p>
                  </div>
                </div>
              </button>
            </div>

            {exportNotice && (
              <p className="text-xs font-medium text-[#5B4FE9] leading-relaxed" role="status">
                {exportNotice}
              </p>
            )}
          </div>
        </aside>
      </div>

      <GeniusCardModal
        isOpen={isShareModalOpen}
        initialDraft={buildGeniusCardDraftFromResource(resource)}
        onClose={() => setIsShareModalOpen(false)}
        onOpenChallenge={(token) => onOpenChallenge?.(token)}
      />
    </div>
  );
};

interface ProseBlocksRendererProps {
  blocks: ContentBlock[];
  isEditing: boolean;
  isUrduPrimary: boolean;
  copiedKey: string | null;
  onCopy: (text: string, key: string) => void;
  onBlockChange: (idx: number, patch: Partial<ContentBlock>) => void;
}

const ProseBlocksRenderer: React.FC<ProseBlocksRendererProps> = ({
  blocks,
  isEditing,
  isUrduPrimary,
  copiedKey,
  onCopy,
  onBlockChange,
}) => {
  const rtlProps = isUrduPrimary ? { dir: 'rtl' as const } : { dir: 'ltr' as const };
  const rtlClass = isUrduPrimary ? 'font-urdu text-right' : '';

  return (
    <div className={`space-y-4 text-sm leading-relaxed text-[#111C35] ${rtlClass}`} {...rtlProps}>
      {blocks.map((block, idx) => {
        if (block.type === 'code_block') {
          return (
            <div key={idx} className="space-y-1.5" dir="ltr">
              {block.heading && (
                <h2 className="text-sm font-bold text-[#111C35]">{block.heading}</h2>
              )}
              <div className="rounded-xl border border-[#1E293B] bg-[#111C35] p-4 text-slate-100">
                <div className="mb-2 flex items-center justify-between text-[11px] text-slate-300">
                  <span className="font-mono-tabular uppercase">
                    {block.language || 'code'}
                  </span>
                  <button
                    type="button"
                    onClick={() => onCopy(block.text || '', `code-${idx}`)}
                    className="inline-flex items-center gap-1 text-xs text-slate-200 hover:text-white"
                  >
                    <Copy className="h-3 w-3" aria-hidden="true" />
                    <span>{copiedKey === `code-${idx}` ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                {isEditing ? (
                  <textarea
                    rows={6}
                    value={block.text || ''}
                    onChange={(e) => onBlockChange(idx, { text: e.target.value })}
                    className="w-full rounded bg-[#1E293B] p-2 font-mono-tabular text-xs text-slate-100 focus:outline-none"
                  />
                ) : (
                  <pre className="overflow-x-auto font-mono-tabular text-xs leading-relaxed">
                    <code>{block.text}</code>
                  </pre>
                )}
              </div>
            </div>
          );
        }

        if (block.type === 'dialogue_turn') {
          return (
            <div
              key={idx}
              className="rounded-xl border border-[#F0EDE6] bg-[#FDFCFA] px-4 py-3 space-y-1"
            >
              {block.speaker && (
                <p className="text-xs font-semibold text-[#5B4FE9]">{block.speaker}</p>
              )}
              {isEditing ? (
                <textarea
                  rows={2}
                  value={block.text || ''}
                  onChange={(e) => onBlockChange(idx, { text: e.target.value })}
                  className="w-full rounded border border-[#E5E2DA] bg-white p-2 text-sm"
                />
              ) : (
                <p>{block.text}</p>
              )}
            </div>
          );
        }

        if (block.type === 'callout') {
          return (
            <div
              key={idx}
              className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-1"
            >
              {block.heading && (
                <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5B4FE9]">
                  {block.heading}
                </h2>
              )}
              {isEditing ? (
                <textarea
                  rows={2}
                  value={block.text || ''}
                  onChange={(e) => onBlockChange(idx, { text: e.target.value })}
                  className="w-full rounded border border-[#E5E2DA] bg-white p-2 text-sm"
                />
              ) : (
                <p className="text-sm text-[#111C35]">{block.text}</p>
              )}
            </div>
          );
        }

        if (block.type === 'bullet_list' && block.items?.length) {
          return (
            <div key={idx} className="space-y-1.5">
              {block.heading && (
                <h2 className="text-base font-bold text-[#111C35]">{block.heading}</h2>
              )}
              <ul className="list-disc pl-5 space-y-1.5">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>
                    {isEditing ? (
                      <input
                        type="text"
                        value={item}
                        onChange={(e) => {
                          const nextItems = [...(block.items || [])];
                          nextItems[itemIdx] = e.target.value;
                          onBlockChange(idx, { items: nextItems });
                        }}
                        className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-sm"
                      />
                    ) : (
                      item
                    )}
                  </li>
                ))}
              </ul>
            </div>
          );
        }

        if (block.type === 'numbered_list' && block.items?.length) {
          return (
            <div key={idx} className="space-y-1.5">
              {block.heading && (
                <h2 className="text-base font-bold text-[#111C35]">{block.heading}</h2>
              )}
              <ol className="list-decimal pl-5 space-y-1.5">
                {block.items.map((item, itemIdx) => (
                  <li key={itemIdx}>
                    {isEditing ? (
                      <input
                        type="text"
                        value={item}
                        onChange={(e) => {
                          const nextItems = [...(block.items || [])];
                          nextItems[itemIdx] = e.target.value;
                          onBlockChange(idx, { items: nextItems });
                        }}
                        className="w-full rounded border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 py-1 text-sm"
                      />
                    ) : (
                      item
                    )}
                  </li>
                ))}
              </ol>
            </div>
          );
        }

        // Heading or Paragraph
        return (
          <div key={idx} className="space-y-1.5">
            {block.heading && (
              <h2 className="text-base font-bold text-[#111C35] pt-1">{block.heading}</h2>
            )}
            {block.text &&
              (isEditing ? (
                <textarea
                  rows={3}
                  value={block.text}
                  onChange={(e) => onBlockChange(idx, { text: e.target.value })}
                  className="w-full rounded-lg border border-[#E5E2DA] bg-[#FAF9F6] p-2.5 text-sm leading-relaxed"
                />
              ) : (
                <p className="whitespace-pre-line leading-relaxed">{block.text}</p>
              ))}
          </div>
        );
      })}
    </div>
  );
};

const SubjectTemplateRenderer: React.FC<{
  template: SubjectTemplateBlock;
  isUrduPrimary: boolean;
  copiedKey: string | null;
  onCopy: (text: string, key: string) => void;
}> = ({ template, isUrduPrimary, copiedKey, onCopy }) => {
  const [showCheckAnswer, setShowCheckAnswer] = useState(false);
  const rtlProps = isUrduPrimary ? { dir: 'rtl' as const } : { dir: 'ltr' as const };
  const rtlClass = isUrduPrimary ? 'font-urdu text-right' : '';

  return (
    <section
      className={`space-y-4 border-t border-[#F0EDE6] pt-5 text-sm text-[#111C35] ${rtlClass}`}
      {...rtlProps}
    >
      <div className="flex items-center justify-between gap-2">
        <h2 className="text-xs font-semibold uppercase tracking-wider text-[#5B4FE9]">
          Subject Breakdown · {template.domain.replace(/_/g, ' ')}
        </h2>
      </div>

      {template.keyFormulaOrRule && (
        <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-1">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
            {template.domain === 'chemistry'
              ? 'Core Reaction / Rule'
              : template.domain === 'computer_science'
              ? 'Core Principle / Complexity'
              : 'Key Formula / Law'}
          </p>
          <p className="font-mono-tabular font-semibold text-[#111C35]">
            {template.keyFormulaOrRule}
          </p>
          {template.unitsAndConditions && (
            <p className="pt-1 text-xs leading-relaxed text-[#4B556B]">
              <span className="font-semibold text-[#111C35]">Units &amp; Conditions: </span>
              {template.unitsAndConditions}
            </p>
          )}
        </div>
      )}

      {!template.keyFormulaOrRule && template.unitsAndConditions && (
        <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 text-xs leading-relaxed text-[#4B556B]">
          <span className="font-semibold text-[#111C35]">Conditions &amp; Safety: </span>
          {template.unitsAndConditions}
        </div>
      )}

      {template.stagesOrMechanism && template.stagesOrMechanism.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
            Key Stages &amp; Mechanism
          </h3>
          <ol className="list-decimal pl-5 space-y-1.5 leading-relaxed">
            {template.stagesOrMechanism.map((stage, idx) => (
              <li key={idx}>{stage}</li>
            ))}
          </ol>
        </div>
      )}

      {template.chronologyOrCauses && template.chronologyOrCauses.length > 0 && (
        <div className="space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
            Key Causes, Chronology &amp; Factors
          </h3>
          <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
            {template.chronologyOrCauses.map((entry, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-[#F0EDE6] bg-[#FDFCFA] p-3.5 space-y-1"
              >
                <p className="text-xs font-bold text-[#5B4FE9]">{entry.label}</p>
                <p className="text-xs leading-relaxed text-[#111C35]">{entry.detail}</p>
              </div>
            ))}
          </div>
        </div>
      )}

      {template.pseudocodeOrCode && (
        <div className="space-y-2" dir="ltr">
          <div className="rounded-xl border border-[#1E293B] bg-[#111C35] p-4 text-slate-100">
            <div className="mb-2 flex items-center justify-between text-[11px] text-slate-300">
              <span className="font-mono-tabular uppercase">
                {template.pseudocodeOrCode.language}
              </span>
              <button
                type="button"
                onClick={() => onCopy(template.pseudocodeOrCode!.code, 'subj-code')}
                className="inline-flex items-center gap-1 text-xs text-slate-200 hover:text-white"
              >
                <Copy className="h-3 w-3" aria-hidden="true" />
                <span>{copiedKey === 'subj-code' ? 'Copied' : 'Copy'}</span>
              </button>
            </div>
            <pre className="overflow-x-auto font-mono-tabular text-xs leading-relaxed">
              <code>{template.pseudocodeOrCode.code}</code>
            </pre>
            {template.pseudocodeOrCode.expectedOutput && (
              <div className="mt-3 border-t border-slate-700 pt-2.5 text-xs text-emerald-300 font-mono-tabular">
                <span className="font-semibold text-slate-300">Expected Output: </span>
                {template.pseudocodeOrCode.expectedOutput}
              </div>
            )}
          </div>
        </div>
      )}

      {template.workedExample && (
        <div className="rounded-xl border border-[#E5E2DA] bg-[#FDFCFA] p-4 space-y-2">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#2563EB]">
            Worked Example
          </h3>
          <p className="text-sm font-medium text-[#111C35]">{template.workedExample.problem}</p>
          {template.workedExample.steps.length > 0 && (
            <ol className="list-decimal pl-5 space-y-1 text-xs leading-relaxed text-[#4B556B]">
              {template.workedExample.steps.map((s, idx) => (
                <li key={idx}>{s}</li>
              ))}
            </ol>
          )}
          <p className="pt-1 font-mono-tabular text-xs font-bold text-[#111C35]">
            Result: {template.workedExample.result}
          </p>
        </div>
      )}

      {template.realWorldApplication && (
        <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 space-y-1">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-[#4B556B]">
            Real-World Application
          </h3>
          <p className="text-xs leading-relaxed text-[#111C35]">{template.realWorldApplication}</p>
        </div>
      )}

      {template.commonMistakes && template.commonMistakes.length > 0 && (
        <div className="rounded-xl border border-amber-200 bg-amber-50/60 p-4 space-y-1.5">
          <h3 className="text-xs font-semibold uppercase tracking-wider text-amber-900">
            Common Mistakes to Avoid
          </h3>
          <ul className="list-disc pl-5 space-y-1 text-xs text-amber-950">
            {template.commonMistakes.map((m, idx) => (
              <li key={idx}>{m}</li>
            ))}
          </ul>
        </div>
      )}

      {template.conceptCheck && (
        <div className="rounded-xl border border-[#5B4FE9]/25 bg-[#5B4FE9]/5 p-4 space-y-2">
          <p className="text-xs font-semibold uppercase tracking-wider text-[#5B4FE9]">
            Quick Knowledge Check
          </p>
          <p className="text-sm font-medium text-[#111C35]">{template.conceptCheck.question}</p>
          <button
            type="button"
            onClick={() => setShowCheckAnswer((v) => !v)}
            className="no-print inline-flex min-h-[38px] items-center gap-1.5 rounded-lg bg-[#5B4FE9] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#4A3ED6]"
          >
            <Eye className="h-3.5 w-3.5" aria-hidden="true" />
            <span>{showCheckAnswer ? 'Hide Answer' : 'Check Answer'}</span>
          </button>
          {showCheckAnswer && (
            <p className="rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-xs text-emerald-950">
              {template.conceptCheck.answer}
            </p>
          )}
        </div>
      )}
    </section>
  );
};
