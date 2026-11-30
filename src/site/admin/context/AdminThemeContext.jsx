/**
 * The website admin's theme: the application's own setting, shared with /app.
 *
 * Same storage key ("ims-theme"), same choices (dark, light or system) and the
 * same data-theme attribute on <html> that the shared design tokens read, so
 * switching the theme in the CRM switches it here too, and the other way
 * round (also live, between open tabs). public/admin-theme.js applies it
 * before the first paint.
 */
import { createContext, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useState } from 'react';

const STORAGE_KEY = 'ims-theme';
/** The admin's own setting before it shared the application's. Read once. */
const LEGACY_KEY = 'qaroo_admin_theme';
const CYCLE = { dark: 'light', light: 'system', system: 'dark' };
const THEME_COLOR = { dark: '#0b1020', light: '#f8f9fc' };

const isPreference = (value) => value === 'dark' || value === 'light' || value === 'system';

export function readPreference() {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (isPreference(stored)) return stored;
    const legacy = localStorage.getItem(LEGACY_KEY);
    if (legacy === 'dark' || legacy === 'light') return legacy;
  } catch {
    // Storage blocked: follow the system.
  }
  return 'system';
}

function systemTheme() {
  return window.matchMedia?.('(prefers-color-scheme: light)').matches ? 'light' : 'dark';
}

/** Puts a resolved theme on the page. */
export function applyTheme(resolved) {
  const root = document.documentElement;
  root.setAttribute('data-theme', resolved);
  // admin.css (the legacy layer) keys its dark rules on this class.
  document.body.classList.toggle('admin-dark', resolved === 'dark');
  // The public site's stylesheet paints these navy with !important; only an
  // inline !important beats that, so the canvas colour is set here.
  for (const el of [root, document.body, document.getElementById('root')]) {
    el?.style.setProperty('background', 'var(--ims-canvas)', 'important');
  }
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content', THEME_COLOR[resolved]);
}

const AdminThemeContext = createContext({
  preference: 'system',
  theme: 'dark',
  toggle: () => {},
  cycle: () => {},
  setPreference: () => {},
});

export function AdminThemeProvider({ children }) {
  const [preference, setPreferenceState] = useState(readPreference);
  const [system, setSystem] = useState(systemTheme);

  useEffect(() => {
    const query = window.matchMedia?.('(prefers-color-scheme: light)');
    if (!query) return undefined;
    const onChange = () => setSystem(query.matches ? 'light' : 'dark');
    query.addEventListener('change', onChange);
    return () => query.removeEventListener('change', onChange);
  }, []);

  // A theme chosen in the application (or another admin tab) applies here too.
  useEffect(() => {
    const onStorage = (event) => {
      if (event.key === STORAGE_KEY && isPreference(event.newValue)) setPreferenceState(event.newValue);
    };
    window.addEventListener('storage', onStorage);
    return () => window.removeEventListener('storage', onStorage);
  }, []);

  const theme = preference === 'system' ? system : preference;

  useLayoutEffect(() => {
    applyTheme(theme);
  }, [theme]);

  useEffect(() => () => document.body.classList.remove('admin-dark'), []);

  const setPreference = useCallback((next) => {
    setPreferenceState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // Not saved; still applies for this visit.
    }
  }, []);

  /** Dark -> light -> system, as the application's theme button. */
  const cycle = useCallback(() => setPreference(CYCLE[preference]), [preference, setPreference]);
  /** Straight to the other theme (the command palette's "Switch to ... theme"). */
  const toggle = useCallback(() => setPreference(theme === 'dark' ? 'light' : 'dark'), [theme, setPreference]);

  const value = useMemo(
    () => ({ preference, theme, toggle, cycle, setPreference }),
    [preference, theme, toggle, cycle, setPreference],
  );

  return <AdminThemeContext.Provider value={value}>{children}</AdminThemeContext.Provider>;
}

export const useAdminTheme = () => useContext(AdminThemeContext);
