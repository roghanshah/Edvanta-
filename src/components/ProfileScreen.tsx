import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Layers,
  LogOut,
  ShieldCheck,
  UserCheck,
  XCircle,
} from 'lucide-react';
import {
  getSupabaseBrowserClient,
  isSupabaseBrowserConfigured,
} from '../lib/supabaseClient';
import { fetchUsageQuota } from '../services/apiClient';
import { DEFAULT_PREFERENCES } from '../services/preferencesService';
import type {
  PlanTierDefinition,
  SystemHealth,
  TeacherPreferences,
  UsageQuotaSummary,
} from '../types/edvanta';

interface ProfileScreenProps {
  preferences: TeacherPreferences;
  onSavePreferences: (next: TeacherPreferences) => void;
  onClearPreferences: () => void;
  systemHealth: SystemHealth | null;
}

const SCHEMA_TABLES = [
  'users — Auth identity & role (teacher, student, reviewer, school_admin, moderator)',
  'teacher_profiles — Display name, board, grade, subject, depth & language defaults',
  'schools — School metadata, city, province/region, education board',
  'permissions_consent — Explicit opt-in records for preferences, progress, sharing & uploads',
  'textbooks — Board, publisher, edition, publication year, copyright & verification state',
  'chapters — Chapter number, title, page range, OCR status & verification status',
  'documents — Private uploaded files in Supabase Storage with owner RLS',
  'source_references — Official URLs, ISBNs & attribution notes',
  'verification_records — Audit log of reviewer decisions & timestamps',
  'generated_resources — Saved worksheets, exams, explanations & lesson plans (owner RLS)',
  'community_posts — Edvanta Connect posts & 6-stage Edvanta Ideas lifecycle',
  'comments — Community discussion replies',
  'votes — Upvotes / reactions per educator',
  'reports — Content moderation & copyright concern reports',
  'usage_subscriptions — Monthly AI usage tracking & plan tiers',
  'learning_sessions — Consented topic mastery & exploration streaks (owner RLS)',
  'question_history — Private AI Q&A and visual explanation logs (owner RLS)',
  'quiz_attempts — Consented interactive quiz accuracy & weak concepts (owner RLS)',
  'weak_topics — Prioritized review concepts derived from quiz feedback (owner RLS)',
  'genius_cards — Public zero-PII shareable challenge cards indexed by share_token',
  'concept_cache — Non-personal conceptual explanation cache with TTL expiry',
];

export const ProfileScreen: React.FC<ProfileScreenProps> = ({
  preferences,
  onSavePreferences,
  onClearPreferences,
  systemHealth,
}) => {
  const [draft, setDraft] = useState<TeacherPreferences>(preferences);
  const [savedToast, setSavedToast] = useState<string | null>(null);
  const [showSchema, setShowSchema] = useState(false);

  const supabaseBrowserReady = isSupabaseBrowserConfigured();
  const [authEmail, setAuthEmail] = useState('');
  const [authPassword, setAuthPassword] = useState('');
  const [authUserEmail, setAuthUserEmail] = useState<string | null>(null);
  const [authMode, setAuthMode] = useState<'signin' | 'signup'>('signin');
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState<string | null>(null);

  const [usageQuota, setUsageQuota] = useState<UsageQuotaSummary | null>(null);
  const [planTiers, setPlanTiers] = useState<PlanTierDefinition[]>([]);

  // Keep draft synchronized when cloud preferences hydrate externally
  useEffect(() => {
    setDraft(preferences);
  }, [preferences]);

  useEffect(() => {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    let mounted = true;
    client.auth.getUser().then(({ data }) => {
      if (mounted) {
        setAuthUserEmail(data.user?.email ?? null);
      }
    });
    const { data: subscription } = client.auth.onAuthStateChange((_event, session) => {
      setAuthUserEmail(session?.user?.email ?? null);
    });
    return () => {
      mounted = false;
      subscription.subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    let mounted = true;
    fetchUsageQuota()
      .then((res) => {
        if (mounted) {
          setUsageQuota(res.usage);
          setPlanTiers(res.tiers);
        }
      })
      .catch(() => {
        // Non-blocking: ignore if offline
      });
    return () => {
      mounted = false;
    };
  }, [authUserEmail]);

  const handleSupabaseAuth = async (e: React.FormEvent) => {
    e.preventDefault();
    const client = getSupabaseBrowserClient();
    if (!client || !authEmail.trim() || authPassword.length < 6) {
      setAuthMessage('Enter a valid email and a password of at least 6 characters.');
      return;
    }
    setAuthBusy(true);
    setAuthMessage(null);
    try {
      if (authMode === 'signin') {
        const { error } = await client.auth.signInWithPassword({
          email: authEmail.trim(),
          password: authPassword,
        });
        if (error) throw error;
        setAuthMessage('Signed in. Your saved resources, preferences, and mastery will sync.');
      } else {
        const { error } = await client.auth.signUp({
          email: authEmail.trim(),
          password: authPassword,
        });
        if (error) throw error;
        setAuthMessage('Account created. Check your inbox if email confirmation is enabled.');
      }
      setAuthPassword('');
    } catch (err) {
      setAuthMessage(
        err instanceof Error ? err.message : 'Unable to complete authentication right now.'
      );
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSupabaseSignOut = async () => {
    const client = getSupabaseBrowserClient();
    if (!client) return;
    setAuthBusy(true);
    await client.auth.signOut();
    setAuthUserEmail(null);
    setAuthMessage('Signed out. Guest mode remains active locally.');
    setAuthBusy(false);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    onSavePreferences(draft);
    setSavedToast(
      authUserEmail
        ? 'Preferences saved and synced to your account.'
        : draft.consentRemember
        ? 'Preferences saved locally in this browser.'
        : 'Consent is off — preferences apply for this session only and were not stored.'
    );
  };

  const handleClear = () => {
    onClearPreferences();
    setDraft(DEFAULT_PREFERENCES);
    setSavedToast('All stored preferences reset to defaults.');
  };

  const quotaPct = usageQuota
    ? Math.min(100, Math.round((usageQuota.usedThisMonth / Math.max(1, usageQuota.monthlyLimit)) * 100))
    : 0;

  return (
    <div className="mx-auto max-w-5xl px-4 py-6 pb-24 sm:px-6 md:py-10 md:pb-12 space-y-6">
      <div className="space-y-1.5">
        <p className="text-xs font-medium text-[#5B4FE9]">Profile &amp; Settings</p>
        <h1 className="text-2xl font-bold tracking-tight text-[#111C35]">
          Classroom Defaults, Account &amp; Usage
        </h1>
        <p className="text-sm text-[#4B556B]">
          Customize your curriculum defaults, manage optional cloud sync, and view transparent
          monthly AI usage limits.
        </p>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start">
        {/* Left: Teacher Preferences & Consent */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 rounded-2xl border border-[#E5E2DA] bg-white p-5 sm:p-6 space-y-4"
        >
          <div className="flex items-center justify-between border-b border-[#F0EDE6] pb-3">
            <div>
              <h2 className="text-base font-bold text-[#111C35]">Classroom Defaults</h2>
              <p className="text-xs text-[#4B556B]">
                {authUserEmail
                  ? `Signed in as ${authUserEmail} — preferences sync to your private RLS profile.`
                  : 'Guest mode active — settings stay local to your browser only when consented.'}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 text-xs">
            <div>
              <label className="block font-semibold text-[#111C35] mb-1">Teacher / Learner Name</label>
              <input
                type="text"
                value={draft.displayName}
                onChange={(e) => setDraft({ ...draft, displayName: e.target.value })}
                placeholder="e.g., Ayesha Khan"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#111C35] mb-1">City / Region</label>
              <input
                type="text"
                value={draft.city}
                onChange={(e) => setDraft({ ...draft, city: e.target.value })}
                placeholder="e.g., Lahore, Punjab"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#111C35] mb-1">
                School / Institution (optional)
              </label>
              <input
                type="text"
                value={draft.schoolName}
                onChange={(e) => setDraft({ ...draft, schoolName: e.target.value })}
                placeholder="Used only if you opt to remember preferences"
                className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
              />
            </div>

            <div className="sm:col-span-2">
              <label className="block font-semibold text-[#111C35] mb-1">Default Board</label>
              <select
                value={draft.defaultBoard}
                onChange={(e) => setDraft({ ...draft, defaultBoard: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
              >
                <option value="Punjab Curriculum & Textbook Board (PCTB)">
                  Punjab Curriculum &amp; Textbook Board (PCTB)
                </option>
                <option value="Federal Board (FBISE)">Federal Board (FBISE)</option>
                <option value="Sindh Textbook Board (STB)">Sindh Textbook Board (STB)</option>
                <option value="Khyber Pakhtunkhwa Textbook Board (KPTBB)">
                  Khyber Pakhtunkhwa Textbook Board (KPTBB)
                </option>
                <option value="Balochistan Textbook Board">Balochistan Textbook Board</option>
                <option value="Cambridge / O-Level">Cambridge / O-Level</option>
                <option value="International / General">International / General</option>
              </select>
            </div>

            <div>
              <label className="block font-semibold text-[#111C35] mb-1">Default Grade</label>
              <input
                type="text"
                value={draft.defaultGrade}
                onChange={(e) => setDraft({ ...draft, defaultGrade: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
              />
            </div>

            <div>
              <label className="block font-semibold text-[#111C35] mb-1">Default Subject</label>
              <input
                type="text"
                value={draft.defaultSubject}
                onChange={(e) => setDraft({ ...draft, defaultSubject: e.target.value })}
                className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
              />
            </div>

            <div className="sm:col-span-1">
              <label className="block font-semibold text-[#111C35] mb-1">
                Preferred Output Language
              </label>
              <select
                value={draft.preferredLanguage}
                onChange={(e) =>
                  setDraft({
                    ...draft,
                    preferredLanguage: e.target.value as 'English' | 'Urdu' | 'Bilingual',
                  })
                }
                className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
              >
                <option value="English">English</option>
                <option value="Urdu">Urdu (اردو)</option>
                <option value="Bilingual">Bilingual (English + Urdu)</option>
              </select>
            </div>

            <div className="sm:col-span-1">
              <label className="block font-semibold text-[#111C35] mb-1">
                Default Role &amp; Explanation Depth
              </label>
              <div className="grid grid-cols-2 gap-2">
                <select
                  value={draft.learningMode || 'teacher'}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      learningMode: e.target.value as 'teacher' | 'learner',
                    })
                  }
                  aria-label="Default role"
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 text-xs text-[#111C35]"
                >
                  <option value="teacher">Teacher</option>
                  <option value="learner">Student / Learner</option>
                </select>
                <select
                  value={draft.preferredDepth || 'school'}
                  onChange={(e) =>
                    setDraft({
                      ...draft,
                      preferredDepth: e.target.value as 'school' | 'exam' | 'university',
                    })
                  }
                  aria-label="Default explanation depth"
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-2.5 text-xs text-[#111C35]"
                >
                  <option value="school">School</option>
                  <option value="exam">Exam Prep</option>
                  <option value="university">University</option>
                </select>
              </div>
            </div>
          </div>

          {/* Explicit Consent Control */}
          <label className="flex items-start gap-3 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] p-3.5">
            <input
              type="checkbox"
              checked={draft.consentRemember}
              onChange={(e) => setDraft({ ...draft, consentRemember: e.target.checked })}
              className="mt-0.5 h-4 w-4 accent-[#5B4FE9]"
            />
            <span className="text-xs leading-relaxed text-[#111C35]">
              <strong>Remember my teaching preferences locally.</strong> When checked, Edvanta
              stores these defaults in your browser&apos;s local storage so you don&apos;t have to
              re-enter them. Unchecking clears stored preferences immediately.
            </span>
          </label>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={handleClear}
              className="min-h-[44px] rounded-xl border border-[#E5E2DA] px-4 py-2 text-xs font-semibold text-[#4B556B] hover:text-[#111C35]"
            >
              Clear Stored Preferences
            </button>
            <button
              type="submit"
              className="min-h-[44px] rounded-xl bg-[#5B4FE9] px-5 py-2 text-xs font-semibold text-white hover:bg-[#4A3ED6]"
            >
              Save Settings
            </button>
          </div>

          {savedToast && (
            <p className="text-xs font-medium text-[#5B4FE9]" role="status">
              {savedToast}
            </p>
          )}
        </form>

        {/* Right: Cloud Account Sync, Usage Quota & Integration Readiness */}
        <div className="lg:col-span-5 space-y-5">
          {/* Optional Supabase Cloud Account Sync */}
          <div className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <UserCheck className="h-4 w-4 text-[#5B4FE9]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#111C35]">Cloud Account Sync</h2>
              </div>
              <span className="text-xs font-semibold text-[#4B556B]">
                {authUserEmail ? 'Signed In' : supabaseBrowserReady ? 'Ready' : 'Guest Mode'}
              </span>
            </div>

            {!supabaseBrowserReady ? (
              <p className="text-xs leading-relaxed text-[#4B556B]">
                Guest mode works immediately with no sign-up required. Add{' '}
                <code className="font-mono-tabular text-[#111C35]">VITE_SUPABASE_URL</code> and{' '}
                <code className="font-mono-tabular text-[#111C35]">VITE_SUPABASE_ANON_KEY</code>{' '}
                to enable optional email sign-in and cross-device cloud sync.
              </p>
            ) : authUserEmail ? (
              <div className="space-y-3">
                <p className="text-xs text-[#4B556B]">
                  Signed in as <strong className="text-[#111C35]">{authUserEmail}</strong>.
                  Consented quiz mastery, resources, community posts, and curriculum uploads sync to
                  your private RLS account.
                </p>
                <button
                  type="button"
                  disabled={authBusy}
                  onClick={handleSupabaseSignOut}
                  className="inline-flex min-h-[44px] items-center gap-2 rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-4 py-2 text-xs font-semibold text-[#111C35] hover:bg-[#F3F1EC] disabled:opacity-50"
                >
                  <LogOut className="h-4 w-4" aria-hidden="true" />
                  <span>Sign Out</span>
                </button>
              </div>
            ) : (
              <form onSubmit={handleSupabaseAuth} className="space-y-2.5 text-xs">
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setAuthMode('signin')}
                    className={`min-h-[38px] rounded-lg px-3 py-1 font-semibold ${
                      authMode === 'signin'
                        ? 'bg-[#111C35] text-white'
                        : 'border border-[#E5E2DA] text-[#4B556B]'
                    }`}
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    onClick={() => setAuthMode('signup')}
                    className={`min-h-[38px] rounded-lg px-3 py-1 font-semibold ${
                      authMode === 'signup'
                        ? 'bg-[#111C35] text-white'
                        : 'border border-[#E5E2DA] text-[#4B556B]'
                    }`}
                  >
                    Create Account
                  </button>
                </div>
                <input
                  type="email"
                  value={authEmail}
                  onChange={(e) => setAuthEmail(e.target.value)}
                  placeholder="Email address"
                  required
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                />
                <input
                  type="password"
                  value={authPassword}
                  onChange={(e) => setAuthPassword(e.target.value)}
                  placeholder="Password (min 6 characters)"
                  minLength={6}
                  required
                  className="min-h-[44px] w-full rounded-xl border border-[#E5E2DA] bg-[#FAF9F6] px-3 text-sm text-[#111C35]"
                />
                <button
                  type="submit"
                  disabled={authBusy}
                  className="min-h-[44px] w-full rounded-xl bg-[#5B4FE9] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4A3ED6] disabled:opacity-50"
                >
                  {authBusy
                    ? 'Connecting...'
                    : authMode === 'signin'
                    ? 'Sign In to Sync'
                    : 'Create Sync Account'}
                </button>
              </form>
            )}

            {authMessage && (
              <p className="text-xs font-medium text-[#5B4FE9]" role="status">
                {authMessage}
              </p>
            )}
          </div>

          {/* Usage Quota & Subscription Tiers Transparency */}
          <div className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#5B4FE9]" aria-hidden="true" />
                <h2 className="text-sm font-bold text-[#111C35]">Plan &amp; Monthly AI Usage</h2>
              </div>
              <span className="text-xs font-semibold text-[#5B4FE9]">
                {usageQuota?.tierName || 'Free Public Launch'}
              </span>
            </div>

            {usageQuota && (
              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-[#4B556B]">
                  <span>
                    Used this month ({usageQuota.periodStart}):{' '}
                    <strong className="font-mono-tabular text-[#111C35]">
                      {usageQuota.usedThisMonth} / {usageQuota.monthlyLimit}
                    </strong>
                  </span>
                  <span className="font-mono-tabular">
                    {usageQuota.remainingThisMonth} left
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#F3F1EC]">
                  <div
                    className="h-full rounded-full bg-[#5B4FE9] transition-all"
                    style={{ width: `${quotaPct}%` }}
                  />
                </div>
              </div>
            )}

            {planTiers.length > 0 && (
              <div className="space-y-2 border-t border-[#F0EDE6] pt-3">
                <p className="text-[11px] font-semibold text-[#4B556B]">
                  Edvanta Plan Tiers ({usageQuota?.billingEnabled ? 'Billing Active' : 'Free Launch — Paid Checkout Inactive'})
                </p>
                <div className="grid grid-cols-2 gap-2 text-[11px]">
                  {planTiers.map((tier) => (
                    <div
                      key={tier.id}
                      className={`rounded-xl border p-2.5 ${
                        usageQuota?.tierId === tier.id
                          ? 'border-[#5B4FE9] bg-[#5B4FE9]/5'
                          : 'border-[#E5E2DA] bg-[#FAF9F6]'
                      }`}
                    >
                      <p className="font-bold text-[#111C35]">{tier.name}</p>
                      <p className="font-mono-tabular text-[#5B4FE9] font-medium">
                        {tier.monthlyAiLimit} AI runs/mo
                      </p>
                      <p className="text-[#4B556B] mt-0.5 leading-snug">{tier.audienceLabel}</p>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-3">
            <h2 className="text-sm font-bold text-[#111C35]">Integration Readiness</h2>
            <ul className="divide-y divide-[#F0EDE6] text-xs">
              <li className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-semibold text-[#111C35]">Edvanta AI (Server Gemini Route)</p>
                  <p className="text-[#4B556B]">
                    Primary: {systemHealth?.model || 'gemini-4-hydrogen'} · Fallback:{' '}
                    {systemHealth?.fallbackModel || 'gemini-3.1-flash-lite'}
                  </p>
                </div>
                {systemHealth?.geminiConfigured ? (
                  <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Configured</span>
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-amber-700">
                    <XCircle className="h-4 w-4" aria-hidden="true" />
                    <span>Key Pending</span>
                  </span>
                )}
              </li>

              <li className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-semibold text-[#111C35]">Supabase Auth, Postgres &amp; Storage</p>
                  <p className="text-[#4B556B]">21-table RLS schema in supabase/schema.sql</p>
                </div>
                {systemHealth?.supabaseConfigured ? (
                  <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-700">
                    <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                    <span>Configured</span>
                  </span>
                ) : (
                  <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-[#4B556B]">
                    <span>Guest / Local Mode</span>
                  </span>
                )}
              </li>

              <li className="flex items-center justify-between gap-3 py-2.5">
                <div>
                  <p className="font-semibold text-[#111C35]">Export &amp; Card Modules</p>
                  <p className="text-[#4B556B]">PDF, Word (.docx), Markdown, SVG &amp; PNG Cards</p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 font-semibold text-emerald-700">
                  <CheckCircle2 className="h-4 w-4" aria-hidden="true" />
                  <span>Active</span>
                </span>
              </li>
            </ul>
          </div>

          <div className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-2.5">
            <div className="flex items-center gap-2">
              <ShieldCheck className="h-4 w-4 text-[#5B4FE9]" aria-hidden="true" />
              <h2 className="text-sm font-bold text-[#111C35]">
                Zero-Investment &amp; Free-Tier Architecture
              </h2>
            </div>
            <p className="text-xs leading-relaxed text-[#4B556B]">
              Edvanta runs cleanly on free-tier infrastructure: server-side Gemini routing with
              automatic rate limiting and non-personal concept caching, browser Web Speech dictation
              at zero cost, and optional Supabase Free Tier Auth, PostgreSQL (RLS), and private
              Storage.
            </p>
          </div>

          <div className="rounded-2xl border border-[#E5E2DA] bg-white p-5 space-y-3">
            <button
              type="button"
              onClick={() => setShowSchema((v) => !v)}
              className="flex min-h-[44px] w-full items-center justify-between text-left"
            >
              <div>
                <h2 className="text-sm font-bold text-[#111C35]">
                  Database &amp; RLS Blueprint (21 Tables)
                </h2>
                <p className="text-xs text-[#4B556B]">
                  View all 15 core + 6 Edvanta Genius entities in supabase/schema.sql
                </p>
              </div>
              {showSchema ? (
                <ChevronUp className="h-4 w-4 shrink-0 text-[#4B556B]" />
              ) : (
                <ChevronDown className="h-4 w-4 shrink-0 text-[#4B556B]" />
              )}
            </button>

            {showSchema && (
              <ul className="space-y-1.5 border-t border-[#F0EDE6] pt-3 text-xs text-[#4B556B]">
                {SCHEMA_TABLES.map((row) => (
                  <li key={row} className="leading-relaxed">
                    {row}
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
