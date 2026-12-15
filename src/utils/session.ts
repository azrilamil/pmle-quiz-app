import type { Question } from '../components/QuestionCard';
import type { ReviewData } from './spacedRepetition';
import { sortQuestionsSequentially } from './sorting';

export interface SessionOptions {
  maxNew: number;
  maxReview: number;
  sessionType: 'deep' | 'commute';
  selectedSections: string[];
}

export interface Session {
  questions: Question[];
  manifest: { newCards: number; reviewCards: number };
}

/**
 * Pick the questions for a study session from SM-2 progress. Pure: the caller passes the question
 * bank, the stored progress and the current time, so the result is deterministic and testable.
 */
export function buildSession(
  allQuestions: Question[],
  progress: Record<string, ReviewData>,
  options: SessionOptions,
  now: number,
): Session {
  const { maxNew, maxReview, sessionType, selectedSections } = options;

  const dueQuestions: Question[] = [];
  const pendingReviewQuestions: { q: Question; nextDate: number }[] = [];
  const newQuestions: Question[] = [];

  const activeQuestionsPool = allQuestions.filter((q) => {
    if (selectedSections.length === 0) return false;
    return selectedSections.some((sec) => q.domain.startsWith(`Section ${sec}`));
  });

  activeQuestionsPool.forEach((q) => {
    const p = progress[q.id];
    if (p) {
      const nextDate = new Date(p.nextReviewDate).getTime();
      if (nextDate <= now) {
        dueQuestions.push(q);
      } else {
        pendingReviewQuestions.push({ q, nextDate });
      }
    } else {
      newQuestions.push(q);
    }
  });

  dueQuestions.sort((a, b) => {
    const pA = progress[a.id];
    const pB = progress[b.id];
    return new Date(pA.nextReviewDate).getTime() - new Date(pB.nextReviewDate).getTime();
  });

  pendingReviewQuestions.sort((a, b) => a.nextDate - b.nextDate);

  let selected: Question[];

  if (sessionType === 'commute') {
    if (newQuestions.length > 0) {
      selected = sortQuestionsSequentially(newQuestions).slice(0, maxNew);
    } else {
      let reviewPool = [...dueQuestions];
      if (reviewPool.length < maxReview) {
        const extraNeeded = maxReview - reviewPool.length;
        const extraReview = pendingReviewQuestions.slice(0, extraNeeded).map(item => item.q);
        reviewPool = [...reviewPool, ...extraReview];
      }
      selected = sortQuestionsSequentially(reviewPool).slice(0, maxReview);
    }
  } else {
    const sortedNew = sortQuestionsSequentially(newQuestions);
    const chosenNew = sortedNew.slice(0, maxNew);

    const targetTotal = maxNew + maxReview;
    const reviewNeeded = targetTotal - chosenNew.length;

    let reviewPool = [...dueQuestions];
    if (reviewPool.length < reviewNeeded) {
      const extraNeeded = reviewNeeded - reviewPool.length;
      const extraReview = pendingReviewQuestions.slice(0, extraNeeded).map(item => item.q);
      reviewPool = [...reviewPool, ...extraReview];
    }
    const chosenReview = reviewPool.slice(0, reviewNeeded);

    const sortedChosenNew = sortQuestionsSequentially(chosenNew);
    const sortedChosenReview = sortQuestionsSequentially(chosenReview);

    selected = [...sortedChosenNew, ...sortedChosenReview];
  }
  
  if (selected.length === 0 && activeQuestionsPool.length > 0) {
    selected = sortQuestionsSequentially(activeQuestionsPool).slice(0, maxNew + maxReview);
  }
  
  const countNew = selected.filter(q => !progress[q.id]).length;
  const countReview = selected.filter(q => progress[q.id]).length;
  return { questions: selected, manifest: { newCards: countNew, reviewCards: countReview } };
}
