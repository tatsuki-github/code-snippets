import { DatabaseSync } from 'node:sqlite';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createApp, hashPassword, schemaSql, SpecError, verifyPassword, type AppOptions, type AppSpec, type OutboxMessage } from './appRuntime';
import { checkFile, contentDisposition, safeFilename } from './appFiles';
import { normalizeEmail, validatePassword } from './appAccounts';
import { base32Decode, base32Encode, hotp, matchTotp, newRecoveryCode, normalizeRecovery, openSecret, otpauthUri, sealSecret, totp } from './appMfa';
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
      const body = text && res.headers.get('content-type')?.includes('json') ? JSON.parse(text) : text;
      if (body && typeof body === 'object' && typeof body.csrf === 'string' && res.status === 200) csrf = body.csrf; // ブラウザと同じく、応答のトークンを使う（多要素認証の完了でセッションが切り替わる）
      return { status: res.status, body, res };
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
    expect((await c.api('GET', '/api/me')).body.user).toEqual({ id: 1, username: 'admin', role: 'admin', mustChange: false });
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
    expect(m).toEqual({ kind: 'notification', to: { username: 'mg1', email: 'mg1@example.com', role: 'manager' }, subject: '[購入申請] 購入申請', body: `ed1 が「備品」を申請しました（ID ${p.id}）`, link: `https://app.example.com/app/purchase/${p.id}` });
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


// ======== ユーザー管理・パスワード再設定 ========
function setup3(extra: Partial<AppOptions> = {}, db = new DatabaseSync(':memory:')) {
  const sent: OutboxMessage[] = [];
  const app = createApp({ spec, db, secret: SECRET, adminPassword: 'admin-password-1', baseUrl: 'https://app.example.com', deliver: (m) => void sent.push(m), ...extra });
  return { app, db, sent };
}
const admin = async (app: ReturnType<typeof setup3>['app']) => {
  const c = client(app);
  await c.login();
  return c;
};
const mkUser = async (c: ReturnType<typeof client>, body: Record<string, unknown>) => c.api('POST', '/api/users', { password: 'Tmp-password-1', role: 'viewer', ...body });
const token = (sent: OutboxMessage[], i = -1) => /token=([0-9a-f]{64})$/.exec(sent.at(i)!.link)![1]!;
const asked = async (app: ReturnType<typeof setup3>['app'], identifier: string) => {
  const r = await client(app).api('POST', '/api/password-reset/request', { identifier }, false);
  return r;
};

describe('パスワードの規則（appAccounts）', () => {
  it('長さ・制御文字・ユーザー名と同じ・よくある値・繰り返しを拒否し、よい値は通す', () => {
    expect(validatePassword('short', 'bob')).toMatch(/10/);
    expect(validatePassword('x'.repeat(201), 'bob')).toMatch(/200/);
    expect(validatePassword('あいうえおかきくけこ', 'bob')).toBeNull(); // 文字数で数える（バイト数ではない）
    expect(validatePassword('abcdefghij\u0000k', 'bob')).toMatch(/使えない/);
    expect(validatePassword('Tanaka.Taro-01', 'tanaka.taro-01')).toMatch(/ユーザー名/);
    expect(validatePassword('Password1234', 'bob')).toMatch(/推測/);
    expect(validatePassword('PASSWORD123', 'bob')).toMatch(/推測/); // 大文字小文字を区別しない
    expect(validatePassword('aaaaaaaaaaaa', 'bob')).toMatch(/繰り返し/);
    expect(validatePassword('abababababab', 'bob')).toMatch(/繰り返し/);
    expect(validatePassword(12345678901, 'bob')).toMatch(/入力/);
    expect(validatePassword(undefined, 'bob')).toMatch(/入力/);
    expect(validatePassword('correct-horse-battery', 'bob')).toBeNull();
  });
  it('メールアドレス: 小文字にそろえ、不正な形式を拒否し、空は null', () => {
    expect(normalizeEmail('  Tanaka@Example.COM ')).toEqual({ ok: true, value: 'tanaka@example.com' });
    expect(normalizeEmail('')).toEqual({ ok: true, value: null });
    expect(normalizeEmail(undefined)).toEqual({ ok: true, value: null });
    for (const bad of ['a@b', 'a b@c.com', '<x>@y.com', 'a@b.c"', 123, `${'a'.repeat(250)}@x.com`]) expect(normalizeEmail(bad), String(bad)).toEqual({ ok: false });
  });
});

describe('ユーザー管理（API）', () => {
  it('管理者以外は一覧も作成も更新もできない。一覧にパスワードのハッシュは含まれない', async () => {
    const { app } = setup3();
    const adm = await admin(app);
    const ed = await as(app, 'clerk1', 'clerk');
    for (const [m, path, body] of [['GET', '/api/users'], ['POST', '/api/users', { username: 'x1234', role: 'viewer', password: 'Tmp-password-1' }], ['GET', '/api/users/1'], ['PUT', '/api/users/1', { role: 'viewer' }], ['POST', '/api/users/1/password', { password: 'Tmp-password-1' }], ['POST', '/api/users/1/send-reset', {}]] as const) {
      expect((await ed.api(m, path, body)).status, `${m} ${path}`).toBe(403);
    }
    expect((await client(app).api('GET', '/api/users')).status).toBe(401);
    const list = await adm.api('GET', '/api/users');
    expect(list.status).toBe(200);
    expect(JSON.stringify(list.body)).not.toMatch(/password_hash|scrypt\$/);
    expect(list.body.items[0]).toEqual({ id: 1, username: 'admin', role: 'admin', email: null, active: true, must_change: false, created_at: expect.any(String), mfa: false });
    expect((await adm.api('POST', '/api/users', { username: 'x1234', role: 'viewer', password: 'Tmp-password-1' }, false)).status).toBe(403); // CSRF
  });
  it('作成: 入力の検査・重複（ユーザー名・メールの大文字小文字）', async () => {
    const { app } = setup3();
    const adm = await admin(app);
    const r = await mkUser(adm, { username: 'a b', role: 'nobody', email: 'not-mail', password: 'short' });
    expect(r.status).toBe(422);
    expect(Object.keys(r.body.error.fields).sort()).toEqual(['email', 'password', 'role', 'username']);
    expect((await mkUser(adm, { username: 'taro', password: 'taro' })).body.error.fields.password).toBeDefined();
    expect((await mkUser(adm, { username: 'taro', password: 'Taro.Taro.1', email: 'Taro@Example.com' })).status).toBe(201);
    const dupName = await mkUser(adm, { username: 'taro' });
    expect(dupName.status).toBe(409);
    expect((await mkUser(adm, { username: 'jiro', email: 'taro@example.COM' })).body.error.fields.email).toMatch(/すでに/);
    expect((await mkUser(adm, { username: 'jiro', email: ' ' })).status).toBe(201); // 空のメールは「なし」
    expect(((await adm.api('GET', '/api/users')).body.items as { email: string | null }[]).map((u) => u.email)).toEqual([null, 'taro@example.com', null]); // 小文字で保存
  });
  it('管理者が作ったユーザーは最初のログインでパスワードの変更を求められ、変更するまで他は使えない', async () => {
    const { app } = setup3();
    const adm = await admin(app);
    const created = await mkUser(adm, { username: 'newbie', role: 'clerk' });
    expect(created.body).toMatchObject({ username: 'newbie', must_change: true, active: true });
    const n = client(app);
    expect((await n.login('newbie', 'Tmp-password-1')).status).toBe(200);
    expect((await n.api('GET', '/api/me')).body.user.mustChange).toBe(true);
    for (const path of ['/api/item', '/api/meta', '/api/notifications', '/api/users']) {
      const r = await n.api('GET', path);
      expect([r.status, r.body.error.code], path).toEqual([403, 'password_change_required']);
    }
    expect((await n.api('POST', '/api/item', { sku: 'A', name: 'x' })).body.error.code).toBe('password_change_required');
    const page = await n.raw('GET', '/app/item');
    expect([page.status, page.headers.get('location')]).toEqual([303, '/app/password']);
    expect((await n.raw('GET', '/app')).headers.get('location')).toBe('/app/password');
    expect((await n.raw('GET', '/app/password')).status).toBe(200);
    expect((await n.api('POST', '/api/me/password', { current: 'Tmp-password-1', password: 'My-own-secret-9' })).status).toBe(200);
    expect((await n.api('GET', '/api/item')).status).toBe(200);
    expect((await n.api('GET', '/api/me')).body.user.mustChange).toBe(false);
    // 変更しなくてよいユーザーも作れる
    await mkUser(adm, { username: 'steady', must_change: false });
    const st = client(app);
    await st.login('steady', 'Tmp-password-1');
    expect((await st.api('GET', '/api/item')).status).toBe(200);
  });
  it('更新: 役割・メール・有効/無効。自分自身の役割変更・無効化は 409', async () => {
    const { app } = setup3();
    const adm = await admin(app);
    const u = (await mkUser(adm, { username: 'taro', must_change: false })).body;
    expect((await adm.api('PUT', `/api/users/${u.id}`, { role: 'clerk', email: 'taro@example.com' })).body).toMatchObject({ role: 'clerk', email: 'taro@example.com' });
    expect((await adm.api('PUT', `/api/users/${u.id}`, { role: 'nobody' })).body.error.fields.role).toBeDefined();
    expect((await adm.api('PUT', `/api/users/${u.id}`, { email: 'bad' })).status).toBe(422);
    expect((await adm.api('PUT', `/api/users/${u.id}`, { active: 'yes' })).status).toBe(422);
    expect((await adm.api('PUT', `/api/users/${u.id}`, { email: null })).body.email).toBeNull(); // メールを消す
    expect((await adm.api('PUT', `/api/users/${u.id}`, {})).status).toBe(200); // 変更なし
    expect((await adm.api('PUT', '/api/users/999', { role: 'viewer' })).status).toBe(404);
    expect((await adm.api('PUT', '/api/users/abc', { role: 'viewer' })).status).toBe(404);
    for (const patch of [{ role: 'viewer' }, { active: false }]) {
      const self = await adm.api('PUT', '/api/users/1', patch);
      expect([self.status, self.body.error.code]).toEqual([409, 'self']);
    }
    expect((await adm.api('PUT', '/api/users/1', { email: 'admin@example.com' })).status).toBe(200); // 自分のメールは変えられる
  });
  it('役割を変えた・無効化したユーザーのログインは解除され、無効なユーザーはログインできない。再有効化できる', async () => {
    const { app } = setup3();
    const adm = await admin(app);
    const u = (await mkUser(adm, { username: 'taro', must_change: false })).body;
    const t = client(app);
    await t.login('taro', 'Tmp-password-1');
    expect((await t.api('POST', '/api/item', { sku: 'A', name: 'x' })).status).toBe(403); // viewer
    await adm.api('PUT', `/api/users/${u.id}`, { role: 'clerk' });
    expect((await t.api('GET', '/api/me')).status).toBe(401); // 役割の変更でログインし直し
    await t.login('taro', 'Tmp-password-1');
    expect((await t.api('PUT', '/api/item/1', { revision: 1 })).status).toBe(404); // clerk は更新できる（データがないだけ）
    await adm.api('PUT', `/api/users/${u.id}`, { active: false });
    expect((await t.api('GET', '/api/me')).status).toBe(401);
    expect((await client(app).login('taro', 'Tmp-password-1')).status).toBe(401);
    await adm.api('PUT', `/api/users/${u.id}`, { active: true });
    expect((await client(app).login('taro', 'Tmp-password-1')).status).toBe(200);
  });
  it('最後の管理者を失わない: 互いに無効化しようとした 2 人の管理者のうち、片方だけが成功する', async () => {
    const { app } = setup3();
    const a = await admin(app);
    const b2 = (await mkUser(a, { username: 'admin2', role: 'admin', must_change: false })).body;
    const b = client(app);
    await b.login('admin2', 'Tmp-password-1');
    const [r1, r2] = await Promise.all([a.api('PUT', `/api/users/${b2.id}`, { active: false }), b.api('PUT', '/api/users/1', { active: false })]);
    expect([r1.status, r2.status].sort()).toEqual([200, 409]);
    const failed = [r1, r2].find((r) => r.status === 409)!;
    expect(failed.body.error.code).toBe('last_admin');
    expect(((await (r1.status === 200 ? a : b).api('GET', '/api/users')).body.items as { role: string; active: boolean }[]).filter((u) => u.role === 'admin' && u.active)).toHaveLength(1);
  });
  it('一時パスワードの設定: 規則に合わなければ 422、自分には使えない、設定すると相手のログインが解除され変更が必要になる', async () => {
    const { app } = setup3();
    const adm = await admin(app);
    const u = (await mkUser(adm, { username: 'taro', must_change: false })).body;
    const t = client(app);
    await t.login('taro', 'Tmp-password-1');
    expect((await adm.api('POST', `/api/users/${u.id}/password`, { password: 'weak' })).status).toBe(422);
    expect((await adm.api('POST', `/api/users/${u.id}/password`, { password: 'taro' })).body.error.fields.password).toBeDefined();
    expect((await adm.api('POST', '/api/users/1/password', { password: 'Another-pass-99' })).body.error.code).toBe('self');
    expect((await adm.api('POST', '/api/users/999/password', { password: 'Another-pass-99' })).status).toBe(404);
    expect((await adm.api('POST', `/api/users/${u.id}/password`, { password: 'Temp-for-taro-7' })).status).toBe(200);
    expect((await t.api('GET', '/api/me')).status).toBe(401); // いまのログインは解除
    expect((await client(app).login('taro', 'Tmp-password-1')).status).toBe(401); // 古いパスワードは使えない
    const again = client(app);
    expect((await again.login('taro', 'Temp-for-taro-7')).status).toBe(200);
    expect((await again.api('GET', '/api/me')).body.user.mustChange).toBe(true);
  });
  it('監査ログ: 誰が何をしたかは残り、パスワードやトークンは残らない', async () => {
    const { app, db, sent } = setup3();
    const adm = await admin(app);
    const u = (await mkUser(adm, { username: 'taro', email: 'taro@example.com', password: 'Secret-pass-123' })).body;
    await adm.api('PUT', `/api/users/${u.id}`, { role: 'clerk' });
    await adm.api('POST', `/api/users/${u.id}/password`, { password: 'Another-secret-77' });
    await adm.api('POST', `/api/users/${u.id}/send-reset`, {});
    await app.flushOutbox();
    const rows = db.prepare("SELECT username, action, entity, record_id, detail FROM audit WHERE entity = 'users' ORDER BY id").all() as { username: string; action: string; record_id: number; detail: string | null }[];
    expect(rows.map((r) => `${r.username}:${r.action}:${r.record_id}`)).toEqual([`admin:user_create:${u.id}`, `admin:user_update:${u.id}`, `admin:password_set:${u.id}`, `admin:password_reset_sent:${u.id}`]);
    const all = JSON.stringify(db.prepare('SELECT * FROM audit').all());
    for (const secret of ['Secret-pass-123', 'Another-secret-77', token(sent), 'scrypt$']) expect(all, secret).not.toContain(secret);
  });
});

describe('パスワード変更（本人）', () => {
  it('現在のパスワード・規則・同じ値の検査。失敗が続くとロックされる', async () => {
    const { app } = setup3();
    const c = await as(app, 'taro1', 'clerk');
    const r = await c.api('POST', '/api/me/password', { current: 'wrong-password-1', password: 'New-password-123' });
    expect([r.status, r.body.error.fields.current]).toEqual([422, '現在のパスワードが違います']);
    expect((await c.api('POST', '/api/me/password', { current: 'password-12345', password: 'short' })).body.error.fields.password).toMatch(/10/);
    expect((await c.api('POST', '/api/me/password', { current: 'password-12345', password: 'password-12345' })).body.error.fields.password).toMatch(/同じ/);
    expect((await c.api('POST', '/api/me/password', { current: 'password-12345', password: 'taro1' })).status).toBe(422);
    expect((await c.api('POST', '/api/me/password', { password: 'New-password-123' })).status).toBe(422); // current なし
    expect((await c.api('POST', '/api/me/password', { current: 'password-12345', password: 'New-password-123' }, false)).status).toBe(403); // CSRF
    expect((await client(app).api('POST', '/api/me/password', { current: 'x', password: 'y' })).status).toBe(401);
    for (let i = 0; i < 4; i++) await c.api('POST', '/api/me/password', { current: 'wrong-password-1', password: 'New-password-123' }); // 計 5 回の失敗
    const locked = await c.api('POST', '/api/me/password', { current: 'password-12345', password: 'New-password-123' });
    expect([locked.status, locked.body.error.code]).toEqual([429, 'locked']); // 正しくてもロック
  });
  it('変更するとほかのセッションは解除され、いまのセッションは残る。古いパスワードは使えない', async () => {
    const { app, db } = setup3();
    const a = await as(app, 'taro1', 'clerk');
    const other = client(app);
    await other.login('taro1', 'password-12345');
    expect((await a.api('POST', '/api/me/password', { current: 'password-12345', password: 'New-password-123' })).status).toBe(200);
    expect((await a.api('GET', '/api/me')).status).toBe(200);
    expect((await other.api('GET', '/api/me')).status).toBe(401);
    expect((await client(app).login('taro1', 'password-12345')).status).toBe(401);
    expect((await client(app).login('taro1', 'New-password-123')).status).toBe(200);
    expect((db.prepare("SELECT COUNT(*) AS n FROM audit WHERE action = 'password_change' AND username = 'taro1'").get() as { n: number }).n).toBe(1);
    expect(JSON.stringify(db.prepare('SELECT * FROM audit').all())).not.toContain('New-password-123');
  });
});

describe('パスワードの再設定（メール）', () => {
  it('依頼 → 送信待ち → メール送信 → 設定。リンクは baseUrl から作り、送信後は DB から消える', async () => {
    const { app, db, sent } = setup3();
    await as(app, 'taro1', 'clerk', 'Taro@Example.com');
    const r = await asked(app, 'taro1');
    expect([r.status, r.body]).toEqual([200, { ok: true }]);
    const row = db.prepare("SELECT kind, sensitive, status, email FROM outbox WHERE kind = 'password_reset'").get() as Record<string, unknown>;
    expect(row).toEqual({ kind: 'password_reset', sensitive: 1, status: 'pending', email: 'taro@example.com' });
    await app.flushOutbox();
    expect(sent).toHaveLength(1);
    expect(sent[0]).toMatchObject({ kind: 'password_reset', to: { username: 'taro1', email: 'taro@example.com', role: 'clerk' }, subject: '[在庫管理] パスワードの再設定' });
    expect(sent[0]!.link).toMatch(/^https:\/\/app\.example\.com\/reset\?token=[0-9a-f]{64}$/);
    expect(sent[0]!.body).toContain('30 分以内');
    // 送れたら、トークン入りのリンクは DB に残らない。DB に保存されるのはハッシュだけ
    const t = token(sent);
    expect(JSON.stringify(db.prepare('SELECT * FROM outbox').all())).not.toContain(t);
    for (const table of ['password_resets', 'users', 'sessions', 'audit']) expect(JSON.stringify(db.prepare(`SELECT * FROM ${table}`).all()), table).not.toContain(t);
    const set = await client(app).api('POST', '/api/password-reset/confirm', { token: t, password: 'Brand-new-pass-1' }, false);
    expect(set.status).toBe(200);
    expect((await client(app).login('taro1', 'Brand-new-pass-1')).status).toBe(200);
  });
  it('ユーザーの有無・メールの有無・無効にかかわらず応答は同じで、該当しなければメールは作られない', async () => {
    const { app, db } = setup3();
    await as(app, 'withmail', 'clerk', 'a@example.com');
    await as(app, 'nomail', 'clerk');
    await as(app, 'gone', 'clerk', 'gone@example.com');
    db.exec("UPDATE users SET active = 0 WHERE username = 'gone'");
    const results = [];
    for (const id of ['withmail', 'nomail', 'gone', 'ghost', 'ghost@example.com', "' OR 1=1 --", '', 'x'.repeat(1000), 'GONE@example.com']) results.push(JSON.stringify(await asked(app, id).then((r) => [r.status, r.body])));
    expect(new Set(results).size).toBe(1);
    expect((db.prepare('SELECT COUNT(*) AS n FROM outbox').get() as { n: number }).n).toBe(1);
    expect((await client(app).api('POST', '/api/password-reset/request', {}, false)).status).toBe(200);
    expect((await client(app).api('POST', '/api/password-reset/request', { identifier: ['a'] }, false)).status).toBe(200);
  });
  it('メールアドレスでも依頼できる（大文字小文字は区別しない）', async () => {
    const { app, db } = setup3();
    await as(app, 'taro1', 'clerk', 'taro@example.com');
    await asked(app, 'TARO@Example.com');
    expect((db.prepare("SELECT username FROM outbox WHERE kind = 'password_reset'").get() as { username: string }).username).toBe('taro1');
  });
  it('依頼は同じ相手に 15 分で 3 回まで（超えた分はメールを作らない）。新しい依頼で古いリンクは使えなくなる', async () => {
    const { app, db, sent } = setup3();
    await as(app, 'taro1', 'clerk', 'taro@example.com');
    for (let i = 0; i < 5; i++) await asked(app, 'taro1');
    expect((db.prepare("SELECT COUNT(*) AS n FROM outbox WHERE kind = 'password_reset'").get() as { n: number }).n).toBe(3);
    await app.flushOutbox();
    expect(sent).toHaveLength(3);
    const [t1, , t3] = sent.map((m) => /token=([0-9a-f]{64})/.exec(m.link)![1]!);
    expect((await client(app).api('POST', '/api/password-reset/confirm', { token: t1, password: 'Brand-new-pass-1' }, false)).body.error.code).toBe('invalid_token'); // 古いリンク
    expect((await client(app).api('POST', '/api/password-reset/confirm', { token: t3, password: 'Brand-new-pass-1' }, false)).status).toBe(200);
  });
  it('リンクは 1 回だけ・期限つき。規則に合わないパスワードではリンクを使い切らない', async () => {
    const { app, db, sent } = setup3();
    await as(app, 'taro1', 'clerk', 'taro@example.com');
    await asked(app, 'taro1');
    await app.flushOutbox();
    const t = token(sent);
    const confirm = (tk: unknown, password: unknown) => client(app).api('POST', '/api/password-reset/confirm', { token: tk, password }, false);
    const weak = await confirm(t, 'short');
    expect([weak.status, weak.body.error.fields.password]).toEqual([422, expect.stringMatching(/10/)]);
    expect((await confirm(t, 'taro1')).status).toBe(422);
    for (const bad of ['', 'abc', t.toUpperCase(), `${t}0`, "' OR 1=1 --", null, 123, ['x'], { a: 1 }]) expect((await confirm(bad, 'Brand-new-pass-1')).body.error.code, String(bad)).toBe('invalid_token');
    expect((await confirm(t, 'Brand-new-pass-1')).status).toBe(200);
    const reuse = await confirm(t, 'Another-pass-2222');
    expect([reuse.status, reuse.body.error.code]).toEqual([400, 'invalid_token']);
    expect((await client(app).login('taro1', 'Brand-new-pass-1')).status).toBe(200); // 2 回目は反映されていない
    // 期限切れ
    await asked(app, 'taro1');
    await app.flushOutbox();
    db.exec('UPDATE password_resets SET expires_at = 1');
    expect((await confirm(token(sent), 'Third-new-pass-333')).body.error.code).toBe('invalid_token');
    expect((await client(app).api('GET', `/reset?token=${token(sent)}`)).status).toBe(200); // 画面は出るが…
    expect(await (await client(app).raw('GET', `/reset?token=${token(sent)}`)).text()).toContain('リンクが無効か、期限が切れています');
  });
  it('設定すると全セッションが解除され、ログインのロックも解ける。要パスワード変更の状態も解ける', async () => {
    const { app, sent } = setup3();
    const adm = await admin(app);
    await mkUser(adm, { username: 'taro1', email: 'taro@example.com', must_change: true });
    const t = client(app);
    await t.login('taro1', 'Tmp-password-1');
    for (let i = 0; i < 5; i++) await client(app).login('taro1', 'wrong-password-1');
    expect((await client(app).login('taro1', 'Tmp-password-1')).status).toBe(429); // ロック中
    await asked(app, 'taro1');
    await app.flushOutbox();
    expect((await client(app).api('POST', '/api/password-reset/confirm', { token: token(sent), password: 'Brand-new-pass-1' }, false)).status).toBe(200);
    expect((await t.api('GET', '/api/me')).status).toBe(401);
    const n = client(app);
    expect((await n.login('taro1', 'Brand-new-pass-1')).status).toBe(200); // ロックが解けている
    expect((await n.api('GET', '/api/item')).status).toBe(200); // 変更済みなので制限なし
  });
  it('無効にされたユーザーのリンクは使えない', async () => {
    const { app, sent } = setup3();
    const adm = await admin(app);
    const u = (await mkUser(adm, { username: 'taro1', email: 'taro@example.com' })).body;
    await asked(app, 'taro1');
    await app.flushOutbox();
    await adm.api('PUT', `/api/users/${u.id}`, { active: false });
    expect((await client(app).api('POST', '/api/password-reset/confirm', { token: token(sent), password: 'Brand-new-pass-1' }, false)).body.error.code).toBe('invalid_token');
  });
  it('管理者による再設定メールの送信: 条件を満たさなければ 409', async () => {
    const { app, db, sent } = setup3();
    const adm = await admin(app);
    const withMail = (await mkUser(adm, { username: 'taro1', email: 'taro@example.com' })).body;
    const noMail = (await mkUser(adm, { username: 'jiro1' })).body;
    expect((await adm.api('POST', `/api/users/${noMail.id}/send-reset`, {})).body.error.code).toBe('no_email');
    expect((await adm.api('POST', '/api/users/999/send-reset', {})).status).toBe(404);
    expect((await adm.api('POST', `/api/users/${withMail.id}/send-reset`, {})).status).toBe(200);
    await app.flushOutbox();
    expect(sent.at(-1)).toMatchObject({ kind: 'password_reset', to: { username: 'taro1' } });
    await adm.api('PUT', `/api/users/${withMail.id}`, { active: false });
    expect((await adm.api('POST', `/api/users/${withMail.id}/send-reset`, {})).body.error.code).toBe('inactive');
    expect((db.prepare("SELECT COUNT(*) AS n FROM outbox WHERE kind = 'password_reset'").get() as { n: number }).n).toBe(1);
  });
  it('招待: パスワードを決めずに作り、メールのリンクから本人が設定する', async () => {
    const { app, sent } = setup3();
    const adm = await admin(app);
    expect((await adm.api('POST', '/api/users', { username: 'guest1', role: 'viewer', invite: true })).body.error.fields.email).toMatch(/必要/);
    const r = await adm.api('POST', '/api/users', { username: 'guest1', role: 'viewer', email: 'guest@example.com', invite: true });
    expect(r.status).toBe(201);
    await app.flushOutbox();
    expect(sent.at(-1)).toMatchObject({ kind: 'invite', subject: '[在庫管理] 利用開始のご案内', to: { email: 'guest@example.com' } });
    expect(sent.at(-1)!.body).toContain('72 時間以内');
    expect((await client(app).login('guest1', 'Tmp-password-1')).status).toBe(401); // 誰も知らないパスワード
    expect((await client(app).api('POST', '/api/password-reset/confirm', { token: token(sent), password: 'Guest-chosen-pass-1' }, false)).status).toBe(200);
    expect((await client(app).login('guest1', 'Guest-chosen-pass-1')).status).toBe(200);
  });
  it('deliver か baseUrl がなければ、再設定・招待の機能は使えない（Host ヘッダーからはリンクを作らない）', async () => {
    for (const extra of [{ baseUrl: undefined }, { deliver: undefined }]) {
      const { app, db } = setup3(extra);
      await as(app, 'taro1', 'clerk', 'taro@example.com');
      const adm = await admin(app);
      expect((await asked(app, 'taro1')).status).toBe(404);
      expect((await client(app).raw('GET', '/forgot')).status).toBe(404);
      expect((await client(app).raw('POST', '/forgot', { form: { identifier: 'taro1' }, csrf: false })).status).toBe(404);
      expect(await (await client(app).raw('GET', '/login')).text()).not.toContain('/forgot');
      const inv = await adm.api('POST', '/api/users', { username: 'guest1', role: 'viewer', email: 'g@example.com', invite: true });
      expect([inv.status, inv.body.error.code]).toEqual([409, 'no_mailer']);
      const u = ((await adm.api('GET', '/api/users')).body.items as { username: string; id: number }[]).find((x) => x.username === 'taro1')!;
      expect((await adm.api('POST', `/api/users/${u.id}/send-reset`, {})).body.error.code).toBe('no_mailer');
      expect((db.prepare('SELECT COUNT(*) AS n FROM outbox').get() as { n: number }).n).toBe(0);
    }
    // 該当なしの確認: Host ヘッダーを偽装しても、リンクは baseUrl のまま
    const { app, sent } = setup3();
    await as(app, 'taro1', 'clerk', 'taro@example.com');
    await app.handle(new Request('http://evil.example.com/api/password-reset/request', { method: 'POST', headers: { host: 'evil.example.com', 'content-type': 'application/json' }, body: JSON.stringify({ identifier: 'taro1' }) }));
    await app.flushOutbox();
    expect(sent.at(-1)!.link.startsWith('https://app.example.com/reset?token=')).toBe(true);
  });
  it('他サイトの Origin からの依頼・設定は 403', async () => {
    const { app } = setup3();
    for (const [path, body] of [['/api/password-reset/request', { identifier: 'x' }], ['/api/password-reset/confirm', { token: 'x', password: 'y' }]] as const) {
      const r = await app.handle(new Request(`http://app.test${path}`, { method: 'POST', headers: { host: 'app.test', origin: 'https://evil.example.com', 'content-type': 'application/json' }, body: JSON.stringify(body) }));
      expect(r.status, path).toBe(403);
    }
  });
  it('送れなかった（失敗した）メールのトークン入りリンクも、期限が過ぎれば DB から消える', async () => {
    const { app, db } = setup3({ deliver: () => { throw new Error('SMTP down'); } });
    await as(app, 'taro1', 'clerk', 'taro@example.com');
    await asked(app, 'taro1');
    await app.flushOutbox();
    expect((db.prepare("SELECT status, link FROM outbox WHERE kind = 'password_reset'").get() as { status: string; link: string })).toMatchObject({ status: 'failed', link: expect.stringContaining('token=') });
    db.exec("UPDATE outbox SET created_at = '2020-01-01T00:00:00.000Z'");
    await app.flushOutbox();
    expect((db.prepare("SELECT link, body FROM outbox WHERE kind = 'password_reset'").get() as { link: string; body: string })).toEqual({ link: '[削除済み]', body: '[削除済み]' });
  });
});

describe('管理画面（ユーザー・パスワード）', () => {
  const page = async (c: ReturnType<typeof client>, path: string) => (await c.raw('GET', path)).text();
  const post = (app: ReturnType<typeof setup3>['app'], c: ReturnType<typeof client> | null, path: string, form: Record<string, string>, csrf?: string) =>
    app.handle(new Request(`http://app.test${path}`, { method: 'POST', headers: { host: 'app.test', ...(c ? { cookie: `sid=${c.sid}` } : {}), 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ ...(csrf ? { _csrf: csrf } : {}), ...form }).toString() }));
  const csrfOf = (html: string) => /name="_csrf" value="([0-9a-f]+)"/.exec(html)![1]!;

  it('ログイン画面に「パスワードを忘れた方」が出る（メールを出せる構成のときだけ）', async () => {
    expect(await (await client(setup3().app).raw('GET', '/login')).text()).toContain('href="/forgot"');
    expect(await (await client(setup3({ deliver: undefined }).app).raw('GET', '/login')).text()).not.toContain('/forgot');
  });
  it('再設定の画面: 依頼は同じ文面。リンクの画面は同一オリジン以外へ referrer を送らず、有効なときだけ入力欄が出る', async () => {
    const { app, sent } = setup3();
    await as(app, 'taro1', 'clerk', 'taro@example.com');
    const known = await (await post(app, null, '/forgot', { identifier: 'taro1' })).text();
    const unknown = await (await post(app, null, '/forgot', { identifier: 'ghost' })).text();
    expect(known).toBe(unknown);
    expect(known).toContain('登録されている場合は');
    await app.flushOutbox();
    const t = token(sent);
    const ok = await client(app).raw('GET', `/reset?token=${t}`);
    // no-referrer にはしない（ブラウザが送信時の Origin を null にし、Origin の検査でフォームが拒否されるため）
    expect(ok.headers.get('referrer-policy')).toBe('same-origin');
    for (const origin of ['null', 'https://evil.example.com']) {
      const r = await app.handle(new Request('http://app.test/reset', { method: 'POST', headers: { host: 'app.test', origin, 'content-type': 'application/x-www-form-urlencoded' }, body: `token=${t}&password=Brand-new-pass-1` }));
      expect(r.status, origin).toBe(403);
    }
    const html = await ok.text();
    expect(html).toContain(`name="token" value="${t}"`);
    expect(html).toContain('autocomplete="new-password"');
    expect(await (await client(app).raw('GET', `/reset?token=${'0'.repeat(64)}`)).text()).not.toContain('name="token"');
    const weak = await post(app, null, '/reset', { token: t, password: 'short' });
    expect(weak.status).toBe(422);
    expect(await weak.text()).toContain(`name="token" value="${t}"`); // リンクはまだ使える
    const done = await post(app, null, '/reset', { token: t, password: 'Brand-new-pass-1' });
    expect(await done.text()).toContain('パスワードを設定しました');
    const again = await post(app, null, '/reset', { token: t, password: 'Another-pass-2222' });
    expect(again.status).toBe(400);
    expect(await again.text()).toContain('リンクが無効か、期限が切れています');
  });
  it('ユーザー一覧・追加・編集・一時パスワード・再設定メール（画面）', async () => {
    const { app, sent } = setup3();
    const adm = await admin(app);
    let html = await page(adm, '/app/users');
    expect(html).toContain('<h1>ユーザー</h1>');
    expect(html).toContain('href="/app/users/1">admin</a>');
    const csrf = csrfOf(html);
    html = await page(adm, '/app/users/new');
    expect(html).toContain('招待メールを送る');
    const bad = await post(app, adm, '/app/users', { username: 'a b', role: '', password: 'short' }, csrf);
    expect(bad.status).toBe(422);
    const badHtml = await bad.text();
    expect(badHtml).toContain('role="alert"');
    expect(badHtml).toContain('aria-invalid="true"');
    const created = await post(app, adm, '/app/users', { username: 'taro1', role: 'clerk', email: 'taro@example.com', password: 'Tmp-password-123' }, csrf);
    expect(created.status).toBe(303);
    const loc = created.headers.get('location')!;
    html = await page(adm, loc);
    expect(html).toContain('ユーザー: taro1');
    expect(html).toContain('再設定のメールを送る');
    expect(html).toContain('<option value="clerk" selected>');
    expect((await post(app, adm, `${loc}`, { role: 'viewer', email: 'taro@example.com', active: 'true' }, csrf)).headers.get('location')).toBe(`${loc}?done=1`);
    // チェックを外して送る（active なし）と無効になる
    expect((await post(app, adm, `${loc}`, { role: 'viewer', email: 'taro@example.com' }, csrf)).status).toBe(303);
    expect((await adm.api('GET', `/api/users/2`)).body.active).toBe(false);
    await post(app, adm, `${loc}`, { role: 'viewer', email: 'taro@example.com', active: 'true' }, csrf);
    expect(await page(adm, `${loc}?done=1`)).toContain('保存しました');
    expect((await post(app, adm, `${loc}/password`, { password: 'short' }, csrf)).status).toBe(422);
    expect((await post(app, adm, `${loc}/password`, { password: 'Temp-for-taro-7', must_change: 'true' }, csrf)).headers.get('location')).toBe(`${loc}?done=pw`);
    expect((await post(app, adm, `${loc}/send-reset`, {}, csrf)).headers.get('location')).toBe(`${loc}?done=mail`);
    await app.flushOutbox();
    expect(sent.at(-1)).toMatchObject({ kind: 'password_reset' });
    expect((await post(app, adm, `${loc}`, { role: 'viewer' }, 'wrong')).status).toBe(403); // CSRF
    expect((await adm.raw('GET', '/app/users/999')).status).toBe(404);
    // 招待（画面）
    const inv = await post(app, adm, '/app/users', { username: 'guest1', role: 'viewer', email: 'g@example.com', invite: 'true' }, csrf);
    expect(inv.status).toBe(303);
    await app.flushOutbox();
    expect(sent.at(-1)).toMatchObject({ kind: 'invite' });
  });
  it('自分の編集画面: 役割と有効はそのまま（送られない）、パスワードは「パスワード変更」へ案内。メールは変えられる', async () => {
    const { app } = setup3();
    const adm = await admin(app);
    const html = await page(adm, '/app/users/1');
    expect(html).toMatch(/<select id="u-role" name="role" required disabled>/);
    expect(html).toContain('自分のパスワードは「パスワード変更」から');
    expect(html).not.toContain('一時パスワードを設定</button>'); // 自分には一時パスワードの設定を出さない
    expect(html).toMatch(/<input type="checkbox" name="active" value="true" checked disabled>/);
    const csrf = csrfOf(html);
    expect((await post(app, adm, '/app/users/1', { email: 'admin@example.com' }, csrf)).status).toBe(303);
    expect(((await adm.api('GET', '/api/users/1')).body)).toMatchObject({ role: 'admin', active: true, email: 'admin@example.com' });
  });
  it('管理者以外にはユーザーの画面もリンクも出ない', async () => {
    const { app } = setup3();
    const ed = await as(app, 'clerk1', 'clerk');
    for (const path of ['/app/users', '/app/users/new', '/app/users/1']) expect((await ed.raw('GET', path)).status, path).toBe(403);
    const home = await page(ed, '/app');
    expect(home).not.toContain('href="/app/users"');
    expect(home).toContain('href="/app/password"');
    expect(await page(await admin(app), '/app')).toContain('href="/app/users"');
    expect((await post(app, ed, '/app/users', { username: 'hack1', role: 'admin', password: 'Tmp-password-123' }, csrfOf(home))).status).toBe(403);
    expect((await ed.api('GET', '/api/users')).status).toBe(403);
  });
  it('パスワード変更の画面: 初回は変更を促し、成功するとホームへ。通常は完了の表示', async () => {
    const { app } = setup3();
    const adm = await admin(app);
    await mkUser(adm, { username: 'taro1', role: 'clerk' });
    const t = client(app);
    await t.login('taro1', 'Tmp-password-1');
    let html = await page(t, '/app/password');
    expect(html).toContain('続けるには、新しいパスワードに変更してください');
    const csrf = csrfOf(html);
    const fail = await post(app, t, '/app/password', { current: 'wrong-password-1', password: 'My-own-secret-9' }, csrf);
    expect(fail.status).toBe(422);
    expect(await fail.text()).toContain('現在のパスワードが違います');
    const ok = await post(app, t, '/app/password', { current: 'Tmp-password-1', password: 'My-own-secret-9' }, csrf);
    expect([ok.status, ok.headers.get('location')]).toEqual([303, '/app']);
    expect((await t.raw('GET', '/app')).status).toBe(200);
    html = await page(t, '/app/password');
    expect(html).not.toContain('続けるには');
    const again = await post(app, t, '/app/password', { current: 'My-own-secret-9', password: 'Another-secret-10' }, csrf);
    expect(again.headers.get('location')).toBe('/app/password?done=1');
    expect(await page(t, '/app/password?done=1')).toContain('パスワードを変更しました');
  });
  it('新しい画面にも style 属性・インラインのスクリプトがなく、画面の値はエスケープされる', async () => {
    const { app, sent } = setup3();
    const adm = await admin(app);
    await mkUser(adm, { username: 'taro1', email: 'taro@example.com' });
    await asked(app, 'taro1');
    await app.flushOutbox();
    const t = client(app);
    await t.login('taro1', 'Tmp-password-1');
    const pages = [[client(app), '/login'], [client(app), '/forgot'], [client(app), `/reset?token=${token(sent)}`], [client(app), '/reset?token=bad'], [t, '/app/password'], [adm, '/app/users'], [adm, '/app/users/new'], [adm, '/app/users/2']] as const;
    for (const [c, path] of pages) {
      const html = await page(c, path);
      const skeleton = html.replace(/"[^"]*"/g, '""');
      expect(skeleton, path).not.toMatch(/<[a-z][^>]*\s(style|on\w+)=|<style|<script/i);
    }
    const reflected = await (await post(app, null, '/forgot', { identifier: '<script>alert(1)</script>' })).text();
    expect(reflected).not.toContain('alert(1)'); // 入力した値は画面に出さない
  });
});

describe('既存のデータベースの移行（ユーザー管理・再設定）', () => {
  it('前の版の users・outbox（must_change・kind・sensitive がない）でも起動でき、既存のユーザーはそのままログインできる', async () => {
    const db = new DatabaseSync(':memory:');
    db.exec("CREATE TABLE users (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL UNIQUE, password_hash TEXT NOT NULL, role TEXT NOT NULL, active INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, email TEXT)");
    db.exec("CREATE TABLE outbox (id INTEGER PRIMARY KEY AUTOINCREMENT, username TEXT NOT NULL, email TEXT, role TEXT NOT NULL, subject TEXT NOT NULL, body TEXT NOT NULL, link TEXT NOT NULL, status TEXT NOT NULL DEFAULT 'pending', attempts INTEGER NOT NULL DEFAULT 0, last_error TEXT, created_at TEXT NOT NULL, sent_at TEXT)");
    db.prepare("INSERT INTO users (username, password_hash, role, active, created_at, email) VALUES ('old', ?, 'admin', 1, '2026-01-01', 'Dup@example.com')").run(hashPassword('old-password-1'));
    db.prepare("INSERT INTO users (username, password_hash, role, active, created_at, email) VALUES ('old2', ?, 'viewer', 1, '2026-01-01', 'dup@example.com')").run(hashPassword('old-password-2')); // 大文字小文字だけ違う重複（索引は作れない）
    db.prepare("INSERT INTO outbox (username, role, subject, body, link, created_at) VALUES ('old', 'admin', 's', 'b', '/x', '2026-01-01')").run();
    const { app } = setup3({}, db);
    const cols = (t: string) => (db.prepare(`PRAGMA table_info(${t})`).all() as { name: string }[]).map((c) => c.name);
    expect(cols('users')).toEqual(expect.arrayContaining(['must_change', 'password_changed_at']));
    expect(cols('outbox')).toEqual(expect.arrayContaining(['kind', 'sensitive']));
    const c = client(app);
    expect((await c.login('old', 'old-password-1')).status).toBe(200);
    expect((await c.api('GET', '/api/item')).status).toBe(200); // must_change は 0（古いユーザーは制限なし）
    expect((await c.api('POST', '/api/users', { username: 'newbie', role: 'viewer', email: 'DUP@example.com', password: 'Tmp-password-1' })).body.error.fields.email).toMatch(/すでに/); // 索引がなくても、アプリ側で重複を拒否
    expect((db.prepare("SELECT kind FROM outbox").get() as { kind: string }).kind).toBe('notification');
  });
});


// ======== 多要素認証（TOTP） ========
const RFC_KEY = new TextEncoder().encode('12345678901234567890');
describe('TOTP の部品（appMfa）', () => {
  it('RFC 4226 付録 D の HOTP のテストベクター', () => {
    expect([0, 1, 2, 3, 4, 5, 6, 7, 8, 9].map((c) => hotp(RFC_KEY, c))).toEqual(['755224', '287082', '359152', '969429', '338314', '254676', '287922', '162583', '399871', '520489']);
  });
  it('RFC 6238 付録 B の TOTP のテストベクター（SHA-1・8 桁）', () => {
    for (const [t, expected] of [[59, '94287082'], [1111111109, '07081804'], [1111111111, '14050471'], [1234567890, '89005924'], [2000000000, '69279037'], [20000000000, '65353130']] as const) expect(totp(RFC_KEY, t * 1000, 8), String(t)).toBe(expected);
  });
  it('検証: 前後 1 ステップ（30 秒）まで許し、それ以上のずれ・形式違いは拒否する', () => {
    const t = 1_800_000_015_000;
    const step = Math.floor(t / 30000);
    const at = (d: number) => hotp(RFC_KEY, step + d);
    expect(matchTotp(RFC_KEY, at(0), t)).toBe(step);
    expect(matchTotp(RFC_KEY, at(-1), t)).toBe(step - 1);
    expect(matchTotp(RFC_KEY, at(1), t)).toBe(step + 1);
    expect(matchTotp(RFC_KEY, at(-2), t)).toBeNull();
    expect(matchTotp(RFC_KEY, at(2), t)).toBeNull();
    for (const bad of ['', '12345', '1234567', 'abcdef', ' 123456', '12 3456', '١٢٣٤٥٦', at(0) + '0']) expect(matchTotp(RFC_KEY, bad, t), JSON.stringify(bad)).toBeNull();
  });
  it('Base32: 往復・大文字小文字・区切り・パディング・不正な文字', () => {
    for (let n = 0; n <= 25; n++) {
      const b = Uint8Array.from({ length: n }, (_, i) => (i * 37 + n * 11) & 255);
      expect([...base32Decode(base32Encode(b))!], String(n)).toEqual([...b]);
    }
    expect(base32Encode(RFC_KEY)).toBe('GEZDGNBVGY3TQOJQGEZDGNBVGY3TQOJQ');
    expect(base32Encode(new TextEncoder().encode('foobar'))).toBe('MZXW6YTBOI'); // RFC 4648
    expect(new TextDecoder().decode(base32Decode('mzxw 6ytb-oi======')!)).toBe('foobar');
    for (const bad of ['MZXW1', 'mzxw0', 'MZ XW!', '日本語']) expect(base32Decode(bad), bad).toBeNull();
  });
  it('秘密の暗号化: 往復でき、毎回違う暗号文で、改ざん・別の鍵・壊れた値は開けない', () => {
    const key = 'k'.repeat(40);
    const a = sealSecret(key, RFC_KEY);
    const b = sealSecret(key, RFC_KEY);
    expect(a).not.toBe(b);
    expect(a.startsWith('v1.')).toBe(true);
    expect(a).not.toContain(base32Encode(RFC_KEY));
    expect([...openSecret(key, a)!]).toEqual([...RFC_KEY]);
    expect(openSecret('j'.repeat(40), a)).toBeNull();
    const parts = a.split('.');
    const flip = (x: string) => `${x.slice(0, -2)}${x.endsWith('AA') ? 'BB' : 'AA'}`;
    expect(openSecret(key, [parts[0], parts[1], parts[2], flip(parts[3]!)].join('.'))).toBeNull(); // 暗号文
    expect(openSecret(key, [parts[0], parts[1], flip(parts[2]!), parts[3]].join('.'))).toBeNull(); // タグ
    for (const garbage of ['', 'v1', 'v1...', 'v2.a.b.c', 'plain text', 'v1.!!.??.##']) expect(openSecret(key, garbage), garbage).toBeNull();
  });
  it('otpauth の URI: 発行者・アカウントはエンコードされ、区切りを壊せない', () => {
    const uri = otpauthUri('ABCDEFGH', 'taro@example.com', 'A&B Corp');
    expect(uri).toBe('otpauth://totp/A%26B%20Corp:taro%40example.com?secret=ABCDEFGH&issuer=A%26B%20Corp&algorithm=SHA1&digits=6&period=30');
    const evil = otpauthUri('ABCDEFGH', 'x?secret=EVIL&y', 'i:s/s');
    expect(new URL(evil).searchParams.get('secret')).toBe('ABCDEFGH');
  });
  it('リカバリーコード: 形式・紛らわしい文字を含まない・重複しない・入力のゆれを吸収', () => {
    const codes = new Set(Array.from({ length: 2000 }, () => newRecoveryCode()));
    expect(codes.size).toBe(2000);
    for (const c of codes) expect(c).toMatch(/^[A-HJKMNP-Z2-9]{5}-[A-HJKMNP-Z2-9]{5}$/);
    expect(normalizeRecovery('abcde-fghjk')).toBe('ABCDEFGHJK');
    expect(normalizeRecovery(' abcde fghjk ')).toBe('ABCDEFGHJK');
    for (const bad of ['', '123456', 'ABCDE-FGHJ', 'ABCDE-FGHJKL', 'ABCDE-FGHIO', 'ABCDE-0GHJK', 'ABCDE_FGHJK']) expect(normalizeRecovery(bad), bad).toBeNull();
  });
});

describe('多要素認証（API）', () => {
  const T0 = 1_800_000_015_000; // ステップの中ほど（前後のずれに余裕がある）
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(T0);
  });
  afterEach(() => vi.useRealTimers());
  const advance = (steps: number) => vi.setSystemTime(Date.now() + steps * 30000);
  const codeFor = (secret: string, offset = 0) => totp(base32Decode(secret)!, Date.now() + offset * 30000);
  const enroll = async (c: ReturnType<typeof client>, password = 'password-12345') => {
    const e = await c.api('POST', '/api/mfa/enroll', { password });
    const secret = e.body.secret as string;
    const done = await c.api('POST', '/api/mfa/confirm', { code: codeFor(secret) });
    advance(1); // 登録に使ったコードは再利用できない。次のステップへ
    return { secret, codes: done.body.recovery_codes as string[], enroll: e, done };
  };
  const user = async (app: ReturnType<typeof setup3>['app'], name = 'taro1', role = 'clerk') => {
    const c = await as(app, name, role, `${name}@example.com`);
    const m = await enroll(c);
    return { ...m, name };
  };
  const loginPending = async (app: ReturnType<typeof setup3>['app'], name = 'taro1') => {
    const c = client(app);
    const r = await c.login(name, 'password-12345');
    return { c, r };
  };

  it('登録: パスワードの再確認・QR とキー・確認のコード・リカバリーコード。秘密は暗号化され、リカバリーコードはハッシュで保存される', async () => {
    const { app, db } = setup3();
    const c = await as(app, 'taro1', 'clerk', 'taro1@example.com');
    expect((await c.api('GET', '/api/mfa')).body).toEqual({ enabled: false, pending_enrollment: false, recovery_remaining: 0, required: false });
    expect((await c.api('POST', '/api/mfa/enroll', { password: 'wrong-password-1' })).body.error.fields.password).toBeDefined();
    expect((await c.api('POST', '/api/mfa/enroll', {})).status).toBe(422);
    expect((await c.api('POST', '/api/mfa/enroll', { password: 'password-12345' }, false)).status).toBe(403); // CSRF
    expect((await c.api('POST', '/api/mfa/confirm', { code: '123456' })).body.error.code).toBe('not_pending');
    const e = await c.api('POST', '/api/mfa/enroll', { password: 'password-12345' });
    expect(e.status).toBe(200);
    const secret = e.body.secret as string;
    expect(secret).toMatch(/^([A-Z2-7]{4} ){7}[A-Z2-7]{4}$/); // 32 文字を 4 文字ごとに
    expect(e.body.uri).toBe(otpauthUri(secret.replace(/ /g, ''), 'taro1', '在庫管理'));
    expect(e.body.qr_svg).toMatch(/^<svg /);
    expect(e.body.qr_svg).not.toMatch(/style=|<script|\son\w+=/i);
    expect(e.res.headers.get('cache-control')).toBe('no-store');
    expect((await c.api('GET', '/api/mfa')).body).toMatchObject({ enabled: false, pending_enrollment: true });
    // 確認前: ログインはまだ普通のまま
    expect((await client(app).login('taro1', 'password-12345')).body.mfa_required).toBeUndefined();
    const wrong = await c.api('POST', '/api/mfa/confirm', { code: codeFor(secret, 5) });
    expect([wrong.status, wrong.body.error.code]).toEqual([401, 'invalid_code']);
    const ok = await c.api('POST', '/api/mfa/confirm', { code: ` ${codeFor(secret).slice(0, 3)} ${codeFor(secret).slice(3)} ` }); // 空白は無視
    expect(ok.status).toBe(200);
    const codes = ok.body.recovery_codes as string[];
    expect(codes).toHaveLength(10);
    expect(new Set(codes).size).toBe(10);
    expect((await c.api('GET', '/api/mfa')).body).toEqual({ enabled: true, pending_enrollment: false, recovery_remaining: 10, required: false });
    expect((await c.api('POST', '/api/mfa/enroll', { password: 'password-12345' })).body.error.code).toBe('already_enabled');
    // DB: 秘密も、リカバリーコードも、そのままでは保存されない
    const dump = JSON.stringify([db.prepare('SELECT * FROM mfa').all(), db.prepare('SELECT * FROM mfa_recovery').all(), db.prepare('SELECT * FROM audit').all(), db.prepare('SELECT * FROM outbox').all()]);
    expect(dump).not.toContain(secret.replace(/ /g, ''));
    for (const code of codes) expect(dump, code).not.toContain(code.replace('-', ''));
    expect((db.prepare("SELECT username, action FROM audit WHERE action = 'mfa_enabled'").all() as unknown[]).length).toBe(1);
  });
  it('登録をやり直すと、前の未確認の秘密は使えなくなる', async () => {
    const { app } = setup3();
    const c = await as(app, 'taro1', 'clerk');
    const first = (await c.api('POST', '/api/mfa/enroll', { password: 'password-12345' })).body.secret as string;
    const second = (await c.api('POST', '/api/mfa/enroll', { password: 'password-12345' })).body.secret as string;
    expect(second).not.toBe(first);
    expect((await c.api('POST', '/api/mfa/confirm', { code: codeFor(first) })).status).toBe(401);
    expect((await c.api('POST', '/api/mfa/confirm', { code: codeFor(second) })).status).toBe(200);
  });
  it('登録の途中（未確認）の秘密は 15 分で失効し、画面からも見られなくなる', async () => {
    const { app } = setup3();
    const c = await as(app, 'taro1', 'clerk');
    const secret = (await c.api('POST', '/api/mfa/enroll', { password: 'password-12345' })).body.secret as string;
    advance(20); // 10 分後
    expect((await c.raw('GET', '/app/mfa/enroll')).status).toBe(200);
    advance(12); // 16 分後
    const gone = await c.raw('GET', '/app/mfa/enroll');
    expect([gone.status, gone.headers.get('location')]).toEqual([303, '/app/mfa']);
    expect((await c.api('POST', '/api/mfa/confirm', { code: codeFor(secret) })).body.error.code).toBe('not_pending');
    expect((await c.api('GET', '/api/mfa')).body).toMatchObject({ enabled: false, pending_enrollment: false });
    // もう一度始めれば登録できる
    const again = (await c.api('POST', '/api/mfa/enroll', { password: 'password-12345' })).body.secret as string;
    expect((await c.api('POST', '/api/mfa/confirm', { code: codeFor(again) })).status).toBe(200);
  });
  it('確認すると、ほかのセッションは解除される（登録前に乗っ取られたログインを残さない）', async () => {
    const { app } = setup3();
    const a = await as(app, 'taro1', 'clerk');
    const other = client(app);
    await other.login('taro1', 'password-12345');
    await enroll(a);
    expect((await a.api('GET', '/api/me')).status).toBe(200);
    expect((await other.api('GET', '/api/me')).status).toBe(401);
  });

  it('ログイン: パスワードの後は途中のセッション（何も使えない）。コードが合うと新しいセッションに切り替わる', async () => {
    const { app, db } = setup3();
    const { secret } = await user(app);
    const { c, r } = await loginPending(app);
    expect(r.status).toBe(200);
    expect(r.body).toEqual({ mfa_required: true, csrf: expect.any(String) });
    expect(r.body.user).toBeUndefined();
    const pendingSid = c.sid;
    // 途中のセッションでは何もできない。認証済みとも扱われない
    for (const path of ['/api/me', '/api/item', '/api/meta', '/api/mfa', '/api/users', '/api/notifications']) {
      const x = await c.api('GET', path);
      expect([x.status, x.body.error.code], path).toEqual([401, 'mfa_required']);
    }
    expect((await c.api('POST', '/api/item', { sku: 'A', name: 'x' })).status).toBe(401);
    expect(app.authenticate(new Request('http://app.test/x', { headers: { cookie: `sid=${pendingSid}` } }))).toBeNull();
    const ui = await c.raw('GET', '/app/item');
    expect([ui.status, ui.headers.get('location')]).toEqual([303, '/login/mfa']);
    expect((await c.raw('GET', '/login')).headers.get('location')).toBe('/login/mfa');
    expect((await c.raw('GET', '/')).headers.get('location')).toBe('/login');
    // 誤り
    const bad = await c.api('POST', '/api/login/mfa', { code: '000000' });
    expect([bad.status, bad.body.error.code]).toEqual([401, 'invalid_code']);
    expect((await c.api('POST', '/api/login/mfa', {})).status).toBe(401);
    expect((await c.api('POST', '/api/login/mfa', { code: codeFor(secret) }, false)).status).toBe(403); // CSRF
    // 正しいコード
    const ok = await c.api('POST', '/api/login/mfa', { code: codeFor(secret) });
    expect(ok.status).toBe(200);
    expect(ok.body).toMatchObject({ user: { username: 'taro1', role: 'clerk' }, method: 'totp', recovery_remaining: 10 });
    expect(c.sid).not.toBe(pendingSid); // セッションの ID は切り替わる
    expect((await app.handle(new Request('http://app.test/api/me', { headers: { cookie: `sid=${pendingSid}` } }))).status).toBe(401); // 途中のものは使えない
    expect((await c.api('GET', '/api/me')).body.mfa).toEqual({ enabled: true, required: false });
    expect((await c.api('GET', '/api/item')).status).toBe(200);
    expect(app.authenticate(new Request('http://app.test/x', { headers: { cookie: `sid=${c.sid}` } }))).toMatchObject({ username: 'taro1', mfaEnabled: true });
    const actions = (db.prepare("SELECT action, detail FROM audit WHERE username = 'taro1' AND action LIKE 'login%' ORDER BY id").all() as { action: string; detail: string | null }[]).slice(-2);
    expect(actions.map((a) => a.action)).toEqual(['login_password_ok', 'login']);
    expect(JSON.parse(actions[1]!.detail!)).toEqual({ mfa: 'totp' });
    expect(JSON.stringify(db.prepare('SELECT * FROM audit').all())).not.toContain(codeFor(secret)); // コードは記録しない
  });
  it('同じコードは 2 回使えない。前後 1 ステップは許し、2 ステップ以上のずれは拒否する', async () => {
    const { app } = setup3();
    const { secret } = await user(app);
    const attempt = async (code: string) => {
      const { c } = await loginPending(app);
      return c.api('POST', '/api/login/mfa', { code });
    };
    const code = codeFor(secret, 0);
    expect((await attempt(code)).status).toBe(200);
    expect((await attempt(code)).status).toBe(401); // 同じコードの再利用（リプレイ）
    expect((await attempt(codeFor(secret, -1))).status).toBe(401); // 使ったステップより前のコードも不可
    advance(2); // 60 秒後
    expect((await attempt(codeFor(secret, -1))).status).toBe(200); // 1 ステップ前（時計のずれ）は許す
    advance(1);
    expect((await attempt(codeFor(secret, 1))).status).toBe(200); // 1 ステップ先も許す
    advance(1);
    expect((await attempt(codeFor(secret, -3))).status).toBe(401); // 3 ステップ前
    expect((await attempt(codeFor(secret, 2))).status).toBe(401);
  });
  it('同じコードを同時に 2 つのログインで送っても、通るのは 1 つだけ', async () => {
    const { app } = setup3();
    const { secret } = await user(app);
    const a = (await loginPending(app)).c;
    const b = (await loginPending(app)).c;
    const code = codeFor(secret);
    const [x, y] = await Promise.all([a.api('POST', '/api/login/mfa', { code }), b.api('POST', '/api/login/mfa', { code })]);
    expect([x.status, y.status].sort()).toEqual([200, 401]);
  });
  it('途中のセッションは 5 分で切れる。1 回のログインで試せるのは 5 回まで', async () => {
    const { app } = setup3();
    const { secret } = await user(app);
    let p = await loginPending(app);
    advance(11); // 5 分 30 秒後
    expect((await p.c.api('POST', '/api/login/mfa', { code: codeFor(secret) })).status).toBe(401);
    expect((await p.c.api('POST', '/api/login/mfa', { code: codeFor(secret) })).body.error.code).toBe('unauthorized');
    // 4 回までは続けられ、5 回目の失敗でセッションが消える
    p = await loginPending(app);
    for (let i = 0; i < 4; i++) expect((await p.c.api('POST', '/api/login/mfa', { code: '000000' })).body.error.code).toBe('invalid_code');
    const last = await p.c.api('POST', '/api/login/mfa', { code: '000000' });
    expect([last.status, last.body.error.code]).toEqual([401, 'mfa_restart']);
    expect((await p.c.api('POST', '/api/login/mfa', { code: codeFor(secret) })).body.error.code).toBe('unauthorized'); // 正しいコードでも、最初からやり直し
  });
  it('失敗が続くとユーザーがロックされ、別のログインでも正しいコードが通らない。時間が経てば解ける', async () => {
    const { app } = setup3();
    const { secret } = await user(app);
    const p1 = await loginPending(app);
    for (let i = 0; i < 5; i++) await p1.c.api('POST', '/api/login/mfa', { code: '000000' });
    const p2 = await loginPending(app);
    const locked = await p2.c.api('POST', '/api/login/mfa', { code: codeFor(secret) });
    expect([locked.status, locked.body.error.code]).toEqual([401, 'mfa_restart']); // ロック中（429）は最初からやり直しにする
    advance(40); // 20 分後
    const p3 = await loginPending(app);
    expect((await p3.c.api('POST', '/api/login/mfa', { code: codeFor(secret) })).status).toBe(200);
  });
  it('リカバリーコード: 1 回だけ使え、大文字小文字・区切りは問わない。残りの数が減る', async () => {
    const { app, db } = setup3();
    const { codes } = await user(app);
    const login = async (code: string) => (await loginPending(app)).c.api('POST', '/api/login/mfa', { code });
    const first = await login(codes[0]!.toLowerCase().replace('-', ' '));
    expect(first.status).toBe(200);
    expect(first.body).toMatchObject({ method: 'recovery', recovery_remaining: 9 });
    expect((await login(codes[0]!)).status).toBe(401); // 2 回目は不可
    expect((await login(codes[1]!)).status).toBe(200);
    expect((await login('ABCDE-FGHJK')).status).toBe(401); // 存在しないコード
    expect((await login('12345')).status).toBe(401);
    expect(((await db.prepare("SELECT COUNT(*) AS n FROM audit WHERE action = 'mfa_recovery_used'").get()) as { n: number }).n).toBe(2);
    // 画面からは、使ったあとに MFA の画面へ案内される
    const ui = await loginPending(app);
    const html = await (await ui.c.raw('GET', '/login/mfa')).text();
    const csrf = /name="_csrf" value="([0-9a-f]+)"/.exec(html)![1]!;
    const res = await app.handle(new Request('http://app.test/login/mfa', { method: 'POST', headers: { host: 'app.test', cookie: `sid=${ui.c.sid}`, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: csrf, code: codes[2]! }).toString() }));
    expect([res.status, res.headers.get('location')]).toEqual([303, '/app/mfa?recovery=1']);
  });
  it('画面: ログイン → コードの入力 → ホーム。CSRF・他サイトの Origin・やり直し（ログアウト）', async () => {
    const { app } = setup3();
    const { secret } = await user(app);
    const form = (sid: string, body: Record<string, string>, extra: Record<string, string> = {}) => app.handle(new Request('http://app.test/login/mfa', { method: 'POST', headers: { host: 'app.test', cookie: `sid=${sid}`, 'content-type': 'application/x-www-form-urlencoded', ...extra }, body: new URLSearchParams(body).toString() }));
    const res = await app.handle(new Request('http://app.test/login', { method: 'POST', headers: { host: 'app.test', 'content-type': 'application/x-www-form-urlencoded' }, body: 'username=taro1&password=password-12345' }));
    expect([res.status, res.headers.get('location')]).toEqual([303, '/login/mfa']);
    const sid = /sid=([0-9a-f]{64})/.exec(res.headers.get('set-cookie')!)![1]!;
    const page = await (await app.handle(new Request('http://app.test/login/mfa', { headers: { host: 'app.test', cookie: `sid=${sid}` } }))).text();
    expect(page).toContain('autocomplete="one-time-code"');
    const csrf = /name="_csrf" value="([0-9a-f]+)"/.exec(page)![1]!;
    expect((await form(sid, { code: codeFor(secret) })).status).toBe(403); // CSRF なし
    expect((await form(sid, { _csrf: csrf, code: codeFor(secret) }, { origin: 'https://evil.example.com' })).status).toBe(403);
    const wrong = await form(sid, { _csrf: csrf, code: '000000' });
    expect(wrong.status).toBe(401);
    expect(await wrong.text()).toContain('認証コードが正しくありません');
    const ok = await form(sid, { _csrf: csrf, code: codeFor(secret) });
    expect([ok.status, ok.headers.get('location')]).toEqual([303, '/app']);
    expect(ok.headers.get('set-cookie')).toMatch(/sid=[0-9a-f]{64}; .*HttpOnly.*SameSite=Strict/);
    // 途中のセッションからのログアウト（最初からやり直す）
    const p2 = await loginPending(app);
    const html2 = await (await p2.c.raw('GET', '/login/mfa')).text();
    const csrf2 = /name="_csrf" value="([0-9a-f]+)"/.exec(html2)![1]!;
    const out = await app.handle(new Request('http://app.test/logout', { method: 'POST', headers: { host: 'app.test', cookie: `sid=${p2.c.sid}`, 'content-type': 'application/x-www-form-urlencoded' }, body: `_csrf=${csrf2}` }));
    expect([out.status, out.headers.get('location')]).toEqual([303, '/login']);
    expect((await p2.c.raw('GET', '/login/mfa')).headers.get('location')).toBe('/login');
    // コードの画面は、途中のセッションがなければ入れない
    expect((await client(app).raw('GET', '/login/mfa')).headers.get('location')).toBe('/login');
    expect((await client(app).api('POST', '/api/login/mfa', { code: '123456' }, false)).status).toBe(401);
  });
  it('パスワードの再設定では多要素認証は外れない（再設定のリンクだけでは入れない）。無効化・停止で途中のセッションも消える', async () => {
    const { app, sent } = setup3();
    const { secret } = await user(app);
    await app.flushOutbox();
    await client(app).api('POST', '/api/password-reset/request', { identifier: 'taro1' }, false);
    await app.flushOutbox();
    const t = /token=([0-9a-f]{64})/.exec(sent.at(-1)!.link)![1];
    expect((await client(app).api('POST', '/api/password-reset/confirm', { token: t, password: 'Brand-new-pass-1' }, false)).status).toBe(200);
    const c = client(app);
    expect((await c.login('taro1', 'Brand-new-pass-1')).body.mfa_required).toBe(true); // まだコードが必要
    expect((await c.api('GET', '/api/me')).status).toBe(401);
    expect((await c.api('POST', '/api/login/mfa', { code: codeFor(secret) })).status).toBe(200);
    // 管理者が無効にすると、途中のセッションも消える
    const adm = await admin(app);
    const pending = client(app);
    await pending.login('taro1', 'Brand-new-pass-1');
    const u = ((await adm.api('GET', '/api/users')).body.items as { id: number; username: string }[]).find((x) => x.username === 'taro1')!;
    await adm.api('PUT', `/api/users/${u.id}`, { active: false });
    expect((await pending.api('POST', '/api/login/mfa', { code: codeFor(secret, 1) })).status).toBe(401);
  });

  it('無効化・リカバリーコードの作り直し: パスワードと認証コードの両方が必要', async () => {
    const { app } = setup3();
    const { secret, codes } = await user(app);
    const c = (await loginPending(app)).c;
    await c.api('POST', '/api/login/mfa', { code: codeFor(secret) });
    advance(1);
    const other = client(app); // ほかの端末
    await other.login('taro1', 'password-12345');
    await other.api('POST', '/api/login/mfa', { code: codeFor(secret) });
    advance(1);
    for (const path of ['/api/mfa/disable', '/api/mfa/recovery-codes']) {
      expect((await c.api('POST', path, { password: 'wrong-password-1', code: codeFor(secret) })).status, `${path} pw`).toBe(422);
      expect((await c.api('POST', path, { password: 'password-12345', code: '000000' })).body.error.code, `${path} code`).toBe('invalid_code');
      expect((await c.api('POST', path, { code: codeFor(secret) })).status, `${path} no pw`).toBe(422);
      expect((await c.api('POST', path, { password: 'password-12345' })).status, `${path} no code`).toBe(401);
      expect((await c.api('POST', path, { password: 'password-12345', code: codeFor(secret) }, false)).status, `${path} csrf`).toBe(403);
    }
    advance(6); // ここまでの失敗でロックされないよう時間を進める（失敗は 3 回まで）
    // 作り直し
    const re = await c.api('POST', '/api/mfa/recovery-codes', { password: 'password-12345', code: codeFor(secret) });
    expect(re.status).toBe(200);
    expect(re.body.recovery_codes).toHaveLength(10);
    expect(re.body.recovery_codes.some((x: string) => codes.includes(x))).toBe(false);
    advance(1);
    const old = (await loginPending(app)).c;
    expect((await old.api('POST', '/api/login/mfa', { code: codes[0] })).status).toBe(401); // 古いコードは無効
    const fresh = (await loginPending(app)).c;
    expect((await fresh.api('POST', '/api/login/mfa', { code: re.body.recovery_codes[0] })).status).toBe(200);
    // 無効化（リカバリーコードでの確認も可）
    const off = await c.api('POST', '/api/mfa/disable', { password: 'password-12345', code: re.body.recovery_codes[1] });
    expect(off.status).toBe(200);
    expect((await c.api('GET', '/api/mfa')).body).toMatchObject({ enabled: false, recovery_remaining: 0 });
    expect((await other.api('GET', '/api/me')).status).toBe(401); // ほかの端末は解除
    expect((await client(app).login('taro1', 'password-12345')).body.mfa_required).toBeUndefined(); // コードなしで入れる
    expect((await c.api('POST', '/api/mfa/disable', { password: 'password-12345', code: '123456' })).body.error.code).toBe('not_enabled');
  });
  it('パスワードの確認の失敗は、パスワード変更と同じ回数でロックされる', async () => {
    const { app } = setup3();
    const { secret } = await user(app);
    const c = (await loginPending(app)).c;
    await c.api('POST', '/api/login/mfa', { code: codeFor(secret) });
    for (let i = 0; i < 5; i++) await c.api('POST', '/api/mfa/disable', { password: 'wrong-password-1', code: codeFor(secret) });
    const r = await c.api('POST', '/api/mfa/disable', { password: 'password-12345', code: codeFor(secret) });
    expect([r.status, r.body.error.code]).toEqual([429, 'locked']);
  });

  it('役割ごとの必須化: 登録するまで、登録とパスワード変更以外は使えない', async () => {
    const { app } = setup3({ mfa: { requiredRoles: ['clerk'] } });
    const adm = await admin(app); // admin は対象外
    expect((await adm.api('GET', '/api/item')).status).toBe(200);
    const c = await as(app, 'taro1', 'clerk');
    for (const path of ['/api/item', '/api/meta', '/api/notifications']) {
      const r = await c.api('GET', path);
      expect([r.status, r.body.error.code], path).toEqual([403, 'mfa_enrollment_required']);
    }
    expect((await c.api('GET', '/api/me')).body.mfa).toEqual({ enabled: false, required: true });
    const ui = await c.raw('GET', '/app/item');
    expect([ui.status, ui.headers.get('location')]).toEqual([303, '/app/mfa']);
    expect((await c.raw('GET', '/app')).headers.get('location')).toBe('/app/mfa');
    const page = await (await c.raw('GET', '/app/mfa')).text();
    expect(page).toContain('登録が必要です');
    expect((await c.raw('GET', '/app/password')).status).toBe(200);
    const m = await enroll(c);
    expect((await c.api('GET', '/api/item')).status).toBe(200);
    // 必須の役割は無効にできない
    const off = await c.api('POST', '/api/mfa/disable', { password: 'password-12345', code: codeFor(m.secret) });
    expect([off.status, off.body.error.code]).toEqual([409, 'required']);
    expect(await (await c.raw('GET', '/app/mfa')).text()).toContain('この役割では多要素認証を無効にできません');
    // 存在しない役割は設定できない
    expect(() => setup3({ mfa: { requiredRoles: ['ghost'] } })).toThrow(/ghost/);
  });
  it('一時パスワードの変更が先、そのあとに多要素認証の登録', async () => {
    const { app } = setup3({ mfa: { requiredRoles: ['clerk'] } });
    const adm = await admin(app);
    await mkUser(adm, { username: 'newbie', role: 'clerk' });
    const n = client(app);
    await n.login('newbie', 'Tmp-password-1');
    expect((await n.api('GET', '/api/mfa')).body.error.code).toBe('password_change_required');
    expect((await n.raw('GET', '/app')).headers.get('location')).toBe('/app/password');
    await n.api('POST', '/api/me/password', { current: 'Tmp-password-1', password: 'My-own-secret-9' });
    expect((await n.api('GET', '/api/item')).body.error.code).toBe('mfa_enrollment_required');
    expect((await n.api('POST', '/api/mfa/enroll', { password: 'My-own-secret-9' })).status).toBe(200);
  });
  it('管理者によるリセット（端末をなくしたとき）: 登録とログインが消え、本人はコードなしで入れる。自分自身・一般ユーザーは不可', async () => {
    const { app, db } = setup3();
    const adm = await admin(app);
    const { secret } = await user(app);
    const u = ((await adm.api('GET', '/api/users')).body.items as { id: number; username: string; mfa: boolean }[]).find((x) => x.username === 'taro1')!;
    expect(u.mfa).toBe(true);
    const loggedIn = (await loginPending(app)).c;
    await loggedIn.api('POST', '/api/login/mfa', { code: codeFor(secret) });
    const pending = (await loginPending(app)).c;
    const ed = await as(app, 'clerk9', 'clerk');
    expect((await ed.api('POST', `/api/users/${u.id}/mfa-reset`, {})).status).toBe(403);
    expect((await adm.api('POST', '/api/users/1/mfa-reset', {})).body.error.code).toBe('self');
    expect((await adm.api('POST', '/api/users/999/mfa-reset', {})).status).toBe(404);
    expect((await adm.api('POST', `/api/users/${u.id}/mfa-reset`, {}, false)).status).toBe(403);
    expect((await adm.api('POST', `/api/users/${u.id}/mfa-reset`, {})).status).toBe(200);
    expect((await loggedIn.api('GET', '/api/me')).status).toBe(401);
    expect((await pending.api('POST', '/api/login/mfa', { code: codeFor(secret, 1) })).status).toBe(401);
    expect((await client(app).login('taro1', 'password-12345')).body.mfa_required).toBeUndefined();
    expect(((await adm.api('GET', `/api/users/${u.id}`)).body as { mfa: boolean }).mfa).toBe(false);
    expect((db.prepare("SELECT username FROM audit WHERE action = 'mfa_reset'").all() as { username: string }[]).map((r) => r.username)).toEqual(['admin']);
    expect((db.prepare('SELECT COUNT(*) AS n FROM mfa_recovery WHERE user_id = ?').get(u.id) as { n: number }).n).toBe(0);
  });
  it('サーバー側のリセット（resetMfa）: 管理者が 1 人だけで端末をなくしたとき', async () => {
    const { app } = setup3({ mfa: { requiredRoles: ['admin'] } });
    const a = client(app);
    await a.login('admin', 'admin-password-1');
    const m = await enroll(a, 'admin-password-1');
    const c = client(app);
    expect((await c.login('admin', 'admin-password-1')).body.mfa_required).toBe(true);
    expect(app.resetMfa('ghost')).toBe(false);
    expect(app.resetMfa('admin')).toBe(true);
    expect((await c.api('POST', '/api/login/mfa', { code: codeFor(m.secret) })).status).toBe(401); // 途中のセッションも消える
    const again = client(app);
    expect((await again.login('admin', 'admin-password-1')).body.user).toBeDefined();
    expect((await again.api('GET', '/api/item')).body.error.code).toBe('mfa_enrollment_required'); // 必須なので、また登録する
  });
  it('アプリの secret を変えると登録済みの認証アプリは読めなくなる。リカバリーコードは使え、リセットで復旧できる', async () => {
    const db = new DatabaseSync(':memory:');
    const first = setup3({}, db);
    const { secret, codes } = await user(first.app);
    const second = createApp({ spec, db, secret: 'z'.repeat(40), adminPassword: 'admin-password-1' });
    const c = client(second);
    expect((await c.login('taro1', 'password-12345')).body.mfa_required).toBe(true);
    const r = await c.api('POST', '/api/login/mfa', { code: codeFor(secret) });
    expect([r.status, r.body.error.code]).toEqual([500, 'unreadable']);
    const rc = client(second);
    await rc.login('taro1', 'password-12345');
    expect((await rc.api('POST', '/api/login/mfa', { code: codes[0] })).status).toBe(200);
    expect(second.resetMfa('taro1')).toBe(true);
  });
  it('メールの再設定・無効なユーザーなどとの組み合わせ: 無効なユーザーは途中のセッションも作れない', async () => {
    const { app, db } = setup3();
    await user(app);
    db.exec("UPDATE users SET active = 0 WHERE username = 'taro1'");
    expect((await client(app).login('taro1', 'password-12345')).status).toBe(401);
  });

  it('画面: 状態・登録（パスワード → QR → 確認 → リカバリーコード）・無効化・作り直し・管理者のリセット', async () => {
    const { app } = setup3();
    const c = await as(app, 'taro1', 'clerk');
    const adm = await admin(app);
    const csrfOf = (html: string) => /name="_csrf" value="([0-9a-f]+)"/.exec(html)![1]!;
    const post = (who: ReturnType<typeof client>, path: string, form: Record<string, string>, csrf: string) => app.handle(new Request(`http://app.test${path}`, { method: 'POST', headers: { host: 'app.test', cookie: `sid=${who.sid}`, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: csrf, ...form }).toString() }));
    let html = await (await c.raw('GET', '/app/mfa')).text();
    expect(html).toContain('未登録');
    expect(html).toContain('href="/app/mfa"'); // ヘッダーのリンク
    const csrf = csrfOf(html);
    const badPw = await post(c, '/app/mfa/enroll', { password: 'wrong-password-1' }, csrf);
    expect(badPw.status).toBe(422);
    expect(await badPw.text()).toContain('パスワードが違います');
    const start = await post(c, '/app/mfa/enroll', { password: 'password-12345' }, csrf);
    expect(start.status).toBe(200);
    html = await start.text();
    expect(html).toMatch(/<div class="qr"><svg /);
    expect(html).toContain('セットアップキー');
    const secret = /<code>([A-Z2-7 ]+)<\/code>/.exec(html)![1]!;
    expect(html).toContain('href="otpauth://totp/');
    expect(await (await c.raw('GET', '/app/mfa/enroll')).text()).toContain(secret); // 途中から再開できる
    const wrong = await post(c, '/app/mfa/confirm', { code: '000000' }, csrf);
    expect(wrong.status).toBe(401);
    expect(await wrong.text()).toContain('認証コードが正しくありません');
    const done = await post(c, '/app/mfa/confirm', { code: codeFor(secret) }, csrf);
    expect(done.status).toBe(200);
    expect(done.headers.get('cache-control')).toBe('no-store');
    html = await done.text();
    expect(html).toContain('一度しか表示されません');
    expect([...html.matchAll(/<li><code>([A-Z2-9]{5}-[A-Z2-9]{5})<\/code><\/li>/g)]).toHaveLength(10);
    expect((await app.handle(new Request('http://app.test/app/mfa/confirm', { method: 'POST', headers: { host: 'app.test', cookie: `sid=${c.sid}`, 'content-type': 'application/x-www-form-urlencoded' }, body: 'code=1' }))).status).toBe(403);
    advance(1);
    html = await (await c.raw('GET', '/app/mfa')).text();
    expect(html).toContain('<span class="state">有効</span>');
    expect(html).toContain('リカバリーコードの残り: 10 個');
    const noCode = await post(c, '/app/mfa/disable', { password: 'password-12345', code: '000000' }, csrf);
    expect(noCode.status).toBe(401);
    expect(await noCode.text()).toContain('認証コードが正しくありません');
    const regen = await post(c, '/app/mfa/recovery-codes', { password: 'password-12345', code: codeFor(secret) }, csrf);
    expect([...(await regen.text()).matchAll(/<li><code>/g)]).toHaveLength(10);
    // 管理者の画面: 状態の表示とリセット
    const u = ((await adm.api('GET', '/api/users')).body.items as { id: number; username: string }[]).find((x) => x.username === 'taro1')!;
    const userPage = await (await adm.raw('GET', `/app/users/${u.id}`)).text();
    expect(userPage).toContain('多要素認証をリセット');
    expect(await (await adm.raw('GET', '/app/users')).text()).toMatch(/<td>有効<\/td><td>\d{4}-/);
    expect(await (await adm.raw('GET', '/app/users/1')).text()).not.toContain('/mfa-reset"'); // 自分にはリセットのボタンを出さない
    const reset = await post(adm, `/app/users/${u.id}/mfa-reset`, {}, csrfOf(userPage));
    expect([reset.status, reset.headers.get('location')]).toEqual([303, `/app/users/${u.id}?done=mfa`]);
    expect(await (await adm.raw('GET', `/app/users/${u.id}?done=mfa`)).text()).toContain('リセットしました');
    expect((await post(adm, '/app/users/1/mfa-reset', {}, csrfOf(userPage))).status).toBe(409);
  });
  it('MFA の画面にも style 属性・インラインのスクリプトがなく、システム名の文字は URI でもエスケープされる', async () => {
    const evilSpec = { ...spec, name: '<b>"在庫"&管理' } as AppSpec;
    const app = createApp({ spec: evilSpec, db: new DatabaseSync(':memory:'), secret: SECRET, adminPassword: 'admin-password-1' });
    const c = client(app);
    await c.login();
    const csrf = c.csrf;
    const start = await app.handle(new Request('http://app.test/app/mfa/enroll', { method: 'POST', headers: { host: 'app.test', cookie: `sid=${c.sid}`, 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams({ _csrf: csrf, password: 'admin-password-1' }).toString() }));
    const html = await start.text();
    const skeleton = html.replace(/"[^"]*"/g, '""');
    expect(skeleton).not.toMatch(/<[a-z][^>]*\s(style|on\w+)=|<style|<script/i);
    expect(html).not.toContain('<b>"在庫"');
    expect(html).toMatch(/href="otpauth:\/\/totp\/%3Cb%3E/);
    expect((await c.raw('GET', '/app/mfa')).status).toBe(200);
    expect((await client(app).raw('GET', '/login')).status).toBe(200);
  });
});

describe('既存のデータベースの移行（多要素認証）', () => {
  it('mfa_ok のない前の版の sessions でも起動でき、ログイン中のセッションはそのまま使える', async () => {
    const db = new DatabaseSync(':memory:');
    const first = createApp({ spec, db, secret: SECRET, adminPassword: 'admin-password-1' });
    const c = client(first);
    await c.login();
    // 前の版の sessions（mfa_ok の列がない）に戻す
    db.exec('ALTER TABLE sessions DROP COLUMN mfa_ok');
    const second = createApp({ spec, db, secret: SECRET, adminPassword: 'admin-password-1' });
    expect((db.prepare('PRAGMA table_info(sessions)').all() as { name: string }[]).some((x) => x.name === 'mfa_ok')).toBe(true);
    expect((await second.handle(new Request('http://app.test/api/me', { headers: { host: 'app.test', cookie: `sid=${c.sid}` } }))).status).toBe(200);
  });
});
