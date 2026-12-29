import { Link } from '@tanstack/react-router';
import { X } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import {
  Command,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from '@/components/ui/command';
import { Popover, PopoverAnchor, PopoverContent } from '@/components/ui/popover';
import { useRows } from '@/features/databases/api';
import type { CellValue, Row } from '@/lib/commands';
import { cn } from '@/lib/utils';
import type { DisplayProps, EditorProps } from './types';

function relationIds(value: CellValue | undefined): string[] | undefined {
  if (!Array.isArray(value)) return undefined;
  const ids = value.filter((id): id is string => typeof id === 'string');
  return ids.length > 0 ? ids : undefined;
}

function LinkedTitles({
  ids,
  rows,
  interactive = false,
}: {
  ids: string[];
  rows: Row[] | undefined;
  interactive?: boolean;
}) {
  const { t } = useTranslation();
  const byId = new Map(rows?.map((row) => [row.id, row]));
  const className = cn(
    'bg-secondary text-secondary-foreground max-w-40 min-w-0 truncate rounded-sm px-1.5 py-0.5 text-xs',
    interactive &&
      'hover:bg-accent hover:text-accent-foreground outline-none focus-visible:ring-ring/60 focus-visible:ring-2',
  );

  return (
    <span className="flex min-w-0 items-center gap-1 overflow-hidden">
      {ids.flatMap((id) => {
        const target = byId.get(id);
        if (!target) return [];
        const title = target.title || t('pages.untitled');
        return [
          interactive ? (
            <Link
              key={id}
              to="/page/$pageId"
              params={{ pageId: id }}
              search={{}}
              onClick={(event) => event.stopPropagation()}
              className={className}
            >
              {title}
            </Link>
          ) : (
            <span key={id} className={className}>
              {title}
            </span>
          ),
        ];
      })}
    </span>
  );
}

export function RelationDisplay({ value, property, interactive = true }: DisplayProps) {
  const rows = useRows(property.targetId ?? '');
  const ids = relationIds(value);
  return ids ? <LinkedTitles ids={ids} rows={rows.data} interactive={interactive} /> : null;
}

/** A searchable list of target rows that stays open. Selecting a linked row unlinks it. */
export function RelationEditor({ value, property, onChange, onCommit, onCancel }: EditorProps) {
  const { t } = useTranslation();
  const rows = useRows(property.targetId ?? '');
  const [query, setQuery] = useState('');
  const current = relationIds(value) ?? [];
  const needle = query.trim().toLocaleLowerCase();
  const shown = (rows.data ?? []).filter((row) =>
    (row.title || t('pages.untitled')).toLocaleLowerCase().includes(needle),
  );

  const toggle = (id: string) => {
    onChange(current.includes(id) ? current.filter((target) => target !== id) : [...current, id]);
  };

  return (
    <Popover
      open
      onOpenChange={(open) => {
        if (!open) onCancel();
      }}
    >
      <PopoverAnchor asChild>
        <div className="flex h-full w-full min-w-0 items-center px-1">
          {current.length > 0 ? <LinkedTitles ids={current} rows={rows.data} /> : null}
        </div>
      </PopoverAnchor>
      <PopoverContent align="start" className="w-72 p-0" aria-label={property.name}>
        <Command shouldFilter={false} loop>
          <CommandInput
            value={query}
            onValueChange={setQuery}
            placeholder={t('databases.properties.searchRows')}
          />
          <CommandList>
            {rows.isError ? (
              <p role="alert" className="text-muted-foreground px-2 py-4 text-center text-sm">
                {t('databases.table.loadFailed')}
              </p>
            ) : !rows.data ? (
              <p role="status" className="text-muted-foreground px-2 py-4 text-center text-sm">
                {t('databases.properties.loadingRows')}
              </p>
            ) : (
              <>
                {shown.length > 0 ? (
                  <CommandGroup>
                    {shown.map((row) => (
                      <CommandItem
                        key={row.id}
                        value={`row:${row.id}`}
                        data-checked={current.includes(row.id)}
                        onSelect={() => toggle(row.id)}
                      >
                        <span className="truncate">{row.title || t('pages.untitled')}</span>
                      </CommandItem>
                    ))}
                  </CommandGroup>
                ) : (
                  <p className="text-muted-foreground px-2 py-4 text-center text-sm">
                    {t('databases.properties.noRows')}
                  </p>
                )}
                {current.length > 0 ? (
                  <CommandGroup>
                    <CommandItem value="clear" onSelect={() => onCommit(null)}>
                      <X aria-hidden className="text-muted-foreground" />
                      {t('databases.properties.clear')}
                    </CommandItem>
                  </CommandGroup>
                ) : null}
              </>
            )}
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
