import { Sun, Moon, Shuffle, HelpCircle } from 'lucide-react';
import { stepFontScale, type UiPreferences } from '../utils/preferences';

interface UtilityControlsProps {
  prefs: UiPreferences;
  onUpdatePrefs: (next: UiPreferences) => void;
  onOpenShortcuts: () => void;
  compact?: boolean;
  hideFontScale?: boolean;
  hideShuffle?: boolean;
  hideShortcuts?: boolean;
}

export default function UtilityControls({
  prefs,
  onUpdatePrefs,
  onOpenShortcuts,
  compact = false,
  hideFontScale = false,
  hideShuffle = false,
  hideShortcuts = false,
}: UtilityControlsProps) {
  const toggleTheme = () => {
    onUpdatePrefs({
      ...prefs,
      theme: prefs.theme === 'dark' ? 'light' : 'dark',
    });
  };

  const adjustScale = (direction: -1 | 1) => {
    onUpdatePrefs({
      ...prefs,
      fontScale: stepFontScale(prefs.fontScale, direction),
    });
  };

  const toggleShuffle = () => {
    onUpdatePrefs({
      ...prefs,
      shuffleOptions: !prefs.shuffleOptions,
    });
  };

  return (
    <div className="utility-controls" role="group" aria-label="Display and study preferences">
      <button
        type="button"
        className="utility-btn"
        onClick={toggleTheme}
        aria-label={prefs.theme === 'dark' ? 'Switch to light theme' : 'Switch to dark theme'}
        title={prefs.theme === 'dark' ? 'Switch to Light theme' : 'Switch to Dark theme'}
      >
        {prefs.theme === 'dark' ? <Sun size={15} /> : <Moon size={15} />}
        {!compact && <span className="utility-label-wide">{prefs.theme === 'dark' ? 'Light' : 'Dark'}</span>}
      </button>

      {!hideFontScale && (
        <>
          <button
            type="button"
            className="utility-btn"
            onClick={() => adjustScale(-1)}
            disabled={prefs.fontScale === 'sm'}
            aria-label="Decrease reading font size"
            title="Decrease reading text size (A-)"
          >
            A-
          </button>

          <button
            type="button"
            className="utility-btn"
            onClick={() => adjustScale(1)}
            disabled={prefs.fontScale === 'lg'}
            aria-label="Increase reading font size"
            title="Increase reading text size (A+)"
          >
            A+
          </button>
        </>
      )}

      {!hideShuffle && (
        <button
          type="button"
          className={`utility-btn ${prefs.shuffleOptions ? 'active' : ''}`}
          onClick={toggleShuffle}
          aria-pressed={prefs.shuffleOptions}
          aria-label="Toggle option shuffling"
          title={prefs.shuffleOptions ? 'Option shuffling enabled' : 'Shuffle answer options'}
        >
          <Shuffle size={14} />
          {!compact && <span className="utility-label-wide">Shuffle</span>}
        </button>
      )}

      {!hideShortcuts && (
        <button
          type="button"
          className="utility-btn"
          onClick={onOpenShortcuts}
          aria-label="Keyboard shortcuts"
          title="Keyboard shortcuts (?)"
        >
          <HelpCircle size={15} />
          {!compact && <span className="mobile-hide">?</span>}
        </button>
      )}
    </div>
  );
}
