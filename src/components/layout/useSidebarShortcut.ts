import { useEffect } from 'react';

/** Calls `onTrigger` when Cmd+\ (Ctrl+\ outside macOS) is pressed anywhere in the app. */
export function useSidebarShortcut(onTrigger: () => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === '\\') {
        event.preventDefault();
        onTrigger();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onTrigger]);
}
