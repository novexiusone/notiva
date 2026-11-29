import { PanelLeft } from 'lucide-react';
import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { shortcutLabel } from '@/lib/platform';

/**
 * The button that hides and shows the sidebar. On macOS it sits right of the
 * traffic lights; elsewhere at the start of the top bar.
 */
export function SidebarToggle({
  collapsed,
  onToggle,
}: {
  collapsed: boolean;
  onToggle: () => void;
}) {
  const { t } = useTranslation();
  const label = collapsed ? t('sidebar.show') : t('sidebar.hide');
  return (
    <button
      type="button"
      aria-label={label}
      aria-expanded={!collapsed}
      title={`${label} (${shortcutLabel('\\')})`}
      onClick={onToggle}
      className="text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring/60 flex size-7 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2"
    >
      <PanelLeft size={16} aria-hidden />
    </button>
  );
}

/** Calls `onTrigger` when Cmd+\ (Ctrl+\ outside macOS) is pressed anywhere in the app. */
export function useSidebarShortcut(onTrigger: () => void) {
  useEffect(() => {
    const onKeyDown = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key === '\\') {
        event.preventDefault();
        onTrigger();
      }
    };

    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [onTrigger]);
}
