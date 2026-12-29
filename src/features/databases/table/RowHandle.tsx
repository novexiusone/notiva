import { useNavigate } from '@tanstack/react-router';
import { FileOutput, GripVertical, Maximize2, Trash2 } from 'lucide-react';
import { useState, type Ref } from 'react';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useTableActions } from './tableActions';

/** The handle of a row: dragged it moves the row, pressed it opens a menu. */
export function RowHandle({
  rowId,
  title,
  handleRef,
  locked,
  onKeyboardMove,
}: {
  rowId: string;
  title: string;
  handleRef: Ref<HTMLButtonElement>;
  /** A locked row can neither move nor go. */
  locked: boolean;
  onKeyboardMove: (by: number) => void;
}) {
  const { t } = useTranslation();
  const { deleteRow, moveOut } = useTableActions();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger asChild>
        <button
          ref={handleRef}
          type="button"
          aria-label={t('databases.table.dragRow', { title })}
          // The menu opens on a click, not on the press that may start a drag.
          onPointerDown={(event) => event.preventDefault()}
          onClick={(event) => {
            if (!event.defaultPrevented) setOpen(true);
          }}
          onKeyDown={(event) => {
            const by = event.key === 'ArrowUp' ? -1 : event.key === 'ArrowDown' ? 1 : 0;
            if (by !== 0) {
              event.preventDefault();
              event.stopPropagation();
              onKeyboardMove(by);
            }
          }}
          className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring/60 flex h-6 w-6 cursor-grab items-center justify-center rounded-sm outline-none focus-visible:ring-2 active:cursor-grabbing"
        >
          <GripVertical size={16} aria-hidden />
        </button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start" className="w-max min-w-40">
        <DropdownMenuItem
          onSelect={() => void navigate({ to: '/page/$pageId', params: { pageId: rowId } })}
        >
          <Maximize2 aria-hidden />
          {t('databases.table.open')}
        </DropdownMenuItem>
        <DropdownMenuItem disabled={locked || !moveOut} onSelect={() => moveOut?.(rowId)}>
          <FileOutput aria-hidden />
          {t('databases.table.moveOut')}
        </DropdownMenuItem>
        <DropdownMenuItem variant="destructive" disabled={locked} onSelect={() => deleteRow(rowId)}>
          <Trash2 aria-hidden />
          {t('databases.table.delete')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
