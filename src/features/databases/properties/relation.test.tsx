import { render, screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { commands } from '@/lib/commands';
import { i18n } from '@/lib/i18n';
import { installFakeBackend } from '@/test/fakeBackend';
import { database, renderApp, row } from '@/test/renderApp';
import { RelationEditor } from './relation';
import { relationRules } from './rules';
import { testProperty, withQueryClient } from './testing';

const property = testProperty('relation', {
  id: 'author',
  databaseId: 'books',
  name: 'Author',
  targetId: 'people',
});

const seed = {
  pages: [
    database('books', 'Books'),
    row('dune', 'Dune', 'books', 0),
    database('people', 'People'),
    row('herbert', 'Frank Herbert', 'people', 0),
    row('asimov', 'Isaac Asimov', 'people', 1),
  ],
  properties: [property],
  cells: { dune: { author: ['herbert'] } },
  path: '/page/books',
};

function renderEditor(value: string[] | null) {
  installFakeBackend(seed);
  const onChange = vi.fn();
  const onCommit = vi.fn();
  const onCancel = vi.fn();
  render(
    <RelationEditor
      value={value}
      property={property}
      onChange={onChange}
      onCommit={onCommit}
      onCancel={onCancel}
    />,
    { wrapper: withQueryClient() },
  );
  return { onChange, onCommit, onCancel, popover: screen.getByRole('dialog', { name: 'Author' }) };
}

afterEach(async () => {
  vi.restoreAllMocks();
  await i18n.changeLanguage('en');
});

describe('RelationEditor', () => {
  it('lists and searches target rows, then links the chosen row after the current ones', async () => {
    const user = userEvent.setup();
    const { popover, onChange, onCommit } = renderEditor(['herbert']);
    const input = within(popover).getByRole('combobox');

    expect(input).toHaveFocus();
    expect(await within(popover).findAllByRole('option')).toHaveLength(3);
    await user.type(input, 'asimov');
    expect(
      within(popover)
        .getAllByRole('option')
        .map((item) => item.textContent),
    ).toEqual(['Isaac Asimov', 'Clear']);
    await user.keyboard('{Enter}');

    expect(onChange).toHaveBeenCalledExactlyOnceWith(['herbert', 'asimov']);
    // A pick does not close the list.
    expect(onCommit).not.toHaveBeenCalled();
  });

  it('unlinks a selected target and clears the whole relation', async () => {
    const user = userEvent.setup();
    const { popover, onChange, onCommit } = renderEditor(['herbert', 'asimov']);

    const selected = await within(popover).findByRole('option', { name: 'Frank Herbert' });
    expect(selected).toHaveAttribute('data-checked', 'true');
    await user.click(selected);
    expect(onChange).toHaveBeenLastCalledWith(['asimov']);
    expect(onCommit).not.toHaveBeenCalled();

    await user.click(within(popover).getByRole('option', { name: 'Clear' }));
    expect(onCommit).toHaveBeenCalledExactlyOnceWith(null);
  });

  it('shows a useful empty state and cancels with Escape', async () => {
    const user = userEvent.setup();
    const { popover, onCommit, onCancel } = renderEditor(null);
    const input = within(popover).getByRole('combobox');
    await within(popover).findByRole('option', { name: 'Frank Herbert' });

    await user.type(input, 'nobody');
    expect(within(popover).getByText('No rows found')).toBeInTheDocument();
    expect(within(popover).queryByRole('option')).toBeNull();
    await user.keyboard('{Escape}');
    expect(onCancel).toHaveBeenCalledOnce();
    expect(onCommit).not.toHaveBeenCalled();
  });
});

describe('relation cells in the table', () => {
  async function relationCell() {
    const line = await screen.findByRole('row', { name: 'Dune' });
    return within(line).getAllByRole('gridcell')[1];
  }

  it('shows linked titles in cell order, opens a row, and ignores deleted targets', async () => {
    const listRows = vi.spyOn(commands, 'listRows');
    const { user, router } = renderApp({
      ...seed,
      cells: { dune: { author: ['asimov', 'missing', 'herbert'] } },
    });

    const cell = await relationCell();
    await within(cell).findByRole('link', { name: 'Isaac Asimov' });
    expect(
      within(cell)
        .getAllByRole('link')
        .map((link) => link.textContent),
    ).toEqual(['Isaac Asimov', 'Frank Herbert']);
    expect(within(cell).queryByText('missing')).toBeNull();
    await user.click(within(cell).getByRole('link', { name: 'Frank Herbert' }));

    expect(await screen.findByRole('textbox', { name: 'Page title' })).toHaveValue('Frank Herbert');
    expect(router.state.location.pathname).toBe('/page/herbert');
    expect(
      listRows.mock.calls.every(([databaseId]) => ['books', 'people'].includes(databaseId)),
    ).toBe(true);
  });

  it('links and unlinks through the optimistic cell API', async () => {
    const { user } = renderApp(seed);
    const cell = await relationCell();
    await within(cell).findByRole('link', { name: 'Frank Herbert' });

    await user.click(cell);
    const editor = await screen.findByRole('dialog', { name: 'Author' });
    await user.click(await within(editor).findByRole('option', { name: 'Isaac Asimov' }));
    // While edited, the cell shows the titles without links.
    await within(cell).findByText('Isaac Asimov');
    await waitFor(async () =>
      expect((await commands.listRows('books'))[0].cells.author).toEqual(['herbert', 'asimov']),
    );

    // The list stays open for the next pick.
    await user.click(within(editor).getByRole('option', { name: 'Frank Herbert' }));
    await waitFor(async () =>
      expect((await commands.listRows('books'))[0].cells.author).toEqual(['asimov']),
    );
  });

  it('renders an untitled target with the localized fallback', async () => {
    await i18n.changeLanguage('de');
    renderApp({
      ...seed,
      pages: seed.pages.map((page) => (page.id === 'herbert' ? { ...page, title: '' } : page)),
    });

    expect(
      await within(await relationCell()).findByRole('link', { name: 'Ohne Titel' }),
    ).toBeVisible();
  });
});

describe('relationRules', () => {
  it('treats missing, empty and malformed values as empty and orders by link count', () => {
    for (const value of [undefined, null, [], 'herbert', 2]) {
      expect(relationRules.isEmpty(value, property)).toBe(true);
    }
    expect(relationRules.isEmpty(['herbert'], property)).toBe(false);
    expect(relationRules.compare(['a'], ['a', 'b'], property)).toBeLessThan(0);
    expect(relationRules.compare(null, [], property)).toBe(0);
    expect(relationRules.compare([], ['a'], property)).toBeGreaterThan(0);
  });

  it('filters by target id and emptiness without hiding unfinished filters', () => {
    const filter = (
      operator: 'contains' | 'notContains' | 'isEmpty' | 'isNotEmpty',
      value: string | null = 'herbert',
    ) => ({
      propertyId: property.id,
      operator,
      value,
    });

    expect(relationRules.matches(['herbert'], filter('contains'), property)).toBe(true);
    expect(relationRules.matches(['asimov'], filter('contains'), property)).toBe(false);
    expect(relationRules.matches([], filter('notContains'), property)).toBe(true);
    expect(relationRules.matches(['herbert'], filter('notContains'), property)).toBe(false);
    expect(relationRules.matches([], filter('isEmpty', null), property)).toBe(true);
    expect(relationRules.matches(['herbert'], filter('isNotEmpty', null), property)).toBe(true);
    expect(relationRules.matches([], filter('contains', null), property)).toBe(true);
  });
});
