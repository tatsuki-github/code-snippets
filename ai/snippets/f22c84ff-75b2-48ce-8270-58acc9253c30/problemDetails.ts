/**
 * API のエラー応答を RFC 9457（Problem Details for HTTP APIs）の形式にそろえる。
 *
 * - application/problem+json で { type, title, status, detail, instance, ...拡張 } を返す
 * - 入力エラーは errors 配列（JSON Pointer と message）にまとめる。429 / 503 は Retry-After ヘッダーも付ける
 * - 想定外の例外（バグ・DB 障害）は内容を利用者へ出さず「500 Internal Server Error」と traceId だけを返す。
 *   利用者へ見せてよい例外は expose: true と status（4xx）を持たせる（このリポジトリの部品の例外と同じ約束）
 * - type は既定で about:blank（title は HTTP の標準の理由句）。独自の type URI と日本語の title を登録できる
 */

export interface Problem {
  type: string;
  title: string;
  status: number;
  detail?: string;
  instance?: string;
  [extension: string]: unknown;
}

export interface FieldError {
  /** JSON Pointer（例: /items/0/quantity） */
  pointer: string;
  message: string;
}

const REASONS: Record<number, string> = {
  400: 'Bad Request', 401: 'Unauthorized', 403: 'Forbidden', 404: 'Not Found', 405: 'Method Not Allowed', 406: 'Not Acceptable',
  409: 'Conflict', 410: 'Gone', 412: 'Precondition Failed', 413: 'Content Too Large', 415: 'Unsupported Media Type', 422: 'Unprocessable Content',
  428: 'Precondition Required', 429: 'Too Many Requests', 500: 'Internal Server Error', 502: 'Bad Gateway', 503: 'Service Unavailable', 504: 'Gateway Timeout',
};

/** 使い回す問題の種類を登録しておく（type URI・title・status） */
export function problemType(type: string, title: string, status: number) {
  return (detail?: string, extensions: Record<string, unknown> = {}): Problem => problem(status, { type, title, detail, ...extensions });
}

export function problem(status: number, fields: Partial<Problem> & Record<string, unknown> = {}): Problem {
  if (!Number.isInteger(status) || status < 400 || status > 599) throw new RangeError('problem status must be 4xx or 5xx');
  const { type = 'about:blank', title, ...rest } = fields;
  // about:blank のときは title を HTTP の理由句にする（RFC 9457 4.2.1）
  return { type, title: type === 'about:blank' ? (REASONS[status] ?? 'Error') : (title ?? REASONS[status] ?? 'Error'), status, ...rest };
}

export const validationProblem = (errors: FieldError[], detail = '入力内容に誤りがあります') => problem(422, { detail, errors });

interface ExposableError {
  status?: unknown;
  statusCode?: unknown;
  expose?: unknown;
  code?: unknown;
  message?: unknown;
  retryAfterMs?: unknown;
}

/** 例外を Problem に変換する。expose: true の 4xx / 503 だけ内容を出し、ほかは 500 にして中身を隠す */
export function toProblem(error: unknown, { traceId, instance }: { traceId?: string; instance?: string } = {}): Problem {
  const e = (error && typeof error === 'object' ? error : {}) as ExposableError;
  const status = Number(e.status ?? e.statusCode);
  const exposable = e.expose === true && Number.isInteger(status) && status >= 400 && status <= 599;
  const base = exposable
    ? problem(status, { detail: typeof e.message === 'string' ? e.message : undefined, ...(typeof e.code === 'string' ? { code: e.code } : {}) })
    : problem(500, { detail: 'サーバーでエラーが発生しました。時間をおいて再度お試しください。' });
  if (exposable && typeof e.retryAfterMs === 'number') base.retryAfter = Math.max(1, Math.ceil(e.retryAfterMs / 1000));
  if (instance) base.instance = instance;
  if (traceId) base.traceId = traceId;
  return base;
}

/** Problem を fetch API の Response にする（Cloudflare Workers・Hono・Node の fetch ハンドラーで使える） */
export function problemResponse(p: Problem, headers: HeadersInit = {}): Response {
  const h = new Headers(headers);
  h.set('content-type', 'application/problem+json; charset=utf-8');
  h.set('cache-control', 'no-store');
  if ((p.status === 429 || p.status === 503) && typeof p.retryAfter === 'number') h.set('retry-after', String(p.retryAfter));
  return new Response(JSON.stringify(p), { status: p.status, headers: h });
}

/** クライアント側: 応答が problem+json なら読み取る（そうでなければ status から最小の Problem を作る） */
export async function readProblem(res: Response): Promise<Problem> {
  const type = res.headers.get('content-type') ?? '';
  if (/^application\/problem\+json\b/i.test(type)) {
    try {
      const body = (await res.json()) as Partial<Problem>;
      if (body && typeof body === 'object') return { ...problem(res.status >= 400 ? res.status : 500), ...body, status: res.status };
    } catch {
      // 壊れた JSON は下で最小の形にする
    }
  }
  return problem(res.status >= 400 && res.status <= 599 ? res.status : 500);
}
