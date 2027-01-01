import { MAX_COLUMNS, placeBeside, type LayoutBlock } from '@/features/editor/columns/layout';

const block = (id: string, children: LayoutBlock[] = []): LayoutBlock => ({
  id,
  type: 'paragraph',
  children,
});
const column = (id: string, children: LayoutBlock[], width = 1): LayoutBlock => ({
  id,
  type: 'column',
  props: { width },
  children,
});
const list = (...columns: LayoutBlock[]): LayoutBlock => ({
  id: 'list',
  type: 'columnList',
  children: columns,
});

/** The ids of the blocks in each column. */
const ids = (layout: LayoutBlock | null) =>
  layout?.children.map((child) => child.children.map((entry) => entry.id));
const widths = (layout: LayoutBlock | null) => layout?.children.map((child) => child.props?.width);

describe('placeBeside', () => {
  it('makes two equal columns of two blocks, on the side of the drop', () => {
    const left = placeBeside(block('a'), [block('b')], 'left');
    const right = placeBeside(block('a'), [block('b')], 'right');

    expect(left?.type).toBe('columnList');
    expect(ids(left)).toEqual([['b'], ['a']]);
    expect(ids(right)).toEqual([['a'], ['b']]);
    expect(widths(right)).toEqual([1, 1]);
  });

  it('puts all dragged blocks into one column, in order', () => {
    expect(ids(placeBeside(block('a'), [block('b'), block('c')], 'right'))).toEqual([
      ['a'],
      ['b', 'c'],
    ]);
  });

  it('takes a nested block out of the block it is put beside', () => {
    const layout = placeBeside(block('a', [block('b'), block('c')]), [block('b')], 'right');

    expect(ids(layout)).toEqual([['a'], ['b']]);
    expect(layout?.children[0]?.children[0]?.children.map((child) => child.id)).toEqual(['c']);
  });

  it('adds a column to a layout, on either side of the one pointed at', () => {
    const layout = list(column('1', [block('a')]), column('2', [block('b')]));

    expect(ids(placeBeside(layout, [block('c')], 'left', '1'))).toEqual([['c'], ['a'], ['b']]);
    expect(ids(placeBeside(layout, [block('c')], 'right', '1'))).toEqual([['a'], ['c'], ['b']]);
    expect(ids(placeBeside(layout, [block('c')], 'right', '2'))).toEqual([['a'], ['b'], ['c']]);
  });

  it('keeps the widths and makes the new column as wide as the average', () => {
    const layout = list(column('1', [block('a')], 3), column('2', [block('b')], 1));

    expect(widths(placeBeside(layout, [block('c')], 'right', '2'))).toEqual([3, 1, 2]);
  });

  it('moves a block within a layout and drops the column it leaves empty', () => {
    const layout = list(column('1', [block('a')]), column('2', [block('b'), block('c')]));

    expect(ids(placeBeside(layout, [block('a')], 'right', '2'))).toEqual([['b', 'c'], ['a']]);
    expect(ids(placeBeside(layout, [block('b')], 'left', '1'))).toEqual([['b'], ['a'], ['c']]);
  });

  it('refuses a sixth column', () => {
    const columns = Array.from({ length: MAX_COLUMNS }, (_, index) =>
      column(`${index}`, [block(`b${index}`)]),
    );

    expect(placeBeside(list(...columns.slice(1)), [block('x')], 'left', '1')).not.toBeNull();
    expect(placeBeside(list(...columns), [block('x')], 'left', '1')).toBeNull();
  });

  it('refuses a layout inside a layout, and a block beside itself', () => {
    const layout = list(column('1', [block('a')]), column('2', [block('b')]));

    expect(placeBeside(block('x'), [layout], 'left')).toBeNull();
    expect(placeBeside(block('x'), [block('y', [layout])], 'left')).toBeNull();
    expect(placeBeside(block('x'), [block('x')], 'left')).toBeNull();
    expect(placeBeside(layout, [block('a')], 'left', '1')).toBeNull();
    expect(placeBeside(block('x'), [], 'left')).toBeNull();
  });
});
