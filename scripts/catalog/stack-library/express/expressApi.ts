/**
 * Express 4 の API の土台（本番に必要な共通処理を 1 つにまとめたもの）。
 * - asyncHandler: Express 4 は async ハンドラーの例外を拾わないので、包んで next(err) に渡す
 * - リクエスト ID（X-Request-Id を引き継ぎ・不正なら作り直す）、セキュリティヘッダー（helmet 相当の最小）、本文サイズの上限
 * - zod による検証ミドルウェア（body / query / params。失敗は 400 で問題の場所つき）
 * - エラーと 404 を application/problem+json で返す（内部のエラーメッセージは利用者に出さない）
 * - CORS（許可リストの完全一致。* は使わない）、グレースフルシャットダウン
 */
import { randomUUID } from 'node:crypto';
import type { Server } from 'node:http';
import express, { type ErrorRequestHandler, type NextFunction, type Request, type RequestHandler, type Response } from 'express';
import { type ZodType, z } from 'zod';

export const PROBLEM_JSON = 'application/problem+json; charset=utf-8';

/** 利用者に見せてよいエラー（status・code・メッセージ）。それ以外の例外は 500 の定型文になる */
export class HttpError extends Error {
  constructor(readonly status: number, readonly code: string, message: string, readonly details?: unknown) {
    super(message);
  }
}

/** async のハンドラーの例外・reject を next(err) へ渡す（Express 4 の落とし穴） */
export const asyncHandler =
  (fn: (req: Request, res: Response, next: NextFunction) => Promise<unknown>): RequestHandler =>
  (req, res, next) => {
    fn(req, res, next).catch(next);
  };

const RID = /^[A-Za-z0-9_-]{1,64}$/;
export const requestId: RequestHandler = (req, res, next) => {
  const incoming = req.header('x-request-id');
  const id = incoming && RID.test(incoming) ? incoming : randomUUID(); // 外から来た値はログの汚染になるので、形式を検査して採用する
  res.locals.requestId = id;
  res.setHeader('X-Request-Id', id);
  next();
};

/** helmet の主要なヘッダーだけを、依存なしで付ける（API 向け。HTML を返すなら CSP を調整する） */
export const securityHeaders: RequestHandler = (_req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'no-referrer');
  res.setHeader('Strict-Transport-Security', 'max-age=15552000; includeSubDomains');
  res.setHeader('Cross-Origin-Resource-Policy', 'same-origin');
  res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  res.removeHeader('X-Powered-By');
  next();
};

export function cors(allowed: string[]): RequestHandler {
  const set = new Set(allowed);
  return (req, res, next) => {
    const origin = req.header('origin');
    if (origin && set.has(origin)) {
      res.setHeader('Access-Control-Allow-Origin', origin);
      res.vary('Origin');
      if (req.method === 'OPTIONS' && req.header('access-control-request-method')) {
        res.setHeader('Access-Control-Allow-Methods', 'GET, POST, PUT, PATCH, DELETE, OPTIONS');
        res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization, X-Request-Id');
        res.setHeader('Access-Control-Max-Age', '600');
        res.status(204).end();
        return;
      }
    }
    next();
  };
}

type Source = 'body' | 'query' | 'params';
/** zod で検証して、結果を res.locals.valid[source] に入れる。失敗は 400（issues の場所・理由つき） */
export function validate<T extends ZodType>(source: Source, schema: T): RequestHandler {
  return (req, res, next) => {
    const r = schema.safeParse(req[source]);
    if (!r.success) {
      next(new HttpError(400, 'validation_failed', '入力が正しくありません', r.error.issues.map((i) => ({ path: i.path.join('.'), message: i.message }))));
      return;
    }
    res.locals.valid = { ...res.locals.valid, [source]: r.data };
    next();
  };
}
export const valid = <T>(res: Response, source: Source) => res.locals.valid?.[source] as T;

function problem(res: Response, status: number, code: string, detail: string, extra: object = {}) {
  res.status(status).type(PROBLEM_JSON).send(JSON.stringify({ type: `about:blank#${code}`, title: code, status, detail, requestId: res.locals.requestId, ...extra }));
}
export const notFound: RequestHandler = (req, res) => problem(res, 404, 'not_found', `${req.method} ${req.path} はありません`);

/** 末尾に置く。HttpError はそのまま、本文の JSON 不正・大きすぎは 400/413、それ以外は 500（詳細はログへだけ） */
export function errorHandler(log: (e: unknown, requestId: string) => void = (e, id) => console.error(JSON.stringify({ level: 'error', requestId: id, error: String((e as Error)?.stack ?? e) }))): ErrorRequestHandler {
  return (err, _req, res, next) => {
    if (res.headersSent) return next(err);
    if (err instanceof HttpError) return problem(res, err.status, err.code, err.message, err.details ? { errors: err.details } : {});
    const e = err as { type?: string; status?: number };
    if (e?.type === 'entity.parse.failed') return problem(res, 400, 'invalid_json', 'JSON の形式が正しくありません');
    if (e?.type === 'entity.too.large') return problem(res, 413, 'payload_too_large', 'リクエストが大きすぎます');
    log(err, res.locals.requestId);
    problem(res, 500, 'internal', 'サーバーでエラーが発生しました');
  };
}

export type AppOptions = { corsOrigins?: string[]; bodyLimit?: string; routes?: (app: express.Express) => void };
export function createApp(o: AppOptions = {}): express.Express {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', false); // リバースプロキシの裏に置くなら、段数に合わせて設定する
  app.use(requestId, securityHeaders, cors(o.corsOrigins ?? []));
  app.use(express.json({ limit: o.bodyLimit ?? '100kb' }));
  app.get('/healthz', (_req, res) => void res.json({ status: 'ok' }));
  o.routes?.(app);
  app.use(notFound);
  app.use(errorHandler());
  return app;
}

/** SIGTERM などで、新しい接続を止め、処理中のリクエストが終わるのを待ってから終了する（timeout で強制終了） */
export function gracefulShutdown(server: Server, o: { timeoutMs?: number; onClose?: () => Promise<void> } = {}): () => Promise<void> {
  let closing: Promise<void> | null = null;
  return () => (closing ??= new Promise<void>((resolve) => {
    const timer = setTimeout(() => { server.closeAllConnections?.(); resolve(); }, o.timeoutMs ?? 10_000);
    server.close(async () => {
      try { await o.onClose?.(); } finally { clearTimeout(timer); resolve(); }
    });
    server.closeIdleConnections?.(); // keep-alive の待機中の接続を先に閉じる
  }));
}

export { express, z };
