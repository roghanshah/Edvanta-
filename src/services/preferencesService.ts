import type { TeacherPreferences } from '../types/edvanta';

const STORAGE_KEY = 'edvanta_teacher_preferences_v1';

export const DEFAULT_PREFERENCES: TeacherPreferences = {
  displayName: '',
  schoolName: '',
  city: '',
  defaultBoard: 'Punjab Curriculum & Textbook Board (PCTB)',
  defaultGrade: 'Grade 5',
  defaultSubject: 'Mathematics',
  preferredLanguage: 'English',
  learningMode: 'teacher',
  preferredDepth: 'school',
  consentRemember: false,
};

export function loadPreferences(): TeacherPreferences {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return DEFAULT_PREFERENCES;
    const parsed = JSON.parse(raw) as Partial<TeacherPreferences>;
    if (!parsed.consentRemember) {
      return DEFAULT_PREFERENCES;
    }
    return { ...DEFAULT_PREFERENCES, ...parsed, consentRemember: true };
  } catch {
    return DEFAULT_PREFERENCES;
  }
}

export function savePreferences(prefs: TeacherPreferences): void {
  try {
    if (!prefs.consentRemember) {
      window.localStorage.removeItem(STORAGE_KEY);
      return;
    }
    window.localStorage.setItem(STORAGE_KEY, JSON.stringify(prefs));
  } catch {
    // Ignore storage quota errors gracefully
  }
}

export function clearPreferences(): void {
  try {
    window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    // Ignore
  }
}
