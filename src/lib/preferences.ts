import { useSyncExternalStore } from 'react';
import { commands } from '@/lib/commands';
import { detectLanguage, i18n, supportedLanguages, type Language } from '@/lib/i18n';

/**
 * Preferences of this device: the theme and the language. They are kept in
 * local storage, apply at once and default to following the system.
 */

export const themePreferences = ['system', 'light', 'dark'] as const;
export type ThemePreference = (typeof themePreferences)[number];
export type LanguagePreference = 'system' | Language;
export type ColorScheme = 'light' | 'dark';

export type Preferences = { theme: ThemePreference; language: LanguagePreference };

const THEME = 'notiva.theme';
const LANGUAGE = 'notiva.language';
const DARK_QUERY = '(prefers-color-scheme: dark)';

function read(key: string): string | null {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
}

function write(key: string, value: string) {
  try {
    if (value === 'system') window.localStorage.removeItem(key);
    else window.localStorage.setItem(key, value);
  } catch {
    // The choice still applies until the app is closed.
  }
}

function storedTheme(): ThemePreference {
  const value = read(THEME);
  return themePreferences.find((theme) => theme === value) ?? 'system';
}

function storedLanguage(): LanguagePreference {
  const value = read(LANGUAGE);
  return supportedLanguages.find((language) => language === value) ?? 'system';
}

let current: Preferences = { theme: storedTheme(), language: storedLanguage() };
const listeners = new Set<() => void>();

function systemScheme(): ColorScheme {
  return window.matchMedia?.(DARK_QUERY).matches ? 'dark' : 'light';
}

/** The colour scheme the app shows: the chosen one, or the system's. */
export function resolvedColorScheme(theme: ThemePreference = current.theme): ColorScheme {
  return theme === 'system' ? systemScheme() : theme;
}

function applyTheme() {
  const scheme = resolvedColorScheme();
  document.documentElement.dataset.theme = scheme;
  document.documentElement.style.colorScheme = scheme;
  // The native window follows too: the macOS window buttons and the title bar
  // on Windows and Linux. `null` hands it back to the system.
  commands.setWindowTheme(current.theme === 'system' ? null : current.theme);
}

function applyLanguage() {
  const language =
    current.language === 'system' ? detectLanguage(navigator.languages) : current.language;
  document.documentElement.lang = language;
  if (i18n.language !== language) void i18n.changeLanguage(language);
}

function update(next: Preferences) {
  current = next;
  for (const listener of listeners) listener();
}

export function setThemePreference(theme: ThemePreference) {
  write(THEME, theme);
  update({ ...current, theme });
  applyTheme();
}

export function setLanguagePreference(language: LanguagePreference) {
  write(LANGUAGE, language);
  update({ ...current, language });
  applyLanguage();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function usePreferences(): Preferences {
  return useSyncExternalStore(subscribe, () => current);
}

/** Applies the stored preferences and follows the system while a choice is `system`. */
export function installPreferences() {
  current = { theme: storedTheme(), language: storedLanguage() };
  applyTheme();
  applyLanguage();
  window.matchMedia?.(DARK_QUERY).addEventListener('change', () => {
    if (current.theme !== 'system') return;
    applyTheme();
    // Components that read the scheme as a value re-render.
    update({ ...current });
  });
  window.addEventListener('languagechange', () => {
    if (current.language === 'system') applyLanguage();
  });
}
