export interface PersistedSessionConfig {
  durationSeconds: number;
  maxNew: number;
  maxReview: number;
  sessionType: 'deep' | 'commute';
  selectedCaseStudy?: string;
  customQuestionIds?: string[];
  label?: string;
}

export interface PersistedActiveSession {
  config: PersistedSessionConfig;
  questionIds: string[];
  manifest: { newCards: number; reviewCards: number };
  currentIndex: number;
  sessionStats: { correct: number; hard: number; again: number; skipped: number };
  remainingSeconds: number;
  updatedAt: string;
}

export const ACTIVE_SESSION_KEY = 'gcp_pmle_active_session';
/** A paused session older than this is dropped: its due cards and timer no longer mean anything. */
export const ACTIVE_SESSION_MAX_AGE_MS = 24 * 60 * 60 * 1000;

/**
 * Read the persisted active session. Returns null when missing, corrupted, invalid, already finished
 * or older than ACTIVE_SESSION_MAX_AGE_MS (stale sessions are removed from storage).
 */
export function getActiveSession(now: number = Date.now()): PersistedActiveSession | null {
  try {
    const raw = localStorage.getItem(ACTIVE_SESSION_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedActiveSession | null;
    if (!parsed || !Array.isArray(parsed.questionIds)) return null;
    if (typeof parsed.currentIndex !== 'number') return null;
    if (!parsed.config) return null;
    const updated = Date.parse(parsed.updatedAt);
    const finished = parsed.questionIds.length === 0 || parsed.currentIndex >= parsed.questionIds.length;
    if (finished || !Number.isFinite(updated) || now - updated > ACTIVE_SESSION_MAX_AGE_MS) {
      clearActiveSession();
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

/** Persist the active session. Never throws when storage is unavailable. */
export function saveActiveSession(session: PersistedActiveSession): void {
  try {
    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(session));
  } catch {
    // Storage unavailable, ignore.
  }
}

/** Remove the persisted active session. Never throws when storage is unavailable. */
export function clearActiveSession(): void {
  try {
    localStorage.removeItem(ACTIVE_SESSION_KEY);
  } catch {
    // Storage unavailable, ignore.
  }
}
