import { useState } from 'react';
import { ICON_COLORS } from '@/features/pages/pageIcons';

/** What the icon picker remembers on this machine: nothing here is needed to show a page. */
function useStored<T>(key: string, parse: (stored: string) => T, fallback: T) {
  const [value, setValue] = useState<T>(() => {
    try {
      const stored = window.localStorage.getItem(key);
      return stored === null ? fallback : parse(stored);
    } catch {
      return fallback;
    }
  });
  const set = (next: T) => {
    setValue(next);
    try {
      if (next === null) window.localStorage.removeItem(key);
      else window.localStorage.setItem(key, String(next));
    } catch {
      // Not being able to remember a preference is not worth interrupting anyone.
    }
  };
  return [value, set] as const;
}

export function useSkinTone() {
  return useStored(
    'notiva.skinTone',
    (stored) => {
      const tone = Number(stored);
      return tone >= 1 && tone <= 5 ? tone : 0;
    },
    0,
  );
}

export function useIconColor() {
  return useStored<string | null>(
    'notiva.iconColor',
    (stored) =>
      (ICON_COLORS as readonly string[]).includes(stored) || /^#[0-9a-f]{6}$/i.test(stored)
        ? stored
        : null,
    null,
  );
}

export function useAskColor() {
  return useStored('notiva.iconAsk', (stored) => stored === 'true', false);
}
