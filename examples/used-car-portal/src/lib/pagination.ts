/** 一覧 API のページング。offset 型（page/limit）とカーソル型の両方を、上限クランプと不正入力の拒否つきで提供する。 */
export type PageParams = { page: number; limit: number; offset: number };

function toInt(v: unknown): number | null {
  if (v === undefined || v === null || v === '') return null;
  const n = typeof v === 'number' ? v : /^\d+$/.test(String(v).trim()) ? Number(v) : NaN;
  return Number.isSafeInteger(n) ? n : NaN;
}
/** ?page=2&limit=50 を解釈する。数値以外は例外（400 にする）、limit は 1..maxLimit に収める。 */
export function parsePageParams(query: { page?: unknown; limit?: unknown }, o: { defaultLimit?: number; maxLimit?: number } = {}): PageParams {
  const maxLimit = o.maxLimit ?? 100;
  const page = toInt(query.page);
  const limit = toInt(query.limit);
  if (Number.isNaN(page) || Number.isNaN(limit)) throw new RangeError('page and limit must be non-negative integers');
  const p = Math.max(1, page ?? 1);
  const l = Math.min(maxLimit, Math.max(1, limit ?? o.defaultLimit ?? 20));
  const offset = (p - 1) * l;
  if (!Number.isSafeInteger(offset)) throw new RangeError('page is too large');
  return { page: p, limit: l, offset };
}
export const pageMeta = (total: number, { page, limit }: Pick<PageParams, 'page' | 'limit'>) => ({ total, page, limit, totalPages: Math.max(1, Math.ceil(total / limit)), hasNext: page * limit < total, hasPrev: page > 1 });

const b64uEncode = (s: string) => {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
};
const b64uDecode = (s: string) => {
  const bin = atob(s.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat((4 - (s.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
};
/** 不透明カーソル。署名はしないので、デコード結果は必ず型検証し、権限判定には使わないこと。 */
export const encodeCursor = (value: unknown) => b64uEncode(JSON.stringify(value));
export function decodeCursor<T>(cursor: string | null | undefined, validate: (v: unknown) => v is T): T | null {
  if (!cursor) return null;
  if (cursor.length > 1024 || !/^[A-Za-z0-9_-]+$/.test(cursor)) throw new RangeError('invalid cursor');
  let parsed: unknown;
  try {
    parsed = JSON.parse(b64uDecode(cursor));
  } catch {
    throw new RangeError('invalid cursor');
  }
  if (!validate(parsed)) throw new RangeError('invalid cursor');
  return parsed;
}

/** limit+1 件取得して次ページの有無を判定する（COUNT 不要）。rows は limit+1 件まで取得した結果。 */
export function sliceWithCursor<T>(rows: readonly T[], limit: number, cursorOf: (last: T) => unknown): { items: T[]; nextCursor: string | null } {
  const items = rows.slice(0, limit);
  const hasMore = rows.length > limit;
  return { items, nextCursor: hasMore && items.length > 0 ? encodeCursor(cursorOf(items[items.length - 1]!)) : null };
}
