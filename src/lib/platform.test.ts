import { describe, expect, it } from 'vitest';
import { isMacOS, shortcutLabel } from '@/lib/platform';

const windows = 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 Edg/130.0';
const mac = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15';
const linux = 'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/605.1.15';

describe('isMacOS', () => {
  it('is true only for the macOS webview', () => {
    expect(isMacOS(mac)).toBe(true);
    expect(isMacOS(linux)).toBe(false);
    expect(isMacOS(windows)).toBe(false);
  });
});

describe('shortcutLabel', () => {
  it('uses Cmd on macOS and Ctrl elsewhere', () => {
    expect(shortcutLabel('K', mac)).toBe('⌘K');
    expect(shortcutLabel('K', linux)).toBe('Ctrl+K');
    expect(shortcutLabel('K', windows)).toBe('Ctrl+K');
  });
});
