import { act, render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { AdminThemeProvider, readPreference, useAdminTheme } from './AdminThemeContext.jsx';

function Probe() {
  const { preference, theme, cycle, toggle } = useAdminTheme();
  return (
    <div>
      <p data-testid="state">{`${preference}/${theme}`}</p>
      <button type="button" onClick={cycle}>cycle</button>
      <button type="button" onClick={toggle}>toggle</button>
    </div>
  );
}

const state = () => screen.getByTestId('state').textContent;

describe('website admin theme: the application setting, shared', () => {
  it('reads the application key first, then the old admin key, else the system', () => {
    expect(readPreference()).toBe('system');
    localStorage.setItem('qaroo_admin_theme', 'light');
    expect(readPreference()).toBe('light');
    localStorage.setItem('ims-theme', 'dark');
    expect(readPreference()).toBe('dark');
    localStorage.setItem('ims-theme', 'nonsense');
    expect(readPreference()).toBe('light');
  });

  it('puts the theme on <html> for the shared tokens, and the class admin.css keys on', () => {
    localStorage.setItem('ims-theme', 'light');
    render(
      <AdminThemeProvider>
        <Probe />
      </AdminThemeProvider>,
    );
    expect(state()).toBe('light/light');
    expect(document.documentElement.getAttribute('data-theme')).toBe('light');
    expect(document.body.classList.contains('admin-dark')).toBe(false);

    act(() => screen.getByText('toggle').click());
    expect(state()).toBe('dark/dark');
    expect(document.documentElement.getAttribute('data-theme')).toBe('dark');
    expect(document.body.classList.contains('admin-dark')).toBe(true);
    // Saved under the application's key, so /app opens in the same theme.
    expect(localStorage.getItem('ims-theme')).toBe('dark');
  });

  it('cycles dark, light, system like the application theme button', () => {
    localStorage.setItem('ims-theme', 'dark');
    render(
      <AdminThemeProvider>
        <Probe />
      </AdminThemeProvider>,
    );
    act(() => screen.getByText('cycle').click());
    expect(state()).toBe('light/light');
    act(() => screen.getByText('cycle').click());
    // jsdom has no matchMedia: "system" resolves to the application's default, dark.
    expect(state()).toBe('system/dark');
    act(() => screen.getByText('cycle').click());
    expect(state()).toBe('dark/dark');
  });

  it('follows a theme chosen in the application in another tab', () => {
    localStorage.setItem('ims-theme', 'dark');
    render(
      <AdminThemeProvider>
        <Probe />
      </AdminThemeProvider>,
    );
    act(() => {
      window.dispatchEvent(new StorageEvent('storage', { key: 'ims-theme', newValue: 'light' }));
    });
    expect(state()).toBe('light/light');
  });
});
