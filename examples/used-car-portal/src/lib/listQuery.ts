/** 一覧 API の sort / filter クエリを許可リストで解釈する。許可されていない列名は SQL に渡らないため、ORDER BY インジェクションを防げる。 */
export type SortSpec = { field: string; direction: 'asc' | 'desc' };

/** "-createdAt,name" → [{createdAt, desc}, {name, asc}]。allowed にない列は例外。 */
export function parseSort(raw: string | undefined | null, allowed: readonly string[], fallback: SortSpec[] = []): SortSpec[] {
  if (!raw) return fallback;
  const out: SortSpec[] = [];
  for (const part of raw.split(',')) {
    const t = part.trim();
    if (!t) continue;
    const desc = t.startsWith('-');
    const field = t.replace(/^[-+]/, '');
    if (!allowed.includes(field)) throw new RangeError(`cannot sort by "${field}"`);
    if (out.some((s) => s.field === field)) continue;
    out.push({ field, direction: desc ? 'desc' : 'asc' });
  }
  return out.length ? out.slice(0, 5) : fallback;
}

export type FilterType = 'string' | 'number' | 'boolean' | 'date' | { enum: readonly string[] };
export type FilterResult<T> = { value: T; errors: string[] };

/** 型付きでクエリを解釈する。未定義のキーは無視し、型不一致は errors に集める。 */
export function parseFilters(query: Record<string, string | undefined>, spec: Record<string, FilterType>): FilterResult<Record<string, string | number | boolean>> {
  const value: Record<string, string | number | boolean> = {};
  const errors: string[] = [];
  for (const [key, type] of Object.entries(spec)) {
    const raw = query[key];
    if (raw === undefined || raw === '') continue;
    if (type === 'string') value[key] = raw.slice(0, 200);
    else if (type === 'number') {
      const n = Number(raw);
      if (raw.trim() === '' || !Number.isFinite(n)) errors.push(`${key}: number expected`);
      else value[key] = n;
    } else if (type === 'boolean') {
      if (raw === 'true' || raw === '1') value[key] = true;
      else if (raw === 'false' || raw === '0') value[key] = false;
      else errors.push(`${key}: boolean expected`);
    } else if (type === 'date') {
      const ok = /^\d{4}-\d{2}-\d{2}$/.test(raw) && !Number.isNaN(Date.parse(raw)) && new Date(raw).toISOString().startsWith(raw);
      if (ok) value[key] = raw;
      else errors.push(`${key}: YYYY-MM-DD expected`);
    } else if (type.enum.includes(raw)) value[key] = raw;
    else errors.push(`${key}: one of ${type.enum.join('|')}`);
  }
  return { value, errors };
}

/** LIKE 検索用に % _ \ をエスケープする（ESCAPE '\\' と併用）。 */
export const escapeLike = (s: string) => s.replace(/[\\%_]/g, (c) => `\\${c}`);
