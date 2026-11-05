export type ParsedSearchQuery = {
  terms: string[];
  isOr: boolean;
};

export function parseSearchQuery(raw: string): ParsedSearchQuery {
  const normalized = raw.trim();
  if (!normalized) return { terms: [], isOr: false };

  const parts = normalized
    .split(/\s*\|\s*|\s+\bOR\b\s+|\s+/i)
    .map((s) => s.trim().toLowerCase())
    .filter(Boolean);

  const deduped: string[] = [];
  const seen = new Set<string>();
  for (const p of parts) {
    if (seen.has(p)) continue;
    seen.add(p);
    deduped.push(p);
  }

  return { terms: deduped, isOr: deduped.length > 1 };
}
