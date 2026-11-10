import { rankSnippets } from "./search";
import type { Snippet, SnippetSummary } from "./snippet";

export type ListFilters = {
  favorite: boolean;
  category: string;
  technology: string;
  tag: string;
  order: string;
};
export function filterSnippets<T extends SnippetSummary>(
  items: T[],
  filters: ListFilters,
): T[] {
  const { favorite, category, technology, tag } = filters;
  return items.filter(
    (s) =>
      (!favorite || s.favorite) &&
      (category === "すべて" || s.category === category) &&
      (technology === "すべて" || s.technologies.includes(technology)) &&
      (!tag || s.tags.includes(tag)),
  );
}
export function sortSnippets<T extends SnippetSummary>(
  items: T[],
  order: string,
): T[] {
  return [...items].sort((a, b) =>
    order === "title"
      ? a.title.localeCompare(b.title, "ja")
      : b.updatedAt.localeCompare(a.updatedAt) || a.id.localeCompare(b.id),
  );
}
export function snippetList<T extends Snippet>(
  items: T[],
  query: string,
  filters: ListFilters,
): T[] {
  const ranked = rankSnippets(filterSnippets(items, filters), query).map(
    (x) => x.snippet as T,
  );
  return query.trim() && filters.order === "relevance"
    ? ranked
    : sortSnippets(ranked, filters.order);
}
