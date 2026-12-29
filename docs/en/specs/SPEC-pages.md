# Spec: pages

## Objective

The user can build a hierarchy of pages: create a page, nest it under another one, rename it, move it and delete it. The sidebar shows the hierarchy as a tree, and clicking a page opens it in the main area. Favourite pages also have a flat list of shortcuts, and a page can have an icon and an image banner.

A page's content is the `editor` module's job; a database's table belongs to `databases`. This module owns the shared page shell, its appearance and its actions.

## Tech stack

| Area              | Choice                                                                                                                                                    |
| ----------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Tree              | react-arborist (virtualised, drag and drop, inline rename)                                                                                                |
| Routing           | TanStack Router, code-based routes, hash history                                                                                                          |
| Menus and dialogs | shadcn/ui `dropdown-menu` and `alert-dialog`                                                                                                              |
| Icons and covers  | Emoji (emojibase data) and curated Lucide icons; local images through the existing `save_image` command, plus a built-in gallery of colours and gradients |
| Panels            | shadcn/ui `popover` for the icon picker, a `dialog`-based sheet for export                                                                                |
| Data fetching     | TanStack Query on top of the page commands                                                                                                                |
| End-to-end tests  | Playwright against the frontend with an in-memory fake backend                                                                                            |

## Behaviour

- **Create.** The `+` in the "Private" header creates a top-level page. The `+` on a row creates a subpage and expands the row. A new page is titled "Untitled", is opened immediately and has its title focused.
- **Create from inside a page.** "Page" in the editor's slash menu creates a subpage below the open page, inserts a link to it in the text (it follows the subpage's title) and opens the new page with its title focused. The subpage appears in the tree like any other. If creating fails, nothing is inserted and a message says so.
- **Open.** Clicking a row opens the page at `/page/<id>`. The open page is highlighted in the tree and in Favourites when present there.
- **Rename.** The title in the main area is editable; the tree follows as you type. "Rename" in the row menu edits the name inline in the tree. An empty title is stored as an empty string and shown as "Untitled".
- **Move.** Rows can be dragged to reorder them or to drop them into another page. A page cannot be dropped into itself or into one of its descendants.
- **Delete.** "Delete" in the row or page menu asks for confirmation and names the number of subpages that go with it. Deleting removes the page and its subpages, including any favourite shortcuts. If the open page is among them, the app goes back to home.
- **Favourites.** "Favourites" sits above "Private" and links directly to every favourited page in page-tree order. A favourite still appears in Private. The star in the open page's header toggles the state, which survives a restart. A favourite's star is yellow (the `favorite` colour token, tuned for light and dark) and not filled; otherwise it is the neutral outline. The section and its empty hint take little space when there are no favourites.
- **Appearance.** A page can have one icon and one cover (called `banner` in the data). An icon is an emoji (stored as the character) or the name of a Lucide icon (stored as its component name, for example `Rocket`; the older names `book`, `checklist`, `document`, `idea`, `heart`, `folder`, `star` and `target` still work). A cover is either a local PNG, JPEG, GIF or WebP image of at most 20 MiB, or an entry of the built-in gallery (stored as `gallery:<id>`). The icon appears above the title, in the sidebar and in the path. The cover spans the top of the page and is 280 px tall. Either can be removed independently; changing appearance does not change the document.
- **Icon picker.** Clicking the icon, or "Add icon", opens a popover with the tabs "Emoji" and "Icons", a filter field, a button that picks a random emoji and "Remove". Emoji are grouped by category with a category bar; the Icons tab offers about 370 curated Lucide icons in the categories General, Files and writing, Work and money, People, Nature, Food, Travel and places, Tech and devices, Arrows and shapes, and Symbols and status, each with a header and a category bar like the emoji tab, the most common icons first. The filter matches icon names within that set. Pages that store any other Lucide icon keep rendering it. There is no upload tab.
- **Cover controls.** While the pointer is over the top right area of a cover (about 260 by 80 px) or focus is inside the controls, three compact controls sit at its top right, fading in and out over 150 ms (instantly with reduced motion): "Change", "Reposition" and "Download". "Change" opens the cover picker. "Reposition" lets an image be dragged up and down inside the cover; "Save position" stores it and "Cancel" drops it. "Download" asks where to save and writes the image there. Gallery covers cannot be repositioned or downloaded.
- **Cover picker.** "Add cover" (above the title and in the menu) and "Change" open a popover with the tabs "Gallery" and "Upload" and "Remove" at its right. "Gallery" shows the section "Color & Gradient". "Upload" chooses an image file. Covers from a link (#108) and from Unsplash (#109) are not part of this module yet. It works with the keyboard and takes its colours from the app's tokens.
- **Add icon and cover.** Moving the pointer over the area above the title shows "Add icon" and "Add cover" for whichever the page does not have yet. They also show while the area has keyboard focus.
- **Top bar.** The open page has a bar at the top edge of the main area. On the left is the path: the ancestors from the top down, each a link, then the page itself, separated by `/` and each with its icon; a long path shortens in the middle. On the right, from left to right, are the localised relative last-edited time, the favourite star and a three-dot menu. The menu has icons and offers appearance, lock, export and delete. Renaming happens in the title or in the tree, and a database is added from the slash menu or the sidebar, not from this menu. "Export" opens the export panel (`SPEC-export.md`). The time comes from `updatedAt`, which title, content, cell and appearance changes advance; favouriting alone does not.
- **Lock.** A page is `none`, `content` or `all` locked, set from the page menu and shown as a lock in the top bar that unlocks it. "Lock content" makes the title, text, icon and banner read-only and stops the page from being deleted or renamed; in a database the rows, cells, properties and views stay editable. "Lock everything" also makes a database's properties, views, rows and cells and its row pages read-only. A locked page is opened and exported as usual. The lock does not advance `updatedAt`.
- **Restart.** The tree, favourites and appearance come from the database. The last opened page and the expanded rows are remembered locally and restored at startup; a remembered page that no longer exists is ignored.

`delete_page` moves the page to the trash (`SPEC-trash.md`); it can be restored or deleted for good through the commands of that spec. The confirmation dialog says so.

### Icon picker additions (proposed, #136)

Not approved yet.

**Skin tone.** A button with a hand, right of the emoji filter, opens the six tones: default, light, medium-light, medium, medium-dark, dark. The chosen tone applies to every emoji that has variants, in the grid and for the random button, and is remembered on the machine (`localStorage`). A page stores the character it got; changing the tone later changes no page. Emoji that combine two people are shown in one tone for both.

**Icon colour.** A button with a dot, right of the icon filter, opens swatches (default, gray, brown, yellow, orange, green, blue, purple, pink, red), a custom colour and a switch "Ask every time". The colour applies to the icons in the grid and to the one that is picked, and is remembered on the machine. With the switch on, picking an icon opens the swatches and the choice there finishes it. Emoji have no colour. Choosing the current icon again in another colour recolours it.

**Storage of the colour.** Proposed: in the icon string, `Rocket:red` or `Rocket:#ff8800`; without a suffix it is the default colour. Lucide names have only letters and digits, so the colon is unambiguous. No migration and no change to `update_appearance`; trash, backups and export carry it as they carry the icon today. Named colours follow the theme (light and dark), a custom colour is used as it is. A version of the app from before this change shows a coloured icon as its text.

The alternative is a field `icon_color` on the page: a migration and a third argument of `update_appearance`. Older versions would then show the icon without its colour.

**Icon packs.** A dropdown above the icon filter chooses the pack that is shown and searched; its name is the button's text. Lucide is the only pack for now, so the dropdown has one entry. A pack is `{ id, name, categories, icons, render }`; Lucide icons stay stored by their bare name, a later pack stores `<pack>/<name>`. Adding own packs is not part of this.

**Tests.** Unit: reading and writing the stored string, the tone of an emoji. Component: tone and colour are applied and remembered, "Ask every time". End-to-end: a coloured icon and a toned emoji survive a reload.

## Commands

| Command               | Arguments                                                      | Returns  |
| --------------------- | -------------------------------------------------------------- | -------- |
| `list_pages`          | none                                                           | `Page[]` |
| `create_page`         | `parentId: string \| null`                                     | `Page`   |
| `rename_page`         | `id: string`, `title: string`                                  | `Page`   |
| `set_favorite`        | `id: string`, `favorite: boolean`                              | `Page`   |
| `update_appearance`   | `id: string`, `icon: string \| null`, `banner: string \| null` | `Page`   |
| `move_page`           | `id: string`, `parentId: string \| null`, `index: number`      | nothing  |
| `delete_page`         | `id: string`                                                   | nothing  |
| `set_lock`            | `id: string`, `lock: 'none' \| 'content' \| 'all'`             | `Page`   |
| `set_banner_position` | `id: string`, `position: number`                               | `Page`   |
| `download_image`      | `url: string`, `destination: string`                           | nothing  |

```ts
type Page = {
  id: string;
  title: string;
  parentId: string | null;
  position: number;
  isFavorite: boolean;
  icon: string | null;
  banner: string | null;
  bannerPosition: number;
  lock: 'none' | 'content' | 'all';
  updatedAt: string;
};
```

- `list_pages` returns every page as a flat list ordered by position. The frontend builds the tree and filters the flat favourites list from the same result. At 10,000 pages `list_pages` took a median of 87 to 154 ms and a p95 of 143 to 195 ms, under the 200 ms target (#62: three runs on 2026-11-14, SurrealDB 4.0.1, one machine under heavy load). A research run on 2026-11-12 measured 45 to 53 ms. The 9 ms quoted here before came from a simpler query, `SELECT id, title, parent, position FROM page`, which skips what `list_pages` adds: the ids as strings, `kind`, `database`, the ordering by position, and reading the rows into `Page`. That query took 14 to 24 ms in the same runs. With the 10,000 rows of a database also present, `list_pages` took a median of 255 to 314 ms, which is over the target (see `SPEC-databases.md`, "Performance targets"). On a quiet machine (#89, two runs on 2026-11-17) it took a median of 79 to 82 ms with 10,000 pages and 177 to 185 ms with the 10,000 rows, both under the target.
- `create_page` appends the page after its last sibling. New pages are unfavourited and have no icon or banner.
- `set_favorite` changes only `isFavorite`, not `updatedAt`.
- `update_appearance` replaces both appearance values and advances `updatedAt`; the caller keeps the current value of the field it is not changing. Empty icon or banner strings are invalid.
- `bannerPosition` is the vertical position of the cover image, from 0 (top edge shown) to 100 (bottom edge shown), 50 by default. Pages written before the field exist read as 50. `update_appearance` resets it to 50 when the banner changes. `set_banner_position` fails with `invalid` outside 0 to 100 or when the page has no cover, and advances `updatedAt`.
- `download_image` copies a stored image (a `notiva-image` URL) to a path the user chose in the system's save dialog. It fails with `not_found` for any other URL.
- `update_appearance` accepts a banner that is a `notiva-image` URL returned by `save_image` or a `gallery:<id>` key; other values are `invalid`.
- `move_page` places the page at `index` among the children of `parentId` and renumbers those siblings. It fails when the target is the page itself or one of its descendants.
- `set_lock` changes only `lock`, not `updatedAt`. Every command that changes a locked page's title, content, appearance or position, deletes it, or changes what its lock level covers in a database, fails with `locked`. Rows are checked against their database's lock as well as their own. Pages written before the field exist read as `none`.
- What each level blocks, as the backend enforces it (decided in #104; `own` is the page's lock, `database` the lock of the database a row belongs to):

  | Command                                                                                                                                                            | Fails with `locked` when                                                                                                                            |
  | ------------------------------------------------------------------------------------------------------------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
  | `rename_page`, `update_appearance`, `set_banner_position`, `move_page`, `save_blocks`, `move_row_out`                                                              | `own` is `content` or `all`, or `database` is `all`                                                                                                 |
  | `delete_page`                                                                                                                                                      | the page, or any page below it, is locked at any level, or the page is a row of a database locked `all`                                             |
  | `set_cell`, `set_cell_from_json`                                                                                                                                   | `own` is `all` or `database` is `all`                                                                                                               |
  | `create_row`, `create_property`, `update_property`, `delete_property`, `delete_select_option`, `change_property_type`, `create_view`, `update_view`, `delete_view` | the database is locked `all`; also, for `delete_property`, `delete_select_option` and `change_property_type`, when a row they write is locked `all` |

  `set_lock` and `set_favorite` always work, so a locked page can be unlocked. Reading, opening, exporting, searching and `load_database` are never blocked. Creating a page or a database below a locked page does not change that page, so it is allowed. A page that is dropped into or out of a locked page can be moved; only moving the locked page itself is blocked. A save that changes nothing is still refused, so the editor must not autosave while locked. A row's own lock covers its title, text, icon and cover; its cells stay editable at `content`, as in a database locked at `content`. Deleting a page with a locked subpage is refused because the subpage would be deleted with it. Deleting a page also removes the `links_to` edges and the relation edges (`row_link`) that point at it, even from locked pages; the text of a locked page is not changed. `move_page` renumbers the positions of the siblings it moves past, locked ones included: their order in the list is not an edit of the locked page, and only moving the locked page itself is refused.
  - Moving a page to the trash (`delete_page` in the commands) is `trash_page`: it counts as a delete. It checks the locks before anything is copied, under the exclusive write gate that `set_lock` also takes shared, so no lock can be set between the check and the move. A page that is locked, or has a locked subpage, stays where it is and the command fails with `locked`. A page in the trash cannot be locked (`set_lock` finds nothing), so restoring, deleting for good and emptying the trash never meet a lock, and a restored page comes back unlocked. Restoring a row into a database locked at `all` fails with `locked`. `restore_page_version` writes through the same checks as `save_blocks`.

- Removing a property, removing a select option and changing a property's type rewrite the cells of every row that holds a value, so they also fail with `locked` when any row they would write is locked `all`, even in a database that is unlocked or locked `content`. Nothing is written then.
  - The check is repeated inside the write for `rename_page`, `update_appearance`, `set_banner_position`, `move_page`, `save_blocks`, `set_cell`, the cascades above and the final delete of the page, so a lock set while a write is in flight is honoured. Two checks stay best effort, made just before the write: the locks of the subpages of a deleted page, and the lock of the database for property, view and row commands.

- Errors reach the frontend as `{ kind: 'not_found' | 'invalid' | 'locked' | 'internal', message: string }`.

```bash
pnpm test:e2e           # Playwright, starts the frontend with the fake backend
pnpm dev:fake           # frontend with the fake backend, for working on the UI in a browser
```

## Project structure

```
src-tauri/src/
  domain/page.rs          → `Page`, no database types
  storage/pages.rs        → page repository: methods on `Storage`
  commands/pages.rs       → thin Tauri commands
  commands/error.rs       → `CommandError`, what the frontend sees
src/
  router.tsx              → routes: `/` and `/page/$pageId`
  features/pages/
    api.ts                → query and mutation hooks
    tree.ts               → flat list → tree, descendant count
    PageTree.tsx          → Private: the complete sidebar tree
    Favourites.tsx        → flat favourite shortcuts
    PageRow.tsx           → one row: title, `+`, menu
    PageView.tsx          → the open page and its shell
    PageHeader.tsx        → the top bar: path, last edited, star and page menu
    Breadcrumbs.tsx       → the path to the page
    IconPicker.tsx        → emoji and icon popover
    PageLock.tsx          → lock menu items and the lock button
    PageAppearance.tsx    → add icon and cover on hover, menu items
    PageCover.tsx         → the cover with Change, Reposition and Download
    CoverPicker.tsx       → gallery and upload popover
    covers.ts             → the gallery of colours and gradients
    DeletePageDialog.tsx
  test/fakeBackend.ts     → in-memory implementation of the commands
e2e/pages.spec.ts
```

## Code style

Repositories are methods on `Storage` that take and return domain types. Ids cross the boundary as plain strings.

```rust
impl Storage {
    pub async fn create_page(&self, parent_id: Option<&str>) -> Result<Page, StorageError>;
}
```

Components get their data from the hooks in `api.ts`, never from `commands` directly.

## Testing strategy

- **Repository tests** (in-memory database): creation order, rename, move within and across parents, rejected moves, cascading delete, favourites, appearance, timestamps and unknown ids.
- **Unit tests** for `tree.ts`.
- **Component tests** for the tree, favourites and page header against the fake backend, including keyboard operation.
- **End-to-end** with Playwright: create, rename, nest, favourite, choose an icon and banner, reload and delete, in a real browser against the fake backend. This cannot drive the Tauri window; the Rust side is covered by the repository tests.
- The fake backend implements the same rules as the repository (ordering, renumbering, cascade, favourites and appearance). It only exists in development and test builds.

## Boundaries

- **Always:** Keep the fake backend in step with the commands. Validate moves in the backend, not only in the UI. Add page fields through a new additive migration and keep the fake backend compatible with pages written before those fields existed.
- **Ask first:** Changing the meaning of `position` or the page id format. Adding remote-image banners or an icon set beyond emoji and Lucide.
- **Never:** Ship the fake backend in a production build.

## Success criteria

- [ ] A new page and a subpage can be created (#12)
- [ ] Pages can be moved and reordered in the tree by drag and drop (#12)
- [ ] Renaming works from the title and from the tree (#12)
- [ ] Deleting asks for confirmation and removes the page with its subpages (#12)
- [ ] The tree and the last opened page survive a restart (#12)
- [ ] Favourites appear above Private and survive a restart (#95)
- [ ] Icons, banners and the last-edited/star/menu header work and survive a restart (#96)
- [ ] The top bar shows the path, the menu has icons and no "Rename" or "Add database", and "Add icon" and "Add cover" appear on hover (#101)
- [ ] The icon picker offers emoji and Lucide icons and both persist (#102)
- [ ] The cover has Change, Reposition and Download; the position survives a restart (#106)
- [ ] The cover picker offers the gallery and upload (#107)
- [ ] The Icons tab offers the curated categories with a category bar, and the filter searches within them (#127)
- [ ] A page can be locked at "content" or "everything", enforced by the backend (#104)

## Open questions

- Drag and drop inside the Tauri window needs the window's native drop handler switched off. That will have to be revisited when images can be dropped into the editor.
