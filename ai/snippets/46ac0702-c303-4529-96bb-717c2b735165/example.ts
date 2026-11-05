import { decodeCursor, pageMeta, parsePageParams, sliceWithCursor } from './pagination';

const { limit, offset } = parsePageParams({ page: '3', limit: '500' }, { maxLimit: 100 }); // limit は 100 に丸められる
console.log(limit, offset, pageMeta(1234, { page: 3, limit }));

// カーソル型: SELECT ... WHERE (created_at, id) < ($1, $2) ORDER BY created_at DESC, id DESC LIMIT limit+1
const rows = [{ id: 3, createdAt: '2026-01-03' }, { id: 2, createdAt: '2026-01-02' }, { id: 1, createdAt: '2026-01-01' }];
const page = sliceWithCursor(rows, 2, (r) => ({ id: r.id, createdAt: r.createdAt }));
const isCursor = (v: unknown): v is { id: number; createdAt: string } => typeof v === 'object' && v !== null && typeof (v as { id?: unknown }).id === 'number';
console.log(page.items.length, decodeCursor(page.nextCursor, isCursor));
