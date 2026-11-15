// 汎用 HTTP クライアント: 再試行（指数バックオフ + ジッター・Retry-After）・タイムアウト・レート制限・サーキットブレーカー・ページング・GraphQL。
// fetch（Node.js 20 以上・Deno・Bun・Workers）だけで動く。時計・待ち・乱数・fetch は差し替えられる。

export class HttpError extends Error {
  constructor(message: string, readonly status: number, readonly body: string, readonly attempts: number, readonly url: string) {
    super(message);
    this.name = 'HttpError';
  }
}
export class NetworkError extends Error {
  constructor(message: string, readonly attempts: number, readonly url: string, readonly timedOut = false, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'NetworkError';
  }
}
export class CircuitOpenError extends Error {
  constructor(readonly retryAfterMs: number) {
    super(`サーキットブレーカーが開いています（${Math.ceil(retryAfterMs / 1000)} 秒後に再試行できます）`);
    this.name = 'CircuitOpenError';
  }
}

// ---------------------------------------------------------------- Retry-After
/** Retry-After（秒数か HTTP 日付）をミリ秒にする。読めなければ null。 */
export const parseRetryAfter = (value: string | null | undefined, now = Date.now()): number | null => {
  if (!value) return null;
  const v = value.trim();
  if (/^\d+$/.test(v)) return Math.min(Number(v), 2 ** 31) * 1000;
  if (!/^[A-Za-z]/.test(v)) return null; // HTTP 日付は曜日の英字で始まる（Date.parse は '-5' や '1.5' のような文字列も日付として読んでしまう）
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : Math.max(0, t - now);
};

// ---------------------------------------------------------------- レート制限（トークンバケット）
export interface RateLimiter {
  /** 1 リクエスト分のトークンが取れるまで待つ。 */
  acquire(signal?: AbortSignal): Promise<void>;
}
export const createRateLimiter = ({ perSecond, burst = Math.max(1, Math.ceil(perSecond)), now = () => Date.now(), sleep = defaultSleep }: { perSecond: number; burst?: number; now?: () => number; sleep?: (ms: number, signal?: AbortSignal) => Promise<void> }): RateLimiter => {
  if (!(perSecond > 0)) throw new RangeError('perSecond は正の数にしてください');
  let tokens = burst;
  let last = now();
  let queue: Promise<void> = Promise.resolve();
  const refill = () => {
    const t = now();
    tokens = Math.min(burst, tokens + ((t - last) / 1000) * perSecond);
    last = t;
  };
  return {
    // 順番待ち（先に呼んだものから順に通す）
    acquire: (signal) => {
      const run = queue.then(async () => {
        for (;;) {
          signal?.throwIfAborted();
          refill();
          if (tokens >= 1) {
            tokens -= 1;
            return;
          }
          await sleep(Math.ceil(((1 - tokens) / perSecond) * 1000), signal);
        }
      });
      queue = run.catch(() => {});
      return run;
    },
  };
};

// ---------------------------------------------------------------- サーキットブレーカー
export type BreakerState = 'closed' | 'open' | 'half-open';
export interface CircuitBreaker {
  readonly state: BreakerState;
  /** 呼べるか確かめる（開いていれば CircuitOpenError）。半開きでは試験の 1 件だけ通す。 */
  before(): void;
  success(): void;
  failure(): void;
}
/** 連続の失敗が failureThreshold に達したら resetMs のあいだ開く（呼ばずに即エラー）。そのあと 1 件だけ試して、成功すれば閉じる。 */
export const createCircuitBreaker = ({ failureThreshold = 5, resetMs = 30_000, now = () => Date.now() }: { failureThreshold?: number; resetMs?: number; now?: () => number } = {}): CircuitBreaker => {
  let failures = 0;
  let openedAt = 0;
  let state: BreakerState = 'closed';
  let probing = false;
  return {
    get state() {
      return state === 'open' && now() - openedAt >= resetMs ? 'half-open' : state;
    },
    before() {
      if (state === 'open') {
        const wait = resetMs - (now() - openedAt);
        if (wait > 0) throw new CircuitOpenError(wait);
        state = 'half-open';
      }
      if (state === 'half-open') {
        if (probing) throw new CircuitOpenError(resetMs); // 試験の 1 件が実行中
        probing = true;
      }
    },
    success() {
      failures = 0;
      probing = false;
      state = 'closed';
    },
    failure() {
      probing = false;
      failures++;
      if (state === 'half-open' || failures >= failureThreshold) {
        state = 'open';
        openedAt = now();
      }
    },
  };
};

// ---------------------------------------------------------------- クライアント
const defaultSleep = (ms: number, signal?: AbortSignal): Promise<void> =>
  new Promise((resolve, reject) => {
    if (signal?.aborted) return reject(signal.reason);
    const t = setTimeout(() => {
      signal?.removeEventListener('abort', onAbort);
      resolve();
    }, ms);
    const onAbort = () => {
      clearTimeout(t);
      reject(signal!.reason);
    };
    signal?.addEventListener('abort', onAbort, { once: true });
  });

export interface RetryOptions {
  /** 再試行の回数（最初の 1 回を除く）。既定 3。 */
  retries?: number;
  baseMs?: number;
  maxMs?: number;
  /** 再試行する HTTP ステータス。既定は 408・425・429・500・502・503・504。 */
  statuses?: number[];
  /** 再試行してよいメソッド。既定は冪等なもの（GET・HEAD・PUT・DELETE・OPTIONS）。POST は idempotencyKey を付けたときだけ。 */
  methods?: string[];
}
export interface HttpClientOptions {
  baseUrl?: string;
  headers?: Record<string, string>;
  /** 1 回の試行のタイムアウト（ms）。既定 30000。 */
  timeoutMs?: number;
  retry?: RetryOptions | false;
  rateLimiter?: RateLimiter;
  circuitBreaker?: CircuitBreaker;
  /** 応答の本文の上限（バイト）。既定 10MB。 */
  maxResponseBytes?: number;
  /** baseUrl と別のオリジン（絶対 URL）を許す（既定 false。SSRF・認証情報の送り先の取り違えを防ぐ）。 */
  allowAbsoluteUrls?: boolean;
  fetch?: typeof fetch;
  sleep?: (ms: number, signal?: AbortSignal) => Promise<void>;
  random?: () => number;
  now?: () => number;
}
export interface RequestOptions {
  query?: Record<string, string | number | boolean | null | undefined | (string | number | boolean)[]>;
  headers?: Record<string, string>;
  /** JSON として送る本文（Content-Type を付ける）。 */
  json?: unknown;
  /** そのまま送る本文。 */
  body?: string | Uint8Array | URLSearchParams;
  signal?: AbortSignal;
  timeoutMs?: number;
  /** POST などを安全に再試行するための冪等キー（Idempotency-Key ヘッダーに入れ、再試行でも同じ値を送る）。true なら自動で作る。 */
  idempotencyKey?: string | true;
  /** 'json'（既定: 本文が JSON なら解析）・'text'・'arrayBuffer'。 */
  parse?: 'auto' | 'json' | 'text' | 'arrayBuffer';
  /** 2xx 以外でも例外にしない。 */
  throwOnError?: boolean;
  retry?: RetryOptions | false;
}
export interface HttpResponse<T = unknown> {
  status: number;
  headers: Headers;
  data: T;
  attempts: number;
  url: string;
}
const IDEMPOTENT = ['GET', 'HEAD', 'PUT', 'DELETE', 'OPTIONS'];
const RETRY_STATUSES = [408, 425, 429, 500, 502, 503, 504];
const SENSITIVE = /^(authorization|proxy-authorization|cookie|set-cookie|x-api-key)$/i;

export interface HttpClient {
  request<T = unknown>(method: string, path: string, options?: RequestOptions): Promise<HttpResponse<T>>;
  get<T = unknown>(path: string, options?: RequestOptions): Promise<HttpResponse<T>>;
  post<T = unknown>(path: string, options?: RequestOptions): Promise<HttpResponse<T>>;
  put<T = unknown>(path: string, options?: RequestOptions): Promise<HttpResponse<T>>;
  patch<T = unknown>(path: string, options?: RequestOptions): Promise<HttpResponse<T>>;
  delete<T = unknown>(path: string, options?: RequestOptions): Promise<HttpResponse<T>>;
}
export const createHttpClient = (o: HttpClientOptions = {}): HttpClient => {
  const doFetch = o.fetch ?? fetch;
  const sleep = o.sleep ?? defaultSleep;
  const random = o.random ?? Math.random;
  const now = o.now ?? Date.now;
  const maxBytes = o.maxResponseBytes ?? 10 * 1024 * 1024;
  const base = o.baseUrl ? new URL(o.baseUrl.endsWith('/') ? o.baseUrl : o.baseUrl + '/') : null;

  const buildUrl = (path: string, query: RequestOptions['query']): URL => {
    let url: URL;
    if (/^[a-z][a-z0-9+.-]*:/i.test(path) || path.startsWith('//')) {
      url = new URL(path);
      if (!/^https?:$/.test(url.protocol)) throw new Error(`http / https 以外は使えません: ${url.protocol}`);
      if (!o.allowAbsoluteUrls && (!base || url.origin !== base.origin)) throw new Error(`baseUrl と違うオリジンへは送れません（allowAbsoluteUrls: true で許可）: ${url.origin}`);
    } else {
      if (!base) throw new Error('相対パスには baseUrl が必要です');
      url = new URL(path.replace(/^\//, ''), base);
      if (url.origin !== base.origin) throw new Error('パスがオリジンを変えています');
    }
    for (const [k, v] of Object.entries(query ?? {})) {
      for (const x of Array.isArray(v) ? v : [v]) if (x !== undefined && x !== null) url.searchParams.append(k, String(x));
    }
    return url;
  };
  const backoff = (attempt: number, r: RetryOptions): number => {
    const cap = Math.min(r.maxMs ?? 30_000, (r.baseMs ?? 500) * 2 ** attempt);
    return Math.floor(random() * cap); // フルジッター: 0〜上限の一様乱数（同時に再試行が集中するのを避ける）
  };
  const readBody = async (res: Response, mode: NonNullable<RequestOptions['parse']>): Promise<unknown> => {
    const declared = Number(res.headers.get('content-length'));
    if (declared > maxBytes) {
      await res.body?.cancel().catch(() => {});
      throw new NetworkError(`応答が大きすぎます（${declared} バイト > ${maxBytes}）`, 0, res.url);
    }
    const chunks: Uint8Array[] = [];
    let total = 0;
    if (res.body) {
      const reader = res.body.getReader();
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        total += value.length;
        if (total > maxBytes) {
          await reader.cancel().catch(() => {});
          throw new NetworkError(`応答が大きすぎます（> ${maxBytes} バイト）`, 0, res.url);
        }
        chunks.push(value);
      }
    }
    const buf = new Uint8Array(total);
    let off = 0;
    for (const c of chunks) {
      buf.set(c, off);
      off += c.length;
    }
    if (mode === 'arrayBuffer') return buf.buffer;
    const text = new TextDecoder().decode(buf);
    if (mode === 'text') return text;
    if (mode === 'json' || (mode === 'auto' && /json/i.test(res.headers.get('content-type') ?? ''))) {
      if (text === '') return null;
      try {
        return JSON.parse(text);
      } catch (e) {
        if (mode === 'json') throw new NetworkError(`JSON として読めません: ${(e as Error).message}`, 0, res.url);
        return text;
      }
    }
    return text;
  };

  const request = async <T,>(method: string, path: string, opts: RequestOptions = {}): Promise<HttpResponse<T>> => {
    method = method.toUpperCase();
    const url = buildUrl(path, opts.query);
    const retry = opts.retry === false || o.retry === false ? false : { ...(o.retry || {}), ...(opts.retry || {}) };
    const maxRetries = retry === false ? 0 : retry.retries ?? 3;
    const idemKey = opts.idempotencyKey === true ? crypto.randomUUID() : opts.idempotencyKey;
    const canRetry = retry !== false && ((retry.methods ?? IDEMPOTENT).includes(method) || idemKey !== undefined);
    const statuses = (retry !== false && retry.statuses) || RETRY_STATUSES;
    const headers = new Headers(o.headers);
    for (const [k, v] of Object.entries(opts.headers ?? {})) headers.set(k, v);
    if (idemKey !== undefined) headers.set('Idempotency-Key', idemKey);
    let body: BodyInit | undefined;
    if (opts.json !== undefined) {
      body = JSON.stringify(opts.json);
      if (!headers.has('content-type')) headers.set('content-type', 'application/json');
      if (!headers.has('accept')) headers.set('accept', 'application/json');
    } else if (opts.body !== undefined) body = opts.body as BodyInit;
    const timeout = opts.timeoutMs ?? o.timeoutMs ?? 30_000;

    let attempt = 0;
    for (;;) {
      attempt++;
      opts.signal?.throwIfAborted();
      o.circuitBreaker?.before();
      await o.rateLimiter?.acquire(opts.signal);
      let waitMs: number | null = null;
      let failure: Error | null = null;
      const ctl = new AbortController();
      let timedOut = false;
      const timer = setTimeout(() => {
        timedOut = true;
        ctl.abort(new Error('timeout'));
      }, timeout);
      const onAbort = () => ctl.abort(opts.signal!.reason);
      opts.signal?.addEventListener('abort', onAbort, { once: true });
      try {
        const res = await doFetch(url, { method, headers, body, signal: ctl.signal });
        const retryable = statuses.includes(res.status);
        if (res.ok || !retryable) {
          const data = await readBody(res, opts.parse ?? 'auto');
          if (res.status >= 500) o.circuitBreaker?.failure();
          else o.circuitBreaker?.success();
          if (!res.ok && opts.throwOnError !== false) {
            const text = typeof data === 'string' ? data : JSON.stringify(data);
            throw new HttpError(`${method} ${url.origin}${url.pathname} → ${res.status}`, res.status, (text ?? '').slice(0, 2000), attempt, url.toString());
          }
          return { status: res.status, headers: res.headers, data: data as T, attempts: attempt, url: res.url || url.toString() };
        }
        // 再試行の対象のステータス
        o.circuitBreaker?.failure();
        waitMs = parseRetryAfter(res.headers.get('retry-after'), now());
        const text = (await readBody(res, 'text').catch(() => '')) as string;
        failure = new HttpError(`${method} ${url.origin}${url.pathname} → ${res.status}`, res.status, text.slice(0, 2000), attempt, url.toString());
      } catch (e) {
        if (e instanceof HttpError || e instanceof CircuitOpenError) throw e;
        if (opts.signal?.aborted) throw opts.signal.reason ?? e; // 呼び出し側の中断は再試行しない
        o.circuitBreaker?.failure();
        failure = e instanceof NetworkError ? e : new NetworkError(timedOut ? `タイムアウトしました（${timeout}ms）` : `通信に失敗しました: ${(e as Error).message}`, attempt, url.toString(), timedOut, { cause: e });
        if (e instanceof NetworkError && /大きすぎ/.test(e.message)) throw e; // 上限超過は再試行しない
      } finally {
        clearTimeout(timer);
        opts.signal?.removeEventListener('abort', onAbort);
      }
      if (!canRetry || attempt > maxRetries) {
        if (failure instanceof NetworkError) throw new NetworkError(failure.message, attempt, url.toString(), failure.timedOut, { cause: failure.cause });
        throw failure!;
      }
      const delay = waitMs !== null ? Math.min(waitMs, (retry as RetryOptions).maxMs ?? 30_000) : backoff(attempt - 1, retry as RetryOptions);
      await sleep(delay, opts.signal);
    }
  };
  const verb = (m: string) => <T,>(path: string, opts?: RequestOptions) => request<T>(m, path, opts);
  return { request, get: verb('GET'), post: verb('POST'), put: verb('PUT'), patch: verb('PATCH'), delete: verb('DELETE') };
};

/** ヘッダーのうち、秘密になりうるもの（Authorization・Cookie など）を伏せて、ログに出せる形にする。 */
export const redactHeaders = (h: Headers | Record<string, string>): Record<string, string> => {
  const out: Record<string, string> = {};
  const entries = h instanceof Headers ? [...h.entries()] : Object.entries(h);
  for (const [k, v] of entries) out[k] = SENSITIVE.test(k) ? '[伏せました]' : v;
  return out;
};

// ---------------------------------------------------------------- ページング
export type PageStrategy =
  | { type: 'page'; param?: string; start?: number; pageSize?: number; sizeParam?: string }
  | { type: 'offset'; param?: string; limitParam?: string; limit: number }
  | { type: 'cursor'; param?: string; nextCursor: (data: any) => string | null | undefined }
  | { type: 'link' };
/** Link ヘッダー（rel="next"）の URL を取り出す。 */
export const parseLinkNext = (header: string | null): string | null => {
  for (const part of (header ?? '').split(/,(?=\s*<)/)) {
    const m = /^\s*<([^>]*)>\s*;(.*)$/.exec(part);
    const rel = m ? /(?:^|;)\s*rel\s*=\s*(?:"([^"]*)"|([^\s;,]+))/i.exec(m[2]!) : null;
    if (m && rel && (rel[1] ?? rel[2] ?? '').toLowerCase().split(/\s+/).includes('next')) return m[1]!;
  }
  return null;
};
/** ページ・オフセット・カーソル・Link ヘッダーのページングを、1 件ずつの非同期イテレータにする。無限ループ（同じカーソル・同じ URL の繰り返し）と maxPages を検出して止める。 */
export async function* paginate<T = unknown>(client: HttpClient, path: string, { strategy, extract = (d: any) => d as T[], query = {}, maxPages = 1000, options = {} }: { strategy: PageStrategy; extract?: (data: any) => T[]; query?: RequestOptions['query']; maxPages?: number; options?: RequestOptions }): AsyncGenerator<T> {
  const seen = new Set<string>();
  let page = strategy.type === 'page' ? strategy.start ?? 1 : 0;
  let offset = 0;
  let cursor: string | null | undefined;
  let nextUrl: string | null = null;
  for (let n = 0; n < maxPages; n++) {
    const q: NonNullable<RequestOptions['query']> = { ...query };
    let target = path;
    if (strategy.type === 'page') {
      q[strategy.param ?? 'page'] = page;
      if (strategy.pageSize) q[strategy.sizeParam ?? 'per_page'] = strategy.pageSize;
    } else if (strategy.type === 'offset') {
      q[strategy.param ?? 'offset'] = offset;
      q[strategy.limitParam ?? 'limit'] = strategy.limit;
    } else if (strategy.type === 'cursor' && cursor) q[strategy.param ?? 'cursor'] = cursor;
    else if (strategy.type === 'link' && nextUrl) {
      target = nextUrl;
      for (const k of Object.keys(q)) delete q[k];
    }
    const res = await client.get<any>(target, { ...options, query: q });
    const items = extract(res.data) ?? [];
    for (const it of items) yield it;
    if (strategy.type === 'page') {
      if (items.length === 0 || (strategy.pageSize !== undefined && items.length < strategy.pageSize)) return;
      page++;
    } else if (strategy.type === 'offset') {
      if (items.length === 0 || items.length < strategy.limit) return;
      offset += items.length;
    } else if (strategy.type === 'cursor') {
      cursor = strategy.nextCursor(res.data);
      if (!cursor) return;
      if (seen.has(cursor)) throw new Error(`ページングが同じカーソルを繰り返しています: ${cursor}`);
      seen.add(cursor);
    } else {
      nextUrl = parseLinkNext(res.headers.get('link'));
      if (!nextUrl) return;
      if (seen.has(nextUrl)) throw new Error(`ページングが同じ URL を繰り返しています: ${nextUrl}`);
      seen.add(nextUrl);
    }
  }
  throw new Error(`ページ数が上限（${maxPages}）に達しました`);
}

// ---------------------------------------------------------------- GraphQL
export class GraphQLError extends Error {
  constructor(readonly errors: { message: string; path?: (string | number)[]; extensions?: unknown }[], readonly data: unknown) {
    super(errors.map((e) => e.message).join('; '));
    this.name = 'GraphQLError';
  }
}
/** GraphQL の呼び出し（POST + JSON）。errors があれば GraphQLError（部分的な data も持つ）。HTTP 200 で errors が返る仕様に対応する。 */
export const graphql = async <T = unknown>(client: HttpClient, path: string, query: string, variables?: Record<string, unknown>, { operationName, ...options }: RequestOptions & { operationName?: string } = {}): Promise<T> => {
  // クエリは読み取りだけなので、POST でも再試行してよい（mutation という語を含むものは再試行しない）
  const retry = options.retry ?? (/\bmutation\b/i.test(query) ? undefined : { methods: ['POST'] });
  const res = await client.post<{ data?: T; errors?: GraphQLError['errors'] }>(path, { ...options, ...(retry === undefined ? {} : { retry }), json: { query, variables, operationName } });
  if (res.data?.errors?.length) throw new GraphQLError(res.data.errors, res.data.data);
  return res.data?.data as T;
};
