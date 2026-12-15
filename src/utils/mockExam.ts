import type { Question } from '../components/QuestionCard';
import type { ReviewData } from './spacedRepetition';
import { parseCardHtml } from './parseCardHtml';
import { BLUEPRINT_SECTIONS, getQuestionSectionNumber } from './questionMeta';

export const ACTIVE_MOCK_EXAM_KEY = 'gcp_pmle_active_mock_exam';
export const MOCK_HISTORY_KEY = 'gcp_pmle_mock_history';
export const MOCK_EXAM_DURATION_SECONDS = 120 * 60;
export const PASS_READINESS_THRESHOLD = 85;

export type MockSelectionStrategy = 'unseen_weak' | 'random';

export interface PersistedMockExam {
  id: string;
  questionCount: 50 | 60;
  strategy: MockSelectionStrategy;
  questionIds: string[];
  selections: Record<string, string[]>;
  flaggedIds: string[];
  strikes: Record<string, string[]>;
  currentIndex: number;
  remainingSeconds: number;
  shuffleSeed: number;
  startedAt: string;
  updatedAt: string;
}

export interface SectionScoreBreakdown {
  section: string;
  shortLabel: string;
  label: string;
  weight: number;
  correct: number;
  total: number;
  percentage: number;
}

export interface MockExamResult {
  overallPercentage: number;
  correctCount: number;
  totalCount: number;
  unansweredCount: number;
  passReadiness: boolean;
  sectionBreakdown: SectionScoreBreakdown[];
  missedQuestionIds: string[];
}

export interface MockHistoryEntry extends MockExamResult {
  id: string;
  completedAt: string;
  durationSecondsUsed: number;
  questionCount: number;
  strategy: MockSelectionStrategy;
}

export function formatHMS(totalSeconds: number): string {
  const clamped = Math.max(0, Math.floor(totalSeconds));
  const h = Math.floor(clamped / 3600);
  const m = Math.floor((clamped % 3600) / 60);
  const s = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
}

export function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i += 1) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

export function createSeededRng(seed: number): () => number {
  let state = (seed >>> 0) || 1;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function shuffleWithSeed<T>(items: readonly T[], seed: number): T[] {
  const copy = [...items];
  const rng = createSeededRng(seed);
  for (let i = copy.length - 1; i > 0; i -= 1) {
    const j = Math.floor(rng() * (i + 1));
    [copy[i], copy[j]] = [copy[j], copy[i]];
  }
  return copy;
}

export function computeBlueprintQuotas(
  targetCount: number,
  availableCounts?: Record<string, number>,
): Record<string, number> {
  const totalWeight = BLUEPRINT_SECTIONS.reduce((sum, s) => sum + s.weight, 0);
  const totalAvailable = availableCounts
    ? BLUEPRINT_SECTIONS.reduce((sum, s) => sum + (availableCounts[s.id] ?? 0), 0)
    : targetCount;
  const effectiveTarget = Math.max(0, Math.min(targetCount, totalAvailable));

  const quotas: Record<string, number> = {};
  const remainders: Array<{ id: string; rem: number; weight: number }> = [];
  let assigned = 0;

  for (const sec of BLUEPRINT_SECTIONS) {
    const exact = (effectiveTarget * sec.weight) / totalWeight;
    const cap = availableCounts ? (availableCounts[sec.id] ?? 0) : effectiveTarget;
    const base = Math.min(cap, Math.floor(exact));
    quotas[sec.id] = base;
    assigned += base;
    remainders.push({ id: sec.id, rem: exact - Math.floor(exact), weight: sec.weight });
  }

  remainders.sort((a, b) => {
    if (b.rem !== a.rem) return b.rem - a.rem;
    if (b.weight !== a.weight) return b.weight - a.weight;
    return Number(a.id) - Number(b.id);
  });

  // First pass: distribute remaining slots by largest remainder within section caps.
  while (assigned < effectiveTarget) {
    let progressed = false;
    for (const entry of remainders) {
      if (assigned >= effectiveTarget) break;
      const cap = availableCounts ? (availableCounts[entry.id] ?? 0) : effectiveTarget;
      if (quotas[entry.id] < cap) {
        quotas[entry.id] += 1;
        assigned += 1;
        progressed = true;
      }
    }
    if (!progressed) break;
  }

  return quotas;
}

export function generateMockExamQuestions(
  allQuestions: Question[],
  progress: Record<string, ReviewData>,
  options: {
    questionCount: 50 | 60;
    strategy: MockSelectionStrategy;
    seed: number;
    now?: number;
  },
): Question[] {
  const now = options.now ?? Date.now();
  const bySection = new Map<string, Question[]>();
  for (const sec of BLUEPRINT_SECTIONS) {
    bySection.set(sec.id, []);
  }

  for (const q of allQuestions) {
    const secId = getQuestionSectionNumber(q);
    if (secId && bySection.has(secId)) {
      bySection.get(secId)!.push(q);
    }
  }

  const sectionPools: Record<string, Question[]> = {};
  const availableCounts: Record<string, number> = {};
  for (const sec of BLUEPRINT_SECTIONS) {
    const pool = bySection.get(sec.id) || [];
    sectionPools[sec.id] = pool;
    availableCounts[sec.id] = pool.length;
  }

  const quotas = computeBlueprintQuotas(options.questionCount, availableCounts);
  const picked: Question[] = [];

  for (const sec of BLUEPRINT_SECTIONS) {
    const pool = sectionPools[sec.id] || [];
    const secSeed = (options.seed + Number(sec.id) * 1013) >>> 0;
    const quota = quotas[sec.id] || 0;

    if (options.strategy === 'random') {
      const shuffled = shuffleWithSeed(pool, secSeed);
      picked.push(...shuffled.slice(0, quota));
      continue;
    }

    // Prefer unseen, then weak/due (low easiness or low repetition or past due), then remaining.
    const unseen = shuffleWithSeed(
      pool.filter((q) => !progress[q.id]),
      secSeed + 7,
    );

    const reviewed = shuffleWithSeed(
      pool.filter((q) => Boolean(progress[q.id])),
      secSeed + 13,
    );

    const weakOrDue: Question[] = [];
    const mastered: Question[] = [];
    for (const q of reviewed) {
      const p = progress[q.id];
      const isDue = Date.parse(p.nextReviewDate) <= now;
      if (p.easiness < 2.3 || p.repetition <= 1 || isDue) {
        weakOrDue.push(q);
      } else {
        mastered.push(q);
      }
    }

    weakOrDue.sort((a, b) => {
      const pa = progress[a.id];
      const pb = progress[b.id];
      if (pa.easiness !== pb.easiness) return pa.easiness - pb.easiness;
      if (pa.repetition !== pb.repetition) return pa.repetition - pb.repetition;
      return Date.parse(pa.nextReviewDate) - Date.parse(pb.nextReviewDate);
    });

    const ordered = [
      ...unseen,
      ...weakOrDue,
      ...mastered,
    ];
    picked.push(...ordered.slice(0, quota));
  }

  return shuffleWithSeed(picked, (options.seed + 7919) >>> 0);
}

export function createMockExamSession(
  allQuestions: Question[],
  progress: Record<string, ReviewData>,
  options: {
    questionCount: 50 | 60;
    strategy: MockSelectionStrategy;
    seed?: number;
    now?: number;
  },
): PersistedMockExam {
  const nowMs = options.now ?? Date.now();
  const shuffleSeed = options.seed ?? ((nowMs ^ 0x5f3759df) >>> 0);
  const selected = generateMockExamQuestions(allQuestions, progress, {
    questionCount: options.questionCount,
    strategy: options.strategy,
    seed: shuffleSeed,
    now: nowMs,
  });
  const iso = new Date(nowMs).toISOString();

  return {
    id: `mock-${nowMs}-${shuffleSeed.toString(36)}`,
    questionCount: options.questionCount,
    strategy: options.strategy,
    questionIds: selected.map((q) => q.id),
    selections: {},
    flaggedIds: [],
    strikes: {},
    currentIndex: 0,
    remainingSeconds: MOCK_EXAM_DURATION_SECONDS,
    shuffleSeed,
    startedAt: iso,
    updatedAt: iso,
  };
}

function normalizeLetters(letters: readonly string[] | undefined): string[] {
  if (!letters || letters.length === 0) return [];
  return Array.from(new Set(letters.map((l) => l.trim().toUpperCase()).filter(Boolean))).sort();
}

export function scoreMockExam(
  examQuestions: Question[],
  selections: Record<string, string[]>,
): MockExamResult {
  const secStats = new Map<string, { correct: number; total: number }>();
  for (const sec of BLUEPRINT_SECTIONS) {
    secStats.set(sec.id, { correct: 0, total: 0 });
  }

  let correctCount = 0;
  let unansweredCount = 0;
  const missedQuestionIds: string[] = [];

  for (const q of examQuestions) {
    const parsed = parseCardHtml(q.cardHTML, q.type);
    const expected = normalizeLetters(parsed.correctAnswers);
    const chosen = normalizeLetters(selections[q.id]);

    if (chosen.length === 0) {
      unansweredCount += 1;
    }

    const isCorrect =
      expected.length > 0 &&
      chosen.length === expected.length &&
      expected.every((val, idx) => val === chosen[idx]);

    const secId = getQuestionSectionNumber(q);
    if (secId && secStats.has(secId)) {
      const bucket = secStats.get(secId)!;
      bucket.total += 1;
      if (isCorrect) bucket.correct += 1;
    }

    if (isCorrect) {
      correctCount += 1;
    } else {
      missedQuestionIds.push(q.id);
    }
  }

  const totalCount = examQuestions.length;
  const overallPercentage = totalCount > 0 ? Math.round((correctCount / totalCount) * 100) : 0;

  const sectionBreakdown: SectionScoreBreakdown[] = BLUEPRINT_SECTIONS.map((sec) => {
    const bucket = secStats.get(sec.id) || { correct: 0, total: 0 };
    return {
      section: sec.id,
      shortLabel: sec.short,
      label: sec.name,
      weight: sec.weight,
      correct: bucket.correct,
      total: bucket.total,
      percentage: bucket.total > 0 ? Math.round((bucket.correct / bucket.total) * 100) : 0,
    };
  });

  return {
    overallPercentage,
    correctCount,
    totalCount,
    unansweredCount,
    passReadiness: overallPercentage >= PASS_READINESS_THRESHOLD,
    sectionBreakdown,
    missedQuestionIds,
  };
}

export function getActiveMockExam(): PersistedMockExam | null {
  try {
    const raw = localStorage.getItem(ACTIVE_MOCK_EXAM_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as PersistedMockExam | null;
    if (!parsed || !Array.isArray(parsed.questionIds) || parsed.questionIds.length === 0) {
      return null;
    }
    if (typeof parsed.currentIndex !== 'number' || typeof parsed.remainingSeconds !== 'number') {
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

export function saveActiveMockExam(exam: PersistedMockExam): void {
  try {
    localStorage.setItem(ACTIVE_MOCK_EXAM_KEY, JSON.stringify(exam));
  } catch {
    // Storage unavailable, ignore.
  }
}

export function clearActiveMockExam(): void {
  try {
    localStorage.removeItem(ACTIVE_MOCK_EXAM_KEY);
  } catch {
    // Storage unavailable, ignore.
  }
}

export function getMockHistory(): MockHistoryEntry[] {
  try {
    const raw = localStorage.getItem(MOCK_HISTORY_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as MockHistoryEntry[]) : [];
  } catch {
    return [];
  }
}

export function appendMockHistory(entry: MockHistoryEntry): MockHistoryEntry[] {
  const existing = getMockHistory();
  const next = [entry, ...existing.filter((item) => item.id !== entry.id)].slice(0, 30);
  try {
    localStorage.setItem(MOCK_HISTORY_KEY, JSON.stringify(next));
  } catch {
    // Storage unavailable, ignore.
  }
  return next;
}
