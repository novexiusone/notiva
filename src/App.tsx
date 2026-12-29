import { Outlet } from '@tanstack/react-router';
import { useCallback, useState } from 'react';
import { MainArea } from '@/components/layout/MainArea';
import { Sidebar } from '@/components/layout/Sidebar';
import { useSidebarShortcut } from '@/components/layout/useSidebarShortcut';
import { Toaster } from '@/components/ui/sonner';
import { TooltipProvider } from '@/components/ui/tooltip';
import { useUndoFocusGuard } from '@/features/editor/useUndoFocusGuard';
import { rememberSidebarCollapsed, sidebarCollapsed } from '@/lib/localState';
import { useNoBackNavigation } from '@/lib/useNoBackNavigation';
import { SearchDialog } from '@/features/search/SearchDialog';
import { useSearchShortcut } from '@/features/search/useSearchShortcut';
import { UpdateNotice } from '@/features/updates/UpdateNotice';
import { useUpdateChecks } from '@/features/updates/useUpdateChecks';

export function App() {
  const [searchOpen, setSearchOpen] = useState(false);
  useSearchShortcut(useCallback(() => setSearchOpen((open) => !open), []));
  const [collapsed, setCollapsed] = useState(sidebarCollapsed);
  const toggleSidebar = useCallback(() => {
    setCollapsed((current) => {
      rememberSidebarCollapsed(!current);
      return !current;
    });
  }, []);
  useSidebarShortcut(toggleSidebar);
  useUpdateChecks();
  useUndoFocusGuard();
  useNoBackNavigation();

  return (
    <TooltipProvider>
      <div className="flex h-full">
        {collapsed ? null : (
          <Sidebar onSearch={() => setSearchOpen(true)} onToggle={toggleSidebar} />
        )}
        <MainArea sidebarCollapsed={collapsed} onToggleSidebar={toggleSidebar}>
          <Outlet />
        </MainArea>
        {collapsed ? (
          // With the sidebar hidden the update notice keeps its corner.
          <div className="fixed bottom-0 left-0 z-40 w-60">
            <UpdateNotice />
          </div>
        ) : null}
        <SearchDialog open={searchOpen} onOpenChange={setSearchOpen} />
        <Toaster position="bottom-right" />
      </div>
    </TooltipProvider>
  );
}
