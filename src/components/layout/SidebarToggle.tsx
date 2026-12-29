import { PanelLeft } from 'lucide-react';
import { useTranslation } from 'react-i18next';
import { TopButton } from '@/components/layout/TopButton';
import { shortcutLabel } from '@/lib/platform';

/**
 * The button that hides and shows the sidebar: at the right end of the
 * sidebar's top row, and in the main area's top bar while the sidebar is hidden.
 */
export function SidebarToggle({
  collapsed,
  onToggle,
  className,
}: {
  collapsed: boolean;
  onToggle: () => void;
  className?: string;
}) {
  const { t } = useTranslation();
  return (
    <TopButton
      label={collapsed ? t('sidebar.show') : t('sidebar.hide')}
      hint={shortcutLabel('\\')}
      aria-expanded={!collapsed}
      onClick={onToggle}
      className={className}
    >
      <PanelLeft size={16} aria-hidden />
    </TopButton>
  );
}
