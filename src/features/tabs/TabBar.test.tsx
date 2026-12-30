import { fireEvent, screen, waitFor, within } from '@testing-library/react';
import { commands } from '@/lib/commands';
import { page, renderApp } from '@/test/renderApp';
import { useTabStore } from './store';
import { closeTab, moveTab, openTab, visit } from './tabs';

describe('the tab list', () => {
  const two = { ids: ['a', 'b'], current: 'a' };

  it('shows a new page in the current tab and a known one in its own', () => {
    expect(visit(two, 'c')).toEqual({ ids: ['c', 'b'], current: 'c' });
    expect(visit(two, 'b')).toEqual({ ids: ['a', 'b'], current: 'b' });
  });

  it('opens a tab after the current one and hands over on closing', () => {
    expect(openTab(two, 'c')).toEqual({ ids: ['a', 'c', 'b'], current: 'c' });
    expect(closeTab(two, 'a')).toEqual({ ids: ['b'], current: 'b' });
    expect(closeTab({ ids: ['a'], current: 'a' }, 'a')).toEqual({ ids: [], current: null });
    expect(moveTab(two, 'b', 0).ids).toEqual(['b', 'a']);
  });
});

describe('TabBar', () => {
  beforeEach(() => {
    window.localStorage.clear();
    useTabStore.getState().reload();
  });

  const open = () =>
    renderApp({ pages: [page('a', 'Alpha'), page('b', 'Beta', null, 1)], path: '/page/a' });
  const tabs = () => screen.queryByRole('tablist', { name: 'Open pages' });
  const names = () =>
    within(tabs()!)
      .getAllByRole('tab')
      .map((tab) => tab.textContent);

  it('appears with a second tab, switches and closes', async () => {
    const { user } = open();
    const tree = await screen.findByRole('tree');
    await screen.findByRole('textbox', { name: 'Page title' });
    expect(tabs()).toBeNull();

    fireEvent.click(await within(tree).findByText('Beta'), { metaKey: true });
    await waitFor(() => expect(names()).toEqual(['Alpha', 'Beta']));
    const title = () => screen.getByRole('textbox', { name: 'Page title' });
    await waitFor(() => expect(title()).toHaveValue('Beta'));

    within(tabs()!).getByRole('tab', { name: 'Alpha' }).focus();
    await user.keyboard('{Enter}');
    await waitFor(() => expect(title()).toHaveValue('Alpha'));

    await user.click(within(tabs()!).getByRole('button', { name: 'Close Alpha' }));
    await waitFor(() => expect(title()).toHaveValue('Beta'));
    expect(tabs()).toBeNull();
  });

  it('lets go of a deleted page', async () => {
    open();
    const tree = await screen.findByRole('tree');
    fireEvent.click(await within(tree).findByText('Beta'), { ctrlKey: true });
    await waitFor(() => expect(names()).toEqual(['Alpha', 'Beta']));

    await commands.deletePage('a');
    useTabStore.getState().close('a');

    await waitFor(() => expect(tabs()).toBeNull());
  });
});
