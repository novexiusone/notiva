# Spec: notes

## Objective

Notes are quick, typed notes (a reference, a log entry, an idea) that link to each other and to pages. They live in the database like every page, so they can be linked, searched, indexed for the built-in AI and an MCP server, and exported. Markdown files are what export writes and import reads, not the original (#244).

## Decisions

| Decision                                                                      | Why                                                                                                                                                         |
| ----------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A note is a row of a built-in database "Notes"                                | Rows are pages: they get the editor, links by id, backlinks, search and export without new code. The user can add properties and views like in any database |
| Type and date are properties, never part of the title                         | Prefixes like `[REF] - 30112026 - Name` end up in every link. The title stays a plain name                                                                  |
| Notes are stored in the database, not in a folder of files                    | Indexing, `@` links and AI need them there. Files as the original would need a watcher, rename detection and conflict handling on three platforms           |
| Markdown folders are imported, not mirrored                                   | An Obsidian vault comes in once (#247); export writes plain files again. Nothing is locked in                                                               |
| Earlier version: a user-chosen folder of plain files, never stored or indexed | Superseded by #244. Its backend stays as the reader for the import                                                                                          |

## Behaviour

- **The Notes database.** The first time the user opens Notes from the top bar (#133), Notiva creates the database "Notes" and remembers its id. It is an ordinary database. It starts with two properties: `Type`, a select with the options Reference, Log and Idea, and `Created`, a date set to today (the computer's local date) when a note is created. Both are ordinary properties: after `Created` was deleted or changed to another type, new notes are not dated. Opening Notes again opens that database; if the user deleted it, a new one is created, also when the old one still lies in the trash (#245). The names are English in every language; the user can rename them.
- **Titles.** A note's title is only its name. Two notes may have the same title; links point at ids, and the picker shows the type and date next to equal titles.
- **Linking.** `[[` and `@` open the same picker and insert the same link (#246). The link stores the note's id and shows its current title.
- **Tags.** Free tags come with a multi-select property (#248); `Type` answers what kind of note it is, tags what it is about.
- **Index.** Notes are found by full-text search like every row. A semantic index for AI and MCP is #249.
- **Export.** Notes are exported like the rows of any database (`SPEC-export.md`).

The command `open_notes_database` (no arguments) returns the page of the Notes database and creates it when there is none. Its id and the id of `Created` are remembered in the database (`notes_config`), so a backup carries them.

## The folder reader

The rest of this spec describes the backend for a user-chosen folder of plain Markdown files, built before #244. It stays as the reader for the import (#247): listing and reading files with full path safety. Creating, saving, renaming and deleting files go away with the import, and so does the top bar entry for the folder.

### Folder behaviour

- **Choosing the folder.** The user picks one directory with the system's folder dialog (`tauri-plugin-dialog`, frontend side). `set_notes_folder` checks that it is a readable directory and remembers it. There is at most one notes folder. `clear_notes_folder` forgets it and touches no file.
- **Remembering.** The choice is stored in the app's settings file `settings.json` in the app data directory, next to the database and never inside it. If the remembered directory no longer exists, `get_notes_folder` reports no folder; the setting is kept, so a directory on a drive that is unmounted for a while comes back by itself.
- **Listing.** `list_notes` lists one directory level: the subfolders and the `.md` files (extension compared case-insensitively) of the notes folder or of a subfolder, folders first, each group sorted by name ignoring case. Other files, hidden entries (names starting with a dot, which includes the app's own temporary files) and symbolic links are not listed. Subfolders are listed lazily, one level per call.
- **Reading.** `read_note` returns the file's text and its modified time. A file larger than 5 MiB is not read. A file that is not valid UTF-8 is not read.
- **Creating.** `create_note` creates an empty file at a path whose parent folder exists. It never overwrites.
- **Saving.** `save_note` replaces the content atomically: the text is written to a temporary file in the same directory, flushed, and then renamed over the target, so the file is always either the old or the new content. The rename replaces an existing file on macOS, Linux and Windows. The new content is limited to 5 MiB.
- **External changes.** Every read and write returns the file's modified time in milliseconds. `save_note` takes the time the editor last saw (`expectedModified`). When the file on disk has another modified time, or no longer exists, nothing is written and the command fails with a `conflict`. The frontend then reloads or asks the user. Passing `null` saves without the check. A change within the same millisecond as the last save is not detected.
- **Renaming.** `rename_note` renames a file inside its own folder. The new name must end with `.md` and must not exist yet; the file is never moved to another folder and never overwritten.
- **Deleting.** `delete_note` removes a file. No trash crate is vetted for the project yet, so the deletion is permanent, and the command refuses unless `confirm` is `true`. The frontend must show a confirmation before it sets that flag. Folders are never deleted.
- **Platforms.** Works on macOS, Windows and Linux. Paths cross the command boundary as relative paths with `/` as separator, whatever the platform; the backend converts them.

### Path safety

Nothing outside the chosen folder is ever read, written, listed or renamed. A path from the frontend is untrusted.

1. It must be relative, use `/` only and consist of plain names: no empty parts, no `.` or `..`, no drive or root prefix, no backslash, no NUL or other control characters. The empty path means the notes folder itself, for listing only.
2. Every name must be a valid file name on every platform: at most 255 bytes, none of `\ / : * ? " < > |`, no trailing dot or space, and not a name reserved on Windows (`CON`, `NUL`, `COM1`, and so on, with or without extension).
3. The notes folder and the part of the path that exists are canonicalised; the result must lie inside the canonical notes folder. This catches symbolic links, junctions and case tricks.
4. A file that is written, renamed or deleted must not itself be a symbolic link, even one that points inside the folder.
5. Files that are written or created must end with `.md`; the stem must not be empty. A file that is read must end with `.md` both in the requested name and after links are resolved.

Accepted limits for a desktop app with one user: the path is checked and then used, so a folder swapped for a symbolic link in between could still be followed (check-then-use race on the parent directory); and in `save_note` the check of `expectedModified` and the rename are two steps, so a change in that instant is not detected. A rename never replaces an existing file; where hard links are unavailable it re-checks right before the rename. `set_notes_folder` refuses a file system root and the user's home folder itself.

## Commands

| Command              | Arguments                                                             | Returns          |
| -------------------- | --------------------------------------------------------------------- | ---------------- |
| `get_notes_folder`   |                                                                       | `string \| null` |
| `set_notes_folder`   | `path: string`                                                        | `string`         |
| `clear_notes_folder` |                                                                       |                  |
| `list_notes`         | `folder: string`, `""` for the notes folder                           | `NoteEntry[]`    |
| `read_note`          | `path: string`                                                        | `Note`           |
| `create_note`        | `path: string`                                                        | `Note`           |
| `save_note`          | `path: string`, `content: string`, `expectedModified: number \| null` | `Note`           |
| `rename_note`        | `path: string`, `name: string`                                        | `NoteEntry`      |
| `delete_note`        | `path: string`, `confirm: boolean`                                    |                  |

```ts
type NoteEntry = {
  name: string; // file name, with extension
  path: string; // relative to the notes folder, "/" separated
  kind: 'file' | 'folder';
  modified: number; // ms since the epoch
  size: number; // bytes, 0 for folders
};
type Note = { path: string; content: string; modified: number };
```

`set_notes_folder` returns the path as the user chose it. Errors use `CommandError`; this module adds the kind `conflict`.

## Errors

| Situation                                                   | Kind        |
| ----------------------------------------------------------- | ----------- |
| No notes folder chosen, file or folder missing              | `not_found` |
| Path outside the folder, malformed path or name, not `.md`  | `invalid`   |
| Too large, not UTF-8, target exists, delete without confirm | `invalid`   |
| The file changed on disk since `expectedModified`           | `conflict`  |
| Any other I/O failure (permissions, disk full)              | `internal`  |

Messages are plain English and never contain the notes folder's absolute path. A failed save leaves the old content in place and removes its temporary file.

## Project structure

```
src-tauri/src/notes/
  path.rs       → validation and resolution of relative paths
  settings.rs   → remembering the chosen folder in settings.json
  mod.rs        → list, read, create, save, rename, delete on a root directory
src-tauri/src/commands/notes.rs
src/lib/commands.ts     → bindings
src/test/fakeBackend.ts → in-memory notes folder
```

## Testing strategy

- **Unit tests** for path validation: `..`, absolute paths, backslashes, reserved and invalid names, empty parts, non-`.md` names.
- **Integration tests** in temporary directories: list order and filtering, read, create without overwrite, atomic save leaves no temporary file, conflict detection, rename, delete with and without confirmation, size limit, non-UTF-8 files.
- **Safety tests**: `..` traversal, an absolute path, a symbolic link to a folder outside, a symbolic link to a file outside (read, write, delete, list), a symbolic link inside the folder as write target. Symbolic link tests run on Unix.
- **Settings tests**: remembering, a missing directory, a corrupt settings file.
- **Frontend unit tests** run the same commands against the fake backend's in-memory folder.

## Boundaries

- **Always:** Store notes in the database as rows of the Notes database. Resolve and check every path before touching the disk.
- **Ask first:** Changing the default properties of the Notes database, other file types for the import.
- **Never:** Put the type or the date into a note's title. Change, move or delete the user's files during an import. Touch anything outside the chosen folder. Return absolute paths of files to the frontend.

## Open questions

- Export of notes: properties as YAML frontmatter instead of the `*` list, so an exported folder opens in Obsidian with its properties and imports again unchanged.
- Import: what subfolders become (a property, or pages above the notes).
- `@` for dates and people as well, as in Notion.
