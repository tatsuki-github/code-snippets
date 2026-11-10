import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';
import { createApp, HttpError, json, readBytes, readJson } from '../scripts/catalog/scaffold-library/httpApp';
import { accessLog, bearerAuth, bodyLimit, cors, onPath, rateLimit, requestId, securityHeaders } from '../scripts/catalog/scaffold-library/middleware';
import { parse, parseOrThrow, queryObject, v } from '../scripts/catalog/scaffold-library/validateInput';
import { createMemoryRepository, registerCrud, type Entity } from '../scripts/catalog/scaffold-library/crudResource';
import { createAuth, createMemoryUserStore } from '../scripts/catalog/scaffold-library/authApi';
import { serve } from '../scripts/catalog/scaffold-library/nodeServer';
import { serveStatic } from '../scripts/catalog/scaffold-library/staticFiles';
import { mkdirSync, mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';

const req = (path: string, init: RequestInit = {}) => new Request(`http://localhost${path}`, init);
const jsonReq = (path: string, method: string, body: unknown, headers: Record<string, string> = {}) => req(path, { method, headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) });

describe('scaffold copies of biz-library files stay identical', () => {
  for (const f of ['jwt.ts', 'passwordHash.ts']) it(f, () => expect(readFileSync(join(__dirname, '../scripts/catalog/scaffold-library', f), 'utf8')).toBe(readFileSync(join(__dirname, '../scripts/catalog/biz-library', f), 'utf8')));
});

describe('readBytes / readJson: 上限は読みながら確認する', () => {
  const streamOf = (chunks: Uint8Array[], onPull?: () => void) => new ReadableStream<Uint8Array>({ pull(c) { onPull?.(); const x = chunks.shift(); x ? c.enqueue(x) : c.close(); } });
  const post = (body: BodyInit, headers: Record<string, string> = {}) => new Request('http://localhost/x', { method: 'POST', body, headers, duplex: 'half' } as RequestInit);
  it('Content-Length が無くても、上限を超えた時点で読み取りを打ち切って 413', async () => {
    let pulled = 0;
    const chunks = Array.from({ length: 1000 }, () => new Uint8Array(1024)); // 合計 1MB
    const req = post(streamOf(chunks, () => pulled++));
    await expect(readBytes(req, 10 * 1024)).rejects.toMatchObject({ status: 413, code: 'payload_too_large' });
    expect(pulled).toBeLessThan(50); // 1000 個すべては読んでいない
  });
  it('宣言された長さが上限を超えていれば本文を読まずに 413。上限内なら全体を返す', async () => {
    await expect(readBytes(post('x', { 'content-length': '999999' }), 100)).rejects.toMatchObject({ status: 413 });
    expect([...(await readBytes(post(Uint8Array.of(1, 2, 3)), 10))]).toEqual([1, 2, 3]);
    expect((await readBytes(new Request('http://localhost/x'), 10)).length).toBe(0); // 本文なし
    expect((await readBytes(post(new Uint8Array(100)), 100)).length).toBe(100); // ちょうど上限は通る
    await expect(readBytes(post(new Uint8Array(101)), 100)).rejects.toMatchObject({ status: 413 });
  });
  it('readJson も同様(チャンク転送の巨大な JSON を拒否)。Content-Type と構文の検査は従来どおり', async () => {
    const big = new TextEncoder().encode(JSON.stringify({ a: 'x'.repeat(5000) }));
    await expect(readJson(post(streamOf([big]), { 'content-type': 'application/json' }), 1000)).rejects.toMatchObject({ status: 413 });
    expect(await readJson(post('{"a":1}', { 'content-type': 'application/json' }))).toEqual({ a: 1 });
    await expect(readJson(post('{', { 'content-type': 'application/json' }))).rejects.toMatchObject({ status: 400 });
    await expect(readJson(post('{}', { 'content-type': 'text/plain' }))).rejects.toMatchObject({ status: 415 });
  });
});

describe('validateInput: oneOf(決まった数値のどれか)', () => {
  it('税率 8 / 10 だけを通し、9・文字列・NaN を拒否', () => {
    const s = v.object({ rate: v.oneOf([8, 10] as const) });
    expect(parse(s, { rate: 8 })).toMatchObject({ ok: true });
    expect(parse(s, { rate: 10 })).toMatchObject({ ok: true });
    for (const bad of [9, '10', NaN, null, undefined, 0, 8.5]) expect(parse(s, { rate: bad }), String(bad)).toMatchObject({ ok: false });
  });
});

describe('apiTestKit: バイト列の本文', () => {
  it('Uint8Array / Blob / FormData / URLSearchParams はそのまま送り、オブジェクトは JSON にする', async () => {
    const { createTestClient } = await import('../scripts/catalog/scaffold-library/apiTestKit');
    const app = createApp().post('/echo', async (c) => json({ type: c.req.headers.get('content-type'), bytes: [...new Uint8Array(await c.req.arrayBuffer())].slice(0, 8) }));
    const c = createTestClient(app);
    const bin = await c.post('/echo', Uint8Array.of(0xff, 0xd8, 0xff, 0x00), { 'content-type': 'image/jpeg' });
    expect(bin.body).toEqual({ type: 'image/jpeg', bytes: [0xff, 0xd8, 0xff, 0x00] }); // 0xff が UTF-8 に化けない(文字列化されていない)
    expect((await c.post('/echo', new Blob([Uint8Array.of(1, 2, 3)]), { 'content-type': 'application/octet-stream' })).body.bytes).toEqual([1, 2, 3]);
    expect((await c.post('/echo', new URLSearchParams({ a: '1' }))).body.type).toContain('application/x-www-form-urlencoded');
    expect((await c.post('/echo', new FormData())).body.type).toContain('multipart/form-data');
    const json1 = await c.post('/echo', { a: 1 });
    expect(json1.body.type).toBe('application/json');
    expect(json1.body.bytes).toEqual([...new TextEncoder().encode('{"a":1}')]);
    expect((await c.post('/echo', 'text')).body.bytes).toEqual([...new TextEncoder().encode('"text"')]); // 文字列は従来どおり JSON として送る
  });
});

describe('cors(判定関数)', () => {
  const mk = () => createApp({ onError: () => undefined })
    .use(cors({ origins: (origin, c) => (c.url.pathname.startsWith('/shop-a/') ? origin === 'https://a.example.com' : origin === 'https://b.example.com') }))
    .get('/shop-a/x', () => json({ ok: 1 })).get('/shop-b/x', () => json({ ok: 1 }));
  const call = (path: string, origin: string, method = 'GET') => mk().fetch(req(path, { method, headers: { origin, ...(method === 'OPTIONS' ? { 'access-control-request-method': 'GET' } : {}) } }));
  it('パスごと(店舗ごと)に許可するオリジンを変えられる。許可外にはヘッダーを付けない', async () => {
    expect((await call('/shop-a/x', 'https://a.example.com')).headers.get('access-control-allow-origin')).toBe('https://a.example.com');
    expect((await call('/shop-a/x', 'https://b.example.com')).headers.get('access-control-allow-origin')).toBeNull();
    expect((await call('/shop-b/x', 'https://b.example.com')).headers.get('access-control-allow-origin')).toBe('https://b.example.com');
    expect((await call('/shop-b/x', 'https://a.example.com')).headers.get('access-control-allow-origin')).toBeNull();
    expect((await call('/shop-a/x', 'https://a.example.com')).headers.get('vary')).toBe('Origin');
  });
  it('プリフライト: 許可されれば 204、許可外は 403。Origin なしは素通し。非同期の判定も可', async () => {
    expect((await call('/shop-a/x', 'https://a.example.com', 'OPTIONS')).status).toBe(204);
    expect((await call('/shop-a/x', 'https://evil.example', 'OPTIONS')).status).toBe(403);
    expect((await mk().fetch(req('/shop-a/x'))).status).toBe(200);
    const a = createApp().use(cors({ origins: async (o) => o === 'https://async.example.com' })).get('/x', () => json({}));
    expect((await a.fetch(req('/x', { headers: { origin: 'https://async.example.com' } }))).headers.get('access-control-allow-origin')).toBe('https://async.example.com');
  });
  it('一覧の指定は従来どおり。"*" と credentials の併用は拒否', async () => {
    expect(() => cors({ origins: ['*'], credentials: true })).toThrow();
    const a = createApp().use(cors({ origins: ['*'] })).get('/x', () => json({}));
    expect((await a.fetch(req('/x', { headers: { origin: 'https://any.example' } }))).headers.get('access-control-allow-origin')).toBe('*');
  });
});

describe('onPath', () => {
  const mk = () => createApp({ onError: () => undefined }).use(onPath('/api/shared', rateLimit({ limit: 2, windowMs: 60_000, key: () => 'k' })))
    .get('/api/shared/:t', () => json({ ok: 1 })).get('/api/sharedx', () => json({ ok: 1 })).get('/api/other', () => json({ ok: 1 })).get('/api/shared', () => json({ ok: 1 }));
  it('対象のパス配下だけに適用し、状態(回数)はリクエストをまたいで保持される', async () => {
    const a = mk();
    const codes: number[] = [];
    for (let i = 0; i < 4; i++) codes.push((await a.fetch(req('/api/shared/abc'))).status);
    expect(codes).toEqual([200, 200, 429, 429]);
    expect((await a.fetch(req('/api/shared'))).status).toBe(429); // prefix 自身も対象
  });
  it('別のパス(前方一致するだけの /api/sharedx を含む)には影響しない', async () => {
    const a = mk();
    for (let i = 0; i < 10; i++) {
      expect((await a.fetch(req('/api/other'))).status).toBe(200);
      expect((await a.fetch(req('/api/sharedx'))).status).toBe(200);
    }
  });
});

describe('httpApp', () => {
  const app = createApp({ onError: () => undefined });
  app.get('/users/:id', (c) => json({ id: c.params.id }));
  app.get('/users/:id/posts/:postId', (c) => json(c.params));
  app.post('/users/:id', () => json({ created: true }, { status: 201 }));
  app.get('/boom', () => { throw new Error('secret db password'); });
  app.get('/teapot', () => { throw new HttpError(418, 'お茶です', 'teapot', { a: 1 }); });
  app.post('/echo', async (c) => json(await readJson(c.req, 50)));

  it('パスパラメータ・複数パラメータ・末尾スラッシュ・URL エンコード', async () => {
    expect(await (await app.fetch(req('/users/42'))).json()).toEqual({ id: '42' });
    expect(await (await app.fetch(req('/users/42/'))).json()).toEqual({ id: '42' });
    expect(await (await app.fetch(req('/users/a%2Fb'))).json()).toEqual({ id: 'a/b' });
    expect(await (await app.fetch(req('/users/7/posts/9'))).json()).toEqual({ id: '7', postId: '9' });
    expect((await app.fetch(req('/users/%E0%A4%A'))).status).toBe(404); // 不正なエンコードは 404（例外にしない）
  });
  it('404 / 405（Allow ヘッダー）/ HEAD', async () => {
    expect((await app.fetch(req('/nope'))).status).toBe(404);
    const r = await app.fetch(req('/users/1', { method: 'DELETE' }));
    expect(r.status).toBe(405);
    expect(r.headers.get('allow')).toBe('GET, POST');
    expect((await app.fetch(req('/users/1', { method: 'HEAD' }))).status).toBe(200);
  });
  it('HttpError(4xx) は詳細つきで返し、想定外の例外は内部情報を隠して 500', async () => {
    const t = await app.fetch(req('/teapot'));
    expect(t.status).toBe(418);
    expect((await t.json()).error).toMatchObject({ code: 'teapot', details: { a: 1 } });
    const b = await app.fetch(req('/boom'));
    expect(b.status).toBe(500);
    expect(JSON.stringify(await b.json())).not.toContain('secret');
  });
  it('readJson: Content-Type・サイズ・構文エラー', async () => {
    expect((await app.fetch(req('/echo', { method: 'POST', body: '{}' }))).status).toBe(415);
    expect((await app.fetch(jsonReq('/echo', 'POST', { a: 'x'.repeat(100) }))).status).toBe(413);
    expect((await app.fetch(req('/echo', { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{bad' }))).status).toBe(400);
    expect((await app.fetch(jsonReq('/echo', 'POST', { ok: 1 }))).status).toBe(200);
    expect((await app.fetch(req('/echo', { method: 'POST', headers: { 'content-type': 'application/vnd.api+json' }, body: '{"a":1}' }))).status).toBe(200);
  });
  it('ミドルウェアの順序と、next 後のレスポンス加工', async () => {
    const order: string[] = [];
    const a = createApp();
    a.use(async (_c, next) => { order.push('a1'); const r = await next(); order.push('a2'); return r; });
    a.use(async (_c, next) => { order.push('b1'); const r = await next(); order.push('b2'); return r; });
    a.get('/', () => (order.push('h'), json({})));
    await a.fetch(req('/'));
    expect(order).toEqual(['a1', 'b1', 'h', 'b2', 'a2']);
  });
  it('ミドルウェアで投げた例外も同じエラー形式になる', async () => {
    const a = createApp();
    a.use(async () => { throw new HttpError(403, 'だめ', 'forbidden'); });
    expect((await a.fetch(req('/x'))).status).toBe(403);
  });
  it('prototype 汚染的なパラメータ名でも動く', async () => {
    const a = createApp();
    a.get('/:__proto__', (c) => json({ v: Object.keys(c.params) }));
    expect((await a.fetch(req('/x'))).status).toBe(200);
    expect(({} as Record<string, unknown>).x).toBeUndefined();
  });
});

describe('middleware', () => {
  it('requestId: 正しい形式だけ引き継ぎ、エラー応答にも含める', async () => {
    const a = createApp().use(requestId());
    a.get('/', () => json({}));
    a.get('/e', () => { throw new HttpError(400, 'x'); });
    expect((await a.fetch(req('/', { headers: { 'x-request-id': 'abcd1234-ok' } }))).headers.get('x-request-id')).toBe('abcd1234-ok');
    const bad = (await a.fetch(req('/', { headers: { 'x-request-id': 'bad id with spaces' } }))).headers.get('x-request-id')!;
    expect(bad).toMatch(/^[0-9a-f-]{36}$/);
    const err = await a.fetch(req('/e', { headers: { 'x-request-id': 'abcd1234-ok' } }));
    expect((await err.json()).error.requestId).toBe('abcd1234-ok');
    expect(err.headers.get('x-request-id')).toBe('abcd1234-ok'); // エラー応答にもヘッダーが付く
  });
  it('securityHeaders', async () => {
    const a = createApp().use(securityHeaders({ hsts: true, csp: "default-src 'self'" }));
    a.get('/', () => json({}));
    const h = (await a.fetch(req('/'))).headers;
    expect([h.get('x-content-type-options'), h.get('x-frame-options'), h.get('strict-transport-security'), h.get('content-security-policy')]).toEqual(['nosniff', 'DENY', 'max-age=31536000; includeSubDomains', "default-src 'self'"]);
  });
  it('cors: 許可リスト・プリフライト・不許可オリジン・credentials と * の併用拒否', async () => {
    const a = createApp().use(cors({ origins: ['https://app.example.com'], credentials: true }));
    a.get('/', () => json({}));
    const ok = await a.fetch(req('/', { headers: { origin: 'https://app.example.com' } }));
    expect(ok.headers.get('access-control-allow-origin')).toBe('https://app.example.com');
    expect(ok.headers.get('access-control-allow-credentials')).toBe('true');
    expect(ok.headers.get('vary')).toBe('Origin');
    const evil = await a.fetch(req('/', { headers: { origin: 'https://app.example.com.evil.com' } }));
    expect(evil.headers.get('access-control-allow-origin')).toBeNull();
    const pre = await a.fetch(req('/', { method: 'OPTIONS', headers: { origin: 'https://app.example.com', 'access-control-request-method': 'POST' } }));
    expect(pre.status).toBe(204);
    expect(pre.headers.get('access-control-allow-methods')).toContain('POST');
    expect((await a.fetch(req('/', { method: 'OPTIONS', headers: { origin: 'https://evil.com', 'access-control-request-method': 'POST' } }))).status).toBe(403);
    expect((await a.fetch(req('/'))).headers.get('access-control-allow-origin')).toBeNull();
    expect(() => cors({ origins: ['*'], credentials: true })).toThrow();
    const star = createApp().use(cors({ origins: ['*'] }));
    star.get('/', () => json({}));
    expect((await star.fetch(req('/', { headers: { origin: 'https://x.com' } }))).headers.get('access-control-allow-origin')).toBe('*');
  });
  it('rateLimit: 上限超過で 429 と Retry-After、窓の経過で復帰、キー別、メモリ上限', async () => {
    let t = 0;
    const a = createApp().use(rateLimit({ limit: 2, windowMs: 1000, now: () => t, maxKeys: 3, key: (c) => c.req.headers.get('x-k') ?? 'k' }));
    a.get('/', () => json({}));
    const call = (k = 'k') => a.fetch(req('/', { headers: { 'x-k': k } }));
    expect((await call()).status).toBe(200);
    const second = await call();
    expect(second.headers.get('x-ratelimit-remaining')).toBe('0');
    const limited = await call();
    expect(limited.status).toBe(429);
    expect(limited.headers.get('retry-after')).toBe('1');
    expect((await call('other')).status).toBe(200);
    t = 1001;
    expect((await call()).status).toBe(200);
    for (let i = 0; i < 20; i++) await call(`flood${i}`);
    expect((await call('flood-new')).status).toBe(200); // キー数が上限でも動作し続ける
  });
  it('bodyLimit / bearerAuth / accessLog', async () => {
    const logs: Record<string, unknown>[] = [];
    const a = createApp().use(requestId()).use(accessLog((l) => logs.push(l))).use(bodyLimit(10));
    a.post('/', () => json({}));
    expect((await a.fetch(req('/', { method: 'POST', headers: { 'content-length': '11' }, body: 'x'.repeat(11) }))).status).toBe(413);
    expect((await a.fetch(req('/?token=secret', { method: 'POST', body: 'x' }))).status).toBe(200);
    expect(logs[1]).toMatchObject({ method: 'POST', path: '/', status: 200 });
    expect(JSON.stringify(logs)).not.toContain('secret');
    const b = createApp().use(bearerAuth(async (t) => (t === 'good' ? { id: 'u' } : null)));
    b.get('/', (c) => json(c.state.user));
    expect((await b.fetch(req('/'))).status).toBe(401);
    expect((await b.fetch(req('/'))).headers.get('www-authenticate')).toBe('Bearer');
    expect((await b.fetch(req('/', { headers: { authorization: 'Bearer bad' } }))).status).toBe(401);
    expect((await b.fetch(req('/', { headers: { authorization: 'Basic good' } }))).status).toBe(401);
    expect(await (await b.fetch(req('/', { headers: { authorization: 'Bearer good' } }))).json()).toEqual({ id: 'u' });
  });
});

describe('validateInput', () => {
  const schema = v.object({ email: v.string({ email: true }), name: v.string({ max: 5 }), age: v.number({ int: true, min: 0 }).optional(), role: v.enum(['a', 'b'] as const).default('a'), tags: v.array(v.string(), { max: 2 }).default([]), nested: v.object({ n: v.number() }).optional() });
  it('正常系: 型付きの値・既定値・trim・未定義キーの除去', () => {
    const r = parse(schema, { email: 'a@b.co', name: ' ほげ ', isAdmin: true, __proto__: { x: 1 }, extra: 1 });
    expect(r).toEqual({ ok: true, value: { email: 'a@b.co', name: 'ほげ', role: 'a', tags: [] } });
  });
  it('異常系: 項目別のエラー（パス付き）', () => {
    const r = parse(schema, { email: 'bad', name: '123456', age: 1.5, role: 'z', tags: ['a', 1, 'c'], nested: { n: 'x' } });
    expect(r.ok).toBe(false);
    expect(!r.ok && r.issues.map((i) => i.path).sort()).toEqual(['age', 'email', 'name', 'nested.n', 'role', 'tags']);
    expect(!r.ok && r.issues.some((i) => i.path === 'nested.n')).toBe(true);
    expect(!r.ok && r.issues.some((i) => i.path === 'email')).toBe(true);
    expect(parse(schema, null).ok).toBe(false);
    expect(parse(schema, []).ok).toBe(false);
    expect(parse(schema, 'x').ok).toBe(false);
  });
  it('数値の coerce と NaN/Infinity/空文字、boolean、必須の空文字', () => {
    const n = v.number({ coerce: true });
    expect(parse(n, '12.5')).toEqual({ ok: true, value: 12.5 });
    for (const bad of ['', ' ', 'abc', NaN, Infinity, null, undefined]) expect(parse(n, bad).ok, String(bad)).toBe(false);
    expect(parse(v.number(), '5').ok).toBe(false);
    expect(parse(v.boolean({ coerce: true }), 'false')).toEqual({ ok: true, value: false });
    expect(parse(v.boolean(), 'false').ok).toBe(false);
    expect(parse(v.string(), '   ').ok).toBe(false);
    expect(parse(v.string({ min: 0 }), '').ok).toBe(true);
  });
  it('文字数は Unicode のコードポイントで数える', () => {
    expect(parse(v.string({ max: 2 }), '😀😀').ok).toBe(true);
    expect(parse(v.string({ max: 2 }), '😀😀😀').ok).toBe(false);
  });
  it('parseOrThrow は 422 + issues、queryObject は最初の値', () => {
    try { parseOrThrow(schema, {}); throw new Error('no'); } catch (e) { expect((e as HttpError).status).toBe(422); expect(((e as HttpError).details as unknown[]).length).toBeGreaterThan(0); }
    expect(queryObject(new URL('http://x/?a=1&a=2&b=3'))).toEqual({ a: '1', b: '3' });
  });
  it('マスアサインメント: __proto__ / constructor キーを入力しても汚染されない', () => {
    const body = JSON.parse('{"name":"x","__proto__":{"isAdmin":true},"constructor":{"prototype":{"isAdmin":true}}}');
    const r = parse(v.object({ name: v.string() }), body);
    expect(r).toEqual({ ok: true, value: { name: 'x' } });
    expect(({} as Record<string, unknown>).isAdmin).toBeUndefined();
  });
});

describe('crudResource', () => {
  type Task = Entity & { title: string; done: boolean };
  const create = v.object({ title: v.string({ max: 20 }), done: v.boolean().default(false) });
  const update = v.object({ title: v.string({ max: 20 }).optional(), done: v.boolean().optional() });
  const setup = (authorize?: Parameters<typeof registerCrud<Task, { title: string; done: boolean }, { title?: string; done?: boolean }>>[2]['authorize']) => {
    const app = createApp();
    registerCrud<Task, { title: string; done: boolean }, { title?: string; done?: boolean }>(app, '/tasks', { repo: createMemoryRepository<Task>(), createSchema: create, updateSchema: update, sortable: ['title'], filterable: ['done'], maxLimit: 5, authorize });
    return app;
  };
  const make = async (app: ReturnType<typeof setup>, title: string, done = false) => (await (await app.fetch(jsonReq('/tasks', 'POST', { title, done }))).json()) as Task;
  it('作成 201 + Location、取得、一覧（ページング・並び替え・絞り込み）', async () => {
    const app = setup();
    const t = await app.fetch(jsonReq('/tasks', 'POST', { title: 'b' }));
    expect(t.status).toBe(201);
    const body = (await t.json()) as Task;
    expect(t.headers.get('location')).toBe(`/tasks/${body.id}`);
    expect(body).toMatchObject({ title: 'b', done: false, version: 1 });
    await make(app, 'a', true);
    await make(app, 'c');
    const list = await (await app.fetch(req('/tasks?sort=title&limit=2'))).json();
    expect(list.items.map((x: Task) => x.title)).toEqual(['a', 'b']);
    expect(list.total).toBe(3);
    expect((await (await app.fetch(req('/tasks?sort=-title'))).json()).items[0].title).toBe('c');
    expect((await (await app.fetch(req('/tasks?done=true'))).json()).total).toBe(1);
    expect((await (await app.fetch(req('/tasks?limit=1&offset=2&sort=title'))).json()).items[0].title).toBe('c');
  });
  it('一覧の不正なクエリは 422（limit 超過・sort の許可リスト外・数値以外）', async () => {
    const app = setup();
    for (const q of ['limit=6', 'limit=0', 'limit=abc', 'offset=-1', 'sort=password', 'sort=title;drop']) expect((await app.fetch(req(`/tasks?${q}`))).status, q).toBe(422);
  });
  it('作成時の検証・未定義キー（id/version の偽装）の無視', async () => {
    const app = setup();
    expect((await app.fetch(jsonReq('/tasks', 'POST', { title: '' }))).status).toBe(422);
    expect((await app.fetch(jsonReq('/tasks', 'POST', { title: 'x'.repeat(21) }))).status).toBe(422);
    const t = (await (await app.fetch(jsonReq('/tasks', 'POST', { title: 'ok', id: 'hacked', version: 99 }))).json()) as Task;
    expect(t.id).not.toBe('hacked');
    expect(t.version).toBe(1);
  });
  it('更新: If-Match / 本文 version の楽観ロック。古い version は 409、成功すると +1', async () => {
    const app = setup();
    const t = await make(app, 'x');
    const ok = await app.fetch(jsonReq(`/tasks/${t.id}`, 'PATCH', { title: 'y' }, { 'if-match': '1' }));
    expect(ok.status).toBe(200);
    expect(await ok.json()).toMatchObject({ title: 'y', version: 2 });
    const stale = await app.fetch(jsonReq(`/tasks/${t.id}`, 'PATCH', { title: 'z', version: 1 }));
    expect(stale.status).toBe(409);
    expect((await stale.json()).error.code).toBe('version_conflict');
    expect((await app.fetch(jsonReq(`/tasks/${t.id}`, 'PATCH', { title: 'z' }))).status).toBe(422); // version が無い
    expect((await app.fetch(jsonReq(`/tasks/${t.id}`, 'PATCH', { done: true, version: 2 }))).status).toBe(200);
    expect((await app.fetch(jsonReq('/tasks/none', 'PATCH', { title: 'z', version: 1 }))).status).toBe(404);
  });
  it('同時更新: 同じ version を 2 件同時に送ると片方だけ成功する', async () => {
    const app = setup();
    const t = await make(app, 'x');
    const rs = await Promise.all([1, 2].map((n) => app.fetch(jsonReq(`/tasks/${t.id}`, 'PATCH', { title: `t${n}`, version: 1 }))));
    expect(rs.map((r) => r.status).sort()).toEqual([200, 409]);
  });
  it('削除 204 → 404、存在しない ID は 404', async () => {
    const app = setup();
    const t = await make(app, 'x');
    expect((await app.fetch(req(`/tasks/${t.id}`, { method: 'DELETE' }))).status).toBe(204);
    expect((await app.fetch(req(`/tasks/${t.id}`))).status).toBe(404);
    expect((await app.fetch(req(`/tasks/${t.id}`, { method: 'DELETE' }))).status).toBe(404);
  });
  it('authorize フックが全操作に適用される（拒否時は何も変更されない）', async () => {
    const seen: string[] = [];
    const app = setup(async (c, action) => { seen.push(action); if (c.req.headers.get('x-role') !== 'admin' && action !== 'read' && action !== 'list') throw new HttpError(403, 'forbidden', 'forbidden'); });
    expect((await app.fetch(jsonReq('/tasks', 'POST', { title: 'x' }))).status).toBe(403);
    const t = (await (await app.fetch(jsonReq('/tasks', 'POST', { title: 'x' }, { 'x-role': 'admin' }))).json()) as Task;
    expect((await app.fetch(jsonReq(`/tasks/${t.id}`, 'PATCH', { title: 'y', version: 1 }))).status).toBe(403);
    expect((await app.fetch(req(`/tasks/${t.id}`, { method: 'DELETE' }))).status).toBe(403);
    expect(await (await app.fetch(req(`/tasks/${t.id}`))).json()).toMatchObject({ title: 'x', version: 1 });
    expect(seen).toContain('update');
  });
});

describe('authApi', () => {
  const secret = 'x'.repeat(40);
  const setup = (extra: Partial<Parameters<typeof createAuth>[0]> = {}) => {
    let t = 1_700_000_000_000;
    const clock = { now: () => t, advance: (ms: number) => (t += ms) };
    const auth = createAuth({ users: createMemoryUserStore(), jwtSecret: secret, issuer: 'app', now: clock.now, ...extra });
    const app = createApp();
    auth.register(app);
    app.use(async (c, next) => (c.url.pathname === '/auth/me' || c.url.pathname.startsWith('/admin') ? auth.authenticate()(c, next) : next()));
    app.use(async (c, next) => (c.url.pathname.startsWith('/admin') ? auth.requireRole('admin')(c, next) : next()));
    app.get('/admin/x', () => json({ ok: true }));
    return { app, auth, clock };
  };
  const reg = (app: ReturnType<typeof setup>['app'], email = 'Taro@Example.com', password = 'correct-horse-battery') => app.fetch(jsonReq('/auth/register', 'POST', { email, password }));
  const login = (app: ReturnType<typeof setup>['app'], email: string, password: string) => app.fetch(jsonReq('/auth/login', 'POST', { email, password }));

  it('登録 → ログイン → 本人情報。パスワードハッシュはレスポンスに出ない', async () => {
    const { app } = setup();
    const r = await reg(app);
    expect(r.status).toBe(201);
    const body = JSON.stringify(await r.json());
    expect(body).not.toMatch(/passwordHash|scrypt/);
    const l = await login(app, ' taro@example.COM ', 'correct-horse-battery');
    expect(l.status).toBe(200);
    const { accessToken, expiresIn } = await l.json();
    expect(expiresIn).toBe(900);
    const me = await app.fetch(req('/auth/me', { headers: { authorization: `Bearer ${accessToken}` } }));
    expect(await me.json()).toMatchObject({ user: { email: 'taro@example.com', role: 'member' } });
  });
  it('登録の検証: 短いパスワード・不正なメール・重複(大文字小文字違い)', async () => {
    const { app } = setup();
    expect((await reg(app, 'a@b.co', 'short')).status).toBe(422);
    expect((await reg(app, 'not-an-email', 'long-enough-password')).status).toBe(422);
    expect((await reg(app, 'dup@example.com')).status).toBe(201);
    expect((await reg(app, 'DUP@example.com')).status).toBe(409);
  });
  it('ログイン失敗の応答は「ユーザー不在」と「パスワード違い」で区別できない', async () => {
    const { app } = setup();
    await reg(app);
    const a = await login(app, 'taro@example.com', 'wrong-password-1');
    const b = await login(app, 'nobody@example.com', 'wrong-password-1');
    expect([a.status, b.status]).toEqual([401, 401]);
    expect(await a.json()).toEqual(await b.json());
  });
  it('連続失敗でロックされ、正しいパスワードでも拒否。時間経過で解除', async () => {
    const { app, clock } = setup({ maxFailures: 3, lockMs: 60_000 });
    await reg(app);
    for (let i = 0; i < 3; i++) expect((await login(app, 'taro@example.com', 'bad-password-xx')).status).toBe(401);
    expect((await login(app, 'taro@example.com', 'correct-horse-battery')).status).toBe(429);
    clock.advance(60_001);
    expect((await login(app, 'taro@example.com', 'correct-horse-battery')).status).toBe(200);
  });
  it('トークン: 期限切れ・改ざん・別署名鍵・ユーザー削除後は 401。ロールは毎回 DB から取得', async () => {
    const { app, clock } = setup({ accessTtlSec: 60 });
    await reg(app);
    const { accessToken } = await (await login(app, 'taro@example.com', 'correct-horse-battery')).json();
    const me = (t: string) => app.fetch(req('/auth/me', { headers: { authorization: `Bearer ${t}` } }));
    expect((await me(accessToken)).status).toBe(200);
    expect((await me(accessToken.slice(0, -2) + 'xx')).status).toBe(401);
    expect((await app.fetch(req('/auth/me'))).status).toBe(401);
    expect((await app.fetch(req('/auth/me', { headers: { authorization: 'Bearer ' } }))).status).toBe(401);
    clock.advance(61_000);
    expect((await me(accessToken)).status).toBe(401);
  });
  it('requireRole: member は管理者 API で 403、未認証は 401', async () => {
    const { app } = setup();
    await reg(app);
    const { accessToken } = await (await login(app, 'taro@example.com', 'correct-horse-battery')).json();
    expect((await app.fetch(req('/admin/x'))).status).toBe(401);
    expect((await app.fetch(req('/admin/x', { headers: { authorization: `Bearer ${accessToken}` } }))).status).toBe(403);
  });
  it('alg=none の偽造トークンは拒否', async () => {
    const { app } = setup();
    const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString('base64url');
    const forged = `${b64({ alg: 'none' })}.${b64({ sub: 'x', role: 'admin', exp: 9999999999 })}.`;
    expect((await app.fetch(req('/admin/x', { headers: { authorization: `Bearer ${forged}` } }))).status).toBe(401);
  });
});

describe('nodeServer', () => {
  it('実際に listen して応答し、ボディ上限・Set-Cookie 複数・HEAD・close を扱う', async () => {
    const app = createApp();
    app.get('/hello', () => json({ hi: 1 }, { headers: { 'set-cookie': 'a=1; Path=/' } }));
    app.get('/cookies', () => { const h = new Headers(); h.append('set-cookie', 'a=1'); h.append('set-cookie', 'b=2'); return new Response('ok', { headers: h }); });
    app.post('/echo', async (c) => json(await readJson(c.req)));
    const s = await serve(app, { port: 0, hostname: '127.0.0.1', maxBodyBytes: 100 });
    try {
      const base = `http://127.0.0.1:${s.port}`;
      expect(await (await fetch(`${base}/hello`)).json()).toEqual({ hi: 1 });
      expect((await fetch(`${base}/cookies`)).headers.getSetCookie()).toEqual(['a=1', 'b=2']);
      expect((await fetch(`${base}/hello`, { method: 'HEAD' })).status).toBe(200);
      expect(await (await fetch(`${base}/echo`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: '{"a":"日本語"}' })).json()).toEqual({ a: '日本語' });
      expect((await fetch(`${base}/echo`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ a: 'x'.repeat(500) }) })).status).toBe(413);
      expect((await fetch(`${base}/missing`)).status).toBe(404);
    } finally {
      await s.close();
    }
    await expect(fetch(`http://127.0.0.1:${s.port}/hello`)).rejects.toThrow();
  });
  it('クライアントが切断すると req.signal が中止される（上流処理を止められる）', async () => {
    let aborted = false;
    let resolveSeen!: () => void;
    const seen = new Promise<void>((r) => (resolveSeen = r));
    const app = createApp();
    app.get('/slow', (c) => new Promise<Response>((resolve) => { c.req.signal.addEventListener('abort', () => { aborted = true; resolveSeen(); resolve(new Response(null, { status: 499 })); }); setTimeout(() => resolve(json({ ok: true })), 3000).unref(); }));
    const s = await serve(app, { port: 0, hostname: '127.0.0.1' });
    try {
      const ctrl = new AbortController();
      const p = fetch(`http://127.0.0.1:${s.port}/slow`, { signal: ctrl.signal }).catch(() => undefined);
      await new Promise((r) => setTimeout(r, 50));
      ctrl.abort();
      await p;
      await Promise.race([seen, new Promise((r) => setTimeout(r, 1500))]);
      expect(aborted).toBe(true);
    } finally { await s.close(); }
  });
  it('ハンドラーが例外を投げても 500 を返しサーバーは落ちない', async () => {
    const s = await serve({ fetch: () => { throw new Error('boom'); } }, { port: 0, hostname: '127.0.0.1' });
    try {
      expect((await fetch(`http://127.0.0.1:${s.port}/`)).status).toBe(500);
      expect((await fetch(`http://127.0.0.1:${s.port}/`)).status).toBe(500);
    } finally {
      await s.close();
    }
  });
  it('本文の送信中に失敗した場合は接続を終了する', async () => {
    const body = new TransformStream<Uint8Array, Uint8Array>();
    const writer = body.writable.getWriter();
    const s = await serve({ fetch: () => new Response(body.readable) }, { port: 0, hostname: '127.0.0.1' });
    try {
      const request = fetch(`http://127.0.0.1:${s.port}/`);
      await writer.write(Uint8Array.of(65));
      const response = await request;
      const reader = response.body!.getReader();
      expect(await reader.read()).toEqual({ value: Uint8Array.of(65), done: false });
      await writer.abort(new Error('stream failed'));
      await expect(reader.read()).rejects.toThrow();
    } finally {
      await s.close();
    }
  });
});

describe('staticFiles', () => {
  const base = mkdtempSync(join(tmpdir(), 'static-'));
  const root = join(base, 'public');
  mkdirSync(join(root, 'assets'), { recursive: true });
  writeFileSync(join(root, 'index.html'), '<!doctype html><title>app</title>');
  writeFileSync(join(root, 'assets', 'app-abc123.js'), 'console.log(1)');
  writeFileSync(join(root, 'style.css'), 'body{}');
  writeFileSync(join(base, 'secret.txt'), 'TOP SECRET');
  const app = createApp();
  app.use(serveStatic(root));
  app.get('/healthz', () => json({ ok: true }));
  app.get('/api/x', () => json({ api: true }));
  const get = (p: string, init?: RequestInit) => app.fetch(new Request(`http://localhost${p}`, init));

  it('ファイル配信・Content-Type・キャッシュ制御・Content-Length', async () => {
    const js = await get('/assets/app-abc123.js');
    expect([js.status, js.headers.get('content-type')]).toEqual([200, 'text/javascript; charset=utf-8']);
    expect(js.headers.get('cache-control')).toContain('immutable');
    expect(js.headers.get('content-length')).toBe('14');
    const css = await get('/style.css');
    expect(css.headers.get('cache-control')).toBe('no-cache');
    expect(await (await get('/')).text()).toContain('<title>app</title>');
  });
  it('SPA フォールバック: 画面パスは index.html、拡張子付きの未存在ファイルは 404（HTML を返さない）', async () => {
    expect(await (await get('/customers/42')).text()).toContain('<title>app</title>');
    expect((await get('/assets/missing.js')).status).toBe(404);
    expect((await get('/favicon.ico')).status).toBe(404);
  });
  it('/api と /healthz は配信せず後続のルートへ渡す。POST は対象外', async () => {
    expect(await (await get('/api/x')).json()).toEqual({ api: true });
    expect(await (await get('/healthz')).json()).toEqual({ ok: true });
    expect((await get('/api/missing')).status).toBe(404);
    expect((await get('/', { method: 'POST' })).status).toBe(404); // POST は静的配信の対象外（ルートが無いので 404）
  });
  it('HEAD は本文なし。ディレクトリトラバーサル（%2e%2e・%2f・NUL・不正エンコード）を拒否し、親ディレクトリの内容を返さない', async () => {
    const head = await get('/style.css', { method: 'HEAD' });
    expect([head.status, await head.text()]).toEqual([200, '']);
    for (const p of ['/..%2fsecret.txt', '/%2e%2e%2fsecret.txt', '/assets/..%2f..%2fsecret.txt', '/%2e%2e/secret.txt', '/..%5csecret.txt', '/%00', '/%E0%A4%A']) {
      const r = await get(p);
      expect(await r.text(), p).not.toContain('TOP SECRET');
      expect([400, 404, 200], p).toContain(r.status);
    }
    expect((await get('/..%2fsecret.txt')).status).toBe(404);
    expect((await get('/%E0%A4%A')).status).toBe(400);
    expect((await get('/%00')).status).toBe(400);
  });
  it('spa:false では未存在パスを後続へ渡し、skip を差し替えられる', async () => {
    const a = createApp();
    a.use(serveStatic(root, { spa: false, skip: (p) => p.startsWith('/v1/') }));
    a.get('/v1/ping', () => json({ pong: true }));
    expect((await a.fetch(new Request('http://x/unknown'))).status).toBe(404);
    expect((await a.fetch(new Request('http://x/style.css'))).status).toBe(200);
    expect(await (await a.fetch(new Request('http://x/v1/ping'))).json()).toEqual({ pong: true });
  });
});

import { readJsonOptional } from '../scripts/catalog/scaffold-library/httpApp';
import { createTestClient } from '../scripts/catalog/scaffold-library/apiTestKit';
describe('readJsonOptional（本文が任意の POST）', () => {
  const app = createApp();
  app.post('/run', async (c) => json({ body: (await readJsonOptional(c.req)) ?? null }));
  app.put('/r', () => json({ method: 'put' }));
  it('本文なし・空文字・空白だけ → undefined。本文あり → JSON。Content-Type 無しの本文・壊れた JSON・大きすぎる本文は拒否', async () => {
    const call = (init: RequestInit) => app.fetch(req('/run', { method: 'POST', ...init }));
    expect(await (await call({})).json()).toEqual({ body: null });
    expect(await (await call({ body: '', headers: { 'content-type': 'application/json' } })).json()).toEqual({ body: null });
    expect(await (await call({ body: '  \n', headers: { 'content-type': 'application/json' } })).json()).toEqual({ body: null });
    expect(await (await call({ body: '{"a":1}', headers: { 'content-type': 'application/json' } })).json()).toEqual({ body: { a: 1 } });
    expect((await call({ body: '{"a":1}' })).status).toBe(415);
    expect((await call({ body: '{bad', headers: { 'content-type': 'application/json' } })).status).toBe(400);
    expect((await call({ body: JSON.stringify({ x: 'y'.repeat(2_000_000) }), headers: { 'content-type': 'application/json' } })).status).toBe(413);
  });
  it('apiTestKit.put', async () => { const r = await createTestClient(app).put('/r', {}); expect(r.status).toBe(200); expect(r.body).toEqual({ method: 'put' }); });
});
describe('validateInput: unknown / record', () => {
  it('unknown は深さ・要素数の上限だけ検査して通す', () => {
    expect(parse(v.unknown(), { a: [1, { b: 2 }] })).toMatchObject({ ok: true });
    let deep: unknown = 1; for (let i = 0; i < 30; i++) deep = [deep];
    expect(parse(v.unknown(), deep)).toMatchObject({ ok: false });
    expect(parse(v.unknown({ maxNodes: 5 }), [1, 2, 3, 4, 5, 6])).toMatchObject({ ok: false });
    expect(parse(v.object({ raw: v.unknown() }), { raw: { x: 1 }, extra: 1 })).toMatchObject({ ok: true, value: { raw: { x: 1 } } });
  });
  it('record は値を検証し、危険なキー・多すぎるキーを拒否する', () => {
    const s = v.record(v.number({ int: true }), { max: 3 });
    expect(parse(s, { a: 1, b: 2 })).toMatchObject({ ok: true, value: { a: 1, b: 2 } });
    expect(parse(s, { a: 1.5 })).toMatchObject({ ok: false });
    expect(parse(s, { a: 1, b: 2, c: 3, d: 4 })).toMatchObject({ ok: false });
    expect(parse(s, JSON.parse('{"__proto__": 1}'))).toMatchObject({ ok: false });
    expect(parse(s, [1])).toMatchObject({ ok: false });
    const out = (parse(s, { a: 1 }) as { value: Record<string, number> }).value;
    expect(Object.getPrototypeOf(out)).toBeNull();
  });
});
