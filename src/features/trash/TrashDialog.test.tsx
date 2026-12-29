import { screen, waitFor, within } from '@testing-library/react';
import { commands } from '@/lib/commands';
import { page, renderApp } from '@/test/renderApp';

const seed = {
  pages: [page('notes', 'Notes'), page('child', 'Child', 'notes'), page('other', 'Other', null, 1)],
};

/** Opens the trash after the pages "Notes" and "Other" were deleted. */
async function openTrash() {
  const app = renderApp(seed);
  await commands.deletePage('notes');
  await commands.deletePage('other');
  await app.user.click(await screen.findByRole('button', { name: 'Trash' }));
  const dialog = await screen.findByRole('dialog', { name: 'Trash' });
  await within(dialog).findByText('Notes');
  return { ...app, dialog };
}

describe('TrashDialog', () => {
  it('lists the deleted pages and brings one back with its subpages', async () => {
    const { user, dialog } = await openTrash();
    expect(within(dialog).getByText(/^2 pages · /)).toBeInTheDocument();

    await user.click(within(dialog).getByRole('button', { name: 'Restore: Notes' }));

    await waitFor(() => expect(within(dialog).queryByText('Notes')).toBeNull());
    const titles = (await commands.listPages()).map((entry) => entry.title);
    expect(titles).toEqual(expect.arrayContaining(['Notes', 'Child']));
  });

  it('asks before deleting for good', async () => {
    const { user, dialog } = await openTrash();

    await user.click(within(dialog).getByRole('button', { name: 'Delete permanently: Other' }));
    const confirm = await screen.findByRole('alertdialog');
    expect(confirm).toHaveTextContent('This cannot be undone.');
    await user.click(within(confirm).getByRole('button', { name: 'Cancel' }));
    expect(await commands.listTrash()).toHaveLength(2);

    await user.click(within(dialog).getByRole('button', { name: 'Delete permanently: Other' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', {
        name: 'Delete permanently',
      }),
    );
    await waitFor(() => expect(within(dialog).queryByText('Other')).toBeNull());
    expect(await commands.listTrash()).toHaveLength(1);
  });

  it('empties the trash and keeps the chosen retention', async () => {
    const { user, dialog } = await openTrash();

    await user.click(
      await within(dialog).findByRole('button', { name: 'Keep deleted pages for: 30 days' }),
    );
    await user.click(screen.getByRole('menuitemradio', { name: 'Until deleted by hand' }));
    await waitFor(async () =>
      expect(await commands.getTrashSettings()).toEqual({ retentionDays: null }),
    );

    await user.click(within(dialog).getByRole('button', { name: 'Empty trash' }));
    await user.click(
      within(await screen.findByRole('alertdialog')).getByRole('button', { name: 'Empty trash' }),
    );
    expect(await within(dialog).findByText('The trash is empty')).toBeInTheDocument();
  });
});
