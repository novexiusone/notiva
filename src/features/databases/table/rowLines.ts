import type { TFunction } from 'i18next';
import { formatDate, formatNumber } from '@/features/databases/properties/format';
import type { Page, Property, Row } from '@/lib/commands';

/** The values of a row as lines of text, `Name: value`, as the table reads them. */
export function rowLines(
  row: Row,
  properties: Property[],
  pages: Page[],
  language: string,
  t: TFunction,
): string[] {
  return properties.flatMap((property) => {
    const value = row.cells[property.id] ?? null;
    let text = '';
    if (Array.isArray(value)) {
      text = value
        .flatMap((id) => pages.filter((page) => page.id === id))
        .map((page) => page.title || t('pages.untitled'))
        .join(', ');
    } else if (typeof value === 'number') {
      text = formatNumber(value, language);
    } else if (value !== null) {
      if (property.type === 'date') text = formatDate(value, language);
      else if (property.type === 'select') {
        text = property.options.find((option) => option.id === value)?.name ?? '';
      } else text = value.replace(/\s*\n\s*/g, ' ');
    }
    if (text.trim() === '') return [];
    return [property.name ? `${property.name}: ${text}` : text];
  });
}
