import { createElement } from 'react';
import { FileText, Table, type LucideProps } from 'lucide-react';
import { cssColor, ICONS_BY_NAME, iconName, parseIcon } from '@/features/pages/pageIcons';
import { cn } from '@/lib/utils';
import type { Page } from '@/lib/commands';

export function PageIcon({
  page,
  size = 16,
  className,
  ...props
}: LucideProps & { page: Pick<Page, 'icon' | 'kind'> }) {
  const stored = page.icon === null ? null : parseIcon(page.icon);
  const named = stored === null ? undefined : ICONS_BY_NAME[iconName(stored.name)];
  if (page.icon !== null && !named) {
    // Not a Lucide icon, so it is an emoji.
    return (
      <span
        aria-hidden
        className={cn('inline-flex shrink-0 items-center justify-center leading-none', className)}
        style={{ width: size, height: size, fontSize: Number(size) * 0.9 }}
      >
        {page.icon}
      </span>
    );
  }
  if (named) {
    const color = stored?.color ? cssColor(stored.color) : undefined;
    return createElement(named, {
      'aria-hidden': true,
      size,
      className,
      ...props,
      ...(color ? { style: { ...props.style, color } } : {}),
    });
  }
  const Fallback = page.kind === 'database' ? Table : FileText;
  return <Fallback aria-hidden size={size} className={className} {...props} />;
}
