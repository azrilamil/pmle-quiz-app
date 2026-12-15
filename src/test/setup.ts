import { afterEach, beforeEach, vi } from 'vitest';
import { cleanup } from '@testing-library/react';

beforeEach(() => {
  window.scrollTo = vi.fn();
});

afterEach(() => {
  cleanup();
  localStorage.clear();
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

// The app fetches questions.json at runtime; tests use the same data without a network call.
vi.mock('../data/questionsLoader', async () => {
  const data = (await import('../data/questions.json')).default;
  return { loadQuestions: () => Promise.resolve(data), QUESTIONS_URL: '/questions.json' };
});
