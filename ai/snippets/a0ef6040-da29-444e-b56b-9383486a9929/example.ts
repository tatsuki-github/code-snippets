import { normalizeIsbn13 } from './isbnCatalogKey';

export function run(s: { ids: string[] }) {
  return [...new Set(s.ids.map(normalizeIsbn13))];
}
