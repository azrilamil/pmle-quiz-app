import { useState } from 'react';
import { Bookmark, BookOpen, Check, ExternalLink, Search, Trash2 } from 'lucide-react';
import type { Question } from './QuestionCard';
import { parseCardHtml } from '../utils/parseCardHtml';
import { getQuestionSetNumber, isOfficialSampleQuestion } from '../utils/questionMeta';
import { isSachyaQuestion, type ReviewData } from '../utils/spacedRepetition';
import { sortQuestionsSequentially } from '../utils/sorting';

interface BrowseViewProps {
  questions: Question[];
  progress: Record<string, ReviewData>;
  onToggleBookmark: (id: string) => void;
  onResetQuestion: (id: string) => void;
  onStartQuizMatches: (questionIds: string[]) => void;
}

type ProgressFilter = 'all' | 'new' | 'review' | 'due' | 'bookmarked' | 'hard';
type TopicFilter = 'all' | 'sachya' | 'other' | 'official8' | 'multiselect';

export default function BrowseView({
  questions,
  progress,
  onToggleBookmark,
  onResetQuestion,
  onStartQuizMatches,
}: BrowseViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [sectionFilter, setSectionFilter] = useState<string>('all');
  const [progressFilter, setProgressFilter] = useState<ProgressFilter>('all');
  const [topicFilter, setTopicFilter] = useState<TopicFilter>('all');
  const [setFilter, setSetFilter] = useState<string>('all');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [visibleCount, setVisibleCount] = useState(25);

  const [nowMs] = useState(() => Date.now());

  const availableSets = Array.from(
    new Set(
      questions
        .map((q) => getQuestionSetNumber(q))
        .filter((n): n is number => n !== null),
    ),
  ).sort((a, b) => a - b);

  const filteredQuestions = questions.filter((q) => {
    if (sectionFilter !== 'all' && !q.domain.startsWith(`Section ${sectionFilter}`)) {
      return false;
    }

    const p = progress[q.id];
    if (progressFilter === 'new' && p) return false;
    if (progressFilter === 'review' && !p) return false;
    if (progressFilter === 'bookmarked' && (!p || !p.bookmarked)) return false;
    if (progressFilter === 'due') {
      if (!p || Date.parse(p.nextReviewDate) > nowMs) return false;
    }
    if (progressFilter === 'hard') {
      if (!p) return false;
      if (!(p.easiness < 2.2 || p.repetition === 0)) return false;
    }

    if (topicFilter === 'sachya' && !isSachyaQuestion(q)) return false;
    if (topicFilter === 'other' && isSachyaQuestion(q)) return false;
    if (topicFilter === 'official8' && !isOfficialSampleQuestion(q)) return false;
    if (topicFilter === 'multiselect' && !q.type.toUpperCase().includes('SELECT')) return false;

    if (setFilter !== 'all') {
      const setNum = getQuestionSetNumber(q);
      if (String(setNum) !== setFilter) return false;
    }

    if (searchQuery.trim()) {
      const query = searchQuery.toLowerCase();
      const matchesId = q.id.toLowerCase().includes(query) || q.originalId.toLowerCase().includes(query);
      const matchesDomain = q.domain.toLowerCase().includes(query);
      const matchesTopics = (q.topics || []).some((t) => t.toLowerCase().includes(query));
      const matchesHtml = q.cardHTML.toLowerCase().includes(query);
      return matchesId || matchesDomain || matchesTopics || matchesHtml;
    }

    return true;
  });

  const sortedQuestions = sortQuestionsSequentially(filteredQuestions);
  const displayedQuestions = sortedQuestions.slice(0, visibleCount);

  return (
    <div className="surface-card" style={{ textAlign: 'left' }}>
      <div
        style={{
          display: 'flex',
          alignItems: 'center',
          gap: '0.65rem',
          flexWrap: 'wrap',
          borderBottom: '1px solid var(--border-subtle)',
          paddingBottom: '0.85rem',
          marginBottom: '1.1rem',
        }}
      >
        <BookOpen size={20} color="var(--blue)" />
        <h2 style={{ fontSize: '1.35rem', margin: 0 }}>Search & Browse</h2>
        <span
          className="badge"
          style={{
            background: 'var(--purple-bg)',
            color: 'var(--purple)',
            borderColor: 'transparent',
            marginLeft: 'auto',
          }}
        >
          {filteredQuestions.length} Matches
        </span>
        <button
          type="button"
          className="brutal-btn primary"
          onClick={() => onStartQuizMatches(sortedQuestions.slice(0, 50).map((q) => q.id))}
          disabled={filteredQuestions.length === 0}
        >
          Quiz Matches
        </button>
      </div>

      {/* Filters Bar */}
      <div
        className="browse-filters-bar"
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(150px, 1fr))',
          gap: '0.6rem',
          marginBottom: '1.25rem',
        }}
      >
        <div className="browse-search" style={{ gridColumn: '1 / -1', position: 'relative' }}>
          <Search
            size={15}
            color="var(--text-muted)"
            style={{ position: 'absolute', left: '11px', top: '50%', transform: 'translateY(-50%)' }}
          />
          <input
            type="text"
            enterKeyHint="search"
            aria-label="Search questions"
            className="app-input"
            placeholder="Search IDs, services, prompts, explanations..."
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setVisibleCount(25);
            }}
            style={{ paddingLeft: '2.15rem' }}
          />
        </div>

        <select
          aria-label="Filter by section"
          className="app-select"
          value={sectionFilter}
          onChange={(e) => {
            setSectionFilter(e.target.value);
            setVisibleCount(25);
          }}
        >
          <option value="all">All Sections</option>
          <option value="1">Section 1 (Low-Code AI)</option>
          <option value="2">Section 2 (Data & Feature Store)</option>
          <option value="3">Section 3 (Scaling & Training)</option>
          <option value="4">Section 4 (Serving & Scaling)</option>
          <option value="5">Section 5 (MLOps Pipelines)</option>
          <option value="6">Section 6 (Monitoring AI)</option>
        </select>

        <select
          aria-label="Filter by status"
          className="app-select"
          value={progressFilter}
          onChange={(e) => {
            setProgressFilter(e.target.value as ProgressFilter);
            setVisibleCount(25);
          }}
        >
          <option value="all">All Statuses</option>
          <option value="new">New (Unseen)</option>
          <option value="review">Reviewed</option>
          <option value="due">Due for Review</option>
          <option value="bookmarked">Bookmarked</option>
          <option value="hard">Hard / Struggled</option>
        </select>

        <select
          aria-label="Filter by topic"
          className="app-select"
          value={topicFilter}
          onChange={(e) => {
            setTopicFilter(e.target.value as TopicFilter);
            setVisibleCount(25);
          }}
        >
          <option value="all">All Topics</option>
          <option value="sachya">GenAI / June 2026</option>
          <option value="other">Classical ML / MLOps</option>
          <option value="official8">Official Sample 8</option>
          <option value="multiselect">Multi-Select</option>
        </select>

        <select
          aria-label="Filter by set"
          className="app-select"
          value={setFilter}
          onChange={(e) => {
            setSetFilter(e.target.value);
            setVisibleCount(25);
          }}
        >
          <option value="all">All Sets</option>
          {availableSets.map((setNum) => (
            <option key={setNum} value={String(setNum)}>
              Set {setNum}
            </option>
          ))}
        </select>
      </div>

      {/* Questions List */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
        {displayedQuestions.length === 0 ? (
          <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
            No questions match the current filters.
          </div>
        ) : (
          displayedQuestions.map((q) => {
            const p = progress[q.id];
            const isExpanded = expandedId === q.id;
            const setNum = getQuestionSetNumber(q);
            const officialSample = isOfficialSampleQuestion(q);

            let statusLabel = 'NEW';
            let statusColor = 'var(--blue)';
            let statusBg = 'var(--blue-bg)';

            if (p) {
              if (p.bookmarked && p.repetition === 0) {
                statusLabel = 'BOOKMARKED';
                statusColor = 'var(--purple)';
                statusBg = 'var(--purple-bg)';
              } else if (Date.parse(p.nextReviewDate) <= nowMs) {
                statusLabel = 'DUE';
                statusColor = 'var(--yellow)';
                statusBg = 'var(--yellow-bg)';
              } else {
                statusLabel = 'REVIEWED';
                statusColor = 'var(--green)';
                statusBg = 'var(--green-bg)';
              }
            }

            const parsed = isExpanded ? parseCardHtml(q.cardHTML, q.type) : null;
            const correctSet = parsed ? new Set(parsed.correctAnswers) : null;

            return (
              <div
                key={q.id}
                style={{
                  border: '1px solid var(--border-subtle)',
                  borderRadius: 'var(--radius-sm)',
                  background: 'var(--bg-subtle)',
                  padding: '0.85rem',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.6rem',
                }}
              >
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: '0.5rem' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                    <span style={{ fontWeight: 700, fontSize: '0.96rem', color: 'var(--blue)' }}>{q.originalId}</span>
                    <span className="badge" style={{ background: statusBg, color: statusColor, borderColor: 'transparent' }}>
                      {statusLabel}
                    </span>
                    <span className="badge mobile-hide" style={{ color: 'var(--text-muted)' }}>
                      {q.domain.split(': ')[0]}
                    </span>
                    {setNum !== null && (
                      <span className="badge mobile-hide" style={{ color: 'var(--text-muted)' }}>
                        Set {setNum}
                      </span>
                    )}
                    {officialSample && (
                      <span className="badge" style={{ background: 'var(--yellow-bg)', color: 'var(--yellow)', borderColor: 'transparent' }}>
                        Sample
                      </span>
                    )}
                  </div>

                  <div style={{ display: 'flex', gap: '0.4rem', flexWrap: 'wrap' }}>
                    <button
                      type="button"
                      className="brutal-btn"
                      onClick={() => setExpandedId(isExpanded ? null : q.id)}
                      style={{ padding: '0.35rem 0.7rem', fontSize: '0.8rem' }}
                    >
                      {isExpanded ? 'Hide' : 'Preview'}
                    </button>
                    <button
                      type="button"
                      className={`brutal-btn ${p?.bookmarked ? 'flag-active' : 'ghost'}`}
                      onClick={() => onToggleBookmark(q.id)}
                      aria-label={p?.bookmarked ? `Remove bookmark for ${q.originalId}` : `Bookmark ${q.originalId}`}
                      aria-pressed={Boolean(p?.bookmarked)}
                      title={p?.bookmarked ? 'Remove bookmark' : 'Bookmark question'}
                      style={{ padding: '0.35rem 0.65rem', fontSize: '0.8rem' }}
                    >
                      <Bookmark size={13} fill={p?.bookmarked ? 'currentColor' : 'none'} />
                    </button>
                    {p && (
                      <button
                        type="button"
                        className="brutal-btn danger"
                        onClick={() => onResetQuestion(q.id)}
                        style={{ padding: '0.35rem 0.65rem', fontSize: '0.8rem' }}
                        title="Reset spaced repetition progress"
                      >
                        <Trash2 size={13} /> Reset
                      </button>
                    )}
                  </div>
                </div>

                {p && p.repetition > 0 && (
                  <div style={{ display: 'flex', gap: '0.65rem', flexWrap: 'wrap', fontSize: '0.75rem', color: 'var(--text-muted)' }}>
                    <span><strong>EF:</strong> {p.easiness.toFixed(1)}</span>
                    <span>•</span>
                    <span><strong>Interval:</strong> {p.interval}d</span>
                    <span>•</span>
                    <span><strong>Reps:</strong> {p.repetition}</span>
                    <span>•</span>
                    <span><strong>Due:</strong> {new Date(p.nextReviewDate).toLocaleDateString()}</span>
                  </div>
                )}

                {/* Full-height native readable preview (no cramped inner scroll box) */}
                {isExpanded && parsed && (
                  <div
                    className="reading-prose"
                    style={{
                      marginTop: '0.3rem',
                      padding: '1rem',
                      background: 'var(--bg-elevated)',
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.9rem',
                    }}
                  >
                    <div dangerouslySetInnerHTML={{ __html: parsed.stemHtml }} />

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                      {parsed.options.map((opt) => {
                        const isCorrect = Boolean(correctSet?.has(opt.letter));
                        return (
                          <div
                            key={opt.letter}
                            style={{
                              display: 'flex',
                              alignItems: 'flex-start',
                              gap: '0.55rem',
                              padding: '0.55rem 0.7rem',
                              borderRadius: 'var(--radius-sm)',
                              background: isCorrect ? 'var(--green-bg)' : 'var(--bg-subtle)',
                              border: `1px solid ${isCorrect ? 'var(--green)' : 'var(--border-subtle)'}`,
                            }}
                          >
                            <strong style={{ color: isCorrect ? 'var(--green)' : 'var(--text-color)', flexShrink: 0 }}>
                              {opt.letter}.
                            </strong>
                            <span style={{ flex: 1 }} dangerouslySetInnerHTML={{ __html: opt.html }} />
                            {isCorrect && <Check size={15} color="var(--green)" style={{ flexShrink: 0, marginTop: '3px' }} />}
                          </div>
                        );
                      })}
                    </div>

                    <div style={{ borderTop: '1px solid var(--border-subtle)', paddingTop: '0.75rem' }}>
                      <div style={{ fontWeight: 700, color: 'var(--green)', marginBottom: '0.45rem', fontSize: '0.9rem' }}>
                        Correct Answer: {parsed.correctAnswers.join(', ')}
                      </div>
                      <div dangerouslySetInnerHTML={{ __html: parsed.explanationHtml }} />
                      {parsed.referenceUrl && (
                        <div style={{ marginTop: '0.75rem' }}>
                          <a
                            href={parsed.referenceUrl}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="brutal-btn ghost"
                            style={{ fontSize: '0.8rem', padding: '0.35rem 0.65rem' }}
                          >
                            <ExternalLink size={13} />
                            <span>Official Documentation Reference</span>
                          </a>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            );
          })
        )}
      </div>

      {filteredQuestions.length > visibleCount && (
        <div style={{ display: 'flex', justifyContent: 'center', marginTop: '1.25rem' }}>
          <button
            type="button"
            className="brutal-btn primary"
            onClick={() => setVisibleCount((prev) => prev + 25)}
          >
            Load More ({filteredQuestions.length - visibleCount} remaining)
          </button>
        </div>
      )}
    </div>
  );
}
