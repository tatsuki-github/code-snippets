/**
 * Hono RPC の型付きクライアント（hc<AppType>）。サーバー（rpcServer.ts）のルートの型から、パス・引数・応答の型が決まる。
 *
 * - createApiClient: hc に認証ヘッダー（getToken。毎回呼ぶので更新されたトークンを使える）・タイムアウト（応答ヘッダーが届くまで。
 *   呼び出し側の signal とも合成する）・差し替え可能な fetch（テスト・Service Binding）を足す。
 *   AbortSignal.any(AbortSignal.timeout()) の組み合わせは、Node.js でタイマー側の signal が回収されて発火しないことがあるため、
 *   AbortController と setTimeout で組む。
 * - unwrap: 応答が 2xx なら本文（204 なら undefined）を成功時の型で返し、それ以外はサーバーの { error: { code, message } } を
 *   ApiError に変換して投げる。ネットワークの失敗・タイムアウトも ApiError（status 0）にそろえる。
 * - 状態コードごとに分けたいときは unwrap を使わず、`if (res.status === 404)` で絞り込むと本文の型が決まる。
 *
 * 前提: クライアントとサーバーで同じ hono の版を使い、tsconfig は strict。サーバーの型だけを import type で読む
 * （実装は束に入らない）。ルートが多いと型検査が重くなるので、その場合はサブアプリごとに hc を分ける。
 * 注意: hc はステータスコードを返すだけで、4xx / 5xx でも例外にしない。unwrap か res.ok の確認を忘れない。
 */
import { hc } from 'hono/client';
import type { ClientResponse } from 'hono/client';
import type { SuccessStatusCode } from 'hono/utils/http-status';
import type { ApiErrorBody, AppType } from './rpcServer';

export type FetchLike = (input: RequestInfo | URL, init?: RequestInit) => Response | Promise<Response>;

export type ApiClientOptions = {
  /** 例: https://api.example.com（basePath の /api は含めない） */
  baseUrl: string;
  /** Bearer トークン。未ログインなら undefined を返す。 */
  getToken?: () => string | undefined | Promise<string | undefined>;
  /** 1 回の呼び出しの上限（ミリ秒）。既定 10 秒。 */
  timeoutMs?: number;
  /** 既定は globalThis.fetch。テストでは app.request、Workers 同士なら env.API.fetch（Service Binding）を渡す。 */
  fetch?: FetchLike;
  headers?: Record<string, string>;
};

export class ApiError extends Error {
  constructor(
    readonly status: number,
    readonly code: string,
    message: string,
    readonly issues: { path: string; message: string }[] = [],
    options?: { cause?: unknown },
  ) {
    super(message, options);
    this.name = 'ApiError';
  }

  get isNotFound() {
    return this.status === 404;
  }

  /** 再試行してよい失敗か（ネットワーク・タイムアウト・429・5xx）。POST の再試行は冪等性を確かめてから。 */
  get retryable() {
    return this.status === 0 || this.status === 429 || this.status >= 500;
  }
}

export function createApiClient(options: ApiClientOptions) {
  const timeoutMs = options.timeoutMs ?? 10_000;
  const baseFetch: FetchLike = options.fetch ?? ((input, init) => fetch(input, init));
  const fetchWithTimeout: FetchLike = async (input, init) => {
    const controller = new AbortController();
    const outer = init?.signal ?? undefined;
    const onAbort = () => controller.abort(outer?.reason);
    if (outer?.aborted) onAbort();
    else outer?.addEventListener('abort', onAbort, { once: true });
    const timer = setTimeout(() => controller.abort(new DOMException('タイムアウト', 'TimeoutError')), timeoutMs);
    try {
      return await baseFetch(input, { ...init, signal: controller.signal });
    } finally {
      clearTimeout(timer);
      outer?.removeEventListener('abort', onAbort);
    }
  };
  return hc<AppType>(options.baseUrl, {
    fetch: fetchWithTimeout as typeof fetch,
    headers: async () => {
      const token = await options.getToken?.();
      return { ...options.headers, ...(token ? { Authorization: `Bearer ${token}` } : {}) };
    },
  });
}

export type ApiClient = ReturnType<typeof createApiClient>;

/** 成功（2xx）の応答の本文の型。 */
export type SuccessBody<R> = R extends ClientResponse<infer T, infer S, infer _F> ? (S extends SuccessStatusCode ? (S extends 204 ? undefined : T) : never) : never;

/** 2xx なら本文を返し、それ以外は ApiError を投げる。 */
export async function unwrap<R extends ClientResponse<unknown, number, string>>(request: Promise<R>): Promise<SuccessBody<R>> {
  let res: R;
  try {
    res = await request;
  } catch (err) {
    const name = err instanceof Error ? err.name : '';
    if (name === 'TimeoutError') throw new ApiError(0, 'timeout', 'サーバーが時間内に応答しない', [], { cause: err });
    if (name === 'AbortError') throw new ApiError(0, 'aborted', '呼び出しを中断した', [], { cause: err });
    throw new ApiError(0, 'network_error', 'サーバーに接続できない', [], { cause: err });
  }
  if (res.ok) {
    if (res.status === 204 || res.headers.get('content-length') === '0') return undefined as SuccessBody<R>;
    return (await res.json()) as SuccessBody<R>;
  }
  const body = (await res.json().catch(() => null)) as Partial<ApiErrorBody> | null;
  const error = body?.error;
  throw new ApiError(res.status, error?.code ?? `http_${res.status}`, error?.message ?? (res.statusText || `HTTP ${res.status}`), error?.issues ?? []);
}
