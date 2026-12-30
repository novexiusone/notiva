import { useNavigate, useParams } from '@tanstack/react-router';
import { X } from 'lucide-react';
import { useEffect, useRef, type KeyboardEvent, type PointerEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { PageIcon } from '@/features/pages/PageIcon';
import { usePages } from '@/features/pages/api';
import type { Page } from '@/lib/commands';
import { cn } from '@/lib/utils';
import { useTabStore } from './store';

/** How far a pointer travels before a press on a tab is a drag. */
const DRAG_AFTER = 4;

/** The open pages, below the top bar. */
export function TabBar() {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pageId } = useParams({ strict: false });
  const pages = usePages();
  const ids = useTabStore((state) => state.ids);
  const list = useRef<HTMLDivElement>(null);
  const drag = useRef<{ id: string; x: number; moved: boolean } | null>(null);

  useEffect(() => {
    if (pageId !== undefined) useTabStore.getState().visit(pageId);
  }, [pageId]);

  // Deleted pages leave their tabs.
  useEffect(() => {
    if (!pages.data) return;
    const known = new Set(pages.data.map((page) => page.id));
    for (const id of useTabStore.getState().ids) {
      if (!known.has(id)) useTabStore.getState().close(id);
    }
  }, [pages.data, ids]);

  const tabs = ids.flatMap((id) => pages.data?.filter((page) => page.id === id) ?? []);

  const show = (id: string) => navigate({ to: '/page/$pageId', params: { pageId: id } });

  const close = (id: string) => {
    useTabStore.getState().close(id);
    if (id !== pageId) return;
    const next = useTabStore.getState().current;
    void (next === null ? navigate({ to: '/' }) : show(next));
  };

  useEffect(() => {
    const onKeyDown = (event: globalThis.KeyboardEvent) => {
      if (event.key !== 'Tab' || !event.ctrlKey) return;
      const { ids, current } = useTabStore.getState();
      if (ids.length < 2) return;
      event.preventDefault();
      const at = current === null ? 0 : ids.indexOf(current);
      const next = ids[(at + (event.shiftKey ? -1 : 1) + ids.length) % ids.length]!;
      void navigate({ to: '/page/$pageId', params: { pageId: next } });
    };
    window.addEventListener('keydown', onKeyDown, true);
    return () => window.removeEventListener('keydown', onKeyDown, true);
  }, [navigate]);

  if (tabs.length < 2) return null;

  const onKeyDown = (event: KeyboardEvent<HTMLButtonElement>, id: string, index: number) => {
    const by = event.key === 'ArrowLeft' ? -1 : event.key === 'ArrowRight' ? 1 : 0;
    if (by === 0) return;
    event.preventDefault();
    if (event.altKey) useTabStore.getState().move(id, index + by);
    else {
      const buttons = list.current?.querySelectorAll<HTMLButtonElement>('[role="tab"]');
      buttons?.[(index + by + tabs.length) % tabs.length]?.focus();
    }
  };

  const onPointerMove = (event: PointerEvent) => {
    const state = drag.current;
    if (!state || (!state.moved && Math.abs(event.clientX - state.x) < DRAG_AFTER)) return;
    state.moved = true;
    // The tab goes where the pointer is: past the middle of a neighbour.
    const boxes = [...(list.current?.children ?? [])].map((tab) => tab.getBoundingClientRect());
    const over = boxes.findIndex((box) => event.clientX < box.right);
    useTabStore.getState().move(state.id, over === -1 ? boxes.length - 1 : over);
  };

  return (
    <div
      ref={list}
      role="tablist"
      aria-label={t('tabs.label')}
      onPointerMove={onPointerMove}
      className="flex h-9 shrink-0 items-end gap-px overflow-x-auto border-b px-2 select-none"
    >
      {tabs.map((page: Page, index) => {
        const title = page.title || t('pages.untitled');
        const active = page.id === pageId;
        return (
          <div
            key={page.id}
            role="presentation"
            // The middle button closes, as in a browser.
            onAuxClick={(event) => event.button === 1 && close(page.id)}
            className={cn(
              'group motion-safe:animate-in motion-safe:fade-in-0 motion-safe:slide-in-from-left-2 flex h-8 w-44 min-w-24 shrink items-center rounded-t-md pr-1 text-sm duration-150',
              active
                ? 'bg-accent text-foreground'
                : 'text-muted-foreground hover:bg-accent/50 hover:text-foreground',
            )}
          >
            <button
              type="button"
              role="tab"
              aria-selected={active}
              tabIndex={active || (pageId === undefined && index === 0) ? 0 : -1}
              onPointerDown={(event) => {
                if (event.button !== 0) return;
                drag.current = { id: page.id, x: event.clientX, moved: false };
                event.currentTarget.setPointerCapture?.(event.pointerId);
              }}
              // Only the release of a press that started here shows the page: not the
              // middle button, and not a release after a neighbour has closed.
              onPointerUp={() => {
                const press = drag.current;
                drag.current = null;
                if (press && press.id === page.id && !press.moved) void show(page.id);
              }}
              // The keyboard's click has no pointer before it.
              onClick={(event) => event.detail === 0 && void show(page.id)}
              onKeyDown={(event) => onKeyDown(event, page.id, index)}
              className="focus-visible:ring-ring/60 flex h-full min-w-0 flex-1 items-center gap-1.5 rounded-t-md pl-2 outline-none focus-visible:ring-2"
            >
              <PageIcon page={page} size={14} className="shrink-0" />
              <span className="truncate">{title}</span>
            </button>
            <button
              type="button"
              aria-label={t('tabs.close', { title })}
              tabIndex={-1}
              onClick={() => close(page.id)}
              className={cn(
                'hover:bg-border flex size-5 shrink-0 items-center justify-center rounded-sm',
                !active && 'opacity-0 group-hover:opacity-100 focus-visible:opacity-100',
              )}
            >
              <X size={13} aria-hidden />
            </button>
          </div>
        );
      })}
    </div>
  );
}
