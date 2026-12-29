/**
 * Whether the app runs on macOS. Only there does the window use an overlay
 * title bar with the traffic lights on top of the content, and only there is
 * Cmd the shortcut modifier; Linux and Windows keep a native title bar and use Ctrl.
 */
export function isMacOS(userAgent: string = globalThis.navigator?.userAgent ?? ''): boolean {
  return /\bMacintosh\b|\bMac OS X\b/.test(userAgent);
}

/** How a Cmd/Ctrl shortcut is written on this platform, e.g. `⌘K` or `Ctrl+K`. */
export function shortcutLabel(
  key: string,
  userAgent: string = globalThis.navigator?.userAgent ?? '',
): string {
  return isMacOS(userAgent) ? `⌘${key}` : `Ctrl+${key}`;
}
