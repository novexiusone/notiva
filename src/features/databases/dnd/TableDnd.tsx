import { DragDropProvider } from '@dnd-kit/react';
import { isSortable } from '@dnd-kit/react/sortable';
import { useRef, type ReactNode } from 'react';
import type { Point } from '@/features/databases/rowDestination';

export type TableDragKind = 'column' | 'row';

export type TableReorder = { kind: TableDragKind; from: number; to: number };

/** The drag context of one database table, deliberately below the app shell. */
export function TableDragProvider({
  children,
  onReorder,
  rowsOut,
}: {
  children: ReactNode;
  onReorder: (reorder: TableReorder) => void;
  /** A row dragged out of the table, instead of being reordered inside it. */
  rowsOut: {
    /** Follows the drag and says whether the pointer has left the table. */
    over: (rowId: string, point: Point) => boolean;
    drop: (rowId: string, point: Point) => void;
    end: () => void;
  };
}) {
  const rejectedDrag = useRef(false);

  return (
    <DragDropProvider
      onDragStart={() => {
        rejectedDrag.current = false;
      }}
      onDragMove={(event) => {
        const { source, position } = event.operation;
        if (source?.type === 'row') rowsOut.over(String(source.id), position.current);
      }}
      onDragOver={(event) => {
        const { source, target, position } = event.operation;
        // Outside the table no row makes room.
        if (source?.type === 'row' && rowsOut.over(String(source.id), position.current)) {
          event.preventDefault();
          return;
        }
        if (
          isSortable(source) &&
          isSortable(target) &&
          source.id !== target.id &&
          (source.type !== target.type || source.sortable.group !== target.sortable.group)
        ) {
          rejectedDrag.current = true;
          event.preventDefault();
        }
      }}
      onDragEnd={(event) => {
        const rejected = rejectedDrag.current;
        rejectedDrag.current = false;
        rowsOut.end();
        if (event.canceled) return;
        const { source, target, position } = event.operation;
        // The tracked position follows with the next frame; a quick release
        // happens where the pointer is, not where it was.
        const released = event.nativeEvent;
        const point =
          released instanceof PointerEvent
            ? { x: released.clientX, y: released.clientY }
            : position.current;
        if (source?.type === 'row' && rowsOut.over(String(source.id), point)) {
          rowsOut.drop(String(source.id), point);
          rowsOut.end();
          return;
        }
        if (rejected) return;
        if (!isSortable(source)) return;
        const kind = source.type;
        let targetIndex =
          isSortable(target) &&
          target.id !== source.id &&
          !target.disabled &&
          target.accepts(source)
            ? target.sortable.initialIndex
            : null;
        if (targetIndex === null && source.manager && event.nativeEvent instanceof PointerEvent) {
          const pointer = event.nativeEvent;
          const elements = document.elementsFromPoint(pointer.clientX, pointer.clientY);
          const beneathPointer = [...source.manager.registry.droppables].filter(
            (candidate) =>
              candidate.element && elements.some((element) => candidate.element!.contains(element)),
          );
          if (
            beneathPointer.some((candidate) => !candidate.disabled && !candidate.accepts(source))
          ) {
            return;
          }
          const accepted = beneathPointer.filter(
            (candidate) => !candidate.disabled && candidate.accepts(source),
          );
          const targetBeneathPointer = accepted.find((candidate) => candidate.id !== source.id);
          const sortableBeneath = targetBeneathPointer ?? null;
          if (isSortable(sortableBeneath)) {
            targetIndex = sortableBeneath.sortable.initialIndex;
          } else if (accepted.length > 0 && source.index !== source.initialIndex) {
            targetIndex = source.index;
          }
        }
        const useSourceIndex =
          isSortable(target) &&
          target.id === source.id &&
          !target.disabled &&
          target.accepts(source) &&
          source.index !== source.initialIndex;
        const to = useSourceIndex ? source.index : targetIndex;
        if ((kind === 'column' || kind === 'row') && to !== null && source.initialIndex !== to) {
          onReorder({ kind, from: source.initialIndex, to });
        }
      }}
    >
      {children}
    </DragDropProvider>
  );
}
