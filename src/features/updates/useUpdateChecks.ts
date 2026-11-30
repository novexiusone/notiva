import { useEffect } from 'react';
import { checkForUpdates, useAutoCheck } from '@/features/updates/updates';

/** A moment after start, so the first check does not compete with loading the pages. */
const FIRST_CHECK = 5_000;
/** Again every few hours for an app that stays open. */
const INTERVAL = 6 * 60 * 60 * 1000;

/** Looks for updates on start and now and then, unless that is turned off. */
export function useUpdateChecks() {
  const enabled = useAutoCheck();
  useEffect(() => {
    if (!enabled) return;
    const first = window.setTimeout(() => void checkForUpdates(), FIRST_CHECK);
    const repeat = window.setInterval(() => void checkForUpdates(), INTERVAL);
    return () => {
      window.clearTimeout(first);
      window.clearInterval(repeat);
    };
  }, [enabled]);
}
