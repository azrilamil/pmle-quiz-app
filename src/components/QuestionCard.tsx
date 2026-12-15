import { useEffect, useMemo, useState, memo } from 'react';
import { Bookmark, Check, ExternalLink, Eye, EyeOff, SkipForward, X as XIcon } from 'lucide-react';
import { parseCardHtml } from '../utils/parseCardHtml';
import { hashSeed, shuffleWithSeed } from '../utils/mockExam';
import { isOfficialSampleQuestion } from '../utils/questionMeta';

export interface Question {
  id: string;
  originalId: string;
  domain: string;
  type: string;
  source?: string;
  cardHTML: string;
  caseStudy?: string | null;
  topics?: string[];
  setNumber?: number | null;
  isOfficialSample?: boolean;
}

export interface QuestionCardProps {
  question: Question;
  questionNumber: number;
  totalQuestions: number;
  onNext?: (quality: number, wasSkipped: boolean, flagForReview?: boolean) => void;
  shuffleOptions?: boolean;
  shuffleSeed?: number;
  mode?: 'study' | 'mock';
  isBookmarked?: boolean;
  onToggleBookmark?: () => void;
  isFlagged?: boolean;
  onToggleFlag?: () => void;
  selectedLetters?: string[];
  onSelectionChange?: (selectedOriginalLetters: string[]) => void;
  struckLetters?: string[];
  onStrikeChange?: (struckOriginalLetters: string[]) => void;
  forceRevealed?: boolean;
  onOpenShortcuts?: () => void;
}

const OPTION_KEYS = ['A', 'B', 'C', 'D', 'E', 'F'];

const HtmlBlock = memo(({ html, className }: { html: string; className?: string }) => {
  return <div className={className} dangerouslySetInnerHTML={{ __html: html }} />;
});

const InlineHtml = memo(({ html }: { html: string }) => {
  return <span dangerouslySetInnerHTML={{ __html: html }} />;
});

export default function QuestionCard({
  question,
  questionNumber,
  totalQuestions,
  onNext,
  shuffleOptions = false,
  shuffleSeed = 1337,
  mode = 'study',
  isBookmarked,
  onToggleBookmark,
  isFlagged = false,
  onToggleFlag,
  selectedLetters: controlledSelected,
  onSelectionChange,
  struckLetters: controlledStruck,
  onStrikeChange,
  forceRevealed = false,
  onOpenShortcuts,
}: QuestionCardProps) {
  const parsed = useMemo(
    () => parseCardHtml(question.cardHTML, question.type),
    [question.cardHTML, question.type],
  );

  const [internalSelected, setInternalSelected] = useState<string[]>([]);
  const [internalStruck, setInternalStruck] = useState<string[]>([]);
  const [revealedState, setRevealedState] = useState<boolean>(Boolean(forceRevealed));

  const selectedLetters = controlledSelected ?? internalSelected;
  const struckLetters = controlledStruck ?? internalStruck;
  const isSolutionRevealed = Boolean(forceRevealed) || (mode === 'study' && revealedState);

  const displayedOptions = useMemo(() => {
    const ordered = shuffleOptions
      ? shuffleWithSeed(parsed.options, (shuffleSeed ^ hashSeed(question.id)) >>> 0)
      : parsed.options;

    return ordered.map((opt, idx) => ({
      displayLetter: OPTION_KEYS[idx] || opt.letter,
      originalLetter: opt.letter,
      html: opt.html,
      text: opt.text,
    }));
  }, [parsed.options, shuffleOptions, shuffleSeed, question.id]);

  const displayedCorrectAnswers = useMemo(() => {
    const correctSet = new Set(parsed.correctAnswers);
    return displayedOptions
      .filter((opt) => correctSet.has(opt.originalLetter))
      .map((opt) => opt.displayLetter)
      .sort();
  }, [displayedOptions, parsed.correctAnswers]);

  const updateSelected = (next: string[]) => {
    if (controlledSelected === undefined) {
      setInternalSelected(next);
    }
    onSelectionChange?.(next);
  };

  const updateStruck = (next: string[]) => {
    if (controlledStruck === undefined) {
      setInternalStruck(next);
    }
    onStrikeChange?.(next);
  };

  const clearStrike = (origLetter: string) => {
    if (struckLetters.includes(origLetter)) {
      updateStruck(struckLetters.filter((l) => l !== origLetter));
    }
  };

  const toggleStrike = (origLetter: string) => {
    if (struckLetters.includes(origLetter)) {
      updateStruck(struckLetters.filter((l) => l !== origLetter));
    } else {
      updateStruck([...struckLetters, origLetter]);
    }
  };

  const handleOptionSelect = (origLetter: string) => {
    if (forceRevealed) return;
    clearStrike(origLetter);

    if (!parsed.isMultiSelect) {
      updateSelected([origLetter]);
      if (mode === 'study') {
        setRevealedState(true);
      }
      return;
    }

    // Multi-select toggles selection without premature auto-reveal.
    if (mode === 'study' && isSolutionRevealed) {
      return;
    }
    const exists = selectedLetters.includes(origLetter);
    const next = exists
      ? selectedLetters.filter((l) => l !== origLetter)
      : [...selectedLetters, origLetter];
    updateSelected(next);
  };

  const handleSubmitMulti = () => {
    if (mode !== 'study' || selectedLetters.length === 0) return;
    setRevealedState(true);
  };

  useEffect(() => {
    if (!forceRevealed) {
      window.scrollTo(0, 0);
    }
  }, [question.id, forceRevealed]);

  const activeBookmarkState = isBookmarked ?? isFlagged;
  const handleToggleBookmarkAction = onToggleBookmark ?? onToggleFlag;

  // Keyboard shortcuts
  useEffect(() => {
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.ctrlKey || event.metaKey || event.altKey) return;

      const active = document.activeElement as HTMLElement | null;
      const isTextEntry =
        active &&
        (active.tagName === 'TEXTAREA' ||
          active.tagName === 'SELECT' ||
          active.isContentEditable ||
          (active.tagName === 'INPUT' &&
            !['radio', 'checkbox', 'button'].includes((active as HTMLInputElement).type)));
      if (isTextEntry) return;

      if (event.key === '?') {
        event.preventDefault();
        onOpenShortcuts?.();
        return;
      }

      const key = event.key.toLowerCase();

      if (key === 'f' && !event.shiftKey && handleToggleBookmarkAction) {
        event.preventDefault();
        handleToggleBookmarkAction();
        return;
      }

      if (key === 's' && !event.shiftKey && mode === 'study' && onNext) {
        event.preventDefault();
        onNext(0, true);
        return;
      }

      // Recall grading (Study mode, after reveal)
      if (mode === 'study' && isSolutionRevealed && onNext) {
        if (key === '1') {
          event.preventDefault();
          onNext(1, false);
          return;
        }
        if (key === '2') {
          event.preventDefault();
          onNext(2, false);
          return;
        }
        if (key === '3') {
          event.preventDefault();
          onNext(4, false);
          return;
        }
        if (key === '4') {
          event.preventDefault();
          onNext(5, false);
          return;
        }
      }

      // Option selection A-F or Shift+A-F strike-through
      const optIdx = OPTION_KEYS.findIndex((k) => k.toLowerCase() === key);
      if (optIdx !== -1 && optIdx < displayedOptions.length) {
        event.preventDefault();
        const targetOpt = displayedOptions[optIdx];
        if (event.shiftKey) {
          toggleStrike(targetOpt.originalLetter);
        } else {
          handleOptionSelect(targetOpt.originalLetter);
        }
        return;
      }

      // Enter / Space submit or reveal in Study mode
      const isInteractiveElement =
        active && (active.tagName === 'BUTTON' || active.tagName === 'A' || active.tagName === 'INPUT');

      if (mode === 'study' && event.key === 'Enter' && !isInteractiveElement) {
        event.preventDefault();
        if (parsed.isMultiSelect && !isSolutionRevealed) {
          if (selectedLetters.length > 0) setRevealedState(true);
        } else {
          setRevealedState((prev) => !prev);
        }
        return;
      }

      if (mode === 'study' && event.key === ' ' && !isInteractiveElement) {
        event.preventDefault();
        if (parsed.isMultiSelect && !isSolutionRevealed && selectedLetters.length > 0) {
          setRevealedState(true);
        } else {
          setRevealedState((prev) => !prev);
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  });

  const correctSet = new Set(parsed.correctAnswers);
  const selectedSet = new Set(selectedLetters);
  const struckSet = new Set(struckLetters);
  const expectedCount = parsed.correctAnswers.length || 1;
  const officialSample = isOfficialSampleQuestion(question);
  const sectionLabel = question.domain.split(':')[0];

  const isExactCorrect =
    parsed.correctAnswers.length > 0 &&
    selectedLetters.length === parsed.correctAnswers.length &&
    parsed.correctAnswers.every((ans) => selectedSet.has(ans));

  return (
    <div className="surface-card question-card-shell exam-card">
      {/* Header metadata bar */}
      <div className="question-card-header">
        <div className="question-meta-left">
          <span className="question-counter">
            QUESTION {questionNumber} OF {totalQuestions}
          </span>
          <span className="badge" style={{ color: 'var(--text-muted)' }}>
            {sectionLabel}
          </span>
          {officialSample && (
            <span
              className="badge"
              style={{
                background: 'var(--yellow-bg)',
                color: 'var(--yellow)',
                borderColor: 'var(--yellow)',
              }}
            >
              Official Sample
            </span>
          )}
          {question.topics && question.topics.length > 0 && (
            <span
              className="badge mobile-hide"
              style={{
                background: 'var(--green-bg)',
                color: 'var(--green)',
                borderColor: 'var(--green-border)',
              }}
            >
              Topics: {question.topics.join(', ')}
            </span>
          )}
          {question.source && (
            <a
              href={question.source}
              target="_blank"
              rel="noopener noreferrer"
              className="badge"
              style={{
                color: 'var(--blue)',
                background: 'var(--blue-bg)',
                borderColor: 'transparent',
                textDecoration: 'none',
              }}
            >
              <ExternalLink size={12} />
              <span>Source</span>
            </a>
          )}
        </div>

        <div className="question-meta-right">
          <span
            className="badge"
            style={{
              background: parsed.isMultiSelect ? 'var(--purple-bg)' : 'var(--blue-bg)',
              color: parsed.isMultiSelect ? 'var(--purple)' : 'var(--blue)',
              borderColor: 'transparent',
            }}
          >
            {question.type}
          </span>
          {handleToggleBookmarkAction && (
            <button
              type="button"
              className={`brutal-btn ${activeBookmarkState ? 'flag-active' : 'ghost'}`}
              onClick={handleToggleBookmarkAction}
              aria-pressed={activeBookmarkState}
              aria-label={activeBookmarkState ? 'Remove bookmark' : 'Bookmark question'}
              title="Bookmark question without affecting SM-2 grade (F)"
              style={{ padding: '0.35rem 0.65rem', fontSize: '0.8rem' }}
            >
              <Bookmark size={14} fill={activeBookmarkState ? 'currentColor' : 'none'} />
              <span>{activeBookmarkState ? 'Bookmarked' : 'Bookmark'}</span>
              <kbd className="key-hint">F</kbd>
            </button>
          )}
        </div>
      </div>

      {/* Question Stem */}
      <HtmlBlock html={parsed.stemHtml} className="reading-prose question-stem" />

      {/* Options */}
      <div className="options-container" role={parsed.isMultiSelect ? 'group' : 'radiogroup'} aria-label="Answer choices">
        {displayedOptions.map((opt) => {
          const isSelected = selectedSet.has(opt.originalLetter);
          const isCorrect = correctSet.has(opt.originalLetter);
          const isStruck = struckSet.has(opt.originalLetter);

          let stateClass = '';
          if (isSolutionRevealed) {
            if (isSelected && isCorrect) stateClass = 'option-correct';
            else if (isSelected && !isCorrect) stateClass = 'option-wrong';
            else if (!isSelected && isCorrect) stateClass = 'option-missed-correct';
          } else if (isSelected) {
            stateClass = 'option-selected';
          }

          return (
            <label
              key={opt.originalLetter}
              className={`option-label ${stateClass} ${isStruck ? 'struck-through' : ''}`}
              onContextMenu={(e) => {
                e.preventDefault();
                toggleStrike(opt.originalLetter);
              }}
            >
              <input
                type={parsed.isMultiSelect ? 'checkbox' : 'radio'}
                name={`q-${question.id}`}
                value={opt.originalLetter}
                checked={isSelected}
                onChange={() => handleOptionSelect(opt.originalLetter)}
                disabled={forceRevealed || (mode === 'study' && parsed.isMultiSelect && isSolutionRevealed)}
              />
              <span className="option-letter-pill" aria-hidden="true">
                {opt.displayLetter}
              </span>
              <span className="option-body reading-prose">
                <InlineHtml html={opt.html} />
              </span>
              <span className="option-trailing">
                {isSolutionRevealed && isCorrect && (
                  <Check size={16} color="var(--green)" aria-label="Correct option" />
                )}
                {isSolutionRevealed && isSelected && !isCorrect && (
                  <XIcon size={16} color="var(--red)" aria-label="Incorrect selection" />
                )}
                {!forceRevealed && (
                  <button
                    type="button"
                    className="strike-toggle-btn"
                    onClick={(e) => {
                      e.preventDefault();
                      e.stopPropagation();
                      toggleStrike(opt.originalLetter);
                    }}
                    aria-pressed={isStruck}
                    aria-label={`Strike through option ${opt.displayLetter}`}
                    title={`Eliminate option ${opt.displayLetter} (Shift+${opt.displayLetter} or right-click)`}
                  >
                    ✕
                  </button>
                )}
                <kbd className="key-hint" aria-hidden="true">
                  {opt.displayLetter}
                </kbd>
              </span>
            </label>
          );
        })}
      </div>

      {/* Multi-select Submit and Study Controls */}
      {mode === 'study' && !forceRevealed && (
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.65rem', alignItems: 'center' }}>
            {parsed.isMultiSelect && !isSolutionRevealed && (
              <button
                type="button"
                className="brutal-btn primary"
                onClick={handleSubmitMulti}
                disabled={selectedLetters.length === 0}
              >
                <Check size={16} />
                <span>
                  Submit Selection ({selectedLetters.length}/{expectedCount})
                </span>
              </button>
            )}

            <button
              type="button"
              className="brutal-btn solution-summary"
              onClick={() => setRevealedState((prev) => !prev)}
            >
              {isSolutionRevealed ? <EyeOff size={16} /> : <Eye size={16} />}
              <span>{isSolutionRevealed ? 'Hide Solution' : 'Show Solution'}</span>
            </button>
          </div>

          {onNext && (
            <button
              type="button"
              className="brutal-btn ghost"
              onClick={() => onNext(0, true)}
              title="Skip question (S)"
            >
              <SkipForward size={15} />
              <span>Skip</span>
              <kbd className="key-hint">S</kbd>
            </button>
          )}
        </div>
      )}

      {/* Solution Panel */}
      {isSolutionRevealed && (
        <div className="solution-panel">
          <div className="answer-badge-box">
            <div>
              <span style={{ fontWeight: 700, color: 'var(--green)', fontSize: '0.9rem' }}>
                Correct Answer:{' '}
              </span>
              <strong style={{ color: 'var(--green)', fontSize: '1rem' }}>
                {displayedCorrectAnswers.join(', ')}
              </strong>
            </div>
            {selectedLetters.length > 0 && (
              <span
                className="badge"
                style={{
                  background: isExactCorrect ? 'var(--green-bg)' : 'var(--red-bg)',
                  color: isExactCorrect ? 'var(--green)' : 'var(--red)',
                  borderColor: isExactCorrect ? 'var(--green)' : 'var(--red)',
                }}
              >
                {isExactCorrect ? 'Correct' : 'Incorrect'}
              </span>
            )}
          </div>

          <div className="reading-prose">
            <HtmlBlock html={parsed.explanationHtml} />
          </div>

          {parsed.referenceUrl && (
            <div>
              <a
                href={parsed.referenceUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="brutal-btn ghost"
                style={{ fontSize: '0.82rem', padding: '0.4rem 0.75rem' }}
              >
                <ExternalLink size={14} />
                <span>Official Documentation Reference</span>
              </a>
            </div>
          )}
        </div>
      )}

      {/* Recall Grading Dock (Study Mode) */}
      {mode === 'study' && isSolutionRevealed && !forceRevealed && onNext && (
        <div className="recall-dock">
          <h3 style={{ margin: '0 0 0.75rem 0', textAlign: 'center', fontSize: '1rem' }}>
            Grade Your Recall
          </h3>
          <div className="actions-row">
            <button type="button" className="brutal-btn danger" onClick={() => onNext(1, false)}>
              <span>Again (1)</span>
              <kbd className="key-hint">1</kbd>
            </button>
            <button type="button" className="brutal-btn warning" onClick={() => onNext(2, false)}>
              <span>Hard (2)</span>
              <kbd className="key-hint">2</kbd>
            </button>
            <button type="button" className="brutal-btn primary" onClick={() => onNext(4, false)}>
              <span>Good (4)</span>
              <kbd className="key-hint">3</kbd>
            </button>
            <button type="button" className="brutal-btn success" onClick={() => onNext(5, false)}>
              <span>Easy (5)</span>
              <kbd className="key-hint">4</kbd>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
