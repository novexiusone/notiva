import { create } from 'zustand';
import { closeTab, moveTab, openTab, visit, type Tabs } from './tabs';

const KEY = 'notiva.tabs';

function remembered(): Tabs {
  try {
    const stored = JSON.parse(window.localStorage.getItem(KEY) ?? 'null') as Partial<Tabs> | null;
    const ids = Array.isArray(stored?.ids)
      ? stored.ids.filter((id): id is string => typeof id === 'string')
      : [];
    const current = ids.find((id) => id === stored?.current) ?? null;
    return { ids, current };
  } catch {
    return { ids: [], current: null };
  }
}

type TabStore = Tabs & {
  visit: (id: string) => void;
  open: (id: string) => void;
  close: (id: string) => void;
  move: (id: string, to: number) => void;
  /** Reads the remembered tabs again, for a new start of the app. */
  reload: () => void;
};

export const useTabStore = create<TabStore>((set) => {
  const change = (next: (tabs: Tabs) => Tabs) =>
    set((state) => {
      const tabs = next({ ids: state.ids, current: state.current });
      try {
        window.localStorage.setItem(KEY, JSON.stringify(tabs));
      } catch {
        // Not being able to remember the tabs is not worth interrupting anyone.
      }
      return tabs;
    });

  return {
    ...remembered(),
    visit: (id) => change((tabs) => visit(tabs, id)),
    open: (id) => change((tabs) => openTab(tabs, id)),
    close: (id) => change((tabs) => closeTab(tabs, id)),
    move: (id, to) => change((tabs) => moveTab(tabs, id, to)),
    reload: () => set(remembered()),
  };
});
