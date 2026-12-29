import { ChevronDown, ChevronRight, MoreHorizontal, Plus } from 'lucide-react';
import { useContext, useRef } from 'react';
import type { NodeRendererProps } from 'react-arborist';
import { useTranslation } from 'react-i18next';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { PageIcon } from '@/features/pages/PageIcon';
import { PageRowActionsContext } from '@/features/pages/pageRowActions';
import { wantsNewTab } from '@/features/tabs/useOpenInNewTab';
import type { PageNode } from '@/features/pages/tree';
import { cn } from '@/lib/utils';

const iconButton =
  'text-muted-foreground hover:bg-border hover:text-foreground flex size-5 shrink-0 items-center justify-center rounded-sm';

export function PageRow({ node, style, dragHandle }: NodeRendererProps<PageNode>) {
  const { t } = useTranslation();
  const actions = useContext(PageRowActionsContext);
  const title = node.data.title || t('pages.untitled');
  const hasChildren = node.data.children.length > 0;
  // The children of a database are its rows, which it shows itself.
  const isDatabase = node.data.kind === 'database';
  const locked = node.data.lock !== 'none';
  const movedFocus = useRef(false);
  const isOpenPage = actions?.openPageId === node.id;
  // The indent comes from the tree; the rest lines the icon up with the sidebar items.
  const indent = typeof style.paddingLeft === 'number' ? style.paddingLeft : 0;

  return (
    <div
      ref={dragHandle}
      style={{ ...style, paddingLeft: indent + 6 }}
      onClick={(event) =>
        wantsNewTab(event) ? actions?.openInNewTab(node.id) : actions?.open(node.id)
      }
      onAuxClick={(event) => event.button === 1 && actions?.openInNewTab(node.id)}
      className={cn(
        'group text-muted-foreground hover:bg-accent hover:text-foreground mx-2 flex h-7 cursor-default items-center gap-1 rounded-sm pr-1 text-sm',
        (isOpenPage || node.willReceiveDrop) && 'bg-accent text-foreground',
      )}
    >
      {hasChildren ? (
        <button
          type="button"
          aria-label={node.isOpen ? t('pages.collapse') : t('pages.expand')}
          className={iconButton}
          onClick={(event) => {
            event.stopPropagation();
            node.toggle();
          }}
        >
          {node.isOpen ? (
            <ChevronDown size={16} aria-hidden />
          ) : (
            <ChevronRight size={16} aria-hidden />
          )}
        </button>
      ) : null}
      <span className="flex size-5 shrink-0 items-center justify-center">
        <PageIcon page={node.data} size={16} />
      </span>

      {node.isEditing ? (
        <input
          autoFocus
          aria-label={t('pages.title')}
          defaultValue={node.data.title}
          className="bg-background min-w-0 flex-1 rounded-sm px-1 outline-none"
          onClick={(event) => event.stopPropagation()}
          onFocus={(event) => event.currentTarget.select()}
          onBlur={(event) => node.submit(event.currentTarget.value)}
          onKeyDown={(event) => {
            if (event.key === 'Enter') node.submit(event.currentTarget.value);
            if (event.key === 'Escape') node.reset();
          }}
        />
      ) : (
        <span className="min-w-0 flex-1 truncate">{title}</span>
      )}

      {/* Stays in the layout so the row does not jump; visible on hover, focus and while the menu is open. */}
      <div
        className="flex shrink-0 items-center opacity-0 group-hover:opacity-100 focus-within:opacity-100 has-[[data-state=open]]:opacity-100"
        onClick={(event) => event.stopPropagation()}
      >
        <DropdownMenu>
          <DropdownMenuTrigger asChild>
            <button type="button" aria-label={t('pages.actions')} className={iconButton}>
              <MoreHorizontal size={16} aria-hidden />
            </button>
          </DropdownMenuTrigger>
          <DropdownMenuContent
            align="start"
            className="w-max min-w-40"
            // The menu hands focus back to its trigger when it closes, which would take
            // it away from the rename input or the title of the new database.
            onCloseAutoFocus={(event) => {
              if (movedFocus.current) event.preventDefault();
              movedFocus.current = false;
            }}
          >
            <DropdownMenuItem onSelect={() => actions?.openInNewTab(node.id)}>
              {t('tabs.openInNew')}
            </DropdownMenuItem>
            <DropdownMenuItem
              disabled={locked}
              onSelect={() => {
                movedFocus.current = true;
                void node.edit();
              }}
            >
              {t('pages.rename')}
            </DropdownMenuItem>
            {isDatabase ? null : (
              <DropdownMenuItem
                onSelect={() => {
                  movedFocus.current = true;
                  actions?.addDatabase(node.id);
                }}
              >
                {t('databases.add')}
              </DropdownMenuItem>
            )}
            <DropdownMenuItem onSelect={() => actions?.exportMarkdown(node.id)}>
              {t('export.page')}
            </DropdownMenuItem>
            <DropdownMenuItem
              variant="destructive"
              disabled={locked}
              onSelect={() => actions?.remove(node.id)}
            >
              {t('pages.delete')}
            </DropdownMenuItem>
          </DropdownMenuContent>
        </DropdownMenu>
        {isDatabase ? null : (
          <button
            type="button"
            aria-label={t('pages.addSubpage')}
            className={iconButton}
            onClick={() => actions?.addSubpage(node.id)}
          >
            <Plus size={16} aria-hidden />
          </button>
        )}
      </div>
    </div>
  );
}
