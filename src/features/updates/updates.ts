import { useSyncExternalStore } from 'react';
import { commands, type AvailableUpdate } from '@/lib/commands';

/**
 * Update checks against GitHub Releases through the Tauri updater. The
 * updater verifies the signature of a download against the public key in
 * `tauri.conf.json` before it installs anything.
 */

export type UpdateInfo = {
  version: string;
  currentVersion: string;
  notes: string;
  date: string | null;
};

export type UpdateState = {
  status: 'idle' | 'checking' | 'upToDate' | 'available' | 'downloading' | 'restarting' | 'error';
  update: UpdateInfo | null;
  /** Bytes downloaded and the total, once the download has started. */
  progress: { downloaded: number; total: number | null } | null;
  error: string | null;
  /** The notice in the sidebar was put off with "Later". */
  dismissed: boolean;
};

const initial: UpdateState = {
  status: 'idle',
  update: null,
  progress: null,
  error: null,
  dismissed: false,
};

let state = initial;
let pending: AvailableUpdate | null = null;
const listeners = new Set<() => void>();

function set(next: Partial<UpdateState>) {
  state = { ...state, ...next };
  for (const listener of listeners) listener();
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function useUpdates(): UpdateState {
  return useSyncExternalStore(subscribe, () => state);
}

function message(error: unknown): string {
  // The updater rejects with a string, commands with `{ kind, message }`.
  if (typeof error === 'string') return error;
  if (typeof error === 'object' && error !== null && 'message' in error) {
    return String(error.message);
  }
  return String(error);
}

/**
 * Asks the release feed for a newer version. A check in the background stays
 * quiet when it fails (offline, no release yet); one started by hand reports it.
 */
export async function checkForUpdates({ manual = false } = {}) {
  if (state.status === 'checking' || state.status === 'downloading') return;
  if (state.status === 'restarting') return;
  set({ status: 'checking', error: null });
  try {
    const update = await commands.checkForUpdate();
    if (update === null) {
      pending = null;
      set({ status: 'upToDate', update: null });
      return;
    }
    const known = state.update?.version === update.version;
    pending = update;
    set({
      status: 'available',
      update: {
        version: update.version,
        currentVersion: update.currentVersion,
        notes: update.body ?? '',
        date: update.date ?? null,
      },
      progress: null,
      // A newer version than the one put off brings the notice back.
      dismissed: known ? state.dismissed : false,
    });
  } catch (error) {
    if (manual) set({ status: 'error', error: message(error) });
    else set({ status: state.update ? 'available' : 'idle' });
  }
}

/** Downloads, verifies and installs the update, then restarts the app. */
export async function installUpdate() {
  if (pending === null || state.status === 'downloading') return;
  set({ status: 'downloading', progress: { downloaded: 0, total: null }, error: null });
  try {
    await pending.downloadAndInstall((event) => {
      if (event.event === 'Started') {
        set({ progress: { downloaded: 0, total: event.data.contentLength ?? null } });
      } else if (event.event === 'Progress') {
        const progress = state.progress ?? { downloaded: 0, total: null };
        set({
          progress: { ...progress, downloaded: progress.downloaded + event.data.chunkLength },
        });
      }
    });
    set({ status: 'restarting' });
    await commands.relaunch();
  } catch (error) {
    set({ status: 'error', progress: null, error: message(error) });
  }
}

export function dismissUpdate() {
  set({ dismissed: true });
}

/** For tests: forget everything. */
export function resetUpdates() {
  pending = null;
  state = initial;
  for (const listener of listeners) listener();
}

const AUTO_CHECK = 'notiva.updates.autoCheck';

/** Whether the app looks for updates on its own. On unless turned off. */
export function autoCheckEnabled(): boolean {
  try {
    return window.localStorage.getItem(AUTO_CHECK) !== 'false';
  } catch {
    return true;
  }
}

const autoCheckListeners = new Set<() => void>();

export function setAutoCheck(enabled: boolean) {
  try {
    if (enabled) window.localStorage.removeItem(AUTO_CHECK);
    else window.localStorage.setItem(AUTO_CHECK, 'false');
  } catch {
    // The choice still holds until the app is closed.
  }
  for (const listener of autoCheckListeners) listener();
}

export function useAutoCheck(): boolean {
  return useSyncExternalStore((listener) => {
    autoCheckListeners.add(listener);
    return () => autoCheckListeners.delete(listener);
  }, autoCheckEnabled);
}
