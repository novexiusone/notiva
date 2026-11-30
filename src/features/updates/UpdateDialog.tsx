import { useTranslation } from 'react-i18next';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogTitle,
} from '@/components/ui/dialog';
import {
  dismissUpdate,
  installUpdate,
  setAutoCheck,
  useAutoCheck,
  useUpdates,
} from '@/features/updates/updates';
import { releaseNoteLines } from '@/features/updates/releaseNotes';

/** Shows what the new version brings and installs it on request. */
export function UpdateDialog({
  open,
  onOpenChange,
}: {
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const { t } = useTranslation();
  const updates = useUpdates();
  const autoCheck = useAutoCheck();
  const update = updates.update;
  const busy = updates.status === 'downloading' || updates.status === 'restarting';
  const percent = updates.progress?.total
    ? Math.round((updates.progress.downloaded / updates.progress.total) * 100)
    : null;

  const later = () => {
    dismissUpdate();
    onOpenChange(false);
  };

  return (
    <Dialog open={open && update !== null} onOpenChange={(next) => !busy && onOpenChange(next)}>
      <DialogContent showCloseButton={!busy} className="sm:max-w-md">
        <div className="flex flex-col gap-1">
          <DialogTitle>{t('updates.available')}</DialogTitle>
          <DialogDescription>
            {t('updates.versions', {
              version: update?.version ?? '',
              current: update?.currentVersion ?? '',
            })}
          </DialogDescription>
        </div>

        {update?.notes ? (
          <section aria-label={t('updates.notes')} className="flex flex-col gap-1.5">
            <h3 className="text-muted-foreground text-xs font-medium">{t('updates.notes')}</h3>
            <div className="bg-muted flex max-h-56 flex-col gap-1 overflow-y-auto rounded-md p-3 text-xs select-text">
              {releaseNoteLines(update.notes).map((line, index) =>
                line.kind === 'heading' ? (
                  <p key={index} className="pt-1 font-medium first:pt-0">
                    {line.text}
                  </p>
                ) : line.kind === 'item' ? (
                  <p key={index} className="flex gap-1.5 pl-1">
                    <span aria-hidden>•</span>
                    <span>{line.text}</span>
                  </p>
                ) : (
                  <p key={index}>{line.text}</p>
                ),
              )}
            </div>
          </section>
        ) : null}

        {busy ? (
          <div className="flex flex-col gap-1.5" role="status">
            <div
              role="progressbar"
              aria-label={t('updates.downloading')}
              aria-valuemin={0}
              aria-valuemax={100}
              aria-valuenow={percent ?? undefined}
              className="bg-muted h-1.5 overflow-hidden rounded-full"
            >
              <div
                className="bg-foreground h-full rounded-full transition-[width]"
                style={{ width: `${percent ?? 100}%`, opacity: percent === null ? 0.4 : 1 }}
              />
            </div>
            <span className="text-muted-foreground text-xs">
              {updates.status === 'restarting'
                ? t('updates.restarting')
                : percent === null
                  ? t('updates.downloading')
                  : t('updates.downloadingPercent', { percent })}
            </span>
          </div>
        ) : null}

        {updates.status === 'error' && updates.error ? (
          <p role="alert" className="text-destructive text-xs">
            {t('updates.failed', { message: updates.error })}
          </p>
        ) : null}

        <label className="flex items-center gap-2 text-sm select-none">
          <Checkbox
            checked={autoCheck}
            onCheckedChange={(checked) => setAutoCheck(checked === true)}
          />
          {t('updates.autoCheck')}
        </label>

        <DialogFooter>
          <Button variant="ghost" disabled={busy} onClick={later}>
            {t('updates.later')}
          </Button>
          <Button disabled={busy} onClick={() => void installUpdate()}>
            {updates.status === 'error' ? t('updates.retry') : t('updates.install')}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
