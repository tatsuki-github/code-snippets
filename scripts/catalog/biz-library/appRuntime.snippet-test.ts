import { DatabaseSync } from 'node:sqlite';
import { describe, expect, it } from 'vitest';
import { createApp, hashPassword, schemaSql, SpecError, verifyPassword, type AppSpec } from './appRuntime';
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
    async raw(method: string, path: string, init: { json?: unknown; form?: Record<string, string>; headers?: Record<string, string>; csrf?: boolean } = {}) {
      const headers: Record<string, string> = { host: 'app.test', ...(origin ? { origin } : {}), ...(sid ? { cookie: `sid=${sid}` } : {}), ...(method !== 'GET' && init.csrf !== false && csrf ? { 'x-csrf-token': csrf } : {}), ...init.headers };
      let body: string | undefined;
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
const as = async (app: ReturnType<typeof setup>['app'], user: string, role: string) => {
  try { app.addUser(user, 'password-12345', role); } catch (e) { if (!/UNIQUE/.test(String(e))) throw e; }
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
