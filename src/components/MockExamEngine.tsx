import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Clock,
  Flag,
  Grid,
  Pause,
  Play,
  X,
} from 'lucide-react';
import QuestionCard, { type Question } from './QuestionCard';
import UtilityControls from './UtilityControls';
import {
  MOCK_EXAM_DURATION_SECONDS,
  PASS_READINESS_THRESHOLD,
  appendMockHistory,
  clearActiveMockExam,
  formatHMS,
  saveActiveMockExam,
  scoreMockExam,
  type MockExamResult,
  type MockHistoryEntry,
  type PersistedMockExam,
} from '../utils/mockExam';
import type { UiPreferences } from '../utils/preferences';

type NavFilter = 'all' | 'unanswered' | 'flagged';

interface MockExamEngineProps {
  questions: Question[];
  initialExam: PersistedMockExam;
  onExit: () => void;
  onComplete?: (entry: MockHistoryEntry) => void;
  onDrillMissed: (missedIds: string[]) => void;
  prefs: UiPreferences;
  onUpdatePrefs: (next: UiPreferences) => void;
  onOpenShortcuts: () => void;
}

export default function MockExamEngine({
  questions: allQuestions,
  initialExam,
  onExit,
  onComplete,
  onDrillMissed,
  prefs,
  onUpdatePrefs,
  onOpenShortcuts,
}: MockExamEngineProps) {
  const examQuestions = useMemo(() => {
    const byId = new Map(allQuestions.map((q) => [q.id, q]));
    return initialExam.questionIds
      .map((id) => byId.get(id))
      .filter((q): q is Question => Boolean(q));
  }, [allQuestions, initialExam.questionIds]);

  const [currentIndex, setCurrentIndex] = useState(() =>
    Math.min(Math.max(0, initialExam.currentIndex), Math.max(0, examQuestions.length - 1)),
  );
  const [selections, setSelections] = useState<Record<string, string[]>>(initialExam.selections || {});
  const [flaggedIds, setFlaggedIds] = useState<string[]>(initialExam.flaggedIds || []);
  const [strikes, setStrikes] = useState<Record<string, string[]>>(initialExam.strikes || {});
  const [remainingSeconds, setRemainingSeconds] = useState<number>(initialExam.remainingSeconds);

  const [navFilter, setNavFilter] = useState<NavFilter>('all');
  const [mobileNavOpen, setMobileNavOpen] = useState(false);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);

  const [result, setResult] = useState<MockExamResult | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'missed' | 'all'>('missed');
  const [reviewIndex, setReviewIndex] = useState(0);

  const submittedRef = useRef(false);
  const latestStateRef = useRef({
    currentIndex,
    selections,
    flaggedIds,
    strikes,
    remainingSeconds,
  });

  useEffect(() => {
    latestStateRef.current = {
      currentIndex,
      selections,
      flaggedIds,
      strikes,
      remainingSeconds,
    };
  }, [currentIndex, selections, flaggedIds, strikes, remainingSeconds]);

  const persistSnapshot = (override?: Partial<PersistedMockExam>) => {
    if (submittedRef.current || examQuestions.length === 0) return;
    const snap = latestStateRef.current;
    saveActiveMockExam({
      ...initialExam,
      currentIndex: snap.currentIndex,
      selections: snap.selections,
      flaggedIds: snap.flaggedIds,
      strikes: snap.strikes,
      remainingSeconds: snap.remainingSeconds,
      updatedAt: new Date().toISOString(),
      ...override,
    });
  };

  // Persist on interactive state changes
  useEffect(() => {
    if (result || examQuestions.length === 0) return;
    saveActiveMockExam({
      ...initialExam,
      currentIndex,
      selections,
      flaggedIds,
      strikes,
      remainingSeconds,
      updatedAt: new Date().toISOString(),
    });
  }, [initialExam, examQuestions.length, currentIndex, selections, flaggedIds, strikes, remainingSeconds, result]);

  const submitExam = (secondsLeft: number) => {
    if (submittedRef.current) return;
    submittedRef.current = true;
    const scored = scoreMockExam(examQuestions, latestStateRef.current.selections);
    clearActiveMockExam();

    const durationUsed = Math.max(0, MOCK_EXAM_DURATION_SECONDS - secondsLeft);
    const historyEntry: MockHistoryEntry = {
      ...scored,
      id: initialExam.id,
      completedAt: new Date().toISOString(),
      durationSecondsUsed: durationUsed,
      questionCount: examQuestions.length,
      strategy: initialExam.strategy,
    };
    appendMockHistory(historyEntry);
    onComplete?.(historyEntry);
    setConfirmSubmitOpen(false);
    setMobileNavOpen(false);
    setReviewFilter(scored.missedQuestionIds.length > 0 ? 'missed' : 'all');
    setReviewIndex(0);
    setResult(scored);
  };

  // Live 1-second exam countdown
  useEffect(() => {
    if (result || examQuestions.length === 0) return;
    const timer = setInterval(() => {
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          clearInterval(timer);
          submitExam(0);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => clearInterval(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [result, examQuestions.length]);

  const handlePauseAndExit = () => {
    persistSnapshot();
    onExit();
  };

  const toggleFlag = (qId: string) => {
    setFlaggedIds((prev) =>
      prev.includes(qId) ? prev.filter((id) => id !== qId) : [...prev, qId],
    );
  };

  const answeredCount = examQuestions.filter((q) => (selections[q.id]?.length || 0) > 0).length;
  const unansweredCount = examQuestions.length - answeredCount;
  const flaggedSet = new Set(flaggedIds);

  const timerColor =
    remainingSeconds < 5 * 60
      ? 'var(--red)'
      : remainingSeconds < 15 * 60
        ? 'var(--yellow)'
        : 'var(--green)';

  if (examQuestions.length === 0) {
    return (
      <div className="mock-shell">
        <div className="surface-card" style={{ textAlign: 'center', padding: '2rem' }}>
          <p style={{ color: 'var(--text-muted)' }}>Could not load questions for this mock exam.</p>
          <button type="button" className="brutal-btn primary" onClick={onExit}>
            Back to Dashboard
          </button>
        </div>
      </div>
    );
  }

  // Results Dashboard & Missed Question Review Stepper
  if (result) {
    const missedSet = new Set(result.missedQuestionIds);
    const reviewQuestions =
      reviewFilter === 'missed' && result.missedQuestionIds.length > 0
        ? examQuestions.filter((q) => missedSet.has(q.id))
        : examQuestions;
    const activeReviewQ = reviewQuestions[Math.min(reviewIndex, Math.max(0, reviewQuestions.length - 1))];

    return (
      <div className="mock-shell">
        <div className="surface-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1.25rem' }}>
            <div>
              <span className="section-eyebrow">MOCK EXAM RESULTS</span>
              <h1 style={{ margin: '0.2rem 0 0 0', fontSize: '1.75rem' }}>
                {examQuestions.length}-Question Blueprint Simulation
              </h1>
            </div>
            <button type="button" className="brutal-btn" onClick={onExit}>
              Back to Dashboard
            </button>
          </div>

          {/* Overall Score Hero */}
          <div
            style={{
              display: 'grid',
              gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
              gap: '1rem',
              marginBottom: '1.5rem',
            }}
          >
            <div
              style={{
                background: result.passReadiness ? 'var(--green-bg)' : 'var(--red-bg)',
                border: `1px solid ${result.passReadiness ? 'var(--green)' : 'var(--red)'}`,
                borderRadius: 'var(--border-radius)',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.45rem',
              }}
            >
              <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                <span className="section-eyebrow">OVERALL SCORE</span>
                <span
                  className="badge"
                  style={{
                    background: result.passReadiness ? 'var(--green)' : 'var(--red)',
                    color: result.passReadiness ? 'var(--on-success)' : 'var(--on-danger)',
                    borderColor: 'transparent',
                  }}
                >
                  {result.passReadiness
                    ? `PASS READY (>= ${PASS_READINESS_THRESHOLD}%)`
                    : `NEEDS WORK (< ${PASS_READINESS_THRESHOLD}%)`}
                </span>
              </div>
              <div
                style={{
                  fontSize: '2.75rem',
                  fontWeight: 800,
                  color: result.passReadiness ? 'var(--green)' : 'var(--red)',
                  lineHeight: 1.05,
                }}
              >
                {result.overallPercentage}%
              </div>
              <div style={{ fontSize: '0.9rem', color: 'var(--text-muted)' }}>
                {result.correctCount} of {result.totalCount} correct • {result.unansweredCount} unanswered
              </div>
            </div>

            <div
              style={{
                background: 'var(--bg-subtle)',
                border: '1px solid var(--border-subtle)',
                borderRadius: 'var(--border-radius)',
                padding: '1.25rem',
                display: 'flex',
                flexDirection: 'column',
                justifyContent: 'space-between',
                gap: '0.75rem',
              }}
            >
              <div>
                <div className="section-eyebrow">NEXT ACTION</div>
                <div style={{ fontWeight: 700, fontSize: '1.05rem', marginTop: '0.35rem' }}>
                  {result.missedQuestionIds.length > 0
                    ? `${result.missedQuestionIds.length} missed or unanswered questions`
                    : 'Perfect score across every blueprint section!'}
                </div>
                <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '0.25rem' }}>
                  Time elapsed: <span className="mono-text">{formatHMS(MOCK_EXAM_DURATION_SECONDS - remainingSeconds)}</span>
                </div>
              </div>

              {result.missedQuestionIds.length > 0 && (
                <button
                  type="button"
                  className="brutal-btn primary"
                  onClick={() => onDrillMissed(result.missedQuestionIds)}
                >
                  <Play size={15} />
                  <span>Drill Missed Questions ({result.missedQuestionIds.length})</span>
                </button>
              )}
            </div>
          </div>

          {/* Scoring note */}
          <p
            style={{
              margin: '0 0 1.5rem 0',
              fontSize: '0.8rem',
              color: 'var(--text-muted)',
              lineHeight: 1.45,
            }}
          >
            Note: Google Cloud does not publish an official passing score (the exam uses scaled pass/fail
            scoring). Scoring {PASS_READINESS_THRESHOLD}%+ builds a strong exam-day margin.
          </p>

          {/* Section Breakdown 1..6 */}
          <div style={{ marginBottom: '1.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', marginBottom: '0.75rem' }}>
              <Award size={18} color="var(--blue)" />
              <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Section Breakdown (1 to 6)</h2>
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '0.75rem' }}>
              {result.sectionBreakdown.map((sec) => {
                const barColor =
                  sec.percentage >= PASS_READINESS_THRESHOLD
                    ? 'var(--green)'
                    : sec.percentage >= 70
                      ? 'var(--yellow)'
                      : 'var(--red)';
                return (
                  <div
                    key={sec.section}
                    style={{
                      background: 'var(--bg-subtle)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      padding: '0.85rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.45rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                      <span style={{ fontWeight: 700, fontSize: '0.88rem' }}>
                        Section {sec.section} ({sec.weight}%)
                      </span>
                      <span style={{ fontWeight: 800, fontSize: '0.88rem', color: barColor }}>
                        {sec.correct}/{sec.total} ({sec.percentage}%)
                      </span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{sec.label}</div>
                    <div style={{ height: '7px', background: 'var(--bg-elevated)', borderRadius: '999px', overflow: 'hidden' }}>
                      <div style={{ height: '100%', width: `${sec.percentage}%`, background: barColor }} />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Review Stepper */}
          {reviewQuestions.length > 0 && activeReviewQ && (
            <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '1.25rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.75rem', marginBottom: '1rem' }}>
                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                  <h2 style={{ margin: 0, fontSize: '1.1rem' }}>Question Review</h2>
                  <button
                    type="button"
                    className={`utility-btn ${reviewFilter === 'missed' ? 'active' : ''}`}
                    onClick={() => {
                      setReviewFilter('missed');
                      setReviewIndex(0);
                    }}
                    disabled={result.missedQuestionIds.length === 0}
                  >
                    Missed Only ({result.missedQuestionIds.length})
                  </button>
                  <button
                    type="button"
                    className={`utility-btn ${reviewFilter === 'all' ? 'active' : ''}`}
                    onClick={() => {
                      setReviewFilter('all');
                      setReviewIndex(0);
                    }}
                  >
                    All ({examQuestions.length})
                  </button>
                </div>

                <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
                  <button
                    type="button"
                    className="brutal-btn"
                    onClick={() => setReviewIndex((i) => Math.max(0, i - 1))}
                    disabled={reviewIndex === 0}
                  >
                    <ChevronLeft size={16} />
                    <span>Prev</span>
                  </button>
                  <span className="mono-text" style={{ fontSize: '0.85rem', fontWeight: 700 }}>
                    {reviewIndex + 1} / {reviewQuestions.length}
                  </span>
                  <button
                    type="button"
                    className="brutal-btn"
                    onClick={() => setReviewIndex((i) => Math.min(reviewQuestions.length - 1, i + 1))}
                    disabled={reviewIndex >= reviewQuestions.length - 1}
                  >
                    <span>Next</span>
                    <ChevronRight size={16} />
                  </button>
                </div>
              </div>

              <QuestionCard
                key={`review-${activeReviewQ.id}`}
                question={activeReviewQ}
                questionNumber={reviewIndex + 1}
                totalQuestions={reviewQuestions.length}
                mode="study"
                forceRevealed={true}
                selectedLetters={selections[activeReviewQ.id] || []}
                shuffleOptions={prefs.shuffleOptions}
                shuffleSeed={initialExam.shuffleSeed}
                onOpenShortcuts={onOpenShortcuts}
              />
            </div>
          )}
        </div>
      </div>
    );
  }

  const currentQuestion = examQuestions[currentIndex];
  const isCurrentFlagged = flaggedSet.has(currentQuestion.id);

  const visibleNavItems = examQuestions
    .map((q, idx) => ({
      q,
      idx,
      answered: (selections[q.id]?.length || 0) > 0,
      flagged: flaggedSet.has(q.id),
    }))
    .filter((item) => {
      if (navFilter === 'unanswered') return !item.answered;
      if (navFilter === 'flagged') return item.flagged;
      return true;
    });

  const renderNavigatorPanel = (isSheet: boolean) => (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        <span className="section-eyebrow">QUESTION NAVIGATOR</span>
        {isSheet && (
          <button
            type="button"
            className="utility-btn"
            onClick={() => setMobileNavOpen(false)}
            aria-label="Close navigator"
          >
            <X size={16} />
          </button>
        )}
      </div>

      <div style={{ display: 'flex', gap: '0.35rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`utility-btn ${navFilter === 'all' ? 'active' : ''}`}
          onClick={() => setNavFilter('all')}
        >
          All ({examQuestions.length})
        </button>
        <button
          type="button"
          className={`utility-btn ${navFilter === 'unanswered' ? 'active' : ''}`}
          onClick={() => setNavFilter('unanswered')}
        >
          Unanswered ({unansweredCount})
        </button>
        <button
          type="button"
          className={`utility-btn ${navFilter === 'flagged' ? 'active' : ''}`}
          onClick={() => setNavFilter('flagged')}
        >
          Flagged ({flaggedIds.length})
        </button>
      </div>

      <div className="nav-grid">
        {visibleNavItems.map((item) => {
          const stateClass = item.flagged
            ? 'flagged'
            : item.answered
              ? 'answered'
              : 'unanswered';
          return (
            <button
              key={item.q.id}
              type="button"
              className={`nav-grid-btn ${stateClass} ${item.idx === currentIndex ? 'active' : ''}`}
              onClick={() => {
                setCurrentIndex(item.idx);
                if (isSheet) setMobileNavOpen(false);
              }}
              aria-label={`Jump to question ${item.idx + 1}${item.flagged ? ', flagged' : ''}${item.answered ? ', answered' : ', unanswered'}`}
            >
              {item.idx + 1}
            </button>
          );
        })}
      </div>

      {visibleNavItems.length === 0 && (
        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', textAlign: 'center', padding: '0.75rem 0' }}>
          No questions match this filter.
        </div>
      )}

      <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.75rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
        <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', display: 'flex', justifyContent: 'space-between' }}>
          <span>Answered: {answeredCount}/{examQuestions.length}</span>
          <span>Flagged: {flaggedIds.length}</span>
        </div>
        <button
          type="button"
          className="brutal-btn success"
          onClick={() => {
            if (isSheet) setMobileNavOpen(false);
            if (unansweredCount > 0) {
              setConfirmSubmitOpen(true);
            } else {
              submitExam(remainingSeconds);
            }
          }}
        >
          <CheckCircle2 size={16} />
          <span>Submit Mock Exam</span>
        </button>
      </div>
    </div>
  );

  return (
    <div className="mock-shell">
      {/* Sticky Exam Top Bar */}
      <div className="quiz-session-topbar">
        <div className="quiz-session-topbar-row">
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <button
              type="button"
              className="brutal-btn"
              onClick={handlePauseAndExit}
              aria-label="Pause and exit mock exam"
            >
              <Pause size={14} />
              <span>Pause</span>
            </button>

            <div
              className="mono-text"
              style={{
                display: 'inline-flex',
                alignItems: 'center',
                gap: '0.4rem',
                padding: '0.38rem 0.7rem',
                borderRadius: 'var(--radius-sm)',
                background: 'var(--bg-subtle)',
                border: `1px solid ${remainingSeconds < 900 ? timerColor : 'var(--border-subtle)'}`,
                color: timerColor,
                fontWeight: 700,
                fontSize: '0.92rem',
              }}
              aria-label="Exam time remaining"
            >
              <Clock size={15} />
              <span>{formatHMS(remainingSeconds)}</span>
            </div>
          </div>

          <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
            <UtilityControls
              prefs={prefs}
              onUpdatePrefs={onUpdatePrefs}
              onOpenShortcuts={onOpenShortcuts}
              compact
            />
            <button
              type="button"
              className="brutal-btn mock-nav-mobile-trigger"
              onClick={() => setMobileNavOpen(true)}
            >
              <Grid size={15} />
              <span>Navigator ({answeredCount}/{examQuestions.length})</span>
            </button>
          </div>
        </div>

        {/* Inline submission confirmation */}
        {confirmSubmitOpen && (
          <div
            style={{
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'space-between',
              flexWrap: 'wrap',
              gap: '0.6rem',
              background: 'var(--yellow-bg)',
              border: '1px solid var(--yellow)',
              borderRadius: 'var(--radius-sm)',
              padding: '0.65rem 0.85rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.88rem', fontWeight: 600 }}>
              <AlertTriangle size={16} color="var(--yellow)" />
              <span>
                You still have {unansweredCount} unanswered question{unansweredCount === 1 ? '' : 's'}. Submit anyway?
              </span>
            </div>
            <div style={{ display: 'flex', gap: '0.45rem' }}>
              <button
                type="button"
                className="brutal-btn ghost"
                onClick={() => setConfirmSubmitOpen(false)}
              >
                Keep Reviewing
              </button>
              <button
                type="button"
                className="brutal-btn primary"
                onClick={() => submitExam(remainingSeconds)}
              >
                Confirm Submit
              </button>
            </div>
          </div>
        )}
      </div>

      {/* Main Split: Question Area + Desktop/Tablet Side Rail */}
      <div className="mock-exam-layout">
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem', minWidth: 0 }}>
          <QuestionCard
            key={currentQuestion.id}
            question={currentQuestion}
            questionNumber={currentIndex + 1}
            totalQuestions={examQuestions.length}
            mode="mock"
            shuffleOptions={prefs.shuffleOptions}
            shuffleSeed={initialExam.shuffleSeed}
            isFlagged={isCurrentFlagged}
            onToggleFlag={() => toggleFlag(currentQuestion.id)}
            selectedLetters={selections[currentQuestion.id] || []}
            onSelectionChange={(letters) =>
              setSelections((prev) => ({ ...prev, [currentQuestion.id]: letters }))
            }
            struckLetters={strikes[currentQuestion.id] || []}
            onStrikeChange={(letters) =>
              setStrikes((prev) => ({ ...prev, [currentQuestion.id]: letters }))
            }
            onOpenShortcuts={onOpenShortcuts}
          />

          {/* Bottom Exam Navigation Controls */}
          <div
            className="surface-card"
            style={{
              padding: '0.85rem 1rem',
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '0.6rem',
            }}
          >
            <button
              type="button"
              className="brutal-btn"
              onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
              disabled={currentIndex === 0}
            >
              <ChevronLeft size={16} />
              <span>Previous</span>
            </button>

            <button
              type="button"
              className={`brutal-btn ${isCurrentFlagged ? 'flag-active' : 'ghost'}`}
              onClick={() => toggleFlag(currentQuestion.id)}
            >
              <Flag size={14} fill={isCurrentFlagged ? 'currentColor' : 'none'} />
              <span>{isCurrentFlagged ? 'Flagged' : 'Mark for Review'}</span>
            </button>

            {currentIndex < examQuestions.length - 1 ? (
              <button
                type="button"
                className="brutal-btn primary"
                onClick={() => setCurrentIndex((i) => Math.min(examQuestions.length - 1, i + 1))}
              >
                <span>Next</span>
                <ChevronRight size={16} />
              </button>
            ) : (
              <button
                type="button"
                className="brutal-btn success"
                onClick={() => {
                  if (unansweredCount > 0) {
                    setConfirmSubmitOpen(true);
                  } else {
                    submitExam(remainingSeconds);
                  }
                }}
              >
                <CheckCircle2 size={16} />
                <span>Submit Exam</span>
              </button>
            )}
          </div>
        </div>

        {/* Side Rail Navigator (>= 768px) */}
        <aside className="surface-card mock-nav-rail" aria-label="Mock Exam Question Navigator">
          {renderNavigatorPanel(false)}
        </aside>
      </div>

      {/* Mobile Slide-Up Navigator Bottom Sheet (< 768px) */}
      {mobileNavOpen && (
        <div
          className="mock-nav-sheet-backdrop"
          role="presentation"
          onClick={(e) => {
            if (e.target === e.currentTarget) setMobileNavOpen(false);
          }}
        >
          <div className="mock-nav-sheet" role="dialog" aria-modal="true" aria-label="Question Navigator">
            {renderNavigatorPanel(true)}
          </div>
        </div>
      )}
    </div>
  );
}
