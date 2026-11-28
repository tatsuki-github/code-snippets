/**
 * Route Handler（app/**\/route.ts）の共通ヘルパー（Next.js 16 App Router・zod 4）。
 * - defineRoute(handler, options) で包むと、HttpError → application/problem+json（RFC 9457）、想定外の例外 → 500（中身は隠す）に揃う。
 * - readJson: Content-Type の確認（415）・本文サイズの上限（413、Content-Length と実際の読み取りの両方で数える）・JSON の構文（400）・zod の検証（422）。
 * - readParams: Next.js 16 では動的セグメントの params が Promise。await して zod で検証する（不正なら 404）。
 * - readQuery: URLSearchParams を zod で検証する（同名キーは配列、不正なら 400）。
 * - CORS: 許可したオリジンだけに Access-Control-Allow-Origin を返し、OPTIONS（プリフライト）を createCorsPreflight で返す。
 *
 * 置き場所: lib/route.ts など。メソッドごとに export する（export しないメソッドには Next.js が 405 を返す）:
 *   // app/api/items/[id]/route.ts
 *   export const GET = defineRoute(async (req, ctx) => { const { id } = await readParams(ctx, z.object({ id: z.uuid() })); ... }, { cors });
 *   export const OPTIONS = createCorsPreflight(cors);
 * 注意:
 * - CORS は「ブラウザに読ませてよいか」の宣言であって認可ではない。認証・権限は各ハンドラーで確かめる。
 * - credentials: true のときは '*' を使えない（オリジンを 1 つずつ書く）。Vary: Origin を付けて CDN のキャッシュ混線を防ぐ。
 * - GET の Route Handler は既定で動的（キャッシュしない）。キャッシュしたいなら 'use cache' や Cache-Control を明示する。
 */
import { unstable_rethrow } from 'next/navigation';
import { z } from 'zod';

/** 問題の詳細（RFC 9457）。拡張メンバー（errors など）も載せられる。 */
export type ProblemDetails = { type?: string; title: string; status: number; detail?: string; instance?: string; [ext: string]: unknown };

/** 利用者に返してよい HTTP エラー。detail と extra は応答に出る。 */
export class HttpError extends Error {
  constructor(readonly status: number, readonly title: string, readonly detail?: string, readonly extra: Record<string, unknown> = {}, readonly headers: HeadersInit = {}) {
    super(detail ?? title);
    this.name = 'HttpError';
  }
}

/** application/problem+json の応答を作る。 */
export function problem(p: ProblemDetails, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  headers.set('content-type', 'application/problem+json; charset=utf-8');
  headers.set('cache-control', 'no-store');
  return new Response(JSON.stringify({ type: 'about:blank', ...p }), { ...init, status: p.status, headers });
}

/** JSON の応答（Response.json と同じだが、既定で no-store）。 */
export function json(data: unknown, init: ResponseInit = {}): Response {
  const headers = new Headers(init.headers);
  if (!headers.has('cache-control')) headers.set('cache-control', 'no-store');
  return Response.json(data, { ...init, headers });
}

const issuesOf = (error: z.ZodError) => error.issues.map((i) => ({ path: i.path.map(String).join('.'), message: i.message, code: i.code }));

export type ReadJsonOptions = { /** 本文の上限（バイト、既定 1MB）。 */ maxBytes?: number };

/** 本文を上限つきで読む。上限を超えた時点で読み取りをやめる（Content-Length がない・偽っている場合にも効く）。 */
export async function readBodyText(req: Request, maxBytes = 1_000_000): Promise<string> {
  const declared = req.headers.get('content-length');
  if (declared && Number(declared) > maxBytes) throw new HttpError(413, 'Payload Too Large', `本文は ${maxBytes} バイトまでです`);
  if (!req.body) return '';
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let total = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    total += value.byteLength;
    if (total > maxBytes) {
      await reader.cancel().catch(() => {});
      throw new HttpError(413, 'Payload Too Large', `本文は ${maxBytes} バイトまでです`);
    }
    chunks.push(value);
  }
  const all = new Uint8Array(total);
  let offset = 0;
  for (const c of chunks) {
    all.set(c, offset);
    offset += c.byteLength;
  }
  return new TextDecoder('utf-8', { fatal: true }).decode(all);
}

/** JSON 本文を読み、zod で検証する。失敗は HttpError（415 / 413 / 400 / 422）。 */
export async function readJson<S extends z.ZodType>(req: Request, schema: S, opts: ReadJsonOptions = {}): Promise<z.output<S>> {
  const type = req.headers.get('content-type') ?? '';
  if (!/^application\/([\w.+-]+\+)?json\s*(;|$)/i.test(type)) throw new HttpError(415, 'Unsupported Media Type', 'Content-Type は application/json にしてください');
  let text: string;
  try {
    text = await readBodyText(req, opts.maxBytes);
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(400, 'Bad Request', '本文を UTF-8 として読めません');
  }
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new HttpError(400, 'Bad Request', '本文が JSON として正しくありません');
  }
  const parsed = schema.safeParse(raw);
  if (!parsed.success) throw new HttpError(422, 'Unprocessable Content', '入力内容に誤りがあります', { errors: issuesOf(parsed.error) });
  return parsed.data;
}

/** 動的セグメントの params（Next.js 16 では Promise）を await して検証する。不正な値は 404 として扱う。 */
export async function readParams<S extends z.ZodType>(ctx: { params: Promise<unknown> }, schema: S): Promise<z.output<S>> {
  const parsed = schema.safeParse(await ctx.params);
  if (!parsed.success) throw new HttpError(404, 'Not Found');
  return parsed.data;
}

/** クエリ文字列を検証する。同名キーは配列になる（z.array を使う項目は 1 個でも配列にしたいなら z.preprocess で包む）。 */
export function readQuery<S extends z.ZodType>(req: Request, schema: S): z.output<S> {
  const params = new URL(req.url).searchParams;
  const obj: Record<string, string | string[]> = {};
  for (const key of new Set(params.keys())) {
    const all = params.getAll(key);
    obj[key] = all.length === 1 ? all[0]! : all;
  }
  const parsed = schema.safeParse(obj);
  if (!parsed.success) throw new HttpError(400, 'Bad Request', 'クエリ文字列に誤りがあります', { errors: issuesOf(parsed.error) });
  return parsed.data;
}

export type CorsOptions = {
  /** 許可するオリジン（'https://app.example.com' のように完全一致）。'*' は credentials なしのときだけ。 */
  origins: readonly string[];
  methods?: readonly string[];
  headers?: readonly string[];
  exposeHeaders?: readonly string[];
  credentials?: boolean;
  /** プリフライトの結果をブラウザが覚える秒数（既定 600）。 */
  maxAge?: number;
};

function allowedOrigin(req: Request, cors: CorsOptions): string | null {
  const origin = req.headers.get('origin');
  if (!origin) return null;
  if (cors.origins.includes('*')) {
    if (cors.credentials) throw new Error("credentials: true のときは origins に '*' を使えません");
    return '*';
  }
  return cors.origins.includes(origin) ? origin : null;
}

/** 応答に CORS のヘッダーを足す（許可していないオリジンには何も足さない）。 */
export function applyCors(req: Request, res: Response, cors: CorsOptions): Response {
  const origin = allowedOrigin(req, cors);
  const headers = new Headers(res.headers);
  headers.append('vary', 'Origin');
  if (origin) {
    headers.set('access-control-allow-origin', origin);
    if (cors.credentials) headers.set('access-control-allow-credentials', 'true');
    if (cors.exposeHeaders?.length) headers.set('access-control-expose-headers', cors.exposeHeaders.join(', '));
  }
  return new Response(res.body, { status: res.status, statusText: res.statusText, headers });
}

/** OPTIONS（プリフライト）のハンドラー。許可していないオリジンには CORS のヘッダーなしの 204 を返す（ブラウザが止める）。 */
export function createCorsPreflight(cors: CorsOptions): (req: Request) => Response {
  return (req) => {
    const headers = new Headers({ vary: 'Origin, Access-Control-Request-Method, Access-Control-Request-Headers' });
    const origin = allowedOrigin(req, cors);
    if (origin) {
      headers.set('access-control-allow-origin', origin);
      headers.set('access-control-allow-methods', (cors.methods ?? ['GET', 'POST', 'PUT', 'PATCH', 'DELETE']).join(', '));
      const requested = req.headers.get('access-control-request-headers');
      headers.set('access-control-allow-headers', (cors.headers ?? (requested ? requested.split(',').map((h) => h.trim()) : ['content-type'])).join(', '));
      headers.set('access-control-max-age', String(cors.maxAge ?? 600));
      if (cors.credentials) headers.set('access-control-allow-credentials', 'true');
    }
    return new Response(null, { status: 204, headers });
  };
}

/** Next.js が渡す第 2 引数。params は Promise（動的セグメントがないルートでは空のオブジェクト）。 */
export type RouteContext = { params: Promise<Record<string, string | string[] | undefined>> };
export type RouteHandler = (req: Request, ctx: RouteContext) => Response | Promise<Response>;

export type DefineRouteOptions = {
  cors?: CorsOptions;
  /** 想定外の例外の記録（既定 console.error）。応答には出さない。 */
  onError?: (error: unknown, req: Request) => void;
};

/** ハンドラーを包み、エラーを problem+json に揃え、CORS のヘッダーを付ける。 */
export function defineRoute(handler: RouteHandler, opts: DefineRouteOptions = {}): RouteHandler {
  const onError = opts.onError ?? ((e: unknown, req: Request) => console.error('[route]', req.method, new URL(req.url).pathname, e));
  return async (req, ctx) => {
    let res: Response;
    try {
      res = await handler(req, ctx);
    } catch (error) {
      unstable_rethrow(error); // redirect() / notFound() などの Next.js の制御用の例外は Next.js に任せる
      if (error instanceof HttpError) {
        res = problem({ title: error.title, status: error.status, ...(error.detail ? { detail: error.detail } : {}), ...error.extra }, { headers: error.headers });
      } else {
        onError(error, req);
        res = problem({ title: 'Internal Server Error', status: 500 });
      }
    }
    return opts.cors ? applyCors(req, res, opts.cors) : res;
  };
}
