import { resolvedColorScheme, usePreferences, type ColorScheme } from '@/lib/preferences';

/**
 * The colour scheme the app shows, for components that need it as a value
 * rather than through CSS: the theme chosen in the settings, or the system's.
 */
export function useColorScheme(): ColorScheme {
  return resolvedColorScheme(usePreferences().theme);
}
