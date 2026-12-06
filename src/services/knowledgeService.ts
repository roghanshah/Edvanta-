import type { KnowledgeSource, VerificationStatus } from '../types/edvanta';

export interface StatusPresentation {
  label: VerificationStatus;
  toneClass: string;
  description: string;
}

export const STATUS_DESCRIPTIONS: Record<VerificationStatus, StatusPresentation> = {
  Verified: {
    label: 'Verified',
    toneClass: 'text-emerald-800 bg-emerald-50 border-emerald-200',
    description: 'Reviewed and signed off by an academic reviewer with cleared rights.',
  },
  'Awaiting review': {
    label: 'Awaiting review',
    toneClass: 'text-indigo-800 bg-indigo-50 border-indigo-200',
    description: 'Chapters indexed, awaiting academic reviewer verification.',
  },
  Incomplete: {
    label: 'Incomplete',
    toneClass: 'text-amber-800 bg-amber-50 border-amber-200',
    description: 'Some chapters or sections are missing or only partially extracted.',
  },
  Processing: {
    label: 'Processing',
    toneClass: 'text-blue-800 bg-blue-50 border-blue-200',
    description: 'OCR text and structure extraction are currently in progress.',
  },
  Uploaded: {
    label: 'Uploaded',
    toneClass: 'text-slate-700 bg-slate-100 border-slate-200',
    description: 'Staged by a teacher; not yet processed or verified.',
  },
  'Rights not cleared': {
    label: 'Rights not cleared',
    toneClass: 'text-rose-800 bg-rose-50 border-rose-200',
    description: 'Copyright permission has not been cleared for content indexing.',
  },
  Rejected: {
    label: 'Rejected',
    toneClass: 'text-rose-900 bg-rose-100 border-rose-300',
    description: 'Rejected due to missing attribution, quality issues, or policy violation.',
  },
};

export function filterKnowledgeCatalog(
  sources: KnowledgeSource[],
  query: string,
  statusFilter: VerificationStatus | 'All'
): KnowledgeSource[] {
  const q = query.trim().toLowerCase();
  return sources.filter((src) => {
    const matchesStatus = statusFilter === 'All' || src.verificationStatus === statusFilter;
    if (!matchesStatus) return false;
    if (!q) return true;
    return (
      src.textbookTitle.toLowerCase().includes(q) ||
      src.board.toLowerCase().includes(q) ||
      src.subject.toLowerCase().includes(q) ||
      src.grade.toLowerCase().includes(q) ||
      src.publisher.toLowerCase().includes(q)
    );
  });
}

export function getIndexedCoverageText(source: KnowledgeSource): string {
  return `${source.chapters.length} of ${source.totalChapters} chapters indexed`;
}
