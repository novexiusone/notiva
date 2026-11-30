export type NoteLine = { kind: 'heading' | 'item' | 'text'; text: string };

/** Strips the Markdown the release notes use: links, emphasis and commit references. */
function plain(text: string): string {
  return text
    .replace(/\[([^\]]*)\]\([^)]*\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s*\(\s*[0-9a-f]{7,40}\s*\)/g, '')
    .replace(/\s*\(\s*\)/g, '')
    .trim();
}

/** Turns the Markdown release notes into headings, list items and text lines. */
export function releaseNoteLines(notes: string): NoteLine[] {
  const lines: NoteLine[] = [];
  for (const raw of notes.split(/\r?\n/)) {
    const line = raw.trim();
    if (line === '') continue;
    const heading = /^#{1,6}\s+(.*)$/.exec(line);
    const item = /^[*-]\s+(.*)$/.exec(line);
    if (heading) lines.push({ kind: 'heading', text: plain(heading[1]) });
    else if (item) lines.push({ kind: 'item', text: plain(item[1]) });
    else lines.push({ kind: 'text', text: plain(line) });
  }
  return lines.filter((line) => line.text !== '');
}
