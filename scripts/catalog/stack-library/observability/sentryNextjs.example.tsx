/**
 * @sentry/nextjs 11 の組み込み例（Next.js 16 App Router）。1 ファイルにまとめてあるが、実際は下のコメントのファイルに分けて置く。
 * sentryNextjs.ts・sentryScrub.ts・sentryNextConfig.ts は lib/sentry/ などに置く。
 *
 * 環境変数:
 *   SENTRY_DSN / NEXT_PUBLIC_SENTRY_DSN（同じ DSN。DSN はブラウザに公開される（送信しかできない）。他所からの偽の送信を減らすため、プロジェクトの Allowed Domains を設定する）
 *   SENTRY_ENVIRONMENT=production、SENTRY_RELEASE / NEXT_PUBLIC_SENTRY_RELEASE（同じ値。CI でコミット SHA を入れる）
 *   SENTRY_AUTH_TOKEN / SENTRY_ORG / SENTRY_PROJECT（CI だけ。ソースマップのアップロード）
 */
import * as Sentry from '@sentry/nextjs';
import { useEffect } from 'react';
import { initSentryClient, onRequestError as sentryOnRequestError, onRouterTransitionStart as sentryOnRouterTransitionStart, registerSentry, setSentryUser } from './sentryNextjs';
import { withSentry } from './sentryNextConfig';

// --- instrumentation.ts（プロジェクト直下か src/）---
//   import { registerSentry, onRequestError as sentryOnRequestError } from './lib/sentry/sentryNextjs'
export async function register() {
  registerSentry(); // NEXT_RUNTIME が nodejs / edge のときに init する
}
export const onRequestError = sentryOnRequestError;

// --- instrumentation-client.ts（プロジェクト直下か src/。ブラウザで最初に実行される）---
//   initSentryClient()
//   export const onRouterTransitionStart = sentryOnRouterTransitionStart
export function clientEntry() {
  initSentryClient();
}
export const onRouterTransitionStart = sentryOnRouterTransitionStart;

// --- next.config.ts ---
//   import type { NextConfig } from 'next'
//   import { withSentry } from './lib/sentry/sentryNextConfig'
//   const nextConfig: NextConfig = { reactStrictMode: true }
//   export default withSentry(nextConfig)
export const nextConfig = withSentry({ reactStrictMode: true });

// --- app/global-error.tsx（先頭に 'use client'。ルートのレイアウトで起きた描画エラーを送る）---
export function GlobalError({ error }: { error: Error & { digest?: string } }) {
  useEffect(() => {
    Sentry.captureException(error);
  }, [error]);
  return (
    <html lang="ja">
      <body>
        <h1>問題が発生しました</h1>
        {/* digest はサーバーのログと突き合わせる ID。例外のメッセージは画面に出さない */}
        {error.digest && <p>お問い合わせの際はこの番号をお伝えください: {error.digest}</p>}
      </body>
    </html>
  );
}

// --- ログイン直後（'use client' のコンポーネントで）: 不透明な ID だけを付ける ---
export function useSentryUser(userId: string | null) {
  useEffect(() => setSentryUser(userId), [userId]);
}

// --- 任意の処理を計測・例外を送る（Route Handler など）---
export async function importCsv(rows: string[][]) {
  return Sentry.startSpan({ name: 'import-csv', op: 'task', attributes: { 'rows.count': rows.length } }, async () => {
    try {
      return rows.length;
    } catch (e) {
      Sentry.captureException(e, { tags: { feature: 'import' } }); // extra に行の中身（個人情報）を入れない
      throw e;
    }
  });
}
