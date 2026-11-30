import { ArrowUpCircle } from 'lucide-react';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { UpdateDialog } from '@/features/updates/UpdateDialog';
import { dismissUpdate, useUpdates } from '@/features/updates/updates';

/** The note in the bottom left corner that a new version is ready. */
export function UpdateNotice() {
  const { t } = useTranslation();
  const updates = useUpdates();
  const [open, setOpen] = useState(false);
  const visible =
    updates.update !== null &&
    !updates.dismissed &&
    updates.status !== 'checking' &&
    updates.status !== 'upToDate' &&
    updates.status !== 'idle';

  return (
    <>
      {visible && updates.update ? (
        <section
          aria-label={t('updates.available')}
          className="bg-card m-2 flex flex-col gap-2 rounded-lg border p-3 text-sm select-none"
        >
          <div className="flex items-center gap-2 font-medium">
            <ArrowUpCircle size={16} aria-hidden />
            {t('updates.available')}
          </div>
          <p className="text-muted-foreground text-xs">
            {t('updates.ready', { version: updates.update.version })}
          </p>
          <div className="flex gap-1.5">
            <Button size="sm" onClick={() => setOpen(true)}>
              {t('updates.view')}
            </Button>
            <Button size="sm" variant="ghost" onClick={dismissUpdate}>
              {t('updates.later')}
            </Button>
          </div>
        </section>
      ) : null}
      <UpdateDialog open={open} onOpenChange={setOpen} />
    </>
  );
}
