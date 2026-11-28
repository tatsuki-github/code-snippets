import { describe, it, expect, expectTypeOf, vi } from 'vitest';
import { createClient } from '@supabase/supabase-js';
import type { Database } from './database.types';
import {
  SupabaseQueryError,
  classifyPostgrestError,
  countProjectsByStatus,
  createProject,
  escapeLike,
  fetchPage,
  getProject,
  listProjects,
  must,
  pageRange,
  updateProject,
} from './supabaseTypedQueries';

const ORG = '11111111-1111-4111-8111-111111111111';
type Seen = { url: URL; method: string; headers: Headers; body: unknown };

/** PostgREST の応答を返す偽の fetch で、本物の supabase-js クライアントを作る（通信しない）。 */
function client(respond: (s: Seen) => Response) {
  const seen: Seen[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const s: Seen = {
      url: new URL(String(input instanceof Request ? input.url : input)),
      method: init.method ?? 'GET',
      headers: new Headers(init.headers),
      body: init.body ? JSON.parse(String(init.body)) : undefined,
    };
    seen.push(s);
    return respond(s);
  });
  const supabase = createClient<Database>('https://abcdefghijkl.supabase.co', 'sb_publishable_test', {
    global: { fetch: fetchMock },
    auth: { persistSession: false, autoRefreshToken: false },
  });
  return { supabase, seen };
}
const rows = (n: number, offset = 0) =>
  Array.from({ length: n }, (_, i) => ({ id: `p${offset + i}`, name: `案件${offset + i}`, status: 'active', created_at: 't', updated_at: 't' }));
const pgError = (code: string, status: number) => Response.json({ code, message: `detail ${code}`, details: null, hint: null }, { status });

describe('pageRange / escapeLike / classifyPostgrestError', () => {
  it('ページ番号を range にする', () => {
    expect(pageRange(1, 20)).toEqual([0, 19]);
    expect(pageRange(3, 10)).toEqual([20, 29]);
  });
  it('ilike の特殊文字をエスケープする', () => {
    expect(escapeLike('100%_off\\')).toBe('100\\%\\_off\\\\');
  });
  it('エラーコードの分類', () => {
    expect(classifyPostgrestError({ code: '23505' })).toBe('conflict');
    expect(classifyPostgrestError({ code: '42501' })).toBe('forbidden');
    expect(classifyPostgrestError({ code: 'PGRST116' })).toBe('not_found');
    expect(classifyPostgrestError({ code: 'PGRST303' })).toBe('unauthorized');
    expect(classifyPostgrestError({ code: 'XX000' })).toBe('unknown');
    const e = new SupabaseQueryError({ code: '42501', message: 'new row violates row-level security policy' }, '作成');
    expect(e.status).toBe(403);
    expect(JSON.stringify(e)).not.toContain('row-level');
  });
});

describe('listProjects（range・count・絞り込み）', () => {
  it('テナントで絞り、range に 1 件多く要求し、Content-Range の件数を total にする', async () => {
    const { supabase, seen } = client(() => Response.json(rows(21, 20), { headers: { 'Content-Range': '20-40/57' } }));
    const page = await listProjects(supabase, ORG, { page: 2, pageSize: 20, status: 'active', search: '50%' });
    expect(page).toMatchObject({ total: 57, page: 2, pageSize: 20, pageCount: 3, hasNext: true });
    expect(page.items).toHaveLength(20);
    const q = seen[0]!.url.searchParams;
    expect(q.get('select')).toBe('id,name,status,created_at,updated_at');
    expect(q.get('organization_id')).toBe(`eq.${ORG}`);
    expect(q.get('status')).toBe('eq.active');
    expect(q.get('name')).toBe('ilike.%50\\%%');
    expect(q.get('order')).toBe('created_at.desc,id.asc');
    expect(q.get('offset')).toBe('20');
    expect(q.get('limit')).toBe('21');
    expect(seen[0]!.headers.get('prefer')).toContain('count=exact');
    // 型は select の列から推論される
    expectTypeOf(page.items[0]!).toEqualTypeOf<{ id: string; name: string; status: 'active' | 'archived'; created_at: string; updated_at: string }>();
  });
  it('最後のページは hasNext: false、範囲外（416 / PGRST103）は空', async () => {
    const last = client(() => Response.json(rows(17, 40), { headers: { 'Content-Range': '40-56/57' } }));
    expect(await listProjects(last.supabase, ORG, { page: 3, pageSize: 20 })).toMatchObject({ total: 57, hasNext: false });
    const out = client(() => pgError('PGRST103', 416));
    expect(await listProjects(out.supabase, ORG, { page: 99 })).toEqual({ items: [], total: null, page: 99, pageSize: 20, pageCount: null, hasNext: false });
  });
  it('ページの値の誤りは通信前に拒否、DB のエラーは SupabaseQueryError', async () => {
    const { supabase, seen } = client(() => pgError('42501', 403));
    await expect(listProjects(supabase, ORG, { pageSize: 1000 })).rejects.toThrow();
    expect(seen).toHaveLength(0);
    await expect(listProjects(supabase, ORG)).rejects.toMatchObject({ kind: 'forbidden', status: 403 });
  });
  it('count なしでも hasNext を判定する', async () => {
    const page = await fetchPage(async () => ({ data: [1, 2, 3], error: null }), { pageSize: 2 });
    expect(page).toEqual({ items: [1, 2], total: null, page: 1, pageSize: 2, pageCount: null, hasNext: true });
  });
});

describe('取得・作成・更新・RPC', () => {
  it('getProject は 0 行なら null（maybeSingle）', async () => {
    const { supabase, seen } = client(() => Response.json([]));
    await expect(getProject(supabase, ORG, 'p1')).resolves.toBeNull();
    expect(seen[0]!.url.searchParams.get('id')).toBe('eq.p1');
    expect(seen[0]!.url.searchParams.get('organization_id')).toBe(`eq.${ORG}`);
  });
  it('createProject は 1 行を返し、一意制約違反は conflict', async () => {
    const row = { id: 'p1', organization_id: ORG, name: 'A', description: null, status: 'active', metadata: {}, created_by: null, created_at: 't', updated_at: 't' };
    const ok = client(() => Response.json(row, { status: 201 }));
    await expect(createProject(ok.supabase, { organization_id: ORG, name: 'A' })).resolves.toEqual(row);
    expect(ok.seen[0]!.method).toBe('POST');
    expect(ok.seen[0]!.body).toEqual({ organization_id: ORG, name: 'A' });
    const dup = client(() => pgError('23505', 409));
    await expect(createProject(dup.supabase, { organization_id: ORG, name: 'A' })).rejects.toMatchObject({ kind: 'conflict', status: 409 });
  });
  it('updateProject は該当なし（RLS で見えない行を含む）を not_found にする', async () => {
    const { supabase, seen } = client(() => Response.json([]));
    await expect(updateProject(supabase, ORG, 'p1', { name: 'B' })).rejects.toMatchObject({ kind: 'not_found', status: 404 });
    expect(seen[0]!.method).toBe('PATCH');
  });
  it('RPC の結果を型付きで返す', async () => {
    const { supabase, seen } = client(() => Response.json([{ status: 'active', count: 3 }]));
    const counts = await countProjectsByStatus(supabase, ORG);
    expect(counts).toEqual([{ status: 'active', count: 3 }]);
    expect(seen[0]!.url.pathname).toBe('/rest/v1/rpc/project_counts_by_status');
    expect(seen[0]!.body).toEqual({ org_id: ORG });
    expectTypeOf(counts).toEqualTypeOf<{ status: 'active' | 'archived'; count: number }[]>();
  });
  it('must は null を not_found にする', async () => {
    await expect(must(Promise.resolve({ data: null, error: null }))).rejects.toBeInstanceOf(SupabaseQueryError);
  });
});
