/** The open tabs, in order, and the one that pages open in. */
export type Tabs = { ids: string[]; current: string | null };

/** A page is shown: in its own tab if it has one, else in the current tab. */
export function visit(tabs: Tabs, id: string): Tabs {
  if (tabs.ids.includes(id)) return tabs.current === id ? tabs : { ...tabs, current: id };
  const at = tabs.current === null ? -1 : tabs.ids.indexOf(tabs.current);
  if (at === -1) return { ids: [...tabs.ids, id], current: id };
  return { ids: tabs.ids.map((other, index) => (index === at ? id : other)), current: id };
}

/** A page gets a tab of its own, after the current one. */
export function openTab(tabs: Tabs, id: string): Tabs {
  if (tabs.ids.includes(id)) return { ...tabs, current: id };
  const at = tabs.current === null ? -1 : tabs.ids.indexOf(tabs.current);
  const ids = [...tabs.ids];
  ids.splice(at === -1 ? ids.length : at + 1, 0, id);
  return { ids, current: id };
}

/** Without the tab; a closed current tab hands over to its right, else left, neighbour. */
export function closeTab(tabs: Tabs, id: string): Tabs {
  const at = tabs.ids.indexOf(id);
  if (at === -1) return tabs;
  const ids = tabs.ids.filter((other) => other !== id);
  const current = tabs.current === id ? (ids[at] ?? ids[at - 1] ?? null) : tabs.current;
  return { ids, current };
}

export function moveTab(tabs: Tabs, id: string, to: number): Tabs {
  const from = tabs.ids.indexOf(id);
  const target = Math.max(0, Math.min(to, tabs.ids.length - 1));
  if (from === -1 || from === target) return tabs;
  const ids = [...tabs.ids];
  ids.splice(from, 1);
  ids.splice(target, 0, id);
  return { ...tabs, ids };
}
