import { expect, test, type Page } from '@playwright/test';

const title = (page: Page) => page.getByRole('main').getByRole('textbox', { name: 'Page title' });
const grid = (page: Page) => page.getByRole('grid', { name: 'Books' });
const properties = (page: Page) => page.getByRole('group', { name: 'Properties' });
const value = (page: Page, name: string) =>
  properties(page).getByRole('button', { name: new RegExp(`^${name}( |$)`) });

async function cell(page: Page, rowName: string) {
  await grid(page).getByRole('columnheader', { name: 'Author', exact: true }).waitFor();
  const headers = await grid(page).getByRole('columnheader').allTextContents();
  const index = headers.indexOf('Author');
  expect(index, 'Author column').toBeGreaterThanOrEqual(0);
  return grid(page)
    .getByRole('row', { name: rowName, exact: true })
    .getByRole('gridcell')
    .nth(index);
}

async function openEditor(page: Page, rowName: string) {
  await (await cell(page, rowName)).click();
  return page.getByRole('dialog', { name: 'Author' });
}

test.beforeEach(async ({ page }) => {
  await page.goto('/');
  await expect(page.getByText('No pages yet')).toBeVisible();
  await page.evaluate(() => {
    const database = (id: string, title: string, position: number) => ({
      id,
      title,
      parentId: null,
      position,
      kind: 'database',
      databaseId: null,
    });
    const row = (id: string, title: string, databaseId: string, position: number) => ({
      id,
      title,
      parentId: databaseId,
      position,
      kind: 'page',
      databaseId,
    });
    const pages = [
      database('books', 'Books', 0),
      row('dune', 'Dune', 'books', 0),
      row('emma', 'Emma', 'books', 1),
      database('people', 'People', 1),
      row('herbert', 'Frank Herbert', 'people', 0),
      row('asimov', 'Isaac Asimov', 'people', 1),
    ];
    const properties = [
      {
        id: 'author',
        databaseId: 'books',
        name: 'Author',
        type: 'relation',
        position: 0,
        options: [],
        targetId: 'people',
      },
    ];
    window.localStorage.setItem('notiva.fake.pages', JSON.stringify(pages));
    window.localStorage.setItem(
      'notiva.fake.databases',
      JSON.stringify({ properties, views: [], cells: { dune: { author: ['herbert'] } } }),
    );
  });
  await page.reload();
  await page.goto('/#/page/books');
  await expect(grid(page)).toBeVisible();
});

test('links, searches, unlinks and follows relations in the table and on row pages', async ({
  page,
}) => {
  let editor = await openEditor(page, 'Emma');
  await expect(editor.getByRole('option')).toHaveText(['Frank Herbert', 'Isaac Asimov']);
  await editor.getByRole('combobox').fill('asimov');
  await expect(editor.getByRole('option')).toHaveText(['Isaac Asimov']);
  await editor.getByRole('option', { name: 'Isaac Asimov' }).click();
  // The list stays open, so a second row is picked without opening it again.
  await editor.getByRole('combobox').fill('');
  await editor.getByRole('option', { name: 'Frank Herbert' }).click();
  await page.keyboard.press('Escape');
  await expect(editor).toHaveCount(0);
  await expect((await cell(page, 'Emma')).getByRole('link')).toHaveText([
    'Isaac Asimov',
    'Frank Herbert',
  ]);
  // Two links fill the cell, so a click would follow one of them.
  await (await cell(page, 'Emma')).press('Enter');
  await editor.getByRole('option', { name: 'Frank Herbert' }).click();
  await page.keyboard.press('Escape');
  await expect((await cell(page, 'Emma')).getByRole('link')).toHaveText(['Isaac Asimov']);

  await page.reload();
  await expect((await cell(page, 'Emma')).getByRole('link')).toHaveText(['Isaac Asimov']);
  editor = await openEditor(page, 'Emma');
  await editor.getByRole('option', { name: 'Isaac Asimov' }).click();
  await expect((await cell(page, 'Emma')).getByRole('link')).toHaveCount(0);
  await page.keyboard.press('Escape');

  editor = await openEditor(page, 'Emma');
  await editor.getByRole('option', { name: 'Frank Herbert' }).click();
  await page.keyboard.press('Escape');
  await (await cell(page, 'Emma')).getByRole('link', { name: 'Frank Herbert' }).click();
  await expect(title(page)).toHaveValue('Frank Herbert');

  const incoming = page.getByRole('navigation', { name: 'Linked from' });
  await expect(incoming.getByRole('heading', { name: 'Author' })).toBeVisible();
  await incoming.getByRole('link', { name: 'Emma' }).click();
  await expect(title(page)).toHaveValue('Emma');
  await expect(value(page, 'Author')).toHaveAccessibleName('Author Frank Herbert');

  await value(page, 'Author').click();
  editor = page.getByRole('dialog', { name: 'Author' });
  await editor.getByRole('option', { name: 'Frank Herbert' }).click();
  await page.keyboard.press('Escape');
  await expect(value(page, 'Author')).toHaveAccessibleName('Author Empty');
  await page.getByRole('article').getByRole('link', { name: 'Books' }).click();
  await expect((await cell(page, 'Emma')).getByRole('link')).toHaveCount(0);
});

test('locked relation cells stay readable and their links and incoming relations work', async ({
  page,
}) => {
  await page.evaluate(() => {
    const pages = JSON.parse(window.localStorage.getItem('notiva.fake.pages') ?? '[]') as {
      id: string;
      lock?: string;
    }[];
    window.localStorage.setItem(
      'notiva.fake.pages',
      JSON.stringify(pages.map((page) => (page.id === 'books' ? { ...page, lock: 'all' } : page))),
    );
  });
  await page.reload();
  await expect(grid(page)).toBeVisible();

  const linked = await cell(page, 'Dune');
  await expect(linked).toHaveAttribute('aria-readonly', 'true');
  await expect(page.getByRole('dialog', { name: 'Author' })).toHaveCount(0);
  await linked.getByRole('link', { name: 'Frank Herbert' }).focus();
  await page.keyboard.press('Enter');
  await expect(title(page)).toHaveValue('Frank Herbert');
  await page
    .getByRole('navigation', { name: 'Linked from' })
    .getByRole('link', { name: 'Dune' })
    .click();

  await expect(title(page)).toHaveValue('Dune');
  await expect(properties(page).getByRole('link', { name: 'Frank Herbert' })).toBeVisible();
  await expect(value(page, 'Author')).toHaveCount(0);
});
