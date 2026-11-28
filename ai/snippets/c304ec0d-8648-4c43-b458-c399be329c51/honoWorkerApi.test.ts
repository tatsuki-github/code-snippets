/**
 * honoWorkerApi のテスト。app.request() に偽の D1（node:sqlite のメモリ DB で SQL を実行し、文と bind を記録）と
 * 偽の KV（Map）を Bindings として渡す。JWT は crypto.subtle で作った RSA 鍵で署名し、JWKS の取得は差し替える。
 */
import { DatabaseSync } from 'node:sqlite';
import type { D1Database, KVNamespace } from '@cloudflare/workers-types';
import { sign } from 'hono/jwt';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';
import { PROBLEM_JSON, createApp, fetchJwks, type Bindings, type JwksSource } from './honoWorkerApi';

const SCHEMA = `CREATE TABLE items (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL, description TEXT,
  version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (owner_id, name));`;

class FakeD1 {
  readonly calls: { sql: string; binds: unknown[] }[] = [];
  readonly sqlite = new DatabaseSync(':memory:');
  constructor() {
    this.sqlite.exec(SCHEMA);
  }
  prepare(sql: string) {
    const db = this;
    const make = (binds: unknown[]) => ({
      bind: (...v: unknown[]) => make(v),
      exec() {
        db.calls.push({ sql, binds });
        try {
          const st = db.sqlite.prepare(sql);
          const params = binds as (string | number | null)[];
          if (st.columns().length) return { success: true, results: st.all(...params).map((r) => ({ ...r })), meta: { changes: 0 } };
          return { success: true, results: [], meta: { changes: Number(st.run(...params).changes) } };
        } catch (err) {
          throw new Error(`D1_ERROR: ${(err as Error).message}: SQLITE_CONSTRAINT`);
        }
      },
      async all() {
        return this.exec();
      },
      async run() {
        return this.exec();
      },
      async first() {
        return this.exec().results[0] ?? null;
      },
    });
    return make([]);
  }
}

class FakeKV {
  readonly store = new Map<string, string>();
  readonly puts: { key: string; options: unknown }[] = [];
  async get(key: string, type?: string) {
    const v = this.store.get(key);
    return v === undefined ? null : type === 'json' ? JSON.parse(v) : v;
  }
  async put(key: string, value: string, options?: unknown) {
    this.puts.push({ key, options });
    this.store.set(key, value);
  }
  async delete(key: string) {
    this.store.delete(key);
  }
}

const ISS = 'https://issuer.example.com/';
const AUD = 'https://api.example.com';
let privateJwk: JsonWebKey & { kid: string; alg: string };
let publicJwk: JsonWebKey & { kid: string; alg: string };

beforeAll(async () => {
  const pair = (await crypto.subtle.generateKey(
    { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
    true,
    ['sign', 'verify'],
  )) as CryptoKeyPair;
  privateJwk = { ...(await crypto.subtle.exportKey('jwk', pair.privateKey)), kid: 'k1', alg: 'RS256' };
  publicJwk = { ...(await crypto.subtle.exportKey('jwk', pair.publicKey)), kid: 'k1', alg: 'RS256' };
});

async function token(overrides: Record<string, unknown> = {}, key: JsonWebKey = privateJwk) {
  const now = Math.floor(Date.now() / 1000);
  const claims = { iss: ISS, aud: AUD, sub: 'user-1', iat: now, exp: now + 600, scope: 'items:read items:write', ...overrides };
  for (const [k, v] of Object.entries(claims)) if (v === undefined) delete (claims as Record<string, unknown>)[k];
  return sign(claims, key as Parameters<typeof sign>[1]);
}

describe('honoWorkerApi', () => {
  let db: FakeD1;
  let kv: FakeKV;
  let env: Bindings;
  let jwks: ReturnType<typeof vi.fn<JwksSource>>;
  let waits: Promise<unknown>[];
  let app: ReturnType<typeof createApp>;

  beforeEach(() => {
    db = new FakeD1();
    kv = new FakeKV();
    env = {
      DB: db as unknown as D1Database,
      CACHE: kv as unknown as KVNamespace,
      APP_ENV: 'development',
      CORS_ORIGINS: 'https://app.example.com, http://localhost:5173',
      JWT_ISSUER: ISS,
      JWT_AUDIENCE: AUD,
      JWKS_URL: 'https://issuer.example.com/.well-known/jwks.json',
    };
    jwks = vi.fn<JwksSource>(async () => [publicJwk]);
    waits = [];
    app = createApp({ jwks, maxBodyBytes: 1024 });
  });

  const ctx = () => ({ waitUntil: (p: Promise<unknown>) => void waits.push(p), passThroughOnException: () => {}, props: {} });
  const call = async (path: string, init: RequestInit & { auth?: string | null } = {}) => {
    const headers = new Headers(init.headers);
    const auth = init.auth === undefined ? await token() : init.auth;
    if (auth) headers.set('Authorization', `Bearer ${auth}`);
    return app.request(path, { ...init, headers }, env, ctx());
  };
  const post = (body: unknown, init: RequestInit & { auth?: string | null } = {}) =>
    call('/api/items', { method: 'POST', body: JSON.stringify(body), ...init, headers: { 'Content-Type': 'application/json', ...init.headers } });

  it('healthz は認証なしで返し、セキュリティヘッダーとリクエスト ID を付ける', async () => {
    const res = await app.request('/healthz', {}, env);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok', env: 'development' });
    expect(res.headers.get('content-security-policy')).toContain("default-src 'none'");
    expect(res.headers.get('x-content-type-options')).toBe('nosniff');
    expect(res.headers.get('x-request-id')).toMatch(/^[\w-]+$/);
  });

  it('作成・取得（KV に 60 秒キャッシュ）・一覧・削除', async () => {
    const created = await post({ name: '  見積書  ', description: 'メモ' });
    expect(created.status).toBe(201);
    const item = (await created.json()) as { id: string; name: string };
    expect(item.name).toBe('見積書');
    expect(created.headers.get('location')).toBe(`/api/items/${item.id}`);
    expect(db.calls.at(-1)?.binds.slice(1, 4)).toEqual(['user-1', '見積書', 'メモ']);

    const first = await call(`/api/items/${item.id}`);
    expect(first.headers.get('x-cache')).toBe('MISS');
    await Promise.all(waits);
    expect(kv.puts).toEqual([{ key: `item:user-1:${item.id}`, options: { expirationTtl: 60 } }]);
    const second = await call(`/api/items/${item.id}`);
    expect(second.headers.get('x-cache')).toBe('HIT');
    expect(((await second.json()) as { name: string }).name).toBe('見積書');

    const list = (await (await call('/api/items?limit=10')).json()) as { items: unknown[]; limit: number };
    expect(list.items).toHaveLength(1);
    expect(list.limit).toBe(10);

    expect((await call(`/api/items/${item.id}`, { method: 'DELETE' })).status).toBe(204);
    await Promise.all(waits);
    expect(kv.store.size).toBe(0);
    expect((await call(`/api/items/${item.id}`, { method: 'DELETE' })).status).toBe(404);
  });

  it('他人の item は 404（所有者で絞る）', async () => {
    const item = (await (await post({ name: 'a' })).json()) as { id: string };
    const res = await call(`/api/items/${item.id}`, { auth: await token({ sub: 'user-2' }) });
    expect(res.status).toBe(404);
    expect(res.headers.get('content-type')).toBe(PROBLEM_JSON);
  });

  it('同名は 409（D1 の UNIQUE 制約違反を変換）', async () => {
    await post({ name: 'same' });
    const res = await post({ name: 'same' });
    expect(res.status).toBe(409);
    expect(await res.json()).toMatchObject({ title: 'Conflict', detail: '同じ名前の item がすでにある', instance: '/api/items' });
  });

  it('入力の誤りは 400 の problem+json（場所つき）', async () => {
    const res = await post({ name: '', extra: 1 });
    expect(res.status).toBe(400);
    const body = (await res.json()) as { errors: { path: string[] }[] };
    expect(body.errors.map((e) => e.path.join('.'))).toEqual(expect.arrayContaining(['json.name']));
    expect((await call('/api/items?limit=0')).status).toBe(400);
    expect((await call('/api/items/not-a-uuid')).status).toBe(400);
    // JSON ではない本文
    const bad = await call('/api/items', { method: 'POST', body: '{', headers: { 'Content-Type': 'application/json' } });
    expect(bad.status).toBe(400);
    expect(bad.headers.get('content-type')).toBe(PROBLEM_JSON);
    expect(((await bad.json()) as { title: string }).title).toBe('Bad Request');
  });

  it('本文サイズの上限で 413', async () => {
    const res = await post({ name: 'a', description: 'x'.repeat(2000) });
    expect(res.status).toBe(413);
    expect(res.headers.get('content-type')).toBe(PROBLEM_JSON);
  });

  it('認証: なし・形式違い・期限切れ・aud 違い・exp なし・別の鍵は 401', async () => {
    const none = await call('/api/items', { auth: null });
    expect(none.status).toBe(401);
    expect(none.headers.get('www-authenticate')).toBe('Bearer realm="api"');
    const basic = await app.request('/api/items', { headers: { Authorization: 'Basic abc' } }, env);
    expect(basic.headers.get('www-authenticate')).toContain('error="invalid_request"');
    const now = Math.floor(Date.now() / 1000);
    const cases: [Promise<string> | string, string][] = [
      [token({ exp: now - 10 }), 'token expired'],
      [token({ aud: 'https://other.example.com' }), 'invalid token'],
      [token({ iss: 'https://evil.example.com/' }), 'invalid token'],
      [token({ exp: undefined }), 'missing claim exp'],
      [token({ sub: undefined }), 'missing claim sub'],
      ['abc.def', 'malformed token'],
    ];
    for (const [t, description] of cases) {
      const res = await call('/api/items', { auth: await t });
      expect(res.status, description).toBe(401);
      expect(res.headers.get('www-authenticate')).toBe(`Bearer realm="api", error="invalid_token", error_description="${description}"`);
    }
    // 同じ kid を名乗る別の鍵
    const other = (await crypto.subtle.generateKey(
      { name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' },
      true,
      ['sign', 'verify'],
    )) as CryptoKeyPair;
    const forged = await token({}, { ...(await crypto.subtle.exportKey('jwk', other.privateKey)), kid: 'k1', alg: 'RS256' } as JsonWebKey);
    expect((await call('/api/items', { auth: forged })).status).toBe(401);
    // HS256（共有秘密）は受け付けない
    const hs = await sign({ iss: ISS, aud: AUD, sub: 'x', exp: now + 60 }, 'secret', 'HS256');
    expect((await call('/api/items', { auth: hs })).status).toBe(401);
  });

  it('未知の kid のときだけ JWKS を取り直す', async () => {
    await call('/api/items');
    expect(jwks).toHaveBeenCalledTimes(1);
    expect(jwks.mock.calls[0]?.[1]).toEqual({ forceRefresh: false });
    await call('/api/items', { auth: await token({}, { ...privateJwk, kid: 'k2' } as JsonWebKey) });
    expect(jwks.mock.calls.at(-1)?.[1]).toEqual({ forceRefresh: true });
  });

  it('JWKS が取れないときは 503', async () => {
    const down = createApp({ jwks: async () => fetchJwks({ ...env, JWKS_URL: 'https://down.example.com/jwks' }, { forceRefresh: false }) });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockRejectedValue(new TypeError('network down'));
    try {
      const res = await down.request('/api/items', { headers: { Authorization: `Bearer ${await token()}` } }, env);
      expect(res.status).toBe(503);
      expect(res.headers.get('retry-after')).toBe('30');
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('fetchJwks はキャッシュし、障害時は古い鍵で続ける', async () => {
    const url = `https://issuer.example.com/jwks-${Math.random()}`;
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValue(Response.json({ keys: [publicJwk] }));
    try {
      const e = { ...env, JWKS_URL: url };
      expect(await fetchJwks(e, { forceRefresh: false })).toEqual([publicJwk]);
      expect(await fetchJwks(e, { forceRefresh: false })).toEqual([publicJwk]);
      expect(await fetchJwks(e, { forceRefresh: true })).toEqual([publicJwk]); // cooldown 中は取り直さない
      expect(fetchSpy).toHaveBeenCalledTimes(1);
      expect(fetchSpy.mock.calls[0]?.[1]?.signal).toBeInstanceOf(AbortSignal);
    } finally {
      fetchSpy.mockRestore();
    }
  });

  it('スコープ不足は 403 insufficient_scope', async () => {
    const res = await post({ name: 'a' }, { auth: await token({ scope: 'items:read' }) });
    expect(res.status).toBe(403);
    expect(res.headers.get('www-authenticate')).toBe('Bearer realm="api", error="insufficient_scope", scope="items:write"');
    // Entra ID 形式の scp も読む
    expect((await post({ name: 'b' }, { auth: await token({ scope: undefined, scp: 'items:write' }) })).status).toBe(201);
  });

  it('CORS は許可したオリジンだけ', async () => {
    const pre = (origin: string) =>
      app.request('/api/items', { method: 'OPTIONS', headers: { Origin: origin, 'Access-Control-Request-Method': 'POST' } }, env);
    expect((await pre('https://app.example.com')).headers.get('access-control-allow-origin')).toBe('https://app.example.com');
    expect((await pre('https://evil.example.com')).headers.get('access-control-allow-origin')).toBeNull();
  });

  it('存在しないパスと想定外の例外は JSON（500 は中身を出さない）', async () => {
    const nf = await app.request('/nope', {}, env);
    expect(nf.status).toBe(404);
    expect(nf.headers.get('content-type')).toBe(PROBLEM_JSON);
    const errSpy = vi.spyOn(console, 'error').mockImplementation(() => {});
    db.sqlite.exec('DROP TABLE items');
    const res = await call('/api/items');
    expect(res.status).toBe(500);
    expect(await res.text()).not.toContain('no such table');
    expect(errSpy).toHaveBeenCalled();
    errSpy.mockRestore();
  });
});
