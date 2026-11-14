import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { createApp, hashPassword, schemaSql, SpecError, verifyPassword, type AppOptions, type AppSpec, type OutboxMessage } from './appRuntime';
import { checkFile, contentDisposition, safeFilename } from './appFiles';
import { availableTransitions, placeholders, renderTemplate } from './appWorkflow';
import { can, normalizeSpec, validateField, validateRecord } from './appSpec';

const SECRET = 'x'.repeat(40);
const spec: AppSpec = {
  name: '在庫管理',
  entities: [
    { name: 'supplier', label: '仕入先', fields: [{ name: 'name', label: '仕入先名', type: 'text', required: true, unique: true }, { name: 'active', label: '取引中', type: 'bool' }] },
    {
      name: 'item',
      label: '商品',
      fields: [
        { name: 'sku', type: 'text', required: true, unique: true },
        { name: 'name', type: 'text', required: true },
        { name: 'supplier_id', type: 'ref', ref: 'supplier' },
        { name: 'status', type: 'enum', options: ['販売中', '販売停止'], default: '販売中' },
        { name: 'stock', type: 'int', min: 0, default: 0 },
        { name: 'price', type: 'number', min: 0 },
        { name: 'arrival', type: 'date' },
        { name: 'memo', type: 'longtext' },
      ],
    },
  ],
  roles: [
    { name: 'admin', can: '*' },
    { name: 'viewer', can: { '*': ['read'] } },
    { name: 'clerk', can: { item: ['read', 'update'], supplier: ['read'] } },
  ],
};

function setup(s: AppSpec = spec, db = new DatabaseSync(':memory:')) {
  const app = createApp({ spec: s, db, secret: SECRET, adminPassword: 'admin-password-1' });
  return { app, db };
}
function client(app: { handle: (r: Request) => Promise<Response> }, origin?: string) {
  let sid = '';
  let csrf = '';
  const c = {
    get csrf() { return csrf; },
    get sid() { return sid; },
    async raw(method: string, path: string, init: { json?: unknown; form?: Record<string, string>; multipart?: FormData; headers?: Record<string, string>; csrf?: boolean } = {}) {
      const headers: Record<string, string> = { host: 'app.test', ...(origin ? { origin } : {}), ...(sid ? { cookie: `sid=${sid}` } : {}), ...(method !== 'GET' && init.csrf !== false && csrf ? { 'x-csrf-token': csrf } : {}), ...init.headers };
      let body: string | FormData | undefined;
      if (init.multipart) body = init.multipart;
      if (init.json !== undefined) { headers['content-type'] = 'application/json'; body = JSON.stringify(init.json); }
      if (init.form) { headers['content-type'] = 'application/x-www-form-urlencoded'; body = new URLSearchParams({ ...(init.csrf === false ? {} : { _csrf: csrf }), ...init.form }).toString(); }
      const res = await app.handle(new Request(`http://app.test${path}`, { method, headers, body }));
      const set = res.headers.get('set-cookie');
      if (set?.startsWith('sid=')) sid = set.slice(4).split(';')[0]!;
      return res;
    },
    async api(method: string, path: string, json?: unknown, csrfOn = true) {
      const res = await c.raw(method, path, { json, csrf: csrfOn });
      const text = await res.text();
      return { status: res.status, body: text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text, res };
    },
    async login(username = 'admin', password = 'admin-password-1') {
      const r = await c.api('POST', '/api/login', { username, password }, false);
      if (r.status === 200) csrf = r.body.csrf;
      return r;
    },
  };
  return c;
}
const as = async (app: ReturnType<typeof setup>['app'], user: string, role: string, email?: string) => {
  try { app.addUser(user, 'password-12345', role, email); } catch (e) { if (!/UNIQUE/.test(String(e))) throw e; }
  const c = client(app);
  await c.login(user, 'password-12345');
  return c;
};

describe('仕様の検査（appSpec）', () => {
  it('不正な仕様は SpecError', () => {
    const bad = (s: Partial<AppSpec> & { entities: unknown }) => expect(() => normalizeSpec(s as AppSpec)).toThrow(SpecError);
    bad({ name: '', entities: [{ name: 'a', fields: [{ name: 'x', type: 'text' }] }] });
    bad({ name: 'a', entities: [] });
    bad({ name: 'a', entities: [{ name: 'A b', fields: [{ name: 'x', type: 'text' }] }] }); // SQL 識別子にできない名前
    bad({ name: 'a', entities: [{ name: 'x;drop', fields: [{ name: 'x', type: 'text' }] }] });
    bad({ name: 'a', entities: [{ name: 'users', fields: [{ name: 'x', type: 'text' }] }] }); // 予約語
    bad({ name: 'a', entities: [{ name: 'a', fields: [{ name: 'id', type: 'text' }] }] }); // 予約項目
    bad({ name: 'a', entities: [{ name: 'a', fields: [{ name: 'x', type: 'text' }, { name: 'x', type: 'text' }] }] });
    bad({ name: 'a', entities: [{ name: 'a', fields: [{ name: 'x', type: 'enum' }] }] });
    bad({ name: 'a', entities: [{ name: 'a', fields: [{ name: 'x', type: 'ref', ref: 'nope' }] }] });
    bad({ name: 'a', entities: [{ name: 'a', fields: [{ name: 'x', type: 'int', min: 5, max: 1 }] }] });
    bad({ name: 'a', entities: [{ name: 'a', fields: [{ name: 'x', type: 'int', default: 'abc' }] }] });
    bad({ name: 'a', entities: [{ name: 'a', fields: [{ name: 'x', type: 'text' }] }], roles: [{ name: 'viewer', can: '*' }] }); // admin がない
    bad({ name: 'a', entities: [{ name: 'a', fields: [{ name: 'x', type: 'text' }] }], roles: [{ name: 'admin', can: { zzz: ['read'] } }] });
    bad({ name: 'a', entities: [{ name: 'a', fields: [{ name: 'x', type: 'text' }] }], roles: [{ name: 'admin', can: { a: ['drop' as never] } }] });
  });
  it('権限: 明示した操作だけ許可。未知の役割は拒否', () => {
    const n = normalizeSpec(spec);
    expect(can(n, 'admin', 'item', 'delete')).toBe(true);
    expect(can(n, 'viewer', 'item', 'read')).toBe(true);
    expect(can(n, 'viewer', 'item', 'update')).toBe(false);
    expect(can(n, 'clerk', 'item', 'update')).toBe(true);
    expect(can(n, 'clerk', 'item', 'create')).toBe(false);
    expect(can(n, 'clerk', 'supplier', 'update')).toBe(false);
    expect(can(n, 'nobody', 'item', 'read')).toBe(false);
  });
  it('値の検査: 型・範囲・桁・日付・enum・メール・制御文字', () => {
    const f = (type: string, extra = {}) => ({ name: 'x', type, ...extra }) as never;
    expect(validateField(f('int'), '12')).toEqual({ value: 12 });
    expect(validateField(f('int'), '1.5').error).toBeDefined();
    expect(validateField(f('int'), 1.5).error).toBeDefined();
    expect(validateField(f('int', { min: 0 }), -1).error).toBeDefined();
    expect(validateField(f('int'), 'abc').error).toBeDefined();
    expect(validateField(f('number'), '1.25')).toEqual({ value: 1.25 });
    expect(validateField(f('number'), 'NaN').error).toBeDefined();
    expect(validateField(f('number'), Infinity).error).toBeDefined();
    expect(validateField(f('date'), '2026-02-30').error).toBeDefined();
    expect(validateField(f('date'), '2026-02-28')).toEqual({ value: '2026-02-28' });
    expect(validateField(f('email'), 'a@b').error).toBeDefined();
    expect(validateField(f('email'), 'a@example.com')).toEqual({ value: 'a@example.com' });
    expect(validateField(f('enum', { options: ['a'] }), 'b').error).toBeDefined();
    expect(validateField(f('text'), '  x  ')).toEqual({ value: 'x' });
    expect(validateField(f('text'), 'a\u0000b').error).toBeDefined();
    expect(validateField(f('text', { maxLength: 3 }), 'あいうえ').error).toBeDefined();
    expect(validateField(f('text'), 123).error).toBeDefined();
    expect(validateField(f('bool'), 'on')).toEqual({ value: 1 });
    expect(validateField(f('bool'), 'maybe').error).toBeDefined();
    expect(validateField(f('ref'), '0').error).toBeDefined();
    expect(validateField(f('ref'), '5')).toEqual({ value: 5 });
  });
  it('レコードの検査: 未知の項目・required・default・update の部分指定', () => {
    const item = normalizeSpec(spec).entities[1]!;
    const created = validateRecord(item, { sku: 'A1', name: '商品', bogus: 1, __proto__x: 1 }, 'create');
    expect(created.errors.bogus).toBeDefined();
    expect(validateRecord(item, { sku: 'A1', name: '商品' }, 'create')).toEqual({ values: { sku: 'A1', name: '商品', supplier_id: null, status: '販売中', stock: 0, price: null, arrival: null, memo: null }, errors: {} });
    expect(validateRecord(item, {}, 'create').errors).toMatchObject({ sku: '必須です', name: '必須です' });
    expect(validateRecord(item, { stock: '5' }, 'update').values).toEqual({ stock: 5 });
    expect(validateRecord(item, { name: '' }, 'update').errors.name).toBe('必須です');
  });
  it('schemaSql は識別子を検査済みのテーブル定義を返す', () => {
    expect(schemaSql(spec)).toContain('supplier_id INTEGER REFERENCES t_supplier(id) ON DELETE RESTRICT');
  });
});

describe('パスワードと起動', () => {
  it('scrypt: 同じ入力でもハッシュが違い、検証できる。壊れた形式は false', () => {
    const a = hashPassword('secret-password');
    expect(a).not.toBe(hashPassword('secret-password'));
    expect(verifyPassword('secret-password', a)).toBe(true);
    expect(verifyPassword('wrong', a)).toBe(false);
    expect(verifyPassword('x', 'plain')).toBe(false);
  });
  it('secret が短い・初期 admin のパスワードがない・短いパスワードは起動できない', () => {
    expect(() => createApp({ spec, db: new DatabaseSync(':memory:'), secret: 'short', adminPassword: 'admin-password-1' })).toThrow(/secret/);
    expect(() => createApp({ spec, db: new DatabaseSync(':memory:'), secret: SECRET })).toThrow(/adminPassword/);
    expect(() => createApp({ spec, db: new DatabaseSync(':memory:'), secret: SECRET, adminPassword: 'short' })).toThrow(/10/);
  });
  it('既存のデータベースで再起動しても管理者は増えない・追加された項目は ADD COLUMN される', async () => {
    const db = new DatabaseSync(':memory:');
    setup(spec, db);
    const added: AppSpec = { ...spec, entities: [spec.entities[0]!, { ...spec.entities[1]!, fields: [...spec.entities[1]!.fields, { name: 'color', type: 'text' }] }] };
    const { app } = setup(added, db);
    expect((db.prepare('SELECT COUNT(*) AS n FROM users').get() as { n: number }).n).toBe(1);
    const c = client(app);
    await c.login();
    const r = await c.api('POST', '/api/item', { sku: 'A', name: 'n', color: '赤' });
    expect(r.status).toBe(201);
    expect(r.body.color).toBe('赤');
  });
});

describe('認証', () => {
  it('未ログインの API は 401・画面は /login へ', async () => {
    const { app } = setup();
    const c = client(app);
    expect((await c.api('GET', '/api/item')).status).toBe(401);
    const page = await c.raw('GET', '/app/item');
    expect(page.status).toBe(303);
    expect(page.headers.get('location')).toBe('/login');
    expect((await c.raw('GET', '/login')).status).toBe(200);
  });
  it('ログイン: Cookie は HttpOnly・SameSite=Strict、DB にはトークンそのものを保存しない', async () => {
    const { app, db } = setup();
    const c = client(app);
    const r = await c.login();
    expect(r.status).toBe(200);
    const cookie = r.res.headers.get('set-cookie')!;
    expect(cookie).toMatch(/HttpOnly/);
    expect(cookie).toMatch(/SameSite=Strict/);
    expect(cookie).not.toMatch(/Secure/);
    const stored = (db.prepare('SELECT token_hash FROM sessions').all() as { token_hash: string }[]).map((x) => x.token_hash);
    expect(stored).not.toContain(c.sid);
    expect((await c.api('GET', '/api/me')).body.user).toEqual({ id: 1, username: 'admin', role: 'admin' });
  });
  it('authenticate / can: 独自の処理でも同じセッションと権限で判定できる', async () => {
    const { app } = setup();
    const c = client(app);
    expect(app.authenticate(new Request('http://app.test/x'))).toBeNull();
    await c.login();
    const u = app.authenticate(new Request('http://app.test/x', { headers: { cookie: `sid=${c.sid}` } }));
    expect(u).toMatchObject({ username: 'admin', role: 'admin' });
    expect(u!.csrf).toBe(c.csrf);
    expect(app.can('viewer', 'item', 'read')).toBe(true);
    expect(app.can('viewer', 'item', 'delete')).toBe(false);
  });
  it('secureCookie を指定すると Secure が付く', async () => {
    const app = createApp({ spec, db: new DatabaseSync(':memory:'), secret: SECRET, adminPassword: 'admin-password-1', secureCookie: true });
    expect((await client(app).login()).res.headers.get('set-cookie')).toMatch(/Secure/);
  });
  it('誤ったパスワードは 401、存在しないユーザーも同じ応答。5 回失敗で正しくてもロック', async () => {
    const { app } = setup();
    const c = client(app);
    const a = await c.login('admin', 'wrong-password');
    const b = await c.login('ghost', 'wrong-password');
    expect(a.status).toBe(401);
    expect(a.body).toEqual(b.body);
    for (let i = 0; i < 4; i++) await c.login('admin', 'wrong-password');
    expect((await c.login('admin', 'admin-password-1')).status).toBe(429);
  });
  it('ログアウトでセッションが無効になる。CSRF トークンがなければ無効にならない', async () => {
    const { app } = setup();
    const c = client(app);
    await c.login();
    await c.api('POST', '/api/logout', {}, false);
    expect((await c.api('GET', '/api/me')).status).toBe(200);
    expect((await c.api('POST', '/api/logout', {})).status).toBe(200);
    expect((await c.api('GET', '/api/me')).status).toBe(401);
  });
  it('形式が不正・期限切れ・無効化されたユーザーのセッションは使えない', async () => {
    const { app, db } = setup();
    const c = client(app);
    await c.login();
    expect((await app.handle(new Request('http://app.test/api/me', { headers: { cookie: "sid=' OR 1=1 --" } }))).status).toBe(401);
    db.exec('UPDATE sessions SET expires_at = 1');
    expect((await c.api('GET', '/api/me')).status).toBe(401);
    await c.login();
    db.exec("UPDATE users SET active = 0 WHERE username = 'admin'");
    expect((await c.api('GET', '/api/me')).status).toBe(401);
  });
});

describe('JSON API: CRUD', () => {
  it('作成・取得・一覧・更新・削除と、bool の入出力', async () => {
    const { app } = setup();
    const c = client(app);
    await c.login();
    const sup = await c.api('POST', '/api/supplier', { name: '山田商事', active: true });
    expect(sup.status).toBe(201);
    expect(sup.body).toMatchObject({ id: 1, name: '山田商事', active: true, revision: 1, created_by: 'admin' });
    const item = await c.api('POST', '/api/item', { sku: 'A-1', name: 'りんご', supplier_id: 1, stock: '10', price: 120.5 });
    expect(item.status).toBe(201);
    expect(item.body).toMatchObject({ stock: 10, status: '販売中', price: 120.5, supplier_id: 1 });
    expect((await c.api('GET', '/api/item/1')).body.name).toBe('りんご');
    const upd = await c.api('PUT', '/api/item/1', { revision: 1, stock: 7 });
    expect(upd.status).toBe(200);
    expect(upd.body).toMatchObject({ stock: 7, revision: 2, name: 'りんご' });
    expect((await c.api('DELETE', '/api/item/1?revision=2')).status).toBe(200);
    expect((await c.api('GET', '/api/item/1')).status).toBe(404);
  });
  it('入力エラーは 422（項目ごとの理由）、重複は 409、JSON 不正・大きすぎる本文は 400', async () => {
    const { app } = setup();
    const c = client(app);
    await c.login();
    const r = await c.api('POST', '/api/item', { sku: '', stock: -1, arrival: '2026-13-01', extra: 1 });
    expect(r.status).toBe(422);
    expect(Object.keys(r.body.error.fields).sort()).toEqual(['arrival', 'extra', 'name', 'sku', 'stock']);
    await c.api('POST', '/api/item', { sku: 'A', name: 'x' });
    const dup = await c.api('POST', '/api/item', { sku: 'A', name: 'y' });
    expect(dup.status).toBe(409);
    expect(dup.body.error.fields.sku).toBeDefined();
    const empty = await c.raw('POST', '/api/item', { headers: { 'content-type': 'application/json' } });
    expect(empty.status).toBe(422); // 本文なしは空のオブジェクト扱い（必須の項目が足りない）
    const broken = await app.handle(new Request('http://app.test/api/item', { method: 'POST', headers: { 'content-type': 'application/json', cookie: `sid=${c.sid}`, 'x-csrf-token': c.csrf }, body: '{' }));
    expect(broken.status).toBe(400);
    const big = await app.handle(new Request('http://app.test/api/item', { method: 'POST', headers: { 'content-type': 'application/json', cookie: `sid=${c.sid}`, 'x-csrf-token': c.csrf }, body: JSON.stringify({ sku: 'x'.repeat(1_100_000) }) }));
    expect(big.status).toBe(400);
    expect((await c.api('POST', '/api/item', [1, 2])).status).toBe(400);
  });
  it('楽観ロック: 古い revision の更新・削除は 409、revision なしは 422', async () => {
    const { app } = setup();
    const c = client(app);
    await c.login();
    await c.api('POST', '/api/item', { sku: 'A', name: 'x' });
    expect((await c.api('PUT', '/api/item/1', { revision: 1, name: 'y' })).status).toBe(200);
    const stale = await c.api('PUT', '/api/item/1', { revision: 1, name: 'z' });
    expect(stale.status).toBe(409);
    expect(stale.body.error.code).toBe('stale');
    expect((await c.api('PUT', '/api/item/1', { name: 'z' })).status).toBe(422);
    expect((await c.api('DELETE', '/api/item/1?revision=1')).status).toBe(409);
    expect((await c.api('GET', '/api/item/1')).body.name).toBe('y');
  });
  it('参照: 存在しない参照先・参照されているデータの削除は 409', async () => {
    const { app } = setup();
    const c = client(app);
    await c.login();
    expect((await c.api('POST', '/api/item', { sku: 'A', name: 'x', supplier_id: 99 })).status).toBe(409);
    await c.api('POST', '/api/supplier', { name: 's' });
    await c.api('POST', '/api/item', { sku: 'A', name: 'x', supplier_id: 1 });
    expect((await c.api('DELETE', '/api/supplier/1')).status).toBe(409);
  });
  it('一覧: 検索・並び替え・ページ送り・絞り込み。LIKE の記号は文字として扱い、sort は許可した列だけ', async () => {
    const { app } = setup();
    const c = client(app);
    await c.login();
    for (let i = 1; i <= 25; i++) await c.api('POST', '/api/item', { sku: `S${String(i).padStart(2, '0')}`, name: i === 5 ? '100%お得' : `品${i}`, stock: i, status: i % 2 ? '販売中' : '販売停止' });
    const p1 = (await c.api('GET', '/api/item?limit=10&sort=stock&order=desc')).body;
    expect(p1).toMatchObject({ total: 25, page: 1, limit: 10 });
    expect(p1.items.map((x: { stock: number }) => x.stock)).toEqual([25, 24, 23, 22, 21, 20, 19, 18, 17, 16]);
    expect((await c.api('GET', '/api/item?limit=10&page=3')).body.items).toHaveLength(5);
    expect((await c.api('GET', '/api/item?q=100%25')).body.total).toBe(1);
    expect((await c.api('GET', '/api/item?q=%25')).body.total).toBe(1); // % は「すべて」ではなく文字
    expect((await c.api('GET', '/api/item?f.status=販売停止')).body.total).toBe(12);
    expect((await c.api('GET', '/api/item?sort=id;DROP TABLE t_item')).status).toBe(200);
    expect((await c.api('GET', '/api/item?limit=100000')).body.limit).toBe(100);
    expect((await c.api('GET', "/api/item?q=' OR 1=1 --")).body.total).toBe(0);
    expect((await c.api('GET', '/api/item')).body.total).toBe(25);
  });
  it('存在しないデータ・ID・メソッドは 404 / 405', async () => {
    const { app } = setup();
    const c = client(app);
    await c.login();
    expect((await c.api('GET', '/api/nothing')).status).toBe(404);
    expect((await c.api('GET', '/api/item/abc')).status).toBe(404);
    expect((await c.api('GET', '/api/item/1/2/3')).status).toBe(404);
    expect((await c.api('PATCH', '/api/item/1', {})).status).toBe(405);
  });
});

describe('権限と CSRF', () => {
  it('viewer は読むだけ、clerk は商品の更新だけ。403 のとき DB は変わらない', async () => {
    const { app } = setup();
    const admin = client(app);
    await admin.login();
    await admin.api('POST', '/api/item', { sku: 'A', name: 'x' });
    const viewer = await as(app, 'viewer1', 'viewer');
    expect((await viewer.api('GET', '/api/item')).status).toBe(200);
    expect((await viewer.api('POST', '/api/item', { sku: 'B', name: 'y' })).status).toBe(403);
    expect((await viewer.api('PUT', '/api/item/1', { revision: 1, name: 'z' })).status).toBe(403);
    expect((await viewer.api('DELETE', '/api/item/1')).status).toBe(403);
    const clerk = await as(app, 'clerk1', 'clerk');
    expect((await clerk.api('PUT', '/api/item/1', { revision: 1, name: 'z' })).status).toBe(200);
    expect((await clerk.api('POST', '/api/item', { sku: 'B', name: 'y' })).status).toBe(403);
    expect((await clerk.api('PUT', '/api/supplier/1', { revision: 1, name: 'q' })).status).toBe(403);
    expect((await admin.api('GET', '/api/item')).body.total).toBe(1);
    const meta = (await clerk.api('GET', '/api/meta')).body;
    expect(meta.entities.find((e: { name: string }) => e.name === 'item').can).toEqual(['read', 'update']);
    expect(meta.entities.find((e: { name: string }) => e.name === 'supplier').can).toEqual(['read']);
  });
  it('CSRF: トークンなし・誤り・他サイトの Origin は 403。同じ Origin は通る', async () => {
    const { app } = setup();
    const c = client(app);
    await c.login();
    expect((await c.api('POST', '/api/item', { sku: 'A', name: 'x' }, false)).status).toBe(403);
    expect((await c.raw('POST', '/api/item', { json: { sku: 'A', name: 'x' }, headers: { 'x-csrf-token': 'wrong' } })).status).toBe(403);
    expect((await c.raw('POST', '/api/item', { json: { sku: 'A', name: 'x' }, headers: { 'x-csrf-token': 'é'.repeat(32) } })).status).toBe(403); // 長さが違っても 500 にならない
    expect((await c.raw('POST', '/api/item', { json: { sku: 'A', name: 'x' }, headers: { origin: 'https://evil.example.com' } })).status).toBe(403);
    expect((await c.raw('POST', '/api/item', { json: { sku: 'A', name: 'x' }, headers: { origin: 'http://app.test' } })).status).toBe(201);
    expect((await app.handle(new Request('http://app.test/login', { method: 'POST', headers: { origin: 'https://evil.example.com', 'content-type': 'application/x-www-form-urlencoded', host: 'app.test' }, body: 'username=admin&password=admin-password-1' }))).status).toBe(403);
  });
  it('セキュリティヘッダーがすべての応答に付く', async () => {
    const { app } = setup();
    const res = await client(app).raw('GET', '/login');
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('cache-control')).toBe('no-store');
    expect((await client(app).raw('GET', '/assets/app.css')).headers.get('content-type')).toContain('text/css');
    expect((await client(app).raw('GET', '/healthz')).status).toBe(200);
  });
});

describe('管理画面（HTML）', () => {
  it('作成フォームの送信 → 一覧に表示。bool のチェックなしは false、更新後は一覧へ戻る', async () => {
    const { app } = setup();
    const c = client(app);
    await c.raw('POST', '/login', { form: { username: 'admin', password: 'admin-password-1' }, csrf: false });
    const home = await (await c.raw('GET', '/app')).text();
    expect(home).toContain('<h1>ホーム</h1>');
    const csrf = /name="_csrf" value="([0-9a-f]+)"/.exec(home)![1]!;
    const post = (path: string, form: Record<string, string>) => app.handle(new Request(`http://app.test${path}`, { method: 'POST', headers: { host: 'app.test', cookie: `sid=${c.sid}`, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: csrf, ...form }).toString() }));
    const r = await post('/app/supplier', { name: '山田商事', active: 'true' });
    expect(r.status).toBe(303);
    expect(r.headers.get('location')).toBe('/app/supplier');
    await post('/app/supplier/1', { revision: '1', name: '山田商事' }); // active のチェックを外した
    expect(((await (await c.raw('GET', '/app/supplier')).text()).match(/<td>いいえ<\/td>/g) ?? []).length).toBe(1);
    const bad = await post('/app/item', { sku: '', name: '' });
    expect(bad.status).toBe(422);
    const html = await bad.text();
    expect(html).toContain('role="alert">必須です');
    expect(html).toContain('aria-invalid="true"');
    expect((await post('/app/item/1/delete', { revision: '1' })).status).toBe(404);
  });
  it('XSS: 保存した文字は画面でエスケープされる（一覧・フォーム・参照の表示名）', async () => {
    const { app } = setup();
    const c = client(app);
    await c.login();
    const evil = '<script>alert(1)</script><img src=x onerror=alert(2)>"\'';
    await c.api('POST', '/api/supplier', { name: evil });
    await c.api('POST', '/api/item', { sku: 'A', name: evil, supplier_id: 1, memo: evil });
    for (const path of ['/app/item', '/app/supplier', '/app/item/1', '/app/item/new', '/app']) {
      const html = await (await c.raw('GET', path)).text();
      expect(html, path).not.toContain('<script>alert');
      expect(html, path).not.toContain('<img src=x');
    }
    expect(await (await c.raw('GET', '/app/item')).text()).toContain('&lt;script&gt;');
  });
  it('どの画面にも style 属性・インラインのスクリプトがない（CSP の style-src \'self\' に違反しない）', async () => {
    const { app } = setup();
    const c = client(app);
    await c.login();
    await c.api('POST', '/api/supplier', { name: 's' });
    await c.api('POST', '/api/item', { sku: 'A', name: 'x', supplier_id: 1 });
    for (const path of ['/login', '/app', '/app/item', '/app/item/new', '/app/item/1', '/app/supplier']) {
      const html = await (await c.raw('GET', path)).text();
      expect(html, path).not.toMatch(/\sstyle=|<style|<script|\son\w+=/i);
    }
  });
  it('権限のない画面は 403・存在しない画面は 404、閲覧者には作成ボタンがない', async () => {
    const { app } = setup();
    const admin = client(app);
    await admin.login();
    await admin.api('POST', '/api/item', { sku: 'A', name: 'x' });
    const v = await as(app, 'viewer1', 'viewer');
    expect((await v.raw('GET', '/app/item/new')).status).toBe(403);
    const list = await (await v.raw('GET', '/app/item')).text();
    expect(list).not.toContain('新規作成');
    expect(list).toContain('CSV');
    const detail = await (await v.raw('GET', '/app/item/1')).text();
    expect(detail).toContain('disabled');
    expect(detail).not.toContain('>保存<');
    expect((await v.raw('GET', '/app/zzz')).status).toBe(404);
    expect((await v.raw('GET', '/app/item/999')).status).toBe(404);
    expect((await v.raw('GET', '/nowhere')).status).toBe(404);
  });
  it('古い画面からの更新は、最新の revision で再表示される', async () => {
    const { app } = setup();
    const c = client(app);
    await c.login();
    await c.api('POST', '/api/item', { sku: 'A', name: 'x' });
    await c.api('PUT', '/api/item/1', { revision: 1, name: 'y' });
    const html = await (await c.raw('GET', '/app/item/1')).text();
    const csrf = /name="_csrf" value="([0-9a-f]+)"/.exec(html)![1]!;
    const res = await app.handle(new Request('http://app.test/app/item/1', { method: 'POST', headers: { cookie: `sid=${c.sid}`, host: 'app.test', 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: csrf, revision: '1', sku: 'A', name: 'z' }).toString() }));
    expect(res.status).toBe(409);
    expect(await res.text()).toContain('別の人が先に更新しました');
  });
});

describe('CSV 出力と監査ログ', () => {
  it('CSV: BOM つき・引用符と改行の扱い・数式の無効化・権限・監査', async () => {
    const { app, db } = setup();
    const c = client(app);
    await c.login();
    await c.api('POST', '/api/item', { sku: 'A', name: '=HYPERLINK("http://evil")', memo: 'a,"b"\nc' });
    await c.api('POST', '/api/item', { sku: 'B', name: '+1+1', stock: 3 });
    const res = await c.raw('GET', '/api/item/export.csv');
    expect(res.headers.get('content-disposition')).toContain('item.csv');
    expect([...new Uint8Array(await res.clone().arrayBuffer()).slice(0, 3)]).toEqual([0xef, 0xbb, 0xbf]); // Excel で文字化けしないための BOM
    const csv = `\uFEFF${await res.text()}`;
    expect(csv).toContain(`"'=HYPERLINK(""http://evil"")"`);
    expect(csv).toContain(`'+1+1`);
    expect(csv).toContain('"a,""b""\nc"');
    expect(csv.split('\r\n')[0]).toBe('﻿id,sku,name,supplier_id,status,stock,price,arrival,memo,revision,created_at,updated_at');
    expect((db.prepare("SELECT COUNT(*) AS n FROM audit WHERE action = 'export'").get() as { n: number }).n).toBe(1);
    const nobody = await as(app, 'clerk2', 'clerk');
    expect((await nobody.raw('GET', '/api/supplier/export.csv')).status).toBe(200);
  });
  it('作成・更新・削除・ログイン・ログアウトが誰が・何をしたかとともに残る', async () => {
    const { app, db } = setup();
    const c = client(app);
    await c.login();
    await c.api('POST', '/api/item', { sku: 'A', name: 'x' });
    await c.api('PUT', '/api/item/1', { revision: 1, name: 'y' });
    await c.api('DELETE', '/api/item/1?revision=2');
    await c.api('POST', '/api/logout', {});
    const rows = db.prepare('SELECT username, action, entity, record_id, detail FROM audit ORDER BY id').all() as Record<string, unknown>[];
    expect(rows.map((r) => `${r.action}:${r.entity ?? '-'}`)).toEqual(['login:-', 'create:item', 'update:item', 'delete:item', 'logout:-']);
    expect(rows.every((r) => r.username === 'admin')).toBe(true);
    expect(JSON.parse(String(rows[2]!.detail))).toEqual({ name: 'y' });
    expect(JSON.parse(String(rows[3]!.detail)).name).toBe('y'); // 削除したデータの中身が残る
  });
});

describe('内部エラー', () => {
  it('想定外のエラーは詳細を返さず 500', async () => {
    const { app, db } = setup();
    const c = client(app);
    await c.login();
    db.exec('DROP TABLE t_item');
    const quiet = console.error;
    console.error = () => {};
    try {
      const r = await c.api('GET', '/api/item');
      expect(r.status).toBe(500);
      expect(JSON.stringify(r.body)).not.toMatch(/t_item|SQLITE|no such table/i);
    } finally {
      console.error = quiet;
    }
  });
});


// ======== 承認フロー・通知・添付ファイル ========
const spec2: AppSpec = {
  name: '購入申請',
  entities: [
    {
      name: 'purchase',
      label: '購入申請',
      fields: [
        { name: 'title', label: '件名', type: 'text', required: true },
        { name: 'amount', label: '金額', type: 'int', min: 0, required: true },
        { name: 'status', label: '状態', type: 'enum', options: ['下書き', '申請中', '承認済', '却下'] },
      ],
      attachments: { maxBytes: 2000, maxFiles: 2, extensions: ['pdf', 'png', 'txt'] },
      workflow: {
        field: 'status',
        initial: '下書き',
        locked: ['承認済'],
        transitions: [
          { name: 'submit', label: '申請する', from: ['下書き'], to: '申請中', roles: ['editor', 'director'] },
          { name: 'approve', label: '承認する', from: ['申請中'], to: '承認済', roles: ['manager', 'director'], approvals: 2, notSelf: true, comment: 'optional' },
          { name: 'reject', label: '却下する', from: ['申請中'], to: '却下', roles: ['manager'], comment: 'required' },
          { name: 'reopen', label: '下書きに戻す', from: ['却下'], to: '下書き', roles: ['editor', 'director'], comment: 'none' },
        ],
      },
      notify: [
        { on: 'create', to: ['admin'], message: '新規: {{title}}（{{amount}} 円）' },
        { on: 'transition:submit', to: ['manager'], message: '{{actor}} が「{{title}}」を申請しました（ID {{id}}）' },
        { on: 'transition:approve', to: ['creator'], message: '「{{title}}」が{{state}}になりました' },
        { on: 'transition:reject', to: ['creator', 'admin'], message: '「{{title}}」は{{state}}: {{comment}}' },
      ],
    },
    { name: 'note', label: 'メモ', fields: [{ name: 'body', type: 'text' }] },
  ],
  roles: [
    { name: 'admin', can: '*' },
    { name: 'editor', can: { purchase: ['read', 'create', 'update'], note: ['read'] } },
    { name: 'director', can: { purchase: ['read', 'create'] } },
    { name: 'manager', can: { purchase: ['read'] } },
    { name: 'guest', can: {} },
  ],
};
function setup2(extra: Partial<AppOptions> = {}, db = new DatabaseSync(':memory:')) {
  const app = createApp({ spec: spec2, db, secret: SECRET, adminPassword: 'admin-password-1', ...extra });
  return { app, db };
}
const PNG = [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4];
const file = (name: string, bytes: number[] | string, key = 'file') => {
  const fd = new FormData();
  fd.set(key, new File([typeof bytes === 'string' ? bytes : new Uint8Array(bytes)], name));
  return fd;
};
const upload = (c: ReturnType<typeof client>, id: number, name: string, bytes: number[] | string) => c.raw('POST', `/api/purchase/${id}/files`, { multipart: file(name, bytes) });
const mkPurchase = async (c: ReturnType<typeof client>, title = '備品', amount = 1000) => (await c.api('POST', '/api/purchase', { title, amount })).body;
const move = (c: ReturnType<typeof client>, id: number, name: string, revision: number, comment?: string) => c.api('POST', `/api/purchase/${id}/transitions/${name}`, { revision, ...(comment !== undefined ? { comment } : {}) });

describe('仕様の検査（承認フロー・通知・添付）', () => {
  const base = spec2.entities[0]!;
  const withE = (patch: Record<string, unknown>) => ({ ...spec2, entities: [{ ...base, ...patch } as never, spec2.entities[1]!] }) as AppSpec;
  const bad = (patch: Record<string, unknown>, re: RegExp) => expect(() => normalizeSpec(withE(patch))).toThrow(re);
  const wf = base.workflow!;
  it('正しい仕様は通り、状態の項目は必須になる', () => {
    expect(normalizeSpec(spec2).entities[0]!.fields.find((f) => f.name === 'status')!.required).toBe(true);
  });
  it('承認フローの不正', () => {
    bad({ workflow: { ...wf, field: 'title' } }, /enum/);
    bad({ workflow: { ...wf, field: 'nope' } }, /enum/);
    bad({ workflow: { ...wf, initial: '存在しない' } }, /initial/);
    bad({ workflow: { ...wf, transitions: [] } }, /空/);
    bad({ workflow: { ...wf, transitions: [{ ...wf.transitions[0]!, name: 'Bad Name' }] } }, /遷移名/);
    bad({ workflow: { ...wf, transitions: [wf.transitions[0]!, wf.transitions[0]!] } }, /重複/);
    bad({ workflow: { ...wf, transitions: [{ ...wf.transitions[0]!, to: '存在しない' }] } }, /状態/);
    bad({ workflow: { ...wf, transitions: [{ ...wf.transitions[0]!, from: ['下書き'], to: '下書き' }] } }, /同じ/);
    bad({ workflow: { ...wf, transitions: [{ ...wf.transitions[0]!, roles: ['ghost'] }] } }, /役割/);
    bad({ workflow: { ...wf, transitions: [{ ...wf.transitions[0]!, roles: [] }] } }, /役割/);
    bad({ workflow: { ...wf, transitions: [{ ...wf.transitions[0]!, approvals: 0 }] } }, /approvals/);
    bad({ workflow: { ...wf, transitions: [{ ...wf.transitions[0]!, approvals: 2.5 }] } }, /approvals/);
    bad({ workflow: { ...wf, transitions: [{ ...wf.transitions[0]!, comment: 'maybe' as never }] } }, /comment/);
    bad({ workflow: { ...wf, locked: ['存在しない'] } }, /locked/);
  });
  it('通知の不正', () => {
    bad({ notify: [{ on: 'transition:nope', to: ['admin'], message: 'x' }] }, /notify\.on/);
    bad({ notify: [{ on: 'create', to: ['ghost'], message: 'x' }] }, /存在しない役割/);
    bad({ notify: [{ on: 'create', to: [], message: 'x' }] }, /存在しない役割/);
    bad({ notify: [{ on: 'create', to: ['admin'], message: '  ' }] }, /message/);
    bad({ notify: [{ on: 'create', to: ['admin'], message: 'x'.repeat(501) }] }, /message/);
    bad({ notify: [{ on: 'create', to: ['admin'], message: '{{password}}' }] }, /使えない/);
    expect(() => normalizeSpec(withE({ notify: [{ on: 'create', to: ['creator'], message: '{{title}} {{id}} {{actor}} {{entity}} {{state}} {{comment}}' }] }))).not.toThrow();
    expect(() => normalizeSpec({ name: 'a', roles: [{ name: 'admin', can: '*' }], entities: [{ ...spec2.entities[1]!, notify: [{ on: 'transition:submit', to: ['admin'], message: 'x' }] } as never] })).toThrow(/notify\.on/); // 承認フローのないデータに遷移の通知は書けない
  });
  it('遷移を実行する役割・通知を受ける役割は、そのデータを読めること', () => {
    const noRead = (roles: AppSpec['roles']) => ({ ...spec2, roles }) as AppSpec;
    const roles = spec2.roles!;
    expect(() => normalizeSpec(noRead(roles.map((r) => (r.name === 'manager' ? { name: 'manager', can: { note: ['read'] } } : r)) as never))).toThrow(/manager が purchase を読めません/);
    expect(() => normalizeSpec(noRead(roles.map((r) => (r.name === 'director' ? { name: 'director', can: { note: ['read'] } } : r)) as never))).toThrow(/読めません/);
    // creator は書き込んだ本人なので対象外。admin は '*' で読める
    expect(() => normalizeSpec(withE({ notify: [{ on: 'create', to: ['creator', 'admin'], message: 'x' }] }))).not.toThrow();
  });
  it('添付の不正（html・svg・実行ファイル・範囲外は不可）', () => {
    for (const ext of ['html', 'svg', 'js', 'exe', 'php']) bad({ attachments: { extensions: [ext] } }, /拡張子/);
    bad({ attachments: { extensions: [] } }, /拡張子/);
    bad({ attachments: { maxBytes: 0 } }, /maxBytes/);
    bad({ attachments: { maxBytes: 20_000_001 } }, /maxBytes/);
    bad({ attachments: { maxFiles: 0 } }, /maxFiles/);
    expect(() => normalizeSpec(withE({ attachments: true }))).not.toThrow();
  });
  it('予約語のデータ名（通知・添付・履歴など）は使えない', () => {
    for (const name of ['notifications', 'attachments', 'approvals', 'history', 'outbox']) expect(() => normalizeSpec({ name: 'a', entities: [{ name, fields: [{ name: 'x', type: 'text' }] }] })).toThrow(SpecError);
  });
});

describe('純粋な部品（appFiles / appWorkflow）', () => {
  it('safeFilename: パス・制御文字・向きを変える文字・長さ・拡張子なし', () => {
    expect(safeFilename('../../etc/passwd.txt')).toBe('passwd.txt');
    expect(safeFilename('C:\\Users\\a\\請求書.pdf')).toBe('請求書.pdf');
    expect(safeFilename('a\u202Egnp.exe.pdf')).toBe('agnp.exe.pdf'); // 向きを変える文字を除く
    expect(safeFilename('a\u0000b\n.txt')).toBe('ab.txt');
    expect(safeFilename('a"b<c>d:e*f?g|h.txt')).toBe('a_b_c_d_e_f_g_h.txt');
    expect(safeFilename('...hidden.txt')).toBe('hidden.txt');
    expect(safeFilename('noext')).toBeNull();
    expect(safeFilename('')).toBeNull();
    expect(safeFilename('.txt')).toBeNull();
    const long = safeFilename(`${'あ'.repeat(300)}.pdf`)!;
    expect([...long].length).toBeLessThanOrEqual(120);
    expect(long.endsWith('.pdf')).toBe(true);
  });
  it('checkFile: 拡張子の許可と先頭バイトの一致', () => {
    const ok = (name: string, b: number[] | string, allowed = ['pdf', 'png', 'jpg', 'gif', 'webp', 'txt', 'csv', 'docx', 'zip']) => checkFile(name, typeof b === 'string' ? new TextEncoder().encode(b) : new Uint8Array(b), allowed);
    expect(ok('a.png', PNG)).toEqual({ ok: true, mime: 'image/png' });
    expect(ok('a.pdf', [0x25, 0x50, 0x44, 0x46, 0x2d, 1])).toMatchObject({ ok: true, mime: 'application/pdf' });
    expect(ok('a.jpg', [0xff, 0xd8, 0xff, 0xe0])).toMatchObject({ ok: true });
    expect(ok('a.gif', [0x47, 0x49, 0x46, 0x38, 0x39])).toMatchObject({ ok: true });
    expect(ok('a.webp', [0x52, 0x49, 0x46, 0x46, 0, 0, 0, 0, 0x57, 0x45, 0x42, 0x50])).toMatchObject({ ok: true });
    expect(ok('a.docx', [0x50, 0x4b, 0x03, 0x04, 0])).toMatchObject({ ok: true });
    expect(ok('a.csv', 'a,b\n1,2\n')).toMatchObject({ ok: true, mime: 'text/csv; charset=utf-8' });
    expect(ok('a.txt', '日本語')).toMatchObject({ ok: true });
    expect(ok('a.png', '<html><script>alert(1)</script>')).toMatchObject({ ok: false }); // 拡張子の偽装
    expect(ok('a.pdf', PNG)).toMatchObject({ ok: false });
    expect(ok('a.txt', [0x41, 0x00, 0x42])).toMatchObject({ ok: false }); // バイナリ
    expect(ok('a.txt', [0xff, 0xfe, 0xfd])).toMatchObject({ ok: false }); // UTF-8 でない
    expect(ok('a.png', [])).toMatchObject({ ok: false });
    for (const name of ['a.html', 'a.svg', 'a.js', 'a.exe', 'a.PHP', 'a']) expect(ok(name, 'x')).toMatchObject({ ok: false });
    expect(ok('a.pdf', [0x25, 0x50, 0x44, 0x46, 0x2d], ['png'])).toMatchObject({ ok: false }); // 許可リストの外
    expect(ok('A.PNG', PNG)).toMatchObject({ ok: true }); // 大文字の拡張子
  });
  it('contentDisposition: 常に attachment、日本語名は filename* で渡し、ヘッダーを壊さない', () => {
    const h = contentDisposition('請求書"\r\nX: y.pdf');
    expect(h.startsWith('attachment; filename="')).toBe(true);
    expect(h).not.toMatch(/[\r\n]/);
    expect(h).toContain("filename*=UTF-8''%E8%AB%8B");
    expect(h).not.toMatch(/filename="[^"]*"[^;]*"/);
  });
  it('renderTemplate / placeholders / availableTransitions', () => {
    expect(renderTemplate('{{ a }} と {{b}} と {{zzz}}', { a: 'X', b: 2 })).toBe('X と 2 と ');
    expect(renderTemplate('{{a}}', { a: '<b>\u0000x</b>' })).toBe('<b>x</b>'); // 制御文字だけ除く（HTML は画面側でエスケープ）
    expect([...renderTemplate('あ'.repeat(600), {})]).toHaveLength(500);
    expect(placeholders('{{a}} {{ b }} {{}}')).toEqual(['a', 'b', '']);
    const wf = spec2.entities[0]!.workflow!;
    expect(availableTransitions(wf, '下書き', 'editor').map((t) => t.name)).toEqual(['submit']);
    expect(availableTransitions(wf, '申請中', 'manager').map((t) => t.name)).toEqual(['approve', 'reject']);
    expect(availableTransitions(wf, '申請中', 'editor')).toEqual([]);
    expect(availableTransitions(wf, null, 'manager')).toEqual([]);
  });
});

describe('承認フロー', () => {
  it('作成すると最初の状態になり、状態を指定した作成・更新は拒否される', async () => {
    const { app } = setup2();
    const c = await as(app, 'ed1', 'editor');
    const p = await mkPurchase(c);
    expect(p).toMatchObject({ status: '下書き', revision: 1, created_by: 'ed1' });
    const forged = await c.api('POST', '/api/purchase', { title: 'x', amount: 1, status: '承認済' });
    expect(forged.status).toBe(422);
    expect(forged.body.error.fields.status).toBeDefined();
    const upd = await c.api('PUT', `/api/purchase/${p.id}`, { revision: 1, status: '承認済' });
    expect(upd.status).toBe(422);
    expect((await c.api('PUT', `/api/purchase/${p.id}`, { revision: 1, status: '下書き', title: '変更' })).body).toMatchObject({ title: '変更', status: '下書き' }); // 同じ値なら無視される
    expect((await c.api('GET', `/api/purchase/${p.id}`)).body.status).toBe('下書き');
  });
  it('遷移: 役割・状態・revision・コメントの検査', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const mg = await as(app, 'mg1', 'manager');
    const p = await mkPurchase(ed);
    expect((await move(mg, p.id, 'submit', 1)).status).toBe(403); // manager は申請できない
    expect((await move(ed, p.id, 'approve', 1)).status).toBe(403); // editor は承認できない
    expect((await move(ed, p.id, 'nope', 1)).status).toBe(404);
    expect((await move(ed, 999, 'submit', 1)).status).toBe(404);
    expect((await ed.api('POST', `/api/purchase/${p.id}/transitions/submit`, {})).status).toBe(422); // revision なし
    expect((await move(ed, p.id, 'submit', 99)).status).toBe(409);
    const ok = await move(ed, p.id, 'submit', 1);
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ status: '申請中', revision: 2 });
    expect((await move(ed, p.id, 'submit', 2)).body.error.code).toBe('bad_state'); // 申請中からは申請できない
    expect((await move(mg, p.id, 'reject', 2)).body.error.fields.comment).toBe('必須です'); // 却下はコメント必須
    expect((await move(mg, p.id, 'reject', 2, '   ')).status).toBe(422);
    expect((await move(mg, p.id, 'reject', 2, 'x'.repeat(1001))).status).toBe(422);
    expect((await move(mg, p.id, 'reject', 2, 'a\u0000b')).status).toBe(422);
    const rejected = await move(mg, p.id, 'reject', 2, '予算超過');
    expect(rejected.body.status).toBe('却下');
    expect((await move(ed, p.id, 'reopen', 3, '無視されるコメント')).body.status).toBe('下書き');
    const h = (await ed.api('GET', `/api/purchase/${p.id}/history`)).body.items;
    expect(h.map((x: { transition: string }) => x.transition)).toEqual(['submit', 'reject', 'reopen']);
    expect(h[1]).toMatchObject({ from_state: '申請中', to_state: '却下', actor: 'mg1', comment: '予算超過' });
    expect(h[2].comment).toBeNull(); // comment: 'none' は保存しない
  });
  it('状態に合わない操作は 409（bad_state）で、データは変わらない', async () => {
    const { app } = setup2();
    const mg = await as(app, 'mg1', 'manager');
    const ed = await as(app, 'ed1', 'editor');
    const p = await mkPurchase(ed);
    const r = await move(mg, p.id, 'approve', 1);
    expect(r.status).toBe(409);
    expect(r.body.error.code).toBe('bad_state');
    expect((await mg.api('GET', `/api/purchase/${p.id}`)).body).toMatchObject({ status: '下書き', revision: 1 });
  });
  it('複数人の承認: 同じ人は 2 回できず、必要な人数がそろうと状態が動く。作成者本人は承認できない', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const m1 = await as(app, 'mg1', 'manager');
    const d1 = await as(app, 'dr1', 'director');
    const p = await mkPurchase(ed);
    await move(ed, p.id, 'submit', 1);
    const first = await move(m1, p.id, 'approve', 2, '問題なし');
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ status: '申請中', pending: { have: 1, need: 2 } });
    expect((await move(m1, p.id, 'approve', 2)).body.error.code).toBe('already');
    expect((await m1.api('GET', `/api/purchase/${p.id}/history`)).body.pending).toEqual([{ transition: 'approve', label: '承認する', users: ['mg1'], need: 2 }]);
    const second = await move(d1, p.id, 'approve', 2);
    expect(second.body).toMatchObject({ status: '承認済', revision: 3 });
    expect(second.body.pending).toBeUndefined();
    const hist = (await d1.api('GET', `/api/purchase/${p.id}/history`)).body;
    expect(hist.items.map((x: { transition: string }) => x.transition)).toEqual(['submit', 'approve（1/2）', 'approve']);
    expect(hist.pending).toEqual([]); // 動いたら承認の記録はなくなる
    // 作成者本人（director）は承認できない
    const mine = (await d1.api('POST', '/api/purchase', { title: '自分の申請', amount: 5 })).body;
    await move(d1, mine.id, 'submit', 1);
    const self = await move(d1, mine.id, 'approve', 2);
    expect(self.status).toBe(403);
    expect(self.body.error.code).toBe('self');
  });
  it('承認の途中で内容や添付が変わったら、それまでの承認は取り消される（別の内容を承認させない）', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const m1 = await as(app, 'mg1', 'manager');
    const d1 = await as(app, 'dr1', 'director');
    const p = await mkPurchase(ed, '備品', 1000);
    await move(ed, p.id, 'submit', 1);
    expect((await move(m1, p.id, 'approve', 2)).body.pending).toEqual({ have: 1, need: 2 });
    // 金額を書き換える
    expect((await ed.api('PUT', `/api/purchase/${p.id}`, { revision: 2, amount: 9_000_000 })).status).toBe(200);
    let h = (await ed.api('GET', `/api/purchase/${p.id}/history`)).body;
    expect(h.pending).toEqual([]);
    expect(h.items.at(-1)).toMatchObject({ transition: '承認の取り消し', actor: 'ed1' });
    // 取り消し後の 2 人目の承認は「1/2」から数え直す（先に承認していた人もやり直せる）
    expect((await move(d1, p.id, 'approve', 3)).body.pending).toEqual({ have: 1, need: 2 });
    expect((await move(m1, p.id, 'approve', 3)).body.status).toBe('承認済');
    // 添付の追加・削除でも同じ
    const q = await mkPurchase(ed, '別件', 1);
    await move(ed, q.id, 'submit', 1);
    await move(m1, q.id, 'approve', 2);
    const f = await (await upload(ed, q.id, 'a.png', PNG)).json();
    h = (await ed.api('GET', `/api/purchase/${q.id}/history`)).body;
    expect(h.pending).toEqual([]);
    await move(m1, q.id, 'approve', 2);
    await ed.api('DELETE', `/api/purchase/${q.id}/files/${f.id}`);
    expect(((await ed.api('GET', `/api/purchase/${q.id}/history`)).body.items as { transition: string }[]).filter((x) => x.transition === '承認の取り消し')).toHaveLength(2);
    // 承認が始まっていなければ履歴は増えない
    const r = await mkPurchase(ed, '三件目', 1);
    await ed.api('PUT', `/api/purchase/${r.id}`, { revision: 1, amount: 2 });
    expect((await ed.api('GET', `/api/purchase/${r.id}/history`)).body.items).toEqual([]);
  });
  it('確定（locked）後は更新・削除・添付の変更ができない。遷移以外では戻せない', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const adm = client(app);
    await adm.login();
    const m1 = await as(app, 'mg1', 'manager');
    const d1 = await as(app, 'dr1', 'director');
    const p = await mkPurchase(ed);
    expect((await upload(ed, p.id, 'a.png', PNG)).status).toBe(201);
    await move(ed, p.id, 'submit', 1);
    await move(m1, p.id, 'approve', 2);
    await move(d1, p.id, 'approve', 2);
    const fixed = (await ed.api('GET', `/api/purchase/${p.id}`)).body;
    expect(fixed.status).toBe('承認済');
    for (const r of [await ed.api('PUT', `/api/purchase/${p.id}`, { revision: fixed.revision, title: '改ざん' }), await adm.api('PUT', `/api/purchase/${p.id}`, { revision: fixed.revision, title: '管理者でも不可' }), await adm.api('DELETE', `/api/purchase/${p.id}?revision=${fixed.revision}`), await upload(ed, p.id, 'b.png', PNG).then(async (x) => ({ status: x.status, body: await x.json() })), await ed.api('DELETE', `/api/purchase/${p.id}/files/1`)]) {
      expect(r.status).toBe(409);
      expect(r.body.error.code).toBe('locked');
    }
    expect((await adm.api('PUT', `/api/purchase/${p.id}`, { revision: fixed.revision, status: '下書き' })).status).toBe(409);
    expect((await ed.api('GET', `/api/purchase/${p.id}`)).body.title).toBe('備品');
  });
  it('並行した遷移: 同じ revision からの 2 回目は 409（二重に動かない）', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const p = await mkPurchase(ed);
    const [a, b] = await Promise.all([move(ed, p.id, 'submit', 1), move(ed, p.id, 'submit', 1)]);
    expect([a.status, b.status].sort()).toEqual([200, 409]);
    expect(((await ed.api('GET', `/api/purchase/${p.id}/history`)).body.items as unknown[]).length).toBe(1);
  });
  it('承認フローのないデータ・存在しないデータの遷移 API は 404', async () => {
    const { app } = setup2();
    const adm = client(app);
    await adm.login();
    await adm.api('POST', '/api/note', { body: 'x' });
    expect((await adm.api('POST', '/api/note/1/transitions/submit', { revision: 1 })).status).toBe(404);
    expect((await adm.api('GET', '/api/note/1/history')).status).toBe(404);
    expect((await adm.api('POST', '/api/nothing/1/transitions/x', { revision: 1 })).status).toBe(404);
  });
  it('削除すると添付・承認・履歴も消える', async () => {
    const { app, db } = setup2();
    const adm = client(app);
    await adm.login();
    const p = await mkPurchase(adm);
    await upload(adm, p.id, 'a.png', PNG);
    await move(adm, p.id, 'submit', 1);
    expect((await adm.api('DELETE', `/api/purchase/${p.id}`)).status).toBe(200); // 申請中（locked ではない）なら削除できる
    expect((await adm.api('GET', `/api/purchase/${p.id}`)).status).toBe(404);
    for (const t of ['attachments', 'approvals', 'history']) expect((db.prepare(`SELECT COUNT(*) AS n FROM ${t}`).get() as { n: number }).n, t).toBe(0);
  });
});

describe('通知と送信待ち', () => {
  it('対象の役割・作成者に届き、操作した本人には届かない。文面に項目が差し込まれる', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const adm = client(app);
    await adm.login();
    const m1 = await as(app, 'mg1', 'manager');
    const m2 = await as(app, 'mg2', 'manager');
    const p = await mkPurchase(ed, 'ノート PC', 120000);
    const a = (await adm.api('GET', '/api/notifications')).body;
    expect(a.unread).toBe(1);
    expect(a.items[0]).toMatchObject({ message: '新規: ノート PC（120000 円）', link: `/app/purchase/${p.id}`, read_at: null });
    await move(ed, p.id, 'submit', 1);
    for (const m of [m1, m2]) expect((await m.api('GET', '/api/notifications')).body.items[0].message).toBe(`ed1 が「ノート PC」を申請しました（ID ${p.id}）`);
    expect((await ed.api('GET', '/api/notifications')).body.unread).toBe(0); // 本人には送らない
    await move(m1, p.id, 'reject', 2, '予算超過');
    expect((await ed.api('GET', '/api/notifications')).body.items[0].message).toBe('「ノート PC」は却下: 予算超過'); // creator
    expect((await adm.api('GET', '/api/notifications')).body.unread).toBe(2); // admin にも（to に admin）
    expect((await m1.api('GET', '/api/notifications')).body.unread).toBe(1); // 操作した m1 には増えない
  });
  it('既読: 自分の通知だけ変えられる。ids なしは全部', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const adm = client(app);
    await adm.login();
    await mkPurchase(ed);
    await mkPurchase(ed);
    const items = (await adm.api('GET', '/api/notifications')).body.items as { id: number }[];
    expect((await ed.api('POST', '/api/notifications/read', { ids: items.map((i) => i.id) })).body.updated).toBe(0); // 他人の通知は変わらない
    expect((await adm.api('POST', '/api/notifications/read', { ids: [items[0]!.id, 'x', 1.5, null] })).body.updated).toBe(1);
    expect((await adm.api('GET', '/api/notifications')).body.unread).toBe(1);
    expect((await adm.api('POST', '/api/notifications/read', { ids: [] })).body.updated).toBe(0);
    expect((await adm.api('POST', '/api/notifications/read', {})).body.updated).toBe(1);
    expect((await adm.api('POST', '/api/notifications/read', {}, false)).status).toBe(403); // CSRF
  });
  it('画面: 未読の数が見出しに出て、一覧は文面をエスケープし、既読にできる', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const adm = client(app);
    await adm.login();
    await mkPurchase(ed, '<script>alert(1)</script>', 1);
    const page = await (await adm.raw('GET', '/app/notifications')).text();
    expect(page).toContain('aria-label="未読 1 件"');
    expect(page).toContain('&lt;script&gt;alert(1)&lt;/script&gt;');
    expect(page).not.toContain('<script>alert');
    const csrf = /name="_csrf" value="([0-9a-f]+)"/.exec(page)![1]!;
    const res = await app.handle(new Request('http://app.test/app/notifications/read', { method: 'POST', headers: { cookie: `sid=${adm.sid}`, host: 'app.test', 'content-type': 'application/x-www-form-urlencoded' }, body: `_csrf=${csrf}` }));
    expect(res.status).toBe(303);
    expect(await (await adm.raw('GET', '/app/notifications')).text()).not.toContain('aria-label="未読');
    expect((await app.handle(new Request('http://app.test/app/notifications/read', { method: 'POST', headers: { cookie: `sid=${adm.sid}`, host: 'app.test', 'content-type': 'application/x-www-form-urlencoded' }, body: '' }))).status).toBe(403);
  });
  it('無効化されたユーザーには送らない', async () => {
    const { app, db } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const m1 = await as(app, 'mg1', 'manager');
    db.exec("UPDATE users SET active = 0 WHERE username = 'mg1'");
    const p = await mkPurchase(ed);
    await move(ed, p.id, 'submit', 1);
    expect((db.prepare("SELECT COUNT(*) AS n FROM notifications n JOIN users u ON u.id = n.user_id WHERE u.username = 'mg1'").get() as { n: number }).n).toBe(0);
    void m1;
  });
  it('deliver がなければ送信待ちは作られない', async () => {
    const { app, db } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    await mkPurchase(ed);
    expect((db.prepare('SELECT COUNT(*) AS n FROM outbox').get() as { n: number }).n).toBe(0);
    expect(await app.flushOutbox()).toEqual({ sent: 0, failed: 0 });
  });
  it('flushOutbox: 宛先・メール・絶対 URL を渡して送り、送れたものは再送しない', async () => {
    const sent: OutboxMessage[] = [];
    const { app, db } = setup2({ deliver: (m) => void sent.push(m), baseUrl: 'https://app.example.com/' });
    const ed = await as(app, 'ed1', 'editor');
    await as(app, 'mg1', 'manager', 'mg1@example.com');
    await as(app, 'mg2', 'manager');
    const p = await mkPurchase(ed);
    await move(ed, p.id, 'submit', 1);
    expect(await app.flushOutbox()).toEqual({ sent: 3, failed: 0 }); // admin（新規）+ manager 2 人
    const m = sent.find((x) => x.to.username === 'mg1')!;
    expect(m).toEqual({ to: { username: 'mg1', email: 'mg1@example.com', role: 'manager' }, subject: '[購入申請] 購入申請', body: `ed1 が「備品」を申請しました（ID ${p.id}）`, link: `https://app.example.com/app/purchase/${p.id}` });
    expect(sent.find((x) => x.to.username === 'mg2')!.to.email).toBeNull();
    expect(await app.flushOutbox()).toEqual({ sent: 0, failed: 0 });
    expect((db.prepare("SELECT COUNT(*) AS n FROM outbox WHERE status = 'sent' AND sent_at IS NOT NULL").get() as { n: number }).n).toBe(3);
  });
  it('flushOutbox: 失敗は理由を残して再試行し、上限で止まる。成功すれば sent になる', async () => {
    let fail = true;
    let calls = 0;
    const { app, db } = setup2({ maxDeliveryAttempts: 3, deliver: () => { calls++; if (fail) throw new Error('SMTP timeout: secret-host.internal'); } });
    const ed = await as(app, 'ed1', 'editor');
    await mkPurchase(ed); // admin へ 1 通
    expect(await app.flushOutbox()).toEqual({ sent: 0, failed: 1 });
    expect(await app.flushOutbox()).toEqual({ sent: 0, failed: 1 });
    expect(await app.flushOutbox()).toEqual({ sent: 0, failed: 1 });
    expect(await app.flushOutbox()).toEqual({ sent: 0, failed: 0 }); // 上限（3 回）
    expect(calls).toBe(3);
    const row = db.prepare('SELECT status, attempts, last_error FROM outbox').get() as { status: string; attempts: number; last_error: string };
    expect(row).toMatchObject({ status: 'failed', attempts: 3 });
    expect(row.last_error).toContain('SMTP timeout');
    db.exec('UPDATE outbox SET attempts = 0');
    fail = false;
    expect(await app.flushOutbox()).toEqual({ sent: 1, failed: 0 });
    expect((db.prepare('SELECT status, last_error FROM outbox').get() as { status: string; last_error: unknown })).toEqual({ status: 'sent', last_error: null });
  });
  it('flushOutbox: 同時に 2 つは走らない（二重送信しない）', async () => {
    const sent: string[] = [];
    const { app } = setup2({ deliver: async (m) => { await new Promise((r) => setTimeout(r, 20)); sent.push(m.to.username); } });
    const ed = await as(app, 'ed1', 'editor');
    await mkPurchase(ed);
    const [a, b] = await Promise.all([app.flushOutbox(), app.flushOutbox()]);
    expect(a.sent + b.sent).toBe(1);
    expect(sent).toEqual(['admin']);
  });
  it('通知の失敗（メールアドレスの形式など）: addUser は不正なメールを拒否する', () => {
    const { app } = setup2();
    expect(() => app.addUser('bad-mail', 'password-12345', 'manager', 'not-an-email')).toThrow(/メール/);
    expect(() => app.addUser('bad-role', 'password-12345', 'ghost')).toThrow(/役割/);
  });
});

describe('添付ファイル', () => {
  it('アップロード・一覧・ダウンロード: 保存した中身がそのまま返り、配信ヘッダーが安全', async () => {
    const { app, db } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const p = await mkPurchase(ed);
    const up = await upload(ed, p.id, '見積書.png', PNG);
    expect(up.status).toBe(201);
    const meta = await up.json();
    expect(meta).toMatchObject({ filename: '見積書.png', size: PNG.length, content_type: 'image/png' });
    const list = (await ed.api('GET', `/api/purchase/${p.id}/files`)).body.items;
    expect(list).toHaveLength(1);
    expect(list[0]).toMatchObject({ filename: '見積書.png', uploaded_by: 'ed1', size: PNG.length });
    expect(list[0].data).toBeUndefined();
    const dl = await ed.raw('GET', `/api/purchase/${p.id}/files/${meta.id}`);
    expect(dl.status).toBe(200);
    expect([...new Uint8Array(await dl.arrayBuffer())]).toEqual(PNG);
    expect(dl.headers.get('content-type')).toBe('image/png');
    expect(dl.headers.get('content-disposition')).toMatch(/^attachment; filename="[^"]*"; filename\*=UTF-8''%E8%A6%8B/);
    expect(dl.headers.get('x-content-type-options')).toBe('nosniff');
    expect(dl.headers.get('content-security-policy')).toBe("default-src 'none'; sandbox");
    expect(dl.headers.get('content-length')).toBe(String(PNG.length));
    // ダウンロードは監査ログに残る
    expect((db.prepare("SELECT username, detail FROM audit WHERE action = 'download'").all() as { username: string; detail: string }[]).map((r) => [r.username, JSON.parse(r.detail).filename])).toEqual([['ed1', '見積書.png']]);
  });
  it('拒否: 拡張子の偽装・許可外の種類・空・大きすぎ・件数超過・ファイル名なし', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const p = await mkPurchase(ed);
    const code = async (name: string, bytes: number[] | string) => {
      const r = await upload(ed, p.id, name, bytes);
      return { status: r.status, code: (await r.json()).error.code as string };
    };
    expect(await code('x.png', '<html><script>alert(1)</script></html>')).toEqual({ status: 422, code: 'invalid_file' });
    expect(await code('x.html', '<html>')).toEqual({ status: 422, code: 'invalid_file' });
    expect(await code('x.svg', '<svg onload=alert(1)>')).toEqual({ status: 422, code: 'invalid_file' });
    expect(await code('x.docx', [0x50, 0x4b, 0x03, 0x04])).toEqual({ status: 422, code: 'invalid_file' }); // spec2 は docx を許可していない
    expect(await code('x.png', [])).toEqual({ status: 422, code: 'invalid_file' });
    expect(await code('x.png', [...PNG, ...new Array(2000).fill(0)])).toEqual({ status: 413, code: 'too_large' });
    expect(await code('noext', 'a')).toEqual({ status: 422, code: 'invalid' });
    expect((await upload(ed, p.id, 'a.txt', 'one')).status).toBe(201);
    expect((await upload(ed, p.id, 'b.txt', 'two')).status).toBe(201);
    expect(await code('c.txt', 'three')).toEqual({ status: 409, code: 'too_many' });
    expect(((await ed.api('GET', `/api/purchase/${p.id}/files`)).body.items as unknown[]).length).toBe(2);
  });
  it('ファイル名: パス・制御文字は無害化して保存される', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const p = await mkPurchase(ed);
    const r = await (await upload(ed, p.id, '../../etc/passwd\u202E.txt', 'x')).json();
    expect(r.filename).toBe('passwd.txt');
  });
  it('file がない・multipart でない・別の項目名なら 422', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const p = await mkPurchase(ed);
    expect((await ed.raw('POST', `/api/purchase/${p.id}/files`, { multipart: file('a.txt', 'x', 'other') })).status).toBe(422);
    expect((await ed.raw('POST', `/api/purchase/${p.id}/files`, { json: {} })).status).toBe(422);
    expect((await ed.raw('POST', `/api/purchase/${p.id}/files`, { multipart: new FormData() })).status).toBe(422);
  });
  it('大きすぎるリクエストは読み込む前に拒否される（content-length）', async () => {
    const { app } = setup2();
    expect(app.maxBodyBytes).toBe(1_000_000); // 添付の上限が小さくても、通常のリクエストの上限（1MB）を下回らない
    const big = createApp({ spec: { ...spec2, entities: [{ ...spec2.entities[0]!, attachments: { maxBytes: 5_000_000 } } as never, spec2.entities[1]!] }, db: new DatabaseSync(':memory:'), secret: SECRET, adminPassword: 'admin-password-1' });
    expect(big.maxBodyBytes).toBe(5_200_000);
    const ed = await as(app, 'ed1', 'editor');
    const p = await mkPurchase(ed);
    const res = await app.handle(new Request(`http://app.test/api/purchase/${p.id}/files`, { method: 'POST', headers: { cookie: `sid=${ed.sid}`, 'x-csrf-token': ed.csrf, 'content-type': 'multipart/form-data; boundary=x', 'content-length': '5000000' }, body: '--x--' }));
    expect(res.status).toBe(400);
    expect((await app.handle(new Request(`http://app.test/api/purchase/${p.id}/files`, { method: 'POST', headers: { cookie: `sid=${ed.sid}`, 'x-csrf-token': ed.csrf, 'content-type': 'multipart/form-data; boundary=x' }, body: 'broken' }))).status).toBe(400);
  });
  it('権限: 読めない役割は一覧もダウンロードもできず、更新できない役割はアップロード・削除できない', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const mg = await as(app, 'mg1', 'manager');
    const gu = await as(app, 'gu1', 'guest');
    const p = await mkPurchase(ed);
    const f = await (await upload(ed, p.id, 'a.png', PNG)).json();
    expect((await mg.raw('GET', `/api/purchase/${p.id}/files/${f.id}`)).status).toBe(200); // 読める
    expect((await upload(mg, p.id, 'b.png', PNG)).status).toBe(403);
    expect((await mg.api('DELETE', `/api/purchase/${p.id}/files/${f.id}`)).status).toBe(403);
    expect((await gu.raw('GET', `/api/purchase/${p.id}/files/${f.id}`)).status).toBe(403);
    expect((await gu.api('GET', `/api/purchase/${p.id}/files`)).status).toBe(403);
    expect((await client(app).raw('GET', `/api/purchase/${p.id}/files/${f.id}`)).status).toBe(401);
    expect((await ed.api('GET', `/api/purchase/${p.id}/files`)).body.items).toHaveLength(1); // 403 のとき変わらない
  });
  it('別のデータの添付は取り出せない・添付を許可していないデータは 404', async () => {
    const { app } = setup2();
    const adm = client(app);
    await adm.login();
    const p1 = await mkPurchase(adm);
    const p2 = await mkPurchase(adm, '別');
    const f = await (await upload(adm, p1.id, 'a.png', PNG)).json();
    expect((await adm.raw('GET', `/api/purchase/${p2.id}/files/${f.id}`)).status).toBe(404);
    expect((await adm.api('DELETE', `/api/purchase/${p2.id}/files/${f.id}`)).status).toBe(404);
    expect((await adm.raw('GET', `/api/purchase/${p1.id}/files/999`)).status).toBe(404);
    expect((await adm.raw('GET', `/api/purchase/${p1.id}/files/abc`)).status).toBe(404);
    await adm.api('POST', '/api/note', { body: 'x' });
    expect((await adm.raw('POST', '/api/note/1/files', { multipart: file('a.txt', 'x') })).status).toBe(404);
    expect((await adm.api('GET', '/api/purchase/999/files')).status).toBe(404);
  });
  it('削除すると中身も消え、監査ログに誰が何を添付・削除したかが残る（ファイルの内容は残さず sha256 だけ）', async () => {
    const { app, db } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const p = await mkPurchase(ed);
    const f = await (await upload(ed, p.id, 'a.png', PNG)).json();
    expect((await ed.api('DELETE', `/api/purchase/${p.id}/files/${f.id}`)).status).toBe(200);
    expect((await ed.raw('GET', `/api/purchase/${p.id}/files/${f.id}`)).status).toBe(404);
    expect((db.prepare('SELECT COUNT(*) AS n FROM attachments').get() as { n: number }).n).toBe(0);
    const rows = db.prepare("SELECT username, action, detail FROM audit WHERE action IN ('attach', 'detach') ORDER BY id").all() as { username: string; action: string; detail: string }[];
    expect(rows.map((r) => `${r.username}:${r.action}`)).toEqual(['ed1:attach', 'ed1:detach']);
    expect(JSON.parse(rows[0]!.detail)).toMatchObject({ filename: 'a.png', size: PNG.length, sha256: expect.stringMatching(/^[0-9a-f]{64}$/) });
  });
  it('CSRF: トークンなしのアップロード・削除は 403、他サイトの Origin も 403', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const p = await mkPurchase(ed);
    expect((await ed.raw('POST', `/api/purchase/${p.id}/files`, { multipart: file('a.png', PNG), csrf: false })).status).toBe(403);
    expect((await ed.raw('POST', `/api/purchase/${p.id}/files`, { multipart: file('a.png', PNG), headers: { origin: 'https://evil.example.com' } })).status).toBe(403);
    expect(((await ed.api('GET', `/api/purchase/${p.id}/files`)).body.items as unknown[]).length).toBe(0);
  });
  it('スキーマ: 添付を持たない仕様では multipart を受け付けない', async () => {
    const { app } = setup();
    expect(app.maxBodyBytes).toBe(1_000_000);
    const c = client(app);
    await c.login();
    const r = await c.raw('POST', '/api/item', { multipart: file('a.png', PNG) });
    expect(r.status).toBe(400);
  });
});

describe('管理画面（承認フロー・添付・通知）', () => {
  const page = async (c: ReturnType<typeof client>, path: string) => (await c.raw('GET', path)).text();
  const post = (app: ReturnType<typeof setup2>['app'], c: ReturnType<typeof client>, path: string, body: Record<string, string> | FormData, csrf: string) => {
    let b: BodyInit;
    const headers: Record<string, string> = { cookie: `sid=${c.sid}`, host: 'app.test' };
    if (body instanceof FormData) { body.set('_csrf', csrf); b = body; } else { headers['content-type'] = 'application/x-www-form-urlencoded'; b = new URLSearchParams({ _csrf: csrf, ...body }).toString(); }
    return app.handle(new Request(`http://app.test${path}`, { method: 'POST', headers, body: b }));
  };
  it('新規作成の画面: 状態は変更できない表示（送信されない）。作成すると最初の状態になる', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const html = await page(ed, '/app/purchase/new');
    expect(html).toMatch(/<select id="f-status" disabled[^>]*><option>下書き<\/option>/);
    expect(html).not.toContain('name="status"');
    const csrf = /name="_csrf" value="([0-9a-f]+)"/.exec(html)![1]!;
    expect((await post(app, ed, '/app/purchase', { title: '画面から', amount: '300' }, csrf)).status).toBe(303);
    expect((await ed.api('GET', '/api/purchase/1')).body).toMatchObject({ title: '画面から', status: '下書き' });
  });
  it('詳細の画面: 役割に合う遷移のボタンだけが出て、押すと状態が変わり履歴が見える。作成者本人には承認ボタンが出ない', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const d1 = await as(app, 'dr1', 'director');
    const m1 = await as(app, 'mg1', 'manager');
    await mkPurchase(ed);
    let html = await page(ed, '/app/purchase/1');
    expect(html).toContain('>申請する<');
    expect(html).not.toContain('承認する');
    const csrf = /name="_csrf" value="([0-9a-f]+)"/.exec(html)![1]!;
    expect((await post(app, ed, '/app/purchase/1/transitions/submit', { revision: '1' }, csrf)).status).toBe(303);
    html = await page(m1, '/app/purchase/1');
    expect(html).toContain('<span class="state">申請中</span>');
    expect(html).toContain('承認する（2 人の承認が必要）');
    expect(html).toContain('<textarea id="c-reject" name="comment" maxlength="1000" required>');
    expect(html).toContain('申請する: 下書き → 申請中'); // 履歴は表示名で出る
    const mine = (await d1.api('POST', '/api/purchase', { title: '自分', amount: 1 })).body;
    await move(d1, mine.id, 'submit', 1);
    expect(await page(d1, `/app/purchase/${mine.id}`)).not.toContain('承認する'); // 作成者本人
    // 画面からの却下: コメントなしはエラーページ
    const csrfM = /name="_csrf" value="([0-9a-f]+)"/.exec(html)![1]!;
    const noComment = await post(app, m1, '/app/purchase/1/transitions/reject', { revision: '2', comment: '' }, csrfM);
    expect(noComment.status).toBe(422);
    const ok = await post(app, m1, '/app/purchase/1/transitions/reject', { revision: '2', comment: '金額が不明' }, csrfM);
    expect(ok.status).toBe(303);
    expect(await page(m1, '/app/purchase/1')).toContain('金額が不明');
    expect((await post(app, m1, '/app/purchase/1/transitions/reject', { revision: '3', comment: 'x' }, csrfM)).status).toBe(409); // もう却下済み
    expect((await post(app, m1, '/app/purchase/1/transitions/submit', { revision: '3' }, csrfM)).status).toBe(403);
    expect((await post(app, m1, '/app/purchase/1/transitions/reject', { revision: '3', comment: 'x' }, 'wrong')).status).toBe(403);
  });
  it('確定済みは入力欄・保存・削除・添付の操作が出ない', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const m1 = await as(app, 'mg1', 'manager');
    const d1 = await as(app, 'dr1', 'director');
    await mkPurchase(ed);
    await upload(ed, 1, 'a.png', PNG);
    await move(ed, 1, 'submit', 1);
    await move(m1, 1, 'approve', 2);
    await move(d1, 1, 'approve', 2);
    const html = await page(ed, '/app/purchase/1');
    expect(html).toContain('確定済み・変更できません');
    expect(html).not.toContain('>保存<');
    expect(html).not.toContain('enctype="multipart/form-data"');
    expect(html).not.toContain('/delete"');
    expect(html).toContain('href="/app/purchase/1/files/1"'); // 見ることはできる
    expect(html).toMatch(/<input id="f-title"[^>]* disabled/);
  });
  it('添付の画面: アップロード（multipart）・ダウンロード・削除。エラーは理由つきのページ', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    await mkPurchase(ed);
    let html = await page(ed, '/app/purchase/1');
    expect(html).toContain('enctype="multipart/form-data"');
    expect(html).toContain('accept=".pdf,.png,.txt"');
    expect(html).toContain('pdf / png / txt');
    const csrf = /name="_csrf" value="([0-9a-f]+)"/.exec(html)![1]!;
    expect((await post(app, ed, '/app/purchase/1/files', file('見積.png', PNG), csrf)).status).toBe(303);
    html = await page(ed, '/app/purchase/1');
    expect(html).toContain('>見積.png</a>');
    const dl = await ed.raw('GET', '/app/purchase/1/files/1');
    expect(dl.headers.get('content-disposition')).toMatch(/^attachment/);
    expect([...new Uint8Array(await dl.arrayBuffer())]).toEqual(PNG);
    const bad = await post(app, ed, '/app/purchase/1/files', file('x.png', '<html>'), csrf);
    expect(bad.status).toBe(422);
    expect(await bad.text()).toContain('ファイルの中身が拡張子と一致しません');
    expect((await post(app, ed, '/app/purchase/1/files', file('x.png', PNG), 'wrong')).status).toBe(403);
    expect((await post(app, ed, '/app/purchase/1/files/1/delete', {}, csrf)).status).toBe(303);
    expect(await page(ed, '/app/purchase/1')).toContain('添付はありません');
    expect((await ed.raw('GET', '/app/purchase/1/files/1')).status).toBe(404);
  });
  it('読み取りだけの役割には、添付のアップロード・削除の操作が出ない', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const m1 = await as(app, 'mg1', 'manager');
    await mkPurchase(ed);
    await upload(ed, 1, 'a.png', PNG);
    const html = await page(m1, '/app/purchase/1');
    expect(html).toContain('>a.png</a>');
    expect(html).not.toContain('enctype="multipart/form-data"');
    expect(html).not.toMatch(/files\/1\/delete/);
    expect((await m1.raw('GET', '/app/purchase/1/files/1')).status).toBe(200);
  });
  it('新しい画面にも style 属性・インラインのスクリプトがなく、保存した文字はエスケープされる', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    const m1 = await as(app, 'mg1', 'manager');
    const evil = '<img src=x onerror=alert(1)>';
    await mkPurchase(ed, evil);
    await upload(ed, 1, '<b>x</b>.txt', 'x');
    await move(ed, 1, 'submit', 1);
    await move(m1, 1, 'reject', 2, evil);
    for (const [c, path] of [[ed, '/app/purchase/1'], [m1, '/app/purchase/1'], [ed, '/app/notifications'], [ed, '/app/purchase/new']] as const) {
      const html = await page(c, path);
      const skeleton = html.replace(/"[^"]*"/g, '""'); // 属性の値（エスケープ済みの文字）を除き、タグの属性だけを見る
      expect(skeleton, path).not.toMatch(/<[a-z][^>]*\s(style|on\w+)=|<style|<script/i);
      expect(html, path).not.toContain('<img src=x');
    }
    expect(await page(ed, '/app/purchase/1')).toContain('&lt;img src=x onerror=alert(1)&gt;');
  });
  it('画面の更新フォームは状態を送らないので、通常の保存で状態は変わらない', async () => {
    const { app } = setup2();
    const ed = await as(app, 'ed1', 'editor');
    await mkPurchase(ed);
    await move(ed, 1, 'submit', 1);
    const html = await page(ed, '/app/purchase/1');
    const csrf = /name="_csrf" value="([0-9a-f]+)"/.exec(html)![1]!;
    expect((await post(app, ed, '/app/purchase/1', { revision: '2', title: '更新', amount: '5' }, csrf)).status).toBe(303);
    expect((await ed.api('GET', '/api/purchase/1')).body).toMatchObject({ title: '更新', status: '申請中' });
  });
});

describe('既存のデータベースの移行', () => {
  it('email のない古い users テーブルでも起動でき、列が追加される', () => {
    const db = new DatabaseSync(':memory:');
    db.exec("CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL)");
    db.prepare("INSERT INTO users (username, password_hash, role, active, created_at) VALUES ('old', ?, 'admin', 1, '2026-01-01')").run(hashPassword('old-password-1'));
    const { app } = setup2({}, db);
    expect((db.prepare('PRAGMA table_info(users)').all() as { name: string }[]).some((c) => c.name === 'email')).toBe(true);
    app.addUser('new-user', 'password-12345', 'manager', 'm@example.com');
    expect((db.prepare("SELECT email FROM users WHERE username = 'old'").get() as { email: unknown }).email).toBeNull();
  });
});
