/**
 * Cloudflare Workers の API（Hono 4.13）。D1・KV・環境変数の Bindings を型付きで受け、items の API を提供する。
 *
 * - ミドルウェア: request-id → secure-headers（API 向けに CSP default-src 'none'）→ CORS（CORS_ORIGINS の許可リスト）→ 本文サイズの上限。
 * - 入力検証: hono/validator と zod を組み合わせた zv()（@hono/zod-validator なしで同じ書き方）。誤りは 400 の problem+json。
 * - 認証: Bearer の JWT を JWKS で検証（hono/jwt の verifyWithJwks。RS256 / ES256 のみ）。iss・aud・exp を確かめ、
 *   exp のないトークンは拒否する（hono の verify は exp が無いと素通りするため）。requireScope() で 403。
 *   hono 組み込みの jwk ミドルウェアはリクエストごとに JWKS を取得するので、ここでは isolate 内に TTL つきでキャッシュする。
 * - エラー: app.onError と app.notFound で JSON（application/problem+json）。500 は中身を返さず console.error に出す。
 * - ルート: /healthz（公開）、/api/items（認証あり。GET 一覧・GET 1 件（KV に 60 秒キャッシュ）・POST・DELETE）。
 *
 * テーブル（d1Repository の 0001_init.sql と同じ items を使う。単体で使うなら最低限これを migrations/ に置く）:
 *   CREATE TABLE items (id TEXT PRIMARY KEY, owner_id TEXT NOT NULL, name TEXT NOT NULL, description TEXT,
 *     version INTEGER NOT NULL DEFAULT 1, created_at TEXT NOT NULL, updated_at TEXT NOT NULL, UNIQUE (owner_id, name));
 * 設定: 同梱の wrangler.json（D1・KV の ID はプレースホルダー）。秘密は `wrangler secret put` で入れる（この API は秘密を使わない）。
 * 注意: KV は結果整合（書き込みが他の拠点に届くまで最大 60 秒程度）。キャッシュの削除も即時には全拠点に届かない。
 */
import { Hono } from 'hono';
import type { Context, MiddlewareHandler, ValidationTargets } from 'hono';
import { bodyLimit } from 'hono/body-limit';
import { cors } from 'hono/cors';
import { HTTPException } from 'hono/http-exception';
import { decode, verifyWithJwks } from 'hono/jwt';
import { requestId } from 'hono/request-id';
import { secureHeaders } from 'hono/secure-headers';
import type { ContentfulStatusCode } from 'hono/utils/http-status';
import { validator } from 'hono/validator';
import type { D1Database, KVNamespace } from '@cloudflare/workers-types';
import { z } from 'zod';

export type Bindings = {
  DB: D1Database;
  CACHE: KVNamespace;
  APP_ENV: 'development' | 'staging' | 'production';
  /** 許可するオリジン（カンマ区切り）。例: https://app.example.com,http://localhost:5173 */
  CORS_ORIGINS: string;
  JWT_ISSUER: string;
  /** 受け付ける aud（カンマ区切り可） */
  JWT_AUDIENCE: string;
  JWKS_URL: string;
};

export type AuthUser = { sub: string; scopes: string[] };
export type AppEnv = { Bindings: Bindings; Variables: { user: AuthUser; requestId: string } };

type JsonWebKey = NonNullable<Parameters<typeof verifyWithJwks>[1]['keys']>[number];
type AllowedAlgorithms = Parameters<typeof verifyWithJwks>[1]['allowedAlgorithms'];

export const PROBLEM_JSON = 'application/problem+json';
const ALGORITHMS: AllowedAlgorithms = ['RS256', 'ES256'];
const STATUS_TITLES: Record<number, string> = { 400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 413: 'Content Too Large', 415: 'Unsupported Media Type' };

// --- problem+json ---------------------------------------------------------------------------

export function problem(c: Context, status: ContentfulStatusCode, title: string, detail?: string, extra: Record<string, unknown> = {}, headers: Record<string, string> = {}) {
  const body = { type: 'about:blank', title, status, ...(detail ? { detail } : {}), instance: new URL(c.req.url).pathname, requestId: c.get('requestId'), ...extra };
  return c.body(JSON.stringify(body), status, { 'Content-Type': PROBLEM_JSON, ...headers });
}

// --- 入力検証（hono/validator + zod）------------------------------------------------------------

/** zod のスキーマで検証し、通れば型付きの値を c.req.valid(target) で受け取れるようにする。誤りは 400。 */
export function zv<Target extends keyof ValidationTargets, Schema extends z.ZodType>(target: Target, schema: Schema) {
  return validator(target, async (value, c) => {
    const result = await schema.safeParseAsync(value);
    if (!result.success) {
      const errors = result.error.issues.map((i) => ({ path: [target, ...i.path.map(String)], message: i.message, code: i.code }));
      return problem(c, 400, 'Bad Request', '入力内容に誤りがある', { errors });
    }
    return result.data as z.output<Schema>;
  });
}

// --- 認証（JWKS のキャッシュつき）---------------------------------------------------------------

export type JwksSource = (env: Bindings, options: { forceRefresh: boolean }) => Promise<JsonWebKey[]>;

const JWKS_TTL_MS = 10 * 60 * 1000;
const JWKS_REFRESH_COOLDOWN_MS = 30 * 1000;
const jwksCache = new Map<string, { keys: JsonWebKey[]; fetchedAt: number }>();

/** JWKS_URL から取得し、isolate 内に 10 分キャッシュする。未知の kid のときは 30 秒に 1 回まで取り直す。失敗時は古い鍵で続ける。 */
export const fetchJwks: JwksSource = async (env, { forceRefresh }) => {
  const cached = jwksCache.get(env.JWKS_URL);
  const age = cached ? Date.now() - cached.fetchedAt : Infinity;
  if (cached && age < JWKS_TTL_MS && (!forceRefresh || age < JWKS_REFRESH_COOLDOWN_MS)) return cached.keys;
  try {
    const res = await fetch(env.JWKS_URL, { signal: AbortSignal.timeout(5000), headers: { accept: 'application/json' } });
    if (!res.ok) throw new Error(`JWKS の取得に失敗: ${res.status}`);
    const data = (await res.json()) as { keys?: unknown };
    if (!Array.isArray(data.keys)) throw new Error('JWKS の形式が不正');
    const keys = data.keys as JsonWebKey[];
    jwksCache.set(env.JWKS_URL, { keys, fetchedAt: Date.now() });
    return keys;
  } catch (err) {
    if (cached) return cached.keys; // 一時的な障害では古い鍵で続ける
    throw new JwksUnavailableError(err);
  }
};

export class JwksUnavailableError extends Error {
  constructor(cause: unknown) {
    super('JWKS を取得できない', { cause });
    this.name = 'JwksUnavailableError';
  }
}

function challenge(error?: string, description?: string, scope?: string) {
  const params = ['realm="api"', error && `error="${error}"`, description && `error_description="${description}"`, scope && `scope="${scope}"`];
  return `Bearer ${params.filter(Boolean).join(', ')}`;
}

/** Bearer の JWT を検証して c.var.user に入れる。 */
export function bearerJwt(jwks: JwksSource = fetchJwks): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const header = c.req.header('Authorization');
    if (!header) return problem(c, 401, 'Unauthorized', '認証が必要', {}, { 'WWW-Authenticate': challenge() });
    const [scheme, token, ...rest] = header.trim().split(/\s+/);
    if (scheme?.toLowerCase() !== 'bearer' || !token || rest.length) {
      return problem(c, 401, 'Unauthorized', 'Authorization は Bearer で送る', {}, { 'WWW-Authenticate': challenge('invalid_request') });
    }
    const reject = (description: string, detail: string) =>
      problem(c, 401, 'Unauthorized', detail, {}, { 'WWW-Authenticate': challenge('invalid_token', description) });
    let kid: string | undefined;
    try {
      kid = decode(token).header.kid;
    } catch {
      return reject('malformed token', 'トークンの形式が不正');
    }
    let payload: Record<string, unknown>;
    try {
      let keys = await jwks(c.env, { forceRefresh: false });
      if (kid && !keys.some((k) => k.kid === kid)) keys = await jwks(c.env, { forceRefresh: true }); // 鍵のローテーション
      payload = await verifyWithJwks(token, {
        keys,
        allowedAlgorithms: ALGORITHMS,
        verification: { iss: c.env.JWT_ISSUER, aud: c.env.JWT_AUDIENCE.split(',').map((s) => s.trim()).filter(Boolean) },
      });
    } catch (err) {
      if (err instanceof JwksUnavailableError) {
        console.error('JWKS を取得できない', { requestId: c.get('requestId'), cause: String(err.cause) });
        return problem(c, 503, 'Service Unavailable', '認証基盤に接続できない。しばらくして再試行する', {}, { 'Retry-After': '30' });
      }
      const name = err instanceof Error ? err.name : '';
      return reject(name === 'JwtTokenExpired' ? 'token expired' : 'invalid token', 'トークンを検証できない');
    }
    if (typeof payload.exp !== 'number') return reject('missing claim exp', 'トークンに exp がない');
    if (typeof payload.sub !== 'string' || !payload.sub) return reject('missing claim sub', 'トークンに sub がない');
    const scopeClaim = payload.scope ?? payload.scp;
    const scopes = typeof scopeClaim === 'string' ? scopeClaim.split(' ').filter(Boolean) : Array.isArray(scopeClaim) ? scopeClaim.filter((s): s is string => typeof s === 'string') : [];
    c.set('user', { sub: payload.sub, scopes });
    await next();
  };
}

/** 指定のスコープをすべて要求する（bearerJwt の後に置く）。 */
export function requireScope(...scopes: string[]): MiddlewareHandler<AppEnv> {
  return async (c, next) => {
    const user = c.get('user');
    if (!scopes.every((s) => user.scopes.includes(s))) {
      return problem(c, 403, 'Forbidden', 'この操作に必要な権限（スコープ）がない', {}, { 'WWW-Authenticate': challenge('insufficient_scope', undefined, scopes.join(' ')) });
    }
    await next();
  };
}

// --- items のルート -----------------------------------------------------------------------------

const ItemCreate = z.strictObject({
  name: z.string().trim().min(1).max(100),
  description: z.string().max(2000).nullish(),
});
const ListQuery = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(20),
  offset: z.coerce.number().int().min(0).max(10_000).default(0),
});
const IdParam = z.object({ id: z.uuid() });

type ItemRow = { id: string; name: string; description: string | null; version: number; created_at: string; updated_at: string };
const ITEM_COLUMNS = 'id, name, description, version, created_at, updated_at';
const cacheKey = (owner: string, id: string) => `item:${owner}:${id}`;

function itemsRoutes() {
  return new Hono<AppEnv>()
    .get('/', zv('query', ListQuery), async (c) => {
      const { limit, offset } = c.req.valid('query');
      const { results } = await c.env.DB.prepare(`SELECT ${ITEM_COLUMNS} FROM items WHERE owner_id = ?1 ORDER BY created_at, id LIMIT ?2 OFFSET ?3`)
        .bind(c.var.user.sub, limit, offset)
        .all<ItemRow>();
      return c.json({ items: results, limit, offset });
    })
    .get('/:id', zv('param', IdParam), async (c) => {
      const { id } = c.req.valid('param');
      const key = cacheKey(c.var.user.sub, id);
      const cached = await c.env.CACHE.get<ItemRow>(key, 'json');
      if (cached) return c.json(cached, 200, { 'X-Cache': 'HIT' });
      const row = await c.env.DB.prepare(`SELECT ${ITEM_COLUMNS} FROM items WHERE id = ?1 AND owner_id = ?2`).bind(id, c.var.user.sub).first<ItemRow>();
      if (!row) return problem(c, 404, 'Not Found', 'item が見つからない');
      // 書き込みは応答を待たせない（waitUntil）。テストなど executionCtx がない環境ではそのまま待つ。
      const put = c.env.CACHE.put(key, JSON.stringify(row), { expirationTtl: 60 });
      runInBackground(c, put);
      return c.json(row, 200, { 'X-Cache': 'MISS' });
    })
    .post('/', requireScope('items:write'), zv('json', ItemCreate), async (c) => {
      const input = c.req.valid('json');
      const now = new Date().toISOString();
      const row: ItemRow = { id: crypto.randomUUID(), name: input.name, description: input.description ?? null, version: 1, created_at: now, updated_at: now };
      try {
        await c.env.DB.prepare('INSERT INTO items (id, owner_id, name, description, version, created_at, updated_at) VALUES (?1, ?2, ?3, ?4, 1, ?5, ?5)')
          .bind(row.id, c.var.user.sub, row.name, row.description, now)
          .run();
      } catch (err) {
        if (String(err instanceof Error ? err.message : err).includes('UNIQUE constraint failed')) {
          return problem(c, 409, 'Conflict', '同じ名前の item がすでにある');
        }
        throw err;
      }
      return c.json(row, 201, { Location: `${new URL(c.req.url).pathname.replace(/\/$/, '')}/${row.id}` });
    })
    .delete('/:id', requireScope('items:write'), zv('param', IdParam), async (c) => {
      const { id } = c.req.valid('param');
      const res = await c.env.DB.prepare('DELETE FROM items WHERE id = ?1 AND owner_id = ?2').bind(id, c.var.user.sub).run();
      if (res.meta.changes === 0) return problem(c, 404, 'Not Found', 'item が見つからない');
      runInBackground(c, c.env.CACHE.delete(cacheKey(c.var.user.sub, id)));
      return c.body(null, 204);
    });
}

function runInBackground(c: Context, promise: Promise<unknown>) {
  const task = promise.catch((err) => console.error('バックグラウンド処理に失敗', err));
  try {
    c.executionCtx.waitUntil(task);
  } catch {
    // executionCtx がない（app.request() のテストなど）。task はそのまま進む。
  }
}

// --- アプリ ---------------------------------------------------------------------------------------

export type CreateAppOptions = {
  /** JWKS の取得元（テストで差し替える）。既定は JWKS_URL からキャッシュつきで取得。 */
  jwks?: JwksSource;
  maxBodyBytes?: number;
};

export function createApp(options: CreateAppOptions = {}) {
  const app = new Hono<AppEnv>();

  app.use('*', requestId());
  app.use('*', secureHeaders({ contentSecurityPolicy: { defaultSrc: ["'none'"], frameAncestors: ["'none'"] }, crossOriginResourcePolicy: 'same-site' }));
  app.use(
    '*',
    cors({
      origin: (origin, c) => {
        const allowed = String(c.env?.CORS_ORIGINS ?? '').split(',').map((s) => s.trim()).filter(Boolean);
        return allowed.includes(origin) ? origin : null;
      },
      allowMethods: ['GET', 'POST', 'DELETE', 'OPTIONS'],
      allowHeaders: ['Authorization', 'Content-Type'],
      exposeHeaders: ['X-Request-Id', 'Location'],
      maxAge: 600,
    }),
  );
  app.use('*', bodyLimit({ maxSize: options.maxBodyBytes ?? 64 * 1024, onError: (c) => problem(c, 413, 'Content Too Large', '本文が大きすぎる') }));

  app.get('/healthz', (c) => c.json({ status: 'ok', env: c.env.APP_ENV }));

  const api = new Hono<AppEnv>();
  api.use('*', bearerJwt(options.jwks));
  api.route('/items', itemsRoutes());
  app.route('/api', api);

  app.notFound((c) => problem(c, 404, 'Not Found', 'パスが見つからない'));
  app.onError((err, c) => {
    if (err instanceof HTTPException) {
      const res = err.getResponse();
      const headers: Record<string, string> = {};
      const www = res.headers.get('WWW-Authenticate');
      if (www) headers['WWW-Authenticate'] = www;
      return problem(c, err.status, res.statusText || STATUS_TITLES[err.status] || 'Error', err.message || undefined, {}, headers);
    }
    console.error('想定外の例外', { requestId: c.get('requestId'), path: c.req.path, error: err instanceof Error ? err.stack : String(err) });
    return problem(c, 500, 'Internal Server Error', 'サーバー内部でエラーが発生した');
  });
  return app;
}

const app = createApp();
export default app;
