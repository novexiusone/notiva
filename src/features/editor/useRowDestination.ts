import { useMemo, useState } from 'react';
import type { DropAnchor, RowDestination } from '@/features/databases/rowDestination';
import type { useCreateBlockNote } from '@blocknote/react';

type Editor = ReturnType<typeof useCreateBlockNote>;
type Point = { x: number; y: number };
type AnyBlock = { id: string; type: string; props: object; children: AnyBlock[] };

function findDatabaseBlock(blocks: AnyBlock[], databaseId: string): AnyBlock | null {
  for (const block of blocks) {
    const props = block.props as { databaseId?: string };
    if (block.type === 'database' && props.databaseId === databaseId) return block;
    const below = findDatabaseBlock(block.children, databaseId);
    if (below) return below;
  }
  return null;
}

/** The element of a block as it is laid out: its own, or that of a column layout or column. */
const elementOf = (root: Element, id: string) =>
  root.querySelector(`:is([data-node-type="blockOuter"], .column-list, .column)[data-id="${id}"]`);

/**
 * The blocks a row can be dropped between at this point: those of the page,
 * or those of the column under the pointer.
 */
function blocksAt(root: Element, blocks: AnyBlock[], { x, y }: Point): AnyBlock[] {
  const contains = (block: AnyBlock) => {
    const box = elementOf(root, block.id)?.getBoundingClientRect();
    return box && x >= box.left && x <= box.right && y >= box.top && y <= box.bottom;
  };
  const layout = blocks.find((block) => block.type === 'columnList' && contains(block));
  return layout?.children.find(contains)?.children ?? blocks;
}

/**
 * Lets a database inside this page hand one of its rows to the page. `line` is
 * where the link would go while a row is dragged over the text.
 */
export function useRowDestination(editor: unknown, pageId: string, canReceive: boolean) {
  const [line, setLine] = useState<DropAnchor['line'] | null>(null);

  const destination = useMemo<RowDestination>(() => {
    // The custom schema gives the editor a type of its own; only blocks and ids matter here.
    const blocks = editor as Editor;
    return {
      pageId,
      canReceive,
      anchorAt: ({ x, y }, databaseId) => {
        const root = blocks.domElement;
        if (!root) return null;
        const around = root.getBoundingClientRect();
        if (x < around.left - 60 || x > around.right + 20) return null;
        if (y < around.top - 20 || y > around.bottom + 200) return null;
        const own = root.querySelector(`[data-database-block="${databaseId}"]`);
        const inside = own?.getBoundingClientRect();
        const candidates = blocksAt(root, blocks.document as unknown as AnyBlock[], { x, y });
        // Beside the database there is only the margin, unless it is in a column.
        const inColumn = own?.closest('.column')?.getBoundingClientRect();
        const beside = inColumn && (x < inColumn.left || x > inColumn.right);
        if (inside && !beside && y >= inside.top && y <= inside.bottom) return null;

        let last: { id: string; box: DOMRect } | null = null;
        for (const block of candidates) {
          const element = elementOf(root, block.id);
          if (!element) continue;
          const box = element.getBoundingClientRect();
          if (y < box.top + box.height / 2) {
            const at = { left: box.left, top: box.top, width: box.width };
            return { blockId: block.id, placement: 'before', line: at };
          }
          last = { id: block.id, box };
        }
        if (!last) return null;
        const { left, bottom, width } = last.box;
        return { blockId: last.id, placement: 'after', line: { left, top: bottom, width } };
      },
      showLine: (anchor) => setLine(anchor?.line ?? null),
      insertLink: (linkedPageId, databaseId, anchor) => {
        const document = blocks.document as unknown as AnyBlock[];
        const reference = anchor?.blockId ?? findDatabaseBlock(document, databaseId)?.id;
        if (reference === undefined) return;
        blocks.insertBlocks(
          [
            {
              type: 'paragraph',
              content: [{ type: 'pageLink', props: { pageId: linkedPageId } }, ' '],
            } as never,
          ],
          reference,
          anchor?.placement ?? 'after',
        );
      },
    };
  }, [editor, pageId, canReceive]);

  return { destination, line };
}
