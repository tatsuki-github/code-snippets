import { describe, it, expect, vi } from 'vitest';
import { createHandler } from './supabaseEdgeFunction';

const SUPA = 'https://abcdefghijkl.supabase.co';
const APP = 'https://app.example.com';
const ORG = '11111111-1111-4111-8111-111111111111';
const USER = { id: '22222222-2222-4222-8222-222222222222', aud: 'authenticated', app_metadata: {}, user_metadata: {}, created_at: '' };

type Seen = { url: URL; method: string; headers: Headers; body: unknown };
function setup(db: (s: Seen) => Response = () => Response.json([])) {
  const seen: Seen[] = [];
  const fetchMock = vi.fn(async (input: RequestInfo | URL, init: RequestInit = {}) => {
    const url = new URL(String(input instanceof Request ? input.url : input));
    const s: Seen = { url, method: init.method ?? 'GET', headers: new Headers(init.headers), body: init.body ? JSON.parse(String(init.body)) : undefined };
    seen.push(s);
    if (url.pathname === '/auth/v1/user') {
      return s.headers.get('authorization') === 'Bearer good-token' ? Response.json(USER) : Response.json({ code: 401, msg: 'invalid JWT' }, { status: 401 });
    }
    return db(s);
  });
  const handler = createHandler({ supabaseUrl: SUPA, supabaseKey: 'sb_publishable_test', allowedOrigins: [APP, 'http://localhost:3000'], fetch: fetchMock });
  return { handler, seen };
}
const req = (path: string, init: RequestInit & { token?: string | null } = {}) => {
  const headers = new Headers(init.headers);
  if (!headers.has('Origin')) headers.set('Origin', APP);
  if (init.token !== null) headers.set('Authorization', `Bearer ${init.token ?? 'good-token'}`);
  return new Request(`https://fn.example/functions/v1/projects${path}`, { ...init, headers });
};

describe('CORS', () => {
  it('許可したオリジンのプリフライトに 204 と許可ヘッダー', async () => {
    const { handler, seen } = setup();
    const res = await handler(new Request('https://fn.example/', { method: 'OPTIONS', headers: { Origin: APP } }));
    expect(res.status).toBe(204);
    expect(res.headers.get('access-control-allow-origin')).toBe(APP);
    expect(res.headers.get('access-control-allow-headers')).toContain('authorization');
    expect(res.headers.get('access-control-allow-headers')).toContain('apikey');
    expect(res.headers.get('vary')).toBe('Origin');
    expect(seen).toHaveLength(0);
  });
  it('許可していないオリジンは 403 で、Allow-Origin を返さない', async () => {
    const { handler } = setup();
    const pre = await handler(new Request('https://fn.example/', { method: 'OPTIONS', headers: { Origin: 'https://evil.example' } }));
    expect(pre.status).toBe(403);
    const res = await handler(req('?organization_id=' + ORG, { headers: { Origin: 'https://evil.example' } }));
    expect(res.status).toBe(403);
    expect(res.headers.get('access-control-allow-origin')).toBeNull();
  });
});

describe('認証', () => {
  it('Authorization がなければ 401（Auth に問い合わせない）', async () => {
    const { handler, seen } = setup();
    const res = await handler(req('?organization_id=' + ORG, { token: null }));
    expect(res.status).toBe(401);
    expect(res.headers.get('www-authenticate')).toBe('Bearer');
    expect(await res.json()).toMatchObject({ error: { code: 'unauthorized' } });
    expect(seen).toHaveLength(0);
  });
  it('無効なトークンは 401', async () => {
    const { handler } = setup();
    expect((await handler(req('?organization_id=' + ORG, { token: 'bad' }))).status).toBe(401);
  });
  it('secret キーでは作れない', () => {
    expect(() => createHandler({ supabaseUrl: SUPA, supabaseKey: 'sb_secret_x', allowedOrigins: [] })).toThrow(/secret/);
  });
});

describe('GET（一覧）', () => {
  it('利用者の JWT を付けて PostgREST に問い合わせる（RLS が効く）', async () => {
    const { handler, seen } = setup(() => Response.json([{ id: 'p1', organization_id: ORG, name: 'A', created_at: 't' }]));
    const res = await handler(req(`?organization_id=${ORG}&limit=5`));
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ items: [{ id: 'p1', organization_id: ORG, name: 'A', created_at: 't' }] });
    const rest = seen.find((s) => s.url.pathname === '/rest/v1/projects')!;
    expect(rest.headers.get('authorization')).toBe('Bearer good-token');
    expect(rest.url.searchParams.get('organization_id')).toBe(`eq.${ORG}`);
    expect(rest.url.searchParams.get('limit')).toBe('5');
  });
  it('クエリの誤りは 400、メソッド違いは 405', async () => {
    const { handler } = setup();
    expect((await handler(req('?organization_id=x'))).status).toBe(400);
    expect((await handler(req(`?organization_id=${ORG}&limit=1000`))).status).toBe(400);
    expect((await handler(req('', { method: 'DELETE' }))).status).toBe(405);
  });
});

describe('POST（作成）', () => {
  const post = (body: string, headers: Record<string, string> = { 'Content-Type': 'application/json' }) => req('', { method: 'POST', body, headers });

  it('created_by はトークンの利用者で固定し、201 を返す', async () => {
    const { handler, seen } = setup(() => Response.json({ id: 'p9', organization_id: ORG, name: '新規', created_at: 't' }, { status: 201 }));
    const res = await handler(post(JSON.stringify({ organization_id: ORG, name: ' 新規 ', created_by: 'someone-else' })));
    expect(res.status).toBe(201);
    expect(res.headers.get('access-control-allow-origin')).toBe(APP);
    const insert = seen.find((s) => s.method === 'POST' && s.url.pathname === '/rest/v1/projects')!;
    expect(insert.body).toEqual({ organization_id: ORG, name: '新規', created_by: USER.id });
  });
  it('RLS の拒否（42501）は 403、一意制約は 409、想定外は 500（詳細を返さない）', async () => {
    const err = (code: string, status: number) => () => Response.json({ code, message: `secret detail ${code}`, details: null, hint: null }, { status });
    const body = JSON.stringify({ organization_id: ORG, name: 'x' });
    const spy = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect((await setup(err('42501', 403)).handler(post(body))).status).toBe(403);
    expect((await setup(err('23505', 409)).handler(post(body))).status).toBe(409);
    const res = await setup(err('XX000', 500)).handler(post(body));
    expect(res.status).toBe(500);
    expect(JSON.stringify(await res.json())).not.toContain('secret detail');
    spy.mockRestore();
  });
  it('Content-Type・JSON・入力・大きさの誤り', async () => {
    const { handler } = setup();
    expect((await handler(post('{}', { 'Content-Type': 'text/plain' }))).status).toBe(415);
    expect((await handler(post('{bad'))).status).toBe(400);
    const invalid = await handler(post(JSON.stringify({ organization_id: ORG, name: '' })));
    expect(invalid.status).toBe(400);
    expect(await invalid.json()).toMatchObject({ error: { code: 'invalid_input', details: { name: expect.any(Array) } } });
    expect((await handler(post(JSON.stringify({ organization_id: ORG, name: 'x'.repeat(20_000) })))).status).toBe(413);
  });
});
