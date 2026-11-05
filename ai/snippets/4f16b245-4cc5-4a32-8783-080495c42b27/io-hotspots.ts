/**
 * I/O パフォーマンスの確認メモ（開発者向け）
 *
 * - ブラウザ DevTools → Network: CSV インポート時の Server Action / fetch の往復回数
 * - レスポンスサイズ: 一覧で `contentMarkdown` を含めない経路と比較
 * - Supabase ダッシュボード: 遅いクエリ・行数が多い `Page` の SELECT
 */

export const PERF_CHECKLIST_VERSION = 1;
