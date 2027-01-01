import { BlockNoteEditor } from '@blocknote/core';
import { schema } from '@/features/editor/schema';

const paragraph = (id: string, text = id) => ({
  id,
  type: 'paragraph',
  props: { backgroundColor: 'default', textColor: 'default', textAlignment: 'left' },
  content: text ? [{ type: 'text', text, styles: {} }] : [],
  children: [],
});
const column = (id: string, children: object[], width = 1) => ({
  id,
  type: 'column',
  props: { width },
  children,
});
const list = (...children: object[]) => ({ id: 'list', type: 'columnList', props: {}, children });

/** The document as JSON, the way it is handed to `save_blocks`. */
const saved = (editor: { document: unknown }) =>
  JSON.parse(JSON.stringify(editor.document)) as { id: string; type: string }[];

const mounted: BlockNoteEditor<any, any, any>[] = []; // eslint-disable-line @typescript-eslint/no-explicit-any

function open(...blocks: object[]) {
  const editor = BlockNoteEditor.create({ schema, initialContent: blocks as never });
  editor.mount(document.createElement('div'));
  mounted.push(editor);
  return editor;
}

// BlockNote redraws on a timer after a change. It has to run while jsdom still
// exists, or the run fails with "document is not defined".
afterEach(async () => {
  await new Promise((resolve) => setTimeout(resolve));
  for (const editor of mounted.splice(0)) editor.unmount();
});

describe('the column blocks', () => {
  it('load and save a layout unchanged, ids and widths included', () => {
    const blocks = [
      paragraph('above'),
      list(
        column('left', [paragraph('a'), paragraph('b')], 1.25),
        column(
          'right',
          [{ id: 'db', type: 'database', props: { databaseId: 'd' }, children: [] }],
          0.75,
        ),
      ),
    ];

    expect(saved(open(...blocks))).toEqual(blocks);
  });

  it('give each column its share of the row', () => {
    const editor = open(
      list(column('left', [paragraph('a')], 3), column('right', [paragraph('b')], 1)),
    );

    const shares = Array.from(
      editor.domElement!.querySelectorAll<HTMLElement>('.column'),
      (element) => element.style.flexGrow,
    );
    expect(shares).toEqual(['3', '1']);
  });

  it('dissolve when the blocks of all but one column are removed', () => {
    const editor = open(
      list(column('left', [paragraph('a')]), column('right', [paragraph('b'), paragraph('c')])),
    );

    editor.removeBlocks(['a']);

    expect(saved(editor).map((block) => block.id)).toEqual(['b', 'c']);
  });

  it('lose a column whose last block is moved away, and get it back with undo', () => {
    const before = [
      list(
        column('1', [paragraph('a')]),
        column('2', [paragraph('b')]),
        column('3', [paragraph('c')]),
      ),
    ];
    const editor = open(...before);

    editor.setTextCursorPosition('a');
    editor.moveBlocksDown();
    expect(saved(editor)).toEqual([
      list(column('2', [paragraph('a'), paragraph('b')]), column('3', [paragraph('c')])),
    ]);

    editor.undo();
    expect(saved(editor)).toEqual(before);
  });

  it('keep a column whose text was erased', () => {
    const editor = open(list(column('1', [paragraph('a')]), column('2', [paragraph('b')])));

    editor.updateBlock('a', { content: [] });

    expect(saved(editor)).toEqual([
      list(column('1', [paragraph('a', '')]), column('2', [paragraph('b')])),
    ]);
  });
});
