import { useState } from 'react';
import { corePrinciples, pillars, crossPillars } from '../data/wafData';
import {
  AlertCircle,
  Award,
  BookOpen,
  ChevronDown,
  ChevronUp,
  Cpu,
  Database,
  GitBranch,
  Info,
  Layers,
  Server,
  ShieldCheck,
  Sparkles,
} from 'lucide-react';

export default function WafView() {
  const [activeSubTab, setActiveSubTab] = useState<'pillars' | 'principles' | 'perspectives'>('pillars');
  const [activePillarId, setActivePillarId] = useState<string>(pillars[0].id);
  const [activePerspectiveId, setActivePerspectiveId] = useState<string>(crossPillars[0].id);
  const [expandedRecs, setExpandedRecs] = useState<Record<string, boolean>>({});

  const toggleRec = (key: string) => {
    setExpandedRecs((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const activePillar = pillars.find((p) => p.id === activePillarId) || pillars[0];
  const activePerspective = crossPillars.find((cp) => cp.id === activePerspectiveId) || crossPillars[0];

  const allActiveExpanded =
    activePillar.focusAreas.length > 0 &&
    activePillar.focusAreas.every((_, idx) => Boolean(expandedRecs[`${activePillar.id}-${idx}`]));

  const toggleAllActiveRecs = () => {
    const nextState = !allActiveExpanded;
    setExpandedRecs((prev) => {
      const updated = { ...prev };
      activePillar.focusAreas.forEach((_, idx) => {
        updated[`${activePillar.id}-${idx}`] = nextState;
      });
      return updated;
    });
  };

  const getPillarIcon = (id: string, size = 18) => {
    switch (id) {
      case 'section-1-low-code':
        return <Sparkles size={size} color="var(--blue)" />;
      case 'section-2-data-collab':
        return <Database size={size} color="var(--green)" />;
      case 'section-3-scaling-training':
        return <Cpu size={size} color="var(--yellow)" />;
      case 'section-4-serving-scaling':
        return <Server size={size} color="var(--purple)" />;
      case 'section-5-mlops-pipelines':
        return <GitBranch size={size} color="var(--red)" />;
      case 'section-6-monitoring-security':
        return <ShieldCheck size={size} color="var(--light-blue)" />;
      default:
        return <Award size={size} />;
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '1.25rem', width: '100%' }}>
      {/* Hero card */}
      <div className="surface-card" style={{ borderLeft: '4px solid var(--blue)' }}>
        <h2 style={{ fontSize: '1.45rem', margin: '0 0 0.45rem 0', display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
          <Layers size={24} color="var(--blue)" />
          <span>PMLE Architecture & Decision Framework</span>
        </h2>
        <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--text-muted)' }}>
          Aligned to the June 1, 2026 Google Cloud Professional Machine Learning Engineer (PR000269) exam guide: 6 official sections, core principles, and cross-domain decision guides.
        </p>
      </div>

      {/* Sub tabs navigation */}
      <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
        <button
          type="button"
          className={`brutal-btn ${activeSubTab === 'pillars' ? 'primary' : ''}`}
          onClick={() => setActiveSubTab('pillars')}
          style={{ flex: 1 }}
        >
          The 6 Pillars
        </button>
        <button
          type="button"
          className={`brutal-btn ${activeSubTab === 'principles' ? 'primary' : ''}`}
          onClick={() => setActiveSubTab('principles')}
          style={{ flex: 1 }}
        >
          Core Principles
        </button>
        <button
          type="button"
          className={`brutal-btn ${activeSubTab === 'perspectives' ? 'primary' : ''}`}
          onClick={() => setActiveSubTab('perspectives')}
          style={{ flex: 1 }}
        >
          Perspectives
        </button>
      </div>

      {activeSubTab === 'principles' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fill, minmax(280px, 1fr))', gap: '1rem' }}>
          {corePrinciples.map((pr) => (
            <div key={pr.id} className="surface-card" style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem', borderTop: '3px solid var(--blue)' }}>
              <h3 style={{ fontSize: '1.08rem', margin: 0, color: 'var(--blue)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <BookOpen size={17} />
                <span>{pr.title}</span>
              </h3>
              <p style={{ fontSize: '0.88rem', margin: 0, fontWeight: 600 }}>{pr.summary}</p>
              <ul style={{ paddingLeft: '1.15rem', margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {pr.points.map((pt, idx) => (
                  <li key={idx}>{pt}</li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {activeSubTab === 'pillars' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1.15rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {pillars.map((p) => (
              <button
                key={p.id}
                type="button"
                className={`brutal-btn ${activePillarId === p.id ? 'primary' : ''}`}
                onClick={() => setActivePillarId(p.id)}
              >
                {getPillarIcon(p.id, 15)}
                <span>{p.title}</span>
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div className="surface-card" style={{ background: 'var(--bg-subtle)' }}>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', marginBottom: '0.5rem' }}>
                {getPillarIcon(activePillar.id, 22)}
                <h3 style={{ fontSize: '1.25rem', margin: 0 }}>{activePillar.title}</h3>
              </div>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)' }}>{activePillar.description}</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '0.75rem', flexWrap: 'wrap', marginTop: '0.25rem' }}>
                <h4 style={{ fontSize: '1rem', margin: 0, display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                  <Info size={16} color="var(--blue)" />
                  <span>Focus Areas & Recommendations</span>
                </h4>
                <button
                  type="button"
                  className="utility-btn"
                  onClick={toggleAllActiveRecs}
                  style={{ fontSize: '0.78rem', padding: '0.3rem 0.65rem' }}
                >
                  {allActiveExpanded ? 'Collapse All' : 'Expand All'}
                </button>
              </div>

              {activePillar.focusAreas.map((area, idx) => {
                const recKey = `${activePillar.id}-${idx}`;
                const isExpanded = !!expandedRecs[recKey];
                return (
                  <div
                    key={idx}
                    style={{
                      border: '1px solid var(--border-subtle)',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--card-bg)',
                      overflow: 'hidden',
                    }}
                  >
                    <button
                      type="button"
                      onClick={() => toggleRec(recKey)}
                      aria-expanded={isExpanded}
                      style={{
                        width: '100%',
                        textAlign: 'left',
                        padding: '0.85rem 1rem',
                        background: 'transparent',
                        border: 'none',
                        color: 'var(--text-color)',
                        cursor: 'pointer',
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        gap: '0.75rem',
                      }}
                    >
                      <div>
                        <div style={{ fontWeight: 700, fontSize: '0.94rem' }}>{area.title}</div>
                        <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)', marginTop: '2px' }}>{area.description}</div>
                      </div>
                      {isExpanded ? <ChevronUp size={17} /> : <ChevronDown size={17} />}
                    </button>

                    {isExpanded && (
                      <div style={{ padding: '0.85rem 1rem', borderTop: '1px solid var(--border-subtle)', background: 'var(--bg-subtle)' }}>
                        <ul style={{ paddingLeft: '1.2rem', margin: 0, fontSize: '0.85rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                          {area.recommendations.map((rec, rIdx) => (
                            <li key={rIdx}>{rec}</li>
                          ))}
                        </ul>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>

            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(240px, 1fr))', gap: '0.9rem' }}>
              <div className="surface-card" style={{ borderTop: '3px solid var(--green)' }}>
                <h4 style={{ fontSize: '0.94rem', margin: '0 0 0.6rem 0', color: 'var(--green)' }}>Google Responsibility</h4>
                <ul style={{ paddingLeft: '1.15rem', margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {activePillar.sharedFate.google.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>

              <div className="surface-card" style={{ borderTop: '3px solid var(--blue)' }}>
                <h4 style={{ fontSize: '0.94rem', margin: '0 0 0.6rem 0', color: 'var(--blue)' }}>Your Responsibility</h4>
                <ul style={{ paddingLeft: '1.15rem', margin: 0, fontSize: '0.84rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                  {activePillar.sharedFate.customer.map((item, idx) => (
                    <li key={idx}>{item}</li>
                  ))}
                </ul>
              </div>
            </div>

            <div className="surface-card" style={{ borderColor: 'var(--yellow)', background: 'var(--yellow-bg)' }}>
              <h4 style={{ fontSize: '0.95rem', margin: '0 0 0.65rem 0', color: 'var(--yellow)', display: 'flex', alignItems: 'center', gap: '0.45rem' }}>
                <AlertCircle size={16} />
                <span>GCP PMLE Exam High-Yield Takeaways</span>
              </h4>
              <ul style={{ paddingLeft: '1.15rem', margin: 0, fontSize: '0.86rem', display: 'flex', flexDirection: 'column', gap: '0.4rem' }}>
                {activePillar.examInsights.map((insight, idx) => (
                  <li key={idx}>{insight}</li>
                ))}
              </ul>
            </div>
          </div>
        </div>
      )}

      {activeSubTab === 'perspectives' && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr', gap: '1rem' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.5rem' }}>
            {crossPillars.map((cp) => (
              <button
                key={cp.id}
                type="button"
                className={`brutal-btn ${activePerspectiveId === cp.id ? 'primary' : ''}`}
                onClick={() => setActivePerspectiveId(cp.id)}
              >
                <span>{cp.title}</span>
              </button>
            ))}
          </div>

          <div style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
            <div className="surface-card" style={{ borderLeft: '4px solid var(--purple)' }}>
              <h3 style={{ fontSize: '1.2rem', margin: '0 0 0.45rem 0', color: 'var(--purple)' }}>{activePerspective.title}</h3>
              <p style={{ margin: 0, fontSize: '0.9rem', color: 'var(--text-muted)' }}>{activePerspective.description}</p>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              <h4 style={{ fontSize: '0.98rem', margin: 0 }}>Guidelines & Insights</h4>
              {activePerspective.insights.map((insight, idx) => {
                const parts = insight.split(': ');
                return (
                  <div
                    key={idx}
                    style={{
                      border: '1px solid var(--border-subtle)',
                      padding: '0.85rem 1rem',
                      borderRadius: 'var(--radius-sm)',
                      background: 'var(--card-bg)',
                    }}
                  >
                    {parts.length > 1 ? (
                      <>
                        <div style={{ fontSize: '0.88rem', fontWeight: 700, color: 'var(--purple)', marginBottom: '0.25rem' }}>
                          {parts[0].replace(/\*\*/g, '')}
                        </div>
                        <div style={{ fontSize: '0.86rem', color: 'var(--text-color)' }}>{parts.slice(1).join(': ')}</div>
                      </>
                    ) : (
                      <div style={{ fontSize: '0.86rem' }}>{insight}</div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
