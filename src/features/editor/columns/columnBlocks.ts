import { createBlockSpec } from '@blocknote/core';
import { dropBesideExtension } from '@/features/editor/columns/dropBeside';
import { repairColumnsExtension } from '@/features/editor/columns/repairColumns';

/** Blocks next to each other. Its children are the columns, from left to right. */
export const columnList = createBlockSpec(
  {
    type: 'columnList',
    propSchema: {},
    content: 'none',
    layoutOnly: true,
    children: { allow: ['column'], min: 2 },
  },
  {
    renderFrame: () => {
      const dom = document.createElement('div');
      dom.className = 'column-list';
      return { dom, slot: dom };
    },
  },
  [dropBesideExtension, repairColumnsExtension],
);

/** One column. `width` is its share of the row, in proportion to the other columns. */
export const column = createBlockSpec(
  {
    type: 'column',
    propSchema: { width: { default: 1 } },
    content: 'none',
    layoutOnly: true,
    placeable: 'namedOnly',
    children: { allow: 'blocks', exclude: ['columnList'] },
  },
  {
    renderFrame: (block) => {
      const dom = document.createElement('div');
      dom.className = 'column';
      const update = ({ props }: { props: { width: number } }) => {
        dom.style.flexGrow = String(props.width > 0 ? props.width : 1);
      };
      update(block);
      return { dom, slot: dom, update };
    },
  },
);
