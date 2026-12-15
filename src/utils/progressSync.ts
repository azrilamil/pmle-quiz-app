import type { MockHistoryEntry } from './mockExam';
import type { ReviewData } from './spacedRepetition';

export type Progress = Record<string, ReviewData>;

export interface SyncPayloadV2 {
  version: 2;
  progress: Progress;
  mockHistory: MockHistoryEntry[];
  examDate: string | null;
  updatedAt: number;
}

export const SYNC_DIRTY_KEY = 'gcp_pmle_sync_dirty';

const MAX_PROGRESS_KEYS = 1000;
const MAX_MOCK_HISTORY_ITEMS = 50;
const FORBIDDEN_KEYS = new Set(['__proto__', 'constructor', 'prototype']);
const DATE_YYYY_MM_DD_RE = /^(\d{4})-(\d{2})-(\d{2})$/;

function isPlainObject(value: unknown): value is Record<string, unknown> {
  if (typeof value !== 'object' || value === null || Array.isArray(value)) {
    return false;
  }
  const proto = Object.getPrototypeOf(value);
  return proto === Object.prototype || proto === null;
}

function hasForbiddenKeyRecursive(value: unknown, depth = 0): boolean {
  if (depth > 20 || value === null || typeof value !== 'object') {
    return false;
  }
  if (Array.isArray(value)) {
    return value.some((item) => hasForbiddenKeyRecursive(item, depth + 1));
  }
  for (const key of Object.getOwnPropertyNames(value)) {
    if (FORBIDDEN_KEYS.has(key)) {
      return true;
    }
    if (hasForbiddenKeyRecursive((value as Record<string, unknown>)[key], depth + 1)) {
      return true;
    }
  }
  return false;
}

function isValidIsoDateOnly(value: unknown): value is string {
  if (typeof value !== 'string') return false;
  const match = DATE_YYYY_MM_DD_RE.exec(value);
  if (!match) return false;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  const dt = new Date(Date.UTC(year, month - 1, day));
  return (
    dt.getUTCFullYear() === year &&
    dt.getUTCMonth() === month - 1 &&
    dt.getUTCDate() === day
  );
}

function sanitizeReviewEntry(entry: unknown): ReviewData | null {
  if (!isPlainObject(entry)) return null;
  if (
    typeof entry.repetition !== 'number' ||
    !Number.isFinite(entry.repetition) ||
    typeof entry.interval !== 'number' ||
    !Number.isFinite(entry.interval) ||
    typeof entry.easiness !== 'number' ||
    !Number.isFinite(entry.easiness) ||
    typeof entry.nextReviewDate !== 'string' ||
    entry.nextReviewDate.length === 0 ||
    Number.isNaN(Date.parse(entry.nextReviewDate))
  ) {
    return null;
  }

  const clean: ReviewData = {
    repetition: entry.repetition,
    interval: entry.interval,
    easiness: entry.easiness,
    nextReviewDate: entry.nextReviewDate,
  };
  if (entry.bookmarked === true || entry.needsObsidianReview === true) {
    clean.bookmarked = true;
  }
  return clean;
}

/** True when there are local changes that still need to be pushed to the remote store. */
export function isSyncDirty(): boolean {
  try {
    return localStorage.getItem(SYNC_DIRTY_KEY) === 'true';
  } catch {
    return false;
  }
}

/** Flag or clear the pending sync state. Never throws when storage is unavailable. */
export function markSyncDirty(dirty: boolean): void {
  try {
    if (dirty) {
      localStorage.setItem(SYNC_DIRTY_KEY, 'true');
    } else {
      localStorage.removeItem(SYNC_DIRTY_KEY);
    }
  } catch {
    // Storage unavailable, ignore.
  }
}

/** Merge two progress maps: higher repetition wins, then the later review date; bookmarks are unioned. */
export function mergeProgress(
  local: Record<string, ReviewData>,
  remote: Record<string, ReviewData>,
): Record<string, ReviewData> {
  const merged: Record<string, ReviewData> = {};
  for (const [key, localVal] of Object.entries(local)) {
    merged[key] = { ...localVal };
  }

  for (const [key, remoteVal] of Object.entries(remote)) {
    const localVal = merged[key];
    if (!localVal) {
      merged[key] = { ...remoteVal };
    } else {
      let chosen: ReviewData;
      if (remoteVal.repetition > localVal.repetition) {
        chosen = { ...remoteVal };
      } else if (localVal.repetition > remoteVal.repetition) {
        chosen = { ...localVal };
      } else {
        const remoteTime = new Date(remoteVal.nextReviewDate).getTime();
        const localTime = new Date(localVal.nextReviewDate).getTime();
        chosen = remoteTime > localTime ? { ...remoteVal } : { ...localVal };
      }

      if (localVal.bookmarked || remoteVal.bookmarked) {
        chosen.bookmarked = true;
      }

      merged[key] = chosen;
    }
  }

  return merged;
}

/**
 * Validate and sanitize a raw V2 (or legacy V1) sync payload.
 * Rejects prototype-pollution keys, out-of-bounds collections, and malformed fields.
 * Migrates legacy needsObsidianReview flags to bookmarked and strips contentSnapshot.
 */
export function validateAndSanitizeSyncPayload(raw: unknown): SyncPayloadV2 | null {
  let candidate: unknown = raw;
  if (typeof candidate === 'string') {
    try {
      candidate = JSON.parse(candidate);
    } catch {
      return null;
    }
  }

  if (!isPlainObject(candidate) || hasForbiddenKeyRecursive(candidate)) {
    return null;
  }

  // Support legacy V1 progress maps that lack a version property.
  if (!('version' in candidate)) {
    const entries = Object.entries(candidate);
    if (entries.length > MAX_PROGRESS_KEYS) return null;
    const migratedProgress: Progress = {};
    for (const [qId, val] of entries) {
      if (!qId) return null;
      const clean = sanitizeReviewEntry(val);
      if (!clean) return null;
      migratedProgress[qId] = clean;
    }
    return {
      version: 2,
      progress: migratedProgress,
      mockHistory: [],
      examDate: null,
      updatedAt: Date.now(),
    };
  }

  if (candidate.version !== 2) {
    return null;
  }

  if (
    typeof candidate.updatedAt !== 'number' ||
    !Number.isFinite(candidate.updatedAt) ||
    candidate.updatedAt <= 0
  ) {
    return null;
  }

  if (candidate.examDate !== null && !isValidIsoDateOnly(candidate.examDate)) {
    return null;
  }

  if (!isPlainObject(candidate.progress)) {
    return null;
  }
  const progressEntries = Object.entries(candidate.progress);
  if (progressEntries.length > MAX_PROGRESS_KEYS) {
    return null;
  }

  const sanitizedProgress: Progress = {};
  for (const [qId, entry] of progressEntries) {
    if (!qId) return null;
    const clean = sanitizeReviewEntry(entry);
    if (!clean) return null;
    sanitizedProgress[qId] = clean;
  }

  if (
    !Array.isArray(candidate.mockHistory) ||
    candidate.mockHistory.length > MAX_MOCK_HISTORY_ITEMS
  ) {
    return null;
  }

  const sanitizedHistory: MockHistoryEntry[] = [];
  for (const item of candidate.mockHistory) {
    if (
      !isPlainObject(item) ||
      typeof item.id !== 'string' ||
      !item.id ||
      typeof item.completedAt !== 'string'
    ) {
      return null;
    }
    sanitizedHistory.push(item as unknown as MockHistoryEntry);
  }

  return {
    version: 2,
    progress: sanitizedProgress,
    mockHistory: sanitizedHistory,
    examDate: candidate.examDate,
    updatedAt: candidate.updatedAt,
  };
}

/**
 * Merge two validated V2 sync payloads:
 * - SM-2 progress merged with bookmark union
 * - mockHistory deduplicated by id, sorted newest-first, capped at 50
 * - examDate taken from whichever payload has the newer updatedAt
 */
export function mergeSyncPayloads(local: SyncPayloadV2, remote: SyncPayloadV2): SyncPayloadV2 {
  const progress = mergeProgress(local.progress, remote.progress);

  const byId = new Map<string, MockHistoryEntry>();
  for (const entry of [...local.mockHistory, ...remote.mockHistory]) {
    if (!entry || typeof entry.id !== 'string') continue;
    const existing = byId.get(entry.id);
    if (!existing) {
      byId.set(entry.id, entry);
    } else {
      const existingTime = Date.parse(existing.completedAt);
      const nextTime = Date.parse(entry.completedAt);
      if (Number.isFinite(nextTime) && (!Number.isFinite(existingTime) || nextTime > existingTime)) {
        byId.set(entry.id, entry);
      }
    }
  }

  const mockHistory = Array.from(byId.values())
    .sort((a, b) => {
      const tb = Date.parse(b.completedAt);
      const ta = Date.parse(a.completedAt);
      if (Number.isFinite(tb) && Number.isFinite(ta)) return tb - ta;
      if (Number.isFinite(tb)) return 1;
      if (Number.isFinite(ta)) return -1;
      return 0;
    })
    .slice(0, MAX_MOCK_HISTORY_ITEMS);

  const examDate = remote.updatedAt > local.updatedAt ? remote.examDate : local.examDate;
  const updatedAt = Math.max(local.updatedAt, remote.updatedAt);

  return {
    version: 2,
    progress,
    mockHistory,
    examDate,
    updatedAt,
  };
}

/**
 * Decide what to do when Convex delivers the stored progress for this passcode.
 * remoteRaw is null when the remote store is empty. Returns the new local progress (or null when
 * unchanged) and the JSON to push back to Convex (or null when the remote copy is already current).
 */
export function reconcileRemote(
  local: Progress,
  remoteRaw: string | null,
): { nextLocal: Progress | null; pushRemote: string | null; error?: unknown } {
  if (remoteRaw === null) {
    return { nextLocal: null, pushRemote: Object.keys(local).length > 0 ? JSON.stringify(local) : null };
  }
  try {
    const remote = JSON.parse(remoteRaw);
    const merged = mergeProgress(local, remote);
    const mergedStr = JSON.stringify(merged);
    return {
      nextLocal: mergedStr !== JSON.stringify(local) ? merged : null,
      pushRemote: mergedStr !== JSON.stringify(remote) ? mergedStr : null,
    };
  } catch (error) {
    return { nextLocal: null, pushRemote: null, error };
  }
}

/**
 * Decide what to push when the browser comes back online with unsynced progress.
 * Merges with the last remote snapshot Convex delivered (when there is one) so a flush never overwrites
 * newer reviews made on another device. `push` is null when the remote already holds everything.
 */
export function planOnlineFlush(
  local: Progress,
  lastRemoteRaw: string | null | undefined,
): { nextLocal: Progress | null; push: string | null } {
  if (lastRemoteRaw === undefined || lastRemoteRaw === null) {
    return { nextLocal: null, push: Object.keys(local).length > 0 ? JSON.stringify(local) : null };
  }
  const { nextLocal, pushRemote, error } = reconcileRemote(local, lastRemoteRaw);
  if (error) return { nextLocal: null, push: JSON.stringify(local) };
  return { nextLocal, push: pushRemote };
}
