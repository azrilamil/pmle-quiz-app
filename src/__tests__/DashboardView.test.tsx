import { describe, it, expect, vi, beforeEach } from 'vitest';
import fs from 'fs';
import path from 'path';
import { render, screen, fireEvent } from '@testing-library/react';
import DashboardView from '../components/DashboardView';
import questionsRaw from '../data/questions.json';
import { OFFICIAL_EXAM_GUIDE_PDF_URL } from '../utils/questionMeta';
import type { Question } from '../components/QuestionCard';
import type { ReviewData } from '../utils/spacedRepetition';

const questions = questionsRaw as Question[];

function renderDashboard(overrides: Partial<Parameters<typeof DashboardView>[0]> = {}) {
  return render(
    <DashboardView
      questions={questions}
      progress={{}}
      selectedSections={['1', '2', '3', '4', '5', '6']}
      onToggleSection={vi.fn()}
      onSelectAllSections={vi.fn()}
      onClearAllSections={vi.fn()}
      savedSession={null}
      onResumeSession={vi.fn()}
      onDiscardSession={vi.fn()}
      savedMockExam={null}
      onResumeMockExam={vi.fn()}
      onDiscardMockExam={vi.fn()}
      onStartMockExam={vi.fn()}
      mockHistory={[]}
      onStartSession={vi.fn()}
      onStartCustomIds={vi.fn()}
      onDrillSection={vi.fn()}
      examDate={null}
      onUpdateExamDate={vi.fn()}
      onRemoveBookmark={vi.fn()}
      {...overrides}
    />,
  );
}

describe('DashboardView Phase 4B overhaul', () => {
  beforeEach(() => {
    localStorage.clear();
  });

  it('renders GCP PMLE Prep hero, single Official Exam Guide PDF link, and non-clickable June 2026 Blueprint badge', () => {
    renderDashboard();

    expect(screen.getByRole('heading', { level: 1, name: 'GCP PMLE Prep' })).toBeTruthy();
    expect(document.body.textContent).not.toContain('GCP PMLE Vault');
    expect(document.body.textContent).not.toContain('Obsidian');
    expect(document.body.textContent).not.toContain('convex.azril.io');
    expect(document.body.textContent).not.toContain('CLOUD SYNC SETTINGS');

    const links = screen.getAllByRole('link');
    expect(links).toHaveLength(1);
    const pdfLink = screen.getByRole('link', { name: /Official Exam Guide \(PDF\)/i });
    expect(links[0]).toBe(pdfLink);
    expect(pdfLink.getAttribute('href')).toBe(OFFICIAL_EXAM_GUIDE_PDF_URL);
    expect(pdfLink.getAttribute('target')).toBe('_blank');
    expect(pdfLink.getAttribute('rel')).toBe('noopener noreferrer');

    const blueprintBadge = screen.getByText('June 2026 Blueprint');
    expect(blueprintBadge.tagName).toBe('SPAN');
    expect(blueprintBadge.className).toContain('badge');
    expect(blueprintBadge.closest('a')).toBeNull();
  });

  it('shows dismissible First-Visit Welcome Strip only when reviewed === 0 and not dismissed', () => {
    const { rerender } = renderDashboard({ progress: {} });
    expect(screen.getByText(/Welcome to GCP PMLE Prep/i)).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Dismiss welcome guide/i }));
    expect(screen.queryByText(/Welcome to GCP PMLE Prep/i)).toBeNull();
    expect(localStorage.getItem('gcp_pmle_welcome_dismissed')).toBe('true');

    // Also hidden when reviewed > 0 even if localStorage flag is cleared
    localStorage.clear();
    const reviewedProgress: Record<string, ReviewData> = {
      [questions[0].id]: {
        repetition: 1,
        interval: 1,
        easiness: 2.5,
        nextReviewDate: '2026-12-10T00:00:00.000Z',
      },
    };
    rerender(
      <DashboardView
        questions={questions}
        progress={reviewedProgress}
        selectedSections={['1', '2', '3', '4', '5', '6']}
        onToggleSection={vi.fn()}
        onSelectAllSections={vi.fn()}
        onClearAllSections={vi.fn()}
        savedSession={null}
        onResumeSession={vi.fn()}
        onDiscardSession={vi.fn()}
        savedMockExam={null}
        onResumeMockExam={vi.fn()}
        onDiscardMockExam={vi.fn()}
        onStartMockExam={vi.fn()}
        mockHistory={[]}
        onStartSession={vi.fn()}
        onStartCustomIds={vi.fn()}
        onDrillSection={vi.fn()}
        examDate={null}
        onUpdateExamDate={vi.fn()}
        onRemoveBookmark={vi.fn()}
      />,
    );
    expect(screen.queryByText(/Welcome to GCP PMLE Prep/i)).toBeNull();
  });

  it('renders See why it works button in Welcome Strip when onOpenAbout is provided and triggers it on click', () => {
    const onOpenAbout = vi.fn();
    renderDashboard({ progress: {}, onOpenAbout });

    const btn = screen.getByRole('button', { name: /See why it works/i });
    expect(btn).toBeTruthy();
    fireEvent.click(btn);
    expect(onOpenAbout).toHaveBeenCalledTimes(1);
  });

  it('renders interactive Target Exam Date pill with countdown states and inline editor', () => {
    const onUpdateExamDate = vi.fn();
    const { rerender } = renderDashboard({ examDate: null, onUpdateExamDate });

    const setBtn = screen.getByRole('button', { name: /Set Target Exam Date/i });
    fireEvent.click(setBtn);

    const dateInput = screen.getByLabelText('Target exam date') as HTMLInputElement;
    fireEvent.change(dateInput, { target: { value: '2026-12-20' } });
    fireEvent.click(screen.getByRole('button', { name: 'Save' }));
    expect(onUpdateExamDate).toHaveBeenCalledWith('2026-12-20');

    // Future date countdown
    const future = new Date(Date.now() + 5 * 86_400_000).toISOString().slice(0, 10);
    rerender(
      <DashboardView
        questions={questions}
        progress={{}}
        selectedSections={['1', '2', '3', '4', '5', '6']}
        onToggleSection={vi.fn()}
        onSelectAllSections={vi.fn()}
        onClearAllSections={vi.fn()}
        savedSession={null}
        onResumeSession={vi.fn()}
        onDiscardSession={vi.fn()}
        savedMockExam={null}
        onResumeMockExam={vi.fn()}
        onDiscardMockExam={vi.fn()}
        onStartMockExam={vi.fn()}
        mockHistory={[]}
        onStartSession={vi.fn()}
        onStartCustomIds={vi.fn()}
        onDrillSection={vi.fn()}
        examDate={future}
        onUpdateExamDate={onUpdateExamDate}
        onRemoveBookmark={vi.fn()}
      />,
    );
    expect(screen.getByText(/5d left/)).toBeTruthy();

    // Clear date
    fireEvent.click(screen.getByRole('button', { name: /5d left/i }));
    fireEvent.click(screen.getByRole('button', { name: 'Clear' }));
    expect(onUpdateExamDate).toHaveBeenCalledWith(null);
  });

  it('shows BOOKMARKED QUESTIONS card only when bookmarks exist and drills or removes them', () => {
    const onStartCustomIds = vi.fn();
    const onRemoveBookmark = vi.fn();

    const { rerender } = renderDashboard({ progress: {}, onStartCustomIds, onRemoveBookmark });
    expect(screen.queryByText('BOOKMARKED QUESTIONS')).toBeNull();

    const bookmarkedProgress: Record<string, ReviewData> = {
      [questions[0].id]: {
        repetition: 0,
        interval: 1,
        easiness: 2.5,
        nextReviewDate: '2026-12-10T00:00:00.000Z',
        bookmarked: true,
      },
    };
    rerender(
      <DashboardView
        questions={questions}
        progress={bookmarkedProgress}
        selectedSections={['1', '2', '3', '4', '5', '6']}
        onToggleSection={vi.fn()}
        onSelectAllSections={vi.fn()}
        onClearAllSections={vi.fn()}
        savedSession={null}
        onResumeSession={vi.fn()}
        onDiscardSession={vi.fn()}
        savedMockExam={null}
        onResumeMockExam={vi.fn()}
        onDiscardMockExam={vi.fn()}
        onStartMockExam={vi.fn()}
        mockHistory={[]}
        onStartSession={vi.fn()}
        onStartCustomIds={onStartCustomIds}
        onDrillSection={vi.fn()}
        examDate={null}
        onUpdateExamDate={vi.fn()}
        onRemoveBookmark={onRemoveBookmark}
      />,
    );

    expect(screen.getByText('BOOKMARKED QUESTIONS')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Drill Bookmarked \(1\)/i }));
    expect(onStartCustomIds).toHaveBeenCalledWith([questions[0].id], 0);

    // Expand and remove
    fireEvent.click(screen.getByText('BOOKMARKED QUESTIONS'));
    fireEvent.click(screen.getByRole('button', { name: /Remove/i }));
    expect(onRemoveBookmark).toHaveBeenCalledWith(questions[0].id);
  });

  it('renders all 6 official blueprint section names in Study Sections and toggles selection', () => {
    const expectedSections = [
      { id: '1', name: 'Architecting low-code AI solutions', weight: 13 },
      { id: '2', name: 'Collaborating within and across teams to manage data and models', weight: 16 },
      { id: '3', name: 'Scaling prototypes into ML models', weight: 21 },
      { id: '4', name: 'Serving and scaling models', weight: 20 },
      { id: '5', name: 'Automating and orchestrating ML pipelines', weight: 18 },
      { id: '6', name: 'Monitoring AI solutions', weight: 13 },
    ];

    const onToggleSection = vi.fn();
    const { container, rerender } = renderDashboard({
      selectedSections: ['1', '3', '4', '5', '6'],
      onToggleSection,
    });

    const listEl = container.querySelector('.sections-list');
    expect(listEl).not.toBeNull();
    expect(container.querySelector('.sections-grid')).toBeNull();

    for (const sec of expectedSections) {
      const btn = screen.getByRole('button', { name: new RegExp(`Section ${sec.id}: ${sec.name}`) });
      expect(btn.getAttribute('aria-pressed')).toBe(sec.id === '2' ? 'false' : 'true');
      expect(btn.textContent).toContain(`${sec.weight}%`);
      expect(btn.textContent).toContain('reviewed');
    }

    const sec2Btn = screen.getByRole('button', {
      name: /Section 2: Collaborating within and across teams to manage data and models/,
    });
    fireEvent.click(sec2Btn);
    expect(onToggleSection).toHaveBeenCalledWith('2');

    rerender(
      <DashboardView
        questions={questions}
        progress={{}}
        selectedSections={['1', '2', '3', '4', '5', '6']}
        onToggleSection={onToggleSection}
        onSelectAllSections={vi.fn()}
        onClearAllSections={vi.fn()}
        savedSession={null}
        onResumeSession={vi.fn()}
        onDiscardSession={vi.fn()}
        savedMockExam={null}
        onResumeMockExam={vi.fn()}
        onDiscardMockExam={vi.fn()}
        onStartMockExam={vi.fn()}
        mockHistory={[]}
        onStartSession={vi.fn()}
        onStartCustomIds={vi.fn()}
        onDrillSection={vi.fn()}
        examDate={null}
        onUpdateExamDate={vi.fn()}
        onRemoveBookmark={vi.fn()}
      />,
    );
    expect(
      screen
        .getByRole('button', {
          name: /Section 2: Collaborating within and across teams to manage data and models/,
        })
        .getAttribute('aria-pressed'),
    ).toBe('true');
  });

  it('renders all 6 exact official section names in expanded Progress & Analytics Section Breakdown', () => {
    const expectedSections = [
      { id: '1', name: 'Architecting low-code AI solutions', weight: 13 },
      { id: '2', name: 'Collaborating within and across teams to manage data and models', weight: 16 },
      { id: '3', name: 'Scaling prototypes into ML models', weight: 21 },
      { id: '4', name: 'Serving and scaling models', weight: 20 },
      { id: '5', name: 'Automating and orchestrating ML pipelines', weight: 18 },
      { id: '6', name: 'Monitoring AI solutions', weight: 13 },
    ];

    const { container } = renderDashboard();
    fireEvent.click(screen.getByText('PROGRESS & ANALYTICS'));

    const grid = container.querySelector('.analytics-sections-grid');
    expect(grid).not.toBeNull();
    expect(screen.getByText('Section Breakdown')).toBeTruthy();

    for (const sec of expectedSections) {
      expect(grid!.textContent).toContain(`Section ${sec.id} • ${sec.weight}%`);
      expect(grid!.textContent).toContain(sec.name);
    }
  });

  it('renders tidied 60Q Exam Simulator card without 50Q/60Q toggle, with 3 spec tiles, and launches 60Q mock exam', () => {
    const onStartMockExam = vi.fn();
    const { container } = renderDashboard({ onStartMockExam });

    expect(screen.queryByRole('button', { name: /50 Questions/i })).toBeNull();
    expect(screen.queryByRole('button', { name: /60 Questions/i })).toBeNull();

    const specGrid = container.querySelector('.mock-spec-grid');
    expect(specGrid).not.toBeNull();
    expect(specGrid!.children).toHaveLength(3);
    expect(specGrid!.textContent).toContain('60');
    expect(specGrid!.textContent).toContain('QUESTIONS');
    expect(specGrid!.textContent).toContain('120m');
    expect(specGrid!.textContent).toContain('TIME LIMIT');
    expect(specGrid!.textContent).toContain('85%');
    expect(specGrid!.textContent).toContain('READINESS GOAL');
    expect(specGrid!.textContent).not.toContain('70%');
    expect(specGrid!.textContent).not.toContain('PASS TARGET');

    const rulesList = container.querySelector('.mock-rules-list');
    expect(rulesList).not.toBeNull();
    expect(rulesList!.textContent).toContain('Weighted to all 6 official June 2026 domains');
    expect(rulesList!.textContent).toContain('Delayed answer reveal until final submit');
    expect(rulesList!.textContent).toContain('Pause, flag for review, and resume anytime');

    expect(screen.getByText('QUESTION SELECTION')).toBeTruthy();

    fireEvent.click(screen.getByRole('button', { name: /Launch 60Q Mock Exam/i }));
    expect(onStartMockExam).toHaveBeenCalledTimes(1);
    expect(onStartMockExam).toHaveBeenCalledWith(60, 'unseen_weak');

    fireEvent.click(screen.getByRole('button', { name: /Random Stratified/i }));
    fireEvent.click(screen.getByRole('button', { name: /Launch 60Q Mock Exam/i }));
    expect(onStartMockExam).toHaveBeenCalledWith(60, 'random');
  });

  it('renders Study Sections on the left and Exam Simulator on the right inside dashboard-two-col', () => {
    const { container } = renderDashboard();

    const twoCol = container.querySelector('.dashboard-two-col');
    expect(twoCol).not.toBeNull();
    expect(twoCol!.children).toHaveLength(2);
    expect(twoCol!.children[0].textContent).toContain('STUDY SECTIONS');
    expect(twoCol!.children[1].textContent).toContain('EXAM SIMULATOR');
  });
});

describe('behind-the-scenes polish regressions', () => {
  it('loads only Inter and Plus Jakarta Sans, and keeps CSS motion and numeric polish in place', () => {
    const root = path.resolve(__dirname, '../..');
    const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
    const css = fs.readFileSync(path.join(root, 'src/index.css'), 'utf8');

    const fontLink = html.match(/<link[^>]+fonts\.googleapis\.com\/css2[^>]*>/);
    expect(fontLink).not.toBeNull();
    expect(fontLink![0]).toContain('Inter');
    expect(fontLink![0]).toContain('Plus+Jakarta+Sans');
    expect(fontLink![0]).not.toContain('JetBrains');

    expect(css).not.toContain('transition: all');
    expect(css).toContain('font-variant-numeric: tabular-nums');
    expect(css).toContain('@media (prefers-reduced-motion: reduce)');
  });
});
