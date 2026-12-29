import { useEffect, useLayoutEffect, useState, type RefObject } from 'react';
import type { schema } from '@/features/editor/schema';

type Editor = (typeof schema)['BlockNoteEditor'];

/** A highlighted block: its box, from the top left of the wrapper around the editor. */
export type BlockHighlight = {
  id: string;
  top: number;
  left: number;
  width: number;
  height: number;
};

/** The outer elements of the top-level blocks, in order. */
function topBlocks(root: HTMLElement) {
  return Array.from(
    root.querySelectorAll<HTMLElement>(':scope > .bn-block-group > .bn-block-outer'),
  );
}

/** What a drag cannot start on: text, controls, menus and the window's own drag region. */
const NOT_EMPTY_SPACE =
  '.bn-block-outer, [data-tauri-drag-region], input, textarea, button, a, [role], [contenteditable="true"], [data-radix-popper-content-wrapper]';

/** Empty space of the page: inside the main area, and none of the above. */
function startsDrag(target: Element) {
  return target.closest('main') !== null && target.closest(NOT_EMPTY_SPACE) === null;
}

/** The boxes of the blocks with these ids, relative to the wrapper. */
function measureBlocks(editor: Editor, wrapper: HTMLElement | null, ids: string[]) {
  const root = editor.domElement;
  const frame = wrapper?.getBoundingClientRect();
  if (!root || !frame) return [];
  return ids.flatMap((id) => {
    const element = root.querySelector<HTMLElement>(`.bn-block-outer[data-id="${id}"]`);
    if (!element) return [];
    const rect = element.getBoundingClientRect();
    return [
      {
        id,
        top: rect.top - frame.top,
        left: rect.left - frame.left,
        width: rect.width,
        height: rect.height,
      },
    ];
  });
}

/**
 * Whole selected blocks, as boxes to draw in blue behind them, and a drag
 * that starts beside the text and selects the blocks the rectangle touches.
 *
 * Selected blocks are those the editor's selection spans when it spans more
 * than one, or a block selected through its handle. Dragging also selects the
 * blocks in the editor itself, so that Backspace, copy and the handle's menu
 * work on all of them. The boxes are drawn by the caller; marking the blocks'
 * own elements would not last, as the editor redraws them.
 */
export function useBlockSelection(editor: Editor, wrapper: RefObject<HTMLElement | null>) {
  const [ids, setIds] = useState<string[]>([]);
  const [highlights, setHighlights] = useState<BlockHighlight[]>([]);

  // Boxes follow the blocks: when the selection changes, the text does, or the window resizes.
  useLayoutEffect(() => {
    const update = () => setHighlights(measureBlocks(editor, wrapper.current, ids));
    update();
    if (ids.length === 0) return;
    const unsubscribe = editor.onChange(update);
    window.addEventListener('resize', update);
    return () => {
      unsubscribe();
      window.removeEventListener('resize', update);
    };
  }, [editor, ids, wrapper]);

  useEffect(() => {
    let dragging = false;
    let stoppedAt = 0;
    let start = { x: 0, y: 0 };
    let marquee: HTMLDivElement | null = null;
    /** The blocks under the rectangle right now. */
    let touched: string[] = [];
    /** The blocks of the last drag, while they are still the selection. */
    let picked: string[] = [];

    const fromSelection = () => {
      const view = editor._tiptapEditor.view;
      const blocks = editor.getSelection()?.blocks ?? [];
      // A selection inside one block is plain text selection: no box.
      return 'node' in view.state.selection || blocks.length > 1
        ? blocks.map((block) => block.id)
        : [];
    };

    const unsubscribe = editor.onSelectionChange(() => {
      // The selection the drag itself sets is already shown.
      if (dragging || Date.now() - stoppedAt < 150) return;
      picked = [];
      setIds(fromSelection());
    });

    const onMove = (event: PointerEvent) => {
      const root = editor.domElement;
      if (!root || !marquee) return;
      const box = {
        left: Math.min(start.x, event.clientX),
        top: Math.min(start.y, event.clientY),
        right: Math.max(start.x, event.clientX),
        bottom: Math.max(start.y, event.clientY),
      };
      Object.assign(marquee.style, {
        left: `${box.left}px`,
        top: `${box.top}px`,
        width: `${box.right - box.left}px`,
        height: `${box.bottom - box.top}px`,
      });
      const hit = topBlocks(root).filter((block) => {
        const rect = block.getBoundingClientRect();
        return rect.bottom >= box.top && rect.top <= box.bottom;
      });
      touched = hit.map((block) => block.dataset.id ?? '');
      setIds(touched);
      const first = touched[0];
      const last = touched.at(-1);
      // One block has no range to select; it is shown selected all the same.
      if (first && last && first !== last) editor.setSelection(first, last);
    };

    /** A single block has no range between blocks, so the block itself is selected. */
    const selectAlone = (id: string) => {
      const tiptap = editor._tiptapEditor;
      tiptap.state.doc.descendants((node, position) => {
        if (node.attrs.id !== id) return true;
        tiptap.commands.setNodeSelection(position);
        return false;
      });
    };

    const stop = () => {
      if (dragging) {
        stoppedAt = Date.now();
        picked = editor.isEditable ? touched : [];
        const [first] = touched;
        // With the focus, Backspace and copy act on the selected blocks.
        if (first && editor.isEditable) {
          if (touched.length === 1) selectAlone(first);
          editor._tiptapEditor.view.focus();
        }
      }
      touched = [];
      dragging = false;
      marquee?.remove();
      marquee = null;
      document.removeEventListener('pointermove', onMove);
      document.removeEventListener('pointerup', stop);
      document.removeEventListener('pointercancel', stop);
    };

    // Blocks picked by dragging go as a whole, without an empty line left behind.
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Backspace' && event.key !== 'Delete') return;
      if (picked.length === 0 || !editor.domElement?.contains(event.target as Node)) return;
      event.preventDefault();
      event.stopPropagation();
      editor.removeBlocks(picked);
      picked = [];
      setIds([]);
    };

    const onDown = (event: PointerEvent) => {
      if (event.button !== 0 || !(event.target instanceof Element)) return;
      picked = [];
      // The block handle: its block is shown selected while the handle's menu is open.
      const handle = event.target.closest('.bn-side-menu [draggable="true"]');
      const root = editor.domElement;
      if (handle && root) {
        const rect = handle.getBoundingClientRect();
        const middle = rect.top + rect.height / 2;
        const block = topBlocks(root).find((candidate) => {
          const box = candidate.getBoundingClientRect();
          return box.top <= middle && middle <= box.bottom;
        });
        stoppedAt = Date.now();
        setIds(block?.dataset.id ? [block.dataset.id] : []);
        return;
      }
      if (!startsDrag(event.target)) return;
      dragging = true;
      start = { x: event.clientX, y: event.clientY };
      marquee = document.createElement('div');
      marquee.className = 'bn-marquee';
      document.body.append(marquee);
      // No caret, no native text selection while the rectangle is drawn.
      event.preventDefault();
      // The blocks that were selected are no longer: the caret goes to the end of the last one.
      const last = editor.getSelection()?.blocks.at(-1);
      if (last) editor.setTextCursorPosition(last.id, 'end');
      editor._tiptapEditor.view.dom.blur();
      stoppedAt = Date.now();
      setIds([]);
      document.addEventListener('pointermove', onMove);
      document.addEventListener('pointerup', stop);
      document.addEventListener('pointercancel', stop);
    };

    document.addEventListener('pointerdown', onDown);
    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      unsubscribe();
      document.removeEventListener('pointerdown', onDown);
      document.removeEventListener('keydown', onKeyDown, true);
      stop();
    };
  }, [editor]);

  return highlights;
}
