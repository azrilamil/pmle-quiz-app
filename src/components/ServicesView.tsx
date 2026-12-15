import { useState, useEffect } from 'react';
import servicesRaw from '../data/services.json';
import { Search, Sliders, Cloud } from 'lucide-react';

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

interface ServicesViewProps {
  preSelectedServiceId: string | null;
  onClearPreSelected: () => void;
}

const services = servicesRaw as Service[];
const categories = ['all', ...Array.from(new Set(services.map((s) => s.category)))];

export default function ServicesView({ preSelectedServiceId, onClearPreSelected }: ServicesViewProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('all');
  const [selectedId, setSelectedId] = useState<string | null>(preSelectedServiceId);
  const [mobileShowDetail, setMobileShowDetail] = useState<boolean>(Boolean(preSelectedServiceId));

  const [prevPreSelected, setPrevPreSelected] = useState<string | null>(preSelectedServiceId);
  if (preSelectedServiceId !== prevPreSelected) {
    setPrevPreSelected(preSelectedServiceId);
    if (preSelectedServiceId) {
      setSelectedId(preSelectedServiceId);
      setMobileShowDetail(true);
    }
  }

  useEffect(() => {
    if (preSelectedServiceId) onClearPreSelected();
  }, [preSelectedServiceId, onClearPreSelected]);

  const [loaded, setLoaded] = useState<{ id: string; detail: ServiceDetail | null } | null>(null);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    fetch(`/data/details/${selectedId}.json`)
      .then((res) => {
        if (!res.ok) {
          throw new Error('Failed to fetch details');
        }
        return res.json();
      })
      .then((data: ServiceDetail) => {
        if (!cancelled) setLoaded({ id: selectedId, detail: data });
      })
      .catch((err) => {
        console.error(err);
        if (!cancelled) setLoaded({ id: selectedId, detail: null });
      });
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const detail = selectedId && loaded?.id === selectedId ? loaded.detail : null;
  const loading = Boolean(selectedId) && loaded?.id !== selectedId;

  const filteredServices = services.filter((s) => {
    const matchesSearch =
      s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.description.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
      s.architecturalCategory.toLowerCase().includes(searchQuery.toLowerCase());

    const matchesCategory = selectedCategory === 'all' || s.category === selectedCategory;

    return matchesSearch && matchesCategory;
  });

  const activeService = services.find((s) => s.id === selectedId);

  return (
    <div className="services-view-root" style={{ display: 'grid', gridTemplateColumns: 'minmax(0, 1fr)', gap: '1.25rem', width: '100%' }}>
      {/* Search and Filters */}
      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
        <div style={{ position: 'relative', width: '100%' }}>
          <input
            type="text"
            enterKeyHint="search"
            aria-label="Search services"
            className="app-input"
            placeholder={`Search all ${services.length} Google Cloud & Agent Platform offerings...`}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ paddingRight: '2.4rem' }}
          />
          <Search
            size={16}
            color="var(--text-muted)"
            style={{ position: 'absolute', right: '12px', top: '50%', transform: 'translateY(-50%)' }}
          />
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
          <Sliders size={16} color="var(--text-muted)" />
          <select
            aria-label="Filter by category"
            className="app-select"
            value={selectedCategory}
            onChange={(e) => setSelectedCategory(e.target.value)}
            style={{ flex: 1 }}
          >
            {categories.map((cat) => (
              <option key={cat} value={cat}>
                {cat === 'all' ? 'All Categories' : cat}
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* Main Split Layout */}
      <div
        className={`services-split-layout ${mobileShowDetail && activeService ? 'mobile-detail-open' : 'mobile-list-open'}`}
      >
        {/* Left List */}
        <div
          className="services-list-pane"
          style={{
            maxHeight: '600px',
            overflowY: 'auto',
            border: '1px solid var(--border-subtle)',
            borderRadius: 'var(--border-radius)',
            background: 'var(--card-bg)',
            display: 'flex',
            flexDirection: 'column',
          }}
        >
          <div
            className="section-eyebrow"
            style={{
              padding: '0.65rem 0.85rem',
              background: 'var(--bg-subtle)',
              borderBottom: '1px solid var(--border-subtle)',
            }}
          >
            Offerings List ({filteredServices.length})
          </div>
          {filteredServices.length === 0 ? (
            <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.88rem' }}>
              No services match your filters.
            </div>
          ) : (
            filteredServices.map((s) => {
              const isActive = selectedId === s.id;
              return (
                <button
                  key={s.id}
                  type="button"
                  onClick={() => {
                    setSelectedId(s.id);
                    setMobileShowDetail(true);
                  }}
                  style={{
                    textAlign: 'left',
                    padding: '0.7rem 0.85rem',
                    background: isActive ? 'var(--blue-bg)' : 'transparent',
                    color: isActive ? 'var(--blue)' : 'var(--text-color)',
                    border: 'none',
                    borderLeft: isActive ? '3px solid var(--blue)' : '3px solid transparent',
                    borderBottom: '1px solid var(--border-subtle)',
                    cursor: 'pointer',
                    fontFamily: 'inherit',
                    transition: 'background-color 0.12s ease',
                  }}
                >
                  <div style={{ fontWeight: 700, fontSize: '0.88rem' }}>{s.name}</div>
                  <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '2px' }}>
                    {s.architecturalCategory}
                  </div>
                </button>
              );
            })
          )}
        </div>

        {/* Right Details Panel */}
        <div className="services-detail-pane" style={{ minHeight: '300px' }}>
          {!activeService ? (
            <div
              className="surface-card"
              style={{
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                justifyContent: 'center',
                minHeight: '300px',
                textAlign: 'center',
              }}
            >
              <Cloud size={44} color="var(--text-muted)" style={{ opacity: 0.6, marginBottom: '0.85rem' }} />
              <div style={{ fontWeight: 700, fontSize: '1.02rem' }}>Select a GCP service</div>
              <div style={{ fontSize: '0.85rem', color: 'var(--text-muted)', marginTop: '4px', maxWidth: '380px' }}>
                Click on a service from the list to view its high-yield study sheet, use-case scenarios, and CLI commands.
              </div>
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
              <button
                type="button"
                className="brutal-btn mobile-back-btn"
                onClick={() => setMobileShowDetail(false)}
              >
                ← All Services
              </button>

              <div className="surface-card" style={{ borderLeft: '4px solid var(--blue)' }}>
                <h3 style={{ fontSize: '1.3rem', margin: '0 0 0.55rem 0' }}>{activeService.name}</h3>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: '0.45rem', marginBottom: '0.75rem' }}>
                  <span className="badge" style={{ color: 'var(--text-muted)' }}>
                    {activeService.category}
                  </span>
                  <span className="badge" style={{ color: 'var(--blue)', background: 'var(--blue-bg)', borderColor: 'transparent' }}>
                    {activeService.architecturalCategory}
                  </span>
                </div>
                <p style={{ margin: 0, fontSize: '0.92rem', color: 'var(--text-color)', lineHeight: 1.6 }}>
                  {activeService.description}
                </p>
              </div>

              {loading ? (
                <div style={{ padding: '2.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.9rem' }}>
                  Loading study sheet details...
                </div>
              ) : detail ? (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
                  {detail.keyPoints && detail.keyPoints.length > 0 && (
                    <div className="surface-card">
                      <h4 style={{ fontSize: '0.95rem', margin: '0 0 0.7rem 0', color: 'var(--blue)' }}>
                        Key Exam Points
                      </h4>
                      <ul style={{ paddingLeft: '1.2rem', margin: 0, fontSize: '0.88rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                        {detail.keyPoints.map((pt, idx) => (
                          <li key={idx}>{pt}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {detail.scenarios && detail.scenarios.length > 0 && (
                    <div className="surface-card">
                      <h4 style={{ fontSize: '0.95rem', margin: '0 0 0.7rem 0', color: 'var(--green)' }}>
                        Use-Case Scenarios
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                        {detail.scenarios.map((sc, idx) => (
                          <div
                            key={idx}
                            style={{
                              fontSize: '0.85rem',
                              borderBottom: idx < detail.scenarios.length - 1 ? '1px solid var(--border-subtle)' : 'none',
                              paddingBottom: idx < detail.scenarios.length - 1 ? '0.65rem' : 0,
                            }}
                          >
                            <div style={{ fontWeight: 700, marginBottom: '2px' }}>Scenario: {sc.scenario}</div>
                            <div style={{ color: 'var(--green)' }}>Solution: {sc.solution}</div>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {detail.commands && detail.commands.length > 0 && (
                    <div className="surface-card">
                      <h4 style={{ fontSize: '0.95rem', margin: '0 0 0.7rem 0', color: 'var(--purple)' }}>
                        CLI Commands
                      </h4>
                      <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                        {detail.commands.map((cmd, idx) => (
                          <div key={idx} style={{ display: 'flex', flexDirection: 'column', gap: '0.3rem' }}>
                            <div style={{ fontSize: '0.82rem', fontWeight: 700 }}>{cmd.description}</div>
                            <pre
                              style={{
                                margin: 0,
                                padding: '0.6rem 0.85rem',
                                background: 'var(--code-bg)',
                                borderRadius: 'var(--radius-sm)',
                                border: '1px solid var(--border-subtle)',
                                overflowX: 'auto',
                                fontSize: '0.78rem',
                                color: 'var(--code-text)',
                              }}
                            >
                              <code>{cmd.command}</code>
                            </pre>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ) : null}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
