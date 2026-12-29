import { screen, waitFor, within } from '@testing-library/react';
import { afterEach, vi } from 'vitest';
import { commands } from '@/lib/commands';
import { renderApp } from '@/test/renderApp';

afterEach(() => vi.restoreAllMocks());

async function openBackups() {
  const app = renderApp();
  await app.user.click(await screen.findByRole('button', { name: 'Settings' }));
  await app.user.click(await screen.findByRole('button', { name: 'Backups' }));
  await screen.findByRole('button', { name: 'Automatic backups: Off' });
  return app;
}

describe('BackupSection', () => {
  it('saves the schedule', async () => {
    const { user } = await openBackups();

    await user.click(screen.getByRole('button', { name: 'Automatic backups: Off' }));
    await user.click(screen.getByRole('menuitemradio', { name: 'Every day' }));

    await waitFor(async () => expect((await commands.getBackupSettings()).interval).toBe('daily'));
  });

  it('encrypts a backup and restores it with its passphrase', async () => {
    const restart = vi.spyOn(commands, 'restartApp').mockResolvedValue(undefined);
    const { user } = await openBackups();

    await user.type(screen.getByLabelText('Passphrase (optional)'), 'test-passphrase');
    expect(screen.getByRole('button', { name: 'Back up now' })).toBeDisabled();
    await user.type(screen.getByLabelText('Repeat passphrase'), 'test-passphrase');
    await user.click(screen.getByRole('button', { name: 'Back up now' }));
    await screen.findByText('Backup created.');
    expect(screen.getByLabelText('Passphrase (optional)')).toHaveValue('');

    await user.click(await screen.findByRole('button', { name: 'Restore…' }));
    const dialog = await screen.findByRole('dialog', { name: 'Restore this backup?' });
    await user.type(within(dialog).getByLabelText('Passphrase (optional)'), 'wrong');
    await user.click(within(dialog).getByRole('button', { name: 'Restore' }));
    expect(await within(dialog).findByRole('alert')).toHaveTextContent('The passphrase is wrong.');

    await user.clear(within(dialog).getByLabelText('Passphrase (optional)'));
    await user.type(within(dialog).getByLabelText('Passphrase (optional)'), 'test-passphrase');
    await user.click(within(dialog).getByRole('button', { name: 'Restore' }));
    await user.click(await screen.findByRole('button', { name: 'Restart now' }));
    expect(restart).toHaveBeenCalledOnce();
  });
});
