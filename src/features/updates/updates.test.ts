import { mockIPC } from '@tauri-apps/api/mocks';
import { afterEach, describe, expect, it } from 'vitest';
import {
  autoCheckEnabled,
  checkForUpdates,
  dismissUpdate,
  installUpdate,
  resetUpdates,
  setAutoCheck,
  useUpdates,
} from '@/features/updates/updates';
import { act, renderHook } from '@testing-library/react';

const release = {
  rid: 7,
  currentVersion: '0.15.0',
  version: '0.16.0',
  date: '2026-12-01 10:00:00.0 +00:00:00',
  body: 'Notes',
  rawJson: {},
};

afterEach(() => {
  resetUpdates();
  window.localStorage.clear();
});

describe('updates', () => {
  it('offer a newer release with its notes', async () => {
    mockIPC((command) => (command === 'plugin:updater|check' ? release : null));
    const { result } = renderHook(() => useUpdates());

    await act(() => checkForUpdates());

    expect(result.current.status).toBe('available');
    expect(result.current.update).toEqual({
      version: '0.16.0',
      currentVersion: '0.15.0',
      notes: 'Notes',
      date: release.date,
    });
  });

  it('offer nothing when the installed version is current', async () => {
    mockIPC(() => null);
    const { result } = renderHook(() => useUpdates());
    await act(() => checkForUpdates());
    expect(result.current.status).toBe('upToDate');
    expect(result.current.update).toBeNull();
  });

  it('stay quiet when a background check fails, and say why when asked', async () => {
    mockIPC(() => {
      throw 'offline';
    });
    const { result } = renderHook(() => useUpdates());

    await act(() => checkForUpdates());
    expect(result.current.status).toBe('idle');

    await act(() => checkForUpdates({ manual: true }));
    expect(result.current).toMatchObject({ status: 'error', error: 'offline' });
  });

  it('install the update and restart', async () => {
    const calls: string[] = [];
    mockIPC((command) => {
      calls.push(command);
      return command === 'plugin:updater|check' ? release : null;
    });
    const { result } = renderHook(() => useUpdates());
    await act(() => checkForUpdates());
    await act(() => installUpdate());

    expect(calls).toContain('plugin:updater|download_and_install');
    expect(calls.at(-1)).toBe('plugin:process|restart');
    expect(result.current.status).toBe('restarting');
  });

  it('keep the app running when the install fails', async () => {
    mockIPC((command) => {
      if (command === 'plugin:updater|check') return release;
      if (command === 'plugin:updater|download_and_install') throw 'signature mismatch';
      return null;
    });
    const { result } = renderHook(() => useUpdates());
    await act(() => checkForUpdates());
    await act(() => installUpdate());
    expect(result.current).toMatchObject({ status: 'error', error: 'signature mismatch' });
  });

  it('bring the notice back for a newer version after "Later"', async () => {
    let version = '0.16.0';
    mockIPC((command) => (command === 'plugin:updater|check' ? { ...release, version } : null));
    const { result } = renderHook(() => useUpdates());
    await act(() => checkForUpdates());
    act(() => dismissUpdate());

    await act(() => checkForUpdates());
    expect(result.current.dismissed).toBe(true);

    version = '0.17.0';
    await act(() => checkForUpdates());
    expect(result.current.dismissed).toBe(false);
  });

  it('check automatically unless turned off', () => {
    expect(autoCheckEnabled()).toBe(true);
    setAutoCheck(false);
    expect(autoCheckEnabled()).toBe(false);
    setAutoCheck(true);
    expect(window.localStorage.getItem('notiva.updates.autoCheck')).toBeNull();
  });
});
