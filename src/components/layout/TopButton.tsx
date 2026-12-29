import type { ComponentProps } from 'react';
import { cn } from '@/lib/utils';

/** An icon button of the 44 px row at the top of the window. */
export function TopButton({
  label,
  hint,
  className,
  ...props
}: ComponentProps<'button'> & { label: string; hint?: string }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={hint ? `${label} (${hint})` : label}
      className={cn(
        'text-muted-foreground hover:bg-accent hover:text-foreground focus-visible:ring-ring/60 flex size-7 shrink-0 items-center justify-center rounded-md outline-none focus-visible:ring-2',
        'aria-pressed:bg-accent aria-pressed:text-foreground',
        className,
      )}
      {...props}
    />
  );
}
