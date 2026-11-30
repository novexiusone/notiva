import { useState, type ReactNode } from 'react';
import { SidebarToggle } from '@/components/layout/SidebarToggle';
import { TopBarSlot } from '@/components/layout/topBarSlot';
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
  // On macOS the toggle lives in the sidebar while it is shown, right of the traffic lights.
  const showToggle = sidebarCollapsed || !isMacOS();

  return (
    <main className="flex min-w-0 flex-1 flex-col">
      {/* Also leaves room for the window controls and lets the window be dragged. */}
      <div
        data-tauri-drag-region
        className={cn(
          'flex h-11 shrink-0 items-center',
          sidebarCollapsed && isMacOS() && 'pl-[84px]',
          !isMacOS() && 'pl-2',
        )}
      >
        {showToggle ? (
          <SidebarToggle collapsed={sidebarCollapsed} onToggle={onToggleSidebar} />
        ) : null}
        <div
          ref={setTopBar}
          className="pointer-events-none flex h-full min-w-0 flex-1 items-center"
        />
      </div>
      <TopBarSlot.Provider value={topBar}>
        <div className="flex-1 overflow-y-auto">{children}</div>
      </TopBarSlot.Provider>
    </main>
  );
}
