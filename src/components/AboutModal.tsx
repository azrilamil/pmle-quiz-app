import { useEffect, type ReactNode } from 'react';
import {
  Award,
  BookOpen,
  Clock,
  Cloud,
  ExternalLink,
  Info,
  Layers,
  Repeat,
  ShieldCheck,
  Target,
  X,
} from 'lucide-react';

export interface AboutModalProps {
  open: boolean;
  onClose: () => void;
}

const CREDLY_URL = 'https://www.credly.com/badges/84d0df77-ad57-4629-8017-ff5152e82289';
const PORTFOLIO_URL = 'https://azril.io';
const LINKEDIN_URL = 'https://www.linkedin.com/in/azril-amil';

interface FeatureItem {
  title: string;
  description: string;
  icon: ReactNode;
}

const WHY_STUDY_HERE_FEATURES: FeatureItem[] = [
  {
    title: 'June 2026+ Audited Bank (556 Qs)',
    description:
      "Curated to Google's latest guide (Agent Platform, Model Garden with DeepSeek-V3.2, BigQuery ML, Model Armor, Ray, PyTorch/JAX/XGBoost), balanced across all 6 domain weights.",
    icon: <BookOpen size={16} color="var(--blue)" style={{ flexShrink: 0 }} />,
  },
  {
    title: 'SM-2 Spaced Repetition',
    description:
      'Automatically resurfaces missed and hard questions sooner so study time targets weak areas instead of mastered cards.',
    icon: <Repeat size={16} color="var(--green)" style={{ flexShrink: 0 }} />,
  },
  {
    title: 'Deep Work (25m Pomodoro) & Commute (5m)',
    description:
      'Built-in focus timers for 25-minute Deep Work blocks, 5-minute warm-ups, custom sessions, and Weakest-Section, Missed, and Bookmarked drills.',
    icon: <Clock size={16} color="var(--yellow)" style={{ flexShrink: 0 }} />,
  },
  {
    title: '60Q Timed Mock Exam (120m)',
    description:
      'Realistic 120-minute simulation weighted to all 6 official domains with delayed answer reveal, flag-for-review, pause/resume, and 85% readiness-goal scoring.',
    icon: <Target size={16} color="var(--purple)" style={{ flexShrink: 0 }} />,
  },
  {
    title: 'Local-First + Zero-Signup Secure Sync',
    description:
      'No accounts or tracking scripts. Progress saves instantly in your browser, with 1-click 100-bit SHA-256 Sync Key, Magic Link, and JSON backup across devices.',
    icon: <Cloud size={16} color="var(--light-blue)" style={{ flexShrink: 0 }} />,
  },
  {
    title: 'Offline PWA, 202 Services & ML Framework',
    description:
      'Installable offline study app paired with 202 Google Cloud service study sheets, active-recall Flashcards, and the 6-Pillar ML Decision Framework.',
    icon: <Layers size={16} color="var(--blue)" style={{ flexShrink: 0 }} />,
  },
];

const TECH_STACK_PILLS = [
  'React 19',
  'TypeScript',
  'Vite Offline-First PWA',
  'SM-2 Algorithm',
  'Convex (SHA-256 Sync + Rate Limit)',
  'DOMPurify',
  'Strict CSP Headers',
];

export default function AboutModal({ open, onClose }: AboutModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      className="modal-backdrop"
      role="presentation"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal-card about-modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="about-modal-title"
      >
        <div
          style={{
            display: 'flex',
            justifyContent: 'space-between',
            alignItems: 'center',
            marginBottom: '1rem',
            paddingBottom: '0.75rem',
            borderBottom: '1px solid var(--border-subtle)',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Info size={20} color="var(--blue)" />
            <h2 id="about-modal-title" style={{ margin: 0, fontSize: '1.15rem' }}>
              About &amp; Features
            </h2>
          </div>
          <button
            type="button"
            className="utility-btn"
            onClick={onClose}
            aria-label="Close about dialog"
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '1.05rem' }}>
          {/* 1) Creator & Credentials Card */}
          <div
            style={{
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-subtle)',
              borderRadius: 'var(--radius-sm)',
              padding: '0.9rem',
              display: 'flex',
              flexDirection: 'column',
              gap: '0.55rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', flexWrap: 'wrap' }}>
              <Award size={18} color="var(--green)" />
              <strong style={{ fontSize: '0.96rem' }}>Built by Mohd Azril Amil</strong>
              <span
                className="badge"
                style={{
                  background: 'var(--green-bg)',
                  color: 'var(--green)',
                  borderColor: 'var(--green-border)',
                }}
              >
                Google Cloud Certified PMLE (Dec 2026)
              </span>
            </div>

            <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap', marginTop: '0.2rem' }}>
              <a
                href={CREDLY_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="brutal-btn primary"
                style={{ fontSize: '0.82rem', padding: '0.4rem 0.75rem' }}
              >
                <ExternalLink size={14} />
                <span>Verify on Credly</span>
              </a>
              <a
                href={PORTFOLIO_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="brutal-btn"
                style={{ fontSize: '0.82rem', padding: '0.4rem 0.75rem' }}
              >
                <ExternalLink size={14} />
                <span>azril.io</span>
              </a>
              <a
                href={LINKEDIN_URL}
                target="_blank"
                rel="noopener noreferrer"
                className="brutal-btn"
                style={{ fontSize: '0.82rem', padding: '0.4rem 0.75rem' }}
              >
                <ExternalLink size={14} />
                <span>LinkedIn</span>
              </a>
            </div>
          </div>

          {/* 2) Why Study Here 2-column grid */}
          <div>
            <div className="section-eyebrow" style={{ marginBottom: '0.5rem' }}>
              Why Study Here
            </div>
            <div className="about-features-grid">
              {WHY_STUDY_HERE_FEATURES.map((feature) => (
                <div key={feature.title} className="about-feature-card">
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                    {feature.icon}
                    <strong style={{ fontSize: '0.86rem', color: 'var(--text-color)' }}>
                      {feature.title}
                    </strong>
                  </div>
                  <p
                    style={{
                      margin: 0,
                      fontSize: '0.79rem',
                      lineHeight: 1.45,
                      color: 'var(--text-muted)',
                    }}
                  >
                    {feature.description}
                  </p>
                </div>
              ))}
            </div>
          </div>

          {/* 3) Compact Tech Stack & Security pills */}
          <div>
            <div className="section-eyebrow" style={{ marginBottom: '0.5rem' }}>
              Tech Stack &amp; Security
            </div>
            <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.4rem' }}>
              {TECH_STACK_PILLS.map((pill) => (
                <span key={pill} className="about-tech-pill">
                  {pill}
                </span>
              ))}
            </div>
          </div>

          {/* 4) Independent study disclaimer */}
          <div
            style={{
              display: 'flex',
              alignItems: 'flex-start',
              gap: '0.5rem',
              padding: '0.75rem',
              borderRadius: 'var(--radius-sm)',
              background: 'var(--bg-subtle)',
              border: '1px solid var(--border-subtle)',
              fontSize: '0.8rem',
              color: 'var(--text-muted)',
            }}
          >
            <ShieldCheck size={16} color="var(--blue)" style={{ flexShrink: 0, marginTop: '2px' }} />
            <span>
              Independent community study resource. Not affiliated with or endorsed by Google Cloud.
            </span>
          </div>
        </div>
      </div>
    </div>
  );
}
