'use client';
/**
 * error.tsx / global-error.tsx / not-found.tsx / loading.tsx の雛形を 1 つにまとめた部品（Next.js 16.4 App Router）。
 * - Next.js 16.4 のエラー境界の props は { error: unknown; retry; reset }。error は Error とは限らない（Client Component で投げた値はそのまま届く）ので
 *   describeError で絞り込んでから message / digest を読む。retry は再取得して描き直す（通常はこちら）、reset は状態だけ戻す。
 * - 本番では Server Component のエラーの message は一般的な文言に置き換わる。利用者には digest（お問い合わせ番号）を見せ、サーバーのログと突き合わせる。
 * - 表示時に onReport（既定 console.error）を 1 回呼ぶ。Sentry などへ送るならここに渡す。
 *
 * 置き場所: components/error-views.tsx（先頭の 'use client' を残す）。各規約ファイルは薄く書く:
 *   // app/dashboard/error.tsx
 *   'use client';
 *   export { ErrorView as default } from '@/components/error-views';
 *   // app/global-error.tsx（root layout の代わりに描くので <html><body> を含む。metadata は使えない）
 *   'use client';
 *   export { GlobalErrorView as default } from '@/components/error-views';
 *   // app/not-found.tsx / app/dashboard/loading.tsx
 *   export { NotFoundView as default } from '@/components/error-views';
 *   export { LoadingView as default } from '@/components/error-views';
 * 注意: error.tsx は同じセグメントの layout.tsx のエラーは捕まえない（親のセグメントか global-error が捕まえる）。
 */
import Link from 'next/link';
import { useEffect, useRef, type ReactNode } from 'react';

export type ErrorBoundaryProps = {
  error: unknown;
  /** 再取得して描き直す（Next.js 16.4）。 */
  retry?: () => void;
  /** 再取得せずにエラーの状態だけ戻す。 */
  reset?: () => void;
};

/** 投げられた値から、画面に出してよい文言と digest を取り出す。 */
export function describeError(error: unknown, isDev = process.env.NODE_ENV === 'development'): { message: string; digest?: string } {
  const digest = error && typeof error === 'object' && typeof (error as { digest?: unknown }).digest === 'string' ? (error as { digest: string }).digest : undefined;
  const generic = '問題が発生しました。時間をおいて、もう一度お試しください。';
  // 本番は message に内部の情報が入りうるので出さない（Server Component 由来は Next.js がすでに伏せている）
  if (!isDev) return { message: generic, digest };
  if (error instanceof Error) return { message: error.message || generic, digest };
  return { message: typeof error === 'string' ? error : generic, digest };
}

export type ErrorViewProps = ErrorBoundaryProps & {
  title?: string;
  homeHref?: string;
  onReport?: (error: unknown) => void;
  children?: ReactNode;
};

export function ErrorView({ error, retry, reset, title = 'ページを表示できませんでした', homeHref = '/', onReport, children }: ErrorViewProps) {
  const report = onReport ?? ((e: unknown) => console.error(e));
  const reported = useRef<unknown>(undefined);
  useEffect(() => {
    if (reported.current === error) return; // StrictMode の二重実行でも 1 回だけ
    reported.current = error;
    report(error);
  }, [error, report]);
  const { message, digest } = describeError(error);
  const again = retry ?? reset;
  return (
    <div role="alert" style={{ padding: '2rem 1rem', maxWidth: '40rem', margin: '0 auto' }}>
      <h2>{title}</h2>
      <p>{message}</p>
      {digest && (
        <p>
          お問い合わせ番号: <code>{digest}</code>
        </p>
      )}
      {children}
      <div style={{ display: 'flex', gap: '0.75rem', marginTop: '1rem' }}>
        {again && (
          <button type="button" onClick={() => again()}>
            もう一度試す
          </button>
        )}
        <Link href={homeHref}>トップへ戻る</Link>
      </div>
    </div>
  );
}

/** app/global-error.tsx。root layout の代わりに描くので html / body を自前で持つ（グローバルの CSS は効かない）。 */
export function GlobalErrorView(props: ErrorBoundaryProps & { lang?: string; onReport?: (error: unknown) => void }) {
  return (
    <html lang={props.lang ?? 'ja'}>
      <body style={{ fontFamily: 'system-ui, sans-serif', margin: 0 }}>
        <title>エラーが発生しました</title>
        <ErrorView error={props.error} retry={props.retry} reset={props.reset} onReport={props.onReport} />
      </body>
    </html>
  );
}

/** app/not-found.tsx。Next.js が noindex の meta を自動で足す。 */
export function NotFoundView({ title = 'ページが見つかりません', description = 'URL が間違っているか、ページが移動・削除された可能性があります。', homeHref = '/' }: { title?: string; description?: string; homeHref?: string }) {
  return (
    <div style={{ padding: '2rem 1rem', maxWidth: '40rem', margin: '0 auto' }}>
      <h2>{title}</h2>
      <p>{description}</p>
      <Link href={homeHref}>トップへ戻る</Link>
    </div>
  );
}

/** app/**\/loading.tsx。スクリーンリーダーには label を読ませ、骨組み（rows 行）を見せる。 */
export function LoadingView({ label = '読み込み中', rows = 3 }: { label?: string; rows?: number }) {
  const count = Math.max(0, Math.min(20, Math.floor(rows)));
  return (
    <div role="status" aria-live="polite" aria-busy="true" style={{ padding: '1rem' }}>
      <span style={{ position: 'absolute', width: 1, height: 1, overflow: 'hidden', clip: 'rect(0 0 0 0)', whiteSpace: 'nowrap' }}>{label}</span>
      {Array.from({ length: count }, (_, i) => (
        <div key={i} aria-hidden="true" style={{ height: '1rem', margin: '0.5rem 0', width: `${90 - i * 12}%`, borderRadius: 4, background: 'rgba(127,127,127,0.2)' }} />
      ))}
    </div>
  );
}
