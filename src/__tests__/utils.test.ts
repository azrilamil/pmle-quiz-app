import { describe, it, expect } from 'vitest';
import {
  mergeProgress,
  reconcileRemote,
  validateAndSanitizeSyncPayload,
  mergeSyncPayloads,
  type SyncPayloadV2,
} from '../utils/progressSync';
import { buildFlashcardPool, countDueFlashcards, maskServiceName, pickHint, isFlashcardDue } from '../utils/flashcards';
import { buildSession } from '../utils/session';
import { OFFICIAL_EXAM_GUIDE_PDF_URL } from '../utils/questionMeta';
import type { ReviewData } from '../utils/spacedRepetition';
import type { MockHistoryEntry } from '../utils/mockExam';
import type { Question } from '../components/QuestionCard';
import questionsRaw from '../data/questions.json';

const e = (rep: number, date: string, extra: Partial<ReviewData> = {}): ReviewData => ({
  repetition: rep, interval: 1, easiness: 2.5, nextReviewDate: date, ...extra,
});

const mockEntry = (id: string, completedAt: string): MockHistoryEntry => ({
  id,
  completedAt,
  durationSecondsUsed: 1200,
  questionCount: 50,
  strategy: 'random',
  overallPercentage: 80,
  correctCount: 40,
  totalCount: 50,
  unansweredCount: 0,
  passReadiness: true,
  sectionBreakdown: [],
  missedQuestionIds: [],
});

describe('progressSync', () => {
  it('mergeProgress: higher repetition wins, then the later date, and bookmarks union', () => {
    const local = { a: e(1, '2026-01-01'), b: e(2, '2026-01-01'), c: e(1, '2026-01-01'), d: e(1, '2026-01-01', { bookmarked: true }) };
    const remote = { a: e(2, '2026-01-01'), b: e(1, '2026-02-01'), c: e(1, '2026-03-01'), d: e(3, '2026-01-01'), z: e(1, '2026-01-01') };
    const m = mergeProgress(local, remote);
    expect(m.a.repetition).toBe(2);
    expect(m.b.repetition).toBe(2);
    expect(m.c.nextReviewDate).toBe('2026-03-01');
    expect(m.d).toMatchObject({ repetition: 3, bookmarked: true });
    expect(m.z).toBeTruthy();
  });

  it('reconcileRemote: empty remote pushes non-empty local only', () => {
    expect(reconcileRemote({}, null)).toEqual({ nextLocal: null, pushRemote: null });
    const local = { a: e(1, '2026-01-01') };
    expect(reconcileRemote(local, null)).toEqual({ nextLocal: null, pushRemote: JSON.stringify(local) });
  });

  it('reconcileRemote: identical copies do nothing; invalid JSON reports an error', () => {
    const local = { a: e(1, '2026-01-01') };
    expect(reconcileRemote(local, JSON.stringify(local))).toEqual({ nextLocal: null, pushRemote: null });
    const bad = reconcileRemote(local, '{oops');
    expect(bad.nextLocal).toBeNull();
    expect(bad.pushRemote).toBeNull();
    expect(bad.error).toBeTruthy();
  });

  it('validateAndSanitizeSyncPayload: guards prototype pollution, enforces bounds, and migrates legacy flags', () => {
    const polluted = '{"version":2,"progress":{},"mockHistory":[],"examDate":null,"updatedAt":100,"__proto__":{"polluted":true}}';
    expect(validateAndSanitizeSyncPayload(polluted)).toBeNull();

    const tooManyHistory = {
      version: 2,
      progress: {},
      mockHistory: Array.from({ length: 51 }, (_, i) => mockEntry(`m-${i}`, '2026-06-01T00:00:00Z')),
      examDate: null,
      updatedAt: 100,
    };
    expect(validateAndSanitizeSyncPayload(tooManyHistory)).toBeNull();

    const tooManyProgress: Record<string, ReviewData> = {};
    for (let i = 0; i < 1001; i += 1) {
      tooManyProgress[`q-${i}`] = e(1, '2026-06-01T00:00:00Z');
    }
    expect(
      validateAndSanitizeSyncPayload({
        version: 2,
        progress: tooManyProgress,
        mockHistory: [],
        examDate: null,
        updatedAt: 100,
      }),
    ).toBeNull();

    const legacyV2 = {
      version: 2,
      progress: {
        'exam-card-1': {
          repetition: 2,
          interval: 6,
          easiness: 2.5,
          nextReviewDate: '2026-06-01T00:00:00Z',
          needsObsidianReview: true,
          contentSnapshot: '<div>old</div>',
        },
      },
      mockHistory: [mockEntry('m1', '2026-06-01T00:00:00Z')],
      examDate: '2026-12-02',
      updatedAt: 123456,
    };
    const sanitized = validateAndSanitizeSyncPayload(legacyV2);
    expect(sanitized).not.toBeNull();
    expect(sanitized?.progress['exam-card-1']).toEqual({
      repetition: 2,
      interval: 6,
      easiness: 2.5,
      nextReviewDate: '2026-06-01T00:00:00Z',
      bookmarked: true,
    });
    expect(sanitized?.examDate).toBe('2026-12-02');
  });

  it('mergeSyncPayloads: unions bookmarks, deduplicates mockHistory newest-first max 50, and takes newer examDate', () => {
    const local: SyncPayloadV2 = {
      version: 2,
      progress: {
        q1: e(1, '2026-06-01T00:00:00Z', { bookmarked: true }),
      },
      mockHistory: Array.from({ length: 30 }, (_, i) =>
        mockEntry(`shared-${i}`, `2026-05-${String((i % 28) + 1).padStart(2, '0')}T00:00:00Z`),
      ),
      examDate: '2026-11-01',
      updatedAt: 1000,
    };
    const remote: SyncPayloadV2 = {
      version: 2,
      progress: {
        q1: e(3, '2026-06-02T00:00:00Z'),
        q2: e(1, '2026-06-03T00:00:00Z', { bookmarked: true }),
      },
      mockHistory: [
        mockEntry('shared-0', '2026-05-01T00:00:00Z'),
        ...Array.from({ length: 30 }, (_, i) =>
          mockEntry(`remote-${i}`, `2026-06-${String((i % 28) + 1).padStart(2, '0')}T00:00:00Z`),
        ),
      ],
      examDate: '2026-12-15',
      updatedAt: 2000,
    };

    const merged = mergeSyncPayloads(local, remote);
    expect(merged.version).toBe(2);
    expect(merged.progress.q1).toMatchObject({ repetition: 3, bookmarked: true });
    expect(merged.progress.q2).toMatchObject({ repetition: 1, bookmarked: true });
    expect(merged.examDate).toBe('2026-12-15');
    expect(merged.updatedAt).toBe(2000);
    expect(merged.mockHistory).toHaveLength(50);
    expect(new Set(merged.mockHistory.map((m) => m.id)).size).toBe(50);
    expect(Date.parse(merged.mockHistory[0].completedAt)).toBeGreaterThanOrEqual(
      Date.parse(merged.mockHistory[1].completedAt),
    );
  });
});

describe('flashcards', () => {
  const svcs = [
    { id: 'a', name: 'Alpha Service', category: 'X', description: 'Alpha Service does a.' },
    { id: 'b', name: 'Agent Development Kit (ADK)', category: 'Y', description: 'Agent Development Kit (ADK) builds agents.' },
    { id: 'c', name: 'Gamma', category: 'X', description: 'Gamma.' },
  ];
  const now = Date.parse('2026-06-01T00:00:00Z');

  it('builds the pool by category and due status, in the order the random source gives', () => {
    const progress = { fc_a: e(1, '2026-07-01'), fc_c: e(1, '2026-05-01') };
    expect(buildFlashcardPool(svcs, 'X', true, progress, now, () => 0.5).map(s => s.id)).toEqual(['c']);
    expect(buildFlashcardPool(svcs, 'X', false, progress, now, () => 0.5).map(s => s.id)).toEqual(['a', 'c']);
    expect(buildFlashcardPool(svcs, 'all', true, {}, now, () => 0.5)).toHaveLength(3);
    expect(countDueFlashcards(svcs, progress, now)).toBe(2);
    expect(isFlashcardDue(progress, 'a', now)).toBe(false);
  });

  it('masks full name, base name, and acronym while ignoring deprecated tag', () => {
    expect(maskServiceName('Agent Development Kit and ADK work together.', 'Agent Development Kit (ADK)')).toBe(
      '[This Service] and [This Service] work together.',
    );
    expect(maskServiceName('Agent Development Kit (ADK) builds agents.', 'Agent Development Kit (ADK)')).toBe(
      '[This Service] builds agents.',
    );
    expect(maskServiceName('Pub/Sub Lite is deprecated', 'Pub/Sub Lite (deprecated)')).toBe('[This Service] is deprecated');
  });

  it('pickHint skips boilerplate and exam-relevance notes and masks the name', () => {
    const details = {
      keyPoints: ['Alpha Service overview.', 'PMLE exam relevance: low. Something.'],
      scenarios: [] as { scenario: string }[],
    };
    // Modes: description, keypoint. random 0.99 picks keypoint; only the first key point survives filtering.
    expect(pickHint(svcs[0], details, () => 0.99)).toEqual({ type: 'keypoint', content: '[This Service] overview.' });
    expect(pickHint(svcs[0], { keyPoints: [], scenarios: [] }, () => 0.99)).toEqual({ type: 'description', content: '[This Service] does a.' });
  });
});

describe('buildSession', () => {
  const qs = questionsRaw as Question[];
  const opts = { maxNew: 3, maxReview: 3, sessionType: 'deep' as const, selectedSections: ['1', '2', '3', '4', '5', '6'] };

  it('is deterministic and uses the given time to split due from pending reviews', () => {
    const progress = { [qs[0].id]: e(1, '2026-06-10T00:00:00Z') };
    const before = buildSession(qs, progress, { ...opts, maxReview: 0 }, Date.parse('2026-06-01T00:00:00Z'));
    const after = buildSession(qs, progress, { ...opts, maxReview: 1 }, Date.parse('2026-06-20T00:00:00Z'));
    expect(before.manifest).toEqual({ newCards: 3, reviewCards: 0 });
    expect(after.manifest).toEqual({ newCards: 3, reviewCards: 1 });
    expect(after.questions.map(q => q.id)).toContain(qs[0].id);
    expect(buildSession(qs, {}, opts, 0).questions.map(q => q.id)).toEqual(buildSession(qs, {}, opts, 0).questions.map(q => q.id));
  });

  it('no sections selected gives an empty session', () => {
    expect(buildSession(qs, {}, { ...opts, selectedSections: [] }, 0).questions).toEqual([]);
  });

  it('keeps bookmarked questions in normal study pools', () => {
    const progress = {
      [qs[0].id]: e(1, '2026-06-01T00:00:00Z', { bookmarked: true }),
    };
    const session = buildSession(qs, progress, { ...opts, maxNew: 0, maxReview: 1 }, Date.parse('2026-06-20T00:00:00Z'));
    expect(session.questions.map((q) => q.id)).toContain(qs[0].id);
  });
});

describe('questionMeta', () => {
  it('exports the official PMLE exam guide PDF URL', () => {
    expect(OFFICIAL_EXAM_GUIDE_PDF_URL).toBe(
      'https://services.google.com/fh/files/misc/professional_machine_learning_engineer_exam_guide_english.pdf',
    );
  });
});
