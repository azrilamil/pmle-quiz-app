import type { Question } from '../components/QuestionCard';
// `?url` makes Vite emit questions.json as a hashed static asset instead of bundling it into the
// JavaScript, so the app code stays small and the question bank is cached separately.
import questionsUrl from './questions.json?url';

let pending: Promise<Question[]> | null = null;

/** Fetch the question bank once; a failed load is not cached, so a retry fetches again. */
export function loadQuestions(): Promise<Question[]> {
  if (!pending) {
    pending = fetch(questionsUrl)
      .then(res => {
        if (!res.ok) throw new Error(`Failed to load questions (HTTP ${res.status})`);
        return res.json() as Promise<Question[]>;
      })
      .catch(err => {
        pending = null;
        throw err;
      });
  }
  return pending;
}

export const QUESTIONS_URL = questionsUrl;
