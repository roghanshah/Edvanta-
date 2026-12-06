import React, { useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BookOpen,
  Camera,
  CheckCircle2,
  FileText,
  GraduationCap,
  ImagePlus,
  Loader2,
  MessageSquare,
  Mic,
  MicOff,
  Paperclip,
  RefreshCw,
  Send,
  X,
} from 'lucide-react';
import { useSpeechRecognition } from '../hooks/useSpeechRecognition';
import {
  compressImageFile,
  formatBytes,
  MAX_IMAGE_ATTACHMENTS,
} from '../utils/imageCompression';
import type {
  AcademicResource,
  ExplanationDepth,
  GenerateResponse,
  GenerationErrorState,
  ImageAttachment,
  KnowledgeSource,
  ScreenId,
  SystemHealth,
  TeacherPreferences,
} from '../types/edvanta';

interface WorkspaceScreenProps {
  preferences: TeacherPreferences;
  explanationDepth: ExplanationDepth;
  onChangeDepth: (depth: ExplanationDepth) => void;
  selectedSource: KnowledgeSource | null;
  sources: KnowledgeSource[];
  onSelectSource: (source: KnowledgeSource | null) => void;
  imageAttachments: ImageAttachment[];
  onChangeImages: React.Dispatch<React.SetStateAction<ImageAttachment[]>>;
  onNavigate: (screen: ScreenId) => void;
  onGenerate: (prompt: string, allowGeneralDraft?: boolean) => Promise<void>;
  onRetryGenerate: () => Promise<void>;
  isGenerating: boolean;
  errorState: GenerationErrorState | null;
  lastResponse: GenerateResponse | null;
  sessionResources: AcademicResource[];
  onOpenResource: (resource: AcademicResource) => void;
  systemHealth: SystemHealth | null;
}

const DEPTH_OPTIONS: Array<{ id: ExplanationDepth; label: string }> = [
  { id: 'school', label: 'School' },
  { id: 'exam', label: 'Exam Prep' },
  { id: 'university', label: 'University' },
];

const SUGGESTED_TASKS = [
  {
    title: 'How Electric Motors Work',
    prompt: 'Explain the working of an electric motor using a diagram.',
    meta: 'Visual Simulation · Physics',
  },
  {
    title: 'Photosynthesis Interactive Model',
    prompt: 'Explain photosynthesis using a labeled model.',
    meta: 'Interactive Model · Biology',
  },
  {
    title: 'Solve Quadratic Equation',
    prompt: 'Solve 2x² - 7x + 3 = 0 step by step and verify the roots.',
    meta: 'Verified Solver · Mathematics',
  },
  {
    title: 'Quadratic Graph Plotter',
    prompt: 'Graph y = x².',
    meta: 'Math Plot · Algebra',
  },
  {
    title: 'Grade 5 Mathematics Worksheet',
    prompt:
      'Prepare a Grade 5 Mathematics worksheet from chapters 1–6, medium difficulty, 30 marks, with MCQs, short questions and word problems.',
    meta: 'Teacher Worksheet · 30 Marks',
  },
  {
    title: 'Grade 9 Physics Lesson Plan',
    prompt:
      'Create a 45-minute lesson plan for Grade 9 Physics on Kinematics (speed, velocity, and distance-time graphs) with learning objectives, a classroom activity, and a 5-mark exit check.',
    meta: 'Lesson Plan · 45 Mins',
  },
];

const GENERATION_STAGES = [
  'Analyzing your prompt and academic parameters...',
  'Generating structured resource with Edvanta AI...',
  'Still working — automatically retrying or using fallback if busy...',
];

function getTimeGreeting(): string {
  const hour = new Date().getHours();
  if (hour < 12) return 'Good morning';
  if (hour < 17) return 'Good afternoon';
  return 'Good evening';
}

export const WorkspaceScreen: React.FC<WorkspaceScreenProps> = ({
  preferences,
  explanationDepth,
  onChangeDepth,
  selectedSource,
  sources,
  onSelectSource,
  imageAttachments,
  onChangeImages,
  onNavigate,
  onGenerate,
  onRetryGenerate,
  isGenerating,
  errorState,
  lastResponse,
  sessionResources,
  onOpenResource,
  systemHealth,
}) => {
  const [prompt, setPrompt] = useState('');
  const [clarificationReply, setClarificationReply] = useState('');
  const [isSourcePickerOpen, setIsSourcePickerOpen] = useState(false);
  const [progressStage, setProgressStage] = useState(0);
  const [isCompressingImages, setIsCompressingImages] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);
  const [isDraggingImages, setIsDraggingImages] = useState(false);

  const uploadInputRef = useRef<HTMLInputElement | null>(null);
  const cameraInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!isGenerating) {
      setProgressStage(0);
      return;
    }
    const t1 = setTimeout(() => setProgressStage(1), 900);
    const t2 = setTimeout(() => setProgressStage(2), 3500);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [isGenerating]);

  const handleTranscript = (spoken: string) => {
    setPrompt((prev) => (prev.trim() ? `${prev.trim()} ${spoken}` : spoken));
  };

  const speech = useSpeechRecognition(handleTranscript);

  const greetingName =
    preferences.consentRemember && preferences.displayName.trim()
      ? preferences.displayName.trim()
      : preferences.learningMode === 'learner'
      ? 'Learner'
      : 'Educator';

  const handleFilesSelected = async (fileList: FileList | File[]) => {
    const incoming = Array.from(fileList);
    if (incoming.length === 0) return;

    const remainingSlots = MAX_IMAGE_ATTACHMENTS - imageAttachments.length;
    if (remainingSlots <= 0) {
      setImageError(
        `Maximum of ${MAX_IMAGE_ATTACHMENTS} photos allowed per question. Remove one to add another.`
      );
      return;
    }

    setImageError(null);
    setIsCompressingImages(true);

    const filesToProcess = incoming.slice(0, remainingSlots);
    const skippedCount = incoming.length - filesToProcess.length;
    const settled = await Promise.allSettled(filesToProcess.map((file) => compressImageFile(file)));
    const processed: ImageAttachment[] = [];
    const errors: string[] = [];

    settled.forEach((result, idx) => {
      if (result.status === 'fulfilled') {
        processed.push(result.value);
      } else {
        const err = result.reason;
        errors.push(
          err instanceof Error
            ? err.message
            : `Could not attach "${filesToProcess[idx]?.name || 'photo'}".`
        );
      }
    });

    if (processed.length > 0) {
      onChangeImages((prev) => [...prev, ...processed].slice(0, MAX_IMAGE_ATTACHMENTS));
    }

    if (skippedCount > 0) {
      errors.push(
        `Only ${MAX_IMAGE_ATTACHMENTS} photos can be attached at once (${skippedCount} extra ignored).`
      );
    }

    if (errors.length > 0) {
      setImageError(errors.join(' '));
    }
    setIsCompressingImages(false);
  };

  const handlePaste = (e: React.ClipboardEvent<HTMLTextAreaElement>) => {
    const items = e.clipboardData?.items;
    if (!items) return;
    const imageFiles: File[] = [];
    for (let i = 0; i < items.length; i += 1) {
      const item = items[i];
      if (item.kind === 'file' && item.type.startsWith('image/')) {
        const file = item.getAsFile();
        if (file) imageFiles.push(file);
      }
    }
    if (imageFiles.length > 0) {
      e.preventDefault();
      void handleFilesSelected(imageFiles);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLFormElement>) => {
    e.preventDefault();
    setIsDraggingImages(false);
    if (isGenerating) return;
    if (e.dataTransfer?.files && e.dataTransfer.files.length > 0) {
      void handleFilesSelected(e.dataTransfer.files);
    }
  };

  const handleRemoveImage = (id: string) => {
    setImageError(null);
    onChangeImages((prev) => prev.filter((img) => img.id !== id));
  };

  const canSubmit = Boolean(prompt.trim() || imageAttachments.length > 0);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit || isGenerating || isCompressingImages) return;
    await onGenerate(prompt, false);
  };

  const handleClarificationSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!clarificationReply.trim() || isGenerating) return;
    const combined = `${prompt.trim()}\nAdditional clarification: ${clarificationReply.trim()}`;
    setPrompt(combined);
    setClarificationReply('');
    await onGenerate(combined, false);
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-24 sm:px-6 md:py-10 md:pb-12">
      {/* Main 2-column responsive layout on desktop, single thumb-friendly column on mobile */}
      <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:items-start">
        {/* Left / Primary Column: Edvanta Genius Conversational Workspace */}
        <div className="lg:col-span-8 space-y-6">
          {/* Welcoming Greeting & Edvanta Genius Identity */}
          <section className="space-y-2">
            <p className="text-xs font-medium tracking-wide text-[#5B4FE9]">
              Edvanta Genius · Understand Anything. Visualize Everything.
            </p>
            <h1 className="text-2xl font-bold tracking-tight text-[#111C35] sm:text-3xl text-balance">
              {getTimeGreeting()}, {greetingName}. What would you like to learn or create?
            </h1>
            <p className="text-sm leading-relaxed text-[#4B556B] max-w-2xl">
              Ask any concept, solve math step by step, explore interactive diagrams, or generate
              worksheets and lesson plans in plain language.
            </p>
          </section>

          {/* Server Gemini configuration notice when not configured */}
          {systemHealth && !systemHealth.geminiConfigured && (
            <div
              role="status"
              className="rounded-2xl border border-amber-200 bg-amber-50/80 p-4 text-sm text-amber-950"
            >
              <p className="font-semibold">Gemini AI requires a server API key</p>
              <p className="mt-1 text-xs leading-relaxed text-amber-900">
                <code>GEMINI_API_KEY</code> is not configured on the server yet. Requests will
                return a clear configuration notice instead of simulated AI outputs. Add your key in{' '}
                <strong>Settings &gt; Secrets</strong> to generate live academic resources.
              </p>
            </div>
          )}

          {/* Dominant Focal Anchor: Conversational + Multimodal Prompt Composer */}
          <form
            onSubmit={handleSubmit}
            onDragOver={(e) => {
              e.preventDefault();
              if (!isGenerating) setIsDraggingImages(true);
            }}
            onDragLeave={() => setIsDraggingImages(false)}
            onDrop={handleDrop}
            className={`rounded-2xl border bg-white p-4 sm:p-5 shadow-xs transition-colors focus-within:border-[#5B4FE9] ${
              isDraggingImages ? 'border-[#5B4FE9] bg-[#5B4FE9]/5' : 'border-[#E5E2DA]'
            }`}
          >
            <input
              ref={uploadInputRef}
              type="file"
              accept="image/*"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />
            <input
              ref={cameraInputRef}
              type="file"
              accept="image/*"
              capture="environment"
              className="hidden"
              onChange={(e) => {
                if (e.target.files) void handleFilesSelected(e.target.files);
                e.target.value = '';
              }}
            />

            <label htmlFor="edvanta-prompt" className="sr-only">
              What would you like to create or analyze?
            </label>
            {(() => {
              const isRtlPrompt =
                /[\u0600-\u06FF]/.test(prompt) ||
                (!prompt.trim() && preferences.preferredLanguage === 'Urdu');
              return (
                <textarea
                  id="edvanta-prompt"
                  rows={4}
                  dir={isRtlPrompt ? 'rtl' : 'ltr'}
                  value={prompt}
                  onChange={(e) => setPrompt(e.target.value)}
                  onPaste={handlePaste}
                  disabled={isGenerating}
                  placeholder={
                    imageAttachments.length > 0
                      ? 'Optional: ask a specific question about your uploaded photo (or tap Analyze Photo directly)...'
                      : preferences.preferredLanguage === 'Urdu'
                      ? 'اپنا سوال اردو یا انگریزی میں لکھیں، تصویر اپ لوڈ کریں، یا ورک شیٹ بنائیں...'
                      : 'Ask any question, paste/upload a textbook or handwritten problem photo, or request a worksheet...'
                  }
                  className={`w-full resize-none bg-transparent text-base leading-relaxed text-[#111C35] placeholder:text-[#8A94A6] focus:outline-none disabled:opacity-75 ${
                    isRtlPrompt ? 'font-urdu text-right' : ''
                  }`}
                />
              );
            })()}

            {/* Attached Photo Thumbnail Preview Tray */}
            {(imageAttachments.length > 0 || isCompressingImages) && (
              <div className="mt-3 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-[#111C35]">
                    {isCompressingImages
                      ? 'Optimizing photo for analysis...'
                      : `Attached photos (${imageAttachments.length}/${MAX_IMAGE_ATTACHMENTS})`}
                  </span>
                  {imageAttachments.length > 0 && !isGenerating && (
                    <button
                      type="button"
                      onClick={() => {
                        setImageError(null);
                        onChangeImages([]);
                      }}
                      className="text-xs font-medium text-[#4B556B] hover:text-rose-700"
                    >
                      Clear all
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap gap-2.5">
                  {imageAttachments.map((img) => (
                    <div
                      key={img.id}
                      className="relative flex items-center gap-2.5 rounded-xl border border-[#E5E2DA] bg-white p-1.5 pr-2.5"
                    >
                      <img
                        src={img.previewUrl}
                        alt={img.name}
                        className="h-14 w-14 rounded-lg object-cover border border-[#F0EDE6] shrink-0"
                      />
                      <div className="min-w-0 max-w-[140px]">
                        <p className="truncate text-xs font-medium text-[#111C35]">{img.name}</p>
                        <p className="font-mono-tabular text-[11px] text-[#4B556B]">
                          {img.width}×{img.height} · {formatBytes(img.sizeBytes)}
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={isGenerating}
                        onClick={() => handleRemoveImage(img.id)}
                        aria-label={`Remove ${img.name}`}
                        className="inline-flex min-h-[32px] min-w-[32px] items-center justify-center rounded-lg text-[#4B556B] hover:bg-[#F3F1EC] hover:text-[#111C35] disabled:opacity-50"
                      >
                        <X className="h-3.5 w-3.5" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {imageError && (
              <div
                role="alert"
                className="mt-2.5 flex items-start justify-between gap-2 rounded-xl border border-amber-200 bg-amber-50/80 px-3 py-2 text-xs text-amber-950"
              >
                <span>{imageError}</span>
                <button
                  type="button"
                  onClick={() => setImageError(null)}
                  aria-label="Dismiss photo notice"
                  className="shrink-0 text-amber-900 hover:text-amber-950"
                >
                  <X className="h-3.5 w-3.5" />
                </button>
              </div>
            )}

            {/* Explanation Depth Selector, Photo/Camera Upload & Attached Knowledge Source Strip */}
            <div className="mt-3 flex flex-wrap items-center justify-between gap-2 border-t border-[#F0EDE6] pt-3">
              <div className="flex flex-wrap items-center gap-2">
                <div
                  role="group"
                  aria-label="Explanation depth"
                  className="inline-flex rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-0.5"
                >
                  {DEPTH_OPTIONS.map((opt) => {
                    const active = explanationDepth === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        disabled={isGenerating}
                        onClick={() => onChangeDepth(opt.id)}
                        className={`min-h-[38px] rounded-lg px-2.5 py-1 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors disabled:opacity-60 ${
                          active
                            ? 'bg-[#111C35] text-white'
                            : 'text-[#4B556B] hover:text-[#111C35]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>

                <button
                  type="button"
                  disabled={isGenerating || isCompressingImages}
                  onClick={() => uploadInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#111C35] transition-colors hover:bg-[#F3F1EC] disabled:opacity-60 whitespace-nowrap shrink-0"
                  title="Upload textbook page, handwritten notes, or problem photo"
                >
                  <ImagePlus className="h-4 w-4 text-[#5B4FE9]" aria-hidden="true" />
                  <span>Photo</span>
                </button>

                <button
                  type="button"
                  disabled={isGenerating || isCompressingImages}
                  onClick={() => cameraInputRef.current?.click()}
                  className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#111C35] transition-colors hover:bg-[#F3F1EC] disabled:opacity-60 whitespace-nowrap shrink-0"
                  title="Take a photo with your device camera"
                >
                  <Camera className="h-4 w-4 text-[#5B4FE9]" aria-hidden="true" />
                  <span>Camera</span>
                </button>

                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => setIsSourcePickerOpen(true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-medium text-[#111C35] transition-colors hover:bg-[#F3F1EC] disabled:opacity-60"
                >
                  <Paperclip className="h-3.5 w-3.5 text-[#5B4FE9]" aria-hidden="true" />
                  <span className="truncate max-w-[160px] sm:max-w-[210px]">
                    {selectedSource
                      ? `${selectedSource.textbookTitle} (${selectedSource.verificationStatus})`
                      : 'Attach Source'}
                  </span>
                </button>

                {selectedSource && (
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() => onSelectSource(null)}
                    aria-label="Remove attached knowledge source"
                    className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#4B556B] hover:bg-[#F3F1EC] hover:text-[#111C35] disabled:opacity-60"
                  >
                    <X className="h-4 w-4" />
                  </button>
                )}
              </div>

              {/* Voice Input & Submit Controls */}
              <div className="flex items-center gap-2 ml-auto">
                <div className="flex items-center rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-0.5">
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={() =>
                      speech.setLanguage(speech.language === 'en-PK' ? 'ur-PK' : 'en-PK')
                    }
                    className="min-h-[44px] px-2.5 text-xs font-medium text-[#4B556B] hover:text-[#111C35] disabled:opacity-60"
                    title="Switch voice recognition language"
                  >
                    {speech.language === 'en-PK' ? 'EN' : 'UR'}
                  </button>
                  <button
                    type="button"
                    disabled={isGenerating}
                    onClick={speech.toggleListening}
                    aria-label={
                      speech.isListening ? 'Stop voice dictation' : 'Start voice dictation'
                    }
                    className={`inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-lg transition-colors disabled:opacity-60 ${
                      !speech.isSupported
                        ? 'text-[#8A94A6] hover:bg-[#ECEAE3]'
                        : speech.isListening
                        ? 'bg-rose-600 text-white'
                        : 'text-[#111C35] hover:bg-[#ECEAE3]'
                    }`}
                  >
                    {speech.isSupported ? (
                      <Mic className="h-4 w-4" />
                    ) : (
                      <MicOff className="h-4 w-4" />
                    )}
                  </button>
                </div>

                <button
                  type="submit"
                  disabled={isGenerating || isCompressingImages || !canSubmit}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#5B4FE9] px-5 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-[#4A3ED6] disabled:cursor-not-allowed disabled:opacity-50 whitespace-nowrap shrink-0"
                >
                  {isGenerating ? (
                    <>
                      <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                      <span>{imageAttachments.length > 0 ? 'Analyzing...' : 'Creating...'}</span>
                    </>
                  ) : (
                    <>
                      <Send className="h-4 w-4" aria-hidden="true" />
                      <span>
                        {!prompt.trim() && imageAttachments.length > 0
                          ? 'Analyze Photo'
                          : 'Ask / Create'}
                      </span>
                    </>
                  )}
                </button>
              </div>
            </div>

            {/* Generation Progress Indicator */}
            {isGenerating && (
              <div
                role="status"
                aria-live="polite"
                className="mt-3 flex items-center gap-2.5 rounded-xl border border-[#5B4FE9]/20 bg-[#5B4FE9]/5 px-3.5 py-2.5 text-xs text-[#111C35]"
              >
                <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-[#5B4FE9]" aria-hidden="true" />
                <span>{GENERATION_STAGES[progressStage]}</span>
              </div>
            )}

            {/* Honest Voice Recognition State */}
            {(speech.isListening || speech.statusMessage) && (
              <div className="mt-2.5 text-xs text-[#4B556B]">
                {speech.isListening ? (
                  <span className="font-medium text-[#5B4FE9]">
                    Listening ({speech.language === 'en-PK' ? 'English' : 'Urdu'}) — speak your
                    instruction clearly...
                  </span>
                ) : (
                  <span>{speech.statusMessage}</span>
                )}
              </div>
            )}
          </form>

          {/* Friendly Error Banner with Retry Button */}
          {errorState && (
            <div
              role="alert"
              className="flex flex-col gap-3 rounded-2xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-950 sm:flex-row sm:items-center sm:justify-between"
            >
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-rose-700" aria-hidden="true" />
                <div>
                  <p className="font-semibold">Unable to generate resource</p>
                  <p className="mt-1 text-xs leading-relaxed text-rose-900">{errorState.message}</p>
                </div>
              </div>

              {errorState.retryable && (
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={onRetryGenerate}
                  className="inline-flex min-h-[44px] shrink-0 items-center justify-center gap-1.5 rounded-xl border border-rose-300 bg-white px-4 py-2 text-xs font-semibold text-rose-900 hover:bg-rose-100 disabled:opacity-50"
                >
                  <RefreshCw className="h-3.5 w-3.5" aria-hidden="true" />
                  <span>Retry</span>
                </button>
              )}
            </div>
          )}

          {/* Grounding Gate: Honest explanation when textbook source is unverified, incomplete, or rights-blocked */}
          {lastResponse?.status === 'grounding_blocked' && lastResponse.groundingWarning && (
            <div className="rounded-2xl border border-amber-300 bg-white p-5 space-y-3">
              <div className="flex items-start gap-3">
                <AlertCircle className="mt-0.5 h-5 w-5 shrink-0 text-amber-700" aria-hidden="true" />
                <div className="space-y-1.5">
                  <h2 className="text-base font-semibold text-[#111C35]">
                    {lastResponse.groundingWarning.title}
                  </h2>
                  <p className="text-sm leading-relaxed text-[#4B556B]">
                    {lastResponse.groundingWarning.explanation}
                  </p>
                </div>
              </div>
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <button
                  type="button"
                  onClick={() => onNavigate('knowledge')}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-2 text-xs font-semibold text-[#111C35] hover:bg-[#F3F1EC]"
                >
                  <BookOpen className="h-4 w-4 text-[#5B4FE9]" aria-hidden="true" />
                  <span>Inspect Knowledge Library</span>
                </button>
                <button
                  type="button"
                  disabled={isGenerating}
                  onClick={() => onGenerate(prompt, true)}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl bg-[#111C35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D2B4F] disabled:opacity-50"
                >
                  <span>Proceed with Unverified General Draft</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            </div>
          )}

          {/* Single Clarification Question Card */}
          {lastResponse?.status === 'clarification_needed' && lastResponse.clarificationQuestion && (
            <form
              onSubmit={handleClarificationSubmit}
              className="rounded-2xl border border-[#5B4FE9]/30 bg-white p-5 space-y-3"
            >
              <p className="text-xs font-semibold text-[#5B4FE9]">One quick question</p>
              <p className="text-sm font-medium text-[#111C35]">
                {lastResponse.clarificationQuestion}
              </p>
              {lastResponse.imageAnalysis?.readability === 'unreadable' && (
                <p className="rounded-xl border border-amber-200 bg-amber-50/70 px-3 py-2 text-xs leading-relaxed text-amber-950">
                  The uploaded photo appears blurry or low-contrast. Upload a sharper, well-lit photo
                  above or type the problem text below.
                </p>
              )}
              <div className="flex flex-col gap-2 sm:flex-row">
                <input
                  type="text"
                  value={clarificationReply}
                  onChange={(e) => setClarificationReply(e.target.value)}
                  placeholder="Type your answer..."
                  className="min-h-[44px] flex-1 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2 text-sm text-[#111C35] focus:border-[#5B4FE9] focus:outline-none"
                />
                <button
                  type="submit"
                  disabled={isGenerating || !clarificationReply.trim()}
                  className="min-h-[44px] rounded-xl bg-[#5B4FE9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4A3ED6] disabled:opacity-50"
                >
                  Continue
                </button>
              </div>
            </form>
          )}

          {/* Suggested Task Examples */}
          <section className="space-y-3 pt-2">
            <h2 className="text-sm font-semibold text-[#111C35]">Suggested teacher tasks</h2>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              {SUGGESTED_TASKS.map((task) => (
                <button
                  key={task.title}
                  type="button"
                  onClick={() => setPrompt(task.prompt)}
                  className="group flex flex-col justify-between rounded-2xl border border-[#E5E2DA] bg-white p-4 text-left transition-colors hover:border-[#5B4FE9]/50 hover:bg-[#FDFCFA]"
                >
                  <div>
                    <p className="text-xs text-[#4B556B]">{task.meta}</p>
                    <h3 className="mt-1 text-sm font-semibold text-[#111C35] group-hover:text-[#5B4FE9]">
                      {task.title}
                    </h3>
                    <p className="mt-1.5 line-clamp-2 text-xs leading-relaxed text-[#4B556B]">
                      {task.prompt}
                    </p>
                  </div>
                </button>
              ))}
            </div>
          </section>
        </div>

        {/* Right / Secondary Column: Quick Shortcuts & Session Drafts */}
        <aside className="lg:col-span-4 space-y-5">
          {/* Shortcuts to Knowledge and Connect */}
          <div className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-4">
            <h2 className="text-sm font-semibold text-[#111C35]">Explore Edvanta</h2>
            <div className="space-y-2.5">
              <button
                type="button"
                onClick={() => onNavigate('visuals')}
                className="flex min-h-[56px] w-full items-center justify-between rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-3 text-left transition-colors hover:bg-[#F3F1EC]"
              >
                <div className="flex items-center gap-3">
                  <FileText className="h-5 w-5 text-[#5B4FE9]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#111C35]">Visual Learning Explorer</p>
                    <p className="text-xs text-[#4B556B]">
                      Interactive diagrams &amp; STEM simulations
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#4B556B]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('learning')}
                className="flex min-h-[56px] w-full items-center justify-between rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-3 text-left transition-colors hover:bg-[#F3F1EC]"
              >
                <div className="flex items-center gap-3">
                  <GraduationCap className="h-5 w-5 text-[#5B4FE9]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#111C35]">My Learning &amp; Quizzes</p>
                    <p className="text-xs text-[#4B556B]">
                      Practice quizzes &amp; focus areas
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#4B556B]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('knowledge')}
                className="flex min-h-[56px] w-full items-center justify-between rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-3 text-left transition-colors hover:bg-[#F3F1EC]"
              >
                <div className="flex items-center gap-3">
                  <BookOpen className="h-5 w-5 text-[#5B4FE9]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#111C35]">Edvanta Knowledge</p>
                    <p className="text-xs text-[#4B556B]">
                      Inspect textbook &amp; chapter status
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#4B556B]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('connect')}
                className="flex min-h-[56px] w-full items-center justify-between rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-3 text-left transition-colors hover:bg-[#F3F1EC]"
              >
                <div className="flex items-center gap-3">
                  <MessageSquare className="h-5 w-5 text-[#2563EB]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#111C35]">Edvanta Connect</p>
                    <p className="text-xs text-[#4B556B]">
                      Classroom ideas &amp; teacher feedback
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#4B556B]" aria-hidden="true" />
              </button>

              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="flex min-h-[56px] w-full items-center justify-between rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-3 text-left transition-colors hover:bg-[#F3F1EC]"
              >
                <div className="flex items-center gap-3">
                  <CheckCircle2 className="h-5 w-5 text-[#5B4FE9]" aria-hidden="true" />
                  <div>
                    <p className="text-sm font-semibold text-[#111C35]">Profile, Plan &amp; Sync</p>
                    <p className="text-xs text-[#4B556B]">
                      Defaults, cloud sync &amp; usage limits
                    </p>
                  </div>
                </div>
                <ArrowRight className="h-4 w-4 text-[#4B556B]" aria-hidden="true" />
              </button>
            </div>
          </div>

          {/* Session Created Drafts */}
          <div className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-[#111C35]">Session drafts</h2>
              <span className="font-mono-tabular text-xs text-[#4B556B]">
                {sessionResources.length}
              </span>
            </div>

            {sessionResources.length === 0 ? (
              <p className="text-xs leading-relaxed text-[#4B556B]">
                Resources created during this browser session appear here for quick editing and
                revision. Database saving will activate once Supabase is connected.
              </p>
            ) : (
              <ul className="divide-y divide-[#F0EDE6]">
                {sessionResources.map((res) => (
                  <li key={res.id} className="py-2.5 first:pt-0 last:pb-0">
                    <button
                      type="button"
                      onClick={() => onOpenResource(res)}
                      className="flex min-h-[44px] w-full items-start gap-3 text-left hover:text-[#5B4FE9]"
                    >
                      <FileText
                        className="mt-0.5 h-4 w-4 shrink-0 text-[#5B4FE9]"
                        aria-hidden="true"
                      />
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-sm font-semibold text-[#111C35]">
                          {res.title}
                        </p>
                        <p className="text-xs text-[#4B556B] capitalize">
                          {res.extractedParams.grade} · {res.extractedParams.subject} ·{' '}
                          {res.showMarks && res.extractedParams.totalMarks > 0
                            ? `${res.extractedParams.totalMarks} marks`
                            : res.extractedParams.documentType}
                          {res.visualSpec ? ' · Visual diagram' : ''}
                        </p>
                      </div>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </aside>
      </div>

      {/* Source Picker Modal / Bottom Sheet */}
      {isSourcePickerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Select academic source"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111C35]/40 backdrop-blur-xs p-0 sm:p-4"
        >
          <div className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-[#E5E2DA] bg-white p-5 max-h-[82vh] flex flex-col">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#E5E2DA] sm:hidden" />
            <div className="flex items-center justify-between pb-3 border-b border-[#F0EDE6]">
              <div>
                <h2 className="text-base font-semibold text-[#111C35]">
                  Attach Knowledge Source
                </h2>
                <p className="text-xs text-[#4B556B]">
                  Demo catalog — none of these sources are marked Verified yet.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsSourcePickerOpen(false)}
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4B556B] hover:bg-[#F3F1EC]"
                aria-label="Close source picker"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 flex-1 overflow-y-auto space-y-2.5 pr-1">
              <button
                type="button"
                onClick={() => {
                  onSelectSource(null);
                  setIsSourcePickerOpen(false);
                }}
                className={`flex w-full items-start justify-between rounded-xl border p-3.5 text-left transition-colors ${
                  selectedSource === null
                    ? 'border-[#5B4FE9] bg-[#5B4FE9]/5'
                    : 'border-[#E5E2DA] hover:bg-[#FAF9F6]'
                }`}
              >
                <div>
                  <p className="text-sm font-semibold text-[#111C35]">
                    No textbook attached (General Curriculum Draft)
                  </p>
                  <p className="mt-0.5 text-xs text-[#4B556B]">
                    Generates an unverified draft aligned to general syllabus standards.
                  </p>
                </div>
                {selectedSource === null && (
                  <CheckCircle2 className="h-4 w-4 shrink-0 text-[#5B4FE9]" />
                )}
              </button>

              {sources.map((src) => {
                const isSelected = selectedSource?.id === src.id;
                return (
                  <button
                    key={src.id}
                    type="button"
                    onClick={() => {
                      onSelectSource(src);
                      setIsSourcePickerOpen(false);
                    }}
                    className={`flex w-full items-start justify-between rounded-xl border p-3.5 text-left transition-colors ${
                      isSelected
                        ? 'border-[#5B4FE9] bg-[#5B4FE9]/5'
                        : 'border-[#E5E2DA] hover:bg-[#FAF9F6]'
                    }`}
                  >
                    <div className="min-w-0 pr-3">
                      <p className="text-xs text-[#4B556B]">
                        {src.grade} · {src.subject} · {src.verificationStatus}
                      </p>
                      <p className="mt-0.5 text-sm font-semibold text-[#111C35]">
                        {src.textbookTitle}
                      </p>
                      <p className="mt-0.5 text-xs text-[#4B556B]">{src.board}</p>
                    </div>
                    {isSelected && <CheckCircle2 className="h-4 w-4 shrink-0 text-[#5B4FE9]" />}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
