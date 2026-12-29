import { useQueryClient } from '@tanstack/react-query';
import { useContext, useRef, useState, type RefObject } from 'react';
import { useTranslation } from 'react-i18next';
import { databaseKeys } from '@/features/databases/api';
import {
  RowDestinationContext,
  type DropAnchor,
  type Point,
} from '@/features/databases/rowDestination';
import { usePages } from '@/features/pages/api';
import { pagesKey } from '@/features/pages/queryKeys';
import { commands, type Database, type Row } from '@/lib/commands';
import { rowLines } from './rowLines';

type Move = { rowId: string; anchor: DropAnchor | null };

/** Moving rows out of one table: by dragging them into the page, or from their menu. */
export function useRowOut(database: Database, rows: Row[], table: RefObject<HTMLElement | null>) {
  const { t, i18n } = useTranslation();
  const destination = useContext(RowDestinationContext);
  const pages = usePages().data ?? [];
  const queryClient = useQueryClient();
  const databaseId = database.page.id;
  /** Waiting for the answer to the confirmation; `linked` rows point at it. */
  const [asked, setAsked] = useState<(Move & { linked: number }) | null>(null);
  const [failed, setFailed] = useState(false);
  const busy = useRef(false);

  const target = destination ? destination.pageId : database.page.parentId;
  const targetPage = pages.find((page) => page.id === target);
  const available = destination ? destination.canReceive : (targetPage?.lock ?? 'none') === 'none';

  const run = async ({ rowId, anchor }: Move) => {
    const row = rows.find((candidate) => candidate.id === rowId);
    if (!row) return;
    const lines = rowLines(row, database.properties, pages, i18n.language, t);
    try {
      await commands.moveRowOut(rowId, target, lines);
    } catch {
      setFailed(true);
      return;
    }
    // Its content changed behind the editor's back.
    queryClient.removeQueries({ queryKey: ['blocks', rowId] });
    // The link shows the page's title, so the page has to be known first.
    await queryClient.invalidateQueries({ queryKey: pagesKey });
    void queryClient.invalidateQueries({ queryKey: databaseKeys.all });
    destination?.insertLink(rowId, databaseId, anchor);
  };

  const move = async (rowId: string, anchor: DropAnchor | null = null) => {
    if (busy.current) return;
    busy.current = true;
    setFailed(false);
    try {
      const incoming = await commands.listIncomingRelations(rowId);
      const linked = new Set(incoming.flatMap((group) => group.rows.map((row) => row.id))).size;
      if (linked > 0) setAsked({ rowId, anchor, linked });
      else await run({ rowId, anchor });
    } catch {
      setFailed(true);
    } finally {
      busy.current = false;
    }
  };

  const outside = (point: Point) => {
    const box = table.current?.getBoundingClientRect();
    if (!box) return false;
    return point.y < box.top || point.y > box.bottom || point.x < box.left || point.x > box.right;
  };

  return {
    available,
    failed,
    asked,
    move,
    confirm: () => {
      if (asked) void run(asked);
      setAsked(null);
    },
    cancel: () => setAsked(null),
    drag: {
      over: (_rowId: string, point: Point) => {
        const out = outside(point);
        // Only an embedded database has a page to drop into.
        const anchor = out && available ? (destination?.anchorAt(point, databaseId) ?? null) : null;
        destination?.showLine(anchor);
        return out;
      },
      drop: (rowId: string, point: Point) => {
        const anchor = available ? destination?.anchorAt(point, databaseId) : null;
        // A drop anywhere else does nothing.
        if (anchor) void move(rowId, anchor);
      },
      end: () => destination?.showLine(null),
    },
  };
}
