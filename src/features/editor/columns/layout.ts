/** A column layout holds at most this many columns. */
export const MAX_COLUMNS = 5;

/**
 * Below this width of the text area the columns are stacked. The rule for
 * `.column` in globals.css repeats the number.
 */
export const STACK_BELOW = 480;

export type Side = 'left' | 'right';

/** What the layout needs to know of a block; new layout blocks get their id from the editor. */
export type LayoutBlock = {
  id?: string;
  type: string;
  props?: Record<string, unknown>;
  content?: unknown;
  children: LayoutBlock[];
};

const column = (children: LayoutBlock[], width = 1): LayoutBlock => ({
  type: 'column',
  props: { width },
  children,
});

const widthOf = (block: LayoutBlock) => Number(block.props?.width ?? 1);

/** The block without the blocks of these ids, at any depth. */
function without(block: LayoutBlock, ids: ReadonlySet<string>): LayoutBlock {
  return {
    ...block,
    children: block.children
      .filter((child) => child.id === undefined || !ids.has(child.id))
      .map((child) => without(child, ids)),
  };
}

/** Whether the block is a column layout or has one somewhere inside. */
export function containsColumns(block: LayoutBlock): boolean {
  return block.type === 'columnList' || block.children.some(containsColumns);
}

/**
 * What takes the place of `target` when the dragged blocks are dropped at its
 * edge. An ordinary block and the dragged ones become two columns; a layout
 * gets a new column beside the one with `columnId`, as wide as the others are
 * on average. Dragged blocks that come from inside the target leave their old
 * place, and a column they leave empty goes.
 *
 * Returns null where nothing can be put: a sixth column, a layout inside a
 * layout, or beside a block that is itself being dragged.
 */
export function placeBeside(
  target: LayoutBlock,
  dragged: LayoutBlock[],
  side: Side,
  columnId?: string,
): LayoutBlock | null {
  const ids = new Set(dragged.flatMap((block) => block.id ?? []));
  if (dragged.length === 0 || dragged.some(containsColumns)) return null;
  if (target.id !== undefined && ids.has(target.id)) return null;

  const rest = without(target, ids);
  if (target.type !== 'columnList') {
    const kept = column([rest]);
    const added = column(dragged);
    return { type: 'columnList', children: side === 'left' ? [added, kept] : [kept, added] };
  }

  if (target.children.length >= MAX_COLUMNS) return null;
  const columns = rest.children.filter((child) => child.children.length > 0);
  const index = columns.findIndex((child) => child.id === columnId);
  if (index === -1) return null;
  const width = columns.reduce((sum, child) => sum + widthOf(child), 0) / columns.length;
  columns.splice(side === 'left' ? index : index + 1, 0, column(dragged, width));
  return { ...rest, children: columns };
}
