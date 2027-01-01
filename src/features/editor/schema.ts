import {
  BlockNoteSchema,
  createHeadingBlockSpec,
  defaultBlockSpecs,
  defaultInlineContentSpecs,
} from '@blocknote/core';
import { databaseBlock } from '@/features/databases/databaseBlockSpec';
import { column, columnList } from '@/features/editor/columns/columnBlocks';
import { pageLink } from '@/features/links/pageLinkSpec';

/**
 * The block types of the MVP and the two of the column layout. BlockNote's other default blocks stay off until
 * search and export can handle them.
 */
export const schema = BlockNoteSchema.create({
  blockSpecs: {
    paragraph: defaultBlockSpecs.paragraph,
    heading: createHeadingBlockSpec({ levels: [1, 2, 3], allowToggleHeadings: false }),
    bulletListItem: defaultBlockSpecs.bulletListItem,
    numberedListItem: defaultBlockSpecs.numberedListItem,
    checkListItem: defaultBlockSpecs.checkListItem,
    codeBlock: defaultBlockSpecs.codeBlock,
    quote: defaultBlockSpecs.quote,
    image: defaultBlockSpecs.image,
    database: databaseBlock(),
    columnList: columnList(),
    column: column(),
  },
  inlineContentSpecs: {
    ...defaultInlineContentSpecs,
    pageLink,
  },
});
