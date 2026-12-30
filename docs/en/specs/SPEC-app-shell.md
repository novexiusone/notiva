# Spec: app-shell

## Objective

A runnable desktop app skeleton that every later module builds on: a Tauri window showing a React app with the final layout (sidebar and main area), the theme, the localisation setup and one end-to-end call from the frontend into Rust. CI builds and tests both sides on every pull request.

No pages, no editor and no database yet. The sidebar tree and the main area show placeholders.

## Tech stack

| Area                     | Choice                                                                         |
| ------------------------ | ------------------------------------------------------------------------------ |
| Shell                    | Tauri 2                                                                        |
| Frontend                 | React 19, TypeScript, Vite                                                     |
| Styling                  | Tailwind CSS 4 (`@tailwindcss/vite`), theme through CSS variables              |
| Components               | shadcn/ui (Radix), copied into `src/components/ui`                             |
| Icons                    | lucide-react, nothing else                                                     |
| Async state for commands | TanStack Query                                                                 |
| Localisation             | i18next + react-i18next, locales `en` (default) and `de`                       |
| Lint and format          | ESLint (flat config, typescript-eslint), Prettier, `cargo fmt`, `cargo clippy` |
| Tests                    | Vitest + Testing Library (frontend), `cargo test` (Rust)                       |

Routing and client state (Zustand) are added by the first module that needs them.

### Tabs (#132)

- A row of tabs below the top bar holds the open pages. It shows from two tabs on; with one, the app looks as before.
- Opening a page shows it in the current tab. **Open in new tab** in the page menu of the tree, or a click with Cmd (Ctrl) or the middle button on a page in the tree or the favourites, adds a tab after the current one. A page is in one tab only; opening it again switches to that tab.
- A tab shows the icon and the title, and is closed with its button or the middle button. Closing the current tab shows its neighbour; closing the last one opens the start page. Deleted pages leave their tabs.
- Ctrl+Tab and Ctrl+Shift+Tab switch tabs. Arrow keys move between focused tabs, with Alt they move the tab. Dragging reorders. Cmd+W stays with the window.
- The tabs and their order are remembered on the machine.
- A new tab slides in and the page fades in on a switch, unless reduced motion is set.
- The start page, settings and search are no tabs.

## Commands

The `justfile` is the entry point. `just` lists every recipe; the ones used most:

```bash
just dev                # run the desktop app with hot reload
just dev-fake           # run only the frontend against the fake backend
just fmt                # format the frontend and the Rust code
just lint               # lint, format check, typecheck, clippy
just test               # frontend and Rust tests
just test-e2e           # end-to-end tests
just check              # everything CI runs
just benchmark          # the 10,000 page benchmark
```

The recipes wrap these commands, which also work on their own:

```bash
pnpm install            # install frontend dependencies
pnpm tauri dev          # run the desktop app with hot reload
pnpm dev                # run only the frontend on http://localhost:1420
pnpm build              # typecheck and build the frontend
pnpm tauri build        # build the app bundle
pnpm lint               # eslint
pnpm format             # prettier --write
pnpm format:check       # prettier --check
pnpm typecheck          # tsc --noEmit
pnpm test               # vitest run
cargo fmt --manifest-path src-tauri/Cargo.toml --check
cargo clippy --manifest-path src-tauri/Cargo.toml --all-targets -- -D warnings
cargo test --manifest-path src-tauri/Cargo.toml
```

## Project structure

```
src/                      → React app
  main.tsx                → entry: providers, i18n, styles
  App.tsx                 → app layout
  components/layout/      → Sidebar, MainArea
  components/ui/          → shadcn/ui components (generated, edited in place)
  lib/commands.ts         → the only place that calls `invoke`
  lib/i18n.ts             → i18next setup
  lib/preferences.ts      → theme and language of this device
  lib/utils.ts            → `cn` for merging class names
  locales/en.json, de.json
  styles/globals.css      → Tailwind import and theme variables
  test/setup.ts           → Vitest setup
src-tauri/                → Rust backend
  src/main.rs             → binary entry
  src/lib.rs              → Tauri builder, command registration
  src/commands/           → Tauri commands, one file per area
  capabilities/           → Tauri permissions
  tauri.conf.json
.github/workflows/ci.yml  → frontend and Rust checks
```

Tests live next to the code they test (`Sidebar.test.tsx`, `#[cfg(test)]` modules).

## Design

- Background `#0F0F0F` (dark) and `#F2F2F2` (light). Sidebar, hover, card and border colours are derived from the background and defined as CSS variables in `globals.css`.
- The theme is System (default), Light or Dark, chosen in the settings. `src/lib/preferences.ts` sets `data-theme` on `<html>` to the resolved scheme; the dark values in `globals.css` and Tailwind's `dark:` variant key off that attribute, not off the media query. System follows `prefers-color-scheme` live. So a dark theme does not flash light on start, `public/theme.js`, a classic script in the `<head>` of `index.html` (the CSP blocks inline scripts), sets `data-theme` before the first paint. The native window follows the choice through `setTheme` (`core:window:allow-set-theme`), so the macOS window buttons and the Windows and Linux title bars match.
- Left sidebar, top to bottom: a top row, the trash, favourites, the page tree, settings at the bottom.
- The top row (#133), beside the window buttons on macOS: **Home**, **Notes**, **Bookmarks**, **Search** and the sidebar toggle. **Home** and **Bookmarks** switch what the sidebar shows (home: trash, favourites and tree; bookmarks: the favourites alone, over the whole height), **Notes** opens the built-in Notes database (`SPEC-notes.md`), **Search** opens the search dialog, and the sidebar toggle sits at the right end. Home, pressed while the home view shows, opens the start page. While the sidebar is hidden the main area's top bar holds only the toggle.

## Settings

The settings entry opens a large dialog like Notion's: a list of sections on the left, grouped under headings, and the open section on the right with a title, a short description and its options in groups separated by a rule. Each option is a row with a label and a description on the left and the control on the right.

For 1.0.0 there is one section, **Preferences** (#236):

- **Appearance**: Theme, with System, Light and Dark.
- **Language**: Language, with System, English and Deutsch. Each language is named in itself.
- **Data**: Export all pages as Markdown (moved here from the settings menu).

Preferences belong to the device and live in local storage (`notiva.theme`, `notiva.language`; nothing stored means System). They apply at once, before the first render on start.

After 1.0.0 the list grows: profiles, which are separate workspaces each with their own pages and settings (#237), a Profile section with icon packs (#136), import and export (#24) and customization with custom themes (#122), and a Features section with Notiva AI, Connections, Notiva MCP and Cloud (#238).

- Main area: content column with a narrow reading width (max 720 px), large title.
- Subtle borders instead of shadows, small radii, hardly any accent colour.
- Lucide icons at 16 px in the sidebar and 20 px in toolbars, same stroke width everywhere. No emojis as icons.
- Only text that is written can be selected: the editor, text fields and cells while they are edited. Labels, menus, buttons and the sidebar cannot, as in a native app.
- On macOS the window uses the overlay title bar so the sidebar reaches the top edge; the top of the sidebar is a drag region. The window buttons are placed with `trafficLightPosition` (x 15, y 24) so they share a centre line with the sidebar toggle in the 44 px top row; AppKit keeps the 14 pt buttons 9 pt above the bottom of their title bar view, so y 24 puts their centre at 22. Windows and Linux get their own title bar handling (#140); the top bar leaves no gap and never collides with the window controls.

## Platforms

The app builds and runs on macOS, Windows and Linux (#140). What differs per platform, and how it is handled:

| Area                 | macOS                                 | Windows                                | Linux                             |
| -------------------- | ------------------------------------- | -------------------------------------- | --------------------------------- |
| WebView              | WKWebView                             | WebView2                               | WebKitGTK 4.1                     |
| Bundles              | `.app`, `.dmg`                        | NSIS installer (`.exe`)                | `.AppImage`, `.deb`               |
| Window chrome        | overlay title bar (`tauri.conf.json`) | native title bar (default)             | native title bar (default)        |
| Image URL in WebView | `notiva-image://localhost/<name>`     | `http://notiva-image.localhost/<name>` | `notiva-image://localhost/<name>` |

- `tauri.conf.json` holds what is shared. The bundle targets differ per platform, so they live in `tauri.macos.conf.json`, `tauri.windows.conf.json` and `tauri.linux.conf.json`, which Tauri merges over the shared file on the matching platform. The overlay title bar options (`titleBarStyle`, `hiddenTitle`) are macOS-only and ignored elsewhere, so Windows and Linux windows keep their native title bar and window controls. The top spacing in the sidebar and main area (kept for the macOS window buttons) is not yet platform-aware; that is the UI part of #140.
- Stored image URLs are always the canonical `notiva-image://localhost/<name>`; they are portable between platforms. WebView2 cannot load a custom scheme directly and serves it as `http://notiva-image.localhost/<name>`, so the frontend converts a stored URL with `convertFileSrc(name, 'notiva-image')` before it is rendered, and the content security policy allows both forms.
- Paths are built with `Path::join`, never by string concatenation; the app data directory comes from Tauri. File and folder names written by the app (export) must be valid on every file system: no reserved characters, no names Windows reserves (`CON`, `NUL`, `COM1`, ...), no trailing dot or space, unique without regard to case.
- Builds are unsigned on every platform until #223: macOS Gatekeeper and Windows SmartScreen warn on first start.
- Not testable on a developer's Mac: the Windows and Linux builds are verified by the CI matrix only.

## Updates

The app updates itself from GitHub Releases through the Tauri updater (#171).

- **Feed:** `https://github.com/novexiusone/notiva/releases/latest/download/latest.json`. GitHub's latest release is never a draft or a prerelease, so those are never offered. The updater offers a release only when its version is newer than the installed one.
- **Signatures:** every update is signed with the updater key; the app checks it against `plugins.updater.pubkey` in `tauri.conf.json` before installing. This is the Tauri updater signature, separate from code signing (#223). The private key lives only in the repository secret `TAURI_SIGNING_PRIVATE_KEY` (with `TAURI_SIGNING_PRIVATE_KEY_PASSWORD`), never in the repository.
- **Artifacts:** `bundle.yml` builds with `createUpdaterArtifacts` and attaches the signed updates: `Notiva.app.tar.gz` (macOS, Apple silicon), the NSIS installer (Windows, installed in passive mode) and the AppImage (Linux). The `.deb` is not updated in place. A last job writes `latest.json` from the uploaded `.sig` files. Without the secret the installers are still built, but no feed is published.
- **Checks:** a few seconds after start and every six hours while the app is open, unless "Check for updates automatically" is off (`notiva.updates.autoCheck` in local storage; on by default). A background check that fails (offline, no feed) stays quiet.
- **UI:** a found update shows a notice in the bottom left corner of the sidebar, or in the same corner when the sidebar is hidden. "View update" opens a dialog with the new and the installed version, the release notes, the automatic-check checkbox, "Later" and "Install and restart". Installing shows the download progress, then restarts the app. A failure is shown in the dialog and can be retried; the running app is not touched. "Later" hides the notice until a newer version turns up.

## Code style

Frontend: function components, named exports, no default exports except where a tool requires one. All user-visible text goes through `t()`. Components never call `invoke` directly.

```tsx
// src/lib/commands.ts
import { invoke } from '@tauri-apps/api/core';

export type AppInfo = { name: string; version: string };

export const commands = {
  appInfo: () => invoke<AppInfo>('app_info'),
};
```

```tsx
// src/components/layout/SidebarItem.tsx
export function SidebarItem({ icon: Icon, label, hint }: SidebarItemProps) {
  return (
    <button className="flex h-7 w-full items-center gap-2 rounded-sm px-2 text-sm hover:bg-sidebar-hover">
      <Icon size={16} aria-hidden />
      <span className="truncate">{label}</span>
      {hint ? <kbd className="ml-auto text-xs text-muted-foreground">{hint}</kbd> : null}
    </button>
  );
}
```

Rust: commands are thin and return serialisable structs; logic lives in plain functions that can be tested without Tauri.

```rust
#[derive(serde::Serialize)]
pub struct AppInfo {
    pub name: String,
    pub version: String,
}

#[tauri::command]
pub fn app_info(app: tauri::AppHandle) -> AppInfo {
    let package = app.package_info();
    AppInfo { name: package.name.clone(), version: package.version.to_string() }
}
```

## Testing strategy

- Frontend unit tests with Vitest and Testing Library in jsdom. Tauri commands are mocked with `@tauri-apps/api/mocks`.
- Rust unit tests for logic behind commands.
- CI runs the frontend checks and the Rust checks and tests on macOS, Windows and Linux. The end-to-end suite runs once, on Linux, because it drives WebKit against the fake backend and does not depend on the host system.
- The layout is checked by eye in the browser against the frontend dev server in light and dark mode; the Tauri window is started once to confirm it launches.
- End-to-end tests with Playwright start with the first module that has user flows worth protecting (`pages`). They run against the frontend with mocked commands, because WebDriver cannot drive WKWebView on macOS.

## Boundaries

- **Always:** Route user-visible text through `t()` and add it to both locale files. Call Rust only through `src/lib/commands.ts`. Use theme variables instead of literal colours.
- **Ask first:** Adding a UI or state library that is not in the capability map. Enabling additional Tauri permissions or plugins.
- **Never:** Use icons from anything but Lucide. Disable the content security policy for convenience.

## Success criteria

- [ ] `pnpm tauri dev` opens a window showing the React app (#7)
- [ ] `pnpm lint`, `pnpm typecheck`, `pnpm test` and `cargo test` pass (#7)
- [ ] The sidebar shows the app version, fetched from Rust through `invoke` (#7)
- [ ] Background is `#0F0F0F` in dark and `#F2F2F2` in light mode; switching the system setting switches the app (#8)
- [ ] The sidebar shows search, home, a page tree placeholder and settings at the bottom (#8)
- [ ] With the system language set to German the UI is German, otherwise English (#8)
- [ ] The settings dialog switches the theme between System, Light and Dark and the language between System, English and Deutsch, at once and kept after a restart (#236)
- [ ] The CI workflow runs frontend and Rust checks on every pull request (#9)
- [ ] A newer stable release is offered in the corner of the sidebar, installed after its signature is checked, and the app restarts into it (#171)
- [ ] The frontend and Rust checks pass on macOS, Windows and Linux, and a release builds a bundle for each (#140)

## Open questions

- Release builds (`.dmg`) attached to GitHub releases are added together with the release automation (#4).
