import { useEffect, useState } from 'react';
import {
  Award,
  BarChart2,
  Bookmark,
  BrainCircuit,
  Calendar,
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  ExternalLink,
  Play,
  Sliders,
  Sparkles,
  Target,
  Trash2,
  TrendingUp,
  X,
  Zap,
} from 'lucide-react';
import type { Question } from './QuestionCard';
import { parseCardHtml } from '../utils/parseCardHtml';
import type { ReviewData } from '../utils/spacedRepetition';
import type { PersistedActiveSession } from '../utils/activeSession';
import {
  BLUEPRINT_SECTIONS,
  OFFICIAL_EXAM_GUIDE_PDF_URL,
} from '../utils/questionMeta';
import {
  PASS_READINESS_THRESHOLD,
  formatHMS,
  type MockHistoryEntry,
  type MockSelectionStrategy,
  type PersistedMockExam,
} from '../utils/mockExam';

export const WELCOME_DISMISSED_KEY = 'gcp_pmle_welcome_dismissed';

interface DashboardViewProps {
  questions: Question[];
  progress: Record<string, ReviewData>;
  selectedSections: string[];
  onToggleSection: (id: string) => void;
  onSelectAllSections: () => void;
  onClearAllSections: () => void;
  savedSession: PersistedActiveSession | null;
  onResumeSession: (saved: PersistedActiveSession) => void;
  onDiscardSession: () => void;
  savedMockExam: PersistedMockExam | null;
  onResumeMockExam: () => void;
  onDiscardMockExam: () => void;
  onStartMockExam: (questionCount: 50 | 60, strategy: MockSelectionStrategy) => void;
  mockHistory: MockHistoryEntry[];
  onStartSession: (mins: number, maxNew: number, maxReview: number, sessionType: 'deep' | 'commute') => void;
  onStartCustomIds: (questionIds: string[], durationSeconds?: number) => void;
  onDrillSection: (sectionId: string) => void;
  examDate: string | null;
  onUpdateExamDate: (nextDate: string | null) => void;
  onRemoveBookmark: (id: string) => void;
  onOpenAbout?: () => void;
}

function formatExamCountdown(
  examDate: string,
  nowMs: number,
): { formattedDate: string; countdownLabel: string; urgent: boolean } {
  const parts = examDate.split('-').map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n))) {
    return { formattedDate: examDate, countdownLabel: 'Exam Date', urgent: false };
  }
  const [year, month, day] = parts;
  const targetUtc = Date.UTC(year, month - 1, day);
  const now = new Date(nowMs);
  const todayUtc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const diffDays = Math.round((targetUtc - todayUtc) / 86_400_000);

  const formattedDate = new Date(targetUtc).toLocaleDateString(undefined, {
    month: 'short',
    day: 'numeric',
    year: 'numeric',
    timeZone: 'UTC',
  });

  if (diffDays > 0) {
    return { formattedDate, countdownLabel: `${diffDays}d left`, urgent: diffDays <= 14 };
  }
  if (diffDays === 0) {
    return { formattedDate, countdownLabel: 'Exam Day', urgent: true };
  }
  return { formattedDate, countdownLabel: 'Exam Date Passed', urgent: false };
}

export default function DashboardView({
  questions,
  progress,
  selectedSections,
  onToggleSection,
  onSelectAllSections,
  onClearAllSections,
  savedSession,
  onResumeSession,
  onDiscardSession,
  savedMockExam,
  onResumeMockExam,
  onDiscardMockExam,
  onStartMockExam,
  mockHistory,
  onStartSession,
  onStartCustomIds,
  onDrillSection,
  examDate,
  onUpdateExamDate,
  onRemoveBookmark,
  onOpenAbout,
}: DashboardViewProps) {
  const [nowMs, setNowMs] = useState(() => Date.now());
  const [mockStrategy, setMockStrategy] = useState<MockSelectionStrategy>('unseen_weak');

  const [editingExamDate, setEditingExamDate] = useState(false);
  const [draftExamDate, setDraftExamDate] = useState(examDate || '');
  const [welcomeDismissed, setWelcomeDismissed] = useState(() => {
    try {
      return localStorage.getItem(WELCOME_DISMISSED_KEY) === 'true';
    } catch {
      return false;
    }
  });

  const [showCustomBuilder, setShowCustomBuilder] = useState(false);
  const [showAnalyticsDetails, setShowAnalyticsDetails] = useState(false);
  const [showBookmarks, setShowBookmarks] = useState(false);
  const [showMockHistory, setShowMockHistory] = useState(false);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const [customNew, setCustomNew] = useState(10);
  const [customReview, setCustomReview] = useState(10);
  const [customMins, setCustomMins] = useState(25);

  useEffect(() => {
    const timer = setInterval(() => setNowMs(Date.now()), 60_000);
    return () => clearInterval(timer);
  }, []);

  const examInfo = examDate ? formatExamCountdown(examDate, nowMs) : null;

  const activeQuestions = questions.filter((q) => {
    if (selectedSections.length === 0) return false;
    return selectedSections.some((sec) => q.domain.startsWith(`Section ${sec}`));
  });

  const total = activeQuestions.length;
  const activeIds = new Set(activeQuestions.map((q) => q.id));
  const reviewed = Object.keys(progress).filter((id) => activeIds.has(id)).length;

  let due = 0;
  Object.keys(progress).forEach((id) => {
    if (activeIds.has(id)) {
      if (Date.parse(progress[id].nextReviewDate) <= nowMs) {
        due += 1;
      }
    }
  });

  const bookmarkedQuestions = questions.filter((q) => Boolean(progress[q.id]?.bookmarked));
  const unseenCount = total - reviewed;

  const inProgressCount = Object.keys(progress).filter((id) => {
    if (!activeIds.has(id)) return false;
    const p = progress[id];
    return p.repetition > 0 && p.repetition < 3;
  }).length;

  const masteredCount = Object.keys(progress).filter((id) => {
    if (!activeIds.has(id)) return false;
    const p = progress[id];
    return p.repetition >= 3;
  }).length;

  const easyCount = Object.keys(progress).filter((id) => {
    if (!activeIds.has(id)) return false;
    const p = progress[id];
    return p.easiness >= 2.5 && p.repetition > 0;
  }).length;

  const hardCount = Object.keys(progress).filter((id) => {
    if (!activeIds.has(id)) return false;
    const p = progress[id];
    return p.easiness < 2.0 && p.repetition > 0;
  }).length;

  const mediumCount = Object.keys(progress).filter((id) => {
    if (!activeIds.has(id)) return false;
    const p = progress[id];
    return p.easiness >= 2.0 && p.easiness < 2.5 && p.repetition > 0;
  }).length;

  const sectionStats = BLUEPRINT_SECTIONS.map((s) => {
    const secQuestions = questions.filter((q) => q.domain.startsWith(`Section ${s.id}`));
    const secTotal = secQuestions.length;
    const secIds = new Set(secQuestions.map((q) => q.id));
    const secReviewed = Object.keys(progress).filter((id) => secIds.has(id)).length;
    const secMastered = Object.keys(progress).filter(
      (id) => secIds.has(id) && progress[id].repetition >= 3,
    ).length;
    let secDue = 0;
    Object.keys(progress).forEach((id) => {
      if (secIds.has(id) && Date.parse(progress[id].nextReviewDate) <= nowMs) {
        secDue += 1;
      }
    });

    const completionRate = secTotal > 0 ? Math.round((secReviewed / secTotal) * 100) : 0;
    const masteryRate = secTotal > 0 ? Math.round((secMastered / secTotal) * 100) : 0;

    return {
      ...s,
      total: secTotal,
      reviewed: secReviewed,
      mastered: secMastered,
      due: secDue,
      completionRate,
      masteryRate,
    };
  });

  const weakestSection = [...sectionStats].sort((a, b) => {
    if (a.masteryRate !== b.masteryRate) return a.masteryRate - b.masteryRate;
    if (b.due !== a.due) return b.due - a.due;
    return b.weight - a.weight;
  })[0];

  const missedAndHardIds = (() => {
    const idSet = new Set<string>();
    const validIds = new Set(questions.map((q) => q.id));
    if (mockHistory.length > 0) {
      for (const id of mockHistory[0].missedQuestionIds) {
        if (validIds.has(id)) idSet.add(id);
      }
    }
    for (const q of questions) {
      const p = progress[q.id];
      if (!p) continue;
      if (p.easiness < 2.2 || (p.repetition === 0 && !p.bookmarked)) {
        idSet.add(q.id);
      }
    }
    return Array.from(idSet).slice(0, 25);
  })();

  const handleDismissWelcome = () => {
    try {
      localStorage.setItem(WELCOME_DISMISSED_KEY, 'true');
    } catch {
      // Storage unavailable, ignore.
    }
    setWelcomeDismissed(true);
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.1rem', width: '100%' }}>
      {/* First-Visit Welcome Strip */}
      {reviewed === 0 && !welcomeDismissed && (
        <div
          className="surface-card"
          style={{
            background: 'var(--blue-bg)',
            borderColor: 'var(--blue)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '0.85rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'flex-start', gap: '0.65rem', flex: 1 }}>
            <Sparkles size={20} color="var(--blue)" style={{ flexShrink: 0, marginTop: '2px' }} />
            <div>
              <div style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--text-color)' }}>
                Welcome to GCP PMLE Prep
              </div>
              <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                Start a 25-minute Deep Work session, filter any of the 6 exam sections, or run a timed mock exam. Progress saves automatically in your browser.
              </div>
              {onOpenAbout && (
                <button
                  type="button"
                  className="utility-btn"
                  onClick={onOpenAbout}
                  style={{
                    marginTop: '0.55rem',
                    fontSize: '0.8rem',
                    padding: '0.3rem 0.65rem',
                    minHeight: '32px',
                  }}
                >
                  See why it works
                </button>
              )}
            </div>
          </div>
          <button
            type="button"
            className="utility-btn"
            onClick={handleDismissWelcome}
            aria-label="Dismiss welcome guide"
          >
            <X size={16} />
          </button>
        </div>
      )}

      {/* Resume Study Session Banner */}
      {savedSession && savedSession.currentIndex < savedSession.questionIds.length && (
        <div
          className="surface-card resume-session-banner"
          style={{
            background: 'var(--blue-bg)',
            borderColor: 'var(--blue)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.85rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ flex: 1, minWidth: '180px' }}>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-color)' }}>
              Resume Session ({savedSession.currentIndex + 1} of {savedSession.questionIds.length})
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              You have an unfinished study session waiting.
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button
              type="button"
              className="brutal-btn primary"
              onClick={() => onResumeSession(savedSession)}
            >
              Resume Session
            </button>
            <button type="button" className="brutal-btn" onClick={onDiscardSession}>
              Discard
            </button>
          </div>
        </div>
      )}

      {/* Resume Mock Exam Banner */}
      {savedMockExam && (
        <div
          className="surface-card"
          style={{
            background: 'var(--purple-bg)',
            borderColor: 'var(--purple)',
            display: 'flex',
            alignItems: 'center',
            gap: '0.85rem',
            flexWrap: 'wrap',
          }}
        >
          <div style={{ flex: 1, minWidth: '180px' }}>
            <div style={{ fontWeight: 700, fontSize: '1rem', color: 'var(--text-color)' }}>
              Resume Mock Exam (Q {savedMockExam.currentIndex + 1} of {savedMockExam.questionIds.length})
            </div>
            <div style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>
              Time left: <span className="mono-text">{formatHMS(savedMockExam.remainingSeconds)}</span> •{' '}
              {Object.values(savedMockExam.selections || {}).filter((s) => s.length > 0).length} answered
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            <button type="button" className="brutal-btn primary" onClick={onResumeMockExam}>
              Resume Mock
            </button>
            <button type="button" className="brutal-btn" onClick={onDiscardMockExam}>
              Discard Mock
            </button>
          </div>
        </div>
      )}

      {/* Hero Header + Stats + Target Exam Date + Official PDF */}
      <div className="surface-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: '0.85rem', marginBottom: '1rem' }}>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <BrainCircuit size={26} color="var(--blue)" />
              <h1 style={{ fontSize: '1.65rem', margin: 0 }}>GCP PMLE Prep</h1>
            </div>
            <p style={{ margin: '0.35rem 0 0 0', fontSize: '0.92rem', color: 'var(--text-muted)' }}>
              Professional Machine Learning Engineer (PR000269) spaced repetition and exam simulator.
            </p>
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: '0.5rem' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap', justifyContent: 'flex-end' }}>
              <a
                href={OFFICIAL_EXAM_GUIDE_PDF_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="brutal-btn ghost"
                style={{ fontSize: '0.8rem', padding: '0.4rem 0.72rem', minHeight: '34px' }}
              >
                <ExternalLink size={14} />
                <span>Official Exam Guide (PDF)</span>
              </a>

              <button
                type="button"
                className="brutal-btn"
                onClick={() => {
                  setDraftExamDate(examDate || '');
                  setEditingExamDate((prev) => !prev);
                }}
                aria-expanded={editingExamDate}
                style={{
                  padding: '0.4rem 0.72rem',
                  minHeight: '34px',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  background: examInfo
                    ? examInfo.urgent
                      ? 'var(--yellow-bg)'
                      : 'var(--green-bg)'
                    : 'var(--bg-subtle)',
                  borderColor: examInfo
                    ? examInfo.urgent
                      ? 'var(--yellow)'
                      : 'var(--green-border)'
                    : 'var(--border-subtle)',
                  color: examInfo
                    ? examInfo.urgent
                      ? 'var(--yellow)'
                      : 'var(--green)'
                    : 'var(--text-color)',
                }}
              >
                <Calendar size={14} />
                <span>
                  {examInfo
                    ? `${examInfo.formattedDate} • ${examInfo.countdownLabel}`
                    : 'Set Target Exam Date'}
                </span>
              </button>
            </div>

            {editingExamDate && (
              <div
                style={{
                  display: 'flex',
                  alignItems: 'center',
                  gap: '0.45rem',
                  flexWrap: 'wrap',
                  padding: '0.5rem 0.65rem',
                  background: 'var(--bg-subtle)',
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                }}
              >
                <input
                  type="date"
                  aria-label="Target exam date"
                  className="app-input"
                  value={draftExamDate}
                  onChange={(e) => setDraftExamDate(e.target.value)}
                  style={{ width: 'auto', minWidth: '150px', padding: '0.35rem 0.55rem' }}
                />
                <button
                  type="button"
                  className="brutal-btn primary"
                  style={{ padding: '0.35rem 0.7rem', minHeight: '34px', fontSize: '0.8rem' }}
                  onClick={() => {
                    onUpdateExamDate(draftExamDate || null);
                    setEditingExamDate(false);
                  }}
                >
                  Save
                </button>
                <button
                  type="button"
                  className="brutal-btn ghost"
                  style={{ padding: '0.35rem 0.7rem', minHeight: '34px', fontSize: '0.8rem' }}
                  onClick={() => {
                    setDraftExamDate('');
                    onUpdateExamDate(null);
                    setEditingExamDate(false);
                  }}
                >
                  Clear
                </button>
              </div>
            )}
          </div>
        </div>

        {/* Dynamic Stats Grid */}
        <div className="stats-grid" style={{ marginBottom: '1.1rem' }}>
          <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', borderTop: '3px solid var(--blue)', padding: '0.75rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
            <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--blue)' }}>{total}</div>
            <div className="section-eyebrow">Total</div>
          </div>
          <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', borderTop: '3px solid var(--green)', padding: '0.75rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
            <div style={{ fontSize: '1.45rem', fontWeight: 800, color: 'var(--green)' }}>{reviewed}</div>
            <div className="section-eyebrow">Reviewed</div>
          </div>
          <div style={{ background: 'var(--bg-subtle)', border: '1px solid var(--border-subtle)', borderTop: `3px solid ${due > 0 ? 'var(--yellow)' : 'var(--green)'}`, padding: '0.75rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
            <div style={{ fontSize: '1.45rem', fontWeight: 800, color: due > 0 ? 'var(--yellow)' : 'var(--text-muted)' }}>{due}</div>
            <div className="section-eyebrow">Due</div>
          </div>
        </div>

        {/* Primary Launchers: Quick Study & Targeted Drills */}
        <div className="presets-grid" style={{ marginBottom: '0.85rem' }}>
          <button
            type="button"
            className="brutal-btn"
            onClick={() => onStartSession(25, 10, 10, 'deep')}
            style={{
              justifyContent: 'flex-start',
              padding: '0.8rem 0.95rem',
              borderColor: 'var(--blue)',
              background: 'var(--blue-bg)',
            }}
          >
            <Clock size={18} color="var(--blue)" style={{ flexShrink: 0 }} />
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left' }}>
              <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-color)' }}>Deep Work (25m)</span>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                10 new + 10 review cards
              </span>
            </div>
          </button>

          <button
            type="button"
            className="brutal-btn"
            onClick={() => onStartSession(5, 999, 999, 'commute')}
            style={{
              justifyContent: 'flex-start',
              padding: '0.8rem 0.95rem',
              borderColor: 'var(--green-border)',
              background: 'var(--green-bg)',
            }}
          >
            <Zap size={18} color="var(--green)" style={{ flexShrink: 0 }} />
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left' }}>
              <span style={{ fontWeight: 700, fontSize: '0.95rem', color: 'var(--text-color)' }}>Commute Session (5m)</span>
              <span style={{ fontSize: '0.76rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                Quick review of new cards
              </span>
            </div>
          </button>

          <button
            type="button"
            className="brutal-btn"
            onClick={() => weakestSection && onDrillSection(weakestSection.id)}
            disabled={!weakestSection}
            style={{
              justifyContent: 'flex-start',
              padding: '0.75rem 0.95rem',
            }}
          >
            <Target size={18} color="var(--yellow)" style={{ flexShrink: 0 }} />
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left' }}>
              <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>Drill Weakest Section</span>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                {weakestSection ? `Sec ${weakestSection.id} (${weakestSection.masteryRate}% mastery)` : 'No sections'}
              </span>
            </div>
          </button>

          <button
            type="button"
            className="brutal-btn"
            onClick={() => onStartCustomIds(missedAndHardIds, 0)}
            disabled={missedAndHardIds.length === 0}
            style={{
              justifyContent: 'flex-start',
              padding: '0.75rem 0.95rem',
            }}
          >
            <TrendingUp size={18} color="var(--red)" style={{ flexShrink: 0 }} />
            <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-start', textAlign: 'left' }}>
              <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                Drill Missed / Hard ({missedAndHardIds.length})
              </span>
              <span style={{ fontSize: '0.74rem', color: 'var(--text-muted)', fontWeight: 500 }}>
                {missedAndHardIds.length > 0 ? 'Missed mock + low easiness cards' : 'Complete a quiz or mock first'}
              </span>
            </div>
          </button>
        </div>
      </div>

      {/* Study Sections (left) + Exam Simulator (right) */}
      <div className="dashboard-two-col">
        {/* 6 Study Section Selector Rows */}
        <div className="surface-card">
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '0.75rem' }}>
            <span className="section-eyebrow">STUDY SECTIONS</span>
            <div style={{ display: 'flex', gap: '0.4rem', alignItems: 'center' }}>
              <button
                type="button"
                className="utility-btn text-btn"
                aria-label="All: select every study section"
                onClick={onSelectAllSections}
                style={{ padding: '0.2rem 0.55rem', fontSize: '0.75rem', color: 'var(--blue)' }}
              >
                All
              </button>
              <button
                type="button"
                className="utility-btn text-btn"
                aria-label="None: clear all study sections"
                onClick={onClearAllSections}
                style={{ padding: '0.2rem 0.55rem', fontSize: '0.75rem', color: 'var(--red)' }}
              >
                None
              </button>
            </div>
          </div>

          <div className="sections-list">
            {sectionStats.map((sec) => {
              const isSelected = selectedSections.includes(sec.id);
              return (
                <button
                  key={sec.id}
                  type="button"
                  onClick={() => onToggleSection(sec.id)}
                  aria-pressed={isSelected}
                  title={`Section ${sec.id}: ${sec.name} (${sec.weight}%)`}
                  style={{
                    background: isSelected ? 'var(--green-bg)' : 'var(--bg-subtle)',
                    border: `1px solid ${isSelected ? 'var(--green)' : 'var(--border-subtle)'}`,
                    borderRadius: 'var(--radius-sm)',
                    padding: '0.55rem 0.7rem',
                    cursor: 'pointer',
                    textAlign: 'left',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.35rem',
                    color: 'var(--text-color)',
                    width: '100%',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.65rem', width: '100%' }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', minWidth: 0, flex: 1 }}>
                      <span
                        aria-hidden="true"
                        style={{
                          width: '16px',
                          height: '16px',
                          borderRadius: '4px',
                          flexShrink: 0,
                          display: 'inline-flex',
                          alignItems: 'center',
                          justifyContent: 'center',
                          border: `1px solid ${isSelected ? 'var(--green)' : 'var(--border-strong)'}`,
                          background: isSelected ? 'var(--green)' : 'transparent',
                          color: 'var(--on-success)',
                        }}
                      >
                        {isSelected && <Check size={11} strokeWidth={3} />}
                      </span>
                      <span
                        style={{
                          fontWeight: 700,
                          fontSize: '0.82rem',
                          lineHeight: 1.3,
                          color: isSelected ? 'var(--green)' : 'var(--text-color)',
                        }}
                      >
                        Section {sec.id}: {sec.name}
                      </span>
                    </div>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexShrink: 0 }}>
                      <span
                        style={{
                          fontSize: '0.72rem',
                          color: sec.due > 0 ? 'var(--yellow)' : 'var(--text-muted)',
                          fontWeight: 600,
                          whiteSpace: 'nowrap',
                        }}
                      >
                        {sec.due > 0 ? `${sec.due} due` : `${sec.reviewed}/${sec.total} reviewed`}
                      </span>
                      <span className="badge" style={{ fontSize: '0.68rem', padding: '0.12rem 0.42rem' }}>
                        {sec.weight}%
                      </span>
                    </div>
                  </div>
                  <div style={{ width: '100%', height: '3px', background: 'var(--bg-elevated)', borderRadius: '999px', overflow: 'hidden' }}>
                    <div style={{ width: `${sec.masteryRate}%`, height: '100%', background: isSelected ? 'var(--green)' : 'var(--blue)' }} />
                  </div>
                </button>
              );
            })}
          </div>
        </div>

        <div
          className="surface-card"
          style={{
            borderLeft: '4px solid var(--purple)',
            display: 'flex',
            flexDirection: 'column',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          <div>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem', marginBottom: '0.5rem' }}>
              <span className="section-eyebrow" style={{ color: 'var(--purple)' }}>EXAM SIMULATOR</span>
              <span
                className="badge"
                style={{
                  background: 'var(--purple-bg)',
                  color: 'var(--purple)',
                  borderColor: 'transparent',
                }}
              >
                June 2026 Blueprint
              </span>
            </div>
            <h2 style={{ fontSize: '1.25rem', margin: '0 0 0.35rem 0' }}>Start Mock Exam</h2>
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--text-muted)' }}>
              Timed 120-minute simulation weighted to the official PR000269 domain blueprint with delayed answer reveal and readiness-goal scoring.
            </p>
          </div>

          <div className="mock-spec-grid">
            <div className="mock-spec-tile">
              <span className="mock-spec-value" style={{ color: 'var(--purple)' }}>60</span>
              <span className="mock-spec-label">QUESTIONS</span>
            </div>
            <div className="mock-spec-tile">
              <span className="mock-spec-value">120m</span>
              <span className="mock-spec-label">TIME LIMIT</span>
            </div>
            <div className="mock-spec-tile">
              <span className="mock-spec-value" style={{ color: 'var(--green)' }}>{`${PASS_READINESS_THRESHOLD}%`}</span>
              <span className="mock-spec-label">READINESS GOAL</span>
            </div>
          </div>

          <ul className="mock-rules-list">
            <li>
              <Check size={14} color="var(--purple)" aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>Weighted to all 6 official June 2026 domains</span>
            </li>
            <li>
              <Check size={14} color="var(--purple)" aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>Delayed answer reveal until final submit</span>
            </li>
            <li>
              <Check size={14} color="var(--purple)" aria-hidden="true" style={{ flexShrink: 0 }} />
              <span>Pause, flag for review, and resume anytime</span>
            </li>
          </ul>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
              <span className="section-eyebrow" style={{ fontSize: '0.7rem' }}>QUESTION SELECTION</span>
              <div style={{ display: 'flex', gap: '0.5rem' }}>
                <button
                  type="button"
                  className={`utility-btn ${mockStrategy === 'unseen_weak' ? 'active' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => setMockStrategy('unseen_weak')}
                >
                  Prefer Unseen / Weak
                </button>
                <button
                  type="button"
                  className={`utility-btn ${mockStrategy === 'random' ? 'active' : ''}`}
                  style={{ flex: 1 }}
                  onClick={() => setMockStrategy('random')}
                >
                  Random Stratified
                </button>
              </div>
            </div>

            <button
              type="button"
              className="brutal-btn primary"
              style={{ width: '100%' }}
              onClick={() => onStartMockExam(60, mockStrategy)}
            >
              <Play size={16} />
              <span>Launch 60Q Mock Exam</span>
            </button>
          </div>
        </div>
      </div>

      {/* Recent Mock Exam History */}
      {mockHistory.length > 0 && (
        <div className="surface-card">
          <div
            onClick={() => setShowMockHistory((v) => !v)}
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <Award size={18} color="var(--purple)" />
              <span style={{ fontWeight: 700, fontSize: '0.98rem' }}>RECENT MOCK EXAM HISTORY</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <span className="badge" style={{ color: mockHistory[0].passReadiness ? 'var(--green)' : 'var(--yellow)' }}>
                Last: {mockHistory[0].overallPercentage}%
              </span>
              {showMockHistory ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </div>
          </div>

          {showMockHistory && (
            <div style={{ marginTop: '0.9rem', paddingTop: '0.9rem', borderTop: '1px solid var(--border-subtle)', display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {mockHistory.slice(0, 6).map((entry) => (
                <div
                  key={entry.id}
                  style={{
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    flexWrap: 'wrap',
                    gap: '0.6rem',
                    padding: '0.65rem 0.85rem',
                    background: 'var(--bg-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    border: '1px solid var(--border-subtle)',
                  }}
                >
                  <div>
                    <div style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                      {entry.overallPercentage}% ({entry.correctCount}/{entry.totalCount}) •{' '}
                      <span style={{ color: entry.passReadiness ? 'var(--green)' : 'var(--red)' }}>
                        {entry.passReadiness ? 'Pass Ready' : 'Needs Work'}
                      </span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>
                      {new Date(entry.completedAt).toLocaleDateString()} • {entry.questionCount}Q ({entry.strategy === 'unseen_weak' ? 'Unseen/Weak' : 'Random'}) • {formatHMS(entry.durationSecondsUsed)}
                    </div>
                  </div>
                  {entry.missedQuestionIds.length > 0 && (
                    <button
                      type="button"
                      className="brutal-btn ghost"
                      style={{ fontSize: '0.78rem', padding: '0.35rem 0.65rem' }}
                      onClick={() => onStartCustomIds(entry.missedQuestionIds, 0)}
                    >
                      Drill Missed ({entry.missedQuestionIds.length})
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Custom Study Session */}
      <div className="surface-card">
        <div
          onClick={() => setShowCustomBuilder(!showCustomBuilder)}
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <Sliders size={18} color="var(--blue)" />
            <span style={{ fontWeight: 700, fontSize: '0.98rem' }}>CUSTOM STUDY SESSION</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }} className="mobile-hide">
              {customNew} new, {customReview} review • {customMins}m
            </span>
            {showCustomBuilder ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </div>
        </div>

        {showCustomBuilder && (
          <div style={{ marginTop: '1rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '1rem', marginBottom: '1rem' }}>
              <div>
                <label style={{ display: 'block', fontWeight: 700, marginBottom: '6px', fontSize: '0.8rem' }}>
                  NEW CARDS ({customNew})
                </label>
                <input
                  type="range"
                  min="0"
                  max="50"
                  step="5"
                  value={customNew}
                  onChange={(e) => setCustomNew(parseInt(e.target.value, 10))}
                  style={{ width: '100%', accentColor: 'var(--blue)' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 700, marginBottom: '6px', fontSize: '0.8rem' }}>
                  REVIEW CARDS ({customReview})
                </label>
                <input
                  type="range"
                  min="0"
                  max="50"
                  step="5"
                  value={customReview}
                  onChange={(e) => setCustomReview(parseInt(e.target.value, 10))}
                  style={{ width: '100%', accentColor: 'var(--green)' }}
                />
              </div>

              <div>
                <label style={{ display: 'block', fontWeight: 700, marginBottom: '6px', fontSize: '0.8rem' }}>
                  TIMER: {customMins === 0 ? 'Infinite' : `${customMins} Min`}
                </label>
                <input
                  type="range"
                  min="0"
                  max="120"
                  step="5"
                  value={customMins}
                  onChange={(e) => setCustomMins(parseInt(e.target.value, 10))}
                  style={{ width: '100%', accentColor: 'var(--yellow)' }}
                />
              </div>
            </div>

            <button
              type="button"
              className="brutal-btn success"
              onClick={() => onStartSession(customMins, customNew, customReview, 'deep')}
              style={{ width: '100%' }}
            >
              Start Custom Session
            </button>
          </div>
        )}
      </div>

      {/* Progress & Analytics */}
      <div className="surface-card">
        <div
          onClick={() => setShowAnalyticsDetails(!showAnalyticsDetails)}
          style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none' }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <BarChart2 size={18} color="var(--blue)" />
            <span style={{ fontWeight: 700, fontSize: '0.98rem' }}>PROGRESS & ANALYTICS</span>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
            <span style={{ fontSize: '0.84rem', fontWeight: 700, color: 'var(--green)' }}>
              {total > 0 ? Math.round((reviewed / total) * 100) : 0}% Done
            </span>
            {showAnalyticsDetails ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
          </div>
        </div>

        <div style={{ marginTop: '0.8rem' }}>
          <div style={{ display: 'flex', height: '10px', background: 'var(--bg-subtle)', borderRadius: '999px', overflow: 'hidden' }}>
            <div style={{ width: `${total > 0 ? (masteredCount / total) * 100 : 0}%`, background: 'var(--green)' }} title={`${masteredCount} Mastered`} />
            <div style={{ width: `${total > 0 ? (inProgressCount / total) * 100 : 0}%`, background: 'var(--blue)' }} title={`${inProgressCount} Learning`} />
            <div style={{ width: `${total > 0 ? (unseenCount / total) * 100 : 0}%`, background: 'transparent' }} title={`${unseenCount} Unseen`} />
          </div>
        </div>

        {showAnalyticsDetails && (
          <div style={{ marginTop: '1rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem' }}>
            <div style={{ display: 'flex', gap: '0.65rem', marginBottom: '1rem', flexWrap: 'wrap' }}>
              <div style={{ flex: 1, minWidth: '95px', background: 'var(--green-bg)', padding: '0.65rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                <div className="section-eyebrow" style={{ color: 'var(--green)' }}>EASY</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{easyCount}</div>
              </div>
              <div style={{ flex: 1, minWidth: '95px', background: 'var(--blue-bg)', padding: '0.65rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                <div className="section-eyebrow" style={{ color: 'var(--blue)' }}>MEDIUM</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{mediumCount}</div>
              </div>
              <div style={{ flex: 1, minWidth: '95px', background: 'var(--red-bg)', padding: '0.65rem', borderRadius: 'var(--radius-sm)', textAlign: 'center' }}>
                <div className="section-eyebrow" style={{ color: 'var(--red)' }}>HARD</div>
                <div style={{ fontSize: '1.35rem', fontWeight: 800 }}>{hardCount}</div>
              </div>
            </div>

            <h3 style={{ fontSize: '0.92rem', marginBottom: '0.65rem' }}>Section Breakdown</h3>
            <div className="analytics-sections-grid">
              {sectionStats.map((sec) => (
                <div
                  key={sec.id}
                  style={{
                    border: '1px solid var(--border-subtle)',
                    borderRadius: 'var(--radius-sm)',
                    background: 'var(--bg-subtle)',
                    padding: '0.75rem',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '0.5rem',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.5rem' }}>
                    <span style={{ fontWeight: 700, color: 'var(--purple)', fontSize: '0.76rem' }}>
                      Section {sec.id} • {sec.weight}%
                    </span>
                    <span
                      className="badge"
                      style={{
                        background: sec.due > 0 ? 'var(--yellow-bg)' : 'var(--green-bg)',
                        color: sec.due > 0 ? 'var(--yellow)' : 'var(--green)',
                        borderColor: 'transparent',
                      }}
                    >
                      {sec.due > 0 ? `${sec.due} Due` : 'Clean'}
                    </span>
                  </div>
                  <div style={{ fontWeight: 700, fontSize: '0.86rem', lineHeight: 1.35, color: 'var(--text-color)' }}>
                    {sec.name}
                  </div>
                  <div style={{ marginTop: 'auto', display: 'flex', flexDirection: 'column', gap: '0.4rem', paddingTop: '0.2rem' }}>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '2px' }}>
                        <span>Completion</span>
                        <span>{sec.reviewed}/{sec.total} ({sec.completionRate}%)</span>
                      </div>
                      <div style={{ height: '5px', background: 'var(--bg-elevated)', borderRadius: '999px', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${sec.completionRate}%`, background: 'var(--blue)' }} />
                      </div>
                    </div>
                    <div>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.72rem', color: 'var(--text-muted)', marginBottom: '2px' }}>
                        <span>Mastery</span>
                        <span>{sec.mastered}/{sec.total} ({sec.masteryRate}%)</span>
                      </div>
                      <div style={{ height: '5px', background: 'var(--bg-elevated)', borderRadius: '999px', overflow: 'hidden' }}>
                        <div style={{ height: '100%', width: `${sec.masteryRate}%`, background: 'var(--green)' }} />
                      </div>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      {/* Bookmarked Questions */}
      {bookmarkedQuestions.length > 0 && (
        <div className="surface-card">
          <div
            onClick={() => setShowBookmarks(!showBookmarks)}
            style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', cursor: 'pointer', userSelect: 'none', gap: '0.6rem', flexWrap: 'wrap' }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <Bookmark size={18} color="var(--purple)" />
              <span style={{ fontWeight: 700, fontSize: '0.98rem' }}>BOOKMARKED QUESTIONS</span>
            </div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
              <button
                type="button"
                className="brutal-btn primary"
                style={{ padding: '0.32rem 0.68rem', minHeight: '32px', fontSize: '0.78rem' }}
                onClick={(e) => {
                  e.stopPropagation();
                  onStartCustomIds(
                    bookmarkedQuestions.map((q) => q.id),
                    0,
                  );
                }}
              >
                <Play size={13} />
                <span>Drill Bookmarked ({bookmarkedQuestions.length})</span>
              </button>
              {showBookmarks ? <ChevronUp size={18} /> : <ChevronDown size={18} />}
            </div>
          </div>

          {showBookmarks && (
            <div style={{ marginTop: '1rem', borderTop: '1px solid var(--border-subtle)', paddingTop: '1rem', display: 'flex', flexDirection: 'column', gap: '0.7rem' }}>
              {bookmarkedQuestions.map((q) => {
                const isExpanded = expandedId === q.id;
                const parsed = isExpanded ? parseCardHtml(q.cardHTML, q.type) : null;
                return (
                  <div
                    key={q.id}
                    style={{
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--bg-subtle)',
                      padding: '0.75rem',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
                        <span style={{ fontWeight: 700, color: 'var(--purple)' }}>{q.originalId}</span>
                        <span style={{ fontSize: '0.78rem', color: 'var(--text-muted)' }} className="mobile-hide">
                          {q.domain.split(': ')[0]}
                        </span>
                      </div>
                      <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                        <button
                          type="button"
                          className="brutal-btn"
                          onClick={() => setExpandedId(isExpanded ? null : q.id)}
                          style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
                        >
                          {isExpanded ? 'Hide' : 'Preview'}
                        </button>
                        <button
                          type="button"
                          className="brutal-btn ghost"
                          onClick={() => {
                            if (expandedId === q.id) setExpandedId(null);
                            onRemoveBookmark(q.id);
                          }}
                          style={{ padding: '0.35rem 0.65rem', fontSize: '0.78rem' }}
                        >
                          <Trash2 size={13} />
                          <span>Remove</span>
                        </button>
                      </div>
                    </div>

                    {isExpanded && parsed && (
                      <div
                        className="reading-prose"
                        style={{
                          padding: '0.85rem',
                          background: 'var(--bg-elevated)',
                          borderRadius: 'var(--radius-sm)',
                          border: '1px solid var(--border-subtle)',
                        }}
                      >
                        <div dangerouslySetInnerHTML={{ __html: parsed.stemHtml }} style={{ marginBottom: '0.75rem' }} />
                        <div style={{ fontSize: '0.85rem', fontWeight: 700, color: 'var(--green)' }}>
                          Answer: {parsed.correctAnswers.join(', ')}
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
