import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import { i18n } from '@/lib/i18n';
import {
  installPreferences,
  resolvedColorScheme,
  setLanguagePreference,
  setThemePreference,
  usePreferences,
} from '@/lib/preferences';

afterEach(() => {
  setThemePreference('system');
  setLanguagePreference('system');
});

describe('preferences', () => {
  it('follow the system until something is chosen', () => {
    window.localStorage.clear();
    installPreferences();
    const { result } = renderHook(() => usePreferences());
    expect(result.current).toEqual({ theme: 'system', language: 'system' });
    // The test environment reports a light system scheme.
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('apply a chosen theme at once and remember it', () => {
    const { result } = renderHook(() => usePreferences());
    act(() => setThemePreference('dark'));

    expect(result.current.theme).toBe('dark');
    expect(resolvedColorScheme()).toBe('dark');
    expect(document.documentElement.dataset.theme).toBe('dark');
    expect(window.localStorage.getItem('notiva.theme')).toBe('dark');

    act(() => setThemePreference('system'));
    expect(window.localStorage.getItem('notiva.theme')).toBeNull();
    expect(document.documentElement.dataset.theme).toBe('light');
  });

  it('switch the language at once and remember it', () => {
    act(() => setLanguagePreference('de'));
    expect(i18n.language).toBe('de');
    expect(document.documentElement.lang).toBe('de');
    expect(window.localStorage.getItem('notiva.language')).toBe('de');

    act(() => setLanguagePreference('system'));
    expect(i18n.language).toBe('en');
  });

  it('ignore a stored value it does not know', () => {
    window.localStorage.setItem('notiva.theme', 'sepia');
    window.localStorage.setItem('notiva.language', 'tlh');
    installPreferences();
    const { result } = renderHook(() => usePreferences());
    expect(result.current).toEqual({ theme: 'system', language: 'system' });
  });
});
