import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { Bookmark, Folder, Home, Search, Settings, Trash2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SidebarItem } from '@/components/layout/SidebarItem';
import { SidebarToggle } from '@/components/layout/SidebarToggle';
import { TopButton } from '@/components/layout/TopButton';
import { Favourites } from '@/features/pages/Favourites';
import { PageTree } from '@/features/pages/PageTree';
import { SettingsDialog } from '@/features/settings/SettingsDialog';
import { pagesKey } from '@/features/pages/queryKeys';
import { TrashDialog } from '@/features/trash/TrashDialog';
import { UpdateNotice } from '@/features/updates/UpdateNotice';
import { commands } from '@/lib/commands';
import { isMacOS, shortcutLabel } from '@/lib/platform';
import { cn } from '@/lib/utils';

export function Sidebar({ onSearch, onToggle }: { onSearch: () => void; onToggle: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const [trashOpen, setTrashOpen] = useState(false);
  const [view, setView] = useState<'home' | 'bookmarks'>('home');
  const appInfo = useQuery({ queryKey: ['app-info'], queryFn: commands.appInfo, retry: false });

  const queryClient = useQueryClient();
  const notes = useMutation({
    mutationFn: commands.openNotesDatabase,
    onSuccess: async (database) => {
      // The first use creates it, so the tree has to hear about it.
      await queryClient.invalidateQueries({ queryKey: pagesKey });
      await navigate({ to: '/page/$pageId', params: { pageId: database.id } });
    },
  });

  return (
    <aside className="bg-sidebar flex w-60 shrink-0 flex-col border-r select-none">
      {/* The row beside the window buttons. On macOS it lies over the content, leaves
          room for the traffic lights and drags the window. */}
      <div
        data-tauri-drag-region
        className={cn(
          'flex h-11 shrink-0 items-center gap-0.5 pr-2',
          isMacOS() ? 'pl-[84px]' : 'pl-2',
        )}
      >
        <TopButton
          label={t('sidebar.home')}
          aria-pressed={view === 'home'}
          // Pressed again, it leads to the start page.
          onClick={() => (view === 'home' ? navigate({ to: '/' }) : setView('home'))}
        >
          <Home size={16} aria-hidden />
        </TopButton>
        <TopButton label={t('sidebar.notes')} onClick={() => notes.mutate()}>
          <Folder size={16} aria-hidden />
        </TopButton>
        <TopButton
          label={t('sidebar.bookmarks')}
          aria-pressed={view === 'bookmarks'}
          onClick={() => setView('bookmarks')}
        >
          <Bookmark size={16} aria-hidden />
        </TopButton>
        <TopButton label={t('sidebar.search')} hint={shortcutLabel('K')} onClick={onSearch}>
          <Search size={16} aria-hidden />
        </TopButton>
        <SidebarToggle collapsed={false} onToggle={onToggle} className="ml-auto" />
      </div>

      {notes.isError ? (
        <p role="alert" className="text-destructive px-3 pb-2 text-xs">
          {t('sidebar.notesFailed')}
        </p>
      ) : null}

      {view === 'home' ? (
        <>
          <nav className="flex flex-col gap-px px-2">
            <SidebarItem
              icon={Trash2}
              label={t('sidebar.trash')}
              onClick={() => setTrashOpen(true)}
            />
          </nav>
          <Favourites />
          <PageTree />
        </>
      ) : (
        <Favourites fill />
      )}
      <TrashDialog open={trashOpen} onOpenChange={setTrashOpen} />

      <UpdateNotice />
      <footer className="flex items-center gap-2 border-t p-2">
        <div className="min-w-0 flex-1">
          <SidebarItem
            icon={Settings}
            label={t('sidebar.settings')}
            onClick={() => setSettingsOpen(true)}
          />
          <SettingsDialog open={settingsOpen} onOpenChange={setSettingsOpen} />
        </div>
        {appInfo.data ? (
          <span className="text-muted-foreground pr-2 text-xs tabular-nums opacity-70">
            v{appInfo.data.version}
          </span>
        ) : null}
      </footer>
    </aside>
  );
}
