/** Web 標準の Request/Response だけで動く最小の HTTP フレームワーク（ルーティング・ミドルウェア・エラー処理）。Cloudflare Workers / Deno / Bun / Node 20+（nodeServer.ts 経由）で共通。 */
export class HttpError extends Error {
  constructor(public readonly status: number, message: string, public readonly code = 'error', public readonly details?: unknown) {
    super(message);
    this.name = 'HttpError';
  }
}

export type Ctx = { req: Request; url: URL; params: Record<string, string>; state: Record<string, unknown> };
export type Handler = (c: Ctx) => Response | Promise<Response>;
export type Middleware = (c: Ctx, next: () => Promise<Response>) => Promise<Response>;
type Method = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';

export const json = (data: unknown, init: ResponseInit & { status?: number } = {}): Response => {
  const headers = new Headers(init.headers);
  if (!headers.has('content-type')) headers.set('content-type', 'application/json; charset=utf-8');
  return new Response(data === undefined ? null : JSON.stringify(data), { ...init, headers });
};
/** 既存レスポンスにヘッダーを足した新しいレスポンスを返す（fetch 由来の Response はヘッダーが不変のため）。 */
export const withHeaders = (res: Response, extra: Record<string, string>): Response => {
  const headers = new Headers(res.headers);
  for (const [k, v] of Object.entries(extra)) headers.set(k, v);
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
};

/**
 * 本文をバイト列で読む（ファイルのアップロードなど）。宣言された長さ（Content-Length）と、実際に読んだ量の両方で上限を確認し、
 * 上限を超えた時点で読み取りを打ち切って 413 にする。チャンク転送で Content-Length が無い場合でも、巨大な本文を丸ごとメモリに載せない。
 */
export async function readBytes(req: Request, maxBytes: number): Promise<Uint8Array> {
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > maxBytes) throw new HttpError(413, 'リクエストが大きすぎます', 'payload_too_large');
  if (!req.body) return new Uint8Array(0);
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => undefined);
      throw new HttpError(413, 'リクエストが大きすぎます', 'payload_too_large');
    }
    chunks.push(value);
  }
  const out = new Uint8Array(total);
  let at = 0;
  for (const c of chunks) (out.set(c, at), (at += c.byteLength));
  return out;
}

/** JSON ボディを読む。Content-Type・サイズ上限・構文エラーを 415/413/400 で返す。サイズは読み取りながら確認する（readBytes）。 */
export async function readJson(req: Request, maxBytes = 1_000_000): Promise<unknown> {
  if (!/^application\/(?:[\w.+-]+\+)?json\b/i.test(req.headers.get('content-type') ?? '')) throw new HttpError(415, 'Content-Type は application/json にしてください', 'unsupported_media_type');
  const text = new TextDecoder().decode(await readBytes(req, maxBytes));
  try {
    return JSON.parse(text);
  } catch {
    throw new HttpError(400, 'JSON の形式が正しくありません', 'invalid_json');
  }
}

/**
 * 本文が任意の POST 用。本文が無い（空）ときは undefined を返す。本文があるときは readJson と同じ検査をする。
 * 「実行」「凍結」「提出」のように本文なしで呼ぶ操作で、Content-Type 不足の 415 になるのを避ける。
 * curl -X POST や fetch(url, { method: 'POST' }) は Content-Length も Content-Type も付けないので、ヘッダーの有無ではなく実際の本文で判定する。
 */
export async function readJsonOptional(req: Request, maxBytes = 1_000_000): Promise<unknown | undefined> {
  if (req.body === null) return undefined;
  const declared = Number(req.headers.get('content-length') ?? 0);
  if (declared > maxBytes) throw new HttpError(413, 'リクエストが大きすぎます', 'payload_too_large');
  const text = await req.clone().text();
  if (text.trim() === '') return undefined;
  return readJson(req, maxBytes);
}

type Route = { method: Method; segments: string[]; handler: Handler };
const split = (path: string) => path.split('/').filter(Boolean);

/** `expose: true` と 4xx の `status` を持つ例外は、メッセージごと利用者へ返してよい例外として扱う(部品側の例外が HttpError に依存せずに 4xx を返すための約束)。 */
export const isExposedClientError = (e: unknown): e is Error & { status: number; code?: string; expose: true } => {
  if (!(e instanceof Error)) return false;
  const { status, expose } = e as unknown as { status?: unknown; expose?: unknown };
  return expose === true && typeof status === 'number' && Number.isInteger(status) && status >= 400 && status < 500;
};

export function createApp(options: { onError?: (err: unknown, c: Ctx) => void } = {}) {
  const routes: Route[] = [];
  const middlewares: Middleware[] = [];

  function match(method: string, pathname: string): { handler?: Handler; params: Record<string, string>; pathMatched: Method[] } {
    const parts = split(pathname);
    const allowed = new Set<Method>();
    for (const r of routes) {
      if (r.segments.length !== parts.length) continue;
      const params: Record<string, string> = Object.create(null);
      let ok = true;
      for (let i = 0; i < parts.length && ok; i++) {
        const seg = r.segments[i]!;
        if (seg.startsWith(':')) {
          try {
            params[seg.slice(1)] = decodeURIComponent(parts[i]!);
          } catch {
            ok = false;
          }
        } else ok = seg === parts[i];
      }
      if (!ok) continue;
      allowed.add(r.method);
      if (r.method === method || (method === 'HEAD' && r.method === 'GET')) return { handler: r.handler, params, pathMatched: [...allowed] };
    }
    return { params: {}, pathMatched: [...allowed] };
  }

  const toResponse = (err: unknown, c: Ctx): Response => {
    // HttpError は投げた側が利用者向けに書いたメッセージなのでそのまま返す。5xx（外部サービス障害の 502/503 など）はログにも残す
    if (err instanceof HttpError) {
      if (err.status >= 500) options.onError?.(err, c);
      return json({ error: { code: err.code, message: err.message, details: err.status < 500 ? err.details : undefined, requestId: c.state.requestId } }, { status: err.status });
    }
    // 利用者向けのエラーだと自分で名乗る例外(expose: true と 4xx の status を持つ。冪等性キーの再利用など)は、その status で返す。名乗らない例外は 500
    if (isExposedClientError(err)) return json({ error: { code: err.code ?? 'error', message: err.message, requestId: c.state.requestId } }, { status: err.status });
    options.onError?.(err, c);
    return json({ error: { code: 'internal', message: 'サーバーエラーが発生しました', requestId: c.state.requestId } }, { status: 500 });
  };

  const app = {
    use(mw: Middleware) {
      middlewares.push(mw);
      return app;
    },
    route(method: Method, path: string, handler: Handler) {
      routes.push({ method, segments: split(path), handler });
      return app;
    },
    get: (p: string, h: Handler) => app.route('GET', p, h),
    post: (p: string, h: Handler) => app.route('POST', p, h),
    put: (p: string, h: Handler) => app.route('PUT', p, h),
    patch: (p: string, h: Handler) => app.route('PATCH', p, h),
    delete: (p: string, h: Handler) => app.route('DELETE', p, h),
    /** Workers の `export default { fetch }` にそのまま渡せる。 */
    async fetch(req: Request): Promise<Response> {
      const url = new URL(req.url);
      const c: Ctx = { req, url, params: {}, state: {} };
      const dispatch = async (): Promise<Response> => {
        const m = match(req.method, url.pathname);
        if (!m.handler) {
          if (m.pathMatched.length) return json({ error: { code: 'method_not_allowed', message: 'このメソッドは使えません' } }, { status: 405, headers: { allow: m.pathMatched.join(', ') } });
          return json({ error: { code: 'not_found', message: 'リソースが見つかりません' } }, { status: 404 });
        }
        c.params = m.params;
        return m.handler(c);
      };
      // 下流で投げられた例外は、その場でエラー応答に変換して上流のミドルウェアへ返す（アクセスログ・リクエスト ID が失敗時にも働く）
      const run = (i: number): Promise<Response> => (i < middlewares.length ? middlewares[i]!(c, () => run(i + 1).catch((e) => toResponse(e, c))) : dispatch());
      try {
        return await run(0);
      } catch (err) {
        return toResponse(err, c);
      }
    },
  };
  return app;
}
export type App = ReturnType<typeof createApp>;
