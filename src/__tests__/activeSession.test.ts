import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import {
  ACTIVE_SESSION_KEY,
  ACTIVE_SESSION_MAX_AGE_MS,
  getActiveSession,
  saveActiveSession,
  clearActiveSession,
} from '../utils/activeSession';
import {
  SYNC_DIRTY_KEY,
  isSyncDirty,
  markSyncDirty,
  planOnlineFlush,
} from '../utils/progressSync';
import type { PersistedActiveSession } from '../utils/activeSession';

const sample: PersistedActiveSession = {
  config: {
    durationSeconds: 900,
    maxNew: 10,
    maxReview: 20,
    sessionType: 'deep',
    label: 'morning',
  },
  questionIds: ['q1', 'q2'],
  manifest: { newCards: 2, reviewCards: 3 },
  currentIndex: 1,
  sessionStats: { correct: 1, hard: 0, again: 1, skipped: 0 },
  remainingSeconds: 600,
  updatedAt: '2026-11-02T00:00:00.000Z',
};
// A fixed "now" one minute after the sample was saved keeps these tests independent of the clock.
const NOW = Date.parse(sample.updatedAt) + 60_000;

describe('activeSession', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
    localStorage.clear();
  });

  it('saves and reads back an active session', () => {
    saveActiveSession(sample);
    expect(JSON.parse(localStorage.getItem(ACTIVE_SESSION_KEY) as string)).toEqual(sample);
    expect(getActiveSession(NOW)).toEqual(sample);
  });

  it('drops and removes a session older than the max age', () => {
    saveActiveSession(sample);
    expect(getActiveSession(Date.parse(sample.updatedAt) + ACTIVE_SESSION_MAX_AGE_MS - 1000)).toEqual(sample);
    expect(getActiveSession(Date.parse(sample.updatedAt) + ACTIVE_SESSION_MAX_AGE_MS + 1000)).toBeNull();
    expect(localStorage.getItem(ACTIVE_SESSION_KEY)).toBeNull();
  });

  it('drops a session that is already finished or has an unreadable timestamp', () => {
    saveActiveSession({ ...sample, currentIndex: 2 });
    expect(getActiveSession(NOW)).toBeNull();
    expect(localStorage.getItem(ACTIVE_SESSION_KEY)).toBeNull();

    saveActiveSession({ ...sample, questionIds: [], currentIndex: 0 });
    expect(getActiveSession(NOW)).toBeNull();

    saveActiveSession({ ...sample, updatedAt: 'not a date' });
    expect(getActiveSession(NOW)).toBeNull();
  });

  it('returns null when nothing is stored', () => {
    expect(getActiveSession()).toBeNull();
  });

  it('returns null for corrupted JSON', () => {
    localStorage.setItem(ACTIVE_SESSION_KEY, '{not json');
    expect(getActiveSession()).toBeNull();
  });

  it('returns null for valid JSON that fails validation', () => {
    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify({ config: sample.config, currentIndex: 0 }));
    expect(getActiveSession()).toBeNull();

    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify({ ...sample, questionIds: 'nope' }));
    expect(getActiveSession()).toBeNull();

    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify({ ...sample, currentIndex: 'two' }));
    expect(getActiveSession()).toBeNull();

    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify({ ...sample, config: undefined }));
    expect(getActiveSession()).toBeNull();

    localStorage.setItem(ACTIVE_SESSION_KEY, JSON.stringify(null));
    expect(getActiveSession()).toBeNull();
  });

  it('clears the stored session', () => {
    saveActiveSession(sample);
    expect(getActiveSession(NOW)).not.toBeNull();
    clearActiveSession();
    expect(localStorage.getItem(ACTIVE_SESSION_KEY)).toBeNull();
    expect(getActiveSession(NOW)).toBeNull();
  });

  it('never throws when localStorage access throws', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('storage blocked');
    });

    expect(() => getActiveSession()).not.toThrow();
    expect(getActiveSession()).toBeNull();
    expect(() => saveActiveSession(sample)).not.toThrow();
    expect(() => clearActiveSession()).not.toThrow();
    expect(isSyncDirty()).toBe(false);
    expect(() => markSyncDirty(true)).not.toThrow();
  });
});

describe('sync dirty flag', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('is false by default, toggles true and back to false', () => {
    expect(isSyncDirty()).toBe(false);
    markSyncDirty(true);
    expect(isSyncDirty()).toBe(true);
    expect(localStorage.getItem(SYNC_DIRTY_KEY)).toBe('true');
    markSyncDirty(false);
    expect(isSyncDirty()).toBe(false);
    expect(localStorage.getItem(SYNC_DIRTY_KEY)).toBeNull();
  });
});

describe('planOnlineFlush', () => {
  const review = (date: string, repetition = 1) => ({ repetition, interval: 1, easiness: 2.5, nextReviewDate: date });

  it('pushes local progress as is when no remote snapshot has arrived yet', () => {
    const local = { q1: review('2026-11-03T00:00:00.000Z') };
    expect(planOnlineFlush(local, undefined)).toEqual({ nextLocal: null, push: JSON.stringify(local) });
    expect(planOnlineFlush({}, undefined)).toEqual({ nextLocal: null, push: null });
  });

  it('keeps reviews another device saved while this one was offline', () => {
    const local = { q1: review('2026-11-03T00:00:00.000Z') };
    const remote = { q2: review('2026-11-04T00:00:00.000Z') };
    const { nextLocal, push } = planOnlineFlush(local, JSON.stringify(remote));
    expect(nextLocal).toEqual({ ...local, ...remote });
    expect(JSON.parse(push as string)).toEqual({ ...local, ...remote });
  });

  it('pushes nothing when the remote already holds everything', () => {
    const local = { q1: review('2026-11-03T00:00:00.000Z') };
    expect(planOnlineFlush(local, JSON.stringify(local))).toEqual({ nextLocal: null, push: null });
  });
});
