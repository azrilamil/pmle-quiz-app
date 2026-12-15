import { useState, useEffect } from 'react';
import servicesRaw from '../data/services.json';
import { calculateSM2 } from '../utils/spacedRepetition';
import { buildFlashcardPool, countDueFlashcards, pickHint } from '../utils/flashcards';
import type { ReviewData } from '../utils/spacedRepetition';
import { RefreshCw, CheckCircle, Filter, ArrowRight, ArrowLeft, BookOpen, AlertTriangle } from 'lucide-react';

interface Service {
  id: string;
  name: string;
  category: string;
  architecturalCategory: string;
  description: string;
}

interface Command {
  description: string;
  command: string;
}

interface Scenario {
  scenario: string;
  solution: string;
}

interface ServiceDetail {
  keyPoints: string[];
  scenarios: Scenario[];
  commands: Command[];
}

interface FlashcardsViewProps {
  progress: Record<string, ReviewData>;
  onUpdateProgress: (newProgress: Record<string, ReviewData>) => void;
}

type StudyMode = 'service-to-details' | 'details-to-service' | 'mixed';

const services = servicesRaw as Service[];
const categories = ['all', ...Array.from(new Set(services.map((s) => s.category)))];

export default function FlashcardsView({ progress, onUpdateProgress }: FlashcardsViewProps) {
  const [selectedCategory, setSelectedCategory] = useState<string>('all');
  const [dueOnly, setDueOnly] = useState<boolean>(true);
  const [studyMode, setStudyMode] = useState<StudyMode>('details-to-service');
  const [showMobileFilters, setShowMobileFilters] = useState<boolean>(false);

  const [now, setNow] = useState<number>(() => Date.now());
  const [cardPool, setCardPool] = useState<Service[]>(() =>
    buildFlashcardPool(services, 'all', true, progress, Date.now()),
  );
  const [poolVersion, setPoolVersion] = useState<number>(0);
  const [currentIndex, setCurrentIndex] = useState<number>(0);
  const [isFlipped, setIsFlipped] = useState<boolean>(false);

  const [loaded, setLoaded] = useState<{
    key: string;
    detail: ServiceDetail | null;
    error: boolean;
  } | null>(null);

  const [hintType, setHintType] = useState<'description' | 'keypoint' | 'scenario'>('description');
  const [hintContent, setHintContent] = useState<string>('');
  const [reviewedInSession, setReviewedInSession] = useState<number>(0);

  const regenerate = (
    next: { category?: string; dueOnly?: boolean; progress?: Record<string, ReviewData> } = {},
  ) => {
    const t = Date.now();
    setNow(t);
    setCardPool(
      buildFlashcardPool(
        services,
        next.category ?? selectedCategory,
        next.dueOnly ?? dueOnly,
        next.progress ?? progress,
        t,
      ),
    );
    setCurrentIndex(0);
    setIsFlipped(false);
    setPoolVersion((v) => v + 1);
  };

  const changeCategory = (category: string) => {
    setSelectedCategory(category);
    regenerate({ category });
  };

  const changeDueOnly = (value: boolean) => {
    setDueOnly(value);
    regenerate({ dueOnly: value });
  };

  const changeStudyMode = (mode: StudyMode) => {
    setStudyMode(mode);
    setIsFlipped(false);
  };

  const activeCard = cardPool[currentIndex];
  const detailKey = activeCard ? `${activeCard.id}|${currentIndex}|${studyMode}|${poolVersion}` : '';

  useEffect(() => {
    if (!activeCard) return;
    let cancelled = false;

    fetch(`/data/details/${activeCard.id}.json`)
      .then((res) => {
        if (!res.ok) throw new Error('Details not found');
        return res.json();
      })
      .then((data: ServiceDetail) => {
        if (cancelled) return;
        setLoaded({ key: detailKey, detail: data, error: false });
        const hint = pickHint(activeCard, data);
        setHintType(hint.type);
        setHintContent(hint.content);
      })
      .catch((err) => {
        if (cancelled) return;
        console.error('Failed to load details for card ' + activeCard.id, err);
        setLoaded({ key: detailKey, detail: null, error: true });
        setHintType('description');
        setHintContent(activeCard.description);
      });
    return () => {
      cancelled = true;
    };
  }, [activeCard, detailKey]);

  const isCurrent = Boolean(activeCard) && loaded?.key === detailKey;
  const detail = isCurrent ? loaded!.detail : null;
  const fetchError = isCurrent && loaded!.error;
  const loadingDetail = Boolean(activeCard) && !isCurrent;

  const handleRate = (quality: number) => {
    if (!activeCard) return;

    const key = `fc_${activeCard.id}`;
    const cardProgress = progress[key] || {
      repetition: 0,
      interval: 0,
      easiness: 2.5,
      nextReviewDate: new Date().toISOString(),
    };

    const nextSM2 = calculateSM2(
      quality,
      cardProgress.repetition,
      cardProgress.interval,
      cardProgress.easiness,
    );

    const updatedProgress = {
      ...progress,
      [key]: nextSM2,
    };

    onUpdateProgress(updatedProgress);
    setReviewedInSession((prev) => prev + 1);
    regenerate({ progress: updatedProgress });
  };

  const handleSkip = () => {
    if (currentIndex < cardPool.length - 1) {
      setCurrentIndex((prev) => prev + 1);
      setIsFlipped(false);
    }
  };

  const handlePrev = () => {
    if (currentIndex > 0) {
      setCurrentIndex((prev) => prev - 1);
      setIsFlipped(false);
    }
  };

  const totalDueCount = countDueFlashcards(services, progress, now);

  const totalMasteredCount = Object.keys(progress).filter((key) => {
    if (!key.startsWith('fc_')) return false;
    return progress[key].repetition >= 4;
  }).length;

  if (cardPool.length === 0 || currentIndex >= cardPool.length) {
    return (
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: '380px', textAlign: 'center', width: '100%' }}>
        <div className="surface-card" style={{ maxWidth: '580px', padding: '2.25rem', borderLeft: '4px solid var(--green)' }}>
          <CheckCircle size={56} style={{ color: 'var(--green)', marginBottom: '1rem' }} />
          <h2 style={{ fontSize: '1.6rem', margin: '0 0 0.75rem 0' }}>Queue Cleared!</h2>
          <p style={{ fontSize: '0.95rem', color: 'var(--text-muted)', lineHeight: 1.6, marginBottom: '1.5rem' }}>
            {dueOnly
              ? `You have reviewed all due flashcards in this category. Awesome job! (${reviewedInSession} reviewed in this session)`
              : 'You have gone through all flashcards in this pool.'}
          </p>
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '0.75rem', marginBottom: '1.5rem' }}>
            <div style={{ background: 'var(--bg-subtle)', padding: '0.9rem', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)' }}>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--blue)' }}>{totalMasteredCount}</div>
              <div className="section-eyebrow" style={{ marginTop: '4px' }}>Mastered Services</div>
            </div>
            <div style={{ background: 'var(--bg-subtle)', padding: '0.9rem', border: '1px solid var(--border-subtle)', borderRadius: 'var(--radius-sm)' }}>
              <div style={{ fontSize: '1.4rem', fontWeight: 800, color: 'var(--yellow)' }}>{totalDueCount}</div>
              <div className="section-eyebrow" style={{ marginTop: '4px' }}>Remaining Due</div>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.65rem', justifyContent: 'center', flexWrap: 'wrap' }}>
            {dueOnly && totalDueCount > 0 && (
              <button
                type="button"
                className="brutal-btn primary"
                onClick={() => changeCategory('all')}
              >
                Study Other Categories
              </button>
            )}
            <button
              type="button"
              className="brutal-btn"
              onClick={() => changeDueOnly(false)}
            >
              Study All Offerings (No SRS Filter)
            </button>
          </div>
        </div>
      </div>
    );
  }

  const renderHintBadge = () => {
    switch (hintType) {
      case 'scenario':
        return (
          <span className="badge" style={{ background: 'var(--green-bg)', color: 'var(--green)', borderColor: 'var(--green-border)' }}>
            Active Recall: Use-Case Scenario
          </span>
        );
      case 'keypoint':
        return (
          <span className="badge" style={{ background: 'var(--purple-bg)', color: 'var(--purple)', borderColor: 'var(--purple)' }}>
            Active Recall: Key Concept
          </span>
        );
      default:
        return (
          <span className="badge" style={{ background: 'var(--blue-bg)', color: 'var(--blue)', borderColor: 'var(--blue)' }}>
            Active Recall: Core Description
          </span>
        );
    }
  };

  const currentSMData = progress[`fc_${activeCard.id}`];

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.15rem', width: '100%' }}>
      <button
        type="button"
        className="brutal-btn mobile-filter-toggle"
        onClick={() => setShowMobileFilters((v) => !v)}
      >
        Filters & Mode
      </button>

      {/* Configuration Header */}
      <div
        className={`surface-card flashcard-config-grid ${showMobileFilters ? 'mobile-expanded' : 'mobile-collapsed'}`}
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(210px, 1fr))',
          gap: '0.85rem',
          padding: '1rem',
        }}
      >
        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label className="section-eyebrow" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <Filter size={12} /> Category
          </label>
          <select
            className="app-select"
            value={selectedCategory}
            onChange={(e) => changeCategory(e.target.value)}
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'all' ? 'All Categories' : cat}
              </option>
            ))}
          </select>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
          <label className="section-eyebrow" style={{ display: 'flex', alignItems: 'center', gap: '4px' }}>
            <BookOpen size={12} /> Testing Direction
          </label>
          <select
            className="app-select"
            value={studyMode}
            onChange={(e) => changeStudyMode(e.target.value as StudyMode)}
          >
            <option value="details-to-service">Active Recall: Clue to Service Name</option>
            <option value="service-to-details">Standard: Service Name to Details</option>
            <option value="mixed">Mixed Direction Mode</option>
          </select>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', paddingTop: '0.6rem' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', fontSize: '0.88rem', fontWeight: 600 }}>
            <input
              type="checkbox"
              checked={dueOnly}
              onChange={(e) => changeDueOnly(e.target.checked)}
              style={{ width: '16px', height: '16px', accentColor: 'var(--blue)', cursor: 'pointer' }}
            />
            Due Cards Only (SRS)
          </label>
        </div>
      </div>

      {/* Queue Status and Session Progress */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem', fontSize: '0.84rem', color: 'var(--text-muted)' }}>
        <div>
          Queue: <span style={{ fontWeight: 700, color: 'var(--blue)' }}>{currentIndex + 1}</span> of{' '}
          <span style={{ fontWeight: 700, color: 'var(--text-color)' }}>{cardPool.length}</span> cards in pool
        </div>
        <div style={{ display: 'flex', gap: '0.85rem' }}>
          <span>Session Reviewed: <strong style={{ color: 'var(--green)' }}>{reviewedInSession}</strong></span>
          <span>Overall Mastered: <strong style={{ color: 'var(--purple)' }}>{totalMasteredCount}/{services.length}</strong></span>
        </div>
      </div>

      {/* Progress Bar */}
      <div style={{ width: '100%', height: '6px', background: 'var(--bg-subtle)', borderRadius: '999px', overflow: 'hidden' }}>
        <div style={{ width: `${(currentIndex / cardPool.length) * 100}%`, height: '100%', background: 'var(--blue)', transition: 'width 0.25s ease' }} />
      </div>

      {/* 3D Flashcard Container */}
      <div className="flashcard-perspective">
        <div
          className={`flashcard-inner ${isFlipped ? 'flipped' : ''}`}
          onClick={() => setIsFlipped(!isFlipped)}
        >
          {/* FRONT FACE */}
          <div className="flashcard-front">
            <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1.1rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.55rem' }}>
              <span className="badge" style={{ color: 'var(--text-muted)' }}>
                {activeCard.category}
              </span>
              <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
                {currentSMData && currentSMData.repetition > 0 && (
                  <span className="badge" style={{ color: 'var(--yellow)', borderColor: 'var(--yellow)', background: 'var(--yellow-bg)' }}>
                    SRS Box {Math.min(5, currentSMData.repetition)}
                  </span>
                )}
                <span className="section-eyebrow">FRONT</span>
              </div>
            </div>

            {studyMode === 'service-to-details' ? (
              <div style={{ margin: 'auto 0', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <h3 style={{ fontSize: '1.5rem', margin: 0, color: 'var(--blue)' }}>{activeCard.name}</h3>
                <div style={{ fontSize: '0.88rem', color: 'var(--purple)', fontWeight: 600 }}>{activeCard.architecturalCategory}</div>
                <p style={{ margin: '0.4rem 0 0 0', fontSize: '0.9rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                  Recall the GCP exam points, use-cases, and CLI commands...
                </p>
              </div>
            ) : (
              <div style={{ margin: 'auto 0', display: 'flex', flexDirection: 'column', gap: '0.85rem', width: '100%' }}>
                <div>{renderHintBadge()}</div>
                {loadingDetail ? (
                  <div style={{ fontSize: '0.88rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    <RefreshCw className="animate-spin" size={14} /> Loading active recall clue...
                  </div>
                ) : (
                  <p className="reading-prose" style={{ margin: 0, fontWeight: 500, borderLeft: '4px solid var(--blue)', paddingLeft: '0.85rem' }}>
                    "{hintContent}"
                  </p>
                )}
                <p style={{ margin: 0, fontSize: '0.82rem', color: 'var(--text-muted)', fontStyle: 'italic' }}>
                  Name the corresponding GCP service...
                </p>
              </div>
            )}

            <div style={{ width: '100%', textAlign: 'center', fontSize: '0.78rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.6rem', marginTop: '1rem' }}>
              Click card to Flip and reveal details
            </div>
          </div>

          {/* BACK FACE */}
          <div
            className="flashcard-back"
            onClick={(e) => {
              const target = e.target as HTMLElement;
              if (target.closest('.rate-btn-container') || target.tagName === 'BUTTON' || target.tagName === 'A' || target.closest('pre')) {
                e.stopPropagation();
              }
            }}
          >
            <div style={{ display: 'flex', width: '100%', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.85rem', borderBottom: '1px solid var(--border-subtle)', paddingBottom: '0.5rem' }}>
              <span style={{ fontSize: '0.78rem', fontWeight: 700, color: 'var(--blue)' }}>{activeCard.architecturalCategory}</span>
              <span className="section-eyebrow">BACK</span>
            </div>

            <div style={{ flex: 1, width: '100%', display: 'flex', flexDirection: 'column', gap: '0.85rem', overflowY: 'auto', paddingRight: '4px' }}>
              <div>
                <h3 style={{ fontSize: '1.3rem', margin: '0 0 0.25rem 0' }}>{activeCard.name}</h3>
                <p style={{ margin: 0, fontSize: '0.88rem', color: 'var(--text-muted)', lineHeight: 1.55 }}>{activeCard.description}</p>
              </div>

              {loadingDetail ? (
                <div style={{ padding: '1rem 0', color: 'var(--text-muted)', fontSize: '0.86rem' }}>Loading card details...</div>
              ) : fetchError || !detail ? (
                <div style={{ background: 'var(--red-bg)', padding: '0.7rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--red)', display: 'flex', alignItems: 'center', gap: '0.5rem', fontSize: '0.82rem' }}>
                  <AlertTriangle size={16} color="var(--red)" />
                  <span>Key Points and Scenarios details are unavailable for this service.</span>
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
                  {detail.keyPoints && detail.keyPoints.length > 0 && (
                    <div>
                      <h4 style={{ fontSize: '0.84rem', margin: '0 0 0.35rem 0', color: 'var(--blue)' }}>Key Exam Points</h4>
                      <ul style={{ paddingLeft: '1.15rem', margin: 0, fontSize: '0.8rem', display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                        {detail.keyPoints.slice(0, 5).map((pt, idx) => (
                          <li key={idx}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {detail.scenarios && detail.scenarios.length > 0 && (
                    <div>
                      <h4 style={{ fontSize: '0.84rem', margin: '0 0 0.35rem 0', color: 'var(--green)' }}>Use-Case Scenarios</h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                        {detail.scenarios.map((sc, idx) => (
                          <div key={idx} style={{ fontSize: '0.78rem', background: 'var(--bg-elevated)', padding: '0.45rem 0.65rem', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)' }}>
                            <div style={{ fontWeight: 700, marginBottom: '2px' }}>Scenario: {sc.scenario}</div>
                            <div style={{ color: 'var(--green)' }}>Solution: {sc.solution}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {detail.commands && detail.commands.length > 0 && (
                    <div>
                      <h4 style={{ fontSize: '0.84rem', margin: '0 0 0.35rem 0', color: 'var(--purple)' }}>CLI Commands</h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                        {detail.commands.slice(0, 1).map((cmd, idx) => (
                          <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '2px' }}>
                            <div style={{ fontSize: '0.76rem', fontWeight: 700 }}>{cmd.description}</div>
                            <pre style={{ margin: 0, padding: '0.45rem 0.65rem', background: 'var(--code-bg)', borderRadius: 'var(--radius-sm)', border: '1px solid var(--border-subtle)', overflowX: 'auto', fontSize: '0.72rem', color: 'var(--code-text)' }}>
                              <code>{cmd.command}</code>
                            </pre>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}
            </div>

            <div style={{ width: '100%', textAlign: 'center', fontSize: '0.76rem', color: 'var(--text-muted)', borderTop: '1px solid var(--border-subtle)', paddingTop: '0.5rem', marginTop: '0.55rem' }}>
              Click to flip back
            </div>
          </div>
        </div>
      </div>

      {/* Interactive Controls Bar */}
      <div className="flashcard-controls-dock" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', width: '100%', maxWidth: '680px', margin: '0 auto' }}>
        {isFlipped ? (
          <div className="rate-btn-container" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: '0.55rem', width: '100%' }}>
            <button
              type="button"
              className="brutal-btn"
              onClick={() => handleRate(1)}
              style={{
                background: 'var(--red-bg)',
                borderColor: 'var(--red)',
                color: 'var(--red)',
                flexDirection: 'column',
                gap: '2px',
              }}
            >
              <span>Forgot</span>
              <span style={{ fontSize: '0.68rem', fontWeight: 500 }}>Review tomorrow</span>
            </button>
            <button
              type="button"
              className="brutal-btn"
              onClick={() => handleRate(4)}
              style={{
                background: 'var(--yellow-bg)',
                borderColor: 'var(--yellow)',
                color: 'var(--yellow)',
                flexDirection: 'column',
                gap: '2px',
              }}
            >
              <span>Got It</span>
              <span style={{ fontSize: '0.68rem', fontWeight: 500 }}>Review in a few days</span>
            </button>
            <button
              type="button"
              className="brutal-btn"
              onClick={() => handleRate(5)}
              style={{
                background: 'var(--green-bg)',
                borderColor: 'var(--green)',
                color: 'var(--green)',
                flexDirection: 'column',
                gap: '2px',
              }}
            >
              <span>Easy</span>
              <span style={{ fontSize: '0.68rem', fontWeight: 500 }}>Long interval</span>
            </button>
          </div>
        ) : (
          <button
            type="button"
            onClick={() => setIsFlipped(true)}
            className="brutal-btn primary"
            style={{ width: '100%' }}
          >
            Flip Card (Space / Click)
          </button>
        )}

        <div style={{ display: 'flex', justifyContent: 'space-between', width: '100%', gap: '0.75rem' }}>
          <button
            type="button"
            onClick={handlePrev}
            disabled={currentIndex === 0}
            className="brutal-btn"
            style={{ flex: 1 }}
          >
            <ArrowLeft size={14} aria-hidden="true" /> Back
          </button>

          <button
            type="button"
            onClick={handleSkip}
            disabled={currentIndex === cardPool.length - 1}
            className="brutal-btn"
            style={{ flex: 1 }}
          >
            Skip <ArrowRight size={14} aria-hidden="true" />
          </button>
        </div>
      </div>

      <div style={{ textAlign: 'center', fontSize: '0.76rem', color: 'var(--text-muted)' }}>
        Tip: Click directly on the card to flip it at any time.
      </div>
    </div>
  );
}
