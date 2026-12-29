import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Sheet, SheetContent, SheetDescription, SheetTitle } from '@/components/ui/sheet';
import { useRestoreVersion, useVersions } from '@/features/editor/api';

/** Slides in from the right: the earlier states of a page, to put one back. */
export function VersionPanel({
  open,
  onOpenChange,
  pageId,
  readOnly,
  beforeRestore,
  onRestored,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  pageId: string;
  readOnly: boolean;
  /** Saves what is pending; `false` if that failed, and nothing may be replaced. */
  beforeRestore: () => Promise<boolean>;
  onRestored: () => void;
}) {
  const { t, i18n } = useTranslation();
  const versions = useVersions(pageId, open);
  const restore = useRestoreVersion(pageId);
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });

  const run = async (versionId: string) => {
    setBusy(true);
    setFailed(false);
    try {
      if (!(await beforeRestore())) return setFailed(true);
      await restore.mutateAsync(versionId);
      onRestored();
      onOpenChange(false);
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Sheet open={open} onOpenChange={onOpenChange}>
      <SheetContent closeLabel={t('versions.close')}>
        <div className="flex flex-col gap-1 pr-8">
          <SheetTitle>{t('versions.title')}</SheetTitle>
          <SheetDescription>{t('versions.description')}</SheetDescription>
        </div>
        {readOnly ? <p className="text-sm">{t('versions.locked')}</p> : null}
        {failed || versions.isError ? (
          <p role="alert" className="text-destructive text-sm">
            {t(failed ? 'versions.failed' : 'versions.loadFailed')}
          </p>
        ) : null}
        {versions.data?.length === 0 ? (
          <p className="text-muted-foreground text-sm">{t('versions.none')}</p>
        ) : (
          <ul className="flex min-h-0 flex-1 flex-col gap-3 overflow-y-auto">
            {versions.data?.map((version) => {
              const when = date.format(new Date(version.createdAt));
              return (
                <li key={version.id} className="flex items-start gap-3">
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="text-sm">{when}</span>
                    <span className="text-muted-foreground truncate text-xs">
                      {version.preview || t('versions.noText')}
                    </span>
                    <span className="text-muted-foreground text-xs">
                      {t('versions.blocks', { count: version.blockCount })}
                    </span>
                  </span>
                  <Button
                    variant="outline"
                    size="sm"
                    disabled={busy || readOnly}
                    aria-label={`${t('versions.restore')}: ${when}`}
                    onClick={() => void run(version.id)}
                  >
                    {t('versions.restore')}
                  </Button>
                </li>
              );
            })}
          </ul>
        )}
      </SheetContent>
    </Sheet>
  );
}
