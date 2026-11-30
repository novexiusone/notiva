import { describe, expect, it } from 'vitest';
import { releaseNoteLines } from '@/features/updates/releaseNotes';

describe('releaseNoteLines', () => {
  it('turns release-please notes into headings and items without links', () => {
    const notes = [
      '## [0.16.0](https://github.com/o/r/compare/v0.15.0...v0.16.0) (2026-12-01)',
      '',
      '### Features',
      '',
      '* **app-shell:** settings dialog ([#240](https://github.com/o/r/issues/240)) ([abc1234](https://github.com/o/r/commit/abc1234))',
    ].join('\n');

    expect(releaseNoteLines(notes)).toEqual([
      { kind: 'heading', text: '0.16.0 (2026-12-01)' },
      { kind: 'heading', text: 'Features' },
      { kind: 'item', text: 'app-shell: settings dialog (#240)' },
    ]);
  });
});
