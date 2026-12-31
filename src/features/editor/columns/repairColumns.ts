import { createExtension, fixLayoutBlock, isEmptyLayoutChild } from '@blocknote/core';
import type { Node } from '@tiptap/pm/model';
import { Plugin, PluginKey, type EditorState, type Transaction } from '@tiptap/pm/state';

function blockIds(doc: Node) {
  const ids = new Set<unknown>();
  doc.descendants((node) => {
    if (node.attrs.id) ids.add(node.attrs.id);
    return !node.isTextblock;
  });
  return ids;
}

/**
 * Removes the columns whose last block was moved away, and the layout when one
 * column is left.
 *
 * The schema does not allow a column without blocks, so ProseMirror puts an
 * empty paragraph where the last one was. That paragraph is new, which tells
 * it from a line the user emptied and is about to write in again.
 */
export function repairColumns(
  transactions: readonly Transaction[],
  before: EditorState,
  after: EditorState,
): Transaction | null {
  if (!transactions.some((transaction) => transaction.docChanged)) return null;
  // Undo and redo restore a document that was in order.
  if (transactions.some((transaction) => transaction.getMeta('history$'))) return null;

  const candidates: { list: Node; position: number }[] = [];
  after.doc.descendants((node, position) => {
    if (node.type.name === 'columnList' && node.children.some(isEmptyLayoutChild))
      candidates.push({ list: node, position });
    return !node.isTextblock;
  });
  if (candidates.length === 0) return null;

  const known = blockIds(before.doc);
  const left = candidates.filter(
    ({ list }) =>
      // A layout that was just pasted or made is as its author wanted it.
      known.has(list.attrs.id) &&
      list.children.some(
        (column) => isEmptyLayoutChild(column) && !known.has(column.firstChild?.attrs.id),
      ),
  );
  if (left.length === 0) return null;

  const transaction = after.tr;
  // From the end, so that the positions before stay right.
  for (const { position } of left.reverse()) fixLayoutBlock(transaction, position);
  return transaction;
}

export const repairColumnsExtension = createExtension({
  key: 'repairColumns',
  prosemirrorPlugins: [
    new Plugin({ key: new PluginKey('repairColumns'), appendTransaction: repairColumns }),
  ],
});
