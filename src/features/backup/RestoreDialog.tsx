import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Dialog, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import { backupErrorText } from '@/features/backup/errorText';
import { commands, type BackupInfo, type CommandError } from '@/lib/commands';

/** Asks before a restore, prepares it and offers the restart that applies it. */
export function RestoreDialog({
  backup,
  date,
  onClose,
}: {
  backup: BackupInfo;
  date: string;
  onClose: () => void;
}) {
  const { t } = useTranslation();
  const [passphrase, setPassphrase] = useState('');
  const [state, setState] = useState<'asking' | 'restoring' | 'ready'>('asking');
  const [error, setError] = useState<Partial<CommandError> | null>(null);

  const restore = async (event: FormEvent) => {
    event.preventDefault();
    setState('restoring');
    setError(null);
    try {
      await commands.restoreBackup(backup.path, backup.encrypted ? passphrase : null);
      setPassphrase('');
      setState('ready');
    } catch (failure) {
      setError(failure as Partial<CommandError>);
      setState('asking');
    }
  };

  const ready = state === 'ready';
  return (
    <Dialog open onOpenChange={(open) => !open && state !== 'restoring' && onClose()}>
      <DialogContent className="flex flex-col gap-3">
        <DialogTitle>
          {t(ready ? 'settings.backups.restartTitle' : 'settings.backups.restoreTitle')}
        </DialogTitle>
        <DialogDescription>
          {ready ? t('settings.backups.restartText') : t('settings.backups.restoreText', { date })}
        </DialogDescription>

        <form onSubmit={restore} className="flex flex-col gap-3">
          {!ready && backup.encrypted ? (
            <Input
              type="password"
              required
              aria-label={t('settings.backups.passphrase')}
              placeholder={t('settings.backups.passphrase')}
              value={passphrase}
              onChange={(event) => setPassphrase(event.target.value)}
            />
          ) : null}
          {error ? (
            <p role="alert" className="text-destructive text-sm">
              {backupErrorText(t, error)}
            </p>
          ) : null}
          <div className="flex justify-end gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={state === 'restoring'}
              className="hover:bg-accent h-8 rounded-md border px-3 text-sm disabled:opacity-50"
            >
              {t(ready ? 'settings.backups.later' : 'settings.backups.cancel')}
            </button>
            {ready ? (
              <button
                type="button"
                onClick={() => void commands.restartApp()}
                className="bg-primary text-primary-foreground h-8 rounded-md px-3 text-sm"
              >
                {t('settings.backups.restart')}
              </button>
            ) : (
              <button
                type="submit"
                disabled={state === 'restoring'}
                className="bg-primary text-primary-foreground h-8 rounded-md px-3 text-sm disabled:opacity-50"
              >
                {t(
                  state === 'restoring'
                    ? 'settings.backups.restoring'
                    : 'settings.backups.confirmRestore',
                )}
              </button>
            )}
          </div>
        </form>
      </DialogContent>
    </Dialog>
  );
}
