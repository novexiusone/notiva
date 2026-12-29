import { ChevronDown, RotateCcw, Trash2 } from 'lucide-react';
import { useState, type ComponentProps } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuRadioGroup,
  DropdownMenuRadioItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { ConfirmDialog } from '@/features/databases/table/ConfirmDialog';
import { PageIcon } from '@/features/pages/PageIcon';
import { useTrash, useTrashActions, useTrashSettings } from '@/features/trash/api';
import { commands, type CommandError, type TrashedPage } from '@/lib/commands';

const RETENTION_DAYS = [7, 30, 90, 365];

/** The deleted pages, to bring back or to remove for good. */
export function TrashDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="flex max-h-[min(640px,calc(100%-4rem))] flex-col gap-3 select-none sm:max-w-[560px]">
        {open ? <TrashContent /> : null}
      </DialogContent>
    </Dialog>
  );
}

function TrashContent() {
  const { t, i18n } = useTranslation();
  const trash = useTrash();
  const change = useTrashActions();
  /** What is asked about: one entry, or the whole trash. */
  const [asked, setAsked] = useState<TrashedPage | 'all' | null>(null);

  const entries = trash.data ?? [];
  const error = change.error as Partial<CommandError> | null;
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });
  const name = (entry: TrashedPage) => entry.title || t('pages.untitled');

  return (
    <>
      <DialogTitle>{t('trash.title')}</DialogTitle>
      <DialogDescription>{t('trash.description')}</DialogDescription>

      {trash.isError ? (
        <p role="alert" className="text-destructive text-sm">
          {t('trash.loadFailed')}
        </p>
      ) : entries.length === 0 ? (
        <p className="text-muted-foreground py-6 text-center text-sm">
          {trash.isSuccess ? t('trash.empty') : null}
        </p>
      ) : (
        <ul className="min-h-0 flex-1 overflow-y-auto">
          {entries.map((entry) => (
            <li
              key={entry.id}
              className="hover:bg-accent/60 flex items-center gap-2 rounded-sm p-1"
            >
              <PageIcon page={entry} />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm">{name(entry)}</span>
                <span className="text-muted-foreground truncate text-xs">
                  {entry.pageCount > 1
                    ? `${t('trash.pageCount', { count: entry.pageCount })} · `
                    : null}
                  {date.format(new Date(entry.deletedAt))}
                </span>
              </span>
              <IconButton
                label={`${t('trash.restore')}: ${name(entry)}`}
                disabled={change.isPending}
                onClick={() => change.mutate(() => commands.restorePage(entry.id))}
              >
                <RotateCcw size={15} aria-hidden />
              </IconButton>
              <IconButton
                label={`${t('trash.deleteForever')}: ${name(entry)}`}
                disabled={change.isPending}
                onClick={() => setAsked(entry)}
              >
                <Trash2 size={15} aria-hidden />
              </IconButton>
            </li>
          ))}
        </ul>
      )}

      {error ? (
        <p role="alert" className="text-destructive text-sm">
          {/* The only refusal a restore has: the row's database is still in the trash. */}
          {t(error.kind === 'invalid' ? 'trash.restoreDatabaseFirst' : 'trash.failed')}
        </p>
      ) : null}

      <div className="flex items-center justify-between gap-3 border-t pt-3">
        <Retention disabled={change.isPending} onChange={change.mutate} />
        <button
          type="button"
          disabled={change.isPending || entries.length === 0}
          onClick={() => setAsked('all')}
          className="hover:bg-accent text-destructive h-7 shrink-0 rounded-md border px-2.5 text-sm disabled:opacity-50"
        >
          {t('trash.emptyTrash')}
        </button>
      </div>

      <ConfirmDialog
        open={asked !== null}
        title={
          asked === 'all'
            ? t('trash.emptyTitle')
            : t('trash.deleteTitle', { title: asked ? name(asked) : '' })
        }
        description={t('trash.permanent')}
        confirmLabel={t(asked === 'all' ? 'trash.emptyTrash' : 'trash.deleteForever')}
        onCancel={() => setAsked(null)}
        onConfirm={() => {
          if (asked === 'all') change.mutate(commands.emptyTrash);
          else if (asked) change.mutate(() => commands.deletePagePermanently(asked.id));
          setAsked(null);
        }}
      />
    </>
  );
}

function IconButton({ label, ...props }: ComponentProps<'button'> & { label: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring/60 flex size-7 shrink-0 items-center justify-center rounded-sm outline-none focus-visible:ring-2 disabled:opacity-50"
      {...props}
    />
  );
}

function Retention({
  disabled,
  onChange,
}: {
  disabled: boolean;
  onChange: (action: () => Promise<unknown>) => void;
}) {
  const { t } = useTranslation();
  const settings = useTrashSettings();
  if (!settings.data) return <span />;

  const days = settings.data.retentionDays;
  const label = (value: number | null) =>
    value === null ? t('trash.forever') : t('trash.days', { count: value });

  return (
    <div className="text-muted-foreground flex min-w-0 items-center gap-2 text-xs">
      <span className="truncate">{t('trash.retention')}</span>
      <DropdownMenu>
        <DropdownMenuTrigger
          disabled={disabled}
          aria-label={`${t('trash.retention')}: ${label(days)}`}
          className="hover:bg-accent text-foreground flex h-7 shrink-0 items-center gap-1 rounded-md border px-2 text-xs"
        >
          {label(days)}
          <ChevronDown size={13} aria-hidden />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="start">
          <DropdownMenuRadioGroup
            value={String(days)}
            onValueChange={(value) =>
              onChange(() => commands.setTrashRetention(value === 'null' ? null : Number(value)))
            }
          >
            {[...RETENTION_DAYS, null].map((value) => (
              <DropdownMenuRadioItem key={String(value)} value={String(value)}>
                {label(value)}
              </DropdownMenuRadioItem>
            ))}
          </DropdownMenuRadioGroup>
        </DropdownMenuContent>
      </DropdownMenu>
    </div>
  );
}
