import { useParams } from '@tanstack/react-router';
import { useEffect, useRef } from 'react';

/** Fades the content in when another page is shown, without creating it anew. */
export function useFadeOnPageChange() {
  const { pageId } = useParams({ strict: false });
  const content = useRef<HTMLDivElement>(null);
  const shown = useRef(pageId);

  useEffect(() => {
    if (shown.current === pageId) return;
    shown.current = pageId;
    if (window.matchMedia?.('(prefers-reduced-motion: reduce)').matches) return;
    content.current?.animate?.([{ opacity: 0.2 }, { opacity: 1 }], {
      duration: 150,
      easing: 'ease-out',
    });
  }, [pageId]);

  return content;
}
