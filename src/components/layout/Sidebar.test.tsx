import { screen } from '@testing-library/react';
import { page, renderApp } from '@/test/renderApp';

describe('the top row of the sidebar', () => {
  it('switches between the home view and the bookmarks', async () => {
    const { user } = renderApp({
      pages: [{ ...page('a', 'Alpha'), isFavorite: true }, page('b', 'Beta', null, 1)],
    });
    const home = await screen.findByRole('button', { name: 'Home' });
    expect(home).toHaveAttribute('aria-pressed', 'true');
    expect(await screen.findByRole('tree')).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: 'Bookmarks' }));

    expect(screen.queryByRole('tree')).toBeNull();
    expect(screen.getByRole('button', { name: 'Alpha' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Trash' })).toBeNull();

    await user.click(home);
    expect(screen.getByRole('tree')).toBeInTheDocument();
  });
});
