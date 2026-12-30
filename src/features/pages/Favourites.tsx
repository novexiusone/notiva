import { useNavigate, useParams } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';
import { SidebarItem } from '@/components/layout/SidebarItem';
import { PageIcon } from '@/features/pages/PageIcon';
import { usePages } from '@/features/pages/api';
import { useOpenInNewTab, wantsNewTab } from '@/features/tabs/useOpenInNewTab';
import { cn } from '@/lib/utils';

/** The favourite pages; `fill` gives them the whole height, as the bookmarks view. */
export function Favourites({ fill = false }: { fill?: boolean }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const { pageId: openPageId } = useParams({ strict: false });
  const pages = usePages();
  const openInNewTab = useOpenInNewTab();
  const favourites = (pages.data ?? []).filter((page) => page.isFavorite);

  return (
    <nav
      aria-label={t('sidebar.favourites')}
      className={cn('px-2', fill ? 'flex min-h-0 flex-1 flex-col' : 'mt-5 shrink-0')}
    >
      <h2 className="text-muted-foreground flex h-7 items-center px-2 text-xs font-medium">
        {t('sidebar.favourites')}
      </h2>
      {favourites.length === 0 ? (
        <p className="text-muted-foreground px-2 py-1 text-xs opacity-70">
          {t('sidebar.noFavourites')}
        </p>
      ) : (
        <div className={cn('flex flex-col gap-px overflow-y-auto', !fill && 'max-h-40')}>
          {favourites.map((page) => (
            <SidebarItem
              key={page.id}
              icon={(props) => <PageIcon page={page} {...props} />}
              label={page.title || t('pages.untitled')}
              aria-current={openPageId === page.id ? 'page' : undefined}
              className={openPageId === page.id ? 'bg-accent text-foreground' : undefined}
              onClick={(event) =>
                wantsNewTab(event)
                  ? openInNewTab(page.id)
                  : void navigate({ to: '/page/$pageId', params: { pageId: page.id } })
              }
              onAuxClick={(event) => event.button === 1 && openInNewTab(page.id)}
            />
          ))}
        </div>
      )}
    </nav>
  );
}
