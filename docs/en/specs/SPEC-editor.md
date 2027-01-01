# Spec: editor

## Objective

A page has content: blocks the user writes, formats and rearranges like in Notion. Everything is saved automatically and is there again after a restart.

The editor is BlockNote. This module wires it into the page view, maps its document to the `block` records, restyles its slash menu and stores images on disk.

It is delivered in three steps, one pull request each:

1. Editor, persistence and autosave (#13)
2. Slash menu as designed (#14)
3. Images (#15)

Columns (#162) follow after the MVP, in two pull requests: the blocks with creating, stacking and export first, resizing second.

## Tech stack

| Area          | Choice                                                                                                                                                                 |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Editor        | `@blocknote/core`, `@blocknote/react`; `@tiptap/pm` (MIT) for the editor plugins of our own, in the version core uses                                                  |
| Editor UI     | `@blocknote/shadcn`, so menus and toolbars use the app's theme variables                                                                                               |
| Localisation  | BlockNote's own dictionaries for `en` and `de`                                                                                                                         |
| Image display | The app's own `notiva-image` URL scheme, which serves the image directory only (WebView2 on Windows loads it as `http://notiva-image.localhost/<name>`, see app-shell) |

## Behaviour

### Editing (#13)

- Below the title the page shows the editor. An empty page shows one empty paragraph with a placeholder.
- Block types in the MVP: paragraph, headings 1 to 3, bullet list, numbered list, check list, code block, quote, image. BlockNote's other default blocks (table, toggle, file, video, audio) are switched off so that nothing can be written that export and search do not handle yet.
- Blocks have a drag handle and a `+` on hover. They show as soon as the pointer enters the gutter beside the text (96 px), not only after it was over the block. Nested blocks (indented list items) are supported.
- Blocks are selected whole, shown in blue: a press on a block's handle selects that block while the handle's menu is open; pressing the left button on empty space beside the text and dragging draws a rectangle and selects every top-level block it touches, so that Backspace and copy act on all of them. A click on empty space ends the selection.
- Undo, redo and the usual formatting shortcuts come from BlockNote and apply within one editor session.
- An app-level capture-phase `beforeinput` guard drops undo/redo events whose target is not the focused field. This keeps the web view's single document history from undoing editor content while the title or another input has focus, and also covers interactive blocks.
- Pressing Enter in the title moves the cursor into the first block.

### Saving (#13)

- Changes are saved 500 ms after the last edit, without a save button.
- Pending changes are also saved when the page is left, when the window loses focus and before the window closes.
- Saving sends the whole document of the page. The backend compares it with what is stored and only writes blocks that are new, changed, moved or removed.
- Block ids are BlockNote's ids and become the record ids, so a block keeps its identity across saves and restarts.
- If saving fails, the editor keeps the content and tries again with the next change. A small notice says that the last change could not be saved.

### Slash menu (#14)

- Typing `/` opens the menu; typing further filters it. The current filter text is shown in a search row at the top.
- Groups: "Suggested" and "Basic blocks".
- Each entry shows a Lucide icon, its name and, on the right, its Markdown shortcut (`#`, `##`, `-`, `1.`, `[]`, `>`, ` ``` `).
- "Page" creates a subpage of the open page, puts a link to it where the slash was typed and opens it with its title focused (see `SPEC-pages.md`). "Database" is described in `SPEC-database-embed.md`.
- Arrow keys move the selection, Enter inserts, Escape closes. The footer reads "Close menu" with `esc`.

### Images (#15)

- An image can be added from the slash menu with a file picker, by dropping a file on the editor and by pasting from the clipboard.
- The file is stored in `<app data dir>/images` under a new, random name. The block stores a URL of the app's own scheme, `notiva-image://localhost/<file name>`, never the bytes and never an absolute path.
- Accepted: PNG, JPEG, GIF, WebP, up to 20 MiB. The format is recognised from the content, not from the file name. Anything else is refused with a message below the editor.
- Deleting an image block leaves the file in place for now; removing unused files belongs to trash and history (#25).

### Columns (#162)

Blocks can be placed next to each other.

- **Create.** Dragging a block to the left or right edge of another block puts the two side by side. A vertical line shows where the block will land. Dragging to the edge of a column, or into the gap between two, adds a column there, as wide as the others are on average. The edge is the outer 32 px of a block, or 15 % of its width if that is less. Beside the text, where the block handles are, dragging sorts blocks and makes no columns. The edges of a nested block are those of the top-level block or column it is in.
- **Count.** Two to five columns. With five, no line is shown at the edges and a drop there does nothing, also for a block of the same row.
- **Content.** A column holds any blocks, several of them below each other, including images and an embedded database. It cannot hold further columns: a layout is not dropped inside one, not even below a list item.
- **Width.** Columns start equally wide. Dragging the gap between two columns moves width from one to the other; neither gets narrower than a tenth of the row. Widths are proportions, so they hold when the window is resized.
- **Removing.** Moving or deleting the last block of a column removes the column. When one column is left, its blocks become ordinary blocks again. Erasing the text of the last block keeps the column; one more Backspace removes it.
- **Narrow windows.** When the text area is narrower than 480 px, the columns are stacked, left to right becoming top to bottom. The stored layout does not change. While they are stacked, no columns can be made by dragging.
- **Keyboard.** The arrow keys move the cursor into, between and out of columns. Undo and redo include creating, moving and resizing.
- **Selecting.** A drag beside the text selects a column layout as a whole. A block inside a column can be selected with its handle. The layout has no handle: a selected one is moved by the handle of a block selected with it.
- **Embedded database.** Inside a column the table is as wide as the column and scrolls sideways.
- **Export.** Markdown has no columns: their blocks follow each other, column by column from left to right, without a trace of the layout.

#### Why our own blocks

BlockNote's `@blocknote/xl-multi-column` is licensed GPL-3.0 or commercially, which does not fit Notiva's Apache-2.0 license (#159). Its source is not used as a template. `@blocknote/core` (MPL-2.0) provides what is needed to declare container blocks and to place the drop line.

#### Block model

Two block types, both without content of their own:

| Type         | Children                                              | Props                                  |
| ------------ | ----------------------------------------------------- | -------------------------------------- |
| `columnList` | `column` only, at least two                           | none                                   |
| `column`     | any block except `columnList`; only in a `columnList` | `width`: number, proportion, default 1 |

They are declared as layout blocks (`layoutOnly`, `children`, `placeable: 'namedOnly'` for `column`, `renderFrame`). Core dissolves a `columnList` with too few children when blocks are removed through its API, but not when they are moved by drag and drop or the keyboard; an editor plugin of ours does the same there, in the same undo step. Dropping at an edge, the limit of five and resizing are ours.

Storage does not change: blocks already nest through `children`, so there is no migration, and search and backlinks work on the blocks inside a column as they do elsewhere.

#### Verified against core 0.58.0

What the design rests on was checked with the first pull request. All three points hold:

- The block handle and dragging work for blocks inside a layout block. The handle of the layout itself never shows, because the pointer in a gap counts for the block beside it.
- `computeDropPosition` shows a vertical line at a block's edge (`block-vertical-left` and `block-vertical-right`). It only draws: the drop is handled in a `handleDrop` of our own, which reads the position from the drop event and does not rely on an earlier `dragover`.
- A `columnList` saved and loaded again is unchanged, ids and widths included.

## Commands

| Command       | Arguments                           | Returns                 |
| ------------- | ----------------------------------- | ----------------------- |
| `load_blocks` | `pageId: string`                    | `Block[]`               |
| `save_blocks` | `pageId: string`, `blocks: Block[]` | nothing                 |
| `save_image`  | the file as the raw request body    | `string`, the image URL |

```ts
// The shape BlockNote uses, so the frontend passes documents through unchanged.
type Block = {
  id: string;
  type: string;
  props: Record<string, unknown>;
  content?: unknown; // inline content; absent for blocks without text
  children: Block[];
};
```

`save_blocks` runs in one transaction. A document that mentions the same block id twice, or a block id that belongs to another page, is refused.

## Data model

Schema version 2 changes one field of `block`:

- `content` becomes `option<array<object> | object>`, flexible. Blocks without text, such as images, have no content.

The plain text for search (`block.text`) is derived in the backend from the inline content when a block is saved.

## Project structure

```
src-tauri/src/
  domain/block.rs            → `Block`, plain-text extraction
  storage/blocks.rs          → block repository: load, save with diff
  storage/migrations/0002_block_content.surql
  commands/blocks.rs
  commands/images.rs         → validates and stores image files
src/features/editor/
  Editor.tsx                 → BlockNote view for one page
  useAutosave.ts             → debounce, flush, retry
  useUndoFocusGuard.ts       → app-level undo/redo event guard
  schema.ts                  → the block types that are switched on
  SlashMenu.tsx              → the custom slash menu
  slashMenuItems.ts          → entries, groups, Markdown shortcuts
  images.ts                  → upload and reference resolution
  columns/                   → the two block specs, dropping at an edge, removing empty columns, resizing
src-tauri/src/export/
  markdown.rs                → writes the blocks of columns one after another
```

## Code style

The frontend does not interpret blocks. It hands BlockNote's document to `save_blocks` and gives BlockNote what `load_blocks` returns. All knowledge about how blocks are stored lives in the backend.

```rust
impl Storage {
    pub async fn load_blocks(&self, page_id: &str) -> Result<Vec<Block>, StorageError>;
    pub async fn save_blocks(&self, page_id: &str, blocks: &[Block]) -> Result<(), StorageError>;
}
```

## Testing strategy

- **Repository tests**: a saved document loads back identically, including nesting, order, props and inline styles; saving again writes nothing; edits, moves and removals are applied; block ids stay stable; the plain text is derived; another page's blocks are untouched; invalid documents are refused.
- **Unit tests** for the plain-text extraction and for the slash menu entries.
- **Component tests** against the fake backend: content loads, an edit is saved after the debounce, leaving the page flushes.
- **End-to-end**: write a few block types, reload, find them again; use the slash menu with the keyboard; insert an image.
- **Columns**: unit tests for building the layout from a drop (left, right, a sixth column); repository test that it loads back identically; export test that the order is left to right without extra blank lines; end-to-end: drag two blocks side by side, reload, drag one out again, and narrow the window.
- A write benchmark is added to the existing benchmark: saving a 200-block page after a one-block edit.

## Boundaries

- **Always:** Save through `save_blocks`. Keep the fake backend in step. Store image references, not paths.
- **Ask first:** Switching on further BlockNote block types. Changing the format of stored blocks.
- **Never:** Serve anything but stored images through the `notiva-image` scheme. Store image bytes in the database.

## Success criteria

- [ ] Headings, lists, checkboxes, code and quotes can be written (#13)
- [ ] Blocks can be moved with the drag handle (#13)
- [ ] Changes are saved without a save button and reloaded after a restart (#13)
- [ ] Block ids stay stable across save and load (#13)
- [ ] Undo/redo and the standard shortcuts work (#13)
- [ ] The slash menu matches the design: search row, two groups, icon, name, Markdown shortcut, footer (#14)
- [ ] Images can be added by picker, drop and paste and are shown again after a restart (#15)

- [ ] Two to five columns are made by dragging blocks to an edge and removed by emptying them (#162)
- [ ] Columns can be resized and keep their proportions; narrow windows stack them (#162)
- [ ] Columns survive a restart, can be undone and are exported in reading order (#162)

## Open questions

- Creating columns works by dragging only, as #162 asks. A slash menu entry would allow it without a mouse. Proposal: not in the first version.
- Five columns in the 720 px reading width are about 130 px each. Proposal: accept that and keep the page width as it is.
- The custom blocks risk named in the project brief (an embedded database block) is not explored here; it belongs to the database feature (#19).
