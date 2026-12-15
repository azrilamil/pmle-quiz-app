import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import QuizEngine from '../components/QuizEngine';
import questionsRaw from '../data/questions.json';
import { isSachyaQuestion, type ReviewData } from '../utils/spacedRepetition';
import type { Question } from '../components/QuestionCard';
import { parseCardHtml } from '../utils/parseCardHtml';

const ALL = ['1', '2', '3', '4', '5', '6'];
const baseQuestions = questionsRaw as Question[];
const multiSampleQuestion: Question = {
  id: 'sample-multi',
  originalId: 'sample-multi',
  domain: 'Section 2: Collaborating within and across teams to manage data and models',
  type: 'MULTIPLE SELECT',
  source: 'https://cloud.google.com/storage/docs/storage-classes',
  topics: ['2.1'],
  setNumber: 1,
  isOfficialSample: false,
  cardHTML: `
    <div class="exam-card" id="sample-multi">
      <div><strong>SAMPLE.</strong> Select two Cloud Storage classes for archival data.</div>
      <div>
        <label class="option-label"><input type="checkbox" name="qm" value="A" onclick="checkMulti(this, 'qm', 'BC')"><strong>A.</strong> Standard</label>
        <label class="option-label"><input type="checkbox" name="qm" value="B" onclick="checkMulti(this, 'qm', 'BC')"><strong>B.</strong> Coldline</label>
        <label class="option-label"><input type="checkbox" name="qm" value="C" onclick="checkMulti(this, 'qm', 'BC')"><strong>C.</strong> Archive</label>
        <label class="option-label"><input type="checkbox" name="qm" value="D" onclick="checkMulti(this, 'qm', 'BC')"><strong>D.</strong> Regional</label>
      </div>
      <details class="solution-details">
        <summary class="solution-summary">Show solution</summary>
        <div class="solution-content">
          <div class="answer-badge">
            <strong>Correct Answer</strong>
            <div>B, C</div>
          </div>
          <div>Coldline and Archive target infrequent and long-term archival workloads.</div>
        </div>
      </details>
    </div>
  `,
};
const numberedSampleQuestion: Question = {
  id: 'sample-numbered',
  originalId: 'sample-numbered',
  domain: 'Section 5: Automating and orchestrating ML pipelines',
  type: 'MULTIPLE CHOICE',
  source: 'https://cloud.google.com/vertex-ai/docs/pipelines/introduction',
  topics: ['5.1'],
  setNumber: 1,
  isOfficialSample: false,
  cardHTML: `
    <div class="exam-card" id="sample-numbered">
      <div><strong>SAMPLE.</strong> Which sequence deploys a pipeline safely?</div>
      <div>
        <label class="option-label"><input type="radio" name="qn" value="A" onclick="checkMcq(this, 'qn', 'A')"><strong>A.</strong> 1. Compile the KFP v2 pipeline. 2. Upload to Artifact Registry. 3. Trigger via Cloud Scheduler.</label>
        <label class="option-label"><input type="radio" name="qn" value="B" onclick="checkMcq(this, 'qn', 'A')"><strong>B.</strong> 1. Run training locally. 2. Copy pickle files manually. 3. Restart endpoints.</label>
        <label class="option-label"><input type="radio" name="qn" value="C" onclick="checkMcq(this, 'qn', 'A')"><strong>C.</strong> 1. Disable monitoring. 2. Skip validation. 3. Push directly to prod.</label>
        <label class="option-label"><input type="radio" name="qn" value="D" onclick="checkMcq(this, 'qn', 'A')"><strong>D.</strong> 1. Export CSV files. 2. Email stakeholders. 3. Archive buckets.</label>
      </div>
      <details class="solution-details">
        <summary class="solution-summary">Show solution</summary>
        <div class="solution-content">
          <div class="answer-badge">
            <strong>Correct Answer</strong>
            <div>A</div>
          </div>
          <div>The correct answer is <strong>A. 1. KFP v2 compilation creates reproducible specs. 2. Artifact Registry versions pipeline templates.</strong></div>
        </div>
      </details>
    </div>
  `,
};
// Build a deterministic 24-question pool (including Section 1 items, multi-select, and numbered steps) for session-building tests.
const allQuestions: Question[] = [
  ...baseQuestions,
  multiSampleQuestion,
  numberedSampleQuestion,
  ...Array.from({ length: 6 }, (_, i) => ({
    ...baseQuestions[0],
    id: `sample-sec1-extra-${i + 1}`,
    originalId: `sample-sec1-extra-${i + 1}`,
    domain: 'Section 1: Architecting low-code AI solutions',
    topics: ['1.1'],
  })),
  ...Array.from({ length: 8 }, (_, i) => ({
    ...baseQuestions[3],
    id: `sample-sec4-extra-${i + 1}`,
    originalId: `sample-sec4-extra-${i + 1}`,
    domain: 'Section 4: Serving and scaling models',
    topics: ['4.1'],
  })),
];
const questions = allQuestions;

function renderEngine(over: Partial<Parameters<typeof QuizEngine>[0]> = {}) {
  return render(
    <QuizEngine
      questions={allQuestions}
      onExit={() => {}}
      durationSeconds={0}
      maxNew={10}
      maxReview={10}
      sessionType="deep"
      selectedSections={ALL}
      shuffleOptions={false}
      {...over}
    />,
  );
}

beforeEach(() => {
  localStorage.clear();
});

const day = 24 * 3600 * 1000;
const entry = (offsetMs: number, extra: Partial<ReviewData> = {}): ReviewData => ({
  repetition: 2,
  interval: 6,
  easiness: 2.5,
  nextReviewDate: new Date(Date.now() + offsetMs).toISOString(),
  ...extra,
});

function revealCurrentCard(container: HTMLElement) {
  const checkboxes = container.querySelectorAll<HTMLInputElement>('.exam-card input[type="checkbox"]');
  if (checkboxes.length > 0) {
    fireEvent.click(checkboxes[0]);
    const submitBtn = screen.getByRole('button', { name: /Submit Selection/i });
    fireEvent.click(submitBtn);
    return;
  }
  const radio = container.querySelector<HTMLInputElement>('.exam-card input[type="radio"]');
  expect(radio).toBeTruthy();
  fireEvent.click(radio!);
}

describe('QuizEngine session building', () => {
  it('a fresh deep session holds only new cards', () => {
    renderEngine();
    expect(screen.getByText(/10 New Cards/)).toBeTruthy();
    expect(screen.getByText(/0 Review Cards/)).toBeTruthy();
    expect(screen.getByText('QUESTION 1 OF 10')).toBeTruthy();
  });

  it('mixes new, due and pending reviews and keeps bookmarked questions in the pool', () => {
    const progress: Record<string, ReviewData> = {
      [questions[0].id]: entry(-3 * day),
      [questions[1].id]: entry(-2 * day),
      [questions[2].id]: entry(-1 * day),
      [questions[3].id]: entry(5 * day),
      [questions[4].id]: entry(9 * day),
      [questions[5].id]: entry(-9 * day, { bookmarked: true }),
    };
    localStorage.setItem('gcp_pmle_quiz_progress', JSON.stringify(progress));
    renderEngine({ maxNew: 2, maxReview: 4 });
    expect(screen.getByText(/2 New Cards/)).toBeTruthy();
    expect(screen.getByText(/4 Review Cards/)).toBeTruthy();
    expect(screen.getByText('QUESTION 1 OF 6')).toBeTruthy();
  });

  it('a commute session prefers new cards only', () => {
    localStorage.setItem('gcp_pmle_quiz_progress', JSON.stringify({ [questions[0].id]: entry(-day) }));
    renderEngine({ sessionType: 'commute', maxNew: 5, maxReview: 5 });
    expect(screen.getByText(/5 New Cards/)).toBeTruthy();
    expect(screen.getByText(/0 Review Cards/)).toBeTruthy();
  });

  it('a custom question list session (e.g. from Browse GenAI topic filter) uses those exact questions', () => {
    const genaiIds = allQuestions.filter((q) => isSachyaQuestion(q)).map((q) => q.id);
    expect(genaiIds.length).toBeGreaterThan(2);
    expect(genaiIds.length).toBeLessThan(questions.length * 0.6);
    renderEngine({ customQuestionIds: genaiIds });
    expect(screen.getByText(new RegExp(`\\b${genaiIds.length} New Cards`))).toBeTruthy();
  });

  it('filters a session to the selected blueprint sections only', () => {
    renderEngine({ selectedSections: ['1'], maxNew: 5, maxReview: 5 });
    expect(screen.getByText(/5 New Cards/)).toBeTruthy();
    expect(screen.getByText('QUESTION 1 OF 5')).toBeTruthy();
  });
});

describe('session persistence and card ergonomics', () => {
  it('toggles strike-through without checking the option', () => {
    const { container } = renderEngine();
    const label = container.querySelector('.option-label') as HTMLElement;
    const toggle = label.querySelector('.strike-toggle-btn') as HTMLButtonElement;
    expect(toggle).toBeTruthy();
    const input = label.querySelector('input') as HTMLInputElement;
    expect(input.checked).toBe(false);
    fireEvent.click(toggle);
    expect(label.classList.contains('struck-through')).toBe(true);
    expect(input.checked).toBe(false);
    fireEvent.click(toggle);
    expect(label.classList.contains('struck-through')).toBe(false);
    expect(input.checked).toBe(false);
  });

  it('persists the active session and clears it when the session completes', () => {
    const { container } = renderEngine({ customQuestionIds: [questions[0].id], maxNew: 1, maxReview: 0 });
    const stored = localStorage.getItem('gcp_pmle_active_session');
    expect(stored).toBeTruthy();
    const parsed = JSON.parse(stored as string);
    expect(parsed.questionIds).toEqual([questions[0].id]);
    expect(parsed.currentIndex).toBe(0);

    revealCurrentCard(container);
    expect(screen.getByText('Grade Your Recall')).toBeTruthy();
    fireEvent.keyDown(window, { key: '3' });
    expect(screen.getByText('Session Complete')).toBeTruthy();
    expect(localStorage.getItem('gcp_pmle_active_session')).toBeNull();
  });

  it('restarts cleanly via SPA callback without calling window.location.reload', () => {
    const onRestartSession = vi.fn();
    const { container } = renderEngine({
      customQuestionIds: [questions[0].id],
      maxNew: 1,
      maxReview: 0,
      onRestartSession,
    });
    revealCurrentCard(container);
    fireEvent.keyDown(window, { key: '4' });
    expect(screen.getByText('Session Complete')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'New Smart Quiz' }));
    expect(onRestartSession).toHaveBeenCalledTimes(1);
  });

  it('renders a sticky session top bar with the exit button and manifest pills', () => {
    const { container } = renderEngine();
    const bar = container.querySelector('.quiz-session-topbar') as HTMLElement;
    expect(bar).toBeTruthy();
    expect(bar.querySelector('.quiz-exit-btn')).toBeTruthy();
    expect(bar.textContent).toContain('New Cards');
    expect(bar.textContent).toContain('Review Cards');
  });

  it('starts on the resumed card and keeps the persisted manifest and stats', () => {
    const ids = [questions[2].id, questions[3].id, questions[4].id];
    const { container } = renderEngine({
      resumeState: {
        config: { durationSeconds: 0, maxNew: 3, maxReview: 3, sessionType: 'deep' },
        questionIds: ids,
        manifest: { newCards: 1, reviewCards: 2 },
        currentIndex: 1,
        sessionStats: { correct: 1, hard: 0, again: 0, skipped: 0 },
        remainingSeconds: 0,
        updatedAt: new Date().toISOString(),
      },
    });
    expect(screen.getByText('QUESTION 2 OF 3')).toBeTruthy();
    expect(screen.getByText(/1 New Cards/)).toBeTruthy();
    expect(screen.getByText(/2 Review Cards/)).toBeTruthy();
    expect(container.querySelector('.quiz-session-topbar')).toBeTruthy();
  });

  it('uses customQuestionIds in the given order and counts existing progress as review cards', () => {
    localStorage.setItem(
      'gcp_pmle_quiz_progress',
      JSON.stringify({ [questions[1].id]: entry(-day) }),
    );
    const { container } = renderEngine({
      customQuestionIds: [questions[1].id, questions[0].id],
      maxNew: 10,
      maxReview: 10,
    });
    expect(screen.getByText('QUESTION 1 OF 2')).toBeTruthy();
    expect(screen.getByText(/1 New Cards/)).toBeTruthy();
    expect(screen.getByText(/1 Review Cards/)).toBeTruthy();
    expect(container.querySelector('.quiz-session-topbar')).toBeTruthy();
  });

  it('calls onExit when the exit button is clicked', () => {
    const onExit = vi.fn();
    const { container } = renderEngine({ onExit });
    const btn = container.querySelector('.quiz-exit-btn') as HTMLButtonElement;
    expect(btn).toBeTruthy();
    expect(btn.textContent).toContain('Exit');
    fireEvent.click(btn);
    expect(onExit).toHaveBeenCalledTimes(1);
  });

  it('exit saves the time left so a resumed timed session does not restart its timer', () => {
    vi.useFakeTimers();
    try {
      const onExit = vi.fn();
      const { container } = renderEngine({ onExit, durationSeconds: 300 });
      act(() => {
        vi.advanceTimersByTime(120_000);
      });
      fireEvent.click(container.querySelector('.quiz-exit-btn') as HTMLButtonElement);
      const saved = JSON.parse(localStorage.getItem('gcp_pmle_active_session') as string);
      expect(onExit).toHaveBeenCalledTimes(1);
      expect(saved.currentIndex).toBe(0);
      expect(saved.remainingSeconds).toBe(180);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('QuestionCard native interactions, multi-select, shuffle & non-destructive bookmarking', () => {
  it('revealing single-choice, then grading with key 3, saves progress and shows the next card unrevealed', () => {
    const single = allQuestions.find((q) => !parseCardHtml(q.cardHTML, q.type).isMultiSelect)!;
    const second = allQuestions.find((q) => q.id !== single.id)!;
    const { container } = renderEngine({ customQuestionIds: [single.id, second.id] });

    expect(screen.queryByText('Grade Your Recall')).toBeNull();
    revealCurrentCard(container);
    expect(screen.getByText('Grade Your Recall')).toBeTruthy();
    fireEvent.keyDown(window, { key: '3' });
    expect(screen.getByText('QUESTION 2 OF 2')).toBeTruthy();
    expect(screen.queryByText('Grade Your Recall')).toBeNull();

    const saved = JSON.parse(localStorage.getItem('gcp_pmle_quiz_progress') || '{}');
    expect(Object.keys(saved)).toEqual([single.id]);
    expect(saved[single.id]).toMatchObject({ repetition: 1 });
  });

  it('multi-select toggles checkboxes without auto-revealing until Submit Selection is clicked', () => {
    const multi = allQuestions.find((q) => parseCardHtml(q.cardHTML, q.type).isMultiSelect)!;
    const parsed = parseCardHtml(multi.cardHTML, multi.type);
    const { container } = renderEngine({ customQuestionIds: [multi.id] });

    const checkboxes = container.querySelectorAll<HTMLInputElement>('input[type="checkbox"]');
    expect(checkboxes.length).toBeGreaterThanOrEqual(4);

    // Select all expected options; must NOT auto-reveal before Submit Selection.
    const expectedN = parsed.correctAnswers.length;
    for (let i = 0; i < expectedN; i += 1) {
      fireEvent.click(checkboxes[i]);
    }
    expect(screen.queryByText('Grade Your Recall')).toBeNull();

    const submitBtn = screen.getByRole('button', {
      name: new RegExp(`Submit Selection \\(${expectedN}/${expectedN}\\)`),
    });
    expect(submitBtn).toBeTruthy();
    fireEvent.click(submitBtn);

    expect(screen.getByText('Grade Your Recall')).toBeTruthy();
    expect(screen.getByText(/Correct Answer:/)).toBeTruthy();
  });

  it('shuffles options deterministically and remaps the displayed Correct Answer badge', () => {
    const single = allQuestions.find((q) => !parseCardHtml(q.cardHTML, q.type).isMultiSelect)!;
    const parsed = parseCardHtml(single.cardHTML, single.type);
    const correctOriginalText = parsed.options.find(
      (o) => o.letter === parsed.correctAnswers[0],
    )!.text;

    const { container } = renderEngine({
      customQuestionIds: [single.id],
      shuffleOptions: true,
    });

    const optionBodies = Array.from(container.querySelectorAll('.option-body')).map((el) =>
      (el.textContent || '').trim(),
    );
    const pills = Array.from(container.querySelectorAll('.option-letter-pill')).map((el) =>
      (el.textContent || '').trim(),
    );
    expect(pills).toEqual(['A', 'B', 'C', 'D', 'E', 'F'].slice(0, optionBodies.length));

    const expectedIdx = optionBodies.findIndex((txt) => txt === correctOriginalText);
    expect(expectedIdx).toBeGreaterThanOrEqual(0);
    const expectedDisplayLetter = pills[expectedIdx];

    // Click the correct option's input and verify the remapped solution badge matches
    const inputs = container.querySelectorAll<HTMLInputElement>('input[type="radio"]');
    fireEvent.click(inputs[expectedIdx]);
    expect(screen.getByText('Correct')).toBeTruthy();
    expect(screen.getByText(expectedDisplayLetter, { selector: '.answer-badge-box strong' })).toBeTruthy();
  });

  it('toggles Bookmark non-destructively via header button or shortcut F without grading Again', () => {
    const single = allQuestions[0];
    const second = allQuestions[1];
    renderEngine({ customQuestionIds: [single.id, second.id] });

    const bookmarkBtn = screen.getByRole('button', { name: /Bookmark question/i });
    fireEvent.click(bookmarkBtn);

    // Still on QUESTION 1 OF 2 (did not advance or grade Again)
    expect(screen.getByText('QUESTION 1 OF 2')).toBeTruthy();
    expect(screen.getByRole('button', { name: /Remove bookmark/i })).toBeTruthy();
    expect(screen.getByText('Bookmarked')).toBeTruthy();

    const saved = JSON.parse(localStorage.getItem('gcp_pmle_quiz_progress') || '{}');
    expect(saved[single.id].bookmarked).toBe(true);
    expect(saved[single.id].repetition).toBe(0);

    // Toggle off via keyboard F
    fireEvent.keyDown(window, { key: 'f' });
    const afterUnbookmark = JSON.parse(localStorage.getItem('gcp_pmle_quiz_progress') || '{}');
    expect(afterUnbookmark[single.id].bookmarked).toBeUndefined();
  });

  it("renders multi-line hanging-indent steps for numbered options and explanation when shuffled", () => {
    const target = numberedSampleQuestion;
    const parsed = parseCardHtml(target.cardHTML, target.type);
    const correctOptionText = parsed.options.find(
      (o) => o.letter === parsed.correctAnswers[0],
    )!.text;

    const { container } = renderEngine({
      questions: [target],
      customQuestionIds: ["sample-numbered"],
      shuffleOptions: true,
    });

    const stepRows = container.querySelectorAll(".option-body .option-steps .option-step");
    expect(stepRows.length).toBeGreaterThanOrEqual(8);

    const optionBodies = Array.from(container.querySelectorAll(".option-body")).map((el) =>
      (el.textContent || "").trim(),
    );
    const parsedTexts = new Set(parsed.options.map((o) => o.text));
    for (const bodyText of optionBodies) {
      expect(parsedTexts.has(bodyText)).toBe(true);
    }

    const correctIdx = optionBodies.findIndex((txt) => txt === correctOptionText);
    expect(correctIdx).toBeGreaterThanOrEqual(0);
    const radios = container.querySelectorAll<HTMLInputElement>("input[type=\"radio\"]");
    fireEvent.click(radios[correctIdx]);

    expect(container.querySelectorAll(".solution-panel .explanation-steps .option-step").length).toBe(2);
    expect(screen.getByText("Correct")).toBeTruthy();
  });
});
