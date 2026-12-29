# Spec: database-views

## Objective

One database can be looked at in several ways. A view has a type (table, kanban or calendar) and its own filter, sorting, grouping and choice of visible properties. Views are stored with the database, so they are there again after a restart.

This module builds on `databases`, which delivers the data model, the property types and the plain table. The `view` table is already part of schema version 5.

Tracking issue: #20.

## Decisions and what they rest on

| Decision                                                                   | Why                                                                                                                                                                                                                                                    |
| -------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Filter, sort and group run in the frontend, in TanStack Table's row models | See `SPEC-databases.md`. All three views read the same table instance, so they cannot disagree                                                                                                                                                         |
| Drag and drop uses `@dnd-kit/react`, not `@dnd-kit/core` + `sortable`      | The older packages were last published in December 2024 and are labelled legacy in the documentation. The new one sorts across several lists out of the box. It is still 0.x, so it is pinned to its patch line and used through one wrapper           |
| The calendar is FullCalendar 7 (standard edition, MIT), after a trial      | It is named in the project brief and ships components for shadcn/ui. Unverified: whether it takes the app's theme variables and follows the system's dark mode. If the trial in #66 fails, the calendar is a month grid of our own built with date-fns |
| Filter conditions are combined with "and" only                             | Enough for a first version. The configuration carries a version number so groups with "or" can be added later                                                                                                                                          |
| A view's settings are saved as they change                                 | Same rule as everywhere in the app: no save button                                                                                                                                                                                                     |

react-arborist in the sidebar drags with HTML5 drag events and BlockNote with native drag. `@dnd-kit/react` starts a drag from a pointer press on its own elements and listens on the document only while that drag is pending or active. The three do not interfere as long as the drag provider is mounted inside the database view and never at the app root. The spike (#52) saw exactly that with the provider mounted inside a block; #64 keeps a regression test for it.

## Tech stack

| Area          | Choice                                                                         |
| ------------- | ------------------------------------------------------------------------------ |
| Row models    | `@tanstack/react-table` 9: sorting, filtering, grouping, column order and size |
| Drag and drop | `@dnd-kit/react` 0.5 with `@dnd-kit/helpers`                                   |
| Calendar      | `@fullcalendar/react` 7 with the day grid and interaction parts                |
| New UI parts  | shadcn/ui `tabs`, `checkbox`                                                   |

FullCalendar brings `temporal-polyfill` as a peer dependency. That is a new dependency the brief does not name; it comes with the named library.

## Behaviour

### Views

- A database has at least one view. A new database gets one table view named "Table".
- Tabs above the table switch between views. `+` adds a view: choose the type. A tab's menu offers rename and delete. The last view cannot be deleted.
- `+` offers the types that are built: the table, later kanban (#65) and calendar (#66). A stored view of a type that is not built yet shows a notice instead of the table.
- The Layout entry of a view's settings changes the type of that view in place. Filters, sorts, the visible properties and the name stay. A board takes the table's group property if it is a select property, else the first select property; a table groups by the board's property; a calendar takes the first date property. Without a fitting property the view shows its setup notice.
- A new view is named after its type: "Table", then "Table 2". Renaming to an empty name keeps the old name. Deleting a view asks first; deleting the active one shows its neighbour.
- The active view is part of the address (`/page/<id>?view=<viewId>`) and the last one per database is remembered locally. Without a view in the address, the remembered one is shown, else the first. An address that names a view that is gone is corrected.
- A change to a view shows at once and is saved half a second after the last change, and also when another view is shown, the database is left or the window goes away. A rename is saved at once.

### Filter, sort and group

- **Filter.** One or more conditions, each a property, an operator and a value. A row is shown when it meets all of them. Operators depend on the property type:

| Type     | Operators                                              |
| -------- | ------------------------------------------------------ |
| text     | contains, does not contain, is, is empty, is not empty |
| number   | =, ≠, >, <, is empty, is not empty                     |
| date     | is, before, after, is empty, is not empty              |
| select   | is, is not, is empty, is not empty                     |
| relation | contains, does not contain, is empty, is not empty     |

- A new condition starts on the title with "contains" and no value. A condition without a value lets every row pass. A condition whose operator its property no longer has, after a change of type, is skipped.
- When rows exist but none passes, the table says so.
- A row added with "New" stays visible in that view until the view is left, even when it does not pass the filter.
- **Sort.** One or more properties, each ascending or descending, applied in order. Without a sort, rows are in their manual order. A property can be sorted once. Rows without a value come last in both directions.
- **Group** (table view). By one property other than the title. Each group has a header with its value and count and can be collapsed. Rows without a value form their own group, which comes last. The other groups are in the order of the options for a select and in the order of their values otherwise; a sort on the grouping property decides instead.
- **Properties.** Each view chooses which properties it shows and in which order. The title is always shown and comes first. Properties the view does not mention yet are shown after the others, in the database's order.
- Each toolbar button shows when it is in use: the number of conditions or sorts, the grouping property, the number of hidden properties.

### Drag and drop in the table

- A column is resized by dragging the edge of its header and moved by dragging the header. Both are stored in the view.
- A row is moved by dragging its handle. That changes the manual order of the database, which all views share. It is switched off while the view has a sort.

### Moving a row out of the database (proposed, #131)

Not approved yet. It changes the rule in `SPEC-databases.md` that a row cannot be moved; that spec and `SPEC-pages.md` are updated when this is built.

Reordering rows inside the table exists (#64). New is that the handle behaves like a block handle and that a row can leave its database.

**Handle**

- Dragging it reorders as before. In a sorted view it still shows and can move a row out; only reordering is off.
- A click, Enter or Space opens a menu: **Open**, **Move to page** and **Delete**. "Move to page" is the way without a mouse. The arrow keys on the focused handle keep moving the row.
- Table view only. Cards and calendar entries are not affected.

**Where the row goes**

- The page it sits in: for a database inside a page, the page whose block is shown; for a database on its own page, its parent; for a top-level database, the top level.
- Dropped between two blocks of the surrounding page, a paragraph with a link to the page is inserted there. "Move to page" inserts it after the database block. On a database's own page no link is inserted.
- A drop anywhere else does nothing, and the row stays. While dragging, a line shows where the link will go.

**What happens to the row**

It becomes an ordinary page with the same id: title, content, subpages, icon, cover, favourite, versions and `[[` links stay. It appears in the sidebar below its new parent.

| Data of the row                      | Proposed                                                                 |
| ------------------------------------ | ------------------------------------------------------------------------ |
| Property values                      | Written as a list, `Name: value`, at the top of the page, then removed   |
| Its own relation cells               | In the same list as the titles of the linked rows; the links are removed |
| Relation cells that point at the row | The row is removed from them; a confirmation names how many              |

A row without values and without incoming relations moves without a confirmation. There is no undo: the editor's undo removes the inserted link and leaves the page where it is, and moving a page into a database is not part of this.

**Locks.** Refused with `locked` when the row is locked, its database is locked `all`, or the target page's content is locked.

**Command.** `move_row_out(rowId, pageId | null, titles)` changes parent, database, values, edges and content in one transaction and resolves to the page. The list is built from the labels the frontend shows, so dates and options read as in the table. The link paragraph is inserted by the editor afterwards and saved like any edit; if that save fails the page is still in the sidebar.

**To try before building.** A drag that starts in the table is followed by `@dnd-kit/react` on the document. Whether the block under the pointer can be found and marked from there, inside the editor and in the Tauri web view, is not verified. The drag provider stays inside the database view. If it cannot be done, the menu entry is built and dragging out is dropped.

**Tests.** Repository: what stays and what goes, both directions of relations, each lock, rollback. End-to-end: drag a row below the database block, and use the menu; reload; reordering, block drag and sidebar drag still work.

### Kanban

- The view is grouped by one select property, chosen when the view is created or its layout is changed, and changeable later. A database without a select property is offered to create one.
- One column per option in the option's order, and one for rows without a value. Columns can be hidden.
- A card shows the row's title and the view's visible properties. Clicking it opens the row.
- Dragging a card to another column sets the property to that option. Dragging inside a column changes the manual order, unless the view has a sort.
- "New" at the bottom of a column creates a row with that option.

### Calendar

- A month grid. The view shows each row on the day of one date property, chosen when the view is created or its layout is changed. Rows without that date are not shown; the toolbar says how many there are.
- Dragging an entry to another day changes the date. Clicking a day creates a row with that date. Clicking an entry opens the row.
- Month and weekday names and the first day of the week follow the UI language.

## View configuration

```ts
type FilterOperator =
  | 'equals'
  | 'notEquals'
  | 'contains'
  | 'notContains'
  | 'greaterThan'
  | 'lessThan'
  | 'before'
  | 'after'
  | 'isEmpty'
  | 'isNotEmpty';

type ViewFilter = {
  propertyId: string;
  operator: FilterOperator;
  value: string | number | null; // date as yyyy-MM-dd, select as option id, relation as row id
};
type ViewSort = { propertyId: string; direction: 'asc' | 'desc' };
type ViewProperty = { propertyId: string; visible: boolean; width: number | null }; // array order = display order

type ViewBase = {
  version: 1;
  filters: ViewFilter[];
  sorts: ViewSort[];
  properties: ViewProperty[];
};

type ViewConfig =
  | (ViewBase & { type: 'table'; groupBy: { propertyId: string; collapsed: string[] } | null })
  | (ViewBase & { type: 'kanban'; groupPropertyId: string | null; hiddenGroups: string[] })
  | (ViewBase & { type: 'calendar'; datePropertyId: string | null });

type View = { id: string; databaseId: string; name: string; position: number; config: ViewConfig };
```

- The configuration is plain JSON with `null` instead of missing keys. The backend parses it into a Rust enum tagged by `type` and refuses shapes it does not know.
- A configuration may mention a property or option that has been deleted. Readers skip such entries; `delete_property` also removes them (#59). A change to one part of a configuration (the filters, say) rewrites that part without the skipped entries and leaves the other parts as they were stored.
- The title column is addressed with the reserved property id `title`.
- `groupBy.collapsed` holds the keys of the collapsed groups: the option id for a select, the number as text, the text or the date otherwise, and the empty text for the group without a value.
- A stored width below 40 px is shown as 40 px.

## Commands

| Command       | Arguments                                                  | Returns | Package |
| ------------- | ---------------------------------------------------------- | ------- | ------- |
| `create_view` | `databaseId`, `name`, `config: ViewConfig`                 | `View`  | #58     |
| `update_view` | `id`, `name: string \| null`, `config: ViewConfig \| null` | `View`  | #58     |
| `delete_view` | `id`                                                       | nothing | #58     |
| `move_row`    | `rowId`, `afterRowId: string \| null`                      | nothing | #64     |

- `load_database` returns the views in order.
- `delete_view` refuses to delete the last view of a database.
- `move_row` gives the row a position between its new neighbours and touches no other row.

## Project structure

```
src-tauri/src/
  domain/view.rs           → `View`, `ViewConfig`
  storage/views.rs
  commands/views.rs
src/features/databases/
  ViewTabs.tsx
  viewTypes.ts             → which view types are built, and their renderers
  viewState.ts             → `ViewConfig` ↔ TanStack table state
  toolbar/                 → ViewToolbar, FilterMenu, SortMenu, GroupMenu, PropertiesMenu
  dnd/                     → the only place that imports `@dnd-kit`
  table/GroupRow.tsx
  kanban/                  → KanbanView, KanbanColumn, KanbanCard, moveCard.ts
  calendar/                → CalendarView, toEvents.ts
e2e/support/drag.ts        → drags with real pointer movement
```

Where state lives:

| State                                                                 | Home                                                     |
| --------------------------------------------------------------------- | -------------------------------------------------------- |
| Database, properties, views, rows                                     | TanStack Query                                           |
| Filters, sorts, grouping, collapsed groups, property order and widths | the stored view, updated optimistically                  |
| Active and edited cell                                                | Zustand                                                  |
| Open menus, a width while it is being dragged, the visible month      | component state                                          |
| Active view                                                           | the address; the last one per database in `localStorage` |

## Testing strategy

- **Repository tests**: a configuration of every type round-trips; unknown shapes are refused; order of views; the last view; `move_row`.
- **Unit tests**: `viewState` round trip; `moveCard`; `toEvents`.
- **Component tests** against the fake backend: adding a filter, a sort and a grouping through the menus changes what the table shows.
- **End-to-end** in WebKit: two views with different settings survive a reload; a card moved in the kanban changes the value in the table; an entry moved in the calendar changes the date. Drags use real pointer movement (`page.mouse`), because neither library reacts to synthetic drag events.
- **Regression**: with a database open, dragging in the sidebar tree and dragging a block still work.

## Boundaries

- **Always:** Mount the drag provider inside the database view. Import `@dnd-kit` only in `dnd/`. Skip deleted properties and options when reading a configuration.
- **Ask first:** A premium part of FullCalendar. Filter groups with "or". A view type beyond the three.
- **Never:** Put a `@dnd-kit` draggable into the sidebar or the editor.

## Success criteria

- [ ] A database can have several views, and each keeps its own settings across a restart (#58, #63)
- [ ] The table can be filtered, sorted and grouped, and properties can be hidden (#63)
- [ ] Columns can be resized and reordered and rows reordered by dragging (#64)
- [ ] The kanban view moves rows between the options of a select property (#65)
- [ ] The calendar view shows rows on their date and moves them by dragging (#66)
- [ ] Dragging in the sidebar and in the editor is unaffected (#64)

## Open questions

- Whether the calendar is FullCalendar or a grid of our own is decided by the trial in #66.
- Keyboard handling of `@dnd-kit/react` and whether FullCalendar drags with pointer events were not verified.
- Whether a change made in the last half second before the window closes reaches the backend in the Tauri window was not verified; in the test browser it does.
- The pickers in the filter, sort and group menus are the system's own select elements. Whether they should become the app's own list is open.
- With views, the tab panel is one more Tab stop between the toolbar and the table.
- The backend stores a view's name as given, an empty one too; only the tabs keep an empty name out.
- A side panel that shows a row beside the view, instead of navigating to its page, is left for later.
