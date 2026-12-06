import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Loader2,
  MessageCircle,
  Share2,
  ShieldCheck,
  X,
} from 'lucide-react';
import { ApiError, createShareCardRequest } from '../services/apiClient';
import {
  downloadGeniusCardPng,
  renderGeniusCardPngBlob,
  type GeniusCardAspect,
} from '../services/export/geniusCardCanvas';
import type { GeniusCardType } from '../types/edvanta';
import type { GeniusCardDraft } from '../utils/geniusCardBuilder';

interface GeniusCardModalProps {
  isOpen: boolean;
  initialDraft: GeniusCardDraft;
  onClose: () => void;
  onOpenChallenge: (shareToken: string) => void;
}

const CARD_TYPE_LABELS: Array<{ id: GeniusCardType; label: string }> = [
  { id: 'concept_card', label: 'Concept' },
  { id: 'formula_card', label: 'Formula' },
  { id: 'quiz_challenge', label: 'Challenge' },
  { id: 'study_milestone', label: 'Milestone' },
];

export const GeniusCardModal: React.FC<GeniusCardModalProps> = ({
  isOpen,
  initialDraft,
  onClose,
  onOpenChallenge,
}) => {
  const [cardType, setCardType] = useState<GeniusCardType>(initialDraft.cardType);
  const [aspect, setAspect] = useState<GeniusCardAspect>('landscape');
  const [shareToken, setShareToken] = useState<string | null>(null);
  const [isCreatingLink, setIsCreatingLink] = useState(false);
  const [isExportingPng, setIsExportingPng] = useState(false);
  const [copiedLink, setCopiedLink] = useState(false);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const activeDraft = useMemo<GeniusCardDraft>(
    () => ({
      ...initialDraft,
      cardType,
    }),
    [initialDraft, cardType]
  );

  useEffect(() => {
    setCardType(initialDraft.cardType);
    setShareToken(null);
    setStatusNotice(null);
    setCopiedLink(false);
  }, [initialDraft, isOpen]);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    setIsCreatingLink(true);
    setStatusNotice(null);

    createShareCardRequest({
      cardType: activeDraft.cardType,
      title: activeDraft.title,
      subject: activeDraft.subject,
      grade: activeDraft.grade,
      keySummary: activeDraft.keySummary,
      formulaOrHighlight: activeDraft.formulaOrHighlight,
      bulletPoints: activeDraft.bulletPoints,
      challengeQuestion: activeDraft.challengeQuestion ?? null,
      visualTitle: activeDraft.visualTitle,
      visualType: activeDraft.visualType,
    })
      .then((res) => {
        if (!cancelled) {
          setShareToken(res.card.shareToken);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setStatusNotice(
            err instanceof ApiError
              ? err.message
              : 'Could not generate a share link right now, but PNG card download still works.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) setIsCreatingLink(false);
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, activeDraft]);

  if (!isOpen) return null;

  const shareUrl =
    typeof window !== 'undefined' && shareToken
      ? `${window.location.origin}/challenge/${shareToken}`
      : '';

  const whatsappText = shareUrl
    ? `${activeDraft.title} — Check out this Edvanta Genius study card & challenge: ${shareUrl}`
    : `${activeDraft.title} — ${activeDraft.keySummary} (Created with Edvanta Genius)`;
  const whatsappHref = `https://wa.me/?text=${encodeURIComponent(whatsappText)}`;

  const handleDownloadPng = async () => {
    if (isExportingPng) return;
    setIsExportingPng(true);
    setStatusNotice(null);
    try {
      const filename = await downloadGeniusCardPng(activeDraft, aspect);
      setStatusNotice(`Downloaded ${filename}`);
    } catch (err) {
      setStatusNotice(
        err instanceof Error ? err.message : 'Unable to generate PNG image right now.'
      );
    } finally {
      setIsExportingPng(false);
    }
  };

  const handleCopyLink = async () => {
    if (!shareUrl) return;
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopiedLink(true);
      setStatusNotice('Share link copied to clipboard.');
      setTimeout(() => setCopiedLink(false), 2000);
    } catch {
      setStatusNotice('Clipboard access blocked here — copy the link from the box below.');
    }
  };

  const handleWebShare = async () => {
    setStatusNotice(null);
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        const blob = await renderGeniusCardPngBlob(activeDraft, aspect);
        const file = new File([blob], 'edvanta-genius-card.png', { type: 'image/png' });
        const canShareFiles =
          typeof navigator.canShare === 'function' && navigator.canShare({ files: [file] });

        await navigator.share({
          title: activeDraft.title,
          text: `${activeDraft.title} — Edvanta Genius`,
          ...(shareUrl ? { url: shareUrl } : {}),
          ...(canShareFiles ? { files: [file] } : {}),
        });
        setStatusNotice('Shared Genius Card successfully.');
        return;
      } catch (err) {
        if (err instanceof Error && err.name === 'AbortError') return;
      }
    }
    await handleCopyLink();
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Share Genius Card"
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111C35]/50 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full max-w-2xl rounded-t-3xl sm:rounded-2xl border border-[#E5E2DA] bg-white p-5 sm:p-6 max-h-[90vh] overflow-y-auto space-y-5">
        <div className="mx-auto h-1.5 w-10 rounded-full bg-[#E5E2DA] sm:hidden" />

        {/* Header */}
        <div className="flex items-start justify-between gap-3 border-b border-[#F0EDE6] pb-3.5">
          <div>
            <p className="text-xs font-semibold text-[#5B4FE9]">Edvanta Genius Cards</p>
            <h2 className="text-lg font-bold text-[#111C35]">Share Concept or Challenge Card</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Genius Card modal"
            className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl text-[#4B556B] hover:bg-[#F3F1EC] hover:text-[#111C35]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Card Style & Aspect Selectors */}
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div
            role="group"
            aria-label="Card type"
            className="inline-flex flex-wrap rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-0.5"
          >
            {CARD_TYPE_LABELS.map((item) => {
              const active = cardType === item.id;
              return (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => setCardType(item.id)}
                  className={`min-h-[38px] rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap shrink-0 transition-colors ${
                    active ? 'bg-[#111C35] text-white' : 'text-[#4B556B] hover:text-[#111C35]'
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>

          <div
            role="group"
            aria-label="PNG card dimensions"
            className="inline-flex rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-0.5"
          >
            <button
              type="button"
              onClick={() => setAspect('landscape')}
              className={`min-h-[38px] rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                aspect === 'landscape'
                  ? 'bg-[#111C35] text-white'
                  : 'text-[#4B556B] hover:text-[#111C35]'
              }`}
            >
              16:9 Card
            </button>
            <button
              type="button"
              onClick={() => setAspect('square')}
              className={`min-h-[38px] rounded-lg px-3 py-1 text-xs font-semibold whitespace-nowrap ${
                aspect === 'square'
                  ? 'bg-[#111C35] text-white'
                  : 'text-[#4B556B] hover:text-[#111C35]'
              }`}
            >
              1:1 Square
            </button>
          </div>
        </div>

        {/* Live Card Preview (Zero PII) */}
        <div className="overflow-hidden rounded-2xl border border-[#E5E2DA] bg-[#FAF9F6]">
          <div className="bg-[#111C35] px-5 py-4 text-white space-y-1">
            <p className="text-[11px] font-semibold uppercase tracking-wider text-indigo-200">
              {cardType.replace(/_/g, ' ')} · {activeDraft.subject} · {activeDraft.grade}
            </p>
            <p className="text-sm font-bold">Edvanta Genius</p>
          </div>

          <div className="p-5 space-y-3.5 bg-white">
            <h3 className="text-base sm:text-lg font-bold text-[#111C35] leading-snug">
              {activeDraft.title}
            </h3>
            <p className="text-xs sm:text-sm leading-relaxed text-[#4B556B]">
              {activeDraft.keySummary}
            </p>

            {activeDraft.formulaOrHighlight && (
              <div className="rounded-xl border border-indigo-200 bg-[#F5F4FF] px-4 py-3 space-y-1">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#5B4FE9]">
                  Key Takeaway
                </p>
                <p className="font-mono-tabular text-xs sm:text-sm font-bold text-[#111C35]">
                  {activeDraft.formulaOrHighlight}
                </p>
              </div>
            )}

            {activeDraft.bulletPoints.length > 0 && (
              <ul className="list-disc pl-5 space-y-1 text-xs text-[#334155]">
                {activeDraft.bulletPoints.map((pt, i) => (
                  <li key={i}>{pt}</li>
                ))}
              </ul>
            )}

            {activeDraft.challengeQuestion && (
              <p className="text-xs font-medium text-[#5B4FE9]">
                Includes interactive challenge question on the shared link.
              </p>
            )}
          </div>
        </div>

        {/* Explicit Privacy Notice */}
        <p className="flex items-start gap-2 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 py-2.5 text-xs text-[#4B556B]">
          <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-[#5B4FE9]" aria-hidden="true" />
          <span>
            Privacy-safe sharing: your name, email, school, and private session data are never
            included in PNG cards or public challenge links.
          </span>
        </p>

        {/* Share URL Box */}
        <div className="space-y-2">
          <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
            <input
              type="text"
              readOnly
              aria-label="Public challenge link"
              value={
                isCreatingLink
                  ? 'Creating share link...'
                  : shareUrl || 'Public link unavailable'
              }
              className="min-h-[44px] flex-1 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3.5 font-mono-tabular text-xs text-[#111C35] focus:outline-none"
            />
            <button
              type="button"
              disabled={!shareUrl || isCreatingLink}
              onClick={handleCopyLink}
              className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E5E2DA] bg-white px-4 py-2 text-xs font-semibold text-[#111C35] hover:bg-[#F3F1EC] disabled:opacity-50 whitespace-nowrap shrink-0"
            >
              {copiedLink ? (
                <>
                  <Check className="h-4 w-4 text-emerald-700" aria-hidden="true" />
                  <span>Copied</span>
                </>
              ) : (
                <>
                  <Copy className="h-4 w-4" aria-hidden="true" />
                  <span>Copy Link</span>
                </>
              )}
            </button>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2">
          <button
            type="button"
            disabled={isExportingPng}
            onClick={handleDownloadPng}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#5B4FE9] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#4A3ED6] disabled:opacity-60"
          >
            {isExportingPng ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
                <span>Rendering PNG...</span>
              </>
            ) : (
              <>
                <Download className="h-4 w-4" aria-hidden="true" />
                <span>Download PNG Card</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleWebShare}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#111C35] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#1D2B4F]"
          >
            <Share2 className="h-4 w-4" aria-hidden="true" />
            <span>Share Card</span>
          </button>

          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-emerald-300 bg-emerald-50 px-4 py-2.5 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
          >
            <MessageCircle className="h-4 w-4" aria-hidden="true" />
            <span>Share via WhatsApp</span>
          </a>

          <button
            type="button"
            disabled={!shareToken || isCreatingLink}
            onClick={() => {
              if (shareToken) {
                onClose();
                onOpenChallenge(shareToken);
              }
            }}
            className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-2.5 text-xs font-semibold text-[#111C35] hover:bg-[#F3F1EC] disabled:opacity-50"
          >
            <ExternalLink className="h-4 w-4 text-[#5B4FE9]" aria-hidden="true" />
            <span>Preview Public Challenge</span>
          </button>
        </div>

        {statusNotice && (
          <p className="text-xs font-medium text-[#5B4FE9]" role="status">
            {statusNotice}
          </p>
        )}
      </div>
    </div>
  );
};
