import {
  fragmentToBlocks,
  getNodeById,
  type BlockNoteEditor,
  type ExtensionFactoryInstance,
} from '@blocknote/core';
import type { DropCursorOptions } from '@blocknote/core/extensions';
import { Plugin, PluginKey } from '@tiptap/pm/state';
import { dropPoint } from '@tiptap/pm/transform';
import type { EditorView } from '@tiptap/pm/view';
import {
  containsColumns,
  placeBeside,
  STACK_BELOW,
  type LayoutBlock,
  type Side,
} from '@/features/editor/columns/layout';

// The blocks are only moved around here, whatever their schema.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type Editor = BlockNoteEditor<any, any, any>;
type Edge = { targetId: string; columnId?: string; side: Side };
type Beside = Edge & { layout: LayoutBlock; dragged: LayoutBlock[] };

/** How far into a block its edge reaches: a finger's width, less in a narrow column. */
const edgeWidth = (width: number) => Math.min(32, width * 0.15);

const idOf = (element: Element) => element.getAttribute('data-id') ?? '';

/**
 * The left or right edge of a block or column under the pointer.
 *
 * Read from the event alone, not from an earlier `dragover`: WebKitGTK sends a
 * `dragleave` right before the `drop`.
 */
function edgeAt(root: HTMLElement, { clientX: x, clientY: y }: MouseEvent): Edge | null {
  const group = root.querySelector(':scope > .bn-block-group');
  // Stacked columns are not beside each other, so nothing can be put beside a block.
  if (!group || group.getBoundingClientRect().width < STACK_BELOW) return null;

  const target = Array.from(group.children).find((element) => {
    const box = element.getBoundingClientRect();
    return element.hasAttribute('data-id') && y >= box.top && y <= box.bottom;
  });
  if (!target) return null;
  const targetId = idOf(target);

  if (target.getAttribute('data-node-type') !== 'columnList') {
    const box = target.getBoundingClientRect();
    const reach = edgeWidth(box.width);
    if (x >= box.left && x <= box.left + reach) return { targetId, side: 'left' };
    if (x <= box.right && x >= box.right - reach) return { targetId, side: 'right' };
    return null;
  }

  const columns = Array.from(target.children, (element) => ({
    columnId: idOf(element),
    box: element.getBoundingClientRect(),
  }));
  for (const [index, { columnId, box }] of columns.entries()) {
    const reach = edgeWidth(box.width);
    const next = columns[index + 1]?.box.left ?? box.right;
    // The gap belongs to the column on its left.
    if (x >= box.right - reach && x <= next) return { targetId, columnId, side: 'right' };
    if (x >= box.left && x <= box.left + reach) return { targetId, columnId, side: 'left' };
  }
  return null;
}

/** The blocks being dragged, as they are in this document; none for anything else. */
function draggedBlocks(editor: Editor, view: EditorView): LayoutBlock[] {
  const slice = view.dragging?.slice;
  if (!slice || slice.openStart > 0) return [];
  const blocks = fragmentToBlocks(slice.content).map((block) => editor.getBlock(block.id));
  return blocks.every((block) => block !== undefined) ? (blocks as LayoutBlock[]) : [];
}

/** Whether the position is inside a column. */
function isInColumn(view: EditorView, position: number) {
  const place = view.state.doc.resolve(position);
  for (let depth = place.depth; depth > 0; depth -= 1)
    if (place.node(depth).type.name === 'column') return true;
  return false;
}

/**
 * What a drop here does: puts the blocks beside another one, nothing
 * (`refused`), or what the editor does on its own (null).
 */
function besideAt(editor: Editor, view: EditorView, event: MouseEvent): Beside | 'refused' | null {
  const dragged = draggedBlocks(editor, view);
  if (dragged.length === 0) return null;

  if (dragged.some(containsColumns)) {
    // The schema keeps a layout out of a column, but not out of a list item in a column.
    const pointed = view.posAtCoords({ left: event.clientX, top: event.clientY });
    const slice = view.dragging?.slice;
    if (!pointed || !slice) return null;
    const position = dropPoint(view.state.doc, pointed.pos, slice) ?? pointed.pos;
    return isInColumn(view, position) ? 'refused' : null;
  }

  // Beside the text, where the block handles are, BlockNote moves the pointer to
  // the nearest edge with an event of its own. Dragging up and down there sorts blocks.
  if (!event.isTrusted) return null;
  const edge = edgeAt(view.dom, event);
  const target = edge && (editor.getBlock(edge.targetId) as LayoutBlock | undefined);
  if (!edge || !target) return null;

  const layout = placeBeside(target, dragged, edge.side, edge.columnId);
  if (layout) return { ...edge, layout, dragged };
  const ids = new Set(dragged.map((block) => block.id));
  const own =
    ids.has(edge.targetId) ||
    target.children
      .find((column) => column.id === edge.columnId)
      ?.children.every((block) => ids.has(block.id));
  // A block at its own edge stays; what is left is a sixth column.
  return own ? null : 'refused';
}

/** Shows the vertical line at the edge where the dragged blocks become a column. */
export const columnDropCursor: DropCursorOptions = {
  hooks: {
    computeDropPosition: ({ editor, event, view, defaultPosition }) => {
      const beside = besideAt(editor, view, event);
      if (beside === 'refused') return null;
      const node = beside && getNodeById(beside.columnId ?? beside.targetId, view.state.doc);
      if (!node) return defaultPosition;
      return { pos: node.posBeforeNode, orientation: `block-vertical-${beside.side}` };
    },
  },
};

/** Moves the dragged blocks beside their target, as one step to undo. */
function moveBeside(editor: Editor, { targetId, layout, dragged }: Beside) {
  const inTarget = new Set<string>();
  const collect = (block: LayoutBlock) => {
    if (block.id !== undefined) inTarget.add(block.id);
    block.children.forEach(collect);
  };
  collect(editor.getBlock(targetId) as LayoutBlock);

  const ids = dragged.flatMap((block) => block.id ?? []);
  const elsewhere = ids.filter((id) => !inTarget.has(id));
  editor.transact(() => {
    if (elsewhere.length > 0) editor.removeBlocks(elsewhere);
    editor.replaceBlocks([targetId], [layout as never]);
    const last = ids.at(-1);
    if (last !== undefined) editor.setTextCursorPosition(last, 'end');
  });
}

export const dropBesideExtension: ExtensionFactoryInstance = ({ editor }) => ({
  key: 'dropBeside',
  prosemirrorPlugins: [
    new Plugin({
      key: new PluginKey('dropBeside'),
      props: {
        handleDrop: (view, event) => {
          const beside = besideAt(editor, view, event);
          if (beside === null) return false;
          if (beside !== 'refused') moveBeside(editor, beside);
          return true;
        },
      },
    }),
  ],
});
