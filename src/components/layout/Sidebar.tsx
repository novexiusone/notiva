import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { Home, Search, Settings } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { SidebarItem } from '@/components/layout/SidebarItem';
import { SidebarToggle } from '@/components/layout/SidebarToggle';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useExport } from '@/features/export/useExport';
import { Favourites } from '@/features/pages/Favourites';
import { PageTree } from '@/features/pages/PageTree';
import { UpdateNotice } from '@/features/updates/UpdateNotice';
import { commands } from '@/lib/commands';
import { isMacOS, shortcutLabel } from '@/lib/platform';

export function Sidebar({ onSearch, onToggle }: { onSearch: () => void; onToggle: () => void }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const exportMarkdown = useExport();
  const appInfo = useQuery({ queryKey: ['app-info'], queryFn: commands.appInfo, retry: false });

  return (
    <aside className="bg-sidebar flex w-60 shrink-0 flex-col border-r select-none">
      {/* macOS only: room for the traffic lights over the content, the sidebar toggle
          right of them, and a drag handle. Linux and Windows have a native title bar
          above the window, and the toggle sits in the main area's top bar instead. */}
      {isMacOS() ? (
        <div data-tauri-drag-region className="flex h-11 shrink-0 items-center pl-[78px]">
          <SidebarToggle collapsed={false} onToggle={onToggle} />
        </div>
      ) : (
        <div className="h-2 shrink-0" />
      )}

      <nav className="flex flex-col gap-px px-2">
        <SidebarItem
          icon={Search}
          label={t('sidebar.search')}
          hint={shortcutLabel('K')}
          onClick={onSearch}
        />
        <SidebarItem icon={Home} label={t('sidebar.home')} onClick={() => navigate({ to: '/' })} />
      </nav>

      <Favourites />
      <PageTree />

      <UpdateNotice />
      <footer className="flex items-center gap-2 border-t p-2">
        <div className="min-w-0 flex-1">
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <SidebarItem icon={Settings} label={t('sidebar.settings')} />
            </DropdownMenuTrigger>
            <DropdownMenuContent align="start" side="top" className="w-56">
              <DropdownMenuItem onSelect={() => void exportMarkdown(null)}>
                {t('export.all')}
              </DropdownMenuItem>
            </DropdownMenuContent>
          </DropdownMenu>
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
