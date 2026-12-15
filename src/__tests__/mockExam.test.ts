import { describe, it, expect, beforeEach } from 'vitest';
import {
  ACTIVE_MOCK_EXAM_KEY,
  MOCK_EXAM_DURATION_SECONDS,
  MOCK_HISTORY_KEY,
  PASS_READINESS_THRESHOLD,
  appendMockHistory,
  clearActiveMockExam,
  computeBlueprintQuotas,
  createMockExamSession,
  generateMockExamQuestions,
  getActiveMockExam,
  getMockHistory,
  saveActiveMockExam,
  scoreMockExam,
} from '../utils/mockExam';
import { parseCardHtml } from '../utils/parseCardHtml';
import type { Question } from '../components/QuestionCard';
import type { ReviewData } from '../utils/spacedRepetition';
import questionsRaw from '../data/questions.json';

const sampleQuestions = questionsRaw as Question[];
const SECTION_DOMAINS = [
  'Section 1: Architecting low-code AI solutions',
  'Section 2: Collaborating within and across teams to manage data and models',
  'Section 3: Scaling prototypes into ML models',
  'Section 4: Serving and scaling models',
  'Section 5: Automating and orchestrating ML pipelines',
  'Section 6: Monitoring AI solutions',
];
// Expand the 8 sample questions into a deterministic 72-question pool across sections 1..6 for 50Q/60Q quota tests.
const questions: Question[] = SECTION_DOMAINS.flatMap((domain, secIdx) =>
  Array.from({ length: 12 }, (_, idx) => {
    const base = sampleQuestions[(secIdx * 12 + idx) % sampleQuestions.length];
    return {
      ...base,
      id: `mock-pool-${secIdx + 1}-${idx + 1}`,
      originalId: `mock-pool-${secIdx + 1}-${idx + 1}`,
      domain,
    };
  }),
);

describe('mockExam utilities', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('allocates 50Q and 60Q quotas matching June 2026 section blueprint weights', () => {
    const q50 = computeBlueprintQuotas(50);
    const sum50 = Object.values(q50).reduce((a, b) => a + b, 0);
    expect(sum50).toBe(50);
    expect(q50['3']).toBeGreaterThanOrEqual(10);
    expect(q50['4']).toBeGreaterThanOrEqual(9);
    expect(q50['5']).toBeGreaterThanOrEqual(8);
    expect(q50['1']).toBeGreaterThanOrEqual(6);

    const q60 = computeBlueprintQuotas(60);
    const sum60 = Object.values(q60).reduce((a, b) => a + b, 0);
    expect(sum60).toBe(60);
    expect(q60['3']).toBeGreaterThanOrEqual(12);
    expect(q60['4']).toBeGreaterThanOrEqual(11);
  });

  it('generates deterministic 50Q and 60Q exams with the same seed', () => {
    const first = generateMockExamQuestions(questions, {}, { questionCount: 50, strategy: 'random', seed: 42 });
    const second = generateMockExamQuestions(questions, {}, { questionCount: 50, strategy: 'random', seed: 42 });
    const diffSeed = generateMockExamQuestions(questions, {}, { questionCount: 50, strategy: 'random', seed: 99 });

    expect(first).toHaveLength(50);
    expect(first.map((q) => q.id)).toEqual(second.map((q) => q.id));
    expect(first.map((q) => q.id)).not.toEqual(diffSeed.map((q) => q.id));

    const sixty = generateMockExamQuestions(questions, {}, { questionCount: 60, strategy: 'unseen_weak', seed: 42 });
    expect(sixty).toHaveLength(60);
    expect(new Set(sixty.map((q) => q.id)).size).toBe(60);
  });

  it('prefers unseen and weak questions over mastered ones in unseen_weak mode', () => {
    const progress: Record<string, ReviewData> = {};
    // Mark all Section 1 questions except one as strongly mastered
    const sec1 = questions.filter((q) => q.domain.startsWith('Section 1'));
    const unseenTarget = sec1[0];
    const weakTarget = sec1[1];
    sec1.slice(2).forEach((q) => {
      progress[q.id] = {
        repetition: 5,
        interval: 30,
        easiness: 2.7,
        nextReviewDate: new Date(Date.now() + 30 * 86400_000).toISOString(),
      };
    });
    progress[weakTarget.id] = {
      repetition: 1,
      interval: 1,
      easiness: 1.4,
      nextReviewDate: new Date(Date.now() - 86400_000).toISOString(),
    };

    const picked = generateMockExamQuestions(questions, progress, {
      questionCount: 50,
      strategy: 'unseen_weak',
      seed: 123,
    });
    const pickedIds = new Set(picked.map((q) => q.id));
    expect(pickedIds.has(unseenTarget.id)).toBe(true);
    expect(pickedIds.has(weakTarget.id)).toBe(true);
  });

  it('scores answers accurately including multi-select and readiness goal threshold (85%)', () => {
    const sample = generateMockExamQuestions(questions, {}, { questionCount: 50, strategy: 'random', seed: 7 });
    const allCorrectSelections: Record<string, string[]> = {};
    sample.forEach((q) => {
      allCorrectSelections[q.id] = parseCardHtml(q.cardHTML, q.type).correctAnswers;
    });

    const perfect = scoreMockExam(sample, allCorrectSelections);
    expect(perfect.overallPercentage).toBe(100);
    expect(perfect.passReadiness).toBe(true);
    expect(perfect.correctCount).toBe(50);
    expect(perfect.unansweredCount).toBe(0);
    expect(perfect.missedQuestionIds).toEqual([]);
    expect(perfect.sectionBreakdown).toHaveLength(6);

    // Leave 8 unanswered/wrong -> 42/50 = 84% -> below the 85% readiness goal
    const belowSelections = { ...allCorrectSelections };
    sample.slice(0, 8).forEach((q) => {
      delete belowSelections[q.id];
    });
    const below = scoreMockExam(sample, belowSelections);
    expect(below.overallPercentage).toBe(84);
    expect(below.passReadiness).toBe(false);
    expect(below.unansweredCount).toBe(8);
    expect(below.missedQuestionIds).toHaveLength(8);

    // Leave 7 unanswered/wrong -> 43/50 = 86% -> at or above the 85% readiness goal
    const aboveSelections = { ...allCorrectSelections };
    sample.slice(0, 7).forEach((q) => {
      delete aboveSelections[q.id];
    });
    const above = scoreMockExam(sample, aboveSelections);
    expect(above.overallPercentage).toBe(86);
    expect(above.passReadiness).toBe(true);
    expect(above.unansweredCount).toBe(7);
    expect(above.missedQuestionIds).toHaveLength(7);
  });

  it('exposes a readiness goal threshold of 85 percent', () => {
    expect(PASS_READINESS_THRESHOLD).toBe(85);
  });

  it('persists active mock exam and mock history under dedicated storage keys', () => {
    const session = createMockExamSession(questions, {}, {
      questionCount: 50,
      strategy: 'unseen_weak',
      seed: 2026,
      now: 1700000000000,
    });
    expect(session.remainingSeconds).toBe(MOCK_EXAM_DURATION_SECONDS);
    expect(session.questionIds).toHaveLength(50);

    saveActiveMockExam({
      ...session,
      currentIndex: 12,
      flaggedIds: [session.questionIds[0]],
      selections: { [session.questionIds[0]]: ['B'] },
      strikes: { [session.questionIds[1]]: ['A'] },
    });

    const loaded = getActiveMockExam();
    expect(loaded).not.toBeNull();
    expect(loaded!.currentIndex).toBe(12);
    expect(loaded!.flaggedIds).toEqual([session.questionIds[0]]);
    expect(localStorage.getItem(ACTIVE_MOCK_EXAM_KEY)).toBeTruthy();

    clearActiveMockExam();
    expect(getActiveMockExam()).toBeNull();

    const examQs = session.questionIds.map((id) => questions.find((q) => q.id === id)!);
    const result = scoreMockExam(examQs, {});
    const history = appendMockHistory({
      ...result,
      id: session.id,
      completedAt: new Date(1700003600000).toISOString(),
      durationSecondsUsed: 3600,
      questionCount: 50,
      strategy: 'unseen_weak',
    });
    expect(history).toHaveLength(1);
    expect(getMockHistory()).toHaveLength(1);
    expect(localStorage.getItem(MOCK_HISTORY_KEY)).toBeTruthy();
  });
});
