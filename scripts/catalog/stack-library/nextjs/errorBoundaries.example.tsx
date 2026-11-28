/**
 * 使用例。各規約ファイルは次のように薄く書く（components/error-views.tsx に本体を置いた場合）。
 *
 * app/dashboard/error.tsx
 *   'use client';
 *   export { default } from './DashboardError';   // ↓ の DashboardError のように文言や通知先を変えたいとき
 *
 * app/global-error.tsx
 *   'use client';
 *   export { GlobalErrorView as default } from '@/components/error-views';
 *
 * app/not-found.tsx
 *   export { NotFoundView as default } from '@/components/error-views';
 *
 * app/dashboard/loading.tsx
 *   export { LoadingView as default } from '@/components/error-views';
 */
import { ErrorView, LoadingView, NotFoundView, type ErrorBoundaryProps } from './errorBoundaries';

/** 例: ダッシュボード用のエラー表示。通知先（Sentry の captureException など）を差し込む。 */
export default function DashboardError({ error, retry, reset }: ErrorBoundaryProps) {
  return (
    <ErrorView
      error={error}
      retry={retry}
      reset={reset}
      title="ダッシュボードを読み込めませんでした"
      homeHref="/dashboard"
      onReport={(e) => {
        // Sentry.captureException(e);
        console.error('[dashboard]', e);
      }}
    >
      <p>何度も表示される場合は、お問い合わせ番号を添えてご連絡ください。</p>
    </ErrorView>
  );
}

/** 例: 商品ページの not-found（app/items/[id]/not-found.tsx）。page.tsx で notFound() を呼ぶと表示される。 */
export function ItemNotFound() {
  return <NotFoundView title="商品が見つかりません" description="販売が終了したか、URL が間違っている可能性があります。" homeHref="/items" />;
}

/** 例: 一覧の loading.tsx。 */
export function ItemsLoading() {
  return <LoadingView label="商品を読み込み中" rows={6} />;
}
