import type { TFunction } from 'i18next';
import type { CommandError } from '@/lib/commands';

const KNOWN = [
  'wrong_passphrase',
  'passphrase_required',
  'corrupt',
  'schema_too_new',
  'unsupported',
] as const;

/** What to say about a failed backup command. */
export function backupErrorText(t: TFunction, error: Partial<CommandError>): string {
  const known = KNOWN.find((kind) => kind === error.kind);
  return known
    ? t(`settings.backups.errors.${known}`)
    : t('settings.backups.failed', { message: error.message ?? '' });
}
