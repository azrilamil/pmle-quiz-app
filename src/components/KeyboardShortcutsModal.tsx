import { useEffect } from 'react';
import { Keyboard, X } from 'lucide-react';

interface KeyboardShortcutsModalProps {
  open: boolean;
  onClose: () => void;
}

const SHORTCUTS: Array<{ keys: string; description: string }> = [
  { keys: 'A - F', description: 'Select or toggle answer option A through F' },
  { keys: 'Shift + A - F', description: 'Strike through or eliminate an option' },
  { keys: 'Enter / Space', description: 'Submit multi-select choices or reveal solution' },
  { keys: '1 / 2 / 3 / 4', description: 'Grade SM-2 recall (1 Again, 2 Hard, 3 Good, 4 Easy)' },
  { keys: 'F', description: 'Bookmark or unbookmark current question (non-destructive)' },
  { keys: 'S', description: 'Skip current question in Study Mode' },
  { keys: '?', description: 'Open or close this keyboard shortcuts modal' },
];

export default function KeyboardShortcutsModal({ open, onClose }: KeyboardShortcutsModalProps) {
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
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="shortcuts-modal-title"
      >
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem', paddingBottom: '0.75rem', borderBottom: '1px solid var(--border-subtle)' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.55rem' }}>
            <Keyboard size={20} color="var(--blue)" />
            <h2 id="shortcuts-modal-title" style={{ margin: 0, fontSize: '1.15rem' }}>
              Keyboard Shortcuts
            </h2>
          </div>
          <button
            type="button"
            className="utility-btn"
            onClick={onClose}
            aria-label="Close keyboard shortcuts"
          >
            <X size={16} />
          </button>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '0.55rem' }}>
          {SHORTCUTS.map((item) => (
            <div
              key={item.keys}
              style={{
                display: 'flex',
                justifyContent: 'space-between',
                alignItems: 'center',
                gap: '0.75rem',
                padding: '0.55rem 0.75rem',
                background: 'var(--bg-subtle)',
                borderRadius: 'var(--radius-sm)',
                border: '1px solid var(--border-subtle)',
              }}
            >
              <span style={{ fontSize: '0.88rem', color: 'var(--text-color)' }}>{item.description}</span>
              <kbd className="key-hint" style={{ whiteSpace: 'nowrap', flexShrink: 0 }}>
                {item.keys}
              </kbd>
            </div>
          ))}
        </div>

        <div style={{ marginTop: '1rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
          Desktop tip: Right-click any answer option to quickly cross it out.
        </div>
      </div>
    </div>
  );
}
