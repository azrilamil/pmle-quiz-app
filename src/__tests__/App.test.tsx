import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { render, screen, act, waitFor, fireEvent, within } from '@testing-library/react';
import type { ReviewData } from '../utils/spacedRepetition';
import { isSyncDirty, markSyncDirty, type SyncPayloadV2 } from '../utils/progressSync';
import { hashSyncKey } from '../utils/syncCrypto';
import questionsRaw from '../data/questions.json';

const convex = vi.hoisted(() => ({
  remote: undefined as string | null | undefined,
  save: null as null | ((args: { keyHash: string; data: string }) => Promise<{ success: boolean }>),
  queryError: null as Error | null,
}));

vi.mock('convex/react', () => ({
  useQuery: (_fn: unknown, args: unknown) => {
    if (args !== 'skip' && convex.queryError) throw convex.queryError;
    return args === 'skip' ? undefined : convex.remote;
  },
  useMutation: () => convex.save,
}));

beforeEach(() => {
  convex.queryError = null;
  window.history.replaceState(null, '', '/');
});

import App from '../App';
import UtilityControls from '../components/UtilityControls';
import { DEFAULT_UI_PREFERENCES } from '../utils/preferences';

const indexCssRaw = fs.readFileSync(path.resolve(__dirname, '../index.css'), 'utf8');

async function renderApp() {
  const r = render(<App />);
  await screen.findByRole('heading', { level: 1, name: 'GCP PMLE Prep' });
  return r;
}

const questions = questionsRaw as { id: string; originalId: string; cardHTML: string }[];
const KEY = 'gcp_pmle_quiz_progress';
const SYNC_KEY_STORAGE = 'gcp_pmle_sync_key_v2';
const VALID_SYNC_KEY = 'PMLE-0123-4567-89AB-CDEF-GHJK';

const e = (rep: number, date: string, extra: Partial<ReviewData> = {}): ReviewData => ({
  repetition: rep,
  interval: 1,
  easiness: 2.5,
  nextReviewDate: date,
  ...extra,
});
const stored = () => JSON.parse(localStorage.getItem(KEY) || '{}') as Record<string, ReviewData>;

describe('App navigation, modals, and portfolio footer', () => {
  beforeEach(() => {
    localStorage.clear();
    convex.save = vi.fn(async () => ({ success: true })) as unknown as typeof convex.save;
    convex.remote = undefined;
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ version: 'x' }))));
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('renders single-row 5-tab desktop nav and aligned mobile bottom nav without Archetypes or Obsidian', async () => {
    await renderApp();

    const desktopNav = screen.getByLabelText('Desktop Navigation');
    const desktopButtons = within(desktopNav).getAllByRole('button');
    const desktopTabLabels = desktopButtons.slice(0, 5).map((b) => b.textContent?.trim());
    expect(desktopTabLabels).toEqual(['Study', 'Browse', 'Services', 'Flashcards', 'Framework']);
    expect(screen.queryByText(/Archetypes/i)).toBeNull();
    expect(document.body.textContent).not.toContain('Obsidian');
    expect(document.body.textContent).not.toContain('convex.azril.io');

    const mobileNav = screen.getByLabelText('Mobile Navigation');
    const mobileTabLabels = within(mobileNav)
      .getAllByRole('button')
      .map((b) => b.textContent?.trim());
    expect(mobileTabLabels).toEqual(['Study', 'Browse', 'Services', 'Cards', 'Framework']);
  });

  it('renders compact utility controls in desktop nav and slim PMLE Prep mobile top bar without shortcuts button', async () => {
    const { unmount } = render(
      <UtilityControls
        prefs={DEFAULT_UI_PREFERENCES}
        onUpdatePrefs={vi.fn()}
        onOpenShortcuts={vi.fn()}
        hideShortcuts
      />,
    );
    expect(screen.queryByRole('button', { name: 'Keyboard shortcuts' })).toBeNull();
    expect(screen.getByRole('button', { name: /Switch to light theme/i })).toBeTruthy();
    unmount();

    await renderApp();
    const desktopNav = screen.getByLabelText('Desktop Navigation');
    expect(within(desktopNav).queryByText('Light')).toBeNull();
    expect(within(desktopNav).queryByText('Shuffle')).toBeNull();
    expect(within(desktopNav).getByRole('button', { name: /Switch to light theme/i })).toBeTruthy();
    expect(within(desktopNav).getByRole('button', { name: 'Keyboard shortcuts' })).toBeTruthy();
    expect(within(desktopNav).queryByRole('button', { name: /Decrease reading font size/i })).toBeNull();
    expect(within(desktopNav).queryByRole('button', { name: /Increase reading font size/i })).toBeNull();
    expect(within(desktopNav).queryByRole('button', { name: /Toggle option shuffling/i })).toBeNull();

    const mobileBar = document.querySelector('.mobile-top-bar') as HTMLElement;
    expect(mobileBar).toBeTruthy();
    expect(within(mobileBar).getByText('PMLE Prep')).toBeTruthy();
    expect(within(mobileBar).queryByText('GCP PMLE Prep')).toBeNull();
    expect(within(mobileBar).getByRole('button', { name: /Switch to light theme/i })).toBeTruthy();
    expect(within(mobileBar).queryByRole('button', { name: 'Keyboard shortcuts' })).toBeNull();
    expect(within(mobileBar).queryByRole('button', { name: /Decrease reading font size/i })).toBeNull();
    expect(within(mobileBar).queryByRole('button', { name: /Increase reading font size/i })).toBeNull();
    expect(within(mobileBar).queryByRole('button', { name: /Toggle option shuffling/i })).toBeNull();
  });

  it('orders desktop nowrap media query after base nav rules and sizes mobile top bar controls to prevent overlap', () => {
    const baseTabsIdx = indexCssRaw.indexOf('\n.desktop-nav-tabs {');
    const desktopNowrapIdx = indexCssRaw.indexOf('@media (min-width: 1024px)');
    expect(baseTabsIdx).toBeGreaterThan(-1);
    expect(desktopNowrapIdx).toBeGreaterThan(baseTabsIdx);

    expect(indexCssRaw).toMatch(/\.desktop-nav-tabs \.brutal-btn\s*\{[^}]*padding:\s*0\.4rem 0\.65rem;[^}]*font-size:\s*0\.84rem;/s);

    const mobileQueryIdx = indexCssRaw.indexOf('@media (max-width: 767px)');
    const mobileCss = indexCssRaw.slice(mobileQueryIdx);
    expect(mobileCss).toMatch(/\.mobile-top-bar\s*\{[^}]*gap:\s*0\.25rem;/s);
    expect(mobileCss).toMatch(/\.mobile-top-bar \.utility-btn\s*\{[^}]*min-height:\s*34px[^}]*min-width:\s*34px[^}]*padding:\s*0\.25rem 0\.38rem;[^}]*font-size:\s*0\.75rem;/s);
    expect(mobileCss).toMatch(/\.mobile-top-bar \.sync-pill-btn\s*\{[^}]*min-height:\s*34px;[^}]*padding:\s*0\.25rem 0\.48rem;[^}]*font-size:\s*0\.74rem;/s);
  });

  it('renders compact 2-row Portfolio Footer without external links, opens AboutModal with all 3 links, and hides during active sessions', async () => {
    await renderApp();

    const footer = screen.getByRole('contentinfo');
    expect(within(footer).queryAllByRole('link')).toHaveLength(0);
    expect(footer.querySelectorAll('a')).toHaveLength(0);
    expect(within(footer).queryByRole('link', { name: /Verify on Credly/i })).toBeNull();
    expect(within(footer).queryByRole('link', { name: /azril\.io/i })).toBeNull();
    expect(within(footer).queryByRole('link', { name: /LinkedIn/i })).toBeNull();

    expect(footer.textContent).toContain('Built by Mohd Azril Amil • Google Cloud Certified PMLE (Dec 2026)');
    expect(footer.textContent).toContain('Independent community study resource. Not affiliated with or endorsed by Google Cloud.');
    const aboutBtn = within(footer).getByRole('button', { name: /About & Features/i });
    expect(aboutBtn).toBeTruthy();

    // Open AboutModal from footer and verify all three external links are inside it
    fireEvent.click(aboutBtn);
    const dialog = screen.getByRole('dialog');
    expect(dialog).toBeTruthy();
    expect(within(dialog).getByRole('heading', { level: 2, name: 'About & Features' })).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: /Verify on Credly/i })).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: /azril\.io/i })).toBeTruthy();
    expect(within(dialog).getByRole('link', { name: /LinkedIn/i })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    // Open AboutModal from desktop and mobile top-bar Info buttons
    const desktopActions = document.querySelector('.desktop-nav-actions') as HTMLElement;
    const desktopInfoBtn = within(desktopActions).getByRole('button', { name: 'About and features' });
    expect(desktopInfoBtn.getAttribute('title')).toBe('About & Features');
    fireEvent.click(desktopInfoBtn);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByRole('heading', { level: 2, name: 'About & Features' })).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    const mobileBar = document.querySelector('.mobile-top-bar') as HTMLElement;
    const mobileInfoBtn = within(mobileBar).getByRole('button', { name: 'About and features' });
    expect(mobileInfoBtn.getAttribute('title')).toBe('About & Features');
    fireEvent.click(mobileInfoBtn);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    // Open AboutModal from Welcome Strip 'See why it works' button
    const welcomeBtn = screen.getByRole('button', { name: /See why it works/i });
    fireEvent.click(welcomeBtn);
    expect(screen.getByRole('dialog')).toBeTruthy();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(screen.queryByRole('dialog')).toBeNull();

    // Footer is hidden during an active quiz session
    fireEvent.click(screen.getByRole('button', { name: /Deep Work \(25m\)/i }));
    expect(await screen.findByText(/QUESTION 1 OF/)).toBeTruthy();
    expect(screen.queryByRole('contentinfo')).toBeNull();
  });

  it('opens SyncModal from the top-bar Sync status pill', async () => {
    await renderApp();
    const syncButtons = screen.getAllByRole('button', { name: /Cloud sync status/i });
    expect(syncButtons[0].textContent).toContain('Local');
    fireEvent.click(syncButtons[0]);
    expect(screen.getByRole('dialog')).toBeTruthy();
    expect(screen.getByText('Cloud Sync & Backup')).toBeTruthy();
  });
});

describe('App V2 progress sync', () => {
  let saveMock: ReturnType<typeof vi.fn>;

  beforeEach(() => {
    localStorage.clear();
    saveMock = vi.fn(async () => ({ success: true }));
    convex.save = saveMock as unknown as typeof convex.save;
    convex.remote = undefined;
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ version: 'x' }))));
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('ignores legacy passcode and sends nothing to Convex without gcp_pmle_sync_key_v2', async () => {
    localStorage.setItem(KEY, JSON.stringify({ [questions[0].id]: e(1, '2026-01-01T00:00:00.000Z') }));
    localStorage.setItem('gcp_pmle_sync_passcode', 'legacy-passcode');
    convex.remote = null;
    await renderApp();
    expect(saveMock).not.toHaveBeenCalled();
  });

  it('pushes SyncPayloadV2 with SHA-256 keyHash when the remote store is empty', async () => {
    const local = { [questions[0].id]: e(1, '2026-01-01T00:00:00.000Z', { bookmarked: true }) };
    localStorage.setItem(KEY, JSON.stringify(local));
    localStorage.setItem('gcp_pmle_exam_date', '2026-12-20');
    localStorage.setItem(SYNC_KEY_STORAGE, VALID_SYNC_KEY);
    convex.remote = null;

    const expectedHash = await hashSyncKey(VALID_SYNC_KEY);
    await renderApp();

    await waitFor(() => expect(saveMock).toHaveBeenCalled());
    const call = saveMock.mock.calls[0][0] as { keyHash: string; data: string };
    expect(call.keyHash).toBe(expectedHash);
    const payload = JSON.parse(call.data) as SyncPayloadV2;
    expect(payload.version).toBe(2);
    expect(payload.progress).toEqual(local);
    expect(payload.examDate).toBe('2026-12-20');
    expect(payload.mockHistory).toEqual([]);
  });

  it('merges remote SyncPayloadV2 progress, bookmarks, and newer examDate into local storage', async () => {
    const a = questions[0].id;
    const b = questions[1].id;
    const c = questions[2].id;
    const local = { [a]: e(1, '2026-01-01T00:00:00.000Z'), [c]: e(3, '2026-01-05T00:00:00.000Z') };
    const remotePayload: SyncPayloadV2 = {
      version: 2,
      progress: {
        [a]: e(2, '2026-01-03T00:00:00.000Z', { bookmarked: true }),
        [b]: e(1, '2026-01-02T00:00:00.000Z'),
        [c]: e(1, '2026-02-01T00:00:00.000Z'),
      },
      mockHistory: [],
      examDate: '2026-12-28',
      updatedAt: Date.now() + 10_000,
    };

    localStorage.setItem(KEY, JSON.stringify(local));
    localStorage.setItem(SYNC_KEY_STORAGE, VALID_SYNC_KEY);
    convex.remote = JSON.stringify(remotePayload);

    await renderApp();
    await waitFor(() => expect(stored()[b]).toBeTruthy());

    const merged = stored();
    expect(merged[a].repetition).toBe(2);
    expect(merged[a].bookmarked).toBe(true);
    expect(merged[c].repetition).toBe(3);
    expect(merged[b].repetition).toBe(1);
    expect(localStorage.getItem('gcp_pmle_exam_date')).toBe('2026-12-28');
  });

  it('debounces local progress updates by 1500ms and flushes immediately on visibilitychange hidden', async () => {
    localStorage.setItem(SYNC_KEY_STORAGE, VALID_SYNC_KEY);
    convex.remote = null;
    await renderApp();
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Cloud sync status/i })[0].textContent).toContain('Synced'),
    );
    saveMock.mockClear();

    const next = { [questions[3].id]: e(1, '2026-03-01T00:00:00.000Z') };
    act(() => {
      window.dispatchEvent(new CustomEvent('gcp_pmle_progress_updated', { detail: next }));
    });

    // Not immediately pushed before 1500ms debounce
    expect(saveMock).not.toHaveBeenCalled();
    expect(isSyncDirty()).toBe(true);

    // Flushing via visibilitychange hidden pushes immediately
    Object.defineProperty(document, 'visibilityState', {
      value: 'hidden',
      configurable: true,
    });
    act(() => {
      document.dispatchEvent(new Event('visibilitychange'));
    });

    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
    const pushed = JSON.parse((saveMock.mock.calls[0][0] as { data: string }).data) as SyncPayloadV2;
    expect(pushed.version).toBe(2);
    expect(pushed.progress[questions[3].id]).toBeTruthy();

    Object.defineProperty(document, 'visibilityState', {
      value: 'visible',
      configurable: true,
    });
  });

  it('consumes #sync= magic link on mount, wipes URL hash, and shows dismissible toast', async () => {
    window.history.replaceState(null, '', `/#sync=${VALID_SYNC_KEY.toLowerCase()}`);
    convex.remote = null;

    await renderApp();

    expect(await screen.findByText(/Cloud Sync linked/i)).toBeTruthy();
    expect(window.location.hash).toBe('');
    expect(localStorage.getItem(SYNC_KEY_STORAGE)).toBe(VALID_SYNC_KEY);

    fireEvent.click(screen.getByRole('button', { name: /Dismiss sync notification/i }));
    expect(screen.queryByText(/Cloud Sync linked/i)).toBeNull();
  });
});

describe('App sync status and recovery', () => {
  beforeEach(() => {
    localStorage.clear();
    convex.save = vi.fn(async () => ({ success: true })) as unknown as typeof convex.save;
    convex.remote = undefined;
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ version: 'x' }))));
    vi.spyOn(console, 'log').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });

  it('shows Syncing until Convex answers, then Synced', async () => {
    localStorage.setItem(SYNC_KEY_STORAGE, VALID_SYNC_KEY);
    convex.remote = undefined;
    const { rerender } = await renderApp();

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Cloud sync status/i })[0].textContent).toContain('Syncing'),
    );

    convex.remote = null;
    rerender(<App />);
    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Cloud sync status/i })[0].textContent).toContain('Synced'),
    );
  });

  it('recovers from query error when clicking Retry Sync inside SyncModal', async () => {
    localStorage.setItem(SYNC_KEY_STORAGE, VALID_SYNC_KEY);
    convex.queryError = new Error('Server Error');
    await renderApp();

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Cloud sync status/i })[0].textContent).toMatch(/Offline|Error/i),
    );

    fireEvent.click(screen.getAllByRole('button', { name: /Cloud sync status/i })[0]);
    expect(await screen.findByRole('button', { name: /Retry Sync/i })).toBeTruthy();

    convex.queryError = null;
    convex.remote = null;
    fireEvent.click(screen.getByRole('button', { name: /Retry Sync/i }));

    await waitFor(() =>
      expect(screen.getAllByRole('button', { name: /Cloud sync status/i })[0].textContent).toContain('Synced'),
    );
  });

  it('flushes dirty state when coming back online', async () => {
    const saveMock = vi.fn(async () => ({ success: true }));
    convex.save = saveMock as unknown as typeof convex.save;
    localStorage.setItem(SYNC_KEY_STORAGE, VALID_SYNC_KEY);
    localStorage.setItem(KEY, JSON.stringify({ [questions[0].id]: e(1, '2026-01-01T00:00:00.000Z') }));
    convex.remote = null;

    await renderApp();
    await waitFor(() => expect(saveMock).toHaveBeenCalled());
    saveMock.mockClear();

    markSyncDirty(true);
    act(() => {
      window.dispatchEvent(new Event('online'));
    });

    await waitFor(() => expect(saveMock).toHaveBeenCalledTimes(1));
  });
});

describe('App resume session', () => {
  beforeEach(() => {
    localStorage.clear();
    convex.save = vi.fn(async () => ({ success: true })) as unknown as typeof convex.save;
    convex.remote = undefined;
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ version: 'x' }))));
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  const persist = (overrides: Record<string, unknown> = {}) => ({
    config: { durationSeconds: 300, maxNew: 10, maxReview: 10, sessionType: 'deep' },
    questionIds: [questions[0].id, questions[1].id, questions[2].id],
    manifest: { newCards: 2, reviewCards: 1 },
    currentIndex: 1,
    sessionStats: { correct: 1, hard: 0, again: 0, skipped: 0 },
    remainingSeconds: 240,
    updatedAt: new Date().toISOString(),
    ...overrides,
  });

  it('shows the resume banner and discards the stored session', async () => {
    localStorage.setItem('gcp_pmle_active_session', JSON.stringify(persist()));
    await renderApp();
    expect(screen.getByText('Resume Session (2 of 3)')).toBeTruthy();
    fireEvent.click(screen.getByText('Discard'));
    expect(screen.queryByText('Resume Session (2 of 3)')).toBeNull();
    expect(localStorage.getItem('gcp_pmle_active_session')).toBeNull();
  });

  it('the resume button starts the stored session', async () => {
    localStorage.setItem('gcp_pmle_active_session', JSON.stringify(persist()));
    await renderApp();
    fireEvent.click(screen.getByText('Resume Session'));
    expect(await screen.findByText(/QUESTION 2 OF 3/)).toBeTruthy();
  });

  it('resuming a timed session continues from the time that was left', async () => {
    localStorage.setItem('gcp_pmle_active_session', JSON.stringify(persist({ remainingSeconds: 240 })));
    await renderApp();
    fireEvent.click(screen.getByText('Resume Session'));
    expect(await screen.findByText('4:00')).toBeTruthy();
    expect(screen.queryByText('5:00')).toBeNull();
  });

  it('a stale paused session is not offered', async () => {
    const old = new Date(Date.now() - 2 * 24 * 3600 * 1000).toISOString();
    localStorage.setItem('gcp_pmle_active_session', JSON.stringify(persist({ updatedAt: old })));
    await renderApp();
    expect(screen.queryByText(/Resume Session \(/)).toBeNull();
    expect(localStorage.getItem('gcp_pmle_active_session')).toBeNull();
  });
});

describe('App browse quiz launcher, UI preferences & Mock Exam', () => {
  beforeEach(() => {
    localStorage.clear();
    document.documentElement.removeAttribute('data-theme');
    document.documentElement.removeAttribute('data-font-scale');
    convex.save = vi.fn(async () => ({ success: true })) as unknown as typeof convex.save;
    convex.remote = undefined;
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ version: 'x' }))));
    vi.spyOn(console, 'log').mockImplementation(() => {});
  });

  it('Quiz Matches starts a quiz from the filtered browse list', async () => {
    await renderApp();
    expect(screen.getByText('STUDY SECTIONS')).toBeTruthy();
    const desktopNav = screen.getByLabelText('Desktop Navigation');
    fireEvent.click(within(desktopNav).getByText('Browse'));
    expect(await screen.findByLabelText('Filter by topic')).toBeTruthy();
    const launcher = await screen.findByText('Quiz Matches');
    fireEvent.click(launcher);
    expect(await screen.findByText(/QUESTION 1 OF/)).toBeTruthy();
  });

  it('toggles Dark/Light theme on Dashboard, exposes A-/A+/Shuffle in Commute Session, and persists in gcp_pmle_ui_prefs', async () => {
    await renderApp();

    const themeBtns = screen.getAllByRole('button', { name: /Switch to light theme/i });
    fireEvent.click(themeBtns[0]);
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.querySelector('meta[name="theme-color"]')?.getAttribute('content')).toBe('#f4f6fb');

    fireEvent.click(screen.getByRole('button', { name: /Commute Session \(5m\)/i }));
    expect(await screen.findByText(/QUESTION 1 OF/)).toBeTruthy();

    expect(screen.getByRole('button', { name: /Decrease reading font size/i })).toBeTruthy();
    const scalePlusBtn = screen.getByRole('button', { name: /Increase reading font size/i });
    expect(scalePlusBtn).toBeTruthy();
    expect(screen.getByRole('button', { name: /Toggle option shuffling/i })).toBeTruthy();

    fireEvent.click(scalePlusBtn);
    expect(document.documentElement.getAttribute('data-font-scale')).toBe('lg');

    const storedPrefs = JSON.parse(localStorage.getItem('gcp_pmle_ui_prefs') || '{}');
    expect(storedPrefs).toMatchObject({ theme: 'light', fontScale: 'lg', shuffleOptions: false });
  });

  it('launches a 60Q Mock Exam, holds delayed reveal, pauses/resumes, submits and scores sections 1..6', async () => {
    await renderApp();
    const expectedMockCount = Math.min(60, questions.length);

    const launchBtn = screen.getByRole('button', { name: /Launch 60Q Mock Exam/i });
    fireEvent.click(launchBtn);

    expect(await screen.findByText(`QUESTION 1 OF ${expectedMockCount}`)).toBeTruthy();
    const firstRadio = document.querySelector<HTMLInputElement>('.exam-card input');
    expect(firstRadio).toBeTruthy();
    fireEvent.click(firstRadio!);
    expect(screen.queryByText(/Correct Answer:/)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Pause and exit mock exam/i }));
    expect(await screen.findByText(/Resume Mock Exam/)).toBeTruthy();
    expect(localStorage.getItem('gcp_pmle_active_mock_exam')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Resume Mock/i }));
    expect(await screen.findByText(`QUESTION 1 OF ${expectedMockCount}`)).toBeTruthy();

    fireEvent.click(screen.getAllByRole('button', { name: /Submit Mock Exam/i })[0]);
    fireEvent.click(await screen.findByRole('button', { name: /Confirm Submit/i }));

    expect(await screen.findByText(/MOCK EXAM RESULTS/)).toBeTruthy();
    expect(screen.getByText(/Section Breakdown \(1 to 6\)/)).toBeTruthy();
    expect(screen.getByText('NEEDS WORK (< 85%)')).toBeTruthy();
    expect(
      screen.getByText(
        /Google Cloud does not publish an official passing score \(the exam uses scaled pass\/fail scoring\)\. Scoring 85%\+ builds a strong exam-day margin\./,
      ),
    ).toBeTruthy();
    expect(localStorage.getItem('gcp_pmle_active_mock_exam')).toBeNull();
    const history = JSON.parse(localStorage.getItem('gcp_pmle_mock_history') || '[]');
    expect(history).toHaveLength(1);
    expect(history[0].questionCount).toBe(expectedMockCount);

    fireEvent.click(screen.getByRole('button', { name: /Drill Missed Questions/i }));
    expect(await screen.findByText(/QUESTION 1 OF/)).toBeTruthy();
  });

  it('filters BrowseView by Bookmarked and Section and renders full-height native preview', async () => {
    localStorage.setItem(
      KEY,
      JSON.stringify({
        [questions[0].id]: e(0, '2026-06-01T00:00:00.000Z', { bookmarked: true }),
      }),
    );
    await renderApp();
    const desktopNav = screen.getByLabelText('Desktop Navigation');
    fireEvent.click(within(desktopNav).getByText('Browse'));

    const statusSelect = await screen.findByLabelText('Filter by status');
    fireEvent.change(statusSelect, { target: { value: 'bookmarked' } });
    expect(screen.getByText('1 Matches')).toBeTruthy();
    fireEvent.change(statusSelect, { target: { value: 'all' } });

    const sectionSelect = await screen.findByLabelText('Filter by section');
    fireEvent.change(sectionSelect, { target: { value: '1' } });
    expect(screen.getByText('2 Matches')).toBeTruthy();

    const previewBtn = screen.getAllByRole('button', { name: 'Preview' })[0];
    fireEvent.click(previewBtn);
    expect(screen.getByText(/Correct Answer:/)).toBeTruthy();
  });
});
