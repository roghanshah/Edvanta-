import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import type {
  AcademicResource,
  ConnectCategory,
  ConnectComment,
  ConnectPost,
  CopyrightStatus,
  IdeaLifecycleStage,
  KnowledgeSource,
  LearningProgressState,
  QuizAttemptSummary,
  TeacherPreferences,
  TopicMasteryRecord,
} from '../types/edvanta';
import { DEFAULT_PREFERENCES } from '../services/preferencesService';

let browserClient: SupabaseClient | null = null;

export interface SyncResult<T = void> {
  ok: boolean;
  data?: T;
  error?: string;
}

export interface HydratedWorkspaceData {
  preferences?: Partial<TeacherPreferences>;
  consentTrackProgress?: boolean;
  resources: AcademicResource[];
  topicsExplored: TopicMasteryRecord[];
  quizHistory: QuizAttemptSummary[];
}

export const ALLOWED_KNOWLEDGE_MIME_TYPES = [
  'application/pdf',
  'text/plain',
  'image/png',
  'image/jpeg',
  'image/webp',
] as const;

export const MAX_KNOWLEDGE_FILE_BYTES = 15 * 1024 * 1024; // 15 MB

export function validateKnowledgeUploadFile(file: File): SyncResult {
  if (!file) return { ok: false, error: 'No file selected.' };
  if (file.size > MAX_KNOWLEDGE_FILE_BYTES) {
    return {
      ok: false,
      error: `File "${file.name}" exceeds the 15 MB upload limit.`,
    };
  }
  const lower = file.name.toLowerCase();
  const hasAllowedExt =
    lower.endsWith('.pdf') ||
    lower.endsWith('.txt') ||
    lower.endsWith('.png') ||
    lower.endsWith('.jpg') ||
    lower.endsWith('.jpeg') ||
    lower.endsWith('.webp');

  const isAllowedMime =
    !file.type ||
    (ALLOWED_KNOWLEDGE_MIME_TYPES as readonly string[]).includes(file.type);

  if (!isAllowedMime && !hasAllowedExt) {
    return {
      ok: false,
      error: 'Only PDF, TXT, PNG, JPG, and WebP files are allowed for educational sources.',
    };
  }
  return { ok: true };
}

export function isSupabaseBrowserConfigured(): boolean {
  const url = import.meta.env.VITE_SUPABASE_URL?.trim();
  const key = import.meta.env.VITE_SUPABASE_ANON_KEY?.trim();
  return Boolean(url && key);
}

export function getSupabaseBrowserClient(): SupabaseClient | null {
  if (!isSupabaseBrowserConfigured()) return null;
  if (browserClient) return browserClient;

  browserClient = createClient(
    import.meta.env.VITE_SUPABASE_URL!.trim(),
    import.meta.env.VITE_SUPABASE_ANON_KEY!.trim(),
    {
      auth: {
        persistSession: true,
        autoRefreshToken: true,
      },
    }
  );
  return browserClient;
}

export async function getActiveSupabaseUser(): Promise<User | null> {
  const client = getSupabaseBrowserClient();
  if (!client) return null;
  try {
    const { data } = await client.auth.getUser();
    return data.user ?? null;
  } catch {
    return null;
  }
}

export async function hydrateUserWorkspaceFromSupabase(
  userId: string
): Promise<SyncResult<HydratedWorkspaceData>> {
  const client = getSupabaseBrowserClient();
  if (!client || !userId) {
    return { ok: false, error: 'Supabase not configured.' };
  }

  try {
    const [
      profileRes,
      consentRes,
      resourcesRes,
      sessionsRes,
      quizzesRes,
      weakTopicsRes,
    ] = await Promise.all([
      client
        .from('teacher_profiles')
        .select(
          'display_name, default_board, default_grade, default_subject, preferred_language, preferred_depth'
        )
        .eq('user_id', userId)
        .maybeSingle(),
      client
        .from('permissions_consent')
        .select('consent_type, granted, recorded_at')
        .eq('user_id', userId)
        .order('recorded_at', { ascending: false })
        .limit(20),
      client
        .from('generated_resources')
        .select('id, content_json, updated_at, created_at')
        .eq('owner_id', userId)
        .order('created_at', { ascending: false })
        .limit(25),
      client
        .from('learning_sessions')
        .select('topic_key, topic, subject, grade, explored_count, updated_at')
        .eq('user_id', userId)
        .order('updated_at', { ascending: false })
        .limit(50),
      client
        .from('quiz_attempts')
        .select(
          'id, quiz_id, topic, subject, grade, difficulty, score, total, accuracy_percent, weak_concepts, completed_at'
        )
        .eq('user_id', userId)
        .order('completed_at', { ascending: false })
        .limit(50),
      client
        .from('weak_topics')
        .select('topic_key, concept, needs_review')
        .eq('user_id', userId)
        .eq('needs_review', true),
    ]);

    const latestConsent = new Map<string, boolean>();
    if (!consentRes.error && Array.isArray(consentRes.data)) {
      for (const row of consentRes.data) {
        if (typeof row.consent_type === 'string' && !latestConsent.has(row.consent_type)) {
          latestConsent.set(row.consent_type, Boolean(row.granted));
        }
      }
    }

    const preferences: Partial<TeacherPreferences> | undefined =
      !profileRes.error && profileRes.data
        ? {
            displayName: profileRes.data.display_name || '',
            defaultBoard: profileRes.data.default_board || DEFAULT_PREFERENCES.defaultBoard,
            defaultGrade: profileRes.data.default_grade || DEFAULT_PREFERENCES.defaultGrade,
            defaultSubject:
              profileRes.data.default_subject || DEFAULT_PREFERENCES.defaultSubject,
            preferredLanguage:
              profileRes.data.preferred_language === 'Urdu' ||
              profileRes.data.preferred_language === 'Bilingual'
                ? profileRes.data.preferred_language
                : 'English',
            preferredDepth:
              profileRes.data.preferred_depth === 'exam' ||
              profileRes.data.preferred_depth === 'university'
                ? profileRes.data.preferred_depth
                : 'school',
            consentRemember: latestConsent.get('remember_preferences') ?? true,
          }
        : undefined;

    const resources: AcademicResource[] =
      !resourcesRes.error && Array.isArray(resourcesRes.data)
        ? resourcesRes.data
            .map((row) => row.content_json as AcademicResource)
            .filter((item) => Boolean(item && item.id && item.title))
        : [];

    const weakByTopic = new Map<string, string[]>();
    if (!weakTopicsRes.error && Array.isArray(weakTopicsRes.data)) {
      for (const row of weakTopicsRes.data) {
        if (!row.topic_key || !row.concept) continue;
        const existing = weakByTopic.get(row.topic_key) || [];
        if (!existing.includes(row.concept)) {
          existing.push(row.concept);
        }
        weakByTopic.set(row.topic_key, existing);
      }
    }

    const quizHistory: QuizAttemptSummary[] =
      !quizzesRes.error && Array.isArray(quizzesRes.data)
        ? quizzesRes.data.map((row) => ({
            id: String(row.id || `quiz-${Date.now()}`),
            quizId: String(row.quiz_id || ''),
            topic: String(row.topic || 'Topic'),
            subject: String(row.subject || 'General'),
            grade: String(row.grade || 'General'),
            difficulty:
              row.difficulty === 'Easy' || row.difficulty === 'Hard' ? row.difficulty : 'Medium',
            score: Number(row.score) || 0,
            total: Math.max(1, Number(row.total) || 1),
            accuracyPercent: Number(row.accuracy_percent) || 0,
            weakConcepts: Array.isArray(row.weak_concepts)
              ? row.weak_concepts.map(String)
              : [],
            completedAt: String(row.completed_at || new Date().toISOString()),
          }))
        : [];

    const topicsExplored: TopicMasteryRecord[] =
      !sessionsRes.error && Array.isArray(sessionsRes.data)
        ? sessionsRes.data.map((row) => {
            const key = String(row.topic_key);
            const matchingQuizzes = quizHistory.filter(
              (q) =>
                `${q.subject.toLowerCase()}::${q.topic.toLowerCase()}` === key ||
                q.topic.toLowerCase() === String(row.topic).toLowerCase()
            );
            const scores = matchingQuizzes.map((q) => q.accuracyPercent);
            const weakConcepts = Array.from(
              new Set([
                ...(weakByTopic.get(key) || []),
                ...matchingQuizzes.flatMap((q) => q.weakConcepts),
              ])
            );
            return {
              key,
              topic: String(row.topic || 'General Topic'),
              subject: String(row.subject || 'General'),
              grade: String(row.grade || 'General'),
              exploredCount: Number(row.explored_count) || 1,
              quizAttempts: matchingQuizzes.length,
              bestScorePercent: scores.length > 0 ? Math.max(...scores) : null,
              latestScorePercent: scores.length > 0 ? scores[0] : null,
              weakConcepts,
              lastActivityAt: String(row.updated_at || new Date().toISOString()),
            };
          })
        : [];

    return {
      ok: true,
      data: {
        preferences,
        consentTrackProgress: latestConsent.get('track_learning_progress'),
        resources,
        topicsExplored,
        quizHistory,
      },
    };
  } catch (err) {
    console.warn('Workspace hydration failed:', err);
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to hydrate cloud workspace.',
    };
  }
}

export async function syncPreferencesToSupabase(
  prefs: TeacherPreferences
): Promise<SyncResult> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  try {
    const user = await getActiveSupabaseUser();
    if (!user) return { ok: false, error: 'Not signed in.' };

    const { error: profileError } = await client.from('teacher_profiles').upsert(
      {
        user_id: user.id,
        display_name: prefs.displayName.trim() || 'Educator',
        default_board: prefs.defaultBoard,
        default_grade: prefs.defaultGrade,
        default_subject: prefs.defaultSubject,
        preferred_language: prefs.preferredLanguage,
        preferred_depth: prefs.preferredDepth || 'school',
        updated_at: new Date().toISOString(),
      },
      { onConflict: 'user_id' }
    );

    if (profileError) {
      return { ok: false, error: profileError.message };
    }

    await client.from('permissions_consent').insert({
      user_id: user.id,
      consent_type: 'remember_preferences',
      granted: Boolean(prefs.consentRemember),
      license_terms: 'Classroom profile defaults sync',
    });

    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to sync preferences.',
    };
  }
}

export async function syncLearningConsentToSupabase(granted: boolean): Promise<SyncResult> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false };
  try {
    const user = await getActiveSupabaseUser();
    if (!user) return { ok: false };
    const { error } = await client.from('permissions_consent').insert({
      user_id: user.id,
      consent_type: 'track_learning_progress',
      granted,
      license_terms: 'Topic mastery and adaptive quiz tracking consent',
    });
    return { ok: !error, error: error?.message };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Failed to record learning consent.',
    };
  }
}

export async function syncResourceToSupabase(resource: AcademicResource): Promise<boolean> {
  const client = getSupabaseBrowserClient();
  if (!client) return false;
  try {
    const user = await getActiveSupabaseUser();
    if (!user) return false;
    const { error } = await client.from('generated_resources').insert({
      owner_id: user.id,
      title: resource.title,
      document_type: resource.extractedParams.documentType || resource.renderFormat,
      grade: resource.extractedParams.grade,
      subject: resource.extractedParams.subject,
      board: resource.extractedParams.board,
      grounding_level: resource.groundingLevel,
      content_json: resource,
    });
    if (error) {
      console.warn('syncResourceToSupabase error:', error.message);
    }
    return !error;
  } catch {
    return false;
  }
}

export async function syncQuestionHistoryToSupabase(params: {
  prompt: string;
  resource: AcademicResource;
  hadImages: boolean;
  progressConsent: boolean;
}): Promise<boolean> {
  if (!params.progressConsent) return false;
  const client = getSupabaseBrowserClient();
  if (!client) return false;
  try {
    const user = await getActiveSupabaseUser();
    if (!user) return false;
    const { error } = await client.from('question_history').insert({
      user_id: user.id,
      prompt: params.prompt.slice(0, 2000) || params.resource.title,
      intent: params.resource.intent,
      subject: params.resource.extractedParams.subject || 'General',
      grade: params.resource.extractedParams.grade || 'General',
      render_format: params.resource.renderFormat,
      had_images: params.hadImages,
      resource_json: params.resource,
    });
    if (error) {
      console.warn('syncQuestionHistoryToSupabase error:', error.message);
    }
    return !error;
  } catch {
    return false;
  }
}

export async function syncQuizAttemptToSupabase(
  attempt: QuizAttemptSummary,
  progressConsent: boolean
): Promise<boolean> {
  if (!progressConsent) return false;
  const client = getSupabaseBrowserClient();
  if (!client) return false;
  try {
    const user = await getActiveSupabaseUser();
    if (!user) return false;
    const { error } = await client.from('quiz_attempts').insert({
      user_id: user.id,
      quiz_id: attempt.quizId,
      topic: attempt.topic,
      subject: attempt.subject,
      grade: attempt.grade,
      difficulty: attempt.difficulty,
      score: attempt.score,
      total: attempt.total,
      accuracy_percent: attempt.accuracyPercent,
      weak_concepts: attempt.weakConcepts,
      completed_at: attempt.completedAt,
    });

    if (attempt.weakConcepts.length > 0) {
      const topicKey = `${attempt.subject.toLowerCase()}::${attempt.topic.toLowerCase()}`;
      await client.from('weak_topics').upsert(
        {
          user_id: user.id,
          topic_key: topicKey,
          concept: attempt.weakConcepts.slice(0, 3).join('; '),
          subject: attempt.subject,
          topic: attempt.topic,
          latest_score: attempt.accuracyPercent,
          needs_review: attempt.accuracyPercent < 75,
          updated_at: attempt.completedAt,
        },
        { onConflict: 'user_id,topic_key' }
      );
    }

    if (error) {
      console.warn('syncQuizAttemptToSupabase error:', error.message);
    }
    return !error;
  } catch {
    return false;
  }
}

export async function syncTopicMasteryToSupabase(state: LearningProgressState): Promise<boolean> {
  if (!state.consentTrackProgress) return false;
  const client = getSupabaseBrowserClient();
  if (!client) return false;
  try {
    const user = await getActiveSupabaseUser();
    if (!user) return false;
    if (state.topicsExplored.length === 0) return false;

    const sessionRows = state.topicsExplored.slice(0, 30).map((t) => ({
      user_id: user.id,
      topic_key: t.key,
      topic: t.topic,
      subject: t.subject,
      grade: t.grade,
      explored_count: t.exploredCount,
      updated_at: t.lastActivityAt,
    }));

    const { error } = await client
      .from('learning_sessions')
      .upsert(sessionRows, { onConflict: 'user_id,topic_key' });

    const weakRows = state.topicsExplored
      .filter((t) => t.weakConcepts.length > 0)
      .slice(0, 25)
      .map((t) => ({
        user_id: user.id,
        topic_key: t.key,
        concept: t.weakConcepts.slice(0, 3).join('; '),
        subject: t.subject,
        topic: t.topic,
        latest_score: t.latestScorePercent,
        needs_review: t.latestScorePercent === null || t.latestScorePercent < 75,
        updated_at: t.lastActivityAt,
      }));

    if (weakRows.length > 0) {
      await client
        .from('weak_topics')
        .upsert(weakRows, { onConflict: 'user_id,topic_key' });
    }

    if (error) {
      console.warn('syncTopicMasteryToSupabase error:', error.message);
    }
    return !error;
  } catch {
    return false;
  }
}

// ============================================================
// EDVANTA CONNECT (COMMUNITY) DATABASE OPERATIONS
// ============================================================

export async function fetchCommunityPostsDb(
  currentUserId: string | null
): Promise<SyncResult<ConnectPost[]>> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  try {
    const { data: postRows, error: postError } = await client
      .from('community_posts')
      .select(
        'id, author_id, author_name, author_location, category, title, body, grade_subject, lifecycle_stage, ai_summary_note, attribution_license, created_at'
      )
      .eq('is_hidden', false)
      .order('created_at', { ascending: false })
      .limit(50);

    if (postError) {
      return { ok: false, error: postError.message };
    }
    if (!postRows || postRows.length === 0) {
      return { ok: true, data: [] };
    }

    const postIds = postRows.map((p) => String(p.id));
    const [commentsRes, votesRes] = await Promise.all([
      client
        .from('comments')
        .select('id, post_id, author_name, author_role, body, created_at')
        .in('post_id', postIds)
        .eq('is_hidden', false)
        .order('created_at', { ascending: true }),
      client.from('votes').select('post_id, user_id').in('post_id', postIds),
    ]);

    const commentsByPost = new Map<string, ConnectComment[]>();
    if (!commentsRes.error && Array.isArray(commentsRes.data)) {
      for (const c of commentsRes.data) {
        const pid = String(c.post_id);
        const list = commentsByPost.get(pid) || [];
        list.push({
          id: String(c.id),
          authorName: String(c.author_name || 'Educator'),
          authorRole: String(c.author_role || 'Educator'),
          text: String(c.body || ''),
          createdAt: c.created_at
            ? new Date(String(c.created_at)).toLocaleDateString()
            : 'Recently',
        });
        commentsByPost.set(pid, list);
      }
    }

    const voteCounts = new Map<string, number>();
    const userVoted = new Set<string>();
    if (!votesRes.error && Array.isArray(votesRes.data)) {
      for (const v of votesRes.data) {
        const pid = String(v.post_id);
        voteCounts.set(pid, (voteCounts.get(pid) || 0) + 1);
        if (currentUserId && String(v.user_id) === currentUserId) {
          userVoted.add(pid);
        }
      }
    }

    const posts: ConnectPost[] = postRows.map((p) => {
      const pid = String(p.id);
      return {
        id: pid,
        category: (p.category as ConnectCategory) || 'Classroom Ideas',
        title: String(p.title),
        body: String(p.body),
        authorName: String(p.author_name || 'Educator'),
        authorLocation: String(p.author_location || 'Community'),
        gradeSubject: String(p.grade_subject || 'General Curriculum'),
        lifecycleStage: (p.lifecycle_stage as IdeaLifecycleStage) || 'Proposed',
        aiSummaryNote: p.ai_summary_note ? String(p.ai_summary_note) : null,
        votes: voteCounts.get(pid) || 0,
        hasVoted: userVoted.has(pid),
        comments: commentsByPost.get(pid) || [],
        attributionLicense: String(p.attribution_license || 'CC BY-NC 4.0'),
        createdAt: p.created_at
          ? new Date(String(p.created_at)).toLocaleDateString()
          : 'Recently',
        isDemo: false,
      };
    });

    return { ok: true, data: posts };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to load community posts.',
    };
  }
}

export async function createCommunityPostDb(
  post: ConnectPost
): Promise<SyncResult<ConnectPost>> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  try {
    const user = await getActiveSupabaseUser();
    if (!user) return { ok: false, error: 'Sign in required to publish posts.' };

    const { data, error } = await client
      .from('community_posts')
      .insert({
        author_id: user.id,
        author_name: post.authorName,
        author_location: post.authorLocation,
        category: post.category,
        title: post.title,
        body: post.body,
        grade_subject: post.gradeSubject,
        lifecycle_stage: 'Proposed',
        attribution_license: post.attributionLicense,
      })
      .select('id, created_at')
      .single();

    if (error || !data) {
      return { ok: false, error: error?.message || 'Failed to publish post.' };
    }

    await client.from('votes').insert({ post_id: data.id, user_id: user.id });

    return {
      ok: true,
      data: {
        ...post,
        id: String(data.id),
        votes: 1,
        hasVoted: true,
        isDemo: false,
        createdAt: data.created_at
          ? new Date(String(data.created_at)).toLocaleDateString()
          : 'Just now',
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save post.',
    };
  }
}

export async function togglePostVoteDb(
  postId: string,
  currentlyVoted: boolean
): Promise<SyncResult> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  try {
    const user = await getActiveSupabaseUser();
    if (!user) return { ok: false, error: 'Sign in to save community upvotes.' };

    if (currentlyVoted) {
      const { error } = await client
        .from('votes')
        .delete()
        .eq('post_id', postId)
        .eq('user_id', user.id);
      if (error) return { ok: false, error: error.message };
    } else {
      const { error } = await client
        .from('votes')
        .upsert({ post_id: postId, user_id: user.id }, { onConflict: 'post_id,user_id' });
      if (error) return { ok: false, error: error.message };
    }
    return { ok: true };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to update vote.',
    };
  }
}

export async function addCommunityCommentDb(params: {
  postId: string;
  authorName: string;
  authorRole: string;
  text: string;
}): Promise<SyncResult<ConnectComment>> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  try {
    const user = await getActiveSupabaseUser();
    if (!user) return { ok: false, error: 'Sign in required to post replies.' };

    const { data, error } = await client
      .from('comments')
      .insert({
        post_id: params.postId,
        author_id: user.id,
        author_name: params.authorName,
        author_role: params.authorRole,
        body: params.text,
      })
      .select('id, created_at')
      .single();

    if (error || !data) {
      return { ok: false, error: error?.message || 'Unable to save reply.' };
    }

    return {
      ok: true,
      data: {
        id: String(data.id),
        authorName: params.authorName,
        authorRole: params.authorRole,
        text: params.text,
        createdAt: data.created_at
          ? new Date(String(data.created_at)).toLocaleDateString()
          : 'Just now',
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to post reply.',
    };
  }
}

export async function reportCommunityPostDb(params: {
  postId: string;
  reason: string;
  details: string;
}): Promise<SyncResult> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  try {
    const user = await getActiveSupabaseUser();
    if (!user) return { ok: false, error: 'Sign in required to submit reports.' };
    const { error } = await client.from('reports').insert({
      reporter_id: user.id,
      post_id: params.postId,
      reason: params.reason,
      details: params.details,
    });
    return { ok: !error, error: error?.message };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to submit report.',
    };
  }
}

// ============================================================
// KNOWLEDGE LIBRARY DATABASE & STORAGE OPERATIONS
// ============================================================

export async function fetchKnowledgeSourcesDb(): Promise<SyncResult<KnowledgeSource[]>> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  try {
    const { data: rows, error } = await client
      .from('textbooks')
      .select(
        'id, board, publisher, grade, subject, title, edition, publication_year, total_chapters, copyright_status, verification_status'
      )
      .order('created_at', { ascending: false })
      .limit(50);

    if (error) {
      return { ok: false, error: error.message };
    }
    if (!rows || rows.length === 0) {
      return { ok: true, data: [] };
    }

    const mapped: KnowledgeSource[] = rows.map((row) => {
      const total = Math.max(1, Number(row.total_chapters) || 1);
      return {
        id: String(row.id),
        board: String(row.board || 'Unspecified Board'),
        publisher: String(row.publisher || 'Educator Upload'),
        grade: String(row.grade || 'General'),
        subject: String(row.subject || 'General'),
        textbookTitle: String(row.title || 'Untitled Textbook'),
        edition: String(row.edition || 'Standard Edition'),
        publicationYear: Number(row.publication_year) || new Date().getFullYear(),
        totalChapters: total,
        chapters: [],
        missingChapters: Array.from({ length: total }, (_, i) => i + 1),
        sourceReference: 'Saved in your private Supabase Knowledge Library',
        copyrightStatus:
          (row.copyright_status as CopyrightStatus) || 'Open / Government Curriculum',
        permissionNote:
          row.verification_status === 'Verified'
            ? 'Verified curriculum source.'
            : 'Saved to your private Knowledge Library. Status remains Uploaded until a reviewer verifies chapter coverage.',
        ocrStatus: 'Not started',
        verificationStatus:
          row.verification_status === 'Verified' ||
          row.verification_status === 'Awaiting review' ||
          row.verification_status === 'Incomplete' ||
          row.verification_status === 'Processing' ||
          row.verification_status === 'Rights not cleared' ||
          row.verification_status === 'Rejected'
            ? row.verification_status
            : 'Uploaded',
        reviewerName: null,
        reviewDate: null,
        isDemo: false,
      };
    });

    return { ok: true, data: mapped };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to fetch cloud knowledge library.',
    };
  }
}

export async function uploadKnowledgeSourceDb(
  source: KnowledgeSource,
  file?: File | null
): Promise<SyncResult<KnowledgeSource>> {
  const client = getSupabaseBrowserClient();
  if (!client) return { ok: false, error: 'Supabase not configured.' };
  try {
    const user = await getActiveSupabaseUser();
    if (!user) return { ok: false, error: 'Sign in required to save sources to cloud.' };

    if (file) {
      const validation = validateKnowledgeUploadFile(file);
      if (!validation.ok) return { ok: false, error: validation.error };
    }

    // Security rule: uploaded sources NEVER start as Verified
    const { data: tbRow, error: tbError } = await client
      .from('textbooks')
      .insert({
        board: source.board,
        publisher: source.publisher,
        grade: source.grade,
        subject: source.subject,
        title: source.textbookTitle,
        edition: source.edition,
        publication_year: source.publicationYear,
        total_chapters: source.totalChapters,
        copyright_status: source.copyrightStatus,
        verification_status: 'Uploaded',
        visibility: 'private',
        uploaded_by: user.id,
      })
      .select('id')
      .single();

    if (tbError || !tbRow) {
      return { ok: false, error: tbError?.message || 'Unable to save source metadata.' };
    }

    let sourceReference = 'Saved to your private Supabase Knowledge Library';
    if (file) {
      const safeName = file.name.replace(/[^A-Za-z0-9._-]/g, '_');
      const storagePath = `${user.id}/${Date.now()}-${safeName}`;
      const { error: uploadErr } = await client.storage
        .from('documents')
        .upload(storagePath, file, {
          contentType: file.type || 'application/octet-stream',
          upsert: false,
        });

      if (!uploadErr) {
        sourceReference = `Private file uploaded: ${file.name}`;
        await client.from('documents').insert({
          owner_id: user.id,
          textbook_id: tbRow.id,
          storage_path: storagePath,
          file_name: file.name,
          mime_type: file.type || 'application/octet-stream',
          size_bytes: file.size,
          rights_attested_by_uploader: true,
        });
      } else {
        sourceReference = `Metadata saved (file storage pending bucket setup: ${file.name})`;
      }
    }

    return {
      ok: true,
      data: {
        ...source,
        id: String(tbRow.id),
        verificationStatus: 'Uploaded',
        sourceReference,
        permissionNote:
          'Saved to your private RLS Knowledge Library with status Uploaded (never automatically Verified).',
        isDemo: false,
      },
    };
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : 'Unable to save source.',
    };
  }
}
