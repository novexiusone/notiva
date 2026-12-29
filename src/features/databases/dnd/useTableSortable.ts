import { PointerActivationConstraints } from '@dnd-kit/dom';
import { PointerSensor } from '@dnd-kit/react';
import { useSortable } from '@dnd-kit/react/sortable';
import type { TableDragKind } from './TableDnd';

/**
 * A row's handle also opens a menu, so a press is not yet a drag: the pointer
 * has to move, and on touch to rest first. Without the keyboard sensor, Enter
 * and Space press the handle; the arrow keys move the row.
 */
const rowSensors = [
  PointerSensor.configure({
    activationConstraints: (event) =>
      event.pointerType === 'touch'
        ? [new PointerActivationConstraints.Delay({ value: 250, tolerance: 5 })]
        : [new PointerActivationConstraints.Distance({ value: 4 })],
  }),
];

/** The only sortable hook used by the table; columns and rows never accept each other. */
export function useTableSortable({
  id,
  index,
  kind,
  group,
  disabled = false,
}: {
  id: string;
  index: number;
  kind: TableDragKind;
  group: string;
  disabled?: boolean | { draggable?: boolean; droppable?: boolean };
}) {
  return useSortable({
    id,
    index,
    group,
    type: kind,
    accept: (source) =>
      source.type === kind &&
      (source as typeof source & { sortable?: { group?: unknown } }).sortable?.group === group,
    disabled,
    // Columns keep the default sensors.
    ...(kind === 'row' ? { sensors: rowSensors } : {}),
    transition: null,
  });
}
