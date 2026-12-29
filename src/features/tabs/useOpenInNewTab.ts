import { useNavigate, useParams } from '@tanstack/react-router';
import { useCallback, type MouseEvent } from 'react';
import { useTabStore } from './store';

/** Whether a click asks for a tab of its own: with Cmd or Ctrl, or the middle button. */
export const wantsNewTab = (event: MouseEvent) =>
  event.metaKey || event.ctrlKey || event.button === 1;

export function useOpenInNewTab() {
  const navigate = useNavigate();
  const { pageId } = useParams({ strict: false });

  return useCallback(
    (id: string) => {
      const tabs = useTabStore.getState();
      // The page in view is the tab the new one goes next to.
      if (pageId !== undefined) tabs.visit(pageId);
      tabs.open(id);
      void navigate({ to: '/page/$pageId', params: { pageId: id } });
    },
    [navigate, pageId],
  );
}
