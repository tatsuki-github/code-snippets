/**
 * next.config.ts で Sentry のビルド設定（ソースマップのアップロード・リリース名・広告ブロッカー回避の tunnel）を足す。
 * - withSentryConfig は @sentry/nextjs/config から読む（11 系。本体の @sentry/nextjs を next.config で読み込まない）。
 * - SENTRY_AUTH_TOKEN（CI の秘密情報）・SENTRY_ORG・SENTRY_PROJECT がないときはアップロードしない（ローカルのビルドが落ちない）。
 * - アップロード後に .map を消し、本番でソースマップを公開しない。
 * 注意: tunnelRoute を使うと /monitoring への POST が Next.js のサーバーを通る（転送量・関数の実行回数が増える）。
 *   proxy.ts で認証をかけているなら matcher から /monitoring を外す。
 */
import { withSentryConfig, type SentryBuildOptions } from '@sentry/nextjs/config';

type Env = Record<string, string | undefined>;

export function sentryBuildOptions(env: Env = process.env): SentryBuildOptions {
  const canUpload = Boolean(env.SENTRY_AUTH_TOKEN && env.SENTRY_ORG && env.SENTRY_PROJECT);
  const release = env.SENTRY_RELEASE ?? env.VERCEL_GIT_COMMIT_SHA;
  return {
    org: env.SENTRY_ORG,
    project: env.SENTRY_PROJECT,
    authToken: env.SENTRY_AUTH_TOKEN,
    // CI ではログを出し、ローカルでは静かにする
    silent: env.CI !== 'true',
    telemetry: false,
    widenClientFileUpload: true,
    tunnelRoute: env.SENTRY_TUNNEL_ROUTE === 'false' ? undefined : '/monitoring',
    sourcemaps: { disable: !canUpload, deleteSourcemapsAfterUpload: true },
    release: release ? { name: release } : undefined,
  };
}

/** next.config.ts の export default をこれで包む。 */
export function withSentry<C>(nextConfig: C, env: Env = process.env): C {
  return withSentryConfig(nextConfig, sentryBuildOptions(env));
}
