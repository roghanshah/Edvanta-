-- Edvanta & Edvanta Genius PostgreSQL + Row-Level Security (RLS) Schema
-- Covers all 15 original Edvanta core entities + 6 Edvanta Genius learning/sharing entities (21 tables total)
-- with strict user/school RLS policies across every table.

create extension if not exists "pgcrypto";

-- ============================================================
-- SECTION 1: CORE EDVANTA TABLES (15 TABLES)
-- ============================================================

-- 1. Schools
create table if not exists public.schools (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  city text,
  province_or_region text,
  country text not null default 'Pakistan',
  education_board text,
  created_at timestamptz not null default now()
);

-- 2. Users (linked to Supabase auth.users)
create table if not exists public.users (
  id uuid primary key references auth.users(id) on delete cascade,
  email text unique not null,
  role text not null default 'teacher' check (role in ('teacher', 'student', 'reviewer', 'school_admin', 'moderator', 'platform_admin')),
  created_at timestamptz not null default now()
);

-- Trigger function to ensure every auth.users signup gets a public.users row cleanly (prevents FK 23503 failures)
create or replace function public.handle_new_auth_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.users (id, email, role)
  values (new.id, coalesce(new.email, new.id::text || '@edvanta.local'), 'teacher')
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_auth_user();

-- 3. Teacher / Learner Profiles
create table if not exists public.teacher_profiles (
  user_id uuid primary key references public.users(id) on delete cascade,
  display_name text not null,
  school_id uuid references public.schools(id) on delete set null,
  default_board text,
  default_grade text,
  default_subject text,
  preferred_language text not null default 'English' check (preferred_language in ('English', 'Urdu', 'Roman Urdu', 'Bilingual')),
  preferred_depth text not null default 'school' check (preferred_depth in ('school', 'exam', 'university')),
  updated_at timestamptz not null default now()
);

-- 4. Permissions & Consent Records
create table if not exists public.permissions_consent (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  consent_type text not null check (consent_type in ('remember_preferences', 'track_learning_progress', 'non_commercial_community_sharing', 'source_upload_attestation')),
  granted boolean not null,
  license_terms text,
  recorded_at timestamptz not null default now()
);

-- 5. Textbooks
create table if not exists public.textbooks (
  id uuid primary key default gen_random_uuid(),
  board text not null,
  publisher text not null,
  grade text not null,
  subject text not null,
  title text not null,
  edition text not null,
  publication_year integer,
  total_chapters integer not null default 0,
  copyright_status text not null check (copyright_status in ('Open / Government Curriculum', 'Publisher Permission Cleared', 'Rights not cleared', 'Teacher Original (CC BY-NC)')),
  verification_status text not null default 'Uploaded' check (verification_status in ('Uploaded', 'Processing', 'Awaiting review', 'Verified', 'Rejected', 'Incomplete', 'Rights not cleared')),
  visibility text not null default 'private' check (visibility in ('private', 'school', 'public_verified')),
  uploaded_by uuid references public.users(id) on delete set null,
  created_at timestamptz not null default now()
);

-- 6. Chapters
create table if not exists public.chapters (
  id uuid primary key default gen_random_uuid(),
  textbook_id uuid not null references public.textbooks(id) on delete cascade,
  chapter_number integer not null,
  title text not null,
  page_range text,
  ocr_status text not null default 'Not started' check (ocr_status in ('Not started', 'Processing', 'Extracted', 'Partial', 'Failed')),
  verification_status text not null default 'Uploaded' check (verification_status in ('Uploaded', 'Processing', 'Awaiting review', 'Verified', 'Rejected', 'Incomplete', 'Rights not cleared')),
  extracted_text text,
  unique (textbook_id, chapter_number)
);

-- 7. Documents (private uploaded files in Supabase Storage)
create table if not exists public.documents (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  school_id uuid references public.schools(id) on delete set null,
  textbook_id uuid references public.textbooks(id) on delete set null,
  storage_path text not null,
  file_name text not null,
  mime_type text not null,
  size_bytes bigint,
  rights_attested_by_uploader boolean not null default false,
  created_at timestamptz not null default now()
);

-- 8. Source References
create table if not exists public.source_references (
  id uuid primary key default gen_random_uuid(),
  textbook_id uuid not null references public.textbooks(id) on delete cascade,
  document_id uuid references public.documents(id) on delete set null,
  official_url text,
  isbn text,
  attribution_note text not null,
  created_at timestamptz not null default now()
);

-- 9. Verification Records
create table if not exists public.verification_records (
  id uuid primary key default gen_random_uuid(),
  textbook_id uuid not null references public.textbooks(id) on delete cascade,
  chapter_id uuid references public.chapters(id) on delete cascade,
  reviewer_id uuid references public.users(id) on delete set null,
  previous_status text not null,
  new_status text not null,
  review_notes text,
  reviewed_at timestamptz not null default now()
);

-- 10. Generated Resources
create table if not exists public.generated_resources (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.users(id) on delete cascade,
  title text not null,
  document_type text not null,
  grade text,
  subject text,
  board text,
  grounding_level text not null check (grounding_level in ('general_curriculum_draft', 'source_referenced_unverified', 'verified_textbook')),
  textbook_id uuid references public.textbooks(id) on delete set null,
  content_json jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- 11. Community Posts (Edvanta Connect & Edvanta Ideas)
create table if not exists public.community_posts (
  id uuid primary key default gen_random_uuid(),
  author_id uuid not null references public.users(id) on delete cascade,
  author_name text not null default 'Educator',
  author_location text not null default 'Community',
  category text not null check (category in ('Classroom Ideas', 'Teaching Challenges', 'Learning Resources', 'Product Suggestions')),
  title text not null,
  body text not null,
  grade_subject text,
  lifecycle_stage text not null default 'Proposed' check (lifecycle_stage in ('Proposed', 'Community feedback', 'AI analysis', 'Expert review', 'Approved resource or implementation', 'Impact feedback')),
  ai_summary_note text,
  attribution_license text not null default 'CC BY-NC 4.0',
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);

-- 12. Comments
create table if not exists public.comments (
  id uuid primary key default gen_random_uuid(),
  post_id uuid not null references public.community_posts(id) on delete cascade,
  author_id uuid not null references public.users(id) on delete cascade,
  author_name text not null default 'Educator',
  author_role text not null default 'Educator',
  body text not null,
  is_hidden boolean not null default false,
  created_at timestamptz not null default now()
);

-- 13. Votes / Reactions
create table if not exists public.votes (
  post_id uuid not null references public.community_posts(id) on delete cascade,
  user_id uuid not null references public.users(id) on delete cascade,
  created_at timestamptz not null default now(),
  primary key (post_id, user_id)
);

-- 14. Reports (Moderation)
create table if not exists public.reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid not null references public.users(id) on delete cascade,
  post_id uuid references public.community_posts(id) on delete cascade,
  comment_id uuid references public.comments(id) on delete cascade,
  reason text not null,
  details text,
  status text not null default 'open' check (status in ('open', 'reviewing', 'resolved', 'dismissed')),
  created_at timestamptz not null default now()
);

-- 15. Usage & Subscription Records (Billing-ready; paid billing disabled until configured)
create table if not exists public.usage_subscriptions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  plan_tier text not null default 'free' check (plan_tier in ('free', 'genius_plus', 'teacher', 'school', 'free_teacher', 'school_standard', 'organization')),
  monthly_ai_generations integer not null default 0,
  period_start date not null default date_trunc('month', now())::date,
  period_end date,
  billing_status text not null default 'inactive' check (billing_status in ('inactive', 'trialing', 'active', 'past_due', 'canceled')),
  billing_provider text,
  external_customer_id text,
  external_subscription_id text,
  updated_at timestamptz not null default now(),
  unique (user_id, period_start)
);

-- ============================================================
-- SECTION 2: EDVANTA GENIUS VISUAL LEARNING & SHARING (6 TABLES)
-- ============================================================

-- 16. Learning Sessions (tracks topic mastery & exploration streaks with user consent)
create table if not exists public.learning_sessions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  topic_key text not null,
  topic text not null,
  subject text not null default 'General',
  grade text not null default 'General',
  explanation_depth text not null default 'school' check (explanation_depth in ('school', 'exam', 'university')),
  explored_count integer not null default 1,
  last_resource_id uuid references public.generated_resources(id) on delete set null,
  updated_at timestamptz not null default now(),
  unique (user_id, topic_key)
);

-- 17. Question History (private AI Q&A and visual explanation logs per user)
create table if not exists public.question_history (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  prompt text not null,
  intent text not null,
  subject text not null default 'General',
  grade text not null default 'General',
  render_format text not null,
  had_images boolean not null default false,
  resource_json jsonb not null,
  created_at timestamptz not null default now()
);

-- 18. Quiz Attempts (consented interactive check-for-understanding scores)
create table if not exists public.quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  quiz_id text not null,
  topic text not null,
  subject text not null,
  grade text not null,
  difficulty text not null check (difficulty in ('Easy', 'Medium', 'Hard')),
  score integer not null check (score >= 0),
  total integer not null check (total > 0),
  accuracy_percent integer not null check (accuracy_percent >= 0 and accuracy_percent <= 100),
  weak_concepts text[] not null default '{}',
  completed_at timestamptz not null default now()
);

-- 19. Weak Topics (derived review priorities for My Learning dashboard)
create table if not exists public.weak_topics (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.users(id) on delete cascade,
  topic_key text not null,
  concept text not null,
  subject text not null,
  topic text not null,
  latest_score integer,
  needs_review boolean not null default true,
  updated_at timestamptz not null default now(),
  unique (user_id, topic_key)
);

-- 20. Genius Cards (public shareable cards — strictly ZERO user PII stored)
create table if not exists public.genius_cards (
  id uuid primary key default gen_random_uuid(),
  share_token text unique not null check (share_token ~ '^[A-Za-z0-9_-]{6,32}$'),
  card_type text not null check (card_type in ('concept_card', 'formula_card', 'quiz_challenge', 'study_milestone')),
  title text not null,
  subject text not null default 'General',
  grade text not null default 'General',
  key_summary text not null,
  formula_or_highlight text,
  bullet_points jsonb not null default '[]'::jsonb,
  challenge_question jsonb,
  visual_title text,
  visual_type text,
  created_at timestamptz not null default now()
);

-- 21. Concept Cache (non-personal public conceptual response cache)
create table if not exists public.concept_cache (
  cache_key text primary key,
  subject text not null default 'General',
  render_format text not null,
  payload_json jsonb not null,
  model_used text not null,
  expires_at timestamptz not null,
  created_at timestamptz not null default now()
);

create index if not exists idx_genius_cards_token on public.genius_cards (share_token);
create index if not exists idx_quiz_attempts_user on public.quiz_attempts (user_id, completed_at desc);
create index if not exists idx_question_history_user on public.question_history (user_id, created_at desc);
create index if not exists idx_concept_cache_expires on public.concept_cache (expires_at);

-- ============================================================
-- SECTION 3: ENABLE ROW-LEVEL SECURITY ON ALL 21 TABLES
-- ============================================================

alter table public.schools enable row level security;
alter table public.users enable row level security;
alter table public.teacher_profiles enable row level security;
alter table public.permissions_consent enable row level security;
alter table public.textbooks enable row level security;
alter table public.chapters enable row level security;
alter table public.documents enable row level security;
alter table public.source_references enable row level security;
alter table public.verification_records enable row level security;
alter table public.generated_resources enable row level security;
alter table public.community_posts enable row level security;
alter table public.comments enable row level security;
alter table public.votes enable row level security;
alter table public.reports enable row level security;
alter table public.usage_subscriptions enable row level security;
alter table public.learning_sessions enable row level security;
alter table public.question_history enable row level security;
alter table public.quiz_attempts enable row level security;
alter table public.weak_topics enable row level security;
alter table public.genius_cards enable row level security;
alter table public.concept_cache enable row level security;

-- ============================================================
-- SECTION 4: COMPLETE RLS POLICIES ACROSS ALL 21 TABLES
-- ============================================================

-- 1. schools: authenticated members can view school directory entries; admins manage
create policy "Authenticated users read schools" on public.schools
  for select using (auth.role() = 'authenticated');

create policy "Authenticated users insert schools" on public.schools
  for insert with check (auth.role() = 'authenticated');

-- 2. users: strict self-only read/insert/update
create policy "Users view own user record" on public.users
  for select using (auth.uid() = id);

create policy "Users insert own user record" on public.users
  for insert with check (auth.uid() = id);

create policy "Users update own user record" on public.users
  for update using (auth.uid() = id) with check (auth.uid() = id);

-- 3. teacher_profiles: strict owner-only CRUD
create policy "Users manage own teacher profile" on public.teacher_profiles
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 4. permissions_consent: strict owner-only audit records
create policy "Users manage own consent records" on public.permissions_consent
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 5. textbooks: verified public readable, uploaders manage their own rows
create policy "Public verified textbooks or owner uploads readable" on public.textbooks
  for select using (
    (visibility = 'public_verified' and verification_status = 'Verified')
    or auth.uid() = uploaded_by
  );

create policy "Uploaders manage own textbooks" on public.textbooks
  for insert with check (auth.uid() = uploaded_by);

create policy "Uploaders update or delete own textbooks" on public.textbooks
  for update using (auth.uid() = uploaded_by) with check (auth.uid() = uploaded_by);

create policy "Uploaders delete own textbooks" on public.textbooks
  for delete using (auth.uid() = uploaded_by);

-- 6. chapters: readable when parent textbook is readable; writable by uploader
create policy "Chapters follow parent textbook read access" on public.chapters
  for select using (
    exists (
      select 1 from public.textbooks t
      where t.id = chapters.textbook_id
      and ((t.visibility = 'public_verified' and t.verification_status = 'Verified') or t.uploaded_by = auth.uid())
    )
  );

create policy "Textbook owners manage chapters" on public.chapters
  for all using (
    exists (
      select 1 from public.textbooks t
      where t.id = chapters.textbook_id and t.uploaded_by = auth.uid()
    )
  ) with check (
    exists (
      select 1 from public.textbooks t
      where t.id = chapters.textbook_id and t.uploaded_by = auth.uid()
    )
  );

-- 7. documents: strictly private owner-only files
create policy "Users access only own private documents" on public.documents
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- 8. source_references: follows parent textbook visibility
create policy "Source references follow textbook read access" on public.source_references
  for select using (
    exists (
      select 1 from public.textbooks t
      where t.id = source_references.textbook_id
      and ((t.visibility = 'public_verified' and t.verification_status = 'Verified') or t.uploaded_by = auth.uid())
    )
  );

create policy "Textbook uploaders manage source references" on public.source_references
  for all using (
    exists (
      select 1 from public.textbooks t
      where t.id = source_references.textbook_id and t.uploaded_by = auth.uid()
    )
  ) with check (
    exists (
      select 1 from public.textbooks t
      where t.id = source_references.textbook_id and t.uploaded_by = auth.uid()
    )
  );

-- 9. verification_records: textbook owners read audit history; reviewers insert
create policy "Verification records readable by owner or reviewer" on public.verification_records
  for select using (
    auth.uid() = reviewer_id
    or exists (
      select 1 from public.textbooks t
      where t.id = verification_records.textbook_id
      and ((t.visibility = 'public_verified' and t.verification_status = 'Verified') or t.uploaded_by = auth.uid())
    )
  );

create policy "Reviewers insert verification audit entries" on public.verification_records
  for insert with check (
    auth.uid() = reviewer_id
    and exists (
      select 1 from public.users u
      where u.id = auth.uid() and u.role in ('reviewer', 'school_admin', 'platform_admin')
    )
  );

-- 10. generated_resources: strict owner-only CRUD
create policy "Users access only own generated resources" on public.generated_resources
  for all using (auth.uid() = owner_id) with check (auth.uid() = owner_id);

-- 11. community_posts: visible posts readable; authors manage own posts
create policy "Read visible community posts" on public.community_posts
  for select using (is_hidden = false or auth.uid() = author_id);

create policy "Authors insert own attributed posts" on public.community_posts
  for insert with check (auth.uid() = author_id);

create policy "Authors update or delete own posts" on public.community_posts
  for update using (auth.uid() = author_id) with check (auth.uid() = author_id);

create policy "Authors delete own posts" on public.community_posts
  for delete using (auth.uid() = author_id);

-- 12. comments: visible comments readable; authors manage own comments
create policy "Read visible comments" on public.comments
  for select using (is_hidden = false or auth.uid() = author_id);

create policy "Authors insert own comments" on public.comments
  for insert with check (auth.uid() = author_id);

create policy "Authors manage own comments" on public.comments
  for update using (auth.uid() = author_id) with check (auth.uid() = author_id);

create policy "Authors delete own comments" on public.comments
  for delete using (auth.uid() = author_id);

-- 13. votes: authenticated users toggle own votes
create policy "Read community votes" on public.votes
  for select using (true);

create policy "Users insert own vote" on public.votes
  for insert with check (auth.uid() = user_id);

create policy "Users remove own vote" on public.votes
  for delete using (auth.uid() = user_id);

-- 14. reports: reporters can create & view own reports; moderators read all
create policy "Reporters view own reports or moderators view all" on public.reports
  for select using (
    auth.uid() = reporter_id
    or exists (
      select 1 from public.users u
      where u.id = auth.uid() and u.role in ('moderator', 'platform_admin')
    )
  );

create policy "Authenticated users file reports" on public.reports
  for insert with check (auth.uid() = reporter_id);

-- 15. usage_subscriptions: strict owner read-only (updates via trusted server)
create policy "Users view own usage subscription" on public.usage_subscriptions
  for select using (auth.uid() = user_id);

-- 16. learning_sessions: strict owner-only CRUD
create policy "Users manage own learning sessions" on public.learning_sessions
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 17. question_history: strict owner-only CRUD
create policy "Users manage own question history" on public.question_history
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 18. quiz_attempts: strict owner-only CRUD
create policy "Users manage own quiz attempts" on public.quiz_attempts
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 19. weak_topics: strict owner-only CRUD
create policy "Users manage own weak topics" on public.weak_topics
  for all using (auth.uid() = user_id) with check (auth.uid() = user_id);

-- 20. genius_cards: public read by token, server/authenticated creation (prevents anonymous PostgREST flooding)
create policy "Public read non-personal genius cards" on public.genius_cards
  for select using (true);

create policy "Insert validated non-personal genius cards" on public.genius_cards
  for insert with check (
    auth.role() in ('authenticated', 'service_role')
    and share_token ~ '^[A-Za-z0-9_-]{6,32}$'
    and char_length(title) between 1 and 140
    and char_length(key_summary) between 1 and 360
  );

-- 21. concept_cache: public read of unexpired non-personal concept cache entries (writes via server service role)
create policy "Read unexpired non-personal concept cache" on public.concept_cache
  for select using (expires_at > now());
