import { open } from '@tauri-apps/plugin-dialog';
import { Lock } from 'lucide-react';
import { useState, type FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { DialogDescription } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import {
  useBackups,
  useBackupSettings,
  useBackupStatus,
  useCreateBackup,
  useSaveBackupSettings,
} from '@/features/backup/api';
import { backupErrorText } from '@/features/backup/errorText';
import { RestoreDialog } from '@/features/backup/RestoreDialog';
import { Choice, Group, Row } from '@/features/settings/parts';
import type { BackupInfo, BackupInterval, CommandError } from '@/lib/commands';

const INTERVALS: BackupInterval[] = ['manual', 'hourly', 'daily', 'weekly'];
const KEPT = [3, 7, 14, 30];

const button = 'hover:bg-accent h-7 shrink-0 rounded-md border px-2.5 text-sm disabled:opacity-50';

/** The backup settings: the schedule, a backup by hand and restoring. */
export function BackupSection() {
  const { t } = useTranslation();
  return (
    <section className="mx-auto flex max-w-[720px] flex-col gap-9 px-12 py-10">
      <header className="flex flex-col gap-1">
        <h2 className="text-2xl font-semibold">{t('settings.backups.title')}</h2>
        <DialogDescription>{t('settings.backups.description')}</DialogDescription>
      </header>
      <Schedule />
      <BackUpNow />
      <Backups />
    </section>
  );
}

function Schedule() {
  const { t } = useTranslation();
  const settings = useBackupSettings();
  const status = useBackupStatus();
  const save = useSaveBackupSettings();
  const current = settings.data;
  if (!current) return null;

  const chooseFolder = async () => {
    const folder = await open({ directory: true, title: t('settings.backups.folder') });
    if (typeof folder === 'string') save.mutate({ ...current, folder });
  };
  // A number set elsewhere stays in the list.
  const kept = KEPT.includes(current.keepLast) ? KEPT : [...KEPT, current.keepLast];

  return (
    <Group title={t('settings.backups.schedule')}>
      <Row
        label={t('settings.backups.interval')}
        description={t('settings.backups.intervalDescription')}
      >
        <Choice
          label={t('settings.backups.interval')}
          value={current.interval}
          options={INTERVALS.map((value) => ({ value, label: t(`settings.backups.${value}`) }))}
          onChange={(interval) => save.mutate({ ...current, interval: interval as BackupInterval })}
        />
      </Row>
      <Row label={t('settings.backups.keep')} description={t('settings.backups.keepDescription')}>
        <Choice
          label={t('settings.backups.keep')}
          value={String(current.keepLast)}
          options={kept.map((value) => ({ value: String(value), label: String(value) }))}
          onChange={(value) => save.mutate({ ...current, keepLast: Number(value) })}
        />
      </Row>
      <Row
        label={t('settings.backups.folder')}
        description={current.folder ?? t('settings.backups.defaultFolder')}
      >
        <span className="flex shrink-0 gap-2">
          {current.folder ? (
            <button
              type="button"
              className={button}
              onClick={() => save.mutate({ ...current, folder: null })}
            >
              {t('settings.backups.useDefault')}
            </button>
          ) : null}
          <button type="button" className={button} onClick={() => void chooseFolder()}>
            {t('settings.backups.chooseFolder')}
          </button>
        </span>
      </Row>
      {save.error ? (
        <p role="alert" className="text-destructive text-sm">
          {backupErrorText(t, save.error as Partial<CommandError>)}
        </p>
      ) : null}
      {status.data?.lastError ? (
        <p role="alert" className="text-destructive text-sm">
          {t('settings.backups.lastError', { message: status.data.lastError })}
        </p>
      ) : null}
    </Group>
  );
}

function BackUpNow() {
  const { t } = useTranslation();
  const create = useCreateBackup();
  const [passphrase, setPassphrase] = useState('');
  const [repeat, setRepeat] = useState('');
  const mismatch = passphrase !== repeat;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (mismatch) return;
    create.mutate(passphrase === '' ? null : passphrase, {
      onSuccess: () => {
        setPassphrase('');
        setRepeat('');
      },
    });
  };

  return (
    <Group title={t('settings.backups.now')}>
      <form onSubmit={submit} className="flex flex-col gap-2">
        <div className="flex gap-2">
          <Input
            type="password"
            autoComplete="new-password"
            aria-label={t('settings.backups.passphrase')}
            placeholder={t('settings.backups.passphrase')}
            value={passphrase}
            onChange={(event) => setPassphrase(event.target.value)}
          />
          <Input
            type="password"
            autoComplete="new-password"
            aria-label={t('settings.backups.repeat')}
            placeholder={t('settings.backups.repeat')}
            value={repeat}
            onChange={(event) => setRepeat(event.target.value)}
          />
        </div>
        <p className="text-muted-foreground text-xs">{t('settings.backups.passphraseHint')}</p>
        <div className="flex items-center gap-3">
          <button type="submit" disabled={mismatch || create.isPending} className={button}>
            {t(create.isPending ? 'settings.backups.creating' : 'settings.backups.create')}
          </button>
          {mismatch && repeat !== '' ? (
            <span className="text-destructive text-sm">{t('settings.backups.mismatch')}</span>
          ) : null}
          {create.isSuccess ? (
            <span role="status" className="text-muted-foreground text-sm">
              {t('settings.backups.created')}
            </span>
          ) : null}
          {create.error ? (
            <span role="alert" className="text-destructive text-sm">
              {backupErrorText(t, create.error as Partial<CommandError>)}
            </span>
          ) : null}
        </div>
      </form>
    </Group>
  );
}

function Backups() {
  const { t, i18n } = useTranslation();
  const backups = useBackups();
  const [chosen, setChosen] = useState<BackupInfo | null>(null);
  const date = new Intl.DateTimeFormat(i18n.language, { dateStyle: 'medium', timeStyle: 'short' });
  /** In kilobytes below a megabyte, so a small backup does not read as empty. */
  const size = (bytes: number) => {
    const small = bytes < 1_000_000;
    return new Intl.NumberFormat(i18n.language, {
      style: 'unit',
      unit: small ? 'kilobyte' : 'megabyte',
      maximumFractionDigits: small ? 0 : 1,
    }).format(bytes / (small ? 1_000 : 1_000_000));
  };
  const when = (backup: BackupInfo) => date.format(new Date(backup.createdAt));

  return (
    <Group title={t('settings.backups.list')}>
      {backups.data?.length === 0 ? (
        <p className="text-muted-foreground text-sm">{t('settings.backups.none')}</p>
      ) : (
        <ul className="flex flex-col gap-1">
          {backups.data?.map((backup) => (
            <li key={backup.path} className="flex items-center gap-3">
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm">{when(backup)}</span>
                <span className="text-muted-foreground flex items-center gap-1 text-xs">
                  {t(`settings.backups.kinds.${backup.kind}`)} · {size(backup.sizeBytes)}
                  {backup.encrypted ? (
                    <>
                      {' · '}
                      <Lock size={11} aria-hidden />
                      {t('settings.backups.encrypted')}
                    </>
                  ) : null}
                </span>
              </span>
              <button type="button" className={button} onClick={() => setChosen(backup)}>
                {t('settings.backups.restore')}
              </button>
            </li>
          ))}
        </ul>
      )}
      {chosen ? (
        <RestoreDialog backup={chosen} date={when(chosen)} onClose={() => setChosen(null)} />
      ) : null}
    </Group>
  );
}
