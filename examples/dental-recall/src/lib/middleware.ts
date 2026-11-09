import { HttpError, json, withHeaders, type Ctx, type Middleware } from './httpApp';

/** リクエスト ID の付与（受け取った値は形式が正しい場合のみ引き継ぐ）。ログとエラー応答の突き合わせ用。 */
export const requestId = (): Middleware => async (c, next) => {
  const incoming = c.req.headers.get('x-request-id');
  const id = incoming && /^[\w-]{8,64}$/.test(incoming) ? incoming : crypto.randomUUID();
  c.state.requestId = id;
  return withHeaders(await next(), { 'x-request-id': id });
};

/** 基本的なセキュリティヘッダー。CSP は画面を配信するアプリで必要に応じて指定する。 */
export const securityHeaders = (o: { hsts?: boolean; csp?: string } = {}): Middleware => async (_c, next) => {
  const h: Record<string, string> = { 'x-content-type-options': 'nosniff', 'x-frame-options': 'DENY', 'referrer-policy': 'strict-origin-when-cross-origin', 'cross-origin-opener-policy': 'same-origin' };
  if (o.hsts) h['strict-transport-security'] = 'max-age=31536000; includeSubDomains';
  if (o.csp) h['content-security-policy'] = o.csp;
  return withHeaders(await next(), h);
};

export type CorsOptions = { /** 許可するオリジンの一覧。店舗ごとに許可先が違うなど動的に決める場合は、(origin, ctx) => 許可するか を返す関数を渡す。 */ origins: readonly string[] | ((origin: string, c: Ctx) => boolean | Promise<boolean>); methods?: string[]; headers?: string[]; credentials?: boolean; maxAgeSec?: number };
/** 許可リスト方式の CORS（一覧または判定関数）。'*' と credentials の併用は禁止。許可外のオリジンには CORS ヘッダーを付けない（プリフライトは 403）。 */
export const cors = (o: CorsOptions): Middleware => {
  const list = typeof o.origins === 'function' ? null : o.origins;
  if (o.credentials && list?.includes('*')) throw new Error('credentials と "*" は併用できません');
  const methods = (o.methods ?? ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).join(', ');
  const headers = (o.headers ?? ['content-type', 'authorization']).join(', ');
  return async (c, next) => {
    const origin = c.req.headers.get('origin');
    const allowed = origin !== null && (list ? list.includes('*') || list.includes(origin) : await (o.origins as (origin: string, c: Ctx) => boolean | Promise<boolean>)(origin, c));
    const base: Record<string, string> = { vary: 'Origin' };
    if (allowed) {
      base['access-control-allow-origin'] = list?.includes('*') ? '*' : origin;
      if (o.credentials) base['access-control-allow-credentials'] = 'true';
    }
    if (c.req.method === 'OPTIONS' && c.req.headers.has('access-control-request-method')) {
      if (!allowed) return new Response(null, { status: 403, headers: base });
      return new Response(null, { status: 204, headers: { ...base, 'access-control-allow-methods': methods, 'access-control-allow-headers': headers, 'access-control-max-age': String(o.maxAgeSec ?? 600) } });
    }
    return withHeaders(await next(), base);
  };
};

/** Content-Length が上限を超える場合に 413 を返す（実際の読み取り上限は readJson 側でも確認する）。 */
export const bodyLimit = (maxBytes: number): Middleware => async (c, next) => {
  if (Number(c.req.headers.get('content-length') ?? 0) > maxBytes) throw new HttpError(413, 'リクエストが大きすぎます', 'payload_too_large');
  return next();
};

/**
 * 利用者の IP を取り出す。cf-connecting-ip（Cloudflare 配下でのみ信頼できる）を優先し、なければ X-Forwarded-For の「右から proxyHops 番目」を使う。
 * 左端はクライアントが自由に書ける値で、プロキシは右に足していくだけなので、左端を使うと IP を変えるだけで制限を回避できる。
 */
export const clientIp = (c: Ctx, proxyHops = 1): string => {
  const cf = c.req.headers.get('cf-connecting-ip');
  if (cf) return cf.trim();
  const parts = (c.req.headers.get('x-forwarded-for') ?? '').split(',').map((s) => s.trim()).filter(Boolean);
  return parts[Math.max(0, parts.length - proxyHops)] ?? 'unknown';
};
export type RateLimitOptions = { limit: number; windowMs: number; key?: (c: Ctx) => string; /** 手前にあるプロキシの段数（既定 1） */ proxyHops?: number; now?: () => number; maxKeys?: number };
/** 固定窓のレート制限（メモリ内）。複数台構成では Redis / Durable Objects / API Gateway 側で行うこと。 */
export const rateLimit = (o: RateLimitOptions): Middleware => {
  const now = o.now ?? Date.now;
  const buckets = new Map<string, { count: number; resetAt: number }>();
  const maxKeys = o.maxKeys ?? 10_000;
  return async (c, next) => {
    const t = now();
    const key = (o.key ?? ((x) => clientIp(x, o.proxyHops)))(c);
    if (buckets.size >= maxKeys) for (const [k, b] of buckets) if (b.resetAt <= t) buckets.delete(k);
    if (buckets.size >= maxKeys) buckets.delete(buckets.keys().next().value as string);
    let b = buckets.get(key);
    if (!b || b.resetAt <= t) buckets.set(key, (b = { count: 0, resetAt: t + o.windowMs }));
    b.count++;
    const remaining = Math.max(0, o.limit - b.count);
    if (b.count > o.limit) {
      const retry = Math.ceil((b.resetAt - t) / 1000);
      return json({ error: { code: 'rate_limited', message: 'リクエストが多すぎます。しばらくしてからお試しください' } }, { status: 429, headers: { 'retry-after': String(retry), 'x-ratelimit-remaining': '0' } });
    }
    return withHeaders(await next(), { 'x-ratelimit-limit': String(o.limit), 'x-ratelimit-remaining': String(remaining) });
  };
};

/**
 * 特定のパス配下（prefix 自身とその下）だけにミドルウェアを適用する。例: 未認証の入口 /api/shared/ だけ厳しいレート制限をかける。
 * mw は **1 回だけ作ったもの**を渡すこと。rateLimit のように状態（回数）を持つミドルウェアを、リクエストごとに作ると毎回リセットされて効かない。
 */
export const onPath = (prefix: string, mw: Middleware): Middleware => {
  const dir = prefix.endsWith('/') ? prefix : `${prefix}/`;
  return (c, next) => (c.url.pathname === dir.slice(0, -1) || c.url.pathname.startsWith(dir) ? mw(c, next) : next());
};

/** Authorization: Bearer を検証し、c.state.user に格納する。verify は無効なら null を返す。 */
export const bearerAuth = <U>(verify: (token: string) => Promise<U | null>, o: { optional?: boolean } = {}): Middleware => async (c, next) => {
  const m = /^Bearer ([\w.~+/=-]+)$/.exec(c.req.headers.get('authorization') ?? '');
  const user = m ? await verify(m[1]!) : null;
  if (!user && !o.optional) return json({ error: { code: 'unauthorized', message: '認証が必要です' } }, { status: 401, headers: { 'www-authenticate': 'Bearer' } });
  if (user) c.state.user = user;
  return next();
};

/** アクセスログ（メソッド・パス・ステータス・所要時間）。クエリ文字列はトークン混入を避けるため出力しない。 */
export const accessLog = (log: (line: Record<string, unknown>) => void = (l) => console.log(JSON.stringify(l))): Middleware => async (c, next) => {
  const t0 = performance.now();
  const res = await next();
  log({ requestId: c.state.requestId, method: c.req.method, path: c.url.pathname, status: res.status, ms: Math.round(performance.now() - t0) });
  return res;
};
