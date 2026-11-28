/**
 * @sentry/nextjs 11 を Next.js（App Router）に組み込む。init のオプションを runtime（nodejs / edge / browser）ごとに作り、
 * instrumentation.ts の register・onRequestError と instrumentation-client.ts から呼ぶ。
 * - DSN は環境変数（サーバー: SENTRY_DSN、ブラウザ: NEXT_PUBLIC_SENTRY_DSN）。未設定なら送らない（enabled: false）。
 * - environment / release は環境変数（SENTRY_ENVIRONMENT・SENTRY_RELEASE、Vercel なら VERCEL_ENV・VERCEL_GIT_COMMIT_SHA）。
 * - tracesSampleRate は本番 0.1・それ以外 1.0 が既定（SENTRY_TRACES_SAMPLE_RATE で上書き）。性能の計測は件数で課金されるので本番で 1.0 にしない。
 * - 11 系の dataCollection で集める範囲を絞り（ユーザー情報・Cookie・本文・ヘッダーは許可したものだけ）、
 *   さらに beforeSend などで Cookie・Authorization・メールアドレスなどを落とす（./sentryScrub）。
 * 注意: ブラウザ側は process.env.NEXT_PUBLIC_* をビルド時に文字列へ置き換えるため、process.env を丸ごと渡しても値は入らない。
 *   clientEnv() のように 1 つずつ直接参照する。ソースマップのアップロードは next.config（./sentryNextConfig）で行う。
 */
import * as Sentry from '@sentry/nextjs';
import { scrubBreadcrumb, scrubEvent, scrubTransaction } from './sentryScrub';

export type SentryRuntime = 'nodejs' | 'edge' | 'browser';
type Env = Record<string, string | undefined>;
type InitOptions = Parameters<typeof Sentry.init>[0];

/** 0〜1 の数を読む。範囲外・数でなければ既定。 */
export function parseSampleRate(raw: string | undefined, fallback: number): number {
  if (raw === undefined || raw.trim() === '') return fallback;
  const n = Number(raw);
  return Number.isFinite(n) && n >= 0 && n <= 1 ? n : fallback;
}

/** 環境（production / preview / development など）。 */
export function resolveEnvironment(env: Env): string {
  return env.SENTRY_ENVIRONMENT ?? env.NEXT_PUBLIC_SENTRY_ENVIRONMENT ?? env.VERCEL_ENV ?? env.NEXT_PUBLIC_VERCEL_ENV ?? env.NODE_ENV ?? 'development';
}

/** リリース名（ソースマップと紐づける。next.config の release.name と同じにする）。 */
export function resolveRelease(env: Env): string | undefined {
  return env.SENTRY_RELEASE ?? env.NEXT_PUBLIC_SENTRY_RELEASE ?? env.VERCEL_GIT_COMMIT_SHA ?? env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA ?? undefined;
}

/** Sentry に送ってよい要求ヘッダー（それ以外は集めない）。 */
export const SAFE_REQUEST_HEADERS = ['user-agent', 'accept', 'accept-language', 'content-type', 'content-length', 'referer', 'x-request-id', 'traceparent'];

/** よくある、追っても仕方のないエラー（ブラウザ拡張・ネットワーク切断・中断）。 */
export const IGNORE_ERRORS: (string | RegExp)[] = [
  'ResizeObserver loop limit exceeded',
  'ResizeObserver loop completed with undelivered notifications',
  /^AbortError/,
  'Non-Error promise rejection captured',
  /chrome-extension:\/\//,
];

/** runtime ごとの init のオプションを作る（テストできるように Sentry.init から切り離す）。 */
export function sentryOptions(runtime: SentryRuntime, env: Env): InitOptions {
  const dsn = runtime === 'browser' ? env.NEXT_PUBLIC_SENTRY_DSN : (env.SENTRY_DSN ?? env.NEXT_PUBLIC_SENTRY_DSN);
  const environment = resolveEnvironment(env);
  const isProd = environment === 'production';
  const sampleRaw = runtime === 'browser' ? env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE : env.SENTRY_TRACES_SAMPLE_RATE;
  return {
    dsn,
    enabled: Boolean(dsn),
    environment,
    release: resolveRelease(env),
    tracesSampleRate: parseSampleRate(sampleRaw, isProd ? 0.1 : 1.0),
    // 11 系は sendDefaultPii の代わりに dataCollection で集める範囲を決める（既定はかなり多く集める）。最小限にする
    dataCollection: {
      userInfo: false,
      cookies: false,
      httpHeaders: { request: { allow: SAFE_REQUEST_HEADERS }, response: { allow: ['content-type', 'content-length'] } },
      httpBodies: [],
      urlQueryParams: true, // 値の中の鍵・トークンは SDK が伏せる。さらに beforeSend で伏せる
      genAI: { inputs: false, outputs: false },
      mcp: { inputs: false, outputs: false },
      databaseQueryData: false,
      stackFrameVariables: false,
    },
    // 本番では SDK の内部ログを出さない
    debug: env.SENTRY_DEBUG === 'true' && !isProd,
    ignoreErrors: IGNORE_ERRORS,
    maxBreadcrumbs: 50,
    beforeSend: (event) => scrubEvent(event),
    beforeSendTransaction: (event) => scrubTransaction(event),
    beforeBreadcrumb: (breadcrumb) => scrubBreadcrumb(breadcrumb),
    initialScope: { tags: { runtime } },
  };
}

/** ブラウザで使う環境変数（NEXT_PUBLIC_* を 1 つずつ直接参照して、ビルド時の置き換えを効かせる）。 */
export function clientEnv(): Env {
  return {
    NEXT_PUBLIC_SENTRY_DSN: process.env.NEXT_PUBLIC_SENTRY_DSN,
    NEXT_PUBLIC_SENTRY_ENVIRONMENT: process.env.NEXT_PUBLIC_SENTRY_ENVIRONMENT,
    NEXT_PUBLIC_SENTRY_RELEASE: process.env.NEXT_PUBLIC_SENTRY_RELEASE,
    NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE: process.env.NEXT_PUBLIC_SENTRY_TRACES_SAMPLE_RATE,
    NEXT_PUBLIC_VERCEL_ENV: process.env.NEXT_PUBLIC_VERCEL_ENV,
    NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA: process.env.NEXT_PUBLIC_VERCEL_GIT_COMMIT_SHA,
    NODE_ENV: process.env.NODE_ENV,
  };
}

/**
 * instrumentation.ts の register() から呼ぶ。NEXT_RUNTIME（nodejs / edge）に合わせて init する。
 * @sentry/nextjs は package.json の条件付き export で runtime ごとの SDK に解決されるので、同じ import でよい。
 */
export function registerSentry(env: Env = process.env): void {
  const runtime = env.NEXT_RUNTIME;
  if (runtime !== 'nodejs' && runtime !== 'edge') return;
  Sentry.init(sentryOptions(runtime, env));
}

/** instrumentation.ts で `export const onRequestError = onRequestError` とする（Server Component・Route Handler・proxy の例外を送る）。 */
export const onRequestError = Sentry.captureRequestError;

/** instrumentation-client.ts の先頭で呼ぶ。 */
export function initSentryClient(env: Env = clientEnv()): void {
  Sentry.init(sentryOptions('browser', env));
}

/** instrumentation-client.ts で `export const onRouterTransitionStart = onRouterTransitionStart` とする（画面遷移の計測）。 */
export const onRouterTransitionStart = Sentry.captureRouterTransitionStart;

/** ログイン後に呼ぶ。メール・名前は送らず、自前の不透明な ID だけを付ける。ログアウトで null を渡す。 */
export function setSentryUser(userId: string | null): void {
  Sentry.setUser(userId ? { id: userId } : null);
}
