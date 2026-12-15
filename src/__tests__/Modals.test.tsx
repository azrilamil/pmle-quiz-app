import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import SyncModal from '../components/SyncModal';
import AboutModal from '../components/AboutModal';
import type { SyncPayloadV2 } from '../utils/progressSync';

const indexCssRaw = fs.readFileSync(path.resolve(__dirname, '../index.css'), 'utf8');

const VALID_KEY = 'PMLE-0123-4567-89AB-CDEF-GHJK';

function makePayload(overrides: Partial<SyncPayloadV2> = {}): SyncPayloadV2 {
  return {
    version: 2,
    progress: {
      'exam-card-1': {
        repetition: 2,
        interval: 6,
        easiness: 2.5,
        nextReviewDate: '2026-06-01T00:00:00.000Z',
        bookmarked: true,
      },
    },
    mockHistory: [],
    examDate: '2026-12-15',
    updatedAt: 1700000000000,
    ...overrides,
  };
}

describe('SyncModal', () => {
  beforeEach(() => {
    vi.restoreAllMocks();
  });

  it('renders local mode controls, rejects invalid keys, and links valid key or magic URL', () => {
    const onClose = vi.fn();
    const onEnableSync = vi.fn();
    const onLinkSyncKey = vi.fn();

    render(
      <SyncModal
        open={true}
        onClose={onClose}
        syncKey=""
        syncStatus="local"
        syncError={null}
        currentPayload={makePayload()}
        onEnableSync={onEnableSync}
        onLinkSyncKey={onLinkSyncKey}
        onDisconnect={vi.fn()}
        onRetrySync={vi.fn()}
        onImportPayload={vi.fn()}
        onResetAllProgress={vi.fn()}
      />,
    );

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(
      screen.getByText(
        'Your progress saves automatically in this browser. Enable Cloud Sync with one click to back up and share progress across devices with no account needed.',
      ),
    ).toBeTruthy();
    expect(document.body.textContent).not.toContain('convex.azril.io');

    fireEvent.click(screen.getByRole('button', { name: /Enable Cloud Sync \(Generate Key\)/i }));
    expect(onEnableSync).toHaveBeenCalledTimes(1);

    const input = screen.getByLabelText(/Sync key or magic link/i);
    fireEvent.change(input, { target: { value: 'invalid-key' } });
    fireEvent.click(screen.getByRole('button', { name: /Link Key/i }));
    expect(screen.getByRole('alert')).toBeTruthy();
    expect(onLinkSyncKey).not.toHaveBeenCalled();

    fireEvent.change(input, { target: { value: `https://pmle.azril.io/#sync=${VALID_KEY.toLowerCase()}` } });
    fireEvent.click(screen.getByRole('button', { name: /Link Key/i }));
    expect(onLinkSyncKey).toHaveBeenCalledWith(VALID_KEY);
  });

  it('renders synced mode with masked key toggle, copy buttons, error retry, and disconnect', async () => {
    const writeText = vi.fn(async () => {});
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    });

    const onDisconnect = vi.fn();
    const onRetrySync = vi.fn();

    render(
      <SyncModal
        open={true}
        onClose={vi.fn()}
        syncKey={VALID_KEY}
        syncStatus="error"
        syncError="Network unavailable"
        currentPayload={makePayload()}
        onEnableSync={vi.fn()}
        onLinkSyncKey={vi.fn()}
        onDisconnect={onDisconnect}
        onRetrySync={onRetrySync}
        onImportPayload={vi.fn()}
        onResetAllProgress={vi.fn()}
      />,
    );

    expect(screen.queryByText(VALID_KEY)).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: /Show sync key/i }));
    expect(screen.getByText(VALID_KEY)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Hide sync key/i }));
    expect(screen.queryByText(VALID_KEY)).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /Copy Key/i }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(VALID_KEY));

    fireEvent.click(screen.getByRole('button', { name: /Copy Magic Sync Link/i }));
    await waitFor(() =>
      expect(writeText).toHaveBeenCalledWith(`${window.location.origin}${window.location.pathname}#sync=${VALID_KEY}`),
    );

    fireEvent.click(screen.getByRole('button', { name: /Retry Sync/i }));
    expect(onRetrySync).toHaveBeenCalledTimes(1);

    fireEvent.click(screen.getByRole('button', { name: /Disconnect Device/i }));
    expect(onDisconnect).toHaveBeenCalledTimes(1);
  });

  it('supports JSON export, validated JSON import merge, two-step reset, Escape, and backdrop close', async () => {
    const onClose = vi.fn();
    const onImportPayload = vi.fn();
    const onResetAllProgress = vi.fn();

    const createObjectURL = vi.fn(() => 'blob:mock-url');
    const revokeObjectURL = vi.fn();
    vi.stubGlobal('URL', { ...URL, createObjectURL, revokeObjectURL });
    const clickSpy = vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(() => {});

    const { container } = render(
      <SyncModal
        open={true}
        onClose={onClose}
        syncKey=""
        syncStatus="local"
        syncError={null}
        currentPayload={makePayload()}
        onEnableSync={vi.fn()}
        onLinkSyncKey={vi.fn()}
        onDisconnect={vi.fn()}
        onRetrySync={vi.fn()}
        onImportPayload={onImportPayload}
        onResetAllProgress={onResetAllProgress}
      />,
    );

    fireEvent.click(screen.getByRole('button', { name: /Export JSON Backup/i }));
    expect(createObjectURL).toHaveBeenCalledTimes(1);
    expect(clickSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjectURL).toHaveBeenCalledWith('blob:mock-url');

    const fileInput = container.querySelector('input[type="file"]') as HTMLInputElement;
    expect(fileInput).toBeTruthy();

    const badFile = new File(['{"__proto__":{},"version":2}'], 'bad.json', { type: 'application/json' });
    fireEvent.change(fileInput, { target: { files: [badFile] } });
    expect(await screen.findByRole('alert')).toBeTruthy();
    expect(onImportPayload).not.toHaveBeenCalled();

    const validImport = makePayload({
      progress: {
        'exam-card-2': {
          repetition: 3,
          interval: 10,
          easiness: 2.6,
          nextReviewDate: '2026-07-01T00:00:00.000Z',
        },
      },
      examDate: '2026-12-20',
      updatedAt: 1800000000000,
    });
    const goodFile = new File([JSON.stringify(validImport)], 'good.json', { type: 'application/json' });
    fireEvent.change(fileInput, { target: { files: [goodFile] } });
    await waitFor(() => expect(onImportPayload).toHaveBeenCalledTimes(1));
    const mergedArg = onImportPayload.mock.calls[0][0] as SyncPayloadV2;
    expect(mergedArg.progress['exam-card-1']).toBeTruthy();
    expect(mergedArg.progress['exam-card-2']).toBeTruthy();
    expect(mergedArg.examDate).toBe('2026-12-20');

    // Two-step reset
    fireEvent.click(screen.getByRole('button', { name: /Reset All Progress/i }));
    expect(onResetAllProgress).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: /Confirm Reset/i }));
    expect(onResetAllProgress).toHaveBeenCalledTimes(1);

    // Escape and backdrop close
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    const backdrop = container.querySelector('.modal-backdrop') as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});

describe('AboutModal', () => {
  it('displays creator credentials, 6 Why Study Here feature cards, 7 tech pills, and independent study disclaimer', () => {
    const onClose = vi.fn();
    const { container } = render(<AboutModal open={true} onClose={onClose} />);

    const dialog = screen.getByRole('dialog');
    expect(dialog.getAttribute('aria-modal')).toBe('true');
    expect(dialog.className).toContain('about-modal-card');
    expect(screen.getByRole('heading', { level: 2, name: 'About & Features' })).toBeTruthy();

    // 1) Creator & Credentials Card
    expect(screen.getByText(/Mohd Azril Amil/)).toBeTruthy();
    expect(screen.getByText(/Google Cloud Certified PMLE \(Dec 2026\)/i)).toBeTruthy();
    expect(indexCssRaw).toMatch(/\.about-feature-card\s+p\s*\{[^}]*text-align:\s*justify;/s);
    expect(screen.getByRole('link', { name: /Verify on Credly/i }).getAttribute('href')).toBe(
      'https://www.credly.com/badges/84d0df77-ad57-4629-8017-ff5152e82289',
    );
    expect(screen.getByRole('link', { name: /azril\.io/i }).getAttribute('href')).toBe('https://azril.io');
    expect(screen.getByRole('link', { name: /LinkedIn/i }).getAttribute('href')).toBe(
      'https://www.linkedin.com/in/azril-amil',
    );

    // 2) Why Study Here 6 feature cards
    expect(screen.getByText(/Why Study Here/i)).toBeTruthy();
    const featuresGrid = container.querySelector('.about-features-grid');
    expect(featuresGrid).toBeTruthy();
    const featureCards = container.querySelectorAll('.about-feature-card');
    expect(featureCards).toHaveLength(6);

    const expectedFeatures = [
      'June 2026+ Audited Bank (556 Qs)',
      'SM-2 Spaced Repetition',
      'Deep Work (25m Pomodoro) & Commute (5m)',
      '60Q Timed Mock Exam (120m)',
      'Local-First + Zero-Signup Secure Sync',
      'Offline PWA, 202 Services & ML Framework',
    ];
    for (const title of expectedFeatures) {
      expect(screen.getByText(title)).toBeTruthy();
    }
    expect(screen.getByText(/DeepSeek-V3\.2/)).toBeTruthy();
    expect(screen.getByText(/Weakest-Section, Missed, and Bookmarked drills/)).toBeTruthy();
    expect(screen.getByText(/85% readiness-goal scoring/)).toBeTruthy();
    expect(screen.getByText(/100-bit SHA-256 Sync Key/)).toBeTruthy();
    expect(screen.getByText(/6-Pillar ML Decision Framework/)).toBeTruthy();

    // 3) Compact Tech Stack & Security pills
    expect(screen.getByText(/Tech Stack & Security/i)).toBeTruthy();
    const techPills = container.querySelectorAll('.about-tech-pill');
    expect(techPills).toHaveLength(7);
    const expectedPills = [
      'React 19',
      'TypeScript',
      'Vite Offline-First PWA',
      'SM-2 Algorithm',
      'Convex (SHA-256 Sync + Rate Limit)',
      'DOMPurify',
      'Strict CSP Headers',
    ];
    for (const pill of expectedPills) {
      expect(screen.getByText(pill)).toBeTruthy();
    }

    // 4) Independent study disclaimer
    expect(
      screen.getByText('Independent community study resource. Not affiliated with or endorsed by Google Cloud.'),
    ).toBeTruthy();

    fireEvent.keyDown(window, { key: 'Escape' });
    expect(onClose).toHaveBeenCalledTimes(1);

    const backdrop = container.querySelector('.modal-backdrop') as HTMLElement;
    fireEvent.click(backdrop);
    expect(onClose).toHaveBeenCalledTimes(2);
  });
});
