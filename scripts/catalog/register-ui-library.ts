/**
 * Register the authored UI library (scripts/catalog/ui-library/*.tsx) as snippets.
 * Each component Foo.tsx is paired with Foo.example.tsx (registered as Example.tsx).
 * Idempotent by source.path. Usage: tsx scripts/catalog/register-ui-library.ts
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import { normalizeSnippet } from '../../shared/snippet';
import { keepVerification, sameAuthored } from './authored';

type Spec = { name: string; title: string; purpose: string; ref: string; tags: string[]; aliases: string[]; portal?: boolean; note?: string; ext?: 'ts' | 'tsx'; category?: string; extra?: string[] };
const SPECS: Spec[] = [
  { name: 'Checkbox', title: 'チェックボックス', purpose: 'ラベル・説明・不確定状態に対応したチェックボックス。', ref: 'shadcn/ui Checkbox, Material UI Checkbox', tags: ['form', 'checkbox'], aliases: ['チェック', '選択', 'indeterminate'] },
  { name: 'RadioGroup', title: 'ラジオグループ', purpose: '縦・横配置と説明文に対応した排他選択のラジオグループ。', ref: 'shadcn/ui RadioGroup, Vuetify v-radio-group', tags: ['form', 'radio'], aliases: ['ラジオ', '単一選択'] },
  { name: 'Switch', title: 'トグルスイッチ', purpose: 'role="switch" の即時反映型トグルスイッチ。', ref: 'shadcn/ui Switch, Material UI Switch', tags: ['form', 'switch', 'toggle'], aliases: ['スイッチ', 'トグル', 'オンオフ'] },
  { name: 'Textarea', title: '自動リサイズ付きテキストエリア', purpose: '自動リサイズと文字数カウンターを備えた複数行入力。', ref: 'Material UI TextField(multiline), Vuetify v-textarea', tags: ['form', 'textarea'], aliases: ['複数行', 'テキストエリア', '文字数'] },
  { name: 'Slider', title: 'レンジスライダー', purpose: '値表示とフォーマット指定に対応したレンジスライダー。', ref: 'Material UI Slider, shadcn/ui Slider', tags: ['form', 'slider', 'range'], aliases: ['スライダー', 'レンジ'] },
  { name: 'NumberInput', title: '数値ステッパー入力', purpose: '＋／− ボタンと範囲丸めを備えた数値入力。', ref: 'Material UI Input(number), Vuetify v-number-input', tags: ['form', 'number'], aliases: ['数値', 'ステッパー', '数量'] },
  { name: 'OtpInput', title: '認証コード入力', purpose: '桁ごとの自動フォーカス移動と貼り付けに対応した OTP 入力。', ref: 'shadcn/ui Input OTP, Vuetify v-otp-input', tags: ['form', 'otp', 'auth'], aliases: ['OTP', '認証コード', 'ワンタイム'] },
  { name: 'Combobox', title: 'オートコンプリート選択', purpose: '入力で絞り込める ARIA combobox 準拠の選択コンポーネント。', ref: 'shadcn/ui Combobox, Material UI Autocomplete, Vuetify v-autocomplete', tags: ['form', 'combobox', 'autocomplete'], aliases: ['コンボボックス', 'オートコンプリート', '検索選択'] },
  { name: 'TagInput', title: 'タグ入力', purpose: 'Enter／カンマで確定し、貼り付け・重複排除・上限に対応したタグ入力。', ref: 'Vuetify v-combobox(chips), Material UI Autocomplete(freeSolo)', tags: ['form', 'tags', 'chips'], aliases: ['タグ', 'チップ入力'] },
  { name: 'FileDropzone', title: 'ファイルドロップゾーン', purpose: 'ドラッグ＆ドロップ／クリック選択で、形式・サイズ・件数を検証するファイル入力。', ref: 'Vuetify v-file-upload, Material UI 系ドロップゾーン', tags: ['form', 'file', 'upload'], aliases: ['ファイルアップロード', 'ドラッグアンドドロップ'] },
  { name: 'SegmentedControl', title: 'セグメントコントロール', purpose: '排他選択のセグメントボタン（矢印キー移動対応）。', ref: 'Material UI ToggleButtonGroup, Vuetify v-btn-toggle', tags: ['form', 'toggle', 'segmented'], aliases: ['セグメント', 'トグルボタン', 'ボタングループ'] },
  { name: 'Rating', title: '星評価', purpose: '入力・読み取り専用・小数表示に対応した星評価。', ref: 'Material UI Rating, Vuetify v-rating', tags: ['form', 'rating'], aliases: ['レーティング', '星', '評価'] },
  { name: 'Spinner', title: 'スピナー', purpose: 'サイズ・色・読み上げラベルを指定できる読み込みスピナー。', ref: 'Material UI CircularProgress, shadcn/ui Spinner', tags: ['feedback', 'loading', 'spinner'], aliases: ['ローディング', '読み込み中'] },
  { name: 'ProgressBar', title: 'プログレスバー', purpose: '確定・不確定の直線プログレスと円形プログレス。', ref: 'Material UI LinearProgress/CircularProgress, shadcn/ui Progress', tags: ['feedback', 'progress'], aliases: ['進捗', 'プログレス', 'ゲージ'] },
  { name: 'Toast', title: 'トースト通知', purpose: 'ToastProvider と useToast による一時通知（スタック・自動消去・アクション付き）。', ref: 'Material UI Snackbar, shadcn/ui Sonner, Vuetify v-snackbar', tags: ['feedback', 'toast', 'snackbar'], aliases: ['スナックバー', '通知', 'トースト'], portal: true },
  { name: 'Drawer', title: 'ドロワー（サイドシート）', purpose: '四方向から開くフォーカストラップ付きサイドパネル。', ref: 'shadcn/ui Sheet, Material UI Drawer, Vuetify v-navigation-drawer', tags: ['overlay', 'drawer', 'sheet'], aliases: ['サイドパネル', 'シート', 'スライドイン'], portal: true },
  { name: 'Popover', title: 'ポップオーバー', purpose: '画面端でフリップするトリガー隣接のフローティングパネル。', ref: 'shadcn/ui Popover, Material UI Popover', tags: ['overlay', 'popover'], aliases: ['フローティング', '吹き出し'], portal: true },
  { name: 'DropdownMenu', title: 'ドロップダウンメニュー', purpose: 'キーボード操作・危険操作・区切り線に対応したアクションメニュー。', ref: 'shadcn/ui DropdownMenu, Material UI Menu', tags: ['overlay', 'menu', 'dropdown'], aliases: ['メニュー', 'アクションメニュー', 'ケバブメニュー'] },
  { name: 'Breadcrumb', title: 'パンくずリスト', purpose: '長い階層を省略できるパンくずナビゲーション。', ref: 'shadcn/ui Breadcrumb, Material UI Breadcrumbs, Vuetify v-breadcrumbs', tags: ['navigation', 'breadcrumb'], aliases: ['パンくず', '階層'] },
  { name: 'Stepper', title: 'ステッパー', purpose: '横・縦の進行状況ステップ表示（完了ステップへ戻れる）。', ref: 'Material UI Stepper, Vuetify v-stepper', tags: ['navigation', 'stepper', 'wizard'], aliases: ['ステップ', 'ウィザード', '進行状況'] },
  { name: 'Accordion', title: 'アコーディオン', purpose: '単一／複数展開と矢印キー移動に対応した開閉パネル。', ref: 'shadcn/ui Accordion, Material UI Accordion, Vuetify v-expansion-panels', tags: ['display', 'accordion', 'faq'], aliases: ['アコーディオン', 'FAQ', '開閉'] },
  { name: 'Avatar', title: 'アバター', purpose: '画像失敗時のイニシャル表示・ステータス・重ね表示グループに対応したアバター。', ref: 'shadcn/ui Avatar, Material UI Avatar/AvatarGroup, Vuetify v-avatar', tags: ['display', 'avatar'], aliases: ['アイコン', 'ユーザー画像', 'イニシャル'] },
  { name: 'Timeline', title: 'タイムライン', purpose: '状態別マーカーを持つ縦型の時系列表示。', ref: 'Material UI Timeline, Vuetify v-timeline', tags: ['display', 'timeline'], aliases: ['時系列', '履歴', '配送状況'] },
  { name: 'StatCard', title: 'KPI統計カード', purpose: '増減バッジとスパークラインを備えた KPI カード。', ref: 'Material UI / shadcn ダッシュボード例, Vuetify v-card + v-sparkline', tags: ['display', 'card', 'dashboard', 'kpi'], aliases: ['統計', 'KPI', 'ダッシュボード'] },
  { name: 'Chip', title: 'チップ', purpose: '選択・削除ができる小さなラベル。', ref: 'Material UI Chip, Vuetify v-chip', tags: ['display', 'chip', 'tag'], aliases: ['タグ', 'ラベル', 'フィルター'] },
  { name: 'Divider', title: '区切り線', purpose: '横・縦・ラベル付きの区切り線。', ref: 'Material UI Divider, shadcn/ui Separator, Vuetify v-divider', tags: ['display', 'divider'], aliases: ['セパレーター', '罫線'] },
  { name: 'Kbd', title: 'キーボードショートカット表示', purpose: 'キーの組み合わせを kbd 要素で表示する。', ref: 'shadcn/ui Kbd, Vuetify v-kbd', tags: ['display', 'kbd', 'shortcut'], aliases: ['ショートカット', 'キー表示'] },
  { name: 'CopyButton', title: 'コピーボタン', purpose: 'コピー結果を通知する clipboard ボタン（フォールバック付き）。', ref: 'shadcn/ui のコードブロック用コピーボタン', tags: ['action', 'clipboard', 'copy'], aliases: ['コピー', 'クリップボード'] },
  { name: 'Calendar', title: 'カレンダー（日付ピッカー）', purpose: '範囲制限・無効日・週開始日・キーボード操作に対応した月表示カレンダー。', ref: 'shadcn/ui Calendar, Material UI DateCalendar, Vuetify v-date-picker', tags: ['form', 'calendar', 'date'], aliases: ['日付', 'デートピッカー', '日付選択'] },
  { name: 'Carousel', title: 'カルーセル', purpose: 'scroll-snap によるスワイプ対応カルーセル（ドット・矢印付き）。', ref: 'shadcn/ui Carousel, Vuetify v-carousel', tags: ['display', 'carousel', 'slider'], aliases: ['スライドショー', 'スワイプ'] },
  { name: 'TreeView', title: 'ツリービュー', purpose: '矢印キー操作と選択に対応した展開式ツリー。', ref: 'Material UI TreeView, Vuetify v-treeview', tags: ['display', 'tree'], aliases: ['ツリー', '階層', 'ファイルツリー'] },
  { name: 'CommandPalette', title: 'コマンドパレット', purpose: 'Ctrl/⌘+K で開くグループ化コマンド検索パレット。', ref: 'shadcn/ui Command', tags: ['overlay', 'command', 'search'], aliases: ['クイックアクション', 'コマンド検索'], portal: true },
  { name: 'Fab', title: 'フローティングアクションボタン', purpose: '固定配置・拡張表示に対応した FAB。', ref: 'Material UI Fab, Vuetify v-btn(fab)', tags: ['action', 'fab', 'button'], aliases: ['FAB', '追加ボタン'] },
  { name: 'BottomNavigation', title: 'ボトムナビゲーション', purpose: 'バッジ付きのモバイル向け下部ナビゲーション。', ref: 'Material UI BottomNavigation, Vuetify v-bottom-navigation', tags: ['navigation', 'mobile', 'tabbar'], aliases: ['タブバー', 'モバイルナビ'] },
  { name: 'ConfirmDialog', title: '確認ダイアログ（useConfirm）', purpose: 'await で結果を受け取れる Promise 型の確認ダイアログ。', ref: 'shadcn/ui AlertDialog, Material UI Dialog', tags: ['overlay', 'dialog', 'confirm'], aliases: ['確認', 'アラートダイアログ', '削除確認'], portal: true },
  { name: 'PasswordInput', title: 'パスワード入力（強度メーター付き）', purpose: '表示切り替えと強度メーターを備えたパスワード入力。', ref: 'Vuetify v-text-field(password), Material UI OutlinedInput', tags: ['form', 'password', 'auth'], aliases: ['パスワード', '強度', '表示切替'] },
  { name: 'ColorPicker', title: 'カラーピッカー', purpose: 'スウォッチ・HEX 入力・ネイティブピッカーを組み合わせた色選択。', ref: 'Vuetify v-color-picker', tags: ['form', 'color'], aliases: ['色選択', 'カラー', 'HEX'] },
  { name: 'RangeSlider', title: '範囲スライダー（デュアルつまみ）', purpose: '2 つのつまみで最小・最大を選ぶ範囲スライダー。', ref: 'Material UI Slider(range), Vuetify v-range-slider', tags: ['form', 'slider', 'range'], aliases: ['範囲選択', '価格帯', 'デュアルスライダー'] },
  { name: 'Sidebar', title: 'サイドバーナビゲーション', purpose: 'グループ見出し・バッジ・折りたたみに対応したサイドナビ。', ref: 'shadcn/ui Sidebar, Vuetify v-navigation-drawer(rail)', tags: ['navigation', 'sidebar', 'layout'], aliases: ['サイドメニュー', 'ナビゲーションレール'] },
  { name: 'AppBar', title: 'アプリバー（ヘッダー）', purpose: 'モバイルでハンバーガー展開する上部ナビゲーションバー。', ref: 'Material UI AppBar, Vuetify v-app-bar', tags: ['navigation', 'header', 'layout'], aliases: ['ヘッダー', 'ナビバー', 'トップバー'] },
  { name: 'SplitPane', title: 'スプリットペイン', purpose: 'ドラッグ・キーボードで幅を調整できる 2 ペイン分割。', ref: 'shadcn/ui Resizable', tags: ['layout', 'resizable', 'split'], aliases: ['分割', 'リサイズ', 'ペイン'] },
  { name: 'SortableList', title: '並べ替えリスト（D&D）', purpose: 'ドラッグ＆ドロップと Alt+矢印で並べ替えできるリスト。', ref: 'Vuetify v-list(draggable), dnd-kit sortable', tags: ['display', 'sortable', 'dnd'], aliases: ['ドラッグ並べ替え', 'ソート'] },
  { name: 'Lightbox', title: 'ライトボックス（画像ビューア）', purpose: '矢印キー・キャプション対応の画像拡大ビューア。', ref: 'Vuetify v-dialog + v-carousel', tags: ['overlay', 'image', 'gallery'], aliases: ['画像拡大', 'ギャラリー'], portal: true },
  { name: 'VirtualList', title: '仮想スクロールリスト', purpose: '固定高さ行の仮想化で数万件を軽く表示するリスト。', ref: 'Vuetify v-virtual-scroll, react-window', tags: ['display', 'virtual', 'performance'], aliases: ['仮想化', '大量データ', 'ウィンドウ化'] },
  { name: 'ErrorBoundary', title: 'エラーバウンダリー', purpose: '描画エラーを捕捉して再試行 UI を表示する境界コンポーネント。', ref: 'React エラーバウンダリー', tags: ['feedback', 'error', 'boundary'], aliases: ['エラー処理', 'フォールバック'] },
  { name: 'Banner', title: 'お知らせバナー', purpose: '閉じる・アクション付きのページ上部お知らせバナー。', ref: 'Vuetify v-banner, Material UI Alert', tags: ['feedback', 'banner', 'notice'], aliases: ['お知らせ', 'メンテナンス告知'] },
  { name: 'ContextMenu', title: '右クリックメニュー', purpose: '右クリック／長押しで開くコンテキストメニュー。', ref: 'shadcn/ui ContextMenu', tags: ['overlay', 'menu', 'context'], aliases: ['コンテキストメニュー', '右クリック'], portal: true },
  { name: 'HoverCard', title: 'ホバーカード', purpose: 'ホバー・フォーカスで開くプレビューカード。', ref: 'shadcn/ui HoverCard', tags: ['overlay', 'hover', 'preview'], aliases: ['プレビュー', 'ホバー'] },
  { name: 'LoginForm', title: 'ログインフォーム', purpose: '検証・送信中表示・SNS ログイン枠を備えたログインフォーム。', ref: 'shadcn/ui blocks(login), Material UI SignIn', tags: ['block', 'form', 'auth', 'login'], aliases: ['サインイン', '認証画面'] },
  { name: 'PricingCard', title: '料金プランカード', purpose: 'おすすめ表示と機能リストを備えた料金プランカード。', ref: 'shadcn/ui blocks(pricing)', tags: ['block', 'card', 'pricing'], aliases: ['料金表', 'プラン'] },
  { name: 'SearchHighlight', title: '検索語ハイライト', purpose: '検索語に一致した部分を mark で強調表示する。', ref: 'Material UI Autocomplete の highlight 例', tags: ['display', 'search', 'highlight'], aliases: ['ハイライト', '強調表示'] },
  { name: 'CountUp', title: 'カウントアップ数値', purpose: '値の変化にアニメーションで追従する数値表示。', ref: 'ダッシュボード用アニメーション数値', tags: ['display', 'animation', 'number'], aliases: ['アニメーション数値', 'カウンター'] },
  { name: 'DatePicker', title: '日付ピッカー（入力＋カレンダー）', purpose: '手入力とカレンダーポップアップを併用できる日付ピッカー。', ref: 'Material UI DatePicker, Vuetify v-date-input, shadcn/ui Date Picker', tags: ['form', 'date', 'picker'], aliases: ['日付入力', 'デートピッカー'], extra: ['Calendar'] },
  { name: 'useHotkeys', title: 'useHotkeys（ショートカット登録）', purpose: '"mod+k" 形式のキーボードショートカットを登録するフック。', ref: 'shadcn/ui Command, Vuetify v-hotkey', tags: ['hook', 'keyboard', 'shortcut'], aliases: ['ショートカット', 'キーバインド'], ext: 'ts', category: 'Hooks' },
  { name: 'useWindowSize', title: 'useWindowSize（ブレークポイント判定）', purpose: 'ウィンドウサイズと Tailwind 互換のブレークポイントを返すフック。', ref: 'Vuetify useDisplay, Material UI useMediaQuery', tags: ['hook', 'responsive', 'breakpoint'], aliases: ['画面幅', 'レスポンシブ'], ext: 'ts', category: 'Hooks' },
  { name: 'usePrevious', title: 'usePrevious（直前の値）', purpose: '直前のレンダーの値を保持するフック。', ref: 'react-use usePrevious', tags: ['hook', 'state'], aliases: ['前の値', '変更検知'], ext: 'ts', category: 'Hooks' },
  { name: 'useToggle', title: 'useToggle（真偽値の切り替え）', purpose: '開閉状態をまとめて扱うフック。', ref: 'Material UI / Vuetify の開閉状態管理', tags: ['hook', 'state', 'toggle'], aliases: ['開閉', 'トグル'], ext: 'ts', category: 'Hooks' },
  { name: 'useAsync', title: 'useAsync（非同期状態管理）', purpose: 'loading / data / error を管理し、古い結果を無視する非同期フック。', ref: 'TanStack Query の最小版', tags: ['hook', 'async', 'fetch'], aliases: ['非同期', 'データ取得', 'AbortController'], ext: 'ts', category: 'Hooks' },
  { name: 'useInfiniteScroll', title: 'useInfiniteScroll（無限スクロール）', purpose: 'IntersectionObserver で末尾到達時に次ページを読み込むフック。', ref: 'IntersectionObserver 定番実装', tags: ['hook', 'scroll', 'pagination'], aliases: ['無限スクロール', '追加読み込み'], ext: 'ts', category: 'Hooks' },
  { name: 'DataTable', title: 'データテーブル（並び替え・ページング・選択）', purpose: '並び替え・ページング（クライアント側/サーバー側）・行選択・読み込み/空表示に対応したアクセシブルなデータテーブル。', ref: 'Material UI DataGrid, shadcn/ui Data Table, Vuetify v-data-table', tags: ['table', 'data', 'sort', 'pagination', 'admin'], aliases: ['一覧表', 'テーブル', 'グリッド', '管理画面', 'データグリッド'] },
  { name: 'FormWizard', title: 'ステップ入力フォーム（ウィザード）', purpose: 'ステップごとの検証・進捗表示・戻る・二重送信防止を備えた複数ステップの入力フロー。', ref: 'Material UI Stepper, Vuetify v-stepper', tags: ['form', 'wizard', 'stepper'], aliases: ['ウィザード', '多段フォーム', '確認画面', 'ステッパー'] },
  { name: 'AuthProvider', title: '認証状態の Context とログイン必須ガード', purpose: 'AuthProvider / useAuth / RequireAuth。セッション復元・ログイン・ログアウト・ロール別の表示ガード。', ref: 'Auth0 / Firebase Auth の React 連携パターン', tags: ['auth', 'context', 'guard', 'login'], aliases: ['ログイン状態', 'ログインガード', '認証Context', 'ロール制御'] },
  { name: 'DashboardLayout', title: '管理画面レイアウト（サイドバー・モバイルドロワー）', purpose: 'サイドバー + ヘッダー + メインの管理画面レイアウト。スマホではドロワー、スキップリンク・Esc・フォーカス復帰に対応。', ref: 'shadcn/ui Dashboard blocks, Material UI Dashboard template', tags: ['layout', 'dashboard', 'admin', 'navigation'], aliases: ['管理画面', 'ダッシュボード', 'サイドバー', 'レイアウト'] },
  { name: 'useForm', title: 'useForm（フォーム状態管理）', purpose: '値・エラー・touched・二重送信防止・送信エラー・リセットを管理する軽量フォームフック。', ref: 'React Hook Form / Formik の最小版', tags: ['hook', 'form', 'validation'], aliases: ['フォーム管理', 'バリデーション', '入力検証'], ext: 'ts', category: 'Hooks' },
  { name: 'useQuery', title: 'useQuery / useMutation（データ取得キャッシュ）', purpose: 'キー単位のキャッシュ・同時リクエスト統合・stale 管理・無効化・更新系の実行状態を扱う軽量データ取得フック。', ref: 'TanStack Query の最小版', tags: ['hook', 'fetch', 'cache', 'mutation'], aliases: ['データ取得', 'APIキャッシュ', 'SWR', 'ミューテーション'], ext: 'ts', category: 'Hooks' },
  // 2026-11-24 追加: 業務画面で頻出なのに未収録だった部品
  { name: 'MultiSelect', title: '複数選択ドロップダウン（絞り込み・すべて選択）', purpose: '検索で絞り込み、表示中の項目だけを一括選択でき、上限・無効項目に対応した複数選択ドロップダウン。', ref: 'Material UI Select(multiple), Vuetify v-select(multiple), shadcn/ui Faceted Filter', tags: ['form', 'select', 'multiple', 'filter'], aliases: ['マルチセレクト', '複数選択', 'チェックリスト選択', '絞り込み条件'] },
  { name: 'TimePicker', title: '時刻ピッカー（手入力と候補リスト）', purpose: '「930」「９時半」などの手入力を HH:MM に正規化し、刻み・範囲つきの候補から選べる時刻入力。', ref: 'Material UI TimePicker, Vuetify v-time-picker', tags: ['form', 'time', 'picker'], aliases: ['時刻入力', '時間選択', '開始時刻', 'タイムピッカー'] },
  { name: 'DateRangePicker', title: '期間選択カレンダー（プリセット付き）', purpose: '開始日・終了日をカレンダーで選び、今月・先月・過去 7 日などのプリセットと最大日数・選択範囲の制限に対応した期間選択。', ref: 'Material UI DateRangePicker, shadcn/ui Date Picker(range), Vuetify v-date-picker(range)', tags: ['form', 'date', 'range', 'calendar'], aliases: ['期間指定', '日付範囲', '集計期間', 'レンジピッカー'] },
  { name: 'TransferList', title: 'トランスファーリスト（左右の割り当て）', purpose: '権限・メンバー・表示列を左右のリスト間で移す。絞り込み・範囲選択・表示中の一括移動に対応。', ref: 'Material UI Transfer List, Ant Design Transfer', tags: ['form', 'transfer', 'assignment'], aliases: ['権限割り当て', 'メンバー選択', 'デュアルリスト', 'シャトル'] },
  { name: 'KanbanBoard', title: 'かんばんボード（列間のドラッグ＆ドロップ）', purpose: 'ステータス列の間でカードを D&D・Alt+矢印キーで動かし、WIP 上限と移動結果の読み上げに対応したボード。', ref: 'Trello / Jira のボード, dnd-kit Sortable', tags: ['display', 'kanban', 'dnd', 'board'], aliases: ['かんばん', 'タスクボード', 'ステータス管理', 'ドラッグアンドドロップ'] },
  { name: 'ChatThread', title: 'チャット画面（メッセージ一覧と入力欄）', purpose: 'AI チャット・問い合わせ用。末尾を見ているときだけ自動スクロール、IME 対応の Enter 送信、停止・再送ボタン。', ref: 'ChatGPT / Claude の会話画面, Vercel AI SDK useChat 例', tags: ['display', 'chat', 'ai', 'streaming'], aliases: ['チャット', 'AIチャット', 'メッセージ', 'ストリーミング表示', '問い合わせ'] },
  { name: 'InlineEdit', title: 'インライン編集（その場で編集して保存）', purpose: '表示中のテキストをクリックして編集し、Enter で保存・Esc で取り消し。非同期保存の失敗と入力検証に対応。', ref: 'Atlassian Inline edit, Notion のタイトル編集', tags: ['form', 'inline-edit', 'editable'], aliases: ['その場編集', 'クリックで編集', '名前変更', 'インプレース編集'] },
  { name: 'CurrencyInput', title: '金額入力（3 桁区切り・全角対応）', purpose: '入力中に 3 桁区切りを付けてもカーソルがずれず、全角数字・「¥1,234円」の貼り付けを数値にする金額入力。', ref: 'react-number-format NumericFormat, Stripe Dashboard の金額入力', tags: ['form', 'currency', 'number'], aliases: ['金額', '通貨入力', '桁区切り', '価格入力'] },
  { name: 'SignaturePad', title: '手書きサイン（署名パッド）', purpose: 'マウス・タッチ・ペンで署名を書き、取り消し・クリア・PNG 出力ができる高 DPI 対応の署名欄。', ref: 'signature_pad (szimek)', tags: ['form', 'signature', 'canvas'], aliases: ['署名', 'サイン', '受領サイン', '手書き'] },
  { name: 'ImageCompare', title: '画像比較スライダー（ビフォーアフター）', purpose: '2 枚の画像を重ね、ドラッグ・キーボードで境目を動かして比べる。', ref: 'img-comparison-slider', tags: ['display', 'image', 'compare'], aliases: ['ビフォーアフター', '比較', '修正前後', '画像差分'] },
  { name: 'ContributionHeatmap', title: '日別ヒートマップ（活動カレンダー）', purpose: '日ごとの件数を週×曜日のマスの濃淡で表示し、外れ値に強いしきい値と要約文を備えたカレンダーヒートマップ。', ref: 'GitHub Contribution graph, cal-heatmap', tags: ['display', 'chart', 'heatmap', 'calendar'], aliases: ['ヒートマップ', '草', '活動量', '日別件数', '出勤カレンダー'] },
  { name: 'Countdown', title: 'カウントダウン（締め切りまでの残り時間）', purpose: '目標時刻までの残りを日・時・分・秒で表示し、時計のずれ補正と完了時の通知を備える。', ref: 'キャンペーン LP のカウントダウン', tags: ['display', 'timer', 'countdown'], aliases: ['残り時間', '締め切り', 'タイマー', 'セール終了'] },
  { name: 'BackToTop', title: 'ページ先頭へ戻るボタン', purpose: '一定量スクロールしたら表示し、動きを減らす設定とフォーカス移動に対応した「先頭へ戻る」ボタン。', ref: 'Material UI Back to top, Vuetify v-fab + v-scroll', tags: ['action', 'scroll', 'navigation'], aliases: ['トップへ戻る', 'ページトップ', 'スクロールトップ'] },
  { name: 'NotificationCenter', title: '通知センター（ベルと未読バッジ）', purpose: '未読数バッジ付きのベルと、すべて / 未読のタブ・相対時刻・すべて既読に対応した通知パネル。', ref: 'GitHub / Slack の通知, Material UI Badge + Popover', tags: ['overlay', 'notification', 'badge'], aliases: ['通知', 'お知らせ一覧', '未読', 'ベル'] },
  { name: 'useIdleTimeout', title: 'useIdleTimeout（無操作の自動ログアウト）', purpose: '無操作の時間を数えて警告してから自動ログアウトする。警告中は操作で延長せず、ほかのタブの操作も共有する。', ref: 'react-idle-timer', tags: ['hook', 'session', 'security', 'timeout'], aliases: ['セッションタイムアウト', '自動ログアウト', '無操作', 'アイドル検知'], ext: 'ts', category: 'Hooks' },
  { name: 'useUndoRedo', title: 'useUndoRedo（元に戻す / やり直す）', purpose: '状態の履歴を持ち、上限・連続入力のまとめ・Ctrl+Z / Ctrl+Shift+Z に対応した取り消しフック。', ref: 'use-undo, Redux undo 履歴パターン', tags: ['hook', 'state', 'history', 'undo'], aliases: ['元に戻す', 'やり直し', '履歴', 'アンドゥ'], ext: 'ts', category: 'Hooks' },
  { name: 'useUrlState', title: 'useUrlState（絞り込み条件を URL に保存）', purpose: '一覧の検索条件・ページ番号を URL のクエリと型付きで同期し、リロード・共有・戻るで同じ画面に戻れるようにする。', ref: 'nuqs, Next.js useSearchParams', tags: ['hook', 'url', 'query', 'filter'], aliases: ['クエリパラメータ', '検索条件の保存', 'URL同期', '共有リンク'], ext: 'ts', category: 'Hooks' },
  { name: 'useOnlineStatus', title: 'useOnlineStatus（オフライン検知）', purpose: 'オンライン / オフラインを検知し、実際に届くかの確認と復帰直後の表示に対応したフック。', ref: 'react-use useNetworkState', tags: ['hook', 'network', 'offline'], aliases: ['オフライン', '通信状態', '接続確認', 'ネットワーク'], ext: 'ts', category: 'Hooks' },
  // 2026-11-25 追加: 主要 UI ライブラリ（MUI・shadcn/ui・Ant Design・Mantine・Chakra UI・Vuetify）にあって未収録だった部品
  { name: 'Menubar', title: 'メニューバー（ファイル / 編集 / 表示）', purpose: '←→ でメニュー間を移動でき、チェック項目・ショートカット表示に対応したアプリ上部のメニューバー。', ref: 'shadcn/ui Menubar, WAI-ARIA APG Menubar', tags: ['navigation', 'menubar', 'menu'], aliases: ['メニューバー', 'アプリメニュー', 'menubar'] },
  { name: 'NavigationMenu', title: 'メガメニュー（ナビゲーションメニュー）', purpose: 'ホバー遅延・キーボード操作に対応した、リンク集のパネルを開くサイト上部のナビゲーション。', ref: 'shadcn/ui NavigationMenu, Ant Design Menu(horizontal)', tags: ['navigation', 'megamenu', 'header'], aliases: ['メガメニュー', 'グローバルナビ', 'ヘッダーメニュー'] },
  { name: 'Toolbar', title: 'ツールバー（roving tabindex）', purpose: '書式ボタンなどを並べ、Tab は 1 回・中は矢印キーで移動するツールバー。押しボタン（aria-pressed）と区切り線付き。', ref: 'Vuetify v-toolbar, Radix Toolbar, WAI-ARIA APG Toolbar', tags: ['navigation', 'toolbar', 'a11y'], aliases: ['ツールバー', '書式ボタン', 'エディターツールバー'] },
  { name: 'TableOfContents', title: '目次（スクロール連動・スクロールスパイ）', purpose: '見出しへのリンク一覧と、スクロール位置に連動した現在地の強調表示。useScrollSpy 付き。', ref: 'Ant Design Anchor, Mantine TableOfContents', tags: ['navigation', 'toc', 'scrollspy'], aliases: ['目次', 'アンカー', 'スクロールスパイ', 'ページ内リンク'] },
  { name: 'SlideGroup', title: '横スクロールグループ（左右ボタン付き）', purpose: 'はみ出したチップ・タブ・カードを左右ボタンでスクロールし、端では矢印を無効にする横並びグループ。', ref: 'Vuetify v-slide-group, Material UI Tabs(scrollable)', tags: ['navigation', 'scroll', 'chips'], aliases: ['横スクロール', 'スライドグループ', 'カテゴリタブ'] },
  { name: 'SpeedDial', title: 'スピードダイヤル（展開する FAB）', purpose: '押すと関連アクションが縦・横に展開するフローティングボタン。キーボード・Esc に対応。', ref: 'Material UI SpeedDial, Vuetify v-speed-dial, Ant Design FloatButton.Group', tags: ['action', 'fab', 'speed-dial'], aliases: ['スピードダイヤル', 'FAB メニュー', 'フローティングメニュー'] },
  { name: 'SplitButton', title: '分割ボタン・ボタングループ', purpose: '主操作 + ▾ で別の操作を選ぶ分割ボタン（最後に選んだ操作を覚える）と、ボタンを連結するグループ。', ref: 'Material UI SplitButton・ButtonGroup, Ant Design Dropdown.Button, shadcn/ui ButtonGroup', tags: ['action', 'button', 'split-button'], aliases: ['分割ボタン', 'スプリットボタン', 'ボタングループ'] },
  { name: 'ToggleGroup', title: 'トグルボタン・トグルグループ', purpose: 'aria-pressed の押しボタンと、単一選択（解除可）・複数選択のトグルボタン群。', ref: 'shadcn/ui Toggle・ToggleGroup, Material UI ToggleButtonGroup', tags: ['form', 'toggle', 'button'], aliases: ['トグルボタン', '曜日選択', '押しボタン'] },
  { name: 'FormField', title: 'フォーム項目（ラベル・説明・エラーの関連付け）', purpose: '任意の入力部品にラベル・説明・エラー・必須表示を aria で正しく結び付ける FormField と、グループ用の Fieldset。', ref: 'shadcn/ui Field・Form, Ant Design Form.Item, Chakra UI Field・Fieldset', tags: ['form', 'field', 'a11y'], aliases: ['フォーム項目', 'ラベル', 'エラーメッセージ', 'fieldset'] },
  { name: 'InputGroup', title: '入力グループ（前後の単位・アイコン・ボタン）', purpose: '入力欄の前後に「¥」「円」「https://」などの単位やアイコン・ボタンを付ける入力欄。', ref: 'shadcn/ui InputGroup, Ant Design Input(addon), Chakra UI InputGroup', tags: ['form', 'input', 'addon'], aliases: ['入力グループ', '単位付き入力', 'アドオン', 'プレフィックス'] },
  { name: 'Cascader', title: 'カスケード選択（都道府県 → 市区町村）', purpose: '階層の選択肢を列ごとにたどって選び、経路の横断検索もできるカスケード選択。', ref: 'Ant Design Cascader, Element Plus Cascader', tags: ['form', 'cascader', 'hierarchy'], aliases: ['カスケード', '階層選択', '住所選択', 'カテゴリ選択'] },
  { name: 'TreeSelect', title: 'ツリー選択（チェック付きドロップダウン）', purpose: '階層をツリーで開き、親子が連動するチェック（一部選択あり）で複数選ぶドロップダウン。検索で絞り込み。', ref: 'Ant Design TreeSelect, Material UI RichTreeView(checkboxSelection)', tags: ['form', 'tree', 'select'], aliases: ['ツリーセレクト', '部署選択', '階層チェック'] },
  { name: 'Mentions', title: 'メンション入力（@ で候補）', purpose: '「@」で人、「#」でタグの候補を出して差し込める複数行入力。IME 変換中の Enter に対応。', ref: 'Ant Design Mentions, Tiptap Mention', tags: ['form', 'mention', 'textarea'], aliases: ['メンション', '@入力', 'コメント入力'] },
  { name: 'MonthPicker', title: '年月ピッカー・年ピッカー', purpose: '年月（YYYY-MM）または年（YYYY）を範囲制限付きで選ぶピッカー。', ref: 'Ant Design DatePicker(picker=month/year), Material UI DatePicker(views)', tags: ['form', 'date', 'month'], aliases: ['年月選択', '月選択', '年度選択', 'マンスピッカー'] },
  { name: 'Tooltip', title: 'ツールチップ（要素を包む）', purpose: '子要素にホバー・フォーカスしたときに説明を出す。遅延・フリップ・Esc・ツールチップ上のホバー維持に対応。', ref: 'shadcn/ui Tooltip, Material UI Tooltip, WAI-ARIA APG Tooltip', tags: ['overlay', 'tooltip'], aliases: ['ツールチップ', '吹き出し', 'ヒント'], portal: true },
  { name: 'Popconfirm', title: 'ポップ確認（その場で確認するポップアップ）', purpose: 'ボタンのすぐ横で「削除しますか？」を確かめる小さな確認。非同期の実行中表示とエラー表示付き。', ref: 'Ant Design Popconfirm', tags: ['overlay', 'confirm', 'popover'], aliases: ['ポップ確認', '削除確認', 'インライン確認'] },
  { name: 'BottomSheet', title: 'ボトムシート（下へドラッグで閉じる）', purpose: '画面下からせり上がり、つまみを下へドラッグ・フリックして閉じられるモバイル向けシート。', ref: 'shadcn/ui Drawer(Vaul), Material UI SwipeableDrawer', tags: ['overlay', 'sheet', 'mobile'], aliases: ['ボトムシート', 'ハーフモーダル', 'アクションシート'], portal: true },
  { name: 'LoadingOverlay', title: '読み込みオーバーレイ', purpose: '領域や画面全体を覆って処理中を示し、操作を止める。表示の遅延と最低表示時間でチラつきを防ぐ。', ref: 'Mantine LoadingOverlay, Material UI Backdrop, Ant Design Spin', tags: ['feedback', 'loading', 'overlay'], aliases: ['ローディング', 'バックドロップ', '処理中', 'スピン'] },
  { name: 'Tour', title: '操作ガイド（ツアー）', purpose: '画面の要素を順に照らして説明する初回案内。対象へのスクロール・位置追従・キーボード操作に対応。', ref: 'Ant Design Tour, Chakra UI Tour, Shepherd.js', tags: ['overlay', 'tour', 'onboarding'], aliases: ['ツアー', 'オンボーディング', '使い方ガイド', 'コーチマーク'], portal: true },
  { name: 'Result', title: '結果画面（完了・エラー・404）', purpose: '処理結果やエラーページを「アイコン + 見出し + 説明 + 次の操作」で示す。403 / 404 / 500 の定番文言付き。', ref: 'Ant Design Result', tags: ['feedback', 'result', 'error-page'], aliases: ['完了画面', 'エラーページ', '404', 'サンクスページ'] },
  { name: 'ActionBar', title: '一括操作バー（選択時に出るツールバー）', purpose: '一覧で行を選んだときに画面下へ出る「n 件選択中」の一括操作バー。件数の読み上げ・Esc で解除。', ref: 'Chakra UI ActionBar, Material UI DataGrid の一括操作', tags: ['action', 'bulk', 'toolbar'], aliases: ['一括操作', 'バルクアクション', '選択バー'] },
  { name: 'DescriptionList', title: '項目一覧（詳細表示）', purpose: '「項目名: 値」を dl で並べる詳細表示。列数・横断・枠線・空値表示・値のコピーに対応。', ref: 'Ant Design Descriptions, Chakra UI DataList', tags: ['display', 'descriptions', 'detail'], aliases: ['詳細表示', 'ディスクリプション', '定義リスト', 'key-value'] },
  { name: 'List', title: 'リスト（アイコン・説明・操作付き）', purpose: 'アイコン・2 行目の説明・右端の操作・見出し区切り・選択状態・スケルトンを持つ汎用リスト。', ref: 'Material UI List, Vuetify v-list, Ant Design List', tags: ['display', 'list'], aliases: ['リスト', '一覧', 'メンバー一覧', '設定リスト'] },
  { name: 'Masonry', title: 'メイソンリーレイアウト', purpose: '高さの違うカード・画像を一番低い列へ順に積み、隙間なく並べるレイアウト。列数は幅から自動計算。', ref: 'Material UI Masonry・ImageList(masonry)', tags: ['layout', 'masonry', 'gallery'], aliases: ['メイソンリー', 'ピンボード', 'ギャラリー'] },
  { name: 'Image', title: '画像（読み込み中・代替画像・縦横比固定）', purpose: '読み込み中のプレースホルダー・失敗時の代替画像・遅延読み込み・縦横比固定を備えた画像。', ref: 'Ant Design Image, Mantine Image, Vuetify v-img', tags: ['display', 'image'], aliases: ['画像', 'フォールバック画像', '遅延読み込み'] },
  { name: 'AspectRatio', title: '縦横比の枠', purpose: '動画・地図・iframe を 16:9 などの決まった縦横比の枠に収める。', ref: 'shadcn/ui AspectRatio, Vuetify v-responsive', tags: ['layout', 'aspect-ratio'], aliases: ['アスペクト比', '縦横比', '16:9'] },
  { name: 'ScrollArea', title: 'スクロール領域（細いバーと続きの影）', purpose: 'ネイティブのスクロールのまま細いスクロールバーと「続きがある」影を付けたスクロール領域。', ref: 'shadcn/ui ScrollArea, Mantine ScrollArea', tags: ['layout', 'scroll'], aliases: ['スクロールエリア', 'スクロールバー'] },
  { name: 'CodeBlock', title: 'コードブロック（行番号・強調・コピー）', purpose: 'ファイル名・行番号・行の強調・コピー・長いコードの折りたたみを持つコード表示。', ref: 'Mantine CodeHighlight, Chakra UI CodeBlock', tags: ['display', 'code'], aliases: ['コード表示', 'シンタックス', 'コードスニペット'] },
  { name: 'ReadMore', title: '続きを読む（文章の折りたたみ）', purpose: '長い文章を行数・高さで切り、溢れているときだけ「続きを読む」で展開する。', ref: 'Mantine Spoiler, Ant Design Typography(ellipsis)', tags: ['display', 'text', 'collapse'], aliases: ['続きを読む', 'もっと見る', 'スポイラー', '省略'] },
  { name: 'Marquee', title: 'マーキー（流れるロゴ・お知らせ）', purpose: 'ロゴやお知らせを途切れなく流し続ける表示。ホバーで停止・停止ボタン・動きを減らす設定に対応。', ref: 'Chakra UI Marquee, Mantine Marquee', tags: ['display', 'marquee', 'animation'], aliases: ['マーキー', 'ティッカー', '流れる文字', 'ロゴ一覧'] },
  { name: 'Watermark', title: '透かし（社外秘・閲覧者名）', purpose: '画面・領域に「社外秘」や閲覧者名・日時を斜めに敷き詰める透かし。SVG で描くので SSR でも出る。', ref: 'Ant Design Watermark', tags: ['display', 'watermark', 'security'], aliases: ['透かし', 'ウォーターマーク', '社外秘'] },
  { name: 'QRCode', title: 'QR コード表示（React 部品）', purpose: '文字列から QR コードを SVG で描く。ロゴ重ね・期限切れ表示・SVG 保存に対応（符号化は同梱の qrEncode.ts）。', ref: 'Ant Design QRCode, Chakra UI QrCode', tags: ['display', 'qrcode'], aliases: ['QRコード', 'QR', '二次元コード'], extra: ['qrEncode.ts'] },
  { name: 'Chart', title: 'グラフ（棒・折れ線・ドーナツ）', purpose: 'ホバー・キーボードで値を表示し、凡例で系列を切り替えられる棒・折れ線・ドーナツグラフ。読み上げ用の表付き。', ref: 'shadcn/ui Chart, Material UI X Charts, Recharts', tags: ['display', 'chart', 'graph'], aliases: ['グラフ', 'チャート', '棒グラフ', '折れ線グラフ', '円グラフ'] },
  { name: 'EventCalendar', title: '予定カレンダー（月表示）', purpose: '予定を月のマス目に並べるスケジュールカレンダー。複数日の予定・「+n 件」・祝日・キーボード移動に対応。', ref: 'Vuetify v-calendar, FullCalendar dayGridMonth, Ant Design Calendar', tags: ['display', 'calendar', 'schedule'], aliases: ['スケジュール', '予定表', 'イベントカレンダー', '月間カレンダー'] },
  { name: 'Stack', title: 'レイアウト基本部品（Stack・Group・SimpleGrid・Container・Center）', purpose: '余白と並びをそろえる縦・横・グリッド・最大幅・中央寄せのレイアウト部品。', ref: 'Chakra UI Stack・SimpleGrid・Container, Mantine Stack・Group', tags: ['layout', 'stack', 'grid'], aliases: ['スタック', 'グリッド', 'コンテナ', 'レイアウト'] },
  { name: 'Typography', title: '文字組み（見出し・本文・引用・リンク）', purpose: '見出し（見た目と階層を分離）・本文・引用・インラインコード・マーカー・外部リンクの文字組み。', ref: 'Material UI Typography, Ant Design Typography, Mantine Title・Text', tags: ['display', 'typography', 'text'], aliases: ['タイポグラフィ', '見出し', '本文', '引用'] },
  { name: 'ThemeToggle', title: 'テーマ切り替え（ライト・ダーク・端末の設定）', purpose: 'ライト・ダーク・端末の設定の 3 択でテーマを切り替え、保存・別タブ同期・初回のちらつき防止に対応。', ref: 'shadcn/ui Mode Toggle(next-themes), Mantine useMantineColorScheme', tags: ['settings', 'theme', 'dark-mode'], aliases: ['ダークモード', 'テーマ切り替え', 'カラースキーム'] },
  { name: 'PullToRefresh', title: '引っ張って更新', purpose: '一覧の先頭で下へ引っ張って離すと再読み込みする。タッチ専用・横スワイプと区別・キーボード代替付き。', ref: 'Vuetify v-pull-to-refresh, Ant Design Mobile PullToRefresh', tags: ['action', 'mobile', 'refresh'], aliases: ['プルトゥリフレッシュ', '引っ張って更新', '再読み込み'] },
  { name: 'Affix', title: 'スクロールで貼り付く要素（Affix）', purpose: 'スクロールして所定の位置に来たら画面に貼り付く要素。sticky が効かない場所でも使え、ずれを防ぐ。', ref: 'Ant Design Affix, Mantine Affix', tags: ['layout', 'affix', 'sticky'], aliases: ['固定表示', 'スティッキー', '追従'] },
  { name: 'useIntersectionObserver', title: 'useIntersectionObserver（画面に入ったか）', purpose: '要素が画面に入ったか・どれだけ見えているかを返すフック。一度だけの検知にも対応。', ref: 'Mantine useIntersection, usehooks-ts useIntersectionObserver', tags: ['hook', 'intersection', 'lazy'], aliases: ['交差監視', '遅延読み込み', '表示検知'], ext: 'ts', category: 'Hooks' },
  { name: 'useElementSize', title: 'useElementSize（要素の大きさ）', purpose: '要素の幅・高さを ResizeObserver で追い続けるフック（コンテナ幅で表示を切り替える）。', ref: 'Mantine useElementSize, usehooks-ts useResizeObserver', tags: ['hook', 'resize', 'size'], aliases: ['要素サイズ', 'ResizeObserver', 'コンテナクエリ'], ext: 'ts', category: 'Hooks' },
  { name: 'useThrottle', title: 'useThrottle / useThrottledCallback（間引き）', purpose: '値の更新・関数の呼び出しを一定間隔に 1 回へ間引くフック（先頭と末尾を必ず実行）。', ref: 'Mantine useThrottledValue・useThrottledCallback, lodash throttle', tags: ['hook', 'throttle', 'performance'], aliases: ['スロットル', '間引き', 'throttle'], ext: 'ts', category: 'Hooks' },
  { name: 'useDocumentVisibility', title: 'useDocumentVisibility（タブの表示・非表示）', purpose: 'タブが表示中かを返し、一定時間以上裏にいてから戻ったときに再取得などを実行するフック。', ref: 'Mantine useDocumentVisibility, TanStack Query refetchOnWindowFocus', tags: ['hook', 'visibility', 'tab'], aliases: ['タブ切り替え', 'ページ表示状態', 'visibilitychange'], ext: 'ts', category: 'Hooks' },
  { name: 'useFullscreen', title: 'useFullscreen（全画面表示）', purpose: '要素を全画面表示にし、Esc での解除やアンマウントにも追従するフック（Safari の接頭辞版対応）。', ref: 'Mantine useFullscreen, react-use useFullscreen', tags: ['hook', 'fullscreen'], aliases: ['全画面', 'フルスクリーン'], ext: 'ts', category: 'Hooks' },
  // 2026-11-28 追加: ナレッジグラフ（Graph RAG・関係の可視化）向けの表示部品
  { name: 'KnowledgeGraph', title: 'ナレッジグラフ表示（力学モデルの自動配置・拡大縮小・全体表示）', purpose: 'ノードと関係を力学モデルで自動配置して SVG で描く。種類ごとの色と形、ドラッグ・ホイールでの移動と拡大縮小、全体表示、ホバー・選択時の隣接ノードの強調、経路の強調、関係名の表示、キーボード操作に対応（配置計算は同梱の graphLayout.ts）。', ref: 'Neo4j Bloom, Sigma.js, Cytoscape.js, react-force-graph, d3-force', tags: ['display', 'graph', 'knowledge-graph', 'network'], aliases: ['ナレッジグラフ', '知識グラフ', 'ネットワーク図', '関係図', 'ノードとエッジ', '力学モデル', 'フォースレイアウト', 'force-directed', 'Graph RAG', 'グラフの可視化', 'カメラの全体表示', 'Neo4j'], extra: ['graphLayout.ts'] },
  { name: 'GraphLegend', title: 'グラフの凡例・種類フィルター', purpose: 'ノードの種類ごとの色・形・件数を並べ、押すと表示・非表示を切り替える凡例。「これだけ」「すべて表示」付き。', ref: 'Neo4j Bloom の凡例, Kibana Graph, Material UI Chip', tags: ['display', 'graph', 'knowledge-graph', 'filter', 'legend'], aliases: ['凡例', 'レジェンド', '種類で絞り込み', 'ノードの種類', 'フィルターチップ', 'ナレッジグラフ'] },
  { name: 'NodeDetailPanel', title: 'グラフのノード詳細パネル（属性・関係・出典）', purpose: '選んだノードの種類・説明・属性と、関係名と向きでまとめた関係先、出典の文書を表示する。関係先を押すとそのノードへ移る。', ref: 'Neo4j Bloom のノード詳細, Obsidian のバックリンク, Wikidata', tags: ['display', 'graph', 'knowledge-graph', 'detail'], aliases: ['ノード詳細', '詳細パネル', 'インスペクター', 'バックリンク', '関係一覧', '出典', '根拠文書', 'ナレッジグラフ'] },
  { name: 'GraphSearch', title: 'グラフのノード検索（名前・別名・表記ゆれ対応）', purpose: 'ノードを名前・別名で探して選ぶ検索ボックス。全角半角・大文字小文字・ひらがなカタカナの違いを無視し、一致部分を強調する。', ref: 'Neo4j Bloom の検索, Obsidian のクイックスイッチャー, WAI-ARIA Combobox', tags: ['input', 'search', 'graph', 'knowledge-graph'], aliases: ['ノード検索', 'グラフ検索', '検索してフォーカス', '別名検索', '表記ゆれ', 'オートコンプリート', 'ナレッジグラフ'] },
  { name: 'KnowledgeGraphExplorer', title: 'ナレッジグラフの閲覧画面（検索・絞り込み・詳細・経路）', purpose: '検索・種類の絞り込み・グラフ・ノードの詳細・2 ノード間の最短経路をまとめた閲覧画面。KnowledgeGraph・GraphLegend・NodeDetailPanel・GraphSearch を同梱。', ref: 'Neo4j Bloom, Kibana Graph, Obsidian Graph view', tags: ['screen', 'graph', 'knowledge-graph', 'network'], aliases: ['ナレッジグラフ画面', 'グラフエクスプローラー', '関係の可視化', '最短経路', 'パス検索', 'Graph RAG', 'ナレッジグラフ'], extra: ['KnowledgeGraph', 'graphLayout.ts', 'GraphLegend', 'NodeDetailPanel', 'GraphSearch'] },
  { name: 'Message', title: 'チャットの発言行（アバター・左右寄せ・見出し・フッター）', purpose: '会話の 1 行をアバター・名前と時刻・本文・既読や操作のフッターで組み立てる。自分の発言は右寄せ、同じ人の連続した発言はアバターをまとめる。', ref: 'shadcn/ui Message', tags: ['chat', 'message', 'conversation'], aliases: ['メッセージ', '発言', 'チャットの行', '会話', 'アバター付きメッセージ', 'AI チャット'] },
  { name: 'Bubble', title: 'チャットの吹き出し（リアクション付き）', purpose: '7 種類の見た目と左右寄せに対応した吹き出し。リンク・ボタン（候補の提示）にでき、押せるリアクションを付けられる。', ref: 'shadcn/ui Bubble', tags: ['chat', 'bubble', 'reaction'], aliases: ['吹き出し', 'バブル', 'チャットバブル', 'リアクション', '絵文字リアクション', 'メッセージの見た目'] },
  { name: 'Attachment', title: '添付ファイルのカード（送信中・失敗の表示）', purpose: '添付ファイル・画像をサムネイル・名前・サイズ・状態（送信中・処理中・失敗・完了）・削除などの操作付きで表示する。横スクロールの一覧にもできる。', ref: 'shadcn/ui Attachment', tags: ['chat', 'attachment', 'file', 'upload'], aliases: ['添付', '添付ファイル', 'ファイルカード', 'アップロード中', '送信中', 'ファイルのプレビュー', 'サムネイル'] },
  { name: 'Marker', title: '会話の状態表示・日付の区切り（Marker）', purpose: '会話の中に「回答を作成中」「検索しました」などの状態や、日付の区切り線を入れる。処理中の文言は role="status" で読み上げる。', ref: 'shadcn/ui Marker', tags: ['chat', 'status', 'separator'], aliases: ['マーカー', '状態表示', 'システムメッセージ', '日付の区切り', '区切り線', '入力中', 'ストリーミング中'] },
  { name: 'MessageScroller', title: 'チャットのスクロール領域（質問を上端にそろえる・追従・履歴の読み込み）', purpose: '新しい質問を上端にそろえ、末尾を見ているときだけストリーミングの回答に追従し、上へ戻ったら止める。先頭に履歴を足しても位置がずれず、指定の発言へ移動できる。', ref: 'shadcn/ui Message Scroller, ChatGPT の会話画面', tags: ['chat', 'scroll', 'stream'], aliases: ['メッセージスクローラー', 'チャットのスクロール', '自動スクロール', '最新へ', '下に追従', '履歴の読み込み', 'スクロール位置の維持', 'ストリーミング'] },
  { name: 'Trace', title: 'AI の作業経過（考え・ツール実行・参照元の一覧）', purpose: 'AI エージェントの手順（考えた内容・ツールの呼び出し・参照元・計画）を状態（実行中・エラー・待機中・完了）付きの行で並べ、詳細を折りたためる。', ref: 'shadcn/ui Trace', tags: ['chat', 'ai', 'agent', 'trace'], aliases: ['トレース', '作業の経過', '思考の過程', 'ツール呼び出し', 'エージェントのステップ', '実行ログ', 'reasoning', 'tool call'] },
  { name: 'Select', title: '選択リスト（ボタンから開くリストボックス）', purpose: 'ネイティブの select では作れない見た目・グループ見出し・説明付きの選択肢を持つ選択リスト。矢印キー・Home / End・文字での先頭一致・Esc に対応し、name でフォーム送信にも値が届く。', ref: 'shadcn/ui Select, WAI-ARIA APG Select-Only Combobox', tags: ['form', 'select', 'listbox'], aliases: ['セレクト', 'セレクトボックス', 'プルダウン', 'ドロップダウン選択', 'リストボックス', '選択肢', 'combobox'] },
  { name: 'Label', title: 'ラベル（必須表示・無効表示付き）', purpose: '入力欄に htmlFor で結び付けるラベル。必須の「*」は読み上げでは「必須」と伝え、無効な項目は薄く表示する。', ref: 'shadcn/ui Label', tags: ['form', 'label'], aliases: ['ラベル', '項目名', '必須マーク', 'label'] },
  { name: 'Item', title: '汎用の行（メディア・タイトル・説明・操作）', purpose: 'アイコンや画像・タイトル・説明・右端の操作を 1 行に並べる。設定項目・メンバー・ファイルの一覧に使い、行全体をリンクにもできる。', ref: 'shadcn/ui Item', tags: ['layout', 'item', 'list'], aliases: ['アイテム', '行', '設定項目', 'リストの行', 'メンバー一覧', 'ファイル一覧'] },
  { name: 'Direction', title: '文字の向き（ltr / rtl）の Provider', purpose: 'アプリ全体に文字の向き（左から右 / 右から左）を伝え、矢印キーの左右を向きに合わせて読み替える。必要なら <html dir> も合わせる。', ref: 'shadcn/ui Direction', tags: ['i18n', 'rtl', 'direction'], aliases: ['文字の向き', 'RTL', '右から左', 'アラビア語', 'ヘブライ語', 'dir', 'DirectionProvider', '多言語'] },
  { name: 'Questionnaire', title: 'アンケート・問診フォーム（1 問ずつ進む）', purpose: '単一選択・複数選択・自由記述の設問を 1 問ずつ進めるアンケート。必須・スキップ・条件付きの設問・独自の検査・キー 1 つでの回答・進み具合の表示に対応する。', ref: 'shadcn/ui Questionnaire, Typeform', tags: ['form', 'survey', 'questionnaire', 'wizard'], aliases: ['アンケート', '問診', 'ヒアリングシート', '質問フォーム', '1問ずつ', '診断', '条件分岐', 'survey'] },
];

const dir = join(projectRoot, 'scripts/catalog/ui-library');
const store = new CatalogStore();
const existing = await store.list();
const bySource = new Map(existing.map((s) => [String(s.source?.path ?? ''), s]));
let updated = 0;
const now = new Date().toISOString();
let added = 0;
for (const s of SPECS) {
  const ext = s.ext ?? 'tsx';
  const rel = `scripts/catalog/ui-library/${s.name}.${ext}`;
  const prev = bySource.get(rel);
  const read = async (f: string) => (await readFile(join(dir, f), 'utf8')).replace(/\r\n/g, '\n');
  const code = await read(`${s.name}.${ext}`);
  const exampleCode = await read(`${s.name}.example.tsx`);
  const impl = { name: `${s.name}.${ext}`, language: ext === 'ts' ? 'typescript' : 'tsx', code, role: 'implementation' as const };
  // 拡張子付き（qrEncode.ts など）はそのまま、拡張子なしは .tsx として読む
  const extras = await Promise.all((s.extra ?? []).map(async (n) => { const file = /\.tsx?$/.test(n) ? n : `${n}.tsx`; return { name: file, language: file.endsWith('.tsx') ? 'tsx' : 'typescript', code: await read(file), role: 'implementation' as const }; }));
  const example = { name: 'Example.tsx', language: 'tsx', code: exampleCode, role: 'example' as const };
  const analyzed = analyzeFiles([impl, ...extras]);
  const deps = [
    { name: 'react', range: null, kind: 'peer' as const, notes: 'React 18 以上。確認済みの組み合わせは検証記録を参照。' },
    ...(s.portal ? [{ name: 'react-dom', range: null, kind: 'peer' as const, notes: 'createPortal を使用。' }] : []),
    ...(s.category === 'Hooks' ? [] : [{ name: 'tailwindcss', range: null, kind: 'style' as const, notes: '標準ユーティリティのみ使用。テーマ拡張は不要。' }]),
  ];
  const snippet = normalizeSnippet({
    schemaVersion: 2, id: prev?.id ?? randomUUID(), title: s.title,
    description: [s.purpose, (s.category === 'Hooks' ? '前提・注意: React 18以上が必要。ブラウザ環境（window / document）で動作する。' : '前提・注意: React 18以上・Tailwind CSS 3以上が必要。利用先のTailwindのcontentまたはsourceにコピー先ファイルを含める。'), `設計参考: ${s.ref}（実装は独自。外部 UI ライブラリには依存しない）。`, '出典: 本リポジトリで作成（scripts/catalog/ui-library）。'].join('\n'),
    technologies: ['React', 'TypeScript'], category: s.category ?? 'Components', tags: [...(s.category === 'Hooks' ? ['react'] : ['ui', 'tailwind']), ...s.tags],
    files: [impl, ...extras, example], favorite: prev?.favorite ?? false, createdAt: prev?.createdAt ?? now, updatedAt: now, revision: prev ? prev.revision + 1 : 1,
    reuse: {
      status: 'ready', purpose: s.purpose, useCases: [`${s.title}が必要な画面を実装するとき。`, s.purpose],
      notFor: ['サーバー処理だけで完結させる用途', '外部 UI ライブラリ（MUI・Vuetify 等）の完全な代替'],
      aliases: [s.name, 'ui', 'tailwind', 'UI', '部品', ...s.aliases, ...s.tags],
      runtime: 'browser', ssr: 'client-only', dependencies: deps,
      requirements: [...(s.category === 'Hooks' ? [] : ['Tailwind CSSを設定し、コピー先をcontent/source走査対象に含める。']), 'DOMが使えるクライアント側で実行する。Next.jsではクライアント境界（"use client"）内に配置する。'],
      exports: analyzed.exports, exampleFiles: ['Example.tsx'],
      steps: ['対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。', `実装ファイル ${[impl, ...extras].map((f) => f.name).join('、')} を同じフォルダへ配置し、importパスを調整する。`, 'Example.tsxを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。'],
      adaptations: ['配置先・importパス・名前を対象アプリの規約に合わせる。', '色（blue / slate 等）・角丸・余白を既存のデザイントークンへ置き換える。'],
      invariants: ['キーボード操作と ARIA 属性を維持する。', 'イベント・タイマー・購読は破棄時に解放する。'],
      limitations: ['目視・キーボード操作の確認は利用先で行う。', '日本語UI文言を含む。多言語化は利用先で対応する。'],
      checks: ['対象アプリの型チェック・ビルドを実行する。', '表示・クリック・キーボード操作・狭い画面（320px）を確認する。', 'アンマウント後にイベント・タイマーが残らないことを確認する。'],
    },
    source: { path: rel, commit: null, sha256: createHash('sha256').update(code).digest('hex'), modified: false },
    provenance: [{ file: `${s.name}.${ext}`, path: rel, commit: null, note: `本リポジトリで作成。設計参考: ${s.ref}` }],
  });
  if (sameAuthored(prev, snippet)) continue;
  await store.write(keepVerification(prev, snippet));
  if (prev) updated++;
  else added++;
}
console.log(`updated ${updated}, registered ${added} UI components`);
