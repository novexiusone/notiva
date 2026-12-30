import { useState, type ReactNode } from 'react';
import { SidebarToggle } from '@/components/layout/SidebarToggle';
import { TopBarSlot } from '@/components/layout/topBarSlot';
import { TabBar } from '@/features/tabs/TabBar';
import { useFadeOnPageChange } from '@/features/tabs/useFadeOnPageChange';
import { isMacOS } from '@/lib/platform';
import { cn } from '@/lib/utils';

export function MainArea({
  children,
  sidebarCollapsed,
  onToggleSidebar,
}: {
  children: ReactNode;
  sidebarCollapsed: boolean;
  onToggleSidebar: () => void;
}) {
  const [topBar, setTopBar] = useState<HTMLElement | null>(null);
  const content = useFadeOnPageChange();

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      {/* Also leaves room for the window controls and lets the window be dragged. */}
      <div
        data-tauri-drag-region
        className={cn(
          'flex h-11 shrink-0 items-center',
          sidebarCollapsed && isMacOS() && 'pl-[84px]',
          sidebarCollapsed && !isMacOS() && 'pl-2',
        )}
      >
        {/* While the sidebar is shown, the toggle is part of its top row. */}
        {sidebarCollapsed ? <SidebarToggle collapsed onToggle={onToggleSidebar} /> : null}
        <div
          ref={setTopBar}
          className="pointer-events-none flex h-full min-w-0 flex-1 items-center"
        />
      </div>
      <TabBar />
      <TopBarSlot.Provider value={topBar}>
        <div ref={content} className="flex-1 overflow-y-auto">
          {children}
        </div>
      </TopBarSlot.Provider>
    </main>
  );
}
