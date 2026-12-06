import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CheckCircle2,
  Clock,
  FileWarning,
  Info,
  Loader2,
  Lock,
  Plus,
  Search,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import { validateKnowledgeUploadFile } from '../lib/supabaseClient';
import {
  STATUS_DESCRIPTIONS,
  filterKnowledgeCatalog,
  getIndexedCoverageText,
} from '../services/knowledgeService';
import type { CopyrightStatus, KnowledgeSource, VerificationStatus } from '../types/edvanta';

interface KnowledgeScreenProps {
  sources: KnowledgeSource[];
  onAddStagedSource: (source: KnowledgeSource, file?: File | null) => Promise<boolean | void> | void;
  selectedSourceId: string | null;
  onSelectForWorkspace: (source: KnowledgeSource) => void;
  isCloudBacked?: boolean;
  isLoading?: boolean;
  uploadError?: string | null;
  onClearUploadError?: () => void;
}

const STATUS_FILTERS: Array<VerificationStatus | 'All'> = [
  'All',
  'Awaiting review',
  'Incomplete',
  'Processing',
  'Uploaded',
  'Rights not cleared',
  'Rejected',
];

function StatusIcon({ status }: { status: VerificationStatus }) {
  switch (status) {
    case 'Verified':
      return <CheckCircle2 className="h-3.5 w-3.5 text-emerald-700" aria-hidden="true" />;
    case 'Awaiting review':
      return <Clock className="h-3.5 w-3.5 text-indigo-700" aria-hidden="true" />;
    case 'Incomplete':
      return <FileWarning className="h-3.5 w-3.5 text-amber-700" aria-hidden="true" />;
    case 'Processing':
      return <Info className="h-3.5 w-3.5 text-blue-700" aria-hidden="true" />;
    case 'Uploaded':
      return <Upload className="h-3.5 w-3.5 text-slate-700" aria-hidden="true" />;
    case 'Rights not cleared':
      return <Lock className="h-3.5 w-3.5 text-rose-700" aria-hidden="true" />;
    case 'Rejected':
      return <XCircle className="h-3.5 w-3.5 text-rose-800" aria-hidden="true" />;
  }
}

export const KnowledgeScreen: React.FC<KnowledgeScreenProps> = ({
  sources,
  onAddStagedSource,
  selectedSourceId,
  onSelectForWorkspace,
  isCloudBacked = false,
  isLoading = false,
  uploadError = null,
  onClearUploadError,
}) => {
  const [query, setQuery] = useState('');
  const [statusFilter, setStatusFilter] = useState<VerificationStatus | 'All'>('All');
  const [inspectedSource, setInspectedSource] = useState<KnowledgeSource | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  // Source staging / upload form state
  const [title, setTitle] = useState('');
  const [board, setBoard] = useState('Punjab Curriculum & Textbook Board (PCTB)');
  const [publisher, setPublisher] = useState('');
  const [grade, setGrade] = useState('Grade 5');
  const [subject, setSubject] = useState('Mathematics');
  const [edition, setEdition] = useState('2024 Edition');
  const [publicationYear, setPublicationYear] = useState('2024');
  const [totalChapters, setTotalChapters] = useState('8');
  const [copyrightStatus, setCopyrightStatus] = useState<CopyrightStatus>(
    'Open / Government Curriculum'
  );
  const [rightsAttested, setRightsAttested] = useState(false);
  const [selectedFile, setSelectedFile] = useState<File | null>(null);
  const [fileValidationError, setFileValidationError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const filtered = useMemo(
    () => filterKnowledgeCatalog(sources, query, statusFilter),
    [sources, query, statusFilter]
  );

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0] || null;
    setFileValidationError(null);
    if (!file) {
      setSelectedFile(null);
      return;
    }
    const check = validateKnowledgeUploadFile(file);
    if (!check.ok) {
      setSelectedFile(null);
      setFileValidationError(check.error || 'Unsupported file.');
      e.target.value = '';
      return;
    }
    setSelectedFile(file);
  };

  const handleStageSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim() || !rightsAttested || isSubmitting) return;

    if (selectedFile) {
      const check = validateKnowledgeUploadFile(selectedFile);
      if (!check.ok) {
        setFileValidationError(check.error || 'Unsupported file.');
        return;
      }
    }

    setIsSubmitting(true);
    try {
      const total = Math.max(1, parseInt(totalChapters, 10) || 1);
      const newSource: KnowledgeSource = {
        id: `src-local-${Date.now()}`,
        board: board.trim() || 'Unspecified Board',
        publisher: publisher.trim() || 'Teacher-supplied metadata',
        grade,
        subject,
        textbookTitle: title.trim(),
        edition: edition.trim() || 'Unspecified Edition',
        publicationYear: parseInt(publicationYear, 10) || new Date().getFullYear(),
        totalChapters: total,
        chapters: [],
        missingChapters: Array.from({ length: total }, (_, i) => i + 1),
        sourceReference: selectedFile
          ? isCloudBacked
            ? `Uploading file: ${selectedFile.name}`
            : `Local file staged (not uploaded to server): ${selectedFile.name}`
          : isCloudBacked
          ? 'Saved metadata entry in your private library'
          : 'Local session metadata entry',
        copyrightStatus,
        permissionNote: isCloudBacked
          ? 'Saved to your private Supabase Knowledge Library with status Uploaded (never automatically Verified).'
          : 'Staged locally in browser memory. An uploaded textbook is NOT automatically verified.',
        ocrStatus: 'Not started',
        verificationStatus: 'Uploaded',
        reviewerName: null,
        reviewDate: null,
        isDemo: !isCloudBacked,
      };

      const res = await onAddStagedSource(newSource, selectedFile);
      if (res !== false) {
        setTitle('');
        setPublisher('');
        setSelectedFile(null);
        setFileValidationError(null);
        setRightsAttested(false);
        setIsUploadOpen(false);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-24 sm:px-6 md:py-10 md:pb-12 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#5B4FE9]">Edvanta Knowledge</p>
          <h1 className="text-2xl font-bold tracking-tight text-[#111C35]">
            Academic Source Library
          </h1>
          <p className="text-sm text-[#4B556B] max-w-2xl">
            Inspect textbook editions, chapter coverage, copyright clearance, and verification
            status before generating textbook-grounded resources.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsUploadOpen(true)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#5B4FE9] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#4A3ED6] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{isCloudBacked ? 'Add Curriculum Source' : 'Stage Source (Local Preview)'}</span>
        </button>
      </div>

      {/* Honest Cloud vs Demo Library Notice */}
      {isCloudBacked ? (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs leading-relaxed text-emerald-950">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <div>
            <span className="font-semibold">Cloud Library Sync Active: </span>
            Your uploaded textbook metadata and PDF/image documents save privately under your account
            with RLS. Newly added sources begin with status <strong>Uploaded</strong> until verified.
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/75 p-4 text-xs leading-relaxed text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <span className="font-semibold">Demo Academic Catalog (Local Preview): </span>
            No textbooks are falsely labeled <strong>Verified</strong> in guest mode because
            verification requires reviewer sign-off and cleared rights in Supabase. Attach any
            source below to inspect grounding checks.
          </div>
        </div>
      )}

      {uploadError && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-900"
        >
          <span>{uploadError}</span>
          {onClearUploadError && (
            <button
              type="button"
              onClick={onClearUploadError}
              className="ml-3 font-semibold hover:underline"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {/* Search & Status Filters */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search by textbook, board, grade, subject, or publisher..."
            className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-white pl-10 pr-4 text-sm text-[#111C35] placeholder:text-[#8A94A6] focus:border-[#5B4FE9] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Filter by status">
          {STATUS_FILTERS.map((status) => {
            const active = statusFilter === status;
            return (
              <button
                key={status}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setStatusFilter(status)}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#111C35] text-white'
                    : 'border border-[#E5E2DA] bg-white text-[#4B556B] hover:text-[#111C35]'
                }`}
              >
                {status}
              </button>
            );
          })}
        </div>
      </div>

      {/* Catalog Grid */}
      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5E2DA] bg-white p-10 text-sm text-[#4B556B]">
          <Loader2 className="h-4 w-4 animate-spin text-[#5B4FE9]" aria-hidden="true" />
          <span>Loading Knowledge Library...</span>
        </div>
      ) : filtered.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E2DA] bg-white p-8 text-center space-y-2">
          <BookOpen className="mx-auto h-6 w-6 text-[#8A94A6]" aria-hidden="true" />
          <p className="text-sm font-semibold text-[#111C35]">No matching academic sources</p>
          <p className="text-xs text-[#4B556B]">
            Try clearing your search query or switching the status filter above.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {filtered.map((src) => {
            const statusInfo = STATUS_DESCRIPTIONS[src.verificationStatus];
            const isAttached = selectedSourceId === src.id;
            return (
              <article
                key={src.id}
                className="flex flex-col justify-between rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-4"
              >
                <div className="space-y-3">
                  {/* Unboxed quiet metadata line + explicit status label with icon */}
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <p className="text-xs text-[#4B556B]">
                      {src.grade} · {src.subject} · {src.publicationYear}
                    </p>
                    <span
                      className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-0.5 text-[11px] font-semibold ${statusInfo.toneClass}`}
                    >
                      <StatusIcon status={src.verificationStatus} />
                      <span>{src.verificationStatus}</span>
                    </span>
                  </div>

                  <div>
                    <h2 className="text-base font-bold text-[#111C35]">{src.textbookTitle}</h2>
                    <p className="mt-0.5 text-xs text-[#4B556B]">
                      {src.board} · {src.edition}
                    </p>
                  </div>

                  <dl className="grid grid-cols-2 gap-x-4 gap-y-2 border-t border-[#F0EDE6] pt-3 text-xs">
                    <div>
                      <dt className="text-[#6B7280]">Chapter coverage</dt>
                      <dd className="font-mono-tabular font-medium text-[#111C35]">
                        {getIndexedCoverageText(src)}
                      </dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280]">OCR / Extraction</dt>
                      <dd className="font-medium text-[#111C35]">{src.ocrStatus}</dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280]">Rights &amp; Permission</dt>
                      <dd className="font-medium text-[#111C35]">{src.copyrightStatus}</dd>
                    </div>
                    <div>
                      <dt className="text-[#6B7280]">Reviewer</dt>
                      <dd className="font-medium text-[#111C35]">
                        {src.reviewerName ? `${src.reviewerName} (${src.reviewDate})` : 'Pending'}
                      </dd>
                    </div>
                  </dl>

                  {src.missingChapters.length > 0 && (
                    <p className="text-xs text-amber-900 bg-amber-50/70 rounded-lg px-3 py-2 border border-amber-200/70">
                      Missing chapters: {src.missingChapters.join(', ')}
                    </p>
                  )}

                  <p className="text-xs leading-relaxed text-[#4B556B]">{src.permissionNote}</p>
                </div>

                <div className="flex flex-wrap items-center gap-2 border-t border-[#F0EDE6] pt-3">
                  <button
                    type="button"
                    onClick={() => setInspectedSource(src)}
                    className="min-h-[44px] flex-1 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-2 text-xs font-semibold text-[#111C35] hover:bg-[#F3F1EC]"
                  >
                    Inspect Chapters
                  </button>
                  <button
                    type="button"
                    onClick={() => onSelectForWorkspace(src)}
                    className={`min-h-[44px] flex-1 rounded-xl px-3 py-2 text-xs font-semibold transition-colors ${
                      isAttached
                        ? 'bg-[#111C35] text-white'
                        : 'bg-[#5B4FE9] text-white hover:bg-[#4A3ED6]'
                    }`}
                  >
                    {isAttached ? 'Attached to Workspace' : 'Use in Workspace'}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {/* Chapter Inspector Drawer / Modal */}
      {inspectedSource && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label={`Chapters for ${inspectedSource.textbookTitle}`}
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111C35]/40 backdrop-blur-xs p-0 sm:p-4"
        >
          <div className="w-full max-w-xl rounded-t-3xl sm:rounded-2xl border border-[#E5E2DA] bg-white p-5 max-h-[85vh] flex flex-col">
            <div className="mx-auto mb-3 h-1.5 w-10 rounded-full bg-[#E5E2DA] sm:hidden" />
            <div className="flex items-start justify-between gap-3 border-b border-[#F0EDE6] pb-3">
              <div>
                <p className="text-xs text-[#4B556B]">
                  {inspectedSource.board} · {inspectedSource.edition}
                </p>
                <h2 className="mt-0.5 text-base font-bold text-[#111C35]">
                  {inspectedSource.textbookTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setInspectedSource(null)}
                aria-label="Close chapter inspector"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4B556B] hover:bg-[#F3F1EC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="mt-3 flex-1 overflow-y-auto space-y-2.5 pr-1">
              <p className="text-xs text-[#4B556B]">
                Source reference:{' '}
                <span className="text-[#111C35]">{inspectedSource.sourceReference}</span>
              </p>

              {inspectedSource.chapters.length === 0 ? (
                <div className="rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-4 text-xs text-[#4B556B]">
                  No chapters have been extracted or cleared for this source yet.
                </div>
              ) : (
                <ul className="divide-y divide-[#F0EDE6] rounded-xl border border-[#E5E2DA]">
                  {inspectedSource.chapters.map((ch) => (
                    <li
                      key={ch.number}
                      className="flex items-center justify-between gap-3 px-4 py-3 text-xs"
                    >
                      <div>
                        <p className="font-semibold text-[#111C35]">
                          Chapter {ch.number}: {ch.title}
                        </p>
                        {ch.pageRange && (
                          <p className="text-[#6B7280]">
                            Pages {ch.pageRange}
                            {ch.notes ? ` · ${ch.notes}` : ''}
                          </p>
                        )}
                      </div>
                      <span className="inline-flex items-center gap-1 font-medium text-[#4B556B] shrink-0">
                        <StatusIcon status={ch.status} />
                        <span>{ch.status}</span>
                      </span>
                    </li>
                  ))}
                </ul>
              )}

              {inspectedSource.missingChapters.length > 0 && (
                <div className="rounded-xl border border-amber-200 bg-amber-50 p-3.5 text-xs text-amber-950">
                  <span className="font-semibold">Missing / Unindexed Chapters: </span>
                  {inspectedSource.missingChapters.map((n) => `Chapter ${n}`).join(', ')}. Edvanta
                  will block verified textbook claims for these chapters until supplied and reviewed.
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Stage / Upload Source Modal */}
      {isUploadOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Add textbook or syllabus source"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111C35]/40 backdrop-blur-xs p-0 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleStageSubmit(e)}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-[#E5E2DA] bg-white p-5 max-h-[90vh] overflow-y-auto space-y-4"
          >
            <div className="mx-auto mb-2 h-1.5 w-10 rounded-full bg-[#E5E2DA] sm:hidden" />
            <div className="flex items-start justify-between gap-3 border-b border-[#F0EDE6] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#111C35]">
                  {isCloudBacked
                    ? 'Add Curriculum Source to Library'
                    : 'Stage Source (Local Session Preview)'}
                </h2>
                <p className="text-xs text-[#4B556B]">
                  Accepted files: PDF, TXT, PNG, JPG, or WebP (max 15 MB). Newly uploaded sources
                  always start with status <strong>Uploaded</strong> (never Verified).
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsUploadOpen(false)}
                aria-label="Close upload modal"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4B556B] hover:bg-[#F3F1EC]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#111C35] mb-1">Textbook Title</label>
                <input
                  required
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  placeholder="e.g., Urdu Lazmi Grade 8"
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#111C35] mb-1">Grade</label>
                  <input
                    required
                    type="text"
                    value={grade}
                    onChange={(e) => setGrade(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#111C35] mb-1">Subject</label>
                  <input
                    required
                    type="text"
                    value={subject}
                    onChange={(e) => setSubject(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#111C35] mb-1">Board</label>
                <input
                  required
                  type="text"
                  value={board}
                  onChange={(e) => setBoard(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                />
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-1">
                  <label className="block font-semibold text-[#111C35] mb-1">Year</label>
                  <input
                    type="number"
                    value={publicationYear}
                    onChange={(e) => setPublicationYear(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                  />
                </div>
                <div className="col-span-1">
                  <label className="block font-semibold text-[#111C35] mb-1">Chapters</label>
                  <input
                    type="number"
                    min={1}
                    max={40}
                    value={totalChapters}
                    onChange={(e) => setTotalChapters(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                  />
                </div>
                <div className="col-span-1">
                  <label className="block font-semibold text-[#111C35] mb-1">Edition</label>
                  <input
                    type="text"
                    value={edition}
                    onChange={(e) => setEdition(e.target.value)}
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#111C35] mb-1">
                  Publisher &amp; Rights Status
                </label>
                <select
                  value={copyrightStatus}
                  onChange={(e) => setCopyrightStatus(e.target.value as CopyrightStatus)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                >
                  <option value="Open / Government Curriculum">Open / Government Curriculum</option>
                  <option value="Teacher Original (CC BY-NC)">Teacher Original (CC BY-NC)</option>
                  <option value="Publisher Permission Cleared">Publisher Permission Cleared</option>
                  <option value="Rights not cleared">Rights not cleared</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#111C35] mb-1">
                  {isCloudBacked
                    ? 'Optional Document Upload (PDF, TXT, PNG, JPG, WebP · Max 15 MB)'
                    : 'Optional Local File Reference (PDF, TXT, PNG, JPG, WebP · Max 15 MB)'}
                </label>
                <input
                  type="file"
                  accept=".pdf,.txt,.png,.jpg,.jpeg,.webp"
                  onChange={handleFileChange}
                  className="block w-full text-xs text-[#4B556B] file:mr-3 file:rounded-lg file:border file:border-[#E5E2DA] file:bg-[#FAF9F6] file:px-3 file:py-2 file:text-xs file:font-semibold file:text-[#111C35]"
                />
                {selectedFile && (
                  <p className="mt-1 text-[11px] text-[#4B556B]">
                    Selected: <span className="font-medium text-[#111C35]">{selectedFile.name}</span>{' '}
                    ({(selectedFile.size / (1024 * 1024)).toFixed(2)} MB)
                  </p>
                )}
                {fileValidationError && (
                  <p className="mt-1 text-[11px] font-medium text-rose-700" role="alert">
                    {fileValidationError}
                  </p>
                )}
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-3">
                <input
                  type="checkbox"
                  checked={rightsAttested}
                  onChange={(e) => setRightsAttested(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#5B4FE9]"
                />
                <span className="text-xs leading-relaxed text-[#111C35]">
                  I confirm I have educational permission to reference this material and understand
                  that uploading it sets status to <strong>Uploaded</strong>, not Verified.
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setIsUploadOpen(false)}
                className="min-h-[44px] rounded-xl border border-[#E5E2DA] px-4 py-2 text-xs font-semibold text-[#111C35]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !title.trim() || !rightsAttested}
                className="min-h-[44px] rounded-xl bg-[#5B4FE9] px-5 py-2 text-xs font-semibold text-white hover:bg-[#4A3ED6] disabled:opacity-50"
              >
                {isSubmitting ? 'Saving...' : isCloudBacked ? 'Upload & Save' : 'Stage Locally'}
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
