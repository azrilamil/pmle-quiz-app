import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';

// Use the real loader here (setup.ts mocks it for the other tests).
vi.unmock('../data/questionsLoader');

vi.mock('convex/react', () => ({
  useQuery: () => undefined,
  useMutation: () => vi.fn(async () => {}),
}));

describe('questions loader (code-split question bank)', () => {
  beforeEach(() => {
    vi.resetModules();
  });

  it('fetches the hashed questions asset once and caches it', async () => {
    const data = [{ id: 'exam-card-1' }];
    const fetchMock = vi.fn(async () => new Response(JSON.stringify(data)));
    vi.stubGlobal('fetch', fetchMock);
    const { loadQuestions, QUESTIONS_URL } = await import('../data/questionsLoader');
    expect(QUESTIONS_URL).toMatch(/questions\.json/);
    await expect(loadQuestions()).resolves.toEqual(data);
    await expect(loadQuestions()).resolves.toEqual(data);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(fetchMock).toHaveBeenCalledWith(QUESTIONS_URL);
  });

  it('does not cache a failed load, so retry fetches again', async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response('down', { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify([])));
    vi.stubGlobal('fetch', fetchMock);
    const { loadQuestions } = await import('../data/questionsLoader');
    await expect(loadQuestions()).rejects.toThrow(/HTTP 503/);
    await expect(loadQuestions()).resolves.toEqual([]);
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('App shows loading, then an error with Retry, then the dashboard', async () => {
    const questions = (await import('../data/questions.json')).default;
    let fail = true;
    vi.stubGlobal('fetch', vi.fn(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('questions')) {
        return fail ? new Response('down', { status: 503 }) : new Response(JSON.stringify(questions));
      }
      return new Response(JSON.stringify({ version: 'x' }));
    }));
    vi.spyOn(console, 'error').mockImplementation(() => {});
    const { default: App } = await import('../App');
    render(<App />);
    expect(screen.getByText('Loading question bank...')).toBeTruthy();
    expect(await screen.findByText(/Could not load the question bank/)).toBeTruthy();
    fail = false;
    fireEvent.click(screen.getByText('Retry'));
    expect(await screen.findByRole('heading', { level: 1, name: 'GCP PMLE Prep' })).toBeTruthy();
  });
});
