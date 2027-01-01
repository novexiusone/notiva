import { expect, test, type Locator, type Page } from '@playwright/test';
import { dragByHandle } from './blockDrag';
import { dragToPoint } from './support/drag';

const editor = (page: Page) => page.locator('.bn-editor');
const paragraph = (page: Page, text: string) =>
  editor(page).locator('[data-content-type="paragraph"]').filter({ hasText: text });
const line = (page: Page) => page.locator('.prosemirror-dropcursor-vertical');

/**
 * The page as the reader sees it: a string per block, a list per layout with
 * a list per column. The empty line at the end of every page is left out.
 */
type Outline = (string | string[][])[];
const outline = (page: Page): Promise<Outline> =>
  editor(page).evaluate((root) => {
    const text = (block: Element) =>
      (block.querySelector('.bn-block-content')?.textContent ?? '').trim();
    // The line to click on after the last block is drawn, but not a block.
    const children = (parent: Element) =>
      Array.from(parent.children).filter((child) => child.hasAttribute('data-id'));
    const blocks = children(root.querySelector('.bn-block-group')!).map((block) =>
      block.getAttribute('data-node-type') === 'columnList'
        ? children(block).map((column) => children(column).map(text))
        : text(block),
    );
    if (blocks.at(-1) === '') blocks.pop();
    return blocks;
  });

type Seed = { type: string; props?: object; content?: object[]; children?: Seed[] };
const text = (value: string): Seed => ({
  type: 'paragraph',
  content: value ? [{ type: 'text', text: value, styles: {} }] : [],
});
const columns = (...children: Seed[][]): Seed => ({
  type: 'columnList',
  children: children.map((blocks) => ({ type: 'column', props: { width: 1 }, children: blocks })),
});

/** Opens a page "Notes" with these blocks. */
async function open(page: Page, blocks: Seed[], pages: object[] = []) {
  await page.goto('/');
  await expect(page.getByText('No pages yet')).toBeVisible();
  await page.evaluate(
    ({ blocks, pages }) => {
      let count = 0;
      const complete = (block: Seed): object => ({
        ...block,
        id: `b${(count += 1)}`,
        props: block.props ?? {},
        children: (block.children ?? []).map(complete),
      });
      const notes = { id: 'notes', title: 'Notes', parentId: null, position: 0, kind: 'page' };
      window.localStorage.setItem(
        'notiva.fake.pages',
        JSON.stringify([{ ...notes, databaseId: null }, ...pages]),
      );
      window.localStorage.setItem(
        'notiva.fake.blocks',
        JSON.stringify({ notes: blocks.map(complete) }),
      );
    },
    { blocks, pages },
  );
  // The fake backend reads its storage when the app starts.
  await page.reload();
  await page.goto('/#/page/notes');
  await expect(editor(page)).toBeVisible();
}

/** The saved page, without ids. Autosave waits a moment after the last edit. */
const stored = (page: Page) =>
  page.evaluate(() => window.localStorage.getItem('notiva.fake.blocks') ?? '');

/** A point just inside the edge of an element, in the middle of its height. */
async function edge(target: Locator, side: 'left' | 'right') {
  const box = (await target.boundingBox())!;
  return { x: side === 'left' ? box.x + 6 : box.x + box.width - 6, y: box.y + box.height / 2 };
}

const column = (page: Page, index: number) =>
  editor(page).locator('[data-node-type="column"]').nth(index);

test('two blocks are dragged side by side, kept after a reload and taken apart again', async ({
  page,
}) => {
  await open(page, [text('One'), text('Two'), text('Three')]);

  await dragByHandle(
    page,
    paragraph(page, 'Two'),
    await edge(paragraph(page, 'One'), 'right'),
    'below',
  );
  await expect.poll(() => outline(page)).toEqual([[['One'], ['Two']], 'Three']);
  const left = (await column(page, 0).boundingBox())!;
  const right = (await column(page, 1).boundingBox())!;
  expect(left.y).toBe(right.y);
  expect(left.width).toBeCloseTo(right.width, 0);

  // One step to undo, and one to do again.
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => outline(page)).toEqual(['One', 'Two', 'Three']);
  await page.keyboard.press('ControlOrMeta+Shift+z');
  await expect.poll(() => outline(page)).toEqual([[['One'], ['Two']], 'Three']);

  await expect.poll(() => stored(page)).toContain('columnList');
  const saved = await stored(page);
  await page.reload();
  await expect.poll(() => outline(page)).toEqual([[['One'], ['Two']], 'Three']);

  // An edit elsewhere saves the same layout again, ids included.
  await paragraph(page, 'Three').click();
  await page.keyboard.press('End');
  await page.keyboard.type('!');
  await expect.poll(() => stored(page)).toContain('Three!');
  expect(JSON.parse(await stored(page)).notes[0]).toEqual(JSON.parse(saved).notes[0]);

  // Dragged out by the handle inside the column, below the last line.
  const three = (await paragraph(page, 'Three!').boundingBox())!;
  await dragByHandle(
    page,
    paragraph(page, 'Two'),
    { x: three.x + 100, y: three.y + three.height - 3 },
    'below',
  );
  await expect.poll(() => outline(page)).toEqual(['One', 'Three!', 'Two']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => outline(page)).toEqual([[['One'], ['Two']], 'Three!']);
});

test('a vertical line shows the new column, up to the fifth', async ({ page }) => {
  await open(page, [
    columns([text('A')], [text('B')], [text('C')]),
    text('D'),
    text('E'),
    text('F'),
  ]);

  // Between two columns.
  const right = await edge(column(page, 0), 'right');
  await dragByHandle(page, paragraph(page, 'D'), right, 'below', async () => {
    await expect(line(page)).toBeVisible();
    const drawn = (await line(page).boundingBox())!;
    const box = (await column(page, 0).boundingBox())!;
    expect(Math.abs(drawn.x + drawn.width / 2 - (box.x + box.width))).toBeLessThan(2);
    expect(drawn.height).toBeCloseTo(box.height, 0);
  });
  await expect.poll(() => outline(page)).toEqual([[['A'], ['D'], ['B'], ['C']], 'E', 'F']);

  // The left edge of the row.
  await dragByHandle(page, paragraph(page, 'E'), await edge(column(page, 0), 'left'), 'below');
  await expect.poll(() => outline(page)).toEqual([[['E'], ['A'], ['D'], ['B'], ['C']], 'F']);

  // No sixth one: no line, and nothing moves.
  await dragByHandle(
    page,
    paragraph(page, 'F'),
    await edge(column(page, 4), 'right'),
    'below',
    () => expect(page.locator('[class*="prosemirror-dropcursor"]')).toHaveCount(0),
  );
  await page.waitForTimeout(300);
  expect(await outline(page)).toEqual([[['E'], ['A'], ['D'], ['B'], ['C']], 'F']);

  // Into a column, below what is there.
  const last = (await paragraph(page, 'C').boundingBox())!;
  await dragByHandle(
    page,
    paragraph(page, 'F'),
    { x: last.x + last.width / 2, y: last.y + last.height - 3 },
    'below',
  );
  await expect.poll(() => outline(page)).toEqual([[['E'], ['A'], ['D'], ['B'], ['C', 'F']]]);
});

test('sorting blocks along the gutter makes no columns', async ({ page }) => {
  await open(page, [text('One'), text('Two')]);
  const box = (await paragraph(page, 'One').boundingBox())!;

  await dragByHandle(page, paragraph(page, 'Two'), { x: box.x - 20, y: box.y + 2 }, 'below', () =>
    expect(line(page)).toHaveCount(0),
  );

  await expect.poll(() => outline(page)).toEqual(['Two', 'One']);
});

test('a column goes with its last block, and the layout with its last but one column', async ({
  page,
}) => {
  await open(page, [columns([text('A')], [text('B')], [text('C'), text('D')]), text('E')]);

  // Moved with the keyboard: down from its column into the next.
  await paragraph(page, 'A').click();
  await page.keyboard.press('ControlOrMeta+Shift+ArrowDown');
  await expect
    .poll(() => outline(page))
    .toEqual([
      [
        ['A', 'B'],
        ['C', 'D'],
      ],
      'E',
    ]);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => outline(page)).toEqual([[['A'], ['B'], ['C', 'D']], 'E']);

  // Deleted: emptying the line keeps the column, one more Backspace removes it.
  await paragraph(page, 'B').click();
  await page.keyboard.press('End');
  await page.keyboard.press('Backspace');
  await expect.poll(() => outline(page)).toEqual([[['A'], [''], ['C', 'D']], 'E']);
  await page.keyboard.press('Backspace');
  await expect.poll(async () => (await outline(page))[0]).toHaveLength(2);
  await page.keyboard.press('ControlOrMeta+z');
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => outline(page)).toEqual([[['A'], ['B'], ['C', 'D']], 'E']);

  // Dragged from one column to the other edge of the row: the columns are swapped around.
  await dragByHandle(page, paragraph(page, 'A'), await edge(column(page, 2), 'right'), 'below');
  await expect.poll(() => outline(page)).toEqual([[['B'], ['C', 'D'], ['A']], 'E']);
});

test('a narrow window stacks the columns without changing them', async ({ page }) => {
  await open(page, [columns([text('A')], [text('B')], [text('C')]), text('D')]);
  const before = await stored(page);

  await page.setViewportSize({ width: 720, height: 800 });
  const width = (await editor(page).boundingBox())!.width;
  expect(width).toBeLessThan(480);
  const [a, b, c] = await Promise.all([0, 1, 2].map((index) => column(page, index).boundingBox()));
  expect(b!.y).toBeGreaterThanOrEqual(a!.y + a!.height);
  expect(c!.y).toBeGreaterThanOrEqual(b!.y + b!.height);
  for (const box of [a, b, c]) expect(box!.width).toBeCloseTo(width, 0);

  // Nothing can be put beside a block that has no room beside it.
  await dragByHandle(
    page,
    paragraph(page, 'D'),
    await edge(paragraph(page, 'B'), 'right'),
    'below',
    () => expect(line(page)).toHaveCount(0),
  );
  await expect.poll(async () => (await outline(page))[0]).toHaveLength(3);
  await page.keyboard.press('ControlOrMeta+z');

  await page.setViewportSize({ width: 1280, height: 800 });
  await expect
    .poll(async () => (await column(page, 1).boundingBox())!.y)
    .toBe((await column(page, 0).boundingBox())!.y);
  expect(JSON.parse(await stored(page)).notes[0]).toEqual(JSON.parse(before).notes[0]);
});

test('the arrow keys go into, between and out of columns', async ({ page }) => {
  await open(page, [text('Above'), columns([text('A')], [text('B')]), text('Below')]);

  await paragraph(page, 'Above').click();
  await page.keyboard.press('End');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('1');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('2');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.press('ArrowRight');
  await page.keyboard.type('3');
  await expect.poll(() => outline(page)).toEqual(['Above', [['1A'], ['2B']], '3Below']);

  // Up again: through the columns to the line above them.
  for (let press = 0; press < 4; press += 1) await page.keyboard.press('ArrowUp');
  await page.keyboard.type('4');
  await expect
    .poll(() => outline(page))
    .toEqual([expect.stringContaining('4'), [['1A'], ['2B']], '3Below']);
});

test('a drag beside the text selects the layout, a handle the block in its column', async ({
  page,
}) => {
  await open(page, [text('Above'), columns([text('A')], [text('B'), text('C')]), text('Below')]);
  const highlights = page.locator('.bn-block-highlight');
  const frame = (await editor(page).boundingBox())!;
  const layout = (await editor(page).locator('[data-node-type="columnList"]').boundingBox())!;

  await page.mouse.move(frame.x + frame.width + 20, layout.y + 4);
  await page.mouse.down();
  await page.mouse.move(frame.x + frame.width - 40, layout.y + layout.height - 4, { steps: 6 });
  await page.mouse.up();
  await expect(highlights).toHaveCount(1);
  expect((await highlights.boundingBox())!.width).toBeCloseTo(layout.width, 0);
  await page.keyboard.press('Backspace');
  await expect.poll(() => outline(page)).toEqual(['Above', 'Below']);
  await page.keyboard.press('ControlOrMeta+z');
  await expect.poll(() => outline(page)).toEqual(['Above', [['A'], ['B', 'C']], 'Below']);

  // With the text around it, and gone the same way.
  await page.mouse.move(frame.x + frame.width + 20, frame.y + 4);
  await page.mouse.down();
  await page.mouse.move(frame.x + frame.width - 40, layout.y + layout.height - 4, { steps: 6 });
  await page.mouse.up();
  await expect(highlights).toHaveCount(2);
  await page.keyboard.press('Backspace');
  await expect.poll(() => outline(page)).toEqual(['Below']);
  await page.keyboard.press('ControlOrMeta+z');

  const target = paragraph(page, 'C');
  await target.hover();
  const handle = page.locator('.bn-side-menu [draggable="true"]');
  await expect(handle).toBeVisible();
  await handle.click();
  await expect(highlights).toHaveCount(1);
  const box = (await target.boundingBox())!;
  const drawn = (await highlights.boundingBox())!;
  expect(drawn.width).toBeCloseTo(box.width, 0);
  expect(Math.abs(drawn.y - box.y)).toBeLessThan(6);
});

test('a selected layout is dragged as a whole, but not into a column', async ({ page }) => {
  const item = { ...text('Item'), type: 'bulletListItem', children: [text('Sub')] };
  await open(page, [
    text('Above'),
    columns([text('A')], [text('B')]),
    columns([item], [text('D')]),
    text('End'),
  ]);
  const before = ['Above', [['A'], ['B']], [['Item'], ['D']], 'End'];
  await expect.poll(() => outline(page)).toEqual(before);

  /** Selects the first line and the layout below it, and drags both by the line's handle. */
  const drag = async (target: Locator) => {
    const frame = (await editor(page).boundingBox())!;
    const layout = (await editor(page).locator('.column-list').first().boundingBox())!;
    await page.mouse.move(frame.x + frame.width + 20, frame.y + 4);
    await page.mouse.down();
    await page.mouse.move(frame.x + frame.width - 40, layout.y + layout.height - 6, { steps: 6 });
    await page.mouse.up();
    await expect(page.locator('.bn-block-highlight')).toHaveCount(2);
    const box = (await target.boundingBox())!;
    const drop = { x: box.x + 60, y: box.y + box.height - 3 };
    await dragByHandle(page, paragraph(page, 'Above'), drop, 'below');
  };

  // The line below a list item is inside the column, where the schema alone would allow it.
  await drag(paragraph(page, 'Sub'));
  await page.waitForTimeout(300);
  expect(await outline(page)).toEqual(before);

  await drag(paragraph(page, 'End'));
  await expect
    .poll(() => outline(page))
    .toEqual([[['Item'], ['D']], 'End', 'Above', [['A'], ['B']]]);
});

test('an embedded database is as wide as its column and scrolls sideways', async ({ page }) => {
  const database = { type: 'database', props: { databaseId: 'db' } };
  const row = (id: string, title: string, position: number) => ({
    id,
    title,
    parentId: 'db',
    position,
    kind: 'page',
    databaseId: 'db',
  });
  await open(
    page,
    [text('Above'), columns([text('Left')], [database]), text('Below')],
    [
      { ...row('db', 'Tasks', 0), parentId: 'notes', kind: 'database', databaseId: null },
      row('r0', 'Write spec', 0),
      row('r1', 'Build it', 1),
    ],
  );
  const grid = column(page, 1).getByRole('grid');
  await expect(grid).toBeVisible();
  for (const name of ['Notes', 'Owner']) {
    await column(page, 1).getByRole('button', { name: 'Add a property' }).click();
    await page
      .getByRole('dialog', { name: 'Add a property' })
      .getByRole('button', { name: 'Text' })
      .click();
    await page.getByRole('textbox', { name: 'Property name' }).fill(name);
    await page.keyboard.press('Enter');
  }

  const [left, right] = [await column(page, 0).boundingBox(), await column(page, 1).boundingBox()];
  expect(left!.width).toBeCloseTo(right!.width, 0);
  const block = (await column(page, 1).locator('[data-content-type="database"]').boundingBox())!;
  // The row handles use the gap, and nothing reaches into the other column.
  expect(block.x).toBeGreaterThanOrEqual(left!.x + left!.width - 1);
  expect(block.x + block.width).toBeLessThanOrEqual(right!.x + right!.width + 1);
  const scrolled = await grid.evaluate((element) => {
    let box: HTMLElement | null = element as HTMLElement;
    while (box && getComputedStyle(box).overflowX !== 'auto') box = box.parentElement;
    if (!box) return 0;
    box.scrollLeft = 1000;
    return box.scrollLeft;
  });
  expect(scrolled).toBeGreaterThan(0);

  // A row dragged to the text of the other column becomes a link there.
  const target = (await paragraph(page, 'Left').boundingBox())!;
  await dragToPoint(page, column(page, 1).getByRole('button', { name: 'Drag Build it' }), {
    x: target.x + 60,
    y: target.y + target.height - 3,
  });
  await expect
    .poll(async () => (await outline(page))[1])
    .toEqual([['Left', expect.stringContaining('Build it')], [expect.any(String)]]);
});
