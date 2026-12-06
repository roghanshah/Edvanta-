import { Suspense, lazy, useCallback, useEffect, useRef, useState } from 'react';
import { ErrorBoundary } from './components/ErrorBoundary';
import { NavigationShell } from './components/NavigationShell';
import { WorkspaceScreen } from './components/WorkspaceScreen';

const ChallengeShareScreen = lazy(() =>
  import('./components/ChallengeShareScreen').then((m) => ({ default: m.ChallengeShareScreen }))
);
const ConnectScreen = lazy(() =>
  import('./components/ConnectScreen').then((m) => ({ default: m.ConnectScreen }))
);
const KnowledgeScreen = lazy(() =>
  import('./components/KnowledgeScreen').then((m) => ({ default: m.KnowledgeScreen }))
);
const MyLearningScreen = lazy(() =>
  import('./components/MyLearningScreen').then((m) => ({ default: m.MyLearningScreen }))
);
const ProfileScreen = lazy(() =>
  import('./components/ProfileScreen').then((m) => ({ default: m.ProfileScreen }))
);
const ResourcePreviewScreen = lazy(() =>
  import('./components/ResourcePreviewScreen').then((m) => ({ default: m.ResourcePreviewScreen }))
);
const VisualExplorerScreen = lazy(() =>
  import('./components/VisualExplorerScreen').then((m) => ({ default: m.VisualExplorerScreen }))
);
import { DEMO_CONNECT_POSTS } from './data/connectFeed';
import { DEMO_KNOWLEDGE_CATALOG } from './data/knowledgeCatalog';
import {
  addCommunityCommentDb,
  createCommunityPostDb,
  fetchCommunityPostsDb,
  fetchKnowledgeSourcesDb,
  getSupabaseBrowserClient,
  hydrateUserWorkspaceFromSupabase,
  reportCommunityPostDb,
  syncLearningConsentToSupabase,
  syncPreferencesToSupabase,
  syncQuestionHistoryToSupabase,
  syncQuizAttemptToSupabase,
  syncResourceToSupabase,
  syncTopicMasteryToSupabase,
  togglePostVoteDb,
  uploadKnowledgeSourceDb,
} from './lib/supabaseClient';
import {
  ApiError,
  fetchSystemHealth,
  generateResourceRequest,
  reviseResourceRequest,
} from './services/apiClient';
import {
  applyQuizAttempt,
  applyTopicExplored,
  clearStoredLearningProgress,
  loadLearningProgress,
  persistLearningProgress,
} from './services/learningProgressService';
import {
  DEFAULT_PREFERENCES,
  clearPreferences,
  loadPreferences,
  savePreferences,
} from './services/preferencesService';
import type {
  AcademicResource,
  ConnectPost,
  ContentReport,
  ConversationContextSummary,
  ExplanationDepth,
  GenerateResponse,
  GenerationErrorState,
  ImageAttachment,
  KnowledgeSource,
  LearningProgressState,
  QuizAttemptSummary,
  ScreenId,
  SystemHealth,
  TeacherPreferences,
} from './types/edvanta';

function parseChallengeTokenFromLocation(): string | null {
  if (typeof window === 'undefined') return null;
  const match = window.location.pathname.match(/^\/challenge\/([A-Za-z0-9_-]{6,32})\/?$/);
  return match ? match[1] : null;
}

export default function App() {
  const [challengeToken, setChallengeToken] = useState<string | null>(() =>
    parseChallengeTokenFromLocation()
  );
  const [activeScreen, setActiveScreen] = useState<ScreenId>('workspace');
  const [systemHealth, setSystemHealth] = useState<SystemHealth | null>(null);
  const [authUserId, setAuthUserId] = useState<string | null>(null);

  // Consented teacher / learner preferences
  const [preferences, setPreferences] = useState<TeacherPreferences>(() => loadPreferences());
  const [explanationDepth, setExplanationDepth] = useState<ExplanationDepth>(
    () => loadPreferences().preferredDepth || 'school'
  );

  // Knowledge library state (local session preview + cloud user uploads)
  const [sources, setSources] = useState<KnowledgeSource[]>(DEMO_KNOWLEDGE_CATALOG);
  const [knowledgeLoading, setKnowledgeLoading] = useState(false);
  const [knowledgeError, setKnowledgeError] = useState<string | null>(null);
  const [selectedSource, setSelectedSource] = useState<KnowledgeSource | null>(null);
  const [imageAttachments, setImageAttachments] = useState<ImageAttachment[]>([]);

  // AI generation & Resource Preview state
  const [isGenerating, setIsGenerating] = useState(false);
  const [generateError, setGenerateError] = useState<GenerationErrorState | null>(null);
  const [lastFailedGenerate, setLastFailedGenerate] = useState<{
    prompt: string;
    allowGeneralDraft: boolean;
    imageAttachments: ImageAttachment[];
  } | null>(null);
  const [lastResponse, setLastResponse] = useState<GenerateResponse | null>(null);
  const [activeResource, setActiveResource] = useState<AcademicResource | null>(null);
  const [sessionResources, setSessionResources] = useState<AcademicResource[]>([]);
  const [conversationContext, setConversationContext] = useState<ConversationContextSummary>({});

  const [isRevising, setIsRevising] = useState(false);
  const [reviseError, setReviseError] = useState<GenerationErrorState | null>(null);
  const [lastFailedRevision, setLastFailedRevision] = useState<string | null>(null);

  // Synchronous in-flight locks to prevent duplicate rapid submissions
  const isGeneratingRef = useRef(false);
  const isRevisingRef = useRef(false);

  // Community state (DB-backed when signed in, demo preview otherwise)
  const [connectPosts, setConnectPosts] = useState<ConnectPost[]>(DEMO_CONNECT_POSTS);
  const [connectLoading, setConnectLoading] = useState(false);
  const [connectError, setConnectError] = useState<string | null>(null);
  const [_reports, setReports] = useState<ContentReport[]>([]);

  // Consented Learning & Mastery Progress state
  const [learningProgress, setLearningProgress] = useState<LearningProgressState>(() =>
    loadLearningProgress()
  );

  useEffect(() => {
    const handlePopState = () => {
      setChallengeToken(parseChallengeTokenFromLocation());
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  useEffect(() => {
    fetchSystemHealth()
      .then(setSystemHealth)
      .catch(() => {
        setSystemHealth({
          ok: false,
          geminiConfigured: false,
          supabaseConfigured: false,
          model: 'gemini-4-hydrogen',
          fallbackModel: 'gemini-3.1-flash-lite',
          environment: 'unknown',
        });
      });
  }, []);

  // Hydrate authenticated Supabase workspace, Community posts, and Knowledge uploads
  const hydrateCloudState = useCallback(async (userId: string | null) => {
    if (!userId) {
      setConnectPosts(DEMO_CONNECT_POSTS);
      setSources(DEMO_KNOWLEDGE_CATALOG);
      return;
    }

    setConnectLoading(true);
    setKnowledgeLoading(true);
    try {
      const [wsRes, postsRes, knowledgeRes] = await Promise.all([
        hydrateUserWorkspaceFromSupabase(userId),
        fetchCommunityPostsDb(userId),
        fetchKnowledgeSourcesDb(),
      ]);

      if (wsRes.ok && wsRes.data) {
        const cloud = wsRes.data;
        if (cloud.preferences) {
          setPreferences((prev) => {
            const merged = { ...prev, ...cloud.preferences };
            if (merged.consentRemember) {
              savePreferences(merged);
            }
            return merged;
          });
          if (cloud.preferences.preferredDepth) {
            setExplanationDepth(cloud.preferences.preferredDepth);
          }
        }

        if (cloud.resources.length > 0) {
          setSessionResources((prev) => {
            const existingIds = new Set(prev.map((r) => r.id));
            const uniqueCloud = cloud.resources.filter((r) => !existingIds.has(r.id));
            return [...prev, ...uniqueCloud];
          });
        }

        if (cloud.topicsExplored.length > 0 || cloud.quizHistory.length > 0 || cloud.consentTrackProgress !== undefined) {
          setLearningProgress((prev) => {
            const topicMap = new Map(prev.topicsExplored.map((t) => [t.key, t]));
            for (const ct of cloud.topicsExplored) {
              if (!topicMap.has(ct.key)) {
                topicMap.set(ct.key, ct);
              }
            }
            const quizIds = new Set(prev.quizHistory.map((q) => q.quizId));
            const mergedQuizzes = [
              ...prev.quizHistory,
              ...cloud.quizHistory.filter((q) => !quizIds.has(q.quizId)),
            ];
            const nextState: LearningProgressState = {
              consentTrackProgress:
                cloud.consentTrackProgress ?? prev.consentTrackProgress,
              topicsExplored: Array.from(topicMap.values()),
              quizHistory: mergedQuizzes,
            };
            persistLearningProgress(nextState);
            return nextState;
          });
        }
      }

      if (postsRes.ok && postsRes.data) {
        setConnectPosts(postsRes.data);
        setConnectError(null);
      } else if (postsRes.error) {
        setConnectError(postsRes.error);
      }

      if (knowledgeRes.ok && knowledgeRes.data) {
        setSources([...knowledgeRes.data, ...DEMO_KNOWLEDGE_CATALOG]);
        setKnowledgeError(null);
      } else if (knowledgeRes.error) {
        setKnowledgeError(knowledgeRes.error);
      }
    } finally {
      setConnectLoading(false);
      setKnowledgeLoading(false);
    }
  }, []);

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;

    let mounted = true;
    client.auth.getUser().then(({ data }) => {
      if (!mounted) return;
      const uid = data.user?.id ?? null;
      setAuthUserId(uid);
      if (uid) {
        void hydrateCloudState(uid);
      }
    });

    const { data: subscription } = client.auth.onAuthStateChange((_event, session) => {
      const uid = session?.user?.id ?? null;
      setAuthUserId(uid);
      void hydrateCloudState(uid);
    });

    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, [hydrateCloudState]);

  const handleGenerate = useCallback(
    async (
      prompt: string,
      allowGeneralDraft = false,
      overrideImages?: ImageAttachment[]
    ) => {
      const activeImages = overrideImages ?? imageAttachments;
      if (isGeneratingRef.current || (!prompt.trim() && activeImages.length === 0)) return;
      isGeneratingRef.current = true;
      setIsGenerating(true);
      setGenerateError(null);
      try {
        const res = await generateResourceRequest({
          prompt,
          selectedSource,
          preferences,
          conversationContext,
          allowGeneralDraft,
          explanationDepth,
          imageAttachments:
            activeImages.length > 0
              ? activeImages.map((img) => ({
                  name: img.name,
                  mimeType: img.mimeType,
                  base64Data: img.base64Data,
                }))
              : null,
        });
        setLastFailedGenerate(null);
        setLastResponse(res);
        setConversationContext((prev) => ({
          grade:
            res.extractedParams?.grade && res.extractedParams.grade !== 'General'
              ? res.extractedParams.grade
              : prev.grade,
          subject:
            res.extractedParams?.subject && res.extractedParams.subject !== 'General'
              ? res.extractedParams.subject
              : prev.subject,
          board:
            res.extractedParams?.board && res.extractedParams.board !== 'General'
              ? res.extractedParams.board
              : prev.board,
          textbook: res.extractedParams?.textbook || prev.textbook,
          chaptersOrTopics: res.extractedParams?.chaptersOrTopics || prev.chaptersOrTopics,
          preferredLanguage: res.extractedParams?.language || prev.preferredLanguage,
          preferredDepth: explanationDepth,
          documentType: res.extractedParams?.documentType || prev.documentType,
          totalMarks: res.extractedParams?.totalMarks || prev.totalMarks,
          lastResourceTitle: res.resource?.title || prev.lastResourceTitle,
          recentPrompts: prompt.trim()
            ? [...(prev.recentPrompts || []), prompt.trim()].slice(-4)
            : prev.recentPrompts,
        }));
        if (res.status === 'ready' && res.resource) {
          setActiveResource(res.resource);
          setSessionResources((prev) => [res.resource!, ...prev]);
          setLearningProgress((prev) => {
            const next = applyTopicExplored(prev, res.resource!);
            void syncTopicMasteryToSupabase(next);
            void syncQuestionHistoryToSupabase({
              prompt,
              resource: res.resource!,
              hadImages: activeImages.length > 0,
              progressConsent: next.consentTrackProgress,
            });
            return next;
          });
          void syncResourceToSupabase(res.resource);
          setActiveScreen('preview');
        }
      } catch (err) {
        setLastFailedGenerate({ prompt, allowGeneralDraft, imageAttachments: activeImages });
        if (err instanceof ApiError) {
          setGenerateError({
            message: err.message,
            retryable: err.retryable,
            code: err.code,
          });
        } else {
          setGenerateError({
            message:
              'Unable to reach Edvanta AI right now. Your prompt and photos have been preserved.',
            retryable: true,
          });
        }
      } finally {
        isGeneratingRef.current = false;
        setIsGenerating(false);
      }
    },
    [selectedSource, preferences, conversationContext, explanationDepth, imageAttachments]
  );

  const handleRetryGenerate = useCallback(async () => {
    if (!lastFailedGenerate) return;
    await handleGenerate(
      lastFailedGenerate.prompt,
      lastFailedGenerate.allowGeneralDraft,
      lastFailedGenerate.imageAttachments
    );
  }, [handleGenerate, lastFailedGenerate]);

  const handleRevise = useCallback(
    async (instruction: string): Promise<boolean> => {
      if (!activeResource || isRevisingRef.current || !instruction.trim()) return false;
      isRevisingRef.current = true;
      setIsRevising(true);
      setReviseError(null);
      try {
        const res = await reviseResourceRequest({
          currentResource: activeResource,
          instruction,
        });
        setLastFailedRevision(null);
        if (res.resource) {
          setActiveResource(res.resource);
          setSessionResources((prev) =>
            prev.map((item) => (item.id === res.resource!.id ? res.resource! : item))
          );
          void syncResourceToSupabase(res.resource);
        }
        return true;
      } catch (err) {
        setLastFailedRevision(instruction);
        if (err instanceof ApiError) {
          setReviseError({
            message: err.message,
            retryable: err.retryable,
            code: err.code,
          });
        } else {
          setReviseError({
            message:
              'Unable to apply your revision right now. Your existing resource has been preserved.',
            retryable: true,
          });
        }
        return false;
      } finally {
        isRevisingRef.current = false;
        setIsRevising(false);
      }
    },
    [activeResource]
  );

  const handleRetryRevise = useCallback(async () => {
    if (!lastFailedRevision) return;
    await handleRevise(lastFailedRevision);
  }, [handleRevise, lastFailedRevision]);

  const handleUpdateResource = useCallback((updated: AcademicResource) => {
    setActiveResource(updated);
    setSessionResources((prev) =>
      prev.map((item) => (item.id === updated.id ? updated : item))
    );
  }, []);

  const handleAddStagedSource = useCallback(
    async (newSrc: KnowledgeSource, file?: File | null): Promise<boolean> => {
      setKnowledgeError(null);
      if (authUserId) {
        const res = await uploadKnowledgeSourceDb(newSrc, file);
        if (!res.ok || !res.data) {
          setKnowledgeError(res.error || 'Unable to save curriculum source to cloud.');
          return false;
        }
        setSources((prev) => [res.data!, ...prev]);
        return true;
      }

      setSources((prev) => [newSrc, ...prev]);
      return true;
    },
    [authUserId]
  );

  const handleSelectForWorkspace = useCallback((source: KnowledgeSource) => {
    setSelectedSource(source);
    setLastResponse(null);
    setActiveScreen('workspace');
  }, []);

  const handleToggleVote = useCallback(
    async (postId: string) => {
      const target = connectPosts.find((p) => p.id === postId);
      if (!target) return;
      const previouslyVoted = target.hasVoted;

      setConnectPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          const nextVoted = !p.hasVoted;
          return {
            ...p,
            hasVoted: nextVoted,
            votes: Math.max(0, p.votes + (nextVoted ? 1 : -1)),
          };
        })
      );

      if (authUserId && !target.isDemo) {
        const res = await togglePostVoteDb(postId, previouslyVoted);
        if (!res.ok) {
          // Roll back optimistic vote
          setConnectPosts((prev) =>
            prev.map((p) => (p.id === postId ? target : p))
          );
          setConnectError(res.error || 'Unable to update vote.');
        }
      }
    },
    [connectPosts, authUserId]
  );

  const handleAddComment = useCallback(
    async (postId: string, authorName: string, text: string) => {
      if (authUserId) {
        const res = await addCommunityCommentDb({
          postId,
          authorName,
          authorRole: preferences.learningMode === 'learner' ? 'Learner' : 'Educator',
          text,
        });
        if (!res.ok || !res.data) {
          setConnectError(res.error || 'Unable to post reply.');
          return;
        }
        setConnectPosts((prev) =>
          prev.map((p) =>
            p.id === postId ? { ...p, comments: [...p.comments, res.data!] } : p
          )
        );
        return;
      }

      setConnectPosts((prev) =>
        prev.map((p) => {
          if (p.id !== postId) return p;
          return {
            ...p,
            comments: [
              ...p.comments,
              {
                id: `c-${Date.now()}`,
                authorName,
                authorRole: 'Educator (Session Preview)',
                text,
                createdAt: 'Just now',
              },
            ],
          };
        })
      );
    },
    [authUserId, preferences.learningMode]
  );

  const handleCreatePost = useCallback(
    async (post: ConnectPost): Promise<boolean> => {
      setConnectError(null);
      if (authUserId) {
        const res = await createCommunityPostDb(post);
        if (!res.ok || !res.data) {
          setConnectError(res.error || 'Unable to publish community post.');
          return false;
        }
        setConnectPosts((prev) => [res.data!, ...prev]);
        return true;
      }

      setConnectPosts((prev) => [post, ...prev]);
      return true;
    },
    [authUserId]
  );

  const handleReportPost = useCallback(
    async (report: ContentReport) => {
      setReports((prev) => [report, ...prev]);
      if (authUserId) {
        const res = await reportCommunityPostDb({
          postId: report.postId,
          reason: report.reason,
          details: report.details,
        });
        if (!res.ok) {
          setConnectError(res.error || 'Unable to submit moderation report.');
        }
      }
    },
    [authUserId]
  );

  const handleSavePreferences = useCallback(
    (next: TeacherPreferences) => {
      setPreferences(next);
      savePreferences(next);
      if (next.preferredDepth) {
        setExplanationDepth(next.preferredDepth);
      }
      if (authUserId) {
        void syncPreferencesToSupabase(next);
      }
    },
    [authUserId]
  );

  const handleClearPreferences = useCallback(() => {
    clearPreferences();
    setPreferences(DEFAULT_PREFERENCES);
    setExplanationDepth(DEFAULT_PREFERENCES.preferredDepth || 'school');
    if (authUserId) {
      void syncPreferencesToSupabase(DEFAULT_PREFERENCES);
    }
  }, [authUserId]);

  const handleToggleLearningConsent = useCallback(
    (enabled: boolean) => {
      setLearningProgress((prev) => {
        const next: LearningProgressState = {
          ...prev,
          consentTrackProgress: enabled,
        };
        persistLearningProgress(next);
        if (authUserId) {
          void syncLearningConsentToSupabase(enabled);
        }
        return next;
      });
    },
    [authUserId]
  );

  const handleClearLearningProgress = useCallback(() => {
    const cleared = clearStoredLearningProgress();
    setLearningProgress(cleared);
  }, []);

  const handleRecordQuizAttempt = useCallback((attempt: QuizAttemptSummary) => {
    setLearningProgress((prev) => {
      const next = applyQuizAttempt(prev, attempt);
      void syncQuizAttemptToSupabase(attempt, next.consentTrackProgress);
      void syncTopicMasteryToSupabase(next);
      return next;
    });
  }, []);

  const handleOpenChallenge = useCallback((token: string) => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', `/challenge/${token}`);
    }
    setChallengeToken(token);
  }, []);

  const handleLeaveChallenge = useCallback(() => {
    if (typeof window !== 'undefined') {
      window.history.pushState({}, '', '/');
    }
    setChallengeToken(null);
  }, []);

  const handleStartNewDraft = useCallback(() => {
    setLastResponse(null);
    setGenerateError(null);
    setImageAttachments([]);
    setActiveScreen('workspace');
  }, []);

  if (challengeToken) {
    return (
      <ErrorBoundary>
        <Suspense
          fallback={
            <div className="min-h-screen bg-[#FAF9F6] flex items-center justify-center p-6 text-sm text-[#4B556B]">
              Loading Challenge Card...
            </div>
          }
        >
          <ChallengeShareScreen
            shareToken={challengeToken}
            onBackHome={handleLeaveChallenge}
            onExploreTopicInAi={(topicPrompt) => {
              handleLeaveChallenge();
              setActiveScreen('workspace');
              void handleGenerate(topicPrompt, false);
            }}
          />
        </Suspense>
      </ErrorBoundary>
    );
  }

  return (
    <ErrorBoundary>
      <div className="min-h-screen overflow-x-hidden bg-[#FAF9F6] text-[#111C35]">
        <NavigationShell
          activeScreen={activeScreen}
          onNavigate={setActiveScreen}
          hasActiveResource={Boolean(activeResource)}
          onStartNewDraft={handleStartNewDraft}
        />

        {(activeScreen === 'workspace' || activeScreen === 'visuals') && (
          <div className="no-print border-b border-[#E5E2DA] bg-white/80">
            <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2 sm:px-6">
              <button
                type="button"
                onClick={() => setActiveScreen('workspace')}
                className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  activeScreen === 'workspace'
                    ? 'bg-[#111C35] text-white'
                    : 'text-[#4B556B] hover:bg-[#FAF9F6] hover:text-[#111C35]'
                }`}
              >
                Ask AI Workspace
              </button>
              <button
                type="button"
                onClick={() => setActiveScreen('visuals')}
                className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  activeScreen === 'visuals'
                    ? 'bg-[#111C35] text-white'
                    : 'text-[#4B556B] hover:bg-[#FAF9F6] hover:text-[#111C35]'
                }`}
              >
                Visual Explorer
              </button>
            </div>
          </div>
        )}

        {(activeScreen === 'learning' || activeScreen === 'profile') && (
          <div className="no-print border-b border-[#E5E2DA] bg-white/80">
            <div className="mx-auto flex max-w-6xl items-center gap-2 px-4 py-2 sm:px-6">
              <button
                type="button"
                onClick={() => setActiveScreen('learning')}
                className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  activeScreen === 'learning'
                    ? 'bg-[#111C35] text-white'
                    : 'text-[#4B556B] hover:bg-[#FAF9F6] hover:text-[#111C35]'
                }`}
              >
                My Learning &amp; Quizzes
              </button>
              <button
                type="button"
                onClick={() => setActiveScreen('profile')}
                className={`min-h-[36px] rounded-lg px-3 py-1 text-xs font-semibold transition-colors ${
                  activeScreen === 'profile'
                    ? 'bg-[#111C35] text-white'
                    : 'text-[#4B556B] hover:bg-[#FAF9F6] hover:text-[#111C35]'
                }`}
              >
                Profile, Plan &amp; Sync
              </button>
            </div>
          </div>
        )}

        <main>
          <Suspense
            fallback={
              <div className="mx-auto max-w-4xl px-4 py-12 text-center text-sm text-[#4B556B]">
                Loading view...
              </div>
            }
          >
          {activeScreen === 'workspace' && (
            <WorkspaceScreen
              preferences={preferences}
              explanationDepth={explanationDepth}
              onChangeDepth={setExplanationDepth}
              selectedSource={selectedSource}
              sources={sources}
              onSelectSource={setSelectedSource}
              imageAttachments={imageAttachments}
              onChangeImages={setImageAttachments}
              onNavigate={setActiveScreen}
              onGenerate={handleGenerate}
              onRetryGenerate={handleRetryGenerate}
              isGenerating={isGenerating}
              errorState={generateError}
              lastResponse={lastResponse}
              sessionResources={sessionResources}
              onOpenResource={(res) => {
                setActiveResource(res);
                setActiveScreen('preview');
              }}
              systemHealth={systemHealth}
            />
          )}

          {activeScreen === 'visuals' && (
            <VisualExplorerScreen
              sessionResources={sessionResources}
              onAskAiAboutVisual={(visualPrompt) => {
                setActiveScreen('workspace');
                void handleGenerate(visualPrompt, false);
              }}
              onOpenResource={(res) => {
                setActiveResource(res);
                setActiveScreen('preview');
              }}
            />
          )}

          {activeScreen === 'learning' && (
            <MyLearningScreen
              progress={learningProgress}
              preferences={preferences}
              onToggleConsent={handleToggleLearningConsent}
              onClearProgress={handleClearLearningProgress}
              onRecordQuizAttempt={handleRecordQuizAttempt}
              onAskAiTopic={(topicPrompt) => {
                setActiveScreen('workspace');
                void handleGenerate(topicPrompt, false);
              }}
              onOpenChallenge={handleOpenChallenge}
            />
          )}

          {activeScreen === 'preview' && (
            <ResourcePreviewScreen
              resource={activeResource}
              onUpdateResource={handleUpdateResource}
              onRevise={handleRevise}
              onRetryRevise={handleRetryRevise}
              isRevising={isRevising}
              reviseError={reviseError}
              onBackToWorkspace={() => setActiveScreen('workspace')}
              onQuizCompleted={handleRecordQuizAttempt}
              onOpenMyLearning={() => setActiveScreen('learning')}
              onOpenChallenge={handleOpenChallenge}
            />
          )}

          {activeScreen === 'knowledge' && (
            <KnowledgeScreen
              sources={sources}
              onAddStagedSource={handleAddStagedSource}
              selectedSourceId={selectedSource?.id ?? null}
              onSelectForWorkspace={handleSelectForWorkspace}
              isCloudBacked={Boolean(authUserId)}
              isLoading={knowledgeLoading}
              uploadError={knowledgeError}
              onClearUploadError={() => setKnowledgeError(null)}
            />
          )}

          {activeScreen === 'connect' && (
            <ConnectScreen
              posts={connectPosts}
              onToggleVote={handleToggleVote}
              onAddComment={handleAddComment}
              onCreatePost={handleCreatePost}
              onReportPost={handleReportPost}
              preferences={preferences}
              isCloudBacked={Boolean(authUserId)}
              isLoading={connectLoading}
              errorBanner={connectError}
              onDismissError={() => setConnectError(null)}
            />
          )}

          {activeScreen === 'profile' && (
            <ProfileScreen
              preferences={preferences}
              onSavePreferences={handleSavePreferences}
              onClearPreferences={handleClearPreferences}
              systemHealth={systemHealth}
            />
          )}
          </Suspense>
        </main>
      </div>
    </ErrorBoundary>
  );
}
