export type ThemeMode = 'dark' | 'light';
export type FontScale = 'sm' | 'md' | 'lg';

export interface UiPreferences {
  theme: ThemeMode;
  fontScale: FontScale;
  shuffleOptions: boolean;
}

export const UI_PREFS_KEY = 'gcp_pmle_ui_prefs';

export const DEFAULT_UI_PREFERENCES: UiPreferences = {
  theme: 'dark',
  fontScale: 'md',
  shuffleOptions: false,
};

export const FONT_SCALE_VALUES: Record<FontScale, string> = {
  sm: '0.94',
  md: '1',
  lg: '1.12',
};

const THEME_COLORS: Record<ThemeMode, string> = {
  dark: '#1a1b26',
  light: '#f4f6fb',
};

export function getUiPreferences(): UiPreferences {
  try {
    const raw = localStorage.getItem(UI_PREFS_KEY);
    if (!raw) return { ...DEFAULT_UI_PREFERENCES };
    const parsed = JSON.parse(raw) as Partial<UiPreferences> | null;
    if (!parsed || typeof parsed !== 'object') return { ...DEFAULT_UI_PREFERENCES };
    const theme: ThemeMode = parsed.theme === 'light' ? 'light' : 'dark';
    const fontScale: FontScale =
      parsed.fontScale === 'sm' || parsed.fontScale === 'md' || parsed.fontScale === 'lg'
        ? parsed.fontScale
        : 'md';
    const shuffleOptions = typeof parsed.shuffleOptions === 'boolean' ? parsed.shuffleOptions : false;
    return { theme, fontScale, shuffleOptions };
  } catch {
    return { ...DEFAULT_UI_PREFERENCES };
  }
}

export function applyUiPreferences(prefs: UiPreferences): void {
  if (typeof document === 'undefined') return;
  const root = document.documentElement;
  root.setAttribute('data-theme', prefs.theme);
  root.setAttribute('data-font-scale', prefs.fontScale);
  root.style.setProperty('--reading-scale', FONT_SCALE_VALUES[prefs.fontScale]);

  let meta = document.querySelector('meta[name="theme-color"]');
  if (!meta && document.head) {
    meta = document.createElement('meta');
    meta.setAttribute('name', 'theme-color');
    document.head.appendChild(meta);
  }
  if (meta) {
    meta.setAttribute('content', THEME_COLORS[prefs.theme]);
  }
}

export function saveUiPreferences(prefs: UiPreferences): void {
  applyUiPreferences(prefs);
  try {
    localStorage.setItem(UI_PREFS_KEY, JSON.stringify(prefs));
  } catch {
    // Storage unavailable, ignore.
  }
}

export function stepFontScale(current: FontScale, direction: -1 | 1): FontScale {
  const order: FontScale[] = ['sm', 'md', 'lg'];
  const idx = order.indexOf(current);
  const nextIdx = Math.min(order.length - 1, Math.max(0, (idx === -1 ? 1 : idx) + direction));
  return order[nextIdx];
}
