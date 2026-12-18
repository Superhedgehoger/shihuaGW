export type ThemePreference = 'light' | 'dark' | 'system';

const SETTINGS_KEY = 'shihua_app_settings';
const SYSTEM_THEME_QUERY = '(prefers-color-scheme: dark)';
let initialized = false;

function isThemePreference(value: unknown): value is ThemePreference {
  return value === 'light' || value === 'dark' || value === 'system';
}

function readThemePreference(): ThemePreference {
  try {
    const settings = JSON.parse(localStorage.getItem(SETTINGS_KEY) || '{}');
    return isThemePreference(settings.theme) ? settings.theme : 'system';
  } catch {
    return 'system';
  }
}

function getSystemTheme(): 'light' | 'dark' {
  return window.matchMedia(SYSTEM_THEME_QUERY).matches ? 'dark' : 'light';
}

export function applyTheme(preference: ThemePreference = readThemePreference()): void {
  if (typeof document === 'undefined') return;
  const selectedPreference = isThemePreference(preference) ? preference : 'system';
  const theme = selectedPreference === 'system' ? getSystemTheme() : selectedPreference;
  document.documentElement.dataset.theme = theme;
}

export function initializeTheme(): void {
  if (typeof window === 'undefined' || initialized) return;
  initialized = true;

  const mediaQuery = window.matchMedia(SYSTEM_THEME_QUERY);
  const updateSystemTheme = () => {
    if (readThemePreference() === 'system') applyTheme('system');
  };

  if (typeof mediaQuery.addEventListener === 'function') {
    mediaQuery.addEventListener('change', updateSystemTheme);
  } else {
    mediaQuery.addListener(updateSystemTheme);
  }

  window.addEventListener('storage', event => {
    if (event.key === SETTINGS_KEY || event.key === null) applyTheme();
  });

  applyTheme();
}
