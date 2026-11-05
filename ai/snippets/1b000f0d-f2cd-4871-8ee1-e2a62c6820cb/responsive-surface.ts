/**
 * 既定（狭い画面）ではカード風の枠・影・内側余白を外して表示エリアを広げ、
 * sm 以上でカードとして表示する。
 */

/** 公開/非公開ページのデータベースブロック外枠 */
export const blockSectionSurfaceClass =
  "space-y-4 border-0 border-b border-zinc-200 bg-transparent p-0 pb-6 shadow-none dark:border-zinc-800 sm:space-y-5 sm:rounded-2xl sm:border sm:border-zinc-200 sm:bg-[var(--surface)] sm:p-6 sm:pb-6 sm:shadow-[var(--shadow-card)] dark:sm:border-zinc-800 dark:sm:bg-zinc-950";

/** 参照不可などの警告ブロック */
export const blockSectionWarningClass =
  "space-y-3 border-0 border-b border-amber-200/80 bg-amber-50/50 py-4 shadow-none dark:border-amber-900/50 sm:rounded-2xl sm:border sm:bg-amber-50/60 sm:p-6 dark:sm:bg-amber-950/25";

/** 埋め込み表（ブロック内） */
export const embeddedBlockSurfaceClass =
  "overflow-x-auto overscroll-x-contain [-webkit-overflow-scrolling:touch] scroll-py-2 rounded-none border-x-0 border-t-0 border-b border-zinc-200/80 bg-transparent shadow-none dark:border-zinc-800 sm:rounded-lg sm:border sm:border-zinc-200/80 sm:bg-zinc-50/40 sm:shadow-[var(--shadow-card)] dark:sm:bg-zinc-900/30";

/** 埋め込みリスト（ブロック内） */
export const embeddedListSurfaceClass =
  "divide-y divide-zinc-200 overflow-hidden rounded-none border-0 bg-transparent shadow-none dark:divide-zinc-800 sm:rounded-lg sm:border sm:border-zinc-200/80 sm:bg-zinc-50/40 sm:shadow-[var(--shadow-card)] dark:sm:border-zinc-800 dark:sm:bg-zinc-900/30";

/** 検索バー等のコンパクトな入れ子サーフェス */
export const embeddedToolbarSurfaceClass =
  "flex flex-wrap items-center gap-2 border-0 border-b border-zinc-200/70 bg-transparent p-0 pb-3 shadow-none dark:border-zinc-700 sm:rounded-lg sm:border sm:bg-zinc-50/60 sm:p-4 dark:sm:bg-zinc-900/40";

/** 管理画面などのプレビューリスト単体外枠（表と同系統） */
export const previewListSurfaceClass =
  "divide-y divide-zinc-200 overflow-hidden rounded-none border-0 bg-transparent shadow-none dark:divide-zinc-800 sm:rounded-xl sm:border sm:border-zinc-200 sm:bg-[var(--surface)] sm:shadow-[var(--shadow-card)] dark:sm:border-zinc-800 dark:sm:bg-zinc-950";

/** DB 一覧の設定セクション（初期表示順など） */
export const adminSettingsSectionClass =
  "rounded-none border-0 border-b border-zinc-200 bg-transparent p-0 shadow-none dark:border-zinc-800 sm:rounded-xl sm:border sm:bg-[var(--surface)] sm:p-4 sm:shadow-[var(--shadow-card)] dark:sm:border-zinc-800 dark:sm:bg-zinc-950";

/** DB 一覧の検索フォーム枠 */
export const adminSearchFormSurfaceClass =
  "flex flex-col gap-3 rounded-none border-0 border-b border-zinc-200 bg-transparent p-0 shadow-none dark:border-zinc-800 sm:flex-row sm:rounded-xl sm:border sm:bg-[var(--surface)] sm:p-4 sm:shadow-[var(--shadow-card)] sm:items-end dark:sm:border-zinc-800 dark:sm:bg-zinc-950";

/** スキーマ編集・公開フォームなどの広いパネル */
export const adminFormPanelSurfaceClass =
  "space-y-4 rounded-none border-0 border-b border-zinc-200 bg-transparent p-0 shadow-none dark:border-zinc-800 sm:space-y-4 sm:rounded-xl sm:border sm:bg-[var(--surface)] sm:p-5 sm:shadow-[var(--shadow-card)] dark:sm:border-zinc-800 dark:sm:bg-zinc-950";

/** ビューアの列フィルター */
export const viewerFilterFormSurfaceClass =
  "rounded-none border-0 border-b border-zinc-200 bg-transparent p-0 shadow-none dark:border-zinc-800 sm:rounded-xl sm:border sm:bg-[var(--surface)] sm:p-4 sm:shadow-[var(--shadow-card)] dark:sm:border-zinc-800 dark:sm:bg-zinc-950";

/** 一覧ページのリスト（ホーム・/pub・/prv 共通系） */
export const indexPageListSurfaceClass =
  "divide-y divide-zinc-200 overflow-hidden rounded-none border-0 bg-transparent shadow-none dark:divide-zinc-800 sm:rounded-2xl sm:border sm:border-zinc-200 sm:bg-[var(--surface)] sm:shadow-[var(--shadow-card)] dark:sm:border-zinc-800 dark:sm:bg-zinc-950";

/** CompactSearchForm の既定外枠（一覧ヘッダー等） */
export const compactSearchFormDefaultSurfaceClass =
  "flex flex-wrap items-center gap-2 rounded-none border-0 border-b border-zinc-200 bg-transparent p-0 pb-2 shadow-none dark:border-zinc-800 sm:rounded-xl sm:border sm:bg-[var(--surface)] sm:p-4 sm:shadow-[var(--shadow-card)] dark:sm:border-zinc-800 dark:sm:bg-zinc-950";

/** ログイン用の中央パネル */
export const authNarrowCardSurfaceClass =
  "mx-auto max-w-md rounded-none border-0 border-b border-zinc-200 bg-transparent px-4 py-8 shadow-none dark:border-zinc-800 sm:rounded-2xl sm:border sm:bg-[var(--surface)] sm:px-8 sm:py-8 sm:shadow-[var(--shadow-card)] dark:sm:border-zinc-800 dark:sm:bg-zinc-950";

/** 404 など */
export const notFoundPanelSurfaceClass =
  "mx-auto flex max-w-md flex-col items-center rounded-none border-0 border-b border-zinc-200 bg-transparent px-4 py-12 text-center shadow-none dark:border-zinc-800 sm:rounded-2xl sm:border sm:bg-[var(--surface)] sm:px-6 sm:shadow-[var(--shadow-card)] dark:sm:border-zinc-800 dark:sm:bg-zinc-950";

/** ルート遷移フォールバックのスケルトン枠 */
export const loadingPanelSurfaceClass =
  "space-y-4 rounded-none border-0 border-b border-zinc-200 bg-transparent p-0 py-4 shadow-none dark:border-zinc-800 sm:rounded-xl sm:border sm:bg-[var(--surface)] sm:p-6 sm:shadow-[var(--shadow-card)] dark:sm:border-zinc-800 dark:sm:bg-zinc-950";

/** ホームのヒーローカード・空状態 */
export const homePanelSurfaceClass =
  "rounded-none border-0 border-b border-zinc-200 bg-transparent p-0 py-5 shadow-none dark:border-zinc-800 sm:rounded-xl sm:border sm:bg-[var(--surface)] sm:p-5 sm:shadow-[var(--shadow-card)] dark:sm:border-zinc-800 dark:sm:bg-zinc-950";

/** 破線枠の空状態（一覧ゼロなど） */
export const dashedEmptyPanelSurfaceClass =
  "rounded-none border-0 border-b border-dashed border-zinc-300 bg-transparent px-0 py-12 text-center dark:border-zinc-700 sm:rounded-xl sm:border sm:border-dashed sm:bg-zinc-50/80 sm:px-6 dark:sm:bg-zinc-900/40";
