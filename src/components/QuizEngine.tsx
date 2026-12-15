import { useState, useEffect, useCallback, useRef, memo } from 'react';
import QuestionCard, { type Question } from './QuestionCard';
import UtilityControls from './UtilityControls';
import { calculateSM2, getStoredProgress, saveProgress } from '../utils/spacedRepetition';
import { buildSession } from '../utils/session';
import {
  saveActiveSession,
  clearActiveSession,
  type PersistedActiveSession,
} from '../utils/activeSession';
import {
  getUiPreferences,
  saveUiPreferences,
  type UiPreferences,
} from '../utils/preferences';

const PomodoroTimer = memo(({ durationSeconds, onExpire }: { durationSeconds: number; onExpire: () => void }) => {
  const [timeLeft, setTimeLeft] = useState(durationSeconds);

  useEffect(() => {
    if (durationSeconds > 0) {
      const timer = setInterval(() => {
        setTimeLeft((prev) => {
          if (prev <= 1) {
            clearInterval(timer);
            onExpire();
            return 0;
          }
          return prev - 1;
        });
      }, 1000);
      return () => clearInterval(timer);
    }
  }, [durationSeconds, onExpire]);

  const formatTime = (seconds: number) => {
    const m = Math.floor(seconds / 60);
    const s = seconds % 60;
    return `${m}:${s < 10 ? '0' : ''}${s}`;
  };

  if (durationSeconds <= 0) return null;

  return (
    <div
      style={{
        background: 'var(--bg-subtle)',
        border: '1px solid var(--border-subtle)',
        borderRadius: 'var(--radius-sm)',
        padding: '0.35rem 0.7rem',
        display: 'inline-flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        gap: '0.5rem',
        fontWeight: 700,
        fontSize: '0.84rem',
      }}
    >
      <span style={{ color: 'var(--text-muted)' }}>POMODORO SESSION</span>
      <span className="mono-text" style={{ color: timeLeft < 60 ? 'var(--red)' : 'var(--green)' }}>
        {formatTime(timeLeft)}
      </span>
    </div>
  );
});

interface SessionPlan {
  questions: Question[];
  manifest: { newCards: number; reviewCards: number };
  initialIndex: number;
  initialStats: { correct: number; hard: number; again: number; skipped: number };
  shuffleSeed: number;
}

const EMPTY_STATS = { correct: 0, hard: 0, again: 0, skipped: 0 };

function createSessionPlan(
  allQuestions: Question[],
  options: {
    maxNew: number;
    maxReview: number;
    sessionType: 'deep' | 'commute';
    selectedSections: string[];
    selectedCaseStudy?: string;
    customQuestionIds?: string[];
    resumeState?: PersistedActiveSession | null;
  },
): SessionPlan {
  const byId = new Map(allQuestions.map((q) => [q.id, q]));

  if (
    options.resumeState &&
    Array.isArray(options.resumeState.questionIds) &&
    options.resumeState.questionIds.length > 0
  ) {
    const matched = options.resumeState.questionIds
      .map((id) => byId.get(id))
      .filter((q): q is Question => Boolean(q));
    if (matched.length > 0) {
      return {
        questions: matched,
        manifest: options.resumeState.manifest || { newCards: 0, reviewCards: 0 },
        initialIndex: Math.min(options.resumeState.currentIndex ?? 0, matched.length - 1),
        initialStats: options.resumeState.sessionStats || EMPTY_STATS,
        shuffleSeed: Date.now() >>> 0,
      };
    }
  }

  if (options.customQuestionIds && options.customQuestionIds.length > 0) {
    const matched = options.customQuestionIds
      .map((id) => byId.get(id))
      .filter((q): q is Question => Boolean(q));
    if (matched.length > 0) {
      const progress = getStoredProgress();
      const newCards = matched.filter((q) => !progress[q.id]).length;
      return {
        questions: matched,
        manifest: { newCards, reviewCards: matched.length - newCards },
        initialIndex: 0,
        initialStats: EMPTY_STATS,
        shuffleSeed: Date.now() >>> 0,
      };
    }
  }

  const built = buildSession(
    allQuestions,
    getStoredProgress(),
    {
      maxNew: options.maxNew,
      maxReview: options.maxReview,
      sessionType: options.sessionType,
      selectedSections: options.selectedSections,
    },
    Date.now(),
  );

  return {
    questions: built.questions,
    manifest: built.manifest,
    initialIndex: 0,
    initialStats: EMPTY_STATS,
    shuffleSeed: Date.now() >>> 0,
  };
}

export interface QuizEngineProps {
  questions: Question[];
  onExit: () => void;
  onRestartSession?: () => void;
  durationSeconds: number;
  maxNew: number;
  maxReview: number;
  sessionType: 'deep' | 'commute';
  selectedSections: string[];
  shuffleOptions: boolean;
  selectedCaseStudy?: string;
  customQuestionIds?: string[];
  resumeState?: PersistedActiveSession | null;
  prefs?: UiPreferences;
  onUpdatePrefs?: (next: UiPreferences) => void;
  onOpenShortcuts?: () => void;
}

export default function QuizEngine({
  questions: allQuestions,
  onExit,
  onRestartSession,
  durationSeconds,
  maxNew,
  maxReview,
  sessionType,
  selectedSections,
  shuffleOptions,
  selectedCaseStudy,
  customQuestionIds,
  resumeState,
  prefs: externalPrefs,
  onUpdatePrefs: externalUpdatePrefs,
  onOpenShortcuts,
}: QuizEngineProps) {
  const [localPrefs, setLocalPrefs] = useState<UiPreferences>(() => ({
    ...getUiPreferences(),
    shuffleOptions: externalPrefs ? externalPrefs.shuffleOptions : shuffleOptions,
  }));
  const activePrefs = externalPrefs ?? localPrefs;
  const handlePrefsUpdate = (next: UiPreferences) => {
    if (externalUpdatePrefs) {
      externalUpdatePrefs(next);
    } else {
      setLocalPrefs(next);
      saveUiPreferences(next);
    }
  };

  const [session, setSession] = useState<SessionPlan>(() =>
    createSessionPlan(allQuestions, {
      maxNew,
      maxReview,
      sessionType,
      selectedSections,
      selectedCaseStudy,
      customQuestionIds,
      resumeState,
    }),
  );

  const questions = session.questions;
  const manifest = session.manifest;

  const [currentIndex, setCurrentIndex] = useState(session.initialIndex);
  const [isFinished, setIsFinished] = useState(false);
  const [sessionStats, setSessionStats] = useState(session.initialStats);
  const [bookmarkedIds, setBookmarkedIds] = useState<Record<string, boolean>>(() => {
    const stored = getStoredProgress();
    const map: Record<string, boolean> = {};
    for (const [id, entry] of Object.entries(stored)) {
      if (entry.bookmarked) map[id] = true;
    }
    return map;
  });

  const sessionProgress =
    questions.length > 0 ? Math.min(100, Math.max(0, (currentIndex / questions.length) * 100)) : 0;

  const startedAtRef = useRef<number | null>(null);
  const questionIds = questions.map((q) => q.id);

  const persistSession = useCallback(
    (index: number, stats: { correct: number; hard: number; again: number; skipped: number }) => {
      try {
        if (startedAtRef.current === null) startedAtRef.current = Date.now();
        const elapsed = Math.floor((Date.now() - startedAtRef.current) / 1000);
        saveActiveSession({
          config: {
            durationSeconds,
            maxNew,
            maxReview,
            sessionType,
            selectedCaseStudy,
            customQuestionIds,
          },
          questionIds,
          manifest,
          currentIndex: index,
          sessionStats: stats,
          remainingSeconds: durationSeconds > 0 ? Math.max(0, durationSeconds - elapsed) : 0,
          updatedAt: new Date().toISOString(),
        });
      } catch {
        // Storage unavailable, session cannot be resumed.
      }
    },
    [durationSeconds, maxNew, maxReview, sessionType, selectedCaseStudy, customQuestionIds, questionIds, manifest],
  );

  const handleExpire = useCallback(() => {
    setIsFinished(true);
  }, []);

  useEffect(() => {
    if (questions.length === 0 || isFinished) return;
    persistSession(currentIndex, sessionStats);
  }, [questions.length, isFinished, currentIndex, sessionStats, persistSession]);

  useEffect(() => {
    if (isFinished) {
      clearActiveSession();
    }
  }, [isFinished]);

  const handleToggleBookmark = (question: Question) => {
    const progress = getStoredProgress();
    const existing = progress[question.id] || {
      repetition: 0,
      interval: 1,
      easiness: 2.5,
      nextReviewDate: new Date().toISOString(),
    };

    const nextEntry = { ...existing };
    const nextBookmarked = !existing.bookmarked;

    if (nextBookmarked) {
      nextEntry.bookmarked = true;
    } else {
      delete nextEntry.bookmarked;
    }

    progress[question.id] = nextEntry;
    saveProgress(progress);
    setBookmarkedIds((prev) => ({ ...prev, [question.id]: nextBookmarked }));
  };

  const handleNext = (quality: number, wasSkipped: boolean, bookmarkForReview?: boolean) => {
    const currentQ = questions[currentIndex];
    const progress = getStoredProgress();
    const existing = progress[currentQ.id] || {
      repetition: 0,
      interval: 1,
      easiness: 2.5,
      nextReviewDate: new Date().toISOString(),
    };

    const nextState = calculateSM2(quality, existing.repetition, existing.interval, existing.easiness);

    // Preserve any non-destructive bookmark already toggled on this card.
    if (bookmarkForReview || existing.bookmarked) {
      nextState.bookmarked = true;
    }

    progress[currentQ.id] = nextState;
    saveProgress(progress);

    let nextStats: { correct: number; hard: number; again: number; skipped: number };
    if (wasSkipped) {
      nextStats = { ...sessionStats, skipped: sessionStats.skipped + 1 };
    } else if (bookmarkForReview || quality < 2) {
      nextStats = { ...sessionStats, again: sessionStats.again + 1 };
    } else if (quality >= 4) {
      nextStats = { ...sessionStats, correct: sessionStats.correct + 1 };
    } else {
      nextStats = { ...sessionStats, hard: sessionStats.hard + 1 };
    }
    setSessionStats(nextStats);

    if (currentIndex < questions.length - 1) {
      const nextIndex = currentIndex + 1;
      setCurrentIndex(nextIndex);
      persistSession(nextIndex, nextStats);
    } else {
      setIsFinished(true);
      clearActiveSession();
    }
  };

  const handleExit = () => {
    if (!isFinished && questions.length > 0) persistSession(currentIndex, sessionStats);
    onExit();
  };

  const handleRestart = () => {
    clearActiveSession();
    if (onRestartSession) {
      onRestartSession();
      return;
    }
    const nextPlan = createSessionPlan(allQuestions, {
      maxNew,
      maxReview,
      sessionType,
      selectedSections,
      selectedCaseStudy,
      customQuestionIds,
      resumeState: null,
    });
    startedAtRef.current = null;
    setSession(nextPlan);
    setCurrentIndex(0);
    setSessionStats(EMPTY_STATS);
    setIsFinished(false);
  };

  if (questions.length === 0) {
    return (
      <div className="study-shell">
        <div className="surface-card" style={{ textAlign: 'center', padding: '2rem' }}>
          <p style={{ marginBottom: '1rem', color: 'var(--text-muted)' }}>
            No matching questions are available for the selected filters.
          </p>
          <button type="button" className="brutal-btn primary" onClick={onExit}>
            Back to Menu
          </button>
        </div>
      </div>
    );
  }

  if (isFinished) {
    const total = questions.length;
    const pct = total > 0 ? Math.round((sessionStats.correct / total) * 100) : 0;
    return (
      <div className="study-shell">
        <div className="surface-card">
          <h1 style={{ fontSize: '1.9rem', margin: '0 0 1rem 0' }}>Session Complete</h1>
          <div
            style={{
              background: 'var(--bg-subtle)',
              padding: '1.5rem',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              textAlign: 'center',
              marginBottom: '1.5rem',
            }}
          >
            <div className="section-eyebrow" style={{ marginBottom: '0.4rem' }}>
              YOUR SCORE (GOOD/EASY)
            </div>
            <div style={{ fontSize: '3.2rem', fontWeight: 800, color: 'var(--blue)', lineHeight: 1.05 }}>
              {sessionStats.correct} / {total}
            </div>
            <div style={{ marginTop: '0.65rem', fontWeight: 600, color: 'var(--text-muted)' }}>
              {pct}% • {sessionStats.skipped} skipped
            </div>
          </div>

          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(140px, 1fr))',
              gap: '0.75rem',
              marginBottom: '1.5rem',
            }}
          >
            <div style={{ background: 'var(--green-bg)', padding: '0.85rem', borderRadius: 'var(--radius-sm)' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--green)' }}>Good / Easy</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{sessionStats.correct}</div>
            </div>
            <div style={{ background: 'var(--yellow-bg)', padding: '0.85rem', borderRadius: 'var(--radius-sm)' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--yellow)' }}>Hard</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{sessionStats.hard}</div>
            </div>
            <div style={{ background: 'var(--red-bg)', padding: '0.85rem', borderRadius: 'var(--radius-sm)' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--red)' }}>Again</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{sessionStats.again}</div>
            </div>
            <div style={{ background: 'var(--bg-subtle)', padding: '0.85rem', borderRadius: 'var(--radius-sm)' }}>
              <div style={{ fontSize: '0.75rem', fontWeight: 700, color: 'var(--text-muted)' }}>Skipped</div>
              <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{sessionStats.skipped}</div>
            </div>
          </div>

          <div className="actions-row">
            <button type="button" className="brutal-btn primary" onClick={handleRestart}>
              New Smart Quiz
            </button>
            <button type="button" className="brutal-btn" onClick={onExit}>
              Back to Menu
            </button>
          </div>
        </div>
      </div>
    );
  }

  const currentQuestion = questions[currentIndex];
  const effectiveShuffle = externalPrefs ? externalPrefs.shuffleOptions : activePrefs.shuffleOptions;

  return (
    <div className="study-shell">
      <div className="quiz-session-topbar">
        <div className="quiz-session-topbar-row">
          <button
            type="button"
            className="brutal-btn quiz-exit-btn"
            onClick={handleExit}
            aria-label="Exit session"
          >
            ← Exit
          </button>

          {durationSeconds > 0 && (
            <PomodoroTimer key={session.shuffleSeed} durationSeconds={durationSeconds} onExpire={handleExpire} />
          )}

          <UtilityControls
            prefs={activePrefs}
            onUpdatePrefs={handlePrefsUpdate}
            onOpenShortcuts={onOpenShortcuts || (() => {})}
            compact
          />
        </div>

        <div
          style={{
            width: '100%',
            height: '5px',
            background: 'var(--bg-subtle)',
            borderRadius: '999px',
            overflow: 'hidden',
          }}
          aria-hidden="true"
        >
          <div
            style={{
              width: `${sessionProgress}%`,
              height: '100%',
              background: 'var(--blue)',
              borderRadius: '999px',
              transition: 'width 0.2s ease',
            }}
          />
        </div>

        <div className="quiz-session-manifest">
          <div className="manifest-pill new">{manifest.newCards} New Cards</div>
          <div className="manifest-pill review">{manifest.reviewCards} Review Cards</div>
        </div>
      </div>

      <QuestionCard
        key={currentQuestion?.id || currentIndex}
        question={currentQuestion}
        questionNumber={currentIndex + 1}
        totalQuestions={questions.length}
        onNext={handleNext}
        shuffleOptions={effectiveShuffle}
        shuffleSeed={session.shuffleSeed}
        mode="study"
        isBookmarked={Boolean(currentQuestion && bookmarkedIds[currentQuestion.id])}
        onToggleBookmark={currentQuestion ? () => handleToggleBookmark(currentQuestion) : undefined}
        onOpenShortcuts={onOpenShortcuts}
      />
    </div>
  );
}
