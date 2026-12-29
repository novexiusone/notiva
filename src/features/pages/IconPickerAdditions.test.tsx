import { screen, waitFor, within } from '@testing-library/react';
import { formatIcon, parseIcon, toned } from '@/features/pages/pageIcons';
import { commands } from '@/lib/commands';
import { page, renderApp } from '@/test/renderApp';

const iconOf = async () => (await commands.listPages())[0]!.icon;

async function openPicker() {
  const { user } = renderApp({ pages: [page('a', 'Alpha')], path: '/page/a' });
  const main = await screen.findByRole('main');
  await user.click(await within(main).findByRole('button', { name: 'Add icon' }));
  return user;
}

describe('stored icons', () => {
  it('takes a colour apart from a Lucide icon only', () => {
    expect(parseIcon('Rocket:red')).toEqual({ name: 'Rocket', color: 'red' });
    expect(parseIcon('Rocket:#ff8800')).toEqual({ name: 'Rocket', color: '#ff8800' });
    expect(parseIcon('Rocket')).toEqual({ name: 'Rocket', color: null });
    expect(parseIcon('Nothing:red')).toEqual({ name: 'Nothing:red', color: null });
    expect(formatIcon('Rocket', null)).toBe('Rocket');
  });

  it('gives both people of an emoji the tone', () => {
    const wave = { unicode: 'a', skins: [{ unicode: 'b', hexcode: '1F44B-1F3FF' }] };
    const pair = {
      unicode: 'c',
      skins: [
        { unicode: 'd', hexcode: '1FAF1-1F3FF-200D-1FAF2-1F3FB' },
        { unicode: 'e', hexcode: '1F91D-1F3FF' },
      ],
    };
    expect(toned(wave, 5)).toBe('b');
    expect(toned(wave, 0)).toBe('a');
    expect(toned(pair, 5)).toBe('e');
    expect(toned({ unicode: 'f' }, 3)).toBe('f');
  });
});

describe('icon picker additions', () => {
  beforeEach(() => window.localStorage.clear());

  it('applies the chosen skin tone and remembers it', async () => {
    const user = await openPicker();

    await user.click(await screen.findByRole('button', { name: 'Skin tone: Default' }));
    await user.click(await screen.findByRole('menuitemradio', { name: /Dark$/ }));
    await user.click(await screen.findByRole('button', { name: 'waving hand' }));

    await waitFor(async () => expect(await iconOf()).toBe('👋🏿'));
    expect(window.localStorage.getItem('notiva.skinTone')).toBe('5');
  });

  it('stores the chosen colour with the icon', async () => {
    const user = await openPicker();
    await user.click(await screen.findByRole('tab', { name: 'Icons' }));

    await user.click(screen.getByRole('button', { name: 'Icon colour' }));
    await user.click(await screen.findByRole('button', { name: 'Red' }));
    await user.keyboard('{Escape}');
    await user.click(await screen.findByRole('button', { name: 'Heart' }));

    await waitFor(async () => expect(await iconOf()).toBe('Heart:red'));
  });

  it('asks for the colour when told to', async () => {
    window.localStorage.setItem('notiva.iconAsk', 'true');
    const user = await openPicker();
    await user.click(await screen.findByRole('tab', { name: 'Icons' }));

    await user.click(await screen.findByRole('button', { name: 'Heart' }));
    expect(await iconOf()).toBeNull();
    await user.click(await screen.findByRole('button', { name: 'Blue' }));

    await waitFor(async () => expect(await iconOf()).toBe('Heart:blue'));
  });
});
