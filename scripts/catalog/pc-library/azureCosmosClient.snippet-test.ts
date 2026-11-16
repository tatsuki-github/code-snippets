import { createHmac } from 'node:crypto';
import { describe, expect, it } from 'vitest';
import { CosmosClient, CosmosConflictError, CosmosError, cosmosAuthToken, parseCosmosConnectionString, stripCosmosSystemProperties } from './azureCosmosClient';

const KEY = Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');
const CS = `AccountEndpoint=https://acct.documents.azure.com:443/;AccountKey=${KEY};`;
const DATE = new Date('2026-11-17T01:02:03Z');

/** 署名を Node の crypto で独立に計算して検証し、アイテムを保持する疑似 Cosmos。 */
function fakeCosmos(o: { throttle?: number; pageSize?: number } = {}) {
  const items = new Map<string, any>();
  const log: { method: string; path: string; headers: Headers; body: any }[] = [];
  let throttle = o.throttle ?? 0, etagSeq = 0;
  const json = (b: unknown, s = 200, h: Record<string, string> = {}) => new Response(JSON.stringify(b), { status: s, headers: h });
  const fetch = (async (u: any, init: any) => {
    const url = new URL(String(u)); const h = new Headers(init.headers); const method = String(init.method);
    const body = init.body ? JSON.parse(init.body) : undefined;
    const path = decodeURIComponent(url.pathname.slice(1));
    log.push({ method, path, headers: h, body });
    // 署名の検証（resourceType と resourceLink を URL から導く）
    const m = /^(?:(dbs\/[^/]+(?:\/colls\/[^/]+)?)\/)?(dbs|colls|docs)(?:\/([^/]+))?$/.exec(path);
    const isItem = /\/docs\/[^/]+$/.test(path);
    const type = isItem ? 'docs' : path.endsWith('/docs') ? 'docs' : path.endsWith('/colls') ? 'colls' : 'dbs';
    const link = isItem ? path : path === 'dbs' ? '' : path.replace(/\/(docs|colls)$/, '');
    const text = `${method.toLowerCase()}\n${type}\n${link}\n${h.get('x-ms-date')!.toLowerCase()}\n\n`;
    const sig = createHmac('sha256', Buffer.from(KEY, 'base64')).update(text).digest('base64');
    if (decodeURIComponent(h.get('authorization')!) !== `type=master&ver=1.0&sig=${sig}`) return json({ message: 'bad signature' }, 401);
    void m;
    if (throttle > 0) { throttle--; return json({ message: 'slow down' }, 429, { 'x-ms-retry-after-ms': '7' }); }
    if (path === 'dbs') return json({ id: body.id }, 201);
    if (path.endsWith('/colls')) return json({ id: body.id }, 201);
    const pk = h.get('x-ms-documentdb-partitionkey');
    if (path.endsWith('/docs') && h.get('x-ms-documentdb-isquery')) {
      const all = [...items.values()].filter((d) => !pk || JSON.stringify([d.tenant]) === pk);
      const start = Number(h.get('x-ms-continuation') ?? 0), size = Math.min(Number(h.get('x-ms-max-item-count')), o.pageSize ?? 1e9);
      const page = all.slice(start, start + size);
      return json({ Documents: page, _count: page.length }, 200, start + size < all.length ? { 'x-ms-continuation': String(start + size) } : {});
    }
    if (path.endsWith('/docs')) {
      const key = `${pk}|${body.id}`;
      const upsert = h.get('x-ms-documentdb-is-upsert') === 'True';
      if (items.has(key) && !upsert) return json({ message: 'conflict' }, 409);
      const doc = { ...body, _rid: 'r', _etag: `"e${++etagSeq}"`, _ts: 1 };
      items.set(key, doc); return json(doc, upsert && items.has(key) ? 200 : 201);
    }
    const id = path.split('/docs/')[1]!; const key = `${pk}|${id}`; const cur = items.get(key);
    if (!cur) return json({ message: 'not found' }, 404);
    if (method === 'GET') return json(cur);
    if (h.get('if-match') && h.get('if-match') !== cur._etag) return json({ message: 'precondition' }, 412);
    if (method === 'DELETE') { items.delete(key); return new Response(null, { status: 204 }); }
    const doc = { ...body, _etag: `"e${++etagSeq}"` }; items.set(key, doc); return json(doc);
  }) as any;
  return { fetch, items, log };
}
const mk = (s: ReturnType<typeof fakeCosmos>) => new CosmosClient({ connectionString: CS, fetch: s.fetch, now: () => DATE, sleep: async () => {} });

describe('接続文字列・署名', () => {
  it('AccountKey の = を壊さず解析する', () => {
    expect(parseCosmosConnectionString(CS)).toEqual({ endpoint: 'https://acct.documents.azure.com:443', key: KEY });
    expect(() => parseCosmosConnectionString('AccountEndpoint=https://x/')).toThrow(/AccountKey/);
    expect(() => parseCosmosConnectionString(`AccountEndpoint=ftp://x;AccountKey=${KEY}`)).toThrow(/http/);
  });
  it('署名が Node の HMAC と一致する（日付は小文字化して署名）', async () => {
    const date = 'Tue, 17 Nov 2026 01:02:03 GMT';
    const expected = createHmac('sha256', Buffer.from(KEY, 'base64')).update(`get\ndocs\ndbs/d/colls/c/docs/1\n${date.toLowerCase()}\n\n`).digest('base64');
    expect(decodeURIComponent(await cosmosAuthToken(KEY, 'GET', 'docs', 'dbs/d/colls/c/docs/1', date))).toBe(`type=master&ver=1.0&sig=${expected}`);
  });
});

describe('CRUD', () => {
  it('DB・コンテナ作成（既存は 409 でも成功）→ create / read / replace / delete', async () => {
    const s = fakeCosmos(); const c = mk(s);
    await c.createDatabaseIfNotExists('app');
    const box = await c.database('app').createContainerIfNotExists<{ id: string; tenant: string; n: number }>('items', '/tenant');
    const created = await box.create({ id: 'a', tenant: 't1', n: 1 });
    expect(created._etag).toBeTruthy();
    expect((await box.read('a', 't1'))?.n).toBe(1);
    expect(await box.read('zzz', 't1')).toBeUndefined();
    await expect(box.create({ id: 'a', tenant: 't1', n: 2 })).rejects.toMatchObject({ status: 409 });
    expect((await box.replace({ id: 'a', tenant: 't1', n: 3 })).n).toBe(3);
    expect(await box.delete('a', 't1')).toBe(true);
    expect(await box.delete('a', 't1')).toBe(false);
    // パーティションキーは配列で、パスの値から取り出される
    expect(s.log.find((l) => l.method === 'POST' && l.path.endsWith('/docs'))!.headers.get('x-ms-documentdb-partitionkey')).toBe('["t1"]');
  });
  it('upsert は上書きする', async () => {
    const s = fakeCosmos(); const box = mk(s).database('app').container('items', '/tenant');
    await box.upsert({ id: 'a', tenant: 't', n: 1 }); await box.upsert({ id: 'a', tenant: 't', n: 2 });
    expect((await box.read('a', 't'))?.n).toBe(2);
  });
  it('ETag が古いと CosmosConflictError、update は取り直して再実行する', async () => {
    const s = fakeCosmos(); const box = mk(s).database('app').container<any>('items', '/tenant');
    const v1 = await box.create({ id: 'a', tenant: 't', n: 1 });
    await box.replace({ id: 'a', tenant: 't', n: 2 });
    await expect(box.replace({ id: 'a', tenant: 't', n: 9 }, v1._etag)).rejects.toBeInstanceOf(CosmosConflictError);
    let first = true;
    const r = await box.update('a', 't', (cur: any) => {
      if (first) { first = false; s.items.get('["t"]|a')._etag = '"changed"'; } // 読んだ直後に他で更新された
      return { ...cur, n: cur.n + 1 };
    });
    expect(r.n).toBe(3);
  });
  it('id・コンテナ名に / ? # \\ は使えない。日本語や空白の id は署名とパスが一致して通る', async () => {
    const s = fakeCosmos(); const box = mk(s).database('app').container('items', '/tenant');
    await expect(box.read('a/b', 't')).rejects.toThrow(RangeError);
    await expect(box.read('', 't')).rejects.toThrow(RangeError);
    expect(() => mk(s).database('a?b')).toThrow(RangeError);
    await box.create({ id: '日本語 id', tenant: 't' });
    expect((await box.read('日本語 id', 't'))?.id).toBe('日本語 id');
  });
});

describe('クエリ', () => {
  it('継続トークンで全件を取得し、パラメーターを本文で渡す', async () => {
    const s = fakeCosmos({ pageSize: 2 }); const box = mk(s).database('app').container<any>('items', '/tenant');
    for (let i = 0; i < 5; i++) await box.create({ id: `i${i}`, tenant: 't', n: i });
    const rows = await box.query('SELECT * FROM c WHERE c.n >= @n', [{ name: '@n', value: 0 }], { partitionKey: 't' });
    expect(rows.map((r: any) => r.id)).toEqual(['i0', 'i1', 'i2', 'i3', 'i4']);
    const q = s.log.filter((l) => l.headers.get('x-ms-documentdb-isquery'));
    expect(q).toHaveLength(3);
    expect(q[0]!.body).toEqual({ query: 'SELECT * FROM c WHERE c.n >= @n', parameters: [{ name: '@n', value: 0 }] });
    expect(q[0]!.headers.get('content-type')).toBe('application/query+json');
    expect(q[1]!.headers.get('x-ms-continuation')).toBe('2');
  });
  it('パーティションキーなしはクロスパーティション、maxItems で打ち切る', async () => {
    const s = fakeCosmos({ pageSize: 2 }); const box = mk(s).database('app').container<any>('items', '/tenant');
    for (let i = 0; i < 5; i++) await box.create({ id: `i${i}`, tenant: i % 2 ? 'a' : 'b' });
    const rows = await box.query('SELECT * FROM c', [], { maxItems: 3 });
    expect(rows).toHaveLength(3);
    expect(s.log.at(-1)!.headers.get('x-ms-documentdb-query-enablecrosspartition')).toBe('True');
  });
});

describe('再試行・エラー・除去', () => {
  it('429 は x-ms-retry-after-ms に従って再試行し、上限を超えたら CosmosError', async () => {
    const waits: number[] = [];
    const s = fakeCosmos({ throttle: 2 });
    const c = new CosmosClient({ connectionString: CS, fetch: s.fetch, now: () => DATE, sleep: async (ms) => { waits.push(ms); } });
    await c.database('app').container('items', '/tenant').create({ id: 'a', tenant: 't' });
    expect(waits).toEqual([7, 7]);
    const s2 = fakeCosmos({ throttle: 99 });
    const c2 = new CosmosClient({ connectionString: CS, fetch: s2.fetch, now: () => DATE, sleep: async () => {}, maxRetries: 1 });
    await expect(c2.database('app').container('items', '/tenant').create({ id: 'a', tenant: 't' })).rejects.toBeInstanceOf(CosmosError);
  });
  it('署名が不正だと 401（エラー文に鍵を含めない）', async () => {
    const s = fakeCosmos();
    const bad = new CosmosClient({ connectionString: `AccountEndpoint=https://a/;AccountKey=${Buffer.from('another-key-another-key-another!').toString('base64')}`, fetch: s.fetch, now: () => DATE });
    const e = await bad.database('app').container('items', '/tenant').read('a', 't').catch((x) => x);
    expect(e.status).toBe(401);
    expect(e.message).not.toContain('another');
  });
  it('システムプロパティを再帰的に除く', () => {
    expect(stripCosmosSystemProperties({ id: 'a', _rid: 'x', _etag: 'e', _ts: 1, child: [{ _self: 's', v: 1 }] })).toEqual({ id: 'a', child: [{ v: 1 }] });
  });
});
