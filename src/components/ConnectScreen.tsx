import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Flag,
  Loader2,
  MessageCircle,
  Plus,
  Search,
  ThumbsUp,
  X,
} from 'lucide-react';
import { IDEA_LIFECYCLE_STAGES } from '../data/connectFeed';
import type {
  ConnectCategory,
  ConnectPost,
  ContentReport,
  TeacherPreferences,
} from '../types/edvanta';

interface ConnectScreenProps {
  posts: ConnectPost[];
  onToggleVote: (postId: string) => Promise<void> | void;
  onAddComment: (postId: string, authorName: string, text: string) => Promise<void> | void;
  onCreatePost: (post: ConnectPost) => Promise<boolean | void> | void;
  onReportPost: (report: ContentReport) => Promise<void> | void;
  preferences: TeacherPreferences;
  isCloudBacked?: boolean;
  isLoading?: boolean;
  errorBanner?: string | null;
  onDismissError?: () => void;
}

const CATEGORIES: Array<ConnectCategory | 'All'> = [
  'All',
  'Classroom Ideas',
  'Teaching Challenges',
  'Learning Resources',
  'Product Suggestions',
];

export const ConnectScreen: React.FC<ConnectScreenProps> = ({
  posts,
  onToggleVote,
  onAddComment,
  onCreatePost,
  onReportPost,
  preferences,
  isCloudBacked = false,
  isLoading = false,
  errorBanner = null,
  onDismissError,
}) => {
  const [selectedCategory, setSelectedCategory] = useState<ConnectCategory | 'All'>('All');
  const [searchQuery, setSearchQuery] = useState('');
  const [expandedCommentsId, setExpandedCommentsId] = useState<string | null>(null);
  const [commentDrafts, setCommentDrafts] = useState<Record<string, string>>({});
  const [isComposerOpen, setIsComposerOpen] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [reportingPost, setReportingPost] = useState<ConnectPost | null>(null);
  const [reportReason, setReportReason] = useState('Inaccurate academic content');
  const [reportDetails, setReportDetails] = useState('');
  const [feedbackNotice, setFeedbackNotice] = useState<string | null>(null);

  // New post form state
  const [newCategory, setNewCategory] = useState<ConnectCategory>('Classroom Ideas');
  const [newTitle, setNewTitle] = useState('');
  const [newBody, setNewBody] = useState('');
  const [newGradeSubject, setNewGradeSubject] = useState('');
  const [newAuthorName, setNewAuthorName] = useState(
    preferences.consentRemember && preferences.displayName ? preferences.displayName : ''
  );
  const [attributionConsent, setAttributionConsent] = useState(false);

  const visiblePosts = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return posts.filter((p) => {
      if (selectedCategory !== 'All' && p.category !== selectedCategory) return false;
      if (!q) return true;
      return (
        p.title.toLowerCase().includes(q) ||
        p.body.toLowerCase().includes(q) ||
        p.gradeSubject.toLowerCase().includes(q) ||
        p.authorName.toLowerCase().includes(q) ||
        p.category.toLowerCase().includes(q)
      );
    });
  }, [posts, selectedCategory, searchQuery]);

  const handleCommentSubmit = async (e: React.FormEvent, postId: string) => {
    e.preventDefault();
    const text = (commentDrafts[postId] || '').trim();
    if (!text) return;
    const author =
      preferences.consentRemember && preferences.displayName.trim()
        ? preferences.displayName.trim()
        : isCloudBacked
        ? 'Edvanta Educator'
        : 'Visiting Teacher (Local Preview)';
    await onAddComment(postId, author, text);
    setCommentDrafts((prev) => ({ ...prev, [postId]: '' }));
    setFeedbackNotice(
      isCloudBacked
        ? 'Reply saved to your community thread.'
        : 'Comment added to local session preview (sign in to save to Supabase).'
    );
  };

  const handleCreateSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newBody.trim() || !attributionConsent || isSubmitting) return;
    setIsSubmitting(true);
    try {
      const author = newAuthorName.trim() || 'Teacher Contributor';
      const post: ConnectPost = {
        id: `post-local-${Date.now()}`,
        category: newCategory,
        title: newTitle.trim(),
        body: newBody.trim(),
        authorName: author,
        authorLocation: preferences.city.trim() || (isCloudBacked ? 'Community' : 'Local Session'),
        gradeSubject: newGradeSubject.trim() || 'General Curriculum',
        lifecycleStage: 'Proposed',
        aiSummaryNote: null,
        votes: 1,
        hasVoted: true,
        comments: [],
        attributionLicense: `Attributed to ${author} · Non-commercial educator sharing (CC BY-NC)`,
        createdAt: isCloudBacked ? 'Just now' : 'Just now (local session)',
        isDemo: !isCloudBacked,
      };
      const result = await onCreatePost(post);
      if (result !== false) {
        setNewTitle('');
        setNewBody('');
        setNewGradeSubject('');
        setAttributionConsent(false);
        setIsComposerOpen(false);
        setFeedbackNotice(
          isCloudBacked
            ? 'Post published to Edvanta Connect.'
            : 'Post added to local session preview. Sign in under Profile to publish to Supabase.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleReportSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportingPost) return;
    await onReportPost({
      id: `rep-${Date.now()}`,
      postId: reportingPost.id,
      reason: reportReason,
      details: reportDetails.trim(),
      createdAt: new Date().toISOString(),
    });
    setReportingPost(null);
    setReportDetails('');
    setFeedbackNotice(
      isCloudBacked
        ? 'Moderation report submitted for review.'
        : 'Moderation report recorded in local session preview.'
    );
  };

  return (
    <div className="mx-auto max-w-6xl px-4 py-6 pb-24 sm:px-6 md:py-10 md:pb-12 space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#2563EB]">Edvanta Connect &amp; Ideas</p>
          <h1 className="text-2xl font-bold tracking-tight text-[#111C35]">
            Educator Community
          </h1>
          <p className="text-sm text-[#4B556B] max-w-2xl">
            Share classroom ideas, discuss challenges, exchange learning resources, and shape
            Edvanta improvements with clear attribution.
          </p>
        </div>

        <button
          type="button"
          onClick={() => setIsComposerOpen(true)}
          className="inline-flex min-h-[44px] items-center justify-center gap-2 rounded-xl bg-[#5B4FE9] px-4 py-2.5 text-xs font-semibold text-white hover:bg-[#4A3ED6] whitespace-nowrap shrink-0"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>Share Idea or Question</span>
        </button>
      </div>

      {/* Honest Community Persistence Status Notice */}
      {isCloudBacked ? (
        <div className="flex items-start gap-3 rounded-2xl border border-emerald-200 bg-emerald-50/60 p-4 text-xs leading-relaxed text-emerald-950">
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <div>
            <span className="font-semibold">Cloud Community Connected: </span>
            Your posts, replies, upvotes, and moderation reports are saved in your Supabase
            community tables under row-level security.
          </div>
        </div>
      ) : (
        <div className="flex items-start gap-3 rounded-2xl border border-amber-200 bg-amber-50/75 p-4 text-xs leading-relaxed text-amber-950">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-700" aria-hidden="true" />
          <div>
            <span className="font-semibold">Demo Community Feed (Session-Only Preview): </span>
            Posts, comments, votes, and moderation reports remain in local browser memory only. Sign
            in with an account under <strong>Profile</strong> when Supabase is configured to save
            community interactions across devices.
          </div>
        </div>
      )}

      {errorBanner && (
        <div
          role="alert"
          className="flex items-center justify-between rounded-xl border border-rose-200 bg-rose-50 px-4 py-2.5 text-xs text-rose-900"
        >
          <span>{errorBanner}</span>
          {onDismissError && (
            <button
              type="button"
              onClick={onDismissError}
              className="ml-3 font-semibold hover:underline"
            >
              Dismiss
            </button>
          )}
        </div>
      )}

      {feedbackNotice && (
        <div
          role="status"
          className="flex items-center justify-between rounded-xl border border-[#5B4FE9]/30 bg-white px-4 py-2.5 text-xs text-[#111C35]"
        >
          <span>{feedbackNotice}</span>
          <button
            type="button"
            onClick={() => setFeedbackNotice(null)}
            className="text-[#4B556B] hover:text-[#111C35] ml-3"
          >
            Dismiss
          </button>
        </div>
      )}

      {/* Search & Category Filter Tabs */}
      <div className="space-y-3">
        <div className="relative">
          <Search
            className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#6B7280]"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search posts, subjects, grades, or educator names..."
            className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-white pl-10 pr-4 text-sm text-[#111C35] placeholder:text-[#8A94A6] focus:border-[#5B4FE9] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap gap-1.5" role="tablist" aria-label="Community categories">
          {CATEGORIES.map((cat) => {
            const active = selectedCategory === cat;
            return (
              <button
                key={cat}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat)}
                className={`min-h-[38px] rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                  active
                    ? 'bg-[#111C35] text-white'
                    : 'border border-[#E5E2DA] bg-white text-[#4B556B] hover:text-[#111C35]'
                }`}
              >
                {cat}
              </button>
            );
          })}
        </div>
      </div>

      {/* Feed */}
      {isLoading ? (
        <div className="flex items-center justify-center gap-2 rounded-2xl border border-[#E5E2DA] bg-white p-10 text-sm text-[#4B556B]">
          <Loader2 className="h-4 w-4 animate-spin text-[#5B4FE9]" aria-hidden="true" />
          <span>Loading community resources...</span>
        </div>
      ) : visiblePosts.length === 0 ? (
        <div className="rounded-2xl border border-[#E5E2DA] bg-white p-8 text-center space-y-3">
          <p className="text-sm font-semibold text-[#111C35]">No matching community posts</p>
          <p className="text-xs text-[#4B556B]">
            Try clearing your search or switching the category tab above, or share the first idea!
          </p>
          {(searchQuery || selectedCategory !== 'All') && (
            <button
              type="button"
              onClick={() => {
                setSearchQuery('');
                setSelectedCategory('All');
              }}
              className="min-h-[44px] rounded-xl border border-[#E5E2DA] px-4 py-2 text-xs font-semibold text-[#111C35] hover:bg-[#FAF9F6]"
            >
              Clear Filters
            </button>
          )}
        </div>
      ) : (
        <div className="space-y-4">
          {visiblePosts.map((post) => {
            const stageIdx = IDEA_LIFECYCLE_STAGES.indexOf(post.lifecycleStage);
            const commentsOpen = expandedCommentsId === post.id;

            return (
              <article
                key={post.id}
                className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-4"
              >
                {/* Metadata line */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B556B]">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-semibold text-[#5B4FE9]">{post.category}</span>
                    <span aria-hidden="true">·</span>
                    <span>{post.gradeSubject}</span>
                    <span aria-hidden="true">·</span>
                    <span>{post.createdAt}</span>
                  </div>
                  <span className="text-[11px] font-medium text-[#111C35]">
                    Stage: {post.lifecycleStage}
                  </span>
                </div>

                <div className="space-y-1.5">
                  <h2 className="text-base font-bold text-[#111C35] sm:text-lg">{post.title}</h2>
                  <p className="text-sm leading-relaxed text-[#334155]">{post.body}</p>
                </div>

                {/* Edvanta Ideas 6-stage lifecycle indicator */}
                <div className="rounded-xl bg-[#FAF9F6] p-3 border border-[#F0EDE6] space-y-2">
                  <p className="text-[11px] font-semibold text-[#4B556B]">
                    Edvanta Ideas Lifecycle
                  </p>
                  <div className="grid grid-cols-2 sm:grid-cols-6 gap-1.5">
                    {IDEA_LIFECYCLE_STAGES.map((stage, idx) => {
                      const reached = idx <= stageIdx;
                      const current = idx === stageIdx;
                      return (
                        <div
                          key={stage}
                          className={`rounded-lg px-2 py-1.5 text-[10px] leading-tight border ${
                            current
                              ? 'border-[#5B4FE9] bg-[#5B4FE9]/10 font-semibold text-[#111C35]'
                              : reached
                              ? 'border-[#D7D2C6] bg-white text-[#4B556B]'
                              : 'border-transparent bg-transparent text-[#8A94A6]'
                          }`}
                        >
                          {idx + 1}. {stage}
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Transparent AI Note (Explicitly NOT expert approval) */}
                {post.aiSummaryNote && (
                  <div className="rounded-xl border border-indigo-200 bg-indigo-50/50 px-3.5 py-2.5 text-xs leading-relaxed text-[#111C35]">
                    {post.aiSummaryNote}
                  </div>
                )}

                {/* Author attribution & license */}
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4B556B] border-t border-[#F0EDE6] pt-3">
                  <div>
                    <span className="font-semibold text-[#111C35]">{post.authorName}</span>
                    <span className="mx-1.5" aria-hidden="true">·</span>
                    <span>{post.authorLocation}</span>
                    <p className="text-[11px] text-[#6B7280] mt-0.5">{post.attributionLicense}</p>
                  </div>

                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => void onToggleVote(post.id)}
                      className={`inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        post.hasVoted
                          ? 'border-[#5B4FE9] bg-[#5B4FE9]/10 text-[#5B4FE9]'
                          : 'border-[#E5E2DA] bg-[#FAF9F6] text-[#111C35] hover:bg-[#F3F1EC]'
                      }`}
                    >
                      <ThumbsUp className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="font-mono-tabular">{post.votes}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() =>
                        setExpandedCommentsId(commentsOpen ? null : post.id)
                      }
                      className="inline-flex min-h-[44px] items-center gap-1.5 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 py-1.5 text-xs font-semibold text-[#111C35] hover:bg-[#F3F1EC]"
                    >
                      <MessageCircle className="h-3.5 w-3.5" aria-hidden="true" />
                      <span className="font-mono-tabular">{post.comments.length}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setReportingPost(post)}
                      aria-label={`Report post: ${post.title}`}
                      className="inline-flex min-h-[44px] min-w-[44px] items-center justify-center rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] text-[#4B556B] hover:text-rose-700"
                    >
                      <Flag className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>
                </div>

                {/* Comments Thread */}
                {commentsOpen && (
                  <div className="space-y-3 border-t border-[#F0EDE6] pt-3">
                    {post.comments.length === 0 ? (
                      <p className="text-xs text-[#6B7280]">
                        No replies yet. Start the discussion below.
                      </p>
                    ) : (
                      <ul className="space-y-2.5">
                        {post.comments.map((c) => (
                          <li
                            key={c.id}
                            className="rounded-xl bg-[#FAF9F6] px-3.5 py-2.5 text-xs space-y-1"
                          >
                            <div className="flex items-center justify-between text-[#4B556B]">
                              <span className="font-semibold text-[#111C35]">
                                {c.authorName} · {c.authorRole}
                              </span>
                              <span>{c.createdAt}</span>
                            </div>
                            <p className="text-[#111C35] leading-relaxed">{c.text}</p>
                          </li>
                        ))}
                      </ul>
                    )}

                    <form
                      onSubmit={(e) => void handleCommentSubmit(e, post.id)}
                      className="flex flex-col gap-2 sm:flex-row"
                    >
                      <input
                        type="text"
                        value={commentDrafts[post.id] || ''}
                        onChange={(e) =>
                          setCommentDrafts((prev) => ({ ...prev, [post.id]: e.target.value }))
                        }
                        placeholder="Write a helpful classroom reply..."
                        className="min-h-[44px] flex-1 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-xs text-[#111C35] focus:border-[#5B4FE9] focus:outline-none"
                      />
                      <button
                        type="submit"
                        className="min-h-[44px] rounded-xl bg-[#111C35] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1D2B4F]"
                      >
                        Reply
                      </button>
                    </form>
                  </div>
                )}
              </article>
            );
          })}
        </div>
      )}

      {/* New Post Composer Modal */}
      {isComposerOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Share classroom idea or feedback"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111C35]/40 backdrop-blur-xs p-0 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleCreateSubmit(e)}
            className="w-full max-w-lg rounded-t-3xl sm:rounded-2xl border border-[#E5E2DA] bg-white p-5 max-h-[90vh] overflow-y-auto space-y-4"
          >
            <div className="flex items-start justify-between border-b border-[#F0EDE6] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#111C35]">
                  Share with Edvanta Connect
                </h2>
                <p className="text-xs text-[#4B556B]">
                  {isCloudBacked
                    ? 'Published to Supabase community database with your attribution.'
                    : 'Saved in local browser session only until you sign in with Supabase.'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                aria-label="Close composer"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4B556B]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#111C35] mb-1">Category</label>
                <select
                  value={newCategory}
                  onChange={(e) => setNewCategory(e.target.value as ConnectCategory)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                >
                  <option value="Classroom Ideas">Classroom Ideas</option>
                  <option value="Teaching Challenges">Teaching Challenges</option>
                  <option value="Learning Resources">Learning Resources</option>
                  <option value="Product Suggestions">Product Suggestions</option>
                </select>
              </div>

              <div>
                <label className="block font-semibold text-[#111C35] mb-1">Title</label>
                <input
                  required
                  type="text"
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Concise summary of your idea or question"
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block font-semibold text-[#111C35] mb-1">Your Name</label>
                  <input
                    type="text"
                    value={newAuthorName}
                    onChange={(e) => setNewAuthorName(e.target.value)}
                    placeholder="For attribution"
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                  />
                </div>
                <div>
                  <label className="block font-semibold text-[#111C35] mb-1">
                    Grade &amp; Subject
                  </label>
                  <input
                    type="text"
                    value={newGradeSubject}
                    onChange={(e) => setNewGradeSubject(e.target.value)}
                    placeholder="e.g., Grade 6 · Science"
                    className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                  />
                </div>
              </div>

              <div>
                <label className="block font-semibold text-[#111C35] mb-1">Details</label>
                <textarea
                  required
                  rows={4}
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  placeholder="Describe what worked in your classroom or what challenge you'd like feedback on..."
                  className="w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-3 text-sm text-[#111C35]"
                />
              </div>

              <label className="flex items-start gap-2.5 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-3">
                <input
                  type="checkbox"
                  checked={attributionConsent}
                  onChange={(e) => setAttributionConsent(e.target.checked)}
                  className="mt-0.5 h-4 w-4 accent-[#5B4FE9]"
                />
                <span className="text-xs leading-relaxed text-[#111C35]">
                  Keep my name attributed to this contribution and allow non-commercial teacher
                  sharing (CC BY-NC). Commercial reuse requires explicit separate permission.
                </span>
              </label>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsComposerOpen(false)}
                className="min-h-[44px] rounded-xl border border-[#E5E2DA] px-4 py-2 text-xs font-semibold text-[#111C35]"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting || !newTitle.trim() || !newBody.trim() || !attributionConsent}
                className="min-h-[44px] rounded-xl bg-[#5B4FE9] px-5 py-2 text-xs font-semibold text-white hover:bg-[#4A3ED6] disabled:opacity-50"
              >
                {isSubmitting ? 'Publishing...' : isCloudBacked ? 'Publish Post' : 'Post to Demo Feed'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Report / Moderation Modal */}
      {reportingPost && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="Report community post"
          className="fixed inset-0 z-50 flex items-end sm:items-center justify-center bg-[#111C35]/40 backdrop-blur-xs p-0 sm:p-4"
        >
          <form
            onSubmit={(e) => void handleReportSubmit(e)}
            className="w-full max-w-md rounded-t-3xl sm:rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-4"
          >
            <div className="flex items-start justify-between border-b border-[#F0EDE6] pb-3">
              <div>
                <h2 className="text-base font-bold text-[#111C35]">Report Content</h2>
                <p className="text-xs text-[#4B556B] truncate max-w-[280px]">
                  {reportingPost.title}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setReportingPost(null)}
                aria-label="Close report modal"
                className="min-h-[44px] min-w-[44px] flex items-center justify-center rounded-xl text-[#4B556B]"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="space-y-3 text-xs">
              <div>
                <label className="block font-semibold text-[#111C35] mb-1">Reason</label>
                <select
                  value={reportReason}
                  onChange={(e) => setReportReason(e.target.value)}
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                >
                  <option value="Inaccurate academic content">Inaccurate academic content</option>
                  <option value="Copyright / unauthorized textbook scan">
                    Copyright / unauthorized textbook scan
                  </option>
                  <option value="Missing attribution">Missing attribution</option>
                  <option value="Inappropriate or off-topic">Inappropriate or off-topic</option>
                </select>
              </div>
              <div>
                <label className="block font-semibold text-[#111C35] mb-1">
                  Additional context (optional)
                </label>
                <textarea
                  rows={3}
                  value={reportDetails}
                  onChange={(e) => setReportDetails(e.target.value)}
                  className="w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-3 text-sm text-[#111C35]"
                />
              </div>
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportingPost(null)}
                className="min-h-[44px] rounded-xl border border-[#E5E2DA] px-4 py-2 text-xs font-semibold text-[#111C35]"
              >
                Cancel
              </button>
              <button
                type="submit"
                className="min-h-[44px] rounded-xl bg-rose-700 px-4 py-2 text-xs font-semibold text-white hover:bg-rose-800"
              >
                Submit Report
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
