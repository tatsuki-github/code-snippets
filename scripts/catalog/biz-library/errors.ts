/** API 共通のエラー型とレスポンス変換。5xx の詳細は利用者へ返さず、ログ用の情報だけ残す。 */
export type ErrorCode = 'bad_request' | 'unauthorized' | 'forbidden' | 'not_found' | 'conflict' | 'unprocessable' | 'rate_limited' | 'internal';
const STATUS: Record<ErrorCode, number> = { bad_request: 400, unauthorized: 401, forbidden: 403, not_found: 404, conflict: 409, unprocessable: 422, rate_limited: 429, internal: 500 };

export class AppError extends Error {
  readonly status: number;
  constructor(public readonly code: ErrorCode, message: string, public readonly details?: unknown, options?: { cause?: unknown }) {
    super(message, options);
    this.name = 'AppError';
    this.status = STATUS[code];
  }
  static badRequest = (m: string, details?: unknown) => new AppError('bad_request', m, details);
  static unauthorized = (m = '認証が必要です') => new AppError('unauthorized', m);
  static forbidden = (m = '権限がありません') => new AppError('forbidden', m);
  static notFound = (m = '見つかりません') => new AppError('not_found', m);
  static conflict = (m: string, details?: unknown) => new AppError('conflict', m, details);
}

export type ErrorBody = { error: { code: ErrorCode; message: string; details?: unknown; requestId?: string } };
/** 例外を HTTP レスポンス用に変換する。AppError 以外（想定外）は 500 の固定文言にし、元のエラーは onUnexpected へ渡す。 */
export function toErrorResponse(err: unknown, o: { requestId?: string; onUnexpected?: (e: unknown) => void } = {}): { status: number; body: ErrorBody } {
  if (err instanceof AppError && err.status < 500) return { status: err.status, body: { error: { code: err.code, message: err.message, details: err.details, requestId: o.requestId } } };
  o.onUnexpected?.(err);
  return { status: 500, body: { error: { code: 'internal', message: 'サーバーエラーが発生しました', requestId: o.requestId } } };
}

/** 例外を投げずに結果を返したい箇所用の Result 型。 */
export type Result<T, E = Error> = { ok: true; value: T } | { ok: false; error: E };
export const ok = <T>(value: T): Result<T, never> => ({ ok: true, value });
export const err = <E>(error: E): Result<never, E> => ({ ok: false, error });
export async function attempt<T>(fn: () => Promise<T>): Promise<Result<T, Error>> {
  try {
    return ok(await fn());
  } catch (e) {
    return err(e instanceof Error ? e : new Error(String(e)));
  }
}
/** switch の網羅性チェック用。 */
export function assertNever(x: never): never {
  throw new Error(`unexpected value: ${JSON.stringify(x)}`);
}
