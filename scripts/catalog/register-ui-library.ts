/**
 * Register the authored UI library (scripts/catalog/ui-library/*.tsx) as snippets.
 * Each component Foo.tsx is paired with Foo.example.tsx (registered as Example.tsx).
 * Idempotent by source.path. Usage: tsx scripts/catalog/register-ui-library.ts
 */
import { createHash, randomUUID } from "node:crypto";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { CatalogStore, projectRoot } from "../../backend/src/catalog/store";
import { analyzeFiles } from "../../backend/src/catalog/analyze";
import { normalizeSnippet } from "../../shared/snippet";
import { keepVerification, sameAuthored } from "./authored";

type Spec = {
  name: string;
  title: string;
  purpose: string;
  ref: string;
  tags: string[];
  aliases: string[];
  portal?: boolean | string;
  note?: string;
  ext?: "ts" | "tsx";
  category?: string;
  extra?: string[];
};
const SPECS: Spec[] = [
  {
    name: "Checkbox",
    title: "チェックボックス",
    purpose: "ラベル・説明・不確定状態に対応したチェックボックス。",
    ref: "shadcn/ui Checkbox, Material UI Checkbox",
    tags: ["form", "checkbox"],
    aliases: ["チェック", "選択", "indeterminate"],
  },
  {
    name: "RadioGroup",
    title: "ラジオグループ",
    purpose: "縦・横配置と説明文に対応した排他選択のラジオグループ。",
    ref: "shadcn/ui RadioGroup, Vuetify v-radio-group",
    tags: ["form", "radio"],
    aliases: ["ラジオ", "単一選択"],
  },
  {
    name: "Switch",
    title: "トグルスイッチ",
    purpose: 'role="switch" の即時反映型トグルスイッチ。',
    ref: "shadcn/ui Switch, Material UI Switch",
    tags: ["form", "switch", "toggle"],
    aliases: ["スイッチ", "トグル", "オンオフ"],
  },
  {
    name: "Textarea",
    title: "自動リサイズ付きテキストエリア",
    purpose: "自動リサイズと文字数カウンターを備えた複数行入力。",
    ref: "Material UI TextField(multiline), Vuetify v-textarea",
    tags: ["form", "textarea"],
    aliases: ["複数行", "テキストエリア", "文字数"],
  },
  {
    name: "Slider",
    title: "レンジスライダー",
    purpose: "値表示とフォーマット指定に対応したレンジスライダー。",
    ref: "Material UI Slider, shadcn/ui Slider",
    tags: ["form", "slider", "range"],
    aliases: ["スライダー", "レンジ"],
  },
  {
    name: "NumberInput",
    title: "数値ステッパー入力",
    purpose: "＋／− ボタンと範囲丸めを備えた数値入力。",
    ref: "Material UI Input(number), Vuetify v-number-input",
    tags: ["form", "number"],
    aliases: ["数値", "ステッパー", "数量"],
  },
  {
    name: "OtpInput",
    title: "認証コード入力",
    purpose: "桁ごとの自動フォーカス移動と貼り付けに対応した OTP 入力。",
    ref: "shadcn/ui Input OTP, Vuetify v-otp-input",
    tags: ["form", "otp", "auth"],
    aliases: ["OTP", "認証コード", "ワンタイム"],
  },
  {
    name: "Combobox",
    title: "オートコンプリート選択",
    purpose: "入力で絞り込める ARIA combobox 準拠の選択コンポーネント。",
    ref: "shadcn/ui Combobox, Material UI Autocomplete, Vuetify v-autocomplete",
    tags: ["form", "combobox", "autocomplete"],
    aliases: [
      "React 検索 サジェスト オートコンプリート",
      "サジェスト 入力補完 debounce",
      "検索ボックス 候補",
      "コンボボックス",
      "オートコンプリート",
      "検索選択",
    ],
  },
  {
    name: "TagInput",
    title: "タグ入力",
    purpose:
      "Enter／カンマで確定し、貼り付け・重複排除・上限に対応したタグ入力。",
    ref: "Vuetify v-combobox(chips), Material UI Autocomplete(freeSolo)",
    tags: ["form", "tags", "chips"],
    aliases: ["タグ", "チップ入力"],
  },
  {
    name: "FileDropzone",
    title: "ファイルドロップゾーン",
    purpose:
      "ドラッグ＆ドロップ／クリック選択で、形式・サイズ・件数を検証するファイル入力。",
    ref: "Vuetify v-file-upload, Material UI 系ドロップゾーン",
    tags: ["form", "file", "upload"],
    aliases: ["ファイルアップロード", "ドラッグアンドドロップ"],
  },
  {
    name: "SegmentedControl",
    title: "セグメントコントロール",
    purpose: "排他選択のセグメントボタン（矢印キー移動対応）。",
    ref: "Material UI ToggleButtonGroup, Vuetify v-btn-toggle",
    tags: ["form", "toggle", "segmented"],
    aliases: ["セグメント", "トグルボタン", "ボタングループ"],
  },
  {
    name: "Rating",
    title: "星評価",
    purpose: "入力・読み取り専用・小数表示に対応した星評価。",
    ref: "Material UI Rating, Vuetify v-rating",
    tags: ["form", "rating"],
    aliases: ["レーティング", "星", "評価"],
  },
  {
    name: "Spinner",
    title: "スピナー",
    purpose: "サイズ・色・読み上げラベルを指定できる読み込みスピナー。",
    ref: "Material UI CircularProgress, shadcn/ui Spinner",
    tags: ["feedback", "loading", "spinner"],
    aliases: ["ローディング", "読み込み中"],
  },
  {
    name: "ProgressBar",
    title: "プログレスバー",
    purpose: "確定・不確定の直線プログレスと円形プログレス。",
    ref: "Material UI LinearProgress/CircularProgress, shadcn/ui Progress",
    tags: ["feedback", "progress"],
    aliases: ["進捗", "プログレス", "ゲージ"],
  },
  {
    name: "Toast",
    title: "トースト通知",
    purpose:
      "ToastProvider と useToast による一時通知（スタック・自動消去・アクション付き）。",
    ref: "Material UI Snackbar, shadcn/ui Sonner, Vuetify v-snackbar",
    tags: ["feedback", "toast", "snackbar"],
    aliases: [
      "React トースト 通知 キュー",
      "スナックバー 通知 スタック",
      "通知 自動で消える",
      "スナックバー",
      "通知",
      "トースト",
    ],
    portal: true,
  },
  {
    name: "Drawer",
    title: "ドロワー（サイドシート）",
    purpose: "四方向から開くフォーカストラップ付きサイドパネル。",
    ref: "shadcn/ui Sheet, Material UI Drawer, Vuetify v-navigation-drawer",
    tags: ["overlay", "drawer", "sheet"],
    aliases: ["サイドパネル", "シート", "スライドイン"],
    portal: true,
  },
  {
    name: "Popover",
    title: "ポップオーバー",
    purpose: "画面端でフリップするトリガー隣接のフローティングパネル。",
    ref: "shadcn/ui Popover, Material UI Popover",
    tags: ["overlay", "popover"],
    aliases: ["フローティング", "吹き出し"],
    portal: true,
  },
  {
    name: "DropdownMenu",
    title: "ドロップダウンメニュー",
    purpose: "キーボード操作・危険操作・区切り線に対応したアクションメニュー。",
    ref: "shadcn/ui DropdownMenu, Material UI Menu",
    tags: ["overlay", "menu", "dropdown"],
    aliases: ["メニュー", "アクションメニュー", "ケバブメニュー"],
  },
  {
    name: "Breadcrumb",
    title: "パンくずリスト",
    purpose: "長い階層を省略できるパンくずナビゲーション。",
    ref: "shadcn/ui Breadcrumb, Material UI Breadcrumbs, Vuetify v-breadcrumbs",
    tags: ["navigation", "breadcrumb"],
    aliases: ["パンくず", "階層"],
  },
  {
    name: "Stepper",
    title: "ステッパー",
    purpose: "横・縦の進行状況ステップ表示（完了ステップへ戻れる）。",
    ref: "Material UI Stepper, Vuetify v-stepper",
    tags: ["navigation", "stepper", "wizard"],
    aliases: ["ステップ", "ウィザード", "進行状況"],
  },
  {
    name: "Accordion",
    title: "アコーディオン",
    purpose: "単一／複数展開と矢印キー移動に対応した開閉パネル。",
    ref: "shadcn/ui Accordion, Material UI Accordion, Vuetify v-expansion-panels",
    tags: ["display", "accordion", "faq"],
    aliases: ["アコーディオン", "FAQ", "開閉"],
  },
  {
    name: "Avatar",
    title: "アバター",
    purpose:
      "画像失敗時のイニシャル表示・ステータス・重ね表示グループに対応したアバター。",
    ref: "shadcn/ui Avatar, Material UI Avatar/AvatarGroup, Vuetify v-avatar",
    tags: ["display", "avatar"],
    aliases: ["アイコン", "ユーザー画像", "イニシャル"],
  },
  {
    name: "Timeline",
    title: "タイムライン",
    purpose: "状態別マーカーを持つ縦型の時系列表示。",
    ref: "Material UI Timeline, Vuetify v-timeline",
    tags: ["display", "timeline"],
    aliases: ["時系列", "履歴", "配送状況"],
  },
  {
    name: "StatCard",
    title: "KPI統計カード",
    purpose: "増減バッジとスパークラインを備えた KPI カード。",
    ref: "Material UI / shadcn ダッシュボード例, Vuetify v-card + v-sparkline",
    tags: ["display", "card", "dashboard", "kpi"],
    aliases: ["統計", "KPI", "ダッシュボード"],
  },
  {
    name: "Chip",
    title: "チップ",
    purpose: "選択・削除ができる小さなラベル。",
    ref: "Material UI Chip, Vuetify v-chip",
    tags: ["display", "chip", "tag"],
    aliases: ["タグ", "ラベル", "フィルター"],
  },
  {
    name: "Divider",
    title: "区切り線",
    purpose: "横・縦・ラベル付きの区切り線。",
    ref: "Material UI Divider, shadcn/ui Separator, Vuetify v-divider",
    tags: ["display", "divider"],
    aliases: ["セパレーター", "罫線"],
  },
  {
    name: "Kbd",
    title: "キーボードショートカット表示",
    purpose: "キーの組み合わせを kbd 要素で表示する。",
    ref: "shadcn/ui Kbd, Vuetify v-kbd",
    tags: ["display", "kbd", "shortcut"],
    aliases: ["ショートカット", "キー表示"],
  },
  {
    name: "CopyButton",
    title: "コピーボタン",
    purpose: "コピー結果を通知する clipboard ボタン（フォールバック付き）。",
    ref: "shadcn/ui のコードブロック用コピーボタン",
    tags: ["action", "clipboard", "copy"],
    aliases: ["コピー", "クリップボード"],
  },
  {
    name: "Calendar",
    title: "カレンダー（日付ピッカー）",
    purpose:
      "範囲制限・無効日・週開始日・キーボード操作に対応した月表示カレンダー。",
    ref: "shadcn/ui Calendar, Material UI DateCalendar, Vuetify v-date-picker",
    tags: ["form", "calendar", "date"],
    aliases: ["日付", "デートピッカー", "日付選択"],
  },
  {
    name: "Carousel",
    title: "カルーセル",
    purpose: "scroll-snap によるスワイプ対応カルーセル（ドット・矢印付き）。",
    ref: "shadcn/ui Carousel, Vuetify v-carousel",
    tags: ["display", "carousel", "slider"],
    aliases: ["スライドショー", "スワイプ"],
  },
  {
    name: "TreeView",
    title: "ツリービュー",
    purpose: "矢印キー操作と選択に対応した展開式ツリー。",
    ref: "Material UI TreeView, Vuetify v-treeview",
    tags: ["display", "tree"],
    aliases: [
      "React ツリー ビュー 展開 チェック",
      "フォルダ 階層 展開 折りたたみ",
      "ツリー チェックボックス",
      "ツリー",
      "階層",
      "ファイルツリー",
    ],
  },
  {
    name: "CommandPalette",
    title: "コマンドパレット",
    purpose: "Ctrl/⌘+K で開くグループ化コマンド検索パレット。",
    ref: "shadcn/ui Command",
    tags: ["overlay", "command", "search"],
    aliases: ["クイックアクション", "コマンド検索"],
    portal: true,
  },
  {
    name: "Fab",
    title: "フローティングアクションボタン",
    purpose: "固定配置・拡張表示に対応した FAB。",
    ref: "Material UI Fab, Vuetify v-btn(fab)",
    tags: ["action", "fab", "button"],
    aliases: ["FAB", "追加ボタン"],
  },
  {
    name: "BottomNavigation",
    title: "ボトムナビゲーション",
    purpose: "バッジ付きのモバイル向け下部ナビゲーション。",
    ref: "Material UI BottomNavigation, Vuetify v-bottom-navigation",
    tags: ["navigation", "mobile", "tabbar"],
    aliases: ["タブバー", "モバイルナビ"],
  },
  {
    name: "ConfirmDialog",
    title: "確認ダイアログ（useConfirm）",
    purpose: "await で結果を受け取れる Promise 型の確認ダイアログ。",
    ref: "shadcn/ui AlertDialog, Material UI Dialog",
    tags: ["overlay", "dialog", "confirm"],
    aliases: ["確認", "アラートダイアログ", "削除確認"],
    portal: true,
  },
  {
    name: "PasswordInput",
    title: "パスワード入力（強度メーター付き）",
    purpose: "表示切り替えと強度メーターを備えたパスワード入力。",
    ref: "Vuetify v-text-field(password), Material UI OutlinedInput",
    tags: ["form", "password", "auth"],
    aliases: ["パスワード", "強度", "表示切替"],
  },
  {
    name: "ColorPicker",
    title: "カラーピッカー",
    purpose: "スウォッチ・HEX 入力・ネイティブピッカーを組み合わせた色選択。",
    ref: "Vuetify v-color-picker",
    tags: ["form", "color"],
    aliases: ["色選択", "カラー", "HEX"],
  },
  {
    name: "RangeSlider",
    title: "範囲スライダー（デュアルつまみ）",
    purpose: "2 つのつまみで最小・最大を選ぶ範囲スライダー。",
    ref: "Material UI Slider(range), Vuetify v-range-slider",
    tags: ["form", "slider", "range"],
    aliases: ["範囲選択", "価格帯", "デュアルスライダー"],
  },
  {
    name: "Sidebar",
    title: "サイドバーナビゲーション",
    purpose: "グループ見出し・バッジ・折りたたみに対応したサイドナビ。",
    ref: "shadcn/ui Sidebar, Vuetify v-navigation-drawer(rail)",
    tags: ["navigation", "sidebar", "layout"],
    aliases: ["サイドメニュー", "ナビゲーションレール"],
  },
  {
    name: "AppBar",
    title: "アプリバー（ヘッダー）",
    purpose: "モバイルでハンバーガー展開する上部ナビゲーションバー。",
    ref: "Material UI AppBar, Vuetify v-app-bar",
    tags: ["navigation", "header", "layout"],
    aliases: ["ヘッダー", "ナビバー", "トップバー"],
  },
  {
    name: "SplitPane",
    title: "スプリットペイン",
    purpose: "ドラッグ・キーボードで幅を調整できる 2 ペイン分割。",
    ref: "shadcn/ui Resizable",
    tags: ["layout", "resizable", "split"],
    aliases: ["分割", "リサイズ", "ペイン"],
  },
  {
    name: "SortableList",
    title: "並べ替えリスト（D&D）",
    purpose: "ドラッグ＆ドロップと Alt+矢印で並べ替えできるリスト。",
    ref: "Vuetify v-list(draggable), dnd-kit sortable",
    tags: ["display", "sortable", "dnd"],
    aliases: ["ドラッグ並べ替え", "ソート"],
  },
  {
    name: "Lightbox",
    title: "ライトボックス（画像ビューア）",
    purpose: "矢印キー・キャプション対応の画像拡大ビューア。",
    ref: "Vuetify v-dialog + v-carousel",
    tags: ["overlay", "image", "gallery"],
    aliases: ["画像拡大", "ギャラリー"],
    portal: true,
  },
  {
    name: "VirtualList",
    title: "仮想スクロールリスト",
    purpose: "固定高さ行の仮想化で数万件を軽く表示するリスト。",
    ref: "Vuetify v-virtual-scroll, react-window",
    tags: ["display", "virtual", "performance"],
    aliases: ["仮想化", "大量データ", "ウィンドウ化"],
  },
  {
    name: "ErrorBoundary",
    title: "エラーバウンダリー",
    purpose: "描画エラーを捕捉して再試行 UI を表示する境界コンポーネント。",
    ref: "React エラーバウンダリー",
    tags: ["feedback", "error", "boundary"],
    aliases: ["エラー処理", "フォールバック"],
  },
  {
    name: "Banner",
    title: "お知らせバナー",
    purpose: "閉じる・アクション付きのページ上部お知らせバナー。",
    ref: "Vuetify v-banner, Material UI Alert",
    tags: ["feedback", "banner", "notice"],
    aliases: ["お知らせ", "メンテナンス告知"],
  },
  {
    name: "ContextMenu",
    title: "右クリックメニュー",
    purpose: "右クリック／長押しで開くコンテキストメニュー。",
    ref: "shadcn/ui ContextMenu",
    tags: ["overlay", "menu", "context"],
    aliases: ["コンテキストメニュー", "右クリック"],
    portal: true,
  },
  {
    name: "HoverCard",
    title: "ホバーカード",
    purpose: "ホバー・フォーカスで開くプレビューカード。",
    ref: "shadcn/ui HoverCard",
    tags: ["overlay", "hover", "preview"],
    aliases: ["プレビュー", "ホバー"],
  },
  {
    name: "LoginForm",
    title: "ログインフォーム",
    purpose: "検証・送信中表示・SNS ログイン枠を備えたログインフォーム。",
    ref: "shadcn/ui blocks(login), Material UI SignIn",
    tags: ["block", "form", "auth", "login"],
    aliases: ["サインイン", "認証画面"],
  },
  {
    name: "PricingCard",
    title: "料金プランカード",
    purpose: "おすすめ表示と機能リストを備えた料金プランカード。",
    ref: "shadcn/ui blocks(pricing)",
    tags: ["block", "card", "pricing"],
    aliases: ["料金表", "プラン"],
  },
  {
    name: "SearchHighlight",
    title: "検索語ハイライト",
    purpose: "検索語に一致した部分を mark で強調表示する。",
    ref: "Material UI Autocomplete の highlight 例",
    tags: ["display", "search", "highlight"],
    aliases: ["ハイライト", "強調表示"],
  },
  {
    name: "CountUp",
    title: "カウントアップ数値",
    purpose: "値の変化にアニメーションで追従する数値表示。",
    ref: "ダッシュボード用アニメーション数値",
    tags: ["display", "animation", "number"],
    aliases: ["アニメーション数値", "カウンター"],
  },
  {
    name: "DatePicker",
    title: "日付ピッカー（入力＋カレンダー）",
    purpose: "手入力とカレンダーポップアップを併用できる日付ピッカー。",
    ref: "Material UI DatePicker, Vuetify v-date-input, shadcn/ui Date Picker",
    tags: ["form", "date", "picker"],
    aliases: ["日付入力", "デートピッカー"],
    extra: ["Calendar"],
  },
  {
    name: "useHotkeys",
    title: "useHotkeys（ショートカット登録）",
    purpose: '"mod+k" 形式のキーボードショートカットを登録するフック。',
    ref: "shadcn/ui Command, Vuetify v-hotkey",
    tags: ["hook", "keyboard", "shortcut"],
    aliases: ["ショートカット", "キーバインド"],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useWindowSize",
    title: "useWindowSize（ブレークポイント判定）",
    purpose: "ウィンドウサイズと Tailwind 互換のブレークポイントを返すフック。",
    ref: "Vuetify useDisplay, Material UI useMediaQuery",
    tags: ["hook", "responsive", "breakpoint"],
    aliases: ["画面幅", "レスポンシブ"],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "usePrevious",
    title: "usePrevious（直前の値）",
    purpose: "直前のレンダーの値を保持するフック。",
    ref: "react-use usePrevious",
    tags: ["hook", "state"],
    aliases: ["前の値", "変更検知"],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useToggle",
    title: "useToggle（真偽値の切り替え）",
    purpose: "開閉状態をまとめて扱うフック。",
    ref: "Material UI / Vuetify の開閉状態管理",
    tags: ["hook", "state", "toggle"],
    aliases: ["開閉", "トグル"],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useUnsavedChangesWarning",
    title: "useUnsavedChangesWarning（未保存のままページを離れる前の確認）",
    purpose:
      "未保存の変更があるとき、ページを閉じる・リロードする・別のサイトへ移動する前にブラウザの確認を出すフック。dirty の間だけ beforeunload を登録し、保存後・アンマウントで解除する。アプリ内の画面遷移の前に呼ぶ confirmLeave() も返す。",
    ref: "MDN beforeunload event, react-use useBeforeUnload",
    tags: ["hook", "form", "beforeunload", "dirty"],
    aliases: [
      "フォーム 入力 途中保存 離脱 警告",
      "未保存 警告",
      "ページ 離脱 確認",
      "変更を破棄",
      "beforeunload",
      "入力中 閉じる 確認",
      "保存し忘れ 防止",
      "編集画面 離脱",
    ],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useBarcodeScanner",
    title: "useBarcodeScanner（カメラで QR コード・バーコードを読み取る）",
    purpose:
      "カメラ（背面）で QR コード・バーコードを読み取るフック（BarcodeDetector API + getUserMedia）。未対応の判定、開始と停止、同じコードの連続通知の抑止（dedupeMs）、カメラの許可の拒否、アンマウント時の確実な停止を扱う。",
    ref: "MDN Barcode Detection API, MDN getUserMedia",
    tags: ["hook", "camera", "qr", "barcode", "scanner"],
    aliases: [
      "QR 読み取り カメラ",
      "QRコード 読み取り",
      "バーコード スキャン カメラ",
      "カメラ 読み取り",
      "BarcodeDetector",
      "受付 QR 読み取り",
      "在庫 バーコード 読み取り",
      "ブラウザ バーコードリーダー",
    ],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useScreenRecorder",
    title: "useScreenRecorder（画面・ウィンドウ・タブの録画）",
    purpose:
      "画面・ウィンドウ・タブを録画するフック（getDisplayMedia + MediaRecorder）。開始と停止、動画の Blob と再生用 URL、ブラウザの「共有を停止」での停止、最大時間での自動停止、共有を拒否・取り消したときのエラー、URL の解放とアンマウント時の停止を扱う。",
    ref: "MDN Screen Capture API, MDN MediaRecorder",
    tags: ["hook", "screen-capture", "recording", "media"],
    aliases: [
      "画面 共有 録画",
      "画面録画",
      "不具合 再現 動画",
      "操作 録画",
      "getDisplayMedia",
      "MediaRecorder",
      "サポート 画面 録画",
      "手順 動画 作成",
    ],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useWakeLock",
    title: "useWakeLock（画面の自動消灯を止める）",
    purpose:
      "画面の自動消灯・スリープを止めるフック（Screen Wake Lock API）。未対応の判定、要求と解除、タブが隠れて自動解除されたあとに戻ったときの取り直し、拒否されたときのエラーを扱う。",
    ref: "MDN Screen Wake Lock API, react-use useWakeLock",
    tags: ["hook", "wake-lock", "screen"],
    aliases: [
      "画面 消灯 防止",
      "スリープ 防止",
      "useWakeLock",
      "画面 点灯 維持",
      "レシピ 画面 つけっぱなし",
      "QR 表示 画面 暗くならない",
    ],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useOptimisticList",
    title: "useOptimisticList（一覧の楽観的更新と失敗時の巻き戻し）",
    purpose:
      "操作を先に画面へ反映し、サーバーの保存が失敗したらその操作だけ元へ戻す一覧のフック。連続した操作は積み重なり、仮の ID を本物に差し替える確定処理、サーバーから取り直した一覧での置き換えにも対応する。",
    ref: "React useOptimistic, TanStack Query optimistic updates",
    tags: ["hook", "optimistic", "list", "state"],
    aliases: [
      "useOptimistic",
      "楽観的 UI 更新",
      "楽観的更新",
      "optimistic update",
      "いいね 即時 反映",
      "ToDo 即時 反映 失敗 巻き戻し",
      "お気に入り 即時",
    ],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useDraft",
    title: "useDraft（入力中の下書きの自動保存と復元）",
    purpose:
      "入力が止まってから localStorage へ自動保存し、次に開いたとき前回の下書きを復元できるフック。送信後の削除、空の値は保存しない指定、壊れたデータや保存先のエラーでも例外にしない作りを含む。",
    ref: "Gmail の下書き, react-hook-form-persist",
    tags: ["hook", "draft", "autosave", "form"],
    aliases: [
      "useFormPersist 下書き",
      "下書き 自動保存",
      "入力 途中 保存",
      "フォーム 復元",
      "誤って 閉じても 続きから",
      "autosave",
      "draft",
    ],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useAsync",
    title: "useAsync（非同期状態管理）",
    purpose:
      "loading / data / error を管理し、古い結果を無視する非同期フック。",
    ref: "TanStack Query の最小版",
    tags: ["hook", "async", "fetch"],
    aliases: ["非同期", "データ取得", "AbortController"],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useInfiniteScroll",
    title: "useInfiniteScroll（無限スクロール）",
    purpose: "IntersectionObserver で末尾到達時に次ページを読み込むフック。",
    ref: "IntersectionObserver 定番実装",
    tags: ["hook", "scroll", "pagination"],
    aliases: ["無限スクロール", "追加読み込み"],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "DataTable",
    title: "データテーブル（並び替え・ページング・選択）",
    purpose:
      "並び替え・ページング（クライアント側/サーバー側）・行選択・読み込み/空表示に対応したアクセシブルなデータテーブル。",
    ref: "Material UI DataGrid, shadcn/ui Data Table, Vuetify v-data-table",
    tags: ["table", "data", "sort", "pagination", "admin"],
    aliases: [
      "React テーブル ソート フィルタ ページング",
      "テーブル 並び替え ページ送り 行選択",
      "一覧 ソート ページネーション",
      "一覧表",
      "テーブル",
      "グリッド",
      "管理画面",
      "データグリッド",
    ],
  },
  {
    name: "FormWizard",
    title: "ステップ入力フォーム（ウィザード）",
    purpose:
      "ステップごとの検証・進捗表示・戻る・二重送信防止を備えた複数ステップの入力フロー。",
    ref: "Material UI Stepper, Vuetify v-stepper",
    tags: ["form", "wizard", "stepper"],
    aliases: ["ウィザード", "多段フォーム", "確認画面", "ステッパー"],
  },
  {
    name: "AuthProvider",
    title: "認証状態の Context とログイン必須ガード",
    purpose:
      "AuthProvider / useAuth / RequireAuth。セッション復元・ログイン・ログアウト・ロール別の表示ガード。",
    ref: "Auth0 / Firebase Auth の React 連携パターン",
    tags: ["auth", "context", "guard", "login"],
    aliases: ["ログイン状態", "ログインガード", "認証Context", "ロール制御"],
  },
  {
    name: "DashboardLayout",
    title: "管理画面レイアウト（サイドバー・モバイルドロワー）",
    purpose:
      "サイドバー + ヘッダー + メインの管理画面レイアウト。スマホではドロワー、スキップリンク・Esc・フォーカス復帰に対応。",
    ref: "shadcn/ui Dashboard blocks, Material UI Dashboard template",
    tags: ["layout", "dashboard", "admin", "navigation"],
    aliases: ["管理画面", "ダッシュボード", "サイドバー", "レイアウト"],
  },
  {
    name: "useForm",
    title: "useForm（フォーム状態管理）",
    purpose:
      "値・エラー・touched・二重送信防止・送信エラー・リセットを管理する軽量フォームフック。",
    ref: "React Hook Form / Formik の最小版",
    tags: ["hook", "form", "validation"],
    aliases: [
      "React フォーム バリデーション react-hook-form zod",
      "react-hook-form 代わり フォーム",
      "入力 エラー touched 二重送信",
      "フォーム管理",
      "バリデーション",
      "入力検証",
    ],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useQuery",
    title: "useQuery / useMutation（データ取得キャッシュ）",
    purpose:
      "キー単位のキャッシュ・同時リクエスト統合・stale 管理・無効化・更新系の実行状態を扱う軽量データ取得フック。",
    ref: "TanStack Query の最小版",
    tags: ["hook", "fetch", "cache", "mutation"],
    aliases: ["データ取得", "APIキャッシュ", "SWR", "ミューテーション"],
    ext: "ts",
    category: "Hooks",
  },
  // 2026-11-24 追加: 業務画面で頻出なのに未収録だった部品
  {
    name: "MultiSelect",
    title: "複数選択ドロップダウン（絞り込み・すべて選択）",
    purpose:
      "検索で絞り込み、表示中の項目だけを一括選択でき、上限・無効項目に対応した複数選択ドロップダウン。",
    ref: "Material UI Select(multiple), Vuetify v-select(multiple), shadcn/ui Faceted Filter",
    tags: ["form", "select", "multiple", "filter"],
    aliases: [
      "マルチセレクト",
      "複数選択",
      "チェックリスト選択",
      "絞り込み条件",
    ],
  },
  {
    name: "TimePicker",
    title: "時刻ピッカー（手入力と候補リスト）",
    purpose:
      "「930」「９時半」などの手入力を HH:MM に正規化し、刻み・範囲つきの候補から選べる時刻入力。",
    ref: "Material UI TimePicker, Vuetify v-time-picker",
    tags: ["form", "time", "picker"],
    aliases: ["時刻入力", "時間選択", "開始時刻", "タイムピッカー"],
  },
  {
    name: "DateRangePicker",
    title: "期間選択カレンダー（プリセット付き）",
    purpose:
      "開始日・終了日をカレンダーで選び、今月・先月・過去 7 日などのプリセットと最大日数・選択範囲の制限に対応した期間選択。",
    ref: "Material UI DateRangePicker, shadcn/ui Date Picker(range), Vuetify v-date-picker(range)",
    tags: ["form", "date", "range", "calendar"],
    aliases: ["期間指定", "日付範囲", "集計期間", "レンジピッカー"],
  },
  {
    name: "TransferList",
    title: "トランスファーリスト（左右の割り当て）",
    purpose:
      "権限・メンバー・表示列を左右のリスト間で移す。絞り込み・範囲選択・表示中の一括移動に対応。",
    ref: "Material UI Transfer List, Ant Design Transfer",
    tags: ["form", "transfer", "assignment"],
    aliases: ["権限割り当て", "メンバー選択", "デュアルリスト", "シャトル"],
  },
  {
    name: "KanbanBoard",
    title: "かんばんボード（列間のドラッグ＆ドロップ）",
    purpose:
      "ステータス列の間でカードを D&D・Alt+矢印キーで動かし、WIP 上限と移動結果の読み上げに対応したボード。",
    ref: "Trello / Jira のボード, dnd-kit Sortable",
    tags: ["display", "kanban", "dnd", "board"],
    aliases: [
      "かんばん",
      "タスクボード",
      "ステータス管理",
      "ドラッグアンドドロップ",
    ],
  },
  {
    name: "ChatThread",
    title: "チャット画面（メッセージ一覧と入力欄）",
    purpose:
      "AI チャット・問い合わせ用。末尾を見ているときだけ自動スクロール、IME 対応の Enter 送信、停止・再送ボタン。",
    ref: "ChatGPT / Claude の会話画面, Vercel AI SDK useChat 例",
    tags: ["display", "chat", "ai", "streaming"],
    aliases: [
      "チャット",
      "AIチャット",
      "メッセージ",
      "ストリーミング表示",
      "問い合わせ",
    ],
  },
  {
    name: "InlineEdit",
    title: "インライン編集（その場で編集して保存）",
    purpose:
      "表示中のテキストをクリックして編集し、Enter で保存・Esc で取り消し。非同期保存の失敗と入力検証に対応。",
    ref: "Atlassian Inline edit, Notion のタイトル編集",
    tags: ["form", "inline-edit", "editable"],
    aliases: ["その場編集", "クリックで編集", "名前変更", "インプレース編集"],
  },
  {
    name: "CurrencyInput",
    title: "金額入力（3 桁区切り・全角対応）",
    purpose:
      "入力中に 3 桁区切りを付けてもカーソルがずれず、全角数字・「¥1,234円」の貼り付けを数値にする金額入力。",
    ref: "react-number-format NumericFormat, Stripe Dashboard の金額入力",
    tags: ["form", "currency", "number"],
    aliases: ["金額", "通貨入力", "桁区切り", "価格入力"],
  },
  {
    name: "SignaturePad",
    title: "手書きサイン（署名パッド）",
    purpose:
      "マウス・タッチ・ペンで署名を書き、取り消し・クリア・PNG 出力ができる高 DPI 対応の署名欄。",
    ref: "signature_pad (szimek)",
    tags: ["form", "signature", "canvas"],
    aliases: ["署名", "サイン", "受領サイン", "手書き"],
  },
  {
    name: "ImageCompare",
    title: "画像比較スライダー（ビフォーアフター）",
    purpose: "2 枚の画像を重ね、ドラッグ・キーボードで境目を動かして比べる。",
    ref: "img-comparison-slider",
    tags: ["display", "image", "compare"],
    aliases: ["ビフォーアフター", "比較", "修正前後", "画像差分"],
  },
  {
    name: "ContributionHeatmap",
    title: "日別ヒートマップ（活動カレンダー）",
    purpose:
      "日ごとの件数を週×曜日のマスの濃淡で表示し、外れ値に強いしきい値と要約文を備えたカレンダーヒートマップ。",
    ref: "GitHub Contribution graph, cal-heatmap",
    tags: ["display", "chart", "heatmap", "calendar"],
    aliases: ["ヒートマップ", "草", "活動量", "日別件数", "出勤カレンダー"],
  },
  {
    name: "Countdown",
    title: "カウントダウン（締め切りまでの残り時間）",
    purpose:
      "目標時刻までの残りを日・時・分・秒で表示し、時計のずれ補正と完了時の通知を備える。",
    ref: "キャンペーン LP のカウントダウン",
    tags: ["display", "timer", "countdown"],
    aliases: ["残り時間", "締め切り", "タイマー", "セール終了"],
  },
  {
    name: "BackToTop",
    title: "ページ先頭へ戻るボタン",
    purpose:
      "一定量スクロールしたら表示し、動きを減らす設定とフォーカス移動に対応した「先頭へ戻る」ボタン。",
    ref: "Material UI Back to top, Vuetify v-fab + v-scroll",
    tags: ["action", "scroll", "navigation"],
    aliases: ["トップへ戻る", "ページトップ", "スクロールトップ"],
  },
  {
    name: "NotificationCenter",
    title: "通知センター（ベルと未読バッジ）",
    purpose:
      "未読数バッジ付きのベルと、すべて / 未読のタブ・相対時刻・すべて既読に対応した通知パネル。",
    ref: "GitHub / Slack の通知, Material UI Badge + Popover",
    tags: ["overlay", "notification", "badge"],
    aliases: ["通知", "お知らせ一覧", "未読", "ベル"],
  },
  {
    name: "useIdleTimeout",
    title: "useIdleTimeout（無操作の自動ログアウト）",
    purpose:
      "無操作の時間を数えて警告してから自動ログアウトする。警告中は操作で延長せず、ほかのタブの操作も共有する。",
    ref: "react-idle-timer",
    tags: ["hook", "session", "security", "timeout"],
    aliases: [
      "セッションタイムアウト",
      "自動ログアウト",
      "無操作",
      "アイドル検知",
    ],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useUndoRedo",
    title: "useUndoRedo（元に戻す / やり直す）",
    purpose:
      "状態の履歴を持ち、上限・連続入力のまとめ・Ctrl+Z / Ctrl+Shift+Z に対応した取り消しフック。",
    ref: "use-undo, Redux undo 履歴パターン",
    tags: ["hook", "state", "history", "undo"],
    aliases: ["元に戻す", "やり直し", "履歴", "アンドゥ"],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useUrlState",
    title: "useUrlState（絞り込み条件を URL に保存）",
    purpose:
      "一覧の検索条件・ページ番号を URL のクエリと型付きで同期し、リロード・共有・戻るで同じ画面に戻れるようにする。",
    ref: "nuqs, Next.js useSearchParams",
    tags: ["hook", "url", "query", "filter"],
    aliases: ["クエリパラメータ", "検索条件の保存", "URL同期", "共有リンク"],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useOnlineStatus",
    title: "useOnlineStatus（オフライン検知）",
    purpose:
      "オンライン / オフラインを検知し、実際に届くかの確認と復帰直後の表示に対応したフック。",
    ref: "react-use useNetworkState",
    tags: ["hook", "network", "offline"],
    aliases: ["オフライン", "通信状態", "接続確認", "ネットワーク"],
    ext: "ts",
    category: "Hooks",
  },
  // 2026-11-25 追加: 主要 UI ライブラリ（MUI・shadcn/ui・Ant Design・Mantine・Chakra UI・Vuetify）にあって未収録だった部品
  {
    name: "Menubar",
    title: "メニューバー（ファイル / 編集 / 表示）",
    purpose:
      "←→ でメニュー間を移動でき、チェック項目・ショートカット表示に対応したアプリ上部のメニューバー。",
    ref: "shadcn/ui Menubar, WAI-ARIA APG Menubar",
    tags: ["navigation", "menubar", "menu"],
    aliases: ["メニューバー", "アプリメニュー", "menubar"],
  },
  {
    name: "NavigationMenu",
    title: "メガメニュー（ナビゲーションメニュー）",
    purpose:
      "ホバー遅延・キーボード操作に対応した、リンク集のパネルを開くサイト上部のナビゲーション。",
    ref: "shadcn/ui NavigationMenu, Ant Design Menu(horizontal)",
    tags: ["navigation", "megamenu", "header"],
    aliases: ["メガメニュー", "グローバルナビ", "ヘッダーメニュー"],
  },
  {
    name: "Toolbar",
    title: "ツールバー（roving tabindex）",
    purpose:
      "書式ボタンなどを並べ、Tab は 1 回・中は矢印キーで移動するツールバー。押しボタン（aria-pressed）と区切り線付き。",
    ref: "Vuetify v-toolbar, Radix Toolbar, WAI-ARIA APG Toolbar",
    tags: ["navigation", "toolbar", "a11y"],
    aliases: ["ツールバー", "書式ボタン", "エディターツールバー"],
  },
  {
    name: "TableOfContents",
    title: "目次（スクロール連動・スクロールスパイ）",
    purpose:
      "見出しへのリンク一覧と、スクロール位置に連動した現在地の強調表示。useScrollSpy 付き。",
    ref: "Ant Design Anchor, Mantine TableOfContents",
    tags: ["navigation", "toc", "scrollspy"],
    aliases: ["目次", "アンカー", "スクロールスパイ", "ページ内リンク"],
  },
  {
    name: "SlideGroup",
    title: "横スクロールグループ（左右ボタン付き）",
    purpose:
      "はみ出したチップ・タブ・カードを左右ボタンでスクロールし、端では矢印を無効にする横並びグループ。",
    ref: "Vuetify v-slide-group, Material UI Tabs(scrollable)",
    tags: ["navigation", "scroll", "chips"],
    aliases: ["横スクロール", "スライドグループ", "カテゴリタブ"],
  },
  {
    name: "SpeedDial",
    title: "スピードダイヤル（展開する FAB）",
    purpose:
      "押すと関連アクションが縦・横に展開するフローティングボタン。キーボード・Esc に対応。",
    ref: "Material UI SpeedDial, Vuetify v-speed-dial, Ant Design FloatButton.Group",
    tags: ["action", "fab", "speed-dial"],
    aliases: ["スピードダイヤル", "FAB メニュー", "フローティングメニュー"],
  },
  {
    name: "SplitButton",
    title: "分割ボタン・ボタングループ",
    purpose:
      "主操作 + ▾ で別の操作を選ぶ分割ボタン（最後に選んだ操作を覚える）と、ボタンを連結するグループ。",
    ref: "Material UI SplitButton・ButtonGroup, Ant Design Dropdown.Button, shadcn/ui ButtonGroup",
    tags: ["action", "button", "split-button"],
    aliases: ["分割ボタン", "スプリットボタン", "ボタングループ"],
  },
  {
    name: "ToggleGroup",
    title: "トグルボタン・トグルグループ",
    purpose:
      "aria-pressed の押しボタンと、単一選択（解除可）・複数選択のトグルボタン群。",
    ref: "shadcn/ui Toggle・ToggleGroup, Material UI ToggleButtonGroup",
    tags: ["form", "toggle", "button"],
    aliases: ["トグルボタン", "曜日選択", "押しボタン"],
  },
  {
    name: "FormField",
    title: "フォーム項目（ラベル・説明・エラーの関連付け）",
    purpose:
      "任意の入力部品にラベル・説明・エラー・必須表示を aria で正しく結び付ける FormField と、グループ用の Fieldset。",
    ref: "shadcn/ui Field・Form, Ant Design Form.Item, Chakra UI Field・Fieldset",
    tags: ["form", "field", "a11y"],
    aliases: ["フォーム項目", "ラベル", "エラーメッセージ", "fieldset"],
  },
  {
    name: "InputGroup",
    title: "入力グループ（前後の単位・アイコン・ボタン）",
    purpose:
      "入力欄の前後に「¥」「円」「https://」などの単位やアイコン・ボタンを付ける入力欄。",
    ref: "shadcn/ui InputGroup, Ant Design Input(addon), Chakra UI InputGroup",
    tags: ["form", "input", "addon"],
    aliases: ["入力グループ", "単位付き入力", "アドオン", "プレフィックス"],
  },
  {
    name: "Cascader",
    title: "カスケード選択（都道府県 → 市区町村）",
    purpose:
      "階層の選択肢を列ごとにたどって選び、経路の横断検索もできるカスケード選択。",
    ref: "Ant Design Cascader, Element Plus Cascader",
    tags: ["form", "cascader", "hierarchy"],
    aliases: ["カスケード", "階層選択", "住所選択", "カテゴリ選択"],
  },
  {
    name: "TreeSelect",
    title: "ツリー選択（チェック付きドロップダウン）",
    purpose:
      "階層をツリーで開き、親子が連動するチェック（一部選択あり）で複数選ぶドロップダウン。検索で絞り込み。",
    ref: "Ant Design TreeSelect, Material UI RichTreeView(checkboxSelection)",
    tags: ["form", "tree", "select"],
    aliases: ["ツリーセレクト", "部署選択", "階層チェック"],
  },
  {
    name: "Mentions",
    title: "メンション入力（@ で候補）",
    purpose:
      "「@」で人、「#」でタグの候補を出して差し込める複数行入力。IME 変換中の Enter に対応。",
    ref: "Ant Design Mentions, Tiptap Mention",
    tags: ["form", "mention", "textarea"],
    aliases: ["メンション", "@入力", "コメント入力"],
  },
  {
    name: "MonthPicker",
    title: "年月ピッカー・年ピッカー",
    purpose: "年月（YYYY-MM）または年（YYYY）を範囲制限付きで選ぶピッカー。",
    ref: "Ant Design DatePicker(picker=month/year), Material UI DatePicker(views)",
    tags: ["form", "date", "month"],
    aliases: ["年月選択", "月選択", "年度選択", "マンスピッカー"],
  },
  {
    name: "Tooltip",
    title: "ツールチップ（要素を包む）",
    purpose:
      "子要素にホバー・フォーカスしたときに説明を出す。遅延・フリップ・Esc・ツールチップ上のホバー維持に対応。",
    ref: "shadcn/ui Tooltip, Material UI Tooltip, WAI-ARIA APG Tooltip",
    tags: ["overlay", "tooltip"],
    aliases: ["ツールチップ", "吹き出し", "ヒント"],
    portal: true,
  },
  {
    name: "Popconfirm",
    title: "ポップ確認（その場で確認するポップアップ）",
    purpose:
      "ボタンのすぐ横で「削除しますか？」を確かめる小さな確認。非同期の実行中表示とエラー表示付き。",
    ref: "Ant Design Popconfirm",
    tags: ["overlay", "confirm", "popover"],
    aliases: ["ポップ確認", "削除確認", "インライン確認"],
  },
  {
    name: "BottomSheet",
    title: "ボトムシート（下へドラッグで閉じる）",
    purpose:
      "画面下からせり上がり、つまみを下へドラッグ・フリックして閉じられるモバイル向けシート。",
    ref: "shadcn/ui Drawer(Vaul), Material UI SwipeableDrawer",
    tags: ["overlay", "sheet", "mobile"],
    aliases: ["ボトムシート", "ハーフモーダル", "アクションシート"],
    portal: true,
  },
  {
    name: "LoadingOverlay",
    title: "読み込みオーバーレイ",
    purpose:
      "領域や画面全体を覆って処理中を示し、操作を止める。表示の遅延と最低表示時間でチラつきを防ぐ。",
    ref: "Mantine LoadingOverlay, Material UI Backdrop, Ant Design Spin",
    tags: ["feedback", "loading", "overlay"],
    aliases: ["ローディング", "バックドロップ", "処理中", "スピン"],
  },
  {
    name: "Tour",
    title: "操作ガイド（ツアー）",
    purpose:
      "画面の要素を順に照らして説明する初回案内。対象へのスクロール・位置追従・キーボード操作に対応。",
    ref: "Ant Design Tour, Chakra UI Tour, Shepherd.js",
    tags: ["overlay", "tour", "onboarding"],
    aliases: ["ツアー", "オンボーディング", "使い方ガイド", "コーチマーク"],
    portal: true,
  },
  {
    name: "Result",
    title: "結果画面（完了・エラー・404）",
    purpose:
      "処理結果やエラーページを「アイコン + 見出し + 説明 + 次の操作」で示す。403 / 404 / 500 の定番文言付き。",
    ref: "Ant Design Result",
    tags: ["feedback", "result", "error-page"],
    aliases: ["完了画面", "エラーページ", "404", "サンクスページ"],
  },
  {
    name: "ActionBar",
    title: "一括操作バー（選択時に出るツールバー）",
    purpose:
      "一覧で行を選んだときに画面下へ出る「n 件選択中」の一括操作バー。件数の読み上げ・Esc で解除。",
    ref: "Chakra UI ActionBar, Material UI DataGrid の一括操作",
    tags: ["action", "bulk", "toolbar"],
    aliases: ["一括操作", "バルクアクション", "選択バー"],
  },
  {
    name: "DescriptionList",
    title: "項目一覧（詳細表示）",
    purpose:
      "「項目名: 値」を dl で並べる詳細表示。列数・横断・枠線・空値表示・値のコピーに対応。",
    ref: "Ant Design Descriptions, Chakra UI DataList",
    tags: ["display", "descriptions", "detail"],
    aliases: ["詳細表示", "ディスクリプション", "定義リスト", "key-value"],
  },
  {
    name: "List",
    title: "リスト（アイコン・説明・操作付き）",
    purpose:
      "アイコン・2 行目の説明・右端の操作・見出し区切り・選択状態・スケルトンを持つ汎用リスト。",
    ref: "Material UI List, Vuetify v-list, Ant Design List",
    tags: ["display", "list"],
    aliases: ["リスト", "一覧", "メンバー一覧", "設定リスト"],
  },
  {
    name: "Masonry",
    title: "メイソンリーレイアウト",
    purpose:
      "高さの違うカード・画像を一番低い列へ順に積み、隙間なく並べるレイアウト。列数は幅から自動計算。",
    ref: "Material UI Masonry・ImageList(masonry)",
    tags: ["layout", "masonry", "gallery"],
    aliases: ["メイソンリー", "ピンボード", "ギャラリー"],
  },
  {
    name: "Image",
    title: "画像（読み込み中・代替画像・縦横比固定）",
    purpose:
      "読み込み中のプレースホルダー・失敗時の代替画像・遅延読み込み・縦横比固定を備えた画像。",
    ref: "Ant Design Image, Mantine Image, Vuetify v-img",
    tags: ["display", "image"],
    aliases: ["画像", "フォールバック画像", "遅延読み込み"],
  },
  {
    name: "AspectRatio",
    title: "縦横比の枠",
    purpose: "動画・地図・iframe を 16:9 などの決まった縦横比の枠に収める。",
    ref: "shadcn/ui AspectRatio, Vuetify v-responsive",
    tags: ["layout", "aspect-ratio"],
    aliases: ["アスペクト比", "縦横比", "16:9"],
  },
  {
    name: "ScrollArea",
    title: "スクロール領域（細いバーと続きの影）",
    purpose:
      "ネイティブのスクロールのまま細いスクロールバーと「続きがある」影を付けたスクロール領域。",
    ref: "shadcn/ui ScrollArea, Mantine ScrollArea",
    tags: ["layout", "scroll"],
    aliases: ["スクロールエリア", "スクロールバー"],
  },
  {
    name: "CodeBlock",
    title: "コードブロック（行番号・強調・コピー）",
    purpose:
      "ファイル名・行番号・行の強調・コピー・長いコードの折りたたみを持つコード表示。",
    ref: "Mantine CodeHighlight, Chakra UI CodeBlock",
    tags: ["display", "code"],
    aliases: ["コード表示", "シンタックス", "コードスニペット"],
  },
  {
    name: "ReadMore",
    title: "続きを読む（文章の折りたたみ）",
    purpose:
      "長い文章を行数・高さで切り、溢れているときだけ「続きを読む」で展開する。",
    ref: "Mantine Spoiler, Ant Design Typography(ellipsis)",
    tags: ["display", "text", "collapse"],
    aliases: ["続きを読む", "もっと見る", "スポイラー", "省略"],
  },
  {
    name: "Marquee",
    title: "マーキー（流れるロゴ・お知らせ）",
    purpose:
      "ロゴやお知らせを途切れなく流し続ける表示。ホバーで停止・停止ボタン・動きを減らす設定に対応。",
    ref: "Chakra UI Marquee, Mantine Marquee",
    tags: ["display", "marquee", "animation"],
    aliases: ["マーキー", "ティッカー", "流れる文字", "ロゴ一覧"],
  },
  {
    name: "Watermark",
    title: "透かし（社外秘・閲覧者名）",
    purpose:
      "画面・領域に「社外秘」や閲覧者名・日時を斜めに敷き詰める透かし。SVG で描くので SSR でも出る。",
    ref: "Ant Design Watermark",
    tags: ["display", "watermark", "security"],
    aliases: ["透かし", "ウォーターマーク", "社外秘"],
  },
  {
    name: "QRCode",
    title: "QR コード表示（React 部品）",
    purpose:
      "文字列から QR コードを SVG で描く。ロゴ重ね・期限切れ表示・SVG 保存に対応（符号化は同梱の qrEncode.ts）。",
    ref: "Ant Design QRCode, Chakra UI QrCode",
    tags: ["display", "qrcode"],
    aliases: ["QRコード", "QR", "二次元コード"],
    extra: ["qrEncode.ts"],
  },
  {
    name: "Chart",
    title: "グラフ（棒・折れ線・ドーナツ）",
    purpose:
      "ホバー・キーボードで値を表示し、凡例で系列を切り替えられる棒・折れ線・ドーナツグラフ。読み上げ用の表付き。",
    ref: "shadcn/ui Chart, Material UI X Charts, Recharts",
    tags: ["display", "chart", "graph"],
    aliases: ["グラフ", "チャート", "棒グラフ", "折れ線グラフ", "円グラフ"],
  },
  {
    name: "EventCalendar",
    title: "予定カレンダー（月表示）",
    purpose:
      "予定を月のマス目に並べるスケジュールカレンダー。複数日の予定・「+n 件」・祝日・キーボード移動に対応。",
    ref: "Vuetify v-calendar, FullCalendar dayGridMonth, Ant Design Calendar",
    tags: ["display", "calendar", "schedule"],
    aliases: ["スケジュール", "予定表", "イベントカレンダー", "月間カレンダー"],
  },
  {
    name: "Stack",
    title: "レイアウト基本部品（Stack・Group・SimpleGrid・Container・Center）",
    purpose:
      "余白と並びをそろえる縦・横・グリッド・最大幅・中央寄せのレイアウト部品。",
    ref: "Chakra UI Stack・SimpleGrid・Container, Mantine Stack・Group",
    tags: ["layout", "stack", "grid"],
    aliases: ["スタック", "グリッド", "コンテナ", "レイアウト"],
  },
  {
    name: "Typography",
    title: "文字組み（見出し・本文・引用・リンク）",
    purpose:
      "見出し（見た目と階層を分離）・本文・引用・インラインコード・マーカー・外部リンクの文字組み。",
    ref: "Material UI Typography, Ant Design Typography, Mantine Title・Text",
    tags: ["display", "typography", "text"],
    aliases: ["タイポグラフィ", "見出し", "本文", "引用"],
  },
  {
    name: "ThemeToggle",
    title: "テーマ切り替え（ライト・ダーク・端末の設定）",
    purpose:
      "ライト・ダーク・端末の設定の 3 択でテーマを切り替え、保存・別タブ同期・初回のちらつき防止に対応。",
    ref: "shadcn/ui Mode Toggle(next-themes), Mantine useMantineColorScheme",
    tags: ["settings", "theme", "dark-mode"],
    aliases: ["ダークモード", "テーマ切り替え", "カラースキーム"],
  },
  {
    name: "PullToRefresh",
    title: "引っ張って更新",
    purpose:
      "一覧の先頭で下へ引っ張って離すと再読み込みする。タッチ専用・横スワイプと区別・キーボード代替付き。",
    ref: "Vuetify v-pull-to-refresh, Ant Design Mobile PullToRefresh",
    tags: ["action", "mobile", "refresh"],
    aliases: ["プルトゥリフレッシュ", "引っ張って更新", "再読み込み"],
  },
  {
    name: "Affix",
    title: "スクロールで貼り付く要素（Affix）",
    purpose:
      "スクロールして所定の位置に来たら画面に貼り付く要素。sticky が効かない場所でも使え、ずれを防ぐ。",
    ref: "Ant Design Affix, Mantine Affix",
    tags: ["layout", "affix", "sticky"],
    aliases: ["固定表示", "スティッキー", "追従"],
  },
  {
    name: "useIntersectionObserver",
    title: "useIntersectionObserver（画面に入ったか）",
    purpose:
      "要素が画面に入ったか・どれだけ見えているかを返すフック。一度だけの検知にも対応。",
    ref: "Mantine useIntersection, usehooks-ts useIntersectionObserver",
    tags: ["hook", "intersection", "lazy"],
    aliases: ["交差監視", "遅延読み込み", "表示検知"],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useElementSize",
    title: "useElementSize（要素の大きさ）",
    purpose:
      "要素の幅・高さを ResizeObserver で追い続けるフック（コンテナ幅で表示を切り替える）。",
    ref: "Mantine useElementSize, usehooks-ts useResizeObserver",
    tags: ["hook", "resize", "size"],
    aliases: ["要素サイズ", "ResizeObserver", "コンテナクエリ"],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useThrottle",
    title: "useThrottle / useThrottledCallback（間引き）",
    purpose:
      "値の更新・関数の呼び出しを一定間隔に 1 回へ間引くフック（先頭と末尾を必ず実行）。",
    ref: "Mantine useThrottledValue・useThrottledCallback, lodash throttle",
    tags: ["hook", "throttle", "performance"],
    aliases: ["スロットル", "間引き", "throttle"],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useDocumentVisibility",
    title: "useDocumentVisibility（タブの表示・非表示）",
    purpose:
      "タブが表示中かを返し、一定時間以上裏にいてから戻ったときに再取得などを実行するフック。",
    ref: "Mantine useDocumentVisibility, TanStack Query refetchOnWindowFocus",
    tags: ["hook", "visibility", "tab"],
    aliases: ["タブ切り替え", "ページ表示状態", "visibilitychange"],
    ext: "ts",
    category: "Hooks",
  },
  {
    name: "useFullscreen",
    title: "useFullscreen（全画面表示）",
    purpose:
      "要素を全画面表示にし、Esc での解除やアンマウントにも追従するフック（Safari の接頭辞版対応）。",
    ref: "Mantine useFullscreen, react-use useFullscreen",
    tags: ["hook", "fullscreen"],
    aliases: ["全画面", "フルスクリーン"],
    ext: "ts",
    category: "Hooks",
  },
  // 2026-11-28 追加: ナレッジグラフ（Graph RAG・関係の可視化）向けの表示部品
  {
    name: "KnowledgeGraph",
    title: "ナレッジグラフ表示（力学モデルの自動配置・拡大縮小・全体表示）",
    purpose:
      "ノードと関係を力学モデルで自動配置して SVG で描く。種類ごとの色と形、ドラッグ・ホイールでの移動と拡大縮小、全体表示、ホバー・選択時の隣接ノードの強調、経路の強調、関係名の表示、キーボード操作に対応（配置計算は同梱の graphLayout.ts）。",
    ref: "Neo4j Bloom, Sigma.js, Cytoscape.js, react-force-graph, d3-force",
    tags: ["display", "graph", "knowledge-graph", "network"],
    aliases: [
      "ナレッジグラフ",
      "知識グラフ",
      "ネットワーク図",
      "関係図",
      "ノードとエッジ",
      "力学モデル",
      "フォースレイアウト",
      "force-directed",
      "Graph RAG",
      "グラフの可視化",
      "カメラの全体表示",
      "Neo4j",
    ],
    extra: ["graphLayout.ts"],
  },
  {
    name: "GraphLegend",
    title: "グラフの凡例・種類フィルター",
    purpose:
      "ノードの種類ごとの色・形・件数を並べ、押すと表示・非表示を切り替える凡例。「これだけ」「すべて表示」付き。",
    ref: "Neo4j Bloom の凡例, Kibana Graph, Material UI Chip",
    tags: ["display", "graph", "knowledge-graph", "filter", "legend"],
    aliases: [
      "凡例",
      "レジェンド",
      "種類で絞り込み",
      "ノードの種類",
      "フィルターチップ",
      "ナレッジグラフ",
    ],
  },
  {
    name: "NodeDetailPanel",
    title: "グラフのノード詳細パネル（属性・関係・出典）",
    purpose:
      "選んだノードの種類・説明・属性と、関係名と向きでまとめた関係先、出典の文書を表示する。関係先を押すとそのノードへ移る。",
    ref: "Neo4j Bloom のノード詳細, Obsidian のバックリンク, Wikidata",
    tags: ["display", "graph", "knowledge-graph", "detail"],
    aliases: [
      "ノード詳細",
      "詳細パネル",
      "インスペクター",
      "バックリンク",
      "関係一覧",
      "出典",
      "根拠文書",
      "ナレッジグラフ",
    ],
  },
  {
    name: "GraphSearch",
    title: "グラフのノード検索（名前・別名・表記ゆれ対応）",
    purpose:
      "ノードを名前・別名で探して選ぶ検索ボックス。全角半角・大文字小文字・ひらがなカタカナの違いを無視し、一致部分を強調する。",
    ref: "Neo4j Bloom の検索, Obsidian のクイックスイッチャー, WAI-ARIA Combobox",
    tags: ["input", "search", "graph", "knowledge-graph"],
    aliases: [
      "ノード検索",
      "グラフ検索",
      "検索してフォーカス",
      "別名検索",
      "表記ゆれ",
      "オートコンプリート",
      "ナレッジグラフ",
    ],
  },
  {
    name: "KnowledgeGraphExplorer",
    title: "ナレッジグラフの閲覧画面（検索・絞り込み・詳細・経路）",
    purpose:
      "検索・種類の絞り込み・グラフ・ノードの詳細・2 ノード間の最短経路をまとめた閲覧画面。KnowledgeGraph・GraphLegend・NodeDetailPanel・GraphSearch を同梱。",
    ref: "Neo4j Bloom, Kibana Graph, Obsidian Graph view",
    tags: ["screen", "graph", "knowledge-graph", "network"],
    aliases: [
      "ナレッジグラフ画面",
      "グラフエクスプローラー",
      "関係の可視化",
      "最短経路",
      "パス検索",
      "Graph RAG",
      "ナレッジグラフ",
    ],
    extra: [
      "KnowledgeGraph",
      "graphLayout.ts",
      "GraphLegend",
      "NodeDetailPanel",
      "GraphSearch",
    ],
  },
  {
    name: "Message",
    title: "チャットの発言行（アバター・左右寄せ・見出し・フッター）",
    purpose:
      "会話の 1 行をアバター・名前と時刻・本文・既読や操作のフッターで組み立てる。自分の発言は右寄せ、同じ人の連続した発言はアバターをまとめる。",
    ref: "shadcn/ui Message",
    tags: ["chat", "message", "conversation"],
    aliases: [
      "メッセージ",
      "発言",
      "チャットの行",
      "会話",
      "アバター付きメッセージ",
      "AI チャット",
    ],
  },
  {
    name: "Bubble",
    title: "チャットの吹き出し（リアクション付き）",
    purpose:
      "7 種類の見た目と左右寄せに対応した吹き出し。リンク・ボタン（候補の提示）にでき、押せるリアクションを付けられる。",
    ref: "shadcn/ui Bubble",
    tags: ["chat", "bubble", "reaction"],
    aliases: [
      "吹き出し",
      "バブル",
      "チャットバブル",
      "リアクション",
      "絵文字リアクション",
      "メッセージの見た目",
    ],
  },
  {
    name: "Attachment",
    title: "添付ファイルのカード（送信中・失敗の表示）",
    purpose:
      "添付ファイル・画像をサムネイル・名前・サイズ・状態（送信中・処理中・失敗・完了）・削除などの操作付きで表示する。横スクロールの一覧にもできる。",
    ref: "shadcn/ui Attachment",
    tags: ["chat", "attachment", "file", "upload"],
    aliases: [
      "添付",
      "添付ファイル",
      "ファイルカード",
      "アップロード中",
      "送信中",
      "ファイルのプレビュー",
      "サムネイル",
    ],
  },
  {
    name: "Marker",
    title: "会話の状態表示・日付の区切り（Marker）",
    purpose:
      '会話の中に「回答を作成中」「検索しました」などの状態や、日付の区切り線を入れる。処理中の文言は role="status" で読み上げる。',
    ref: "shadcn/ui Marker",
    tags: ["chat", "status", "separator"],
    aliases: [
      "マーカー",
      "状態表示",
      "システムメッセージ",
      "日付の区切り",
      "区切り線",
      "入力中",
      "ストリーミング中",
    ],
  },
  {
    name: "MessageScroller",
    title:
      "チャットのスクロール領域（質問を上端にそろえる・追従・履歴の読み込み）",
    purpose:
      "新しい質問を上端にそろえ、末尾を見ているときだけストリーミングの回答に追従し、上へ戻ったら止める。先頭に履歴を足しても位置がずれず、指定の発言へ移動できる。",
    ref: "shadcn/ui Message Scroller, ChatGPT の会話画面",
    tags: ["chat", "scroll", "stream"],
    aliases: [
      "メッセージスクローラー",
      "チャットのスクロール",
      "自動スクロール",
      "最新へ",
      "下に追従",
      "履歴の読み込み",
      "スクロール位置の維持",
      "ストリーミング",
    ],
  },
  {
    name: "Trace",
    title: "AI の作業経過（考え・ツール実行・参照元の一覧）",
    purpose:
      "AI エージェントの手順（考えた内容・ツールの呼び出し・参照元・計画）を状態（実行中・エラー・待機中・完了）付きの行で並べ、詳細を折りたためる。",
    ref: "shadcn/ui Trace",
    tags: ["chat", "ai", "agent", "trace"],
    aliases: [
      "トレース",
      "作業の経過",
      "思考の過程",
      "ツール呼び出し",
      "エージェントのステップ",
      "実行ログ",
      "reasoning",
      "tool call",
    ],
  },
  {
    name: "Select",
    title: "選択リスト（ボタンから開くリストボックス）",
    purpose:
      "ネイティブの select では作れない見た目・グループ見出し・説明付きの選択肢を持つ選択リスト。矢印キー・Home / End・文字での先頭一致・Esc に対応し、name でフォーム送信にも値が届く。",
    ref: "shadcn/ui Select, WAI-ARIA APG Select-Only Combobox",
    tags: ["form", "select", "listbox"],
    aliases: [
      "セレクト",
      "セレクトボックス",
      "プルダウン",
      "ドロップダウン選択",
      "リストボックス",
      "選択肢",
      "combobox",
    ],
  },
  {
    name: "Label",
    title: "ラベル（必須表示・無効表示付き）",
    purpose:
      "入力欄に htmlFor で結び付けるラベル。必須の「*」は読み上げでは「必須」と伝え、無効な項目は薄く表示する。",
    ref: "shadcn/ui Label",
    tags: ["form", "label"],
    aliases: ["ラベル", "項目名", "必須マーク", "label"],
  },
  {
    name: "Item",
    title: "汎用の行（メディア・タイトル・説明・操作）",
    purpose:
      "アイコンや画像・タイトル・説明・右端の操作を 1 行に並べる。設定項目・メンバー・ファイルの一覧に使い、行全体をリンクにもできる。",
    ref: "shadcn/ui Item",
    tags: ["layout", "item", "list"],
    aliases: [
      "アイテム",
      "行",
      "設定項目",
      "リストの行",
      "メンバー一覧",
      "ファイル一覧",
    ],
  },
  {
    name: "Direction",
    title: "文字の向き（ltr / rtl）の Provider",
    purpose:
      "アプリ全体に文字の向き（左から右 / 右から左）を伝え、矢印キーの左右を向きに合わせて読み替える。必要なら <html dir> も合わせる。",
    ref: "shadcn/ui Direction",
    tags: ["i18n", "rtl", "direction"],
    aliases: [
      "文字の向き",
      "RTL",
      "右から左",
      "アラビア語",
      "ヘブライ語",
      "dir",
      "DirectionProvider",
      "多言語",
    ],
  },
  {
    name: "Questionnaire",
    title: "アンケート・問診フォーム（1 問ずつ進む）",
    purpose:
      "単一選択・複数選択・自由記述の設問を 1 問ずつ進めるアンケート。必須・スキップ・条件付きの設問・独自の検査・キー 1 つでの回答・進み具合の表示に対応する。",
    ref: "shadcn/ui Questionnaire, Typeform",
    tags: ["form", "survey", "questionnaire", "wizard"],
    aliases: [
      "アンケート",
      "問診",
      "ヒアリングシート",
      "質問フォーム",
      "1問ずつ",
      "診断",
      "条件分岐",
      "survey",
    ],
  },
  {
    name: "VisuallyHidden",
    title: "視覚的に隠すテキスト（読み上げ専用・AccessibleIcon）",
    purpose:
      "画面には出さず読み上げにだけ伝える文字と、アイコンに読み上げ名を添える AccessibleIcon。",
    ref: "Radix UI VisuallyHidden, Radix UI AccessibleIcon, Mantine VisuallyHidden, Chakra UI VisuallyHidden",
    tags: ["utility", "a11y", "screen-reader"],
    aliases: [
      "VisuallyHidden",
      "AccessibleIcon",
      "sr-only",
      "読み上げ専用",
      "スクリーンリーダー",
    ],
  },
  {
    name: "Portal",
    title: "ポータル（別の場所へ描画・ClientOnly）",
    purpose:
      "中身を body や指定要素へ描画する Portal と、ブラウザでだけ描画する ClientOnly。",
    ref: "Radix UI Portal, Material UI Portal, Material UI NoSsr, Chakra UI Portal, Chakra UI ClientOnly",
    tags: ["utility", "portal", "ssr"],
    aliases: [
      "Portal",
      "ClientOnly",
      "NoSsr",
      "ポータル",
      "クライアント限定描画",
    ],
    portal: true,
  },
  {
    name: "Slot",
    title: "Slot（asChild で子要素に props を合成）",
    purpose:
      "子要素に props・ref を合成する Slot と、mergeProps・composeRefs・状態を data 属性で出す DataInteractive。",
    ref: "Radix UI Slot, Base UI mergeProps, Base UI useRender, Headless UI DataInteractive",
    tags: ["utility", "slot", "composition"],
    aliases: [
      "Slot",
      "asChild",
      "mergeProps",
      "composeRefs",
      "DataInteractive",
      "props 合成",
    ],
  },
  {
    name: "FocusTrap",
    title: "フォーカストラップ（Tab を範囲内に閉じ込める）",
    purpose:
      "ダイアログなどの中で Tab フォーカスを循環させ、閉じたら元の要素へ戻す。",
    ref: "Mantine FocusTrap, Chakra UI FocusLock",
    tags: ["utility", "focus", "a11y"],
    aliases: ["FocusTrap", "FocusLock", "getFocusable", "フォーカス制御"],
  },
  {
    name: "ClickAwayListener",
    title: "外側クリック検知（ClickAwayListener / useClickAway）",
    purpose: "要素の外側を押したことを知らせ、メニューやポップアップを閉じる。",
    ref: "Material UI ClickAwayListener, Mantine useClickOutside",
    tags: ["utility", "click-outside", "hook"],
    aliases: [
      "ClickAwayListener",
      "useClickAway",
      "useClickOutside",
      "外側クリック",
    ],
  },
  {
    name: "Transition",
    title: "表示切り替えアニメーション（Transition・Collapse）",
    purpose:
      "mounted に合わせて enter / leave を流すプリセット付き Transition と、高さを動かす Collapse。",
    ref: "Headless UI Transition, Material UI Fade, Material UI Grow, Material UI Slide, Material UI Zoom, Material UI Collapse, Mantine Transition, Mantine Collapse",
    tags: ["effect", "transition", "animation"],
    aliases: [
      "Transition",
      "Collapse",
      "Fade",
      "トランジション",
      "開閉アニメーション",
    ],
  },
  {
    name: "ValidatedForm",
    title: "検証付きフォーム（制約検証・サーバーエラー表示）",
    purpose:
      "ブラウザ標準の制約検証を使い、理由ごとの日本語エラーとサーバーエラーを欄ごとに出すフォーム。",
    ref: "Radix UI Form, Base UI Form, daisyUI Validator",
    tags: ["form", "validation"],
    aliases: [
      "ValidatedForm",
      "FormMessage",
      "ValidatorInput",
      "Validator",
      "フォーム検証",
      "入力チェック",
    ],
  },
  {
    name: "CheckboxGroup",
    title: "チェックボックス群（すべて選択・不確定状態）",
    purpose:
      "親の「すべて選択」が一部選択で不確定になるチェックボックスのまとまり。",
    ref: "Base UI CheckboxGroup, HeroUI CheckboxGroup, Chakra UI Checkbox",
    tags: ["form", "checkbox", "group"],
    aliases: ["CheckboxGroup", "すべて選択", "indeterminate", "一括選択"],
  },
  {
    name: "Meter",
    title: "メーター（容量・スコアの量表示）",
    purpose: "最小・最大・注意域を持つ量の表示（進捗ではなく現在量）。",
    ref: "Base UI Meter, HeroUI Meter",
    tags: ["feedback", "meter"],
    aliases: ["Meter", "メーター", "ゲージ", "使用量"],
  },
  {
    name: "Autocomplete",
    title: "入力補完（自由入力＋候補）",
    purpose:
      "自由に入力でき、入力に合う候補を出す欄（選んでも値はただの文字列）。",
    ref: "Base UI Autocomplete, Ant Design AutoComplete, Mantine Autocomplete, HeroUI Autocomplete",
    tags: ["form", "autocomplete", "combobox"],
    aliases: [
      "Autocomplete",
      "AutoComplete",
      "入力補完",
      "サジェスト",
      "候補入力",
    ],
  },
  {
    name: "Listbox",
    title: "リストボックス（常時表示の選択リスト）",
    purpose:
      "開閉しない単一・複数選択のリスト（矢印・先頭文字ジャンプ・見出しグループ）。",
    ref: "Headless UI Listbox, HeroUI ListBox, Chakra UI Listbox",
    tags: ["form", "listbox", "select"],
    aliases: ["Listbox", "ListBox", "選択リスト", "一覧から選択"],
  },
  {
    name: "IconButton",
    title: "アイコンボタン（閉じるボタン・素のボタン）",
    purpose:
      "aria-label 必須のアイコンだけのボタンと、×の CloseButton、見た目を持たない UnstyledButton。",
    ref: "Mantine ActionIcon, Mantine CloseButton, Mantine UnstyledButton, HeroUI CloseButton, Chakra UI IconButton, Material UI IconButton, Material UI ButtonBase",
    tags: ["action", "button", "icon"],
    aliases: [
      "IconButton",
      "ActionIcon",
      "CloseButton",
      "UnstyledButton",
      "ButtonBase",
      "アイコンボタン",
    ],
  },
  {
    name: "FileInput",
    title: "ファイル選択欄（選択名表示・任意ボタンから選択）",
    purpose:
      "見た目を整えたファイル選択欄（名前・サイズ表示とクリア）と、任意のボタンから選ぶ FileButton。",
    ref: "Mantine FileInput, Mantine FileButton, daisyUI File Input",
    tags: ["form", "file", "upload"],
    aliases: [
      "FileInput",
      "FileButton",
      "File Input",
      "ファイル選択",
      "アップロード",
    ],
  },
  {
    name: "DownloadTrigger",
    title: "ダウンロードボタン（文字列・Blob・非同期生成）",
    purpose:
      "文字列・Blob・非同期関数から作ったデータを押すとファイルとして保存させるボタン。",
    ref: "Chakra UI Download Trigger",
    tags: ["action", "download", "file"],
    aliases: ["DownloadTrigger", "ダウンロード", "ファイル保存", "CSV 出力"],
  },
  {
    name: "Burger",
    title: "ハンバーガーボタン（≡ ⇔ × アニメーション）",
    purpose:
      "開閉状態に合わせて三本線と×が入れ替わる、aria-expanded 付きのメニューボタン。",
    ref: "Mantine Burger",
    tags: ["navigation", "menu", "button"],
    aliases: ["Burger", "ハンバーガーメニュー", "メニューボタン", "hamburger"],
  },
  {
    name: "Spacer",
    title:
      "余白・はみ出し・中央配置・折り返し（Spacer・Bleed・AbsoluteCenter・Wrap）",
    purpose:
      "余白を空ける Spacer、親の余白をはみ出す Bleed、親の中央に重ねる AbsoluteCenter、折り返し並べの Wrap。",
    ref: "Mantine Space, HeroUI Spacer, Chakra UI Spacer, Chakra UI Bleed, Chakra UI AbsoluteCenter, Chakra UI Wrap",
    tags: ["layout", "spacer", "spacing"],
    aliases: ["Spacer", "Space", "Bleed", "AbsoluteCenter", "Wrap", "余白"],
  },
  {
    name: "Show",
    title: "条件・繰り返し描画（Show・For）",
    purpose:
      "when / fallback で条件つきに描く Show と、配列を key 付きで描き空なら fallback を出す For。",
    ref: "Chakra UI Show, Chakra UI For",
    tags: ["utility", "conditional", "list"],
    aliases: ["Show", "For", "条件描画", "繰り返し描画"],
  },
  {
    name: "SkipNav",
    title: "本文へスキップ（Skip Nav）",
    purpose:
      "キーボード利用者がメニューを飛ばして本文へ移れる、フォーカス時だけ見えるリンクと飛び先。",
    ref: "Chakra UI Skip Nav",
    tags: ["navigation", "a11y", "skip-link"],
    aliases: [
      "SkipNavLink",
      "SkipNavContent",
      "Skip Nav",
      "スキップリンク",
      "本文へスキップ",
    ],
  },
  {
    name: "LinkOverlay",
    title: "カード全体リンク（LinkBox・LinkOverlay）",
    purpose:
      "カード全体を押せるリンクにしつつ、中のボタンや別リンクも押せるようにする。",
    ref: "Chakra UI LinkBox, Chakra UI LinkOverlay",
    tags: ["navigation", "link", "card"],
    aliases: ["LinkBox", "LinkOverlay", "カードリンク", "クリッカブルカード"],
  },
  {
    name: "Indicator",
    title: "件数バッジ・角の点（Indicator・リボン）",
    purpose:
      "子要素の角に件数や点を重ねる表示（99+・0 非表示・処理中の波紋）と、カードの角に掛ける Ribbon。",
    ref: "Mantine Indicator, Material UI Badge, daisyUI Indicator, Chakra UI Float, Ant Design Badge, Ant Design Badge.Ribbon, HeroUI Badge",
    tags: ["display", "badge", "indicator"],
    aliases: [
      "Indicator",
      "Badge",
      "Ribbon",
      "Float",
      "未読バッジ",
      "件数バッジ",
    ],
  },
  {
    name: "StatusDot",
    title: "ステータス表示（色付きの点とラベル）",
    purpose:
      "オンライン・離席中・取り込み中などの状態を色付きの点とラベルで示す。",
    ref: "daisyUI Status, Chakra UI Status",
    tags: ["display", "status"],
    aliases: ["StatusDot", "Status", "オンライン表示", "在席状態"],
  },
  {
    name: "ToggleTip",
    title: "トグルチップ（押して開く情報ヒント）",
    purpose:
      "ⓘボタンを押すと補足説明を開閉し、Esc・外側クリックで閉じるヒント（aria-live で読み上げ）。",
    ref: "Chakra UI Toggle Tip",
    tags: ["overlay", "tooltip", "help"],
    aliases: [
      "ToggleTip",
      "Toggle Tip",
      "トグルチップ",
      "情報ヒント",
      "ヘルプアイコン",
    ],
  },
  {
    name: "Overlay",
    title: "オーバーレイ（半透明の幕・背景ぼかし）",
    purpose:
      "画面や親要素を覆う半透明の幕（色・ぼかし・クリックで閉じる・スクロールロック）。",
    ref: "Material UI Backdrop, Mantine Overlay",
    tags: ["overlay", "backdrop"],
    aliases: ["Overlay", "Backdrop", "オーバーレイ", "バックドロップ", "幕"],
  },
  {
    name: "Paper",
    title: "ペーパー（影・枠線・角丸を選べる面）",
    purpose:
      "影の段階・枠線・角丸・余白を選べる、カードやパネルの土台になる面。",
    ref: "Material UI Paper, Mantine Paper, HeroUI Surface",
    tags: ["layout", "surface", "card"],
    aliases: ["Paper", "Surface", "ペーパー", "面", "elevation"],
  },
  {
    name: "ThemeIcon",
    title: "色付き枠のアイコン（ThemeIcon）",
    purpose:
      "塗り・薄塗り・枠線・グラデーションの色付き枠にアイコンを入れて目立たせる。",
    ref: "Mantine ThemeIcon",
    tags: ["display", "icon"],
    aliases: [
      "ThemeIcon",
      "アイコン枠",
      "フィーチャーアイコン",
      "gradient icon",
    ],
  },
  {
    name: "DateField",
    title: "区切り入力の日付・時刻欄（DateField / TimeField）",
    purpose:
      "年／月／日・時／分／秒を区切りごとに数字や矢印キーで入力し、桁が埋まると次へ進む日付・時刻の入力欄（min／max、12／24 時間）。",
    ref: "HeroUI DateField, HeroUI TimeField, Mantine DateInput, Mantine TimeInput",
    tags: ["form", "date", "time", "input"],
    aliases: [
      "DateField",
      "TimeField",
      "DateInput",
      "TimeInput",
      "日付入力",
      "時刻入力",
    ],
  },
  {
    name: "DateTimePicker",
    title: "日時ピッカー（日付＋時刻のポップアップ）",
    purpose:
      "ボタンからカレンダーと時・分の選択を開き、「決定」で日付と時刻をまとめて確定する日時ピッカー。",
    ref: "Mantine DateTimePicker",
    tags: ["form", "date", "time", "picker"],
    aliases: ["DateTimePicker", "日時選択", "日付と時刻", "予約日時"],
    extra: ["Calendar"],
  },
  {
    name: "PeriodPicker",
    title: "週・四半期ピッカー（WeekPicker / QuarterPicker）",
    purpose:
      "ISO 週番号付きのカレンダーで週を選び、会計年度の始まり月に合わせて四半期を選ぶ期間ピッカー。",
    ref: "Mantine WeekPicker, Mantine QuarterPicker",
    tags: ["form", "date", "period", "picker"],
    aliases: [
      "WeekPicker",
      "QuarterPicker",
      "週選択",
      "四半期",
      "週番号",
      "会計年度",
    ],
  },
  {
    name: "TimeGrid",
    title: "予約枠の時刻グリッド（TimeGrid / TimeValue）",
    purpose:
      "開始・終了・間隔から時刻ボタンを並べ、埋まっている枠を除いて 1 つ選ぶ予約枠の選択と時刻の表示。",
    ref: "Mantine TimeGrid, Mantine TimeValue",
    tags: ["form", "time", "booking", "grid"],
    aliases: ["TimeGrid", "TimeValue", "予約枠", "時間枠", "時刻ボタン"],
  },
  {
    name: "MiniCalendar",
    title: "日付ストリップ（数日ぶんを横 1 列）",
    purpose:
      "数日ぶんの日付を横 1 列に並べ、前後送りと矢印キーで日付を切り替えるミニカレンダー。",
    ref: "Mantine MiniCalendar",
    tags: ["form", "date", "calendar"],
    aliases: ["MiniCalendar", "日付ストリップ", "週表示", "日付切り替え"],
  },
  {
    name: "ColorArea",
    title: "彩度・明度エリアと色相・不透明度スライダー",
    purpose:
      "彩度×明度の 2 次元つまみと色相・不透明度のスライダーで色を選び、HSV／HEX の変換関数も備えたカラーピッカーの部品。",
    ref: "HeroUI ColorArea, HeroUI ColorSlider, Mantine HueSlider, Mantine AlphaSlider, Mantine ColorInput",
    tags: ["form", "color", "slider"],
    aliases: [
      "ColorArea",
      "HueSlider",
      "AlphaSlider",
      "ColorSlider",
      "色相",
      "不透明度",
    ],
  },
  {
    name: "ColorSwatch",
    title: "色見本と色の選択（ColorSwatch / ColorSwatchPicker）",
    purpose:
      "透明部分をチェッカー柄で見せる色見本と、見本の中から 1 色を選ぶ radiogroup。",
    ref: "Mantine ColorSwatch, Chakra UI Color Swatch, HeroUI ColorSwatchPicker",
    tags: ["form", "color", "swatch"],
    aliases: [
      "ColorSwatch",
      "ColorSwatchPicker",
      "色見本",
      "スウォッチ",
      "パレット",
    ],
  },
  {
    name: "TagGroup",
    title: "選択・削除できるタグ群",
    purpose:
      "単一／複数選択と、× ボタンや Backspace／Delete での削除・矢印キーでの移動に対応したタグの並び。",
    ref: "HeroUI TagGroup, Ant Design Tag.CheckableTag",
    tags: ["form", "tags", "selection"],
    aliases: [
      "TagGroup",
      "CheckableTag",
      "タグ選択",
      "フィルタータグ",
      "チップ群",
    ],
  },
  {
    name: "JsonInput",
    title: "JSON 入力欄（検証・整形・圧縮）",
    purpose:
      "ぼかし時に JSON を検証して誤りの行を示し、整形・圧縮ボタンとぼかし時の自動整形を備えた複数行の入力欄。",
    ref: "Mantine JsonInput",
    tags: ["form", "json", "textarea", "code"],
    aliases: ["JsonInput", "JSON 入力", "JSON 整形", "設定エディタ"],
  },
  {
    name: "MaskInput",
    title: "書式付き入力（郵便番号・電話番号のマスク）",
    purpose:
      "「999-9999」などの書式に合わせて区切りを差し込み、全角・貼り付けにも対応してカーソル位置を保つ入力欄。",
    ref: "Mantine MaskInput, Mantine MaskedDateInput",
    tags: ["form", "input", "mask"],
    aliases: [
      "MaskInput",
      "MaskedDateInput",
      "applyMask",
      "入力マスク",
      "郵便番号",
      "書式入力",
    ],
  },
  {
    name: "PhoneInput",
    title: "国番号付き電話番号入力（E.164 変換）",
    purpose:
      "国・地域を選んで国内の書き方のまま電話番号を入れ、E.164 形式（+81…）へ変換して受け取る入力欄。",
    ref: "Mantine PhoneInput",
    tags: ["form", "phone", "input"],
    aliases: ["PhoneInput", "電話番号", "国番号", "E.164", "国際電話"],
  },
  {
    name: "AngleSlider",
    title: "角度スライダー（円形）",
    purpose:
      "円の周りのつまみをドラッグ・矢印キーで動かし、刻みや目盛りに合わせて 0〜359° の角度を選ぶスライダー。",
    ref: "Mantine AngleSlider",
    tags: ["form", "slider", "angle"],
    aliases: ["AngleSlider", "角度", "回転", "方位", "ダイヤル"],
  },
  {
    name: "OverflowList",
    title: "はみ出しを「+N」にまとめる一覧",
    purpose:
      "幅に収まるだけ項目を並べ、残りを「+N」ボタンにまとめて押すと一覧で見せる 1 行のリスト。",
    ref: "Mantine OverflowList",
    tags: ["layout", "list", "overflow"],
    aliases: ["OverflowList", "+N", "もっと見る", "はみ出し", "省略表示"],
  },
  {
    name: "RollingNumber",
    title: "回転して切り替わる数字（オドメーター）",
    purpose:
      "桁ごとに数字が縦に回って変わる 3 桁区切りの数値表示（読み上げは 1 回、reduced-motion で即時切り替え）。",
    ref: "Mantine RollingNumber, Magic UI Number Ticker",
    tags: ["display", "number", "animation"],
    aliases: [
      "RollingNumber",
      "NumberTicker",
      "オドメーター",
      "数字アニメーション",
      "カウンター",
    ],
  },
  {
    name: "FormatNumber",
    title: "数値・データ量の書式表示（FormatNumber / FormatByte）",
    purpose:
      "Intl で通貨・パーセント・短縮表記の数値を表示し、10 進／2 進のデータ量（KB／MiB）も整形する。",
    ref: "Mantine NumberFormatter, Chakra UI Format Number, Chakra UI Format Byte",
    tags: ["display", "number", "format"],
    aliases: [
      "FormatNumber",
      "FormatByte",
      "NumberFormatter",
      "数値書式",
      "ファイルサイズ",
      "通貨表示",
    ],
  },
  {
    name: "ChoiceCard",
    title: "カード型の選択肢（チェックボックスカード・ラジオカード）",
    purpose:
      "説明・アイコン・価格を 1 枚に収めたカード全体を押して選ぶ複数選択／単一選択（矢印キー対応）。",
    ref: "Chakra UI Checkbox Card / Radio Card, HeroUI Checkbox / Radio",
    tags: ["form", "checkbox", "radio", "card"],
    aliases: [
      "CheckboxCard",
      "RadioCardGroup",
      "Checkbox Card",
      "Radio Card",
      "プラン選択",
      "選択カード",
    ],
  },
  {
    name: "FilterGroup",
    title: "フィルターボタン群（選ぶと他が隠れる）",
    purpose:
      "1 つ選ぶと選んだボタンと解除ボタンだけが残り、解除で全部に戻る絞り込みボタン群。",
    ref: "daisyUI Filter",
    tags: ["form", "filter", "radio"],
    aliases: ["Filter", "フィルター", "絞り込み", "カテゴリ選択"],
  },
  {
    name: "Swap",
    title: "スワップ（2 つの中身を切り替えるトグル）",
    purpose:
      "押すたびに 2 つの中身を回転・反転・フェードで入れ替える aria-pressed のトグルボタン。",
    ref: "daisyUI Swap",
    tags: ["action", "toggle", "animation"],
    aliases: [
      "Swap",
      "スワップ",
      "アイコン切り替え",
      "ミュート",
      "昼夜切り替え",
    ],
  },
  {
    name: "Mask",
    title: "マスク（形で切り抜き）",
    purpose:
      "画像や要素をスクワークル・円・六角形・ハート・星などの形で切り抜く入れ物。",
    ref: "daisyUI Mask",
    tags: ["display", "mask", "image"],
    aliases: ["Mask", "マスク", "切り抜き", "クリップパス", "squircle"],
  },
  {
    name: "RingProgress",
    title: "リング進捗（複数区間・半円ゲージ・アニメーション）",
    purpose:
      "内訳を積む円形の進捗、半円ゲージ、値の変化を滑らかに動かす % 表示の 3 種。",
    ref: "Mantine RingProgress / SemiCircleProgress, daisyUI Radial progress, Magic UI Animated Circular Progress Bar",
    tags: ["feedback", "progress", "chart"],
    aliases: [
      "RingProgress",
      "SemiCircleProgress",
      "AnimatedCircularProgress",
      "Radial progress",
      "円グラフ進捗",
      "半円ゲージ",
    ],
  },
  {
    name: "NavigationProgress",
    title: "ナビゲーションプログレス（画面上端の読み込みバー）",
    purpose:
      "start / increment / complete の命令的 API と React 状態の両方で動く、トリクル付きの上端読み込みバー。",
    ref: "Mantine NavigationProgress, nprogress",
    tags: ["feedback", "progress", "loading"],
    aliases: [
      "NavigationProgress",
      "nprogress",
      "読み込みバー",
      "ページ遷移",
      "トップローディングバー",
    ],
  },
  {
    name: "FloatingIndicator",
    title:
      "フローティングインジケーター（滑って動く選択背景・アニメーションタブ）",
    purpose:
      "選択中の要素の位置へ背景や下線が滑って動く仕組みと、それを使ったタブ。",
    ref: "Mantine FloatingIndicator, Aceternity UI Animated Tabs",
    tags: ["navigation", "tabs", "animation"],
    aliases: [
      "FloatingIndicator",
      "AnimatedTabs",
      "Animated Tabs",
      "スライドするタブ",
      "インジケーター",
    ],
  },
  {
    name: "FloatingWindow",
    title: "浮動ウィンドウ（ドラッグで移動）",
    purpose:
      "タイトルバーのドラッグや矢印キーで動かせ、画面内に収まり、最小化・Esc で閉じられる浮動ウィンドウ。",
    ref: "Mantine FloatingWindow",
    tags: ["overlay", "window", "draggable"],
    aliases: [
      "FloatingWindow",
      "浮動ウィンドウ",
      "ドラッグできるパネル",
      "フローティングパネル",
    ],
    portal: true,
  },
  {
    name: "Notification",
    title: "通知カードと通知システム（右上の通知・上部メッセージ）",
    purpose:
      "色・アイコン・読み込み中を持つ通知カードと、位置指定・自動消去・更新・message() ができる通知の Provider とフック。",
    ref: "Mantine Notification / Notifications, Ant Design notification / message",
    tags: ["feedback", "notification", "toast"],
    aliases: [
      "Notification",
      "NotificationsProvider",
      "useNotifications",
      "notification",
      "message",
      "通知",
    ],
    portal: true,
  },
  {
    name: "UploadList",
    title: "アップロード一覧（進捗・再試行・サムネイル）",
    purpose:
      "アップロード中のファイルを進捗バー・成功／失敗・再試行・削除・画像サムネイル付きで並べる一覧。",
    ref: "Ant Design Upload (file list / picture / picture-card)",
    tags: ["display", "upload", "file"],
    aliases: [
      "UploadList",
      "Upload",
      "ファイル一覧",
      "アップロード進捗",
      "picture card",
    ],
  },
  {
    name: "ImageList",
    title: "イメージリスト（画像タイル一覧）",
    purpose:
      "画像を standard / quilted / woven / masonry のタイル状に並べ、タイトルバーを付ける一覧。",
    ref: "Material UI Image List",
    tags: ["display", "image", "gallery"],
    aliases: [
      "ImageList",
      "Image List",
      "画像一覧",
      "ギャラリー",
      "キルト",
      "メイソンリー",
    ],
  },
  {
    name: "BackgroundImage",
    title: "背景画像の枠（オーバーレイ付き）",
    purpose:
      "背景画像の上に見出しやボタンを重ね、暗幕・角丸・読み込み失敗時の背景色を指定できる枠。",
    ref: "Mantine BackgroundImage, Mantine Overlay",
    tags: ["layout", "image", "hero"],
    aliases: ["BackgroundImage", "背景画像", "ヒーロー", "オーバーレイ"],
  },
  {
    name: "EmojiPicker",
    title: "絵文字ピッカー",
    purpose:
      "カテゴリタブ・日本語／英語キーワード検索・最近使った・矢印キー移動を備えた絵文字の選択パネル。",
    ref: "Mantine EmojiPicker, emoji-mart",
    tags: ["form", "emoji", "picker"],
    aliases: [
      "EmojiPicker",
      "Emoji Picker",
      "絵文字",
      "えもじ",
      "リアクション",
    ],
  },
  {
    name: "RichTextEditor",
    title: "リッチテキストエディター（簡易）",
    purpose:
      "contentEditable とツールバーで太字・見出し・リスト・引用・リンクを付け、サニタイズした HTML を返す簡易エディター。",
    ref: "Mantine RichTextEditor, Tiptap",
    tags: ["form", "editor", "richtext"],
    aliases: [
      "React リッチテキスト エディタ マークダウン プレビュー",
      "WYSIWYG エディタ 太字 リンク",
      "文章 エディタ ツールバー",
      "RichTextEditor",
      "Rich Text Editor",
      "WYSIWYG",
      "リッチテキスト",
      "sanitizeHtml",
    ],
  },
  {
    name: "Prose",
    title: "Prose（Markdown 本文の文字組み）",
    purpose:
      "Markdown 由来の HTML に見出し・リスト・表・コードなどの読みやすい文字組みをスコープ付きで付ける入れ物。",
    ref: "Chakra UI Prose, Tailwind CSS Typography",
    tags: ["text", "typography", "markdown"],
    aliases: [
      "Prose",
      "Typography plugin",
      "prose",
      "文字組み",
      "Markdown 表示",
    ],
  },
  {
    name: "RadarChart",
    title: "レーダーチャート（複数系列・目盛り多角形）",
    purpose:
      "複数の指標を放射状の軸に取り、系列ごとの多角形で比べる。凡例で系列を切り替え、←→ で軸ごとの値を確認できる。",
    ref: "Mantine RadarChart, Recharts RadarChart",
    tags: ["chart", "radar", "svg"],
    aliases: [
      "レーダーチャート",
      "クモの巣グラフ",
      "RadarChart",
      "radar chart",
      "能力比較",
    ],
  },
  {
    name: "ScatterChart",
    title: "散布図・バブルチャート",
    purpose:
      "2 つの量の関係を点で描く散布図と、3 つ目の量を円の面積で表すバブルチャート。ホバー・←→ で点の値を表示する。",
    ref: "Mantine ScatterChart, Mantine BubbleChart, Recharts ScatterChart",
    tags: ["chart", "scatter", "bubble"],
    aliases: [
      "散布図",
      "バブルチャート",
      "ScatterChart",
      "BubbleChart",
      "相関",
    ],
  },
  {
    name: "FunnelChart",
    title: "ファネルチャート（段ごとの件数と通過率）",
    purpose:
      "段階ごとに減っていく件数を漏斗の形で描き、最初の段・前の段からの通過率を添える。",
    ref: "Mantine FunnelChart, Recharts FunnelChart",
    tags: ["chart", "funnel", "conversion"],
    aliases: [
      "ファネル",
      "漏斗グラフ",
      "FunnelChart",
      "コンバージョン",
      "通過率",
    ],
  },
  {
    name: "Sparkline",
    title: "スパークライン（小さな推移グラフ）",
    purpose:
      "表やカードに置く軸のない小さな線・面グラフ。増減で色を変え、最後の点を強調する。",
    ref: "Mantine Sparkline, Material UI X SparkLineChart",
    tags: ["chart", "sparkline", "trend"],
    aliases: ["スパークライン", "ミニグラフ", "Sparkline", "トレンド", "推移"],
  },
  {
    name: "GaugeChart",
    title: "ゲージ・同心円棒・ブレットチャート",
    purpose:
      "針と色帯で現在値を示すゲージ、同心円の棒で比べる RadialBarChart、目標線と評価帯を持つ BulletChart。",
    ref: "Mantine GaugeChart, Mantine RadialBarChart, Mantine BulletChart",
    tags: ["chart", "gauge", "kpi"],
    aliases: [
      "ゲージ",
      "メーター",
      "GaugeChart",
      "RadialBarChart",
      "BulletChart",
      "目標達成",
    ],
  },
  {
    name: "Treemap",
    title: "ツリーマップ・ワッフルチャート",
    purpose:
      "全体に占める大きさを長方形の面積で並べる squarified ツリーマップと、10×10 の升目で割合を示すワッフルチャート。",
    ref: "Mantine Treemap, Mantine WaffleChart, d3-hierarchy treemapSquarify",
    tags: ["chart", "treemap", "proportion"],
    aliases: [
      "ツリーマップ",
      "ワッフルチャート",
      "Treemap",
      "WaffleChart",
      "構成比",
    ],
  },
  {
    name: "SankeyChart",
    title: "サンキー図（流量の内訳）",
    purpose:
      "ノード間の流量を太さで表すサンキー図。列配置の計算を自前で行い、←→ で流れごとの値を確認できる。",
    ref: "Mantine SankeyChart, d3-sankey",
    tags: ["chart", "sankey", "flow"],
    aliases: [
      "サンキー図",
      "サンキーダイアグラム",
      "SankeyChart",
      "流入経路",
      "フロー図",
    ],
  },
  {
    name: "SunburstChart",
    title: "サンバースト図・円グラフ",
    purpose:
      "階層データを同心のドーナツで描くサンバースト図と、割合を扇形で描く円グラフ。中央や凡例に値と割合を出す。",
    ref: "Mantine SunburstChart, Mantine PieChart, Recharts PieChart",
    tags: ["chart", "sunburst", "pie"],
    aliases: [
      "サンバースト",
      "円グラフ",
      "SunburstChart",
      "PieChart",
      "階層グラフ",
    ],
  },
  {
    name: "CandlestickChart",
    title: "ローソク足チャート（OHLC）",
    purpose:
      "始値・高値・安値・終値をローソク足で描き、陽線は中抜き・陰線は塗りで区別する。←→ で日ごとの 4 本値と前日比を表示。",
    ref: "Mantine CandlestickChart, TradingView Lightweight Charts",
    tags: ["chart", "candlestick", "finance"],
    aliases: [
      "ローソク足",
      "株価チャート",
      "CandlestickChart",
      "OHLC",
      "四本値",
    ],
  },
  {
    name: "BarsList",
    title: "ランキング横棒リスト（値と割合）",
    purpose:
      "名前の背後に横棒を敷いたランキング風の一覧。値の大きい順に並べ、値と全体に占める割合を出す。",
    ref: "Mantine BarsList, Tremor BarList",
    tags: ["chart", "list", "ranking"],
    aliases: ["バーリスト", "ランキング", "BarsList", "BarList", "参照元一覧"],
  },
  {
    name: "MatrixChart",
    title: "行列ヒートマップ（行 × 列の色付き表）",
    purpose:
      "行 × 列の値を色の濃さで並べ、凡例と升目の値を表示する。矢印キーで升目ごとの値を確認できる。",
    ref: "Mantine MatrixChart, Mantine Heatmap, Nivo HeatMap",
    tags: ["chart", "heatmap", "matrix"],
    aliases: ["ヒートマップ", "行列", "MatrixChart", "Heatmap", "曜日×時間帯"],
  },
  {
    name: "AreaChart",
    title: "面グラフ・複合グラフ（積み上げ・100%）",
    purpose:
      "重ね・積み上げ・100% 積み上げ・グラデーションの面グラフと、棒・線・面を 1 つの軸に重ねる複合グラフ。",
    ref: "Mantine AreaChart, Mantine CompositeChart, Recharts ComposedChart",
    tags: ["chart", "area", "composite"],
    aliases: [
      "面グラフ",
      "積み上げグラフ",
      "AreaChart",
      "CompositeChart",
      "複合グラフ",
    ],
  },
  {
    name: "WeekSchedule",
    title: "日・週の予定表と予定一覧",
    purpose:
      "時間軸に予定を並べる日表示・週表示（重なりは列に分け、現在時刻線付き）と、日ごとの予定一覧。",
    ref: "Mantine Schedule DayView / WeekView / AgendaView, FullCalendar timeGridWeek",
    tags: ["display", "schedule", "calendar"],
    aliases: [
      "週間スケジュール",
      "タイムテーブル",
      "DayView",
      "WeekView",
      "AgendaView",
      "Schedule",
    ],
  },
  {
    name: "ResourceSchedule",
    title: "資源ごとの予定表（会議室・担当者 × 時間）",
    purpose:
      "人・部屋・設備ごとに 1 行、横に時間を取って予定を並べる。重なりは段に分け、空き枠から予約できる。",
    ref: "Mantine ResourcesSchedule, Mantine ResourcesDayView, FullCalendar resourceTimeline",
    tags: ["display", "schedule", "resource"],
    aliases: [
      "会議室予約",
      "リソーススケジュール",
      "ResourcesSchedule",
      "ResourcesDayView",
      "シフト表",
    ],
  },
  {
    name: "YearCalendar",
    title: "年間カレンダー（12 か月表示）",
    purpose:
      "12 か月の小さな月を並べた年表示。予定のある日に印を付け、日付を押して選び、矢印キーで日・月・年を移る。",
    ref: "Mantine Schedule YearView, Mantine YearPicker",
    tags: ["display", "calendar", "year"],
    aliases: [
      "年間カレンダー",
      "年表示",
      "YearView",
      "年間予定",
      "year calendar",
    ],
  },
  {
    name: "CodeDiff",
    title: "コード差分表示（並列・統合）",
    purpose:
      "2 つのコードの行差分を LCS で求め、並べて表示・まとめて表示を切り替えて、行番号と追加・削除の色で見せる。",
    ref: "Mantine Diff, Magic UI Code Comparison",
    tags: ["display", "diff", "code"],
    aliases: [
      "差分",
      "ディフ",
      "CodeDiff",
      "Diff",
      "Code Comparison",
      "diffLines",
    ],
  },
  {
    name: "GradientText",
    title:
      "グラデーション文字（流れる色・オーロラ・光沢・文字ごとの色・光の帯・曲線縞）",
    purpose:
      "見出しの文字を流れるグラデーション・オーロラ風の色の揺らぎ・横切る光・文字ごとに変わる色・一度走る光の帯・文字の形に切り抜いた曲線縞で飾る。",
    ref: "Magic UI Animated Gradient Text, Magic UI Aurora Text, Magic UI Animated Shiny Text, Magic UI Dia Text Reveal, Aceternity Colourful Text, Aceternity Canvas Text",
    tags: ["text", "gradient", "animation", "effect"],
    aliases: [
      "グラデーション文字",
      "AnimatedGradientText",
      "AuroraText",
      "ShinyText",
      "ColourfulText",
      "DiaTextReveal",
      "StripedText",
      "Animated Shiny Text",
      "Canvas Text",
    ],
  },
  {
    name: "TextAnimate",
    title: "文字の順次アニメーション（文字・単語・行ごとに出現）",
    purpose:
      "文字・単語・行ごとに fade・blur・slide・scale で順に現れる文字。表示範囲に入ったら開始し、日本語でも語ごとに分けられる。",
    ref: "Magic UI Text Animate, Magic UI Blur Fade, Aceternity Text Generate Effect",
    tags: ["text", "animation", "reveal"],
    aliases: [
      "テキストアニメーション",
      "TextAnimate",
      "TextGenerateEffect",
      "Text Generate Effect",
      "文字が順に出る",
      "Blur Fade",
    ],
  },
  {
    name: "TypingAnimation",
    title: "タイピング表示（タイプライター・カーソル点滅）",
    purpose:
      "1 文字ずつ打ち込まれる文字。カーソル点滅、複数の文を打って消すループ、単語ごとに色を変える版に対応。",
    ref: "Magic UI Typing Animation, Aceternity Typewriter Effect",
    tags: ["text", "animation", "typewriter"],
    aliases: [
      "タイプライター",
      "TypingAnimation",
      "TypewriterEffect",
      "Typewriter Effect",
      "タイピング",
      "文字を打つ",
    ],
  },
  {
    name: "WordRotate",
    title: "単語の入れ替え表示（縦スライド・反転・枠の伸縮）",
    purpose:
      "一定間隔で単語が入れ替わる文字。縦に入れ替わる・反転しながら変わる・枠の幅も単語に合わせて伸縮する版があり、ホバー中は止まる。",
    ref: "Magic UI Word Rotate, daisyUI Text Rotate, Aceternity Flip Words, Aceternity Container Text Flip, Aceternity Layout Text Flip",
    tags: ["text", "animation", "rotate"],
    aliases: [
      "単語の入れ替え",
      "WordRotate",
      "FlipWords",
      "ContainerTextFlip",
      "Text Rotate",
      "Layout Text Flip",
    ],
  },
  {
    name: "HyperText",
    title: "スクランブル文字（乱数の文字から正しい文字へ・解読表示）",
    purpose:
      "文字が乱数で入れ替わってから正しい文字に落ち着く（ホバーで再生）。記号の羅列から順に解読される版もある。",
    ref: "Magic UI Hyper Text, Aceternity Encrypted Text",
    tags: ["text", "animation", "scramble"],
    aliases: [
      "スクランブル",
      "HyperText",
      "EncryptedText",
      "Encrypted Text",
      "解読エフェクト",
      "デコード表示",
    ],
  },
  {
    name: "MorphingText",
    title: "モーフィング文字（にじみながら別の単語へ）",
    purpose:
      "単語がぼかしと透明度の 2 枚重ねでにじみながら別の単語へ溶けるように変わる。",
    ref: "Magic UI Morphing Text",
    tags: ["text", "animation", "morph"],
    aliases: [
      "モーフィング",
      "MorphingText",
      "Morphing Text",
      "溶ける文字",
      "単語の変化",
    ],
  },
  {
    name: "SpinningText",
    title: "回転する円形文字（円周上に並べた文字）",
    purpose:
      "円周上に文字を並べてゆっくり回転させる飾り文字。中央にアイコンなどを置ける。",
    ref: "Magic UI Spinning Text",
    tags: ["text", "animation", "circle"],
    aliases: [
      "円形テキスト",
      "SpinningText",
      "Spinning Text",
      "回転する文字",
      "サークルテキスト",
    ],
  },
  {
    name: "SparklesText",
    title: "きらめき文字（周りに星が出ては消える）",
    purpose: "文字の周りに小さなきらめきが出ては消える飾り文字。",
    ref: "Magic UI Sparkles Text",
    tags: ["text", "effect", "sparkle"],
    aliases: [
      "キラキラ文字",
      "SparklesText",
      "Sparkles Text",
      "きらめき",
      "スパークル",
    ],
  },
  {
    name: "LineShadowText",
    title: "斜線の影が流れる文字",
    purpose: "文字の後ろに斜線の縞でできた影を重ね、縞を流し続ける見出し文字。",
    ref: "Magic UI Line Shadow Text",
    tags: ["text", "effect", "shadow"],
    aliases: [
      "斜線の影",
      "LineShadowText",
      "Line Shadow Text",
      "ストライプの影",
      "影付き文字",
    ],
  },
  {
    name: "ComicText",
    title: "漫画風の文字（太い縁取り・ドット柄・弾む登場）",
    purpose:
      "太い縁取り・ドット柄の塗り・落ち影で漫画の擬音のように見せ、弾むように登場させる文字。",
    ref: "Magic UI Comic Text",
    tags: ["text", "effect", "comic"],
    aliases: ["漫画風文字", "ComicText", "Comic Text", "擬音", "ポップな文字"],
  },
  {
    name: "KineticText",
    title: "ポインタに反応して太く・大きくなる文字",
    purpose:
      "ポインタに近い文字ほど太く・大きくなる見出し文字。可変フォントが無い環境では拡大で代替する。",
    ref: "Magic UI Kinetic Text",
    tags: ["text", "effect", "interactive"],
    aliases: [
      "キネティック文字",
      "KineticText",
      "Kinetic Text",
      "可変フォント",
      "ホバーで太くなる",
    ],
  },
  {
    name: "Text3DFlip",
    title: "3D で回転して裏の文字に変わる文字",
    purpose:
      "ホバーすると文字が 1 文字ずつ 3D 回転して裏側の文字に入れ替わる。",
    ref: "Magic UI Text 3D Flip",
    tags: ["text", "animation", "3d"],
    aliases: [
      "3D フリップ",
      "Text3DFlip",
      "Text 3D Flip",
      "文字の回転",
      "裏返る文字",
    ],
  },
  {
    name: "TextReveal",
    title: "スクロールで濃くなる長文",
    purpose:
      "スクロールに合わせて長文の単語が薄い色から濃い色へ順に変わる。近いスクロール要素か window に追従する。",
    ref: "Magic UI Text Reveal",
    tags: ["text", "scroll", "reveal"],
    aliases: [
      "スクロールで文字が濃くなる",
      "TextReveal",
      "Text Reveal",
      "スクロール連動テキスト",
      "スクロールリビール",
    ],
  },
  {
    name: "VideoText",
    title: "動画を流し込んだ文字（文字の形の切り抜き）",
    purpose:
      "文字の形に動画・画像・グラデーションを流し込んだ大見出し。SVG の文字をマスクにして切り抜く。",
    ref: "Magic UI Video Text",
    tags: ["text", "video", "mask"],
    aliases: [
      "動画の文字",
      "VideoText",
      "Video Text",
      "文字マスク",
      "切り抜き文字",
    ],
  },
  {
    name: "Highlighter",
    title: "手書き風の強調（蛍光ペン・下線・丸囲み・ポインタ・マーカー・波線）",
    purpose:
      "文章中の語を手書き風の蛍光ペン・下線・丸囲み・枠・取り消し線で描いて強調する。枠とポインタ、背景ドットとマーカー、流れる波線の下線も含む。",
    ref: "Magic UI Highlighter, Aceternity Pointer Highlight, Aceternity Hero Highlight, Aceternity Squiggly Text",
    tags: ["text", "highlight", "annotation"],
    aliases: [
      "蛍光ペン",
      "Highlighter",
      "PointerHighlight",
      "HeroHighlight",
      "Highlight",
      "SquigglyText",
      "手書きの丸囲み",
    ],
  },
  {
    name: "ScrollVelocity",
    title: "スクロール速度で流れる横帯テキスト",
    purpose:
      "スクロールの速さで流れる速度が上がり、向きで流れる方向も変わる横帯テキスト。",
    ref: "Magic UI Scroll Based Velocity",
    tags: ["text", "scroll", "marquee"],
    aliases: [
      "スクロール速度",
      "ScrollVelocity",
      "Scroll Based Velocity",
      "流れる文字",
      "横帯テキスト",
    ],
  },
  {
    name: "TextHoverEffect",
    title: "ホバーで色が付く輪郭文字（SVG）",
    purpose:
      "大きな文字の輪郭を線で描き、ホバーした位置の周りだけ輪郭にグラデーションを付ける SVG 文字。",
    ref: "Aceternity Text Hover Effect",
    tags: ["text", "svg", "hover"],
    aliases: [
      "輪郭文字",
      "TextHoverEffect",
      "Text Hover Effect",
      "アウトライン文字",
      "ホバーグラデーション",
    ],
  },
  {
    name: "TextFlippingBoard",
    title: "パタパタ表示（発車標のフラップ式文字板）",
    purpose:
      "駅の発車標のように文字板が順送りにめくれて文字が変わる。複数の文面を一定間隔で切り替える。",
    ref: "Aceternity Text Flipping Board",
    tags: ["text", "animation", "board"],
    aliases: [
      "パタパタ",
      "TextFlippingBoard",
      "Text Flipping Board",
      "スプリットフラップ",
      "発車標",
    ],
  },
  {
    name: "TextRevealCard",
    title: "なぞると別の文字が現れるカード",
    purpose:
      "カードの上をなぞると、なぞった位置まで別の文字が現れる。キーボード（← →）でも操作できる。",
    ref: "Aceternity Text Reveal Card",
    tags: ["text", "card", "interactive"],
    aliases: [
      "リビールカード",
      "TextRevealCard",
      "Text Reveal Card",
      "なぞって表示",
      "隠し文字",
    ],
  },
  {
    name: "BackgroundPattern",
    title: "背景パターン（ドット・方眼・斜線・六角形・細線＋フェード）",
    purpose:
      "ドット・強調升目つき方眼・斜線・ハニカム・細線の静的な SVG/CSS 背景を敷き、radial・上下左右のマスクで端を消す。",
    ref: "Magic UI Dot Pattern, Magic UI Grid Pattern, Magic UI Striped Pattern, Magic UI Hexagon Pattern, Aceternity Grid and Dot Backgrounds, Aceternity Scales",
    tags: ["background", "pattern", "svg"],
    aliases: [
      "DotPattern",
      "GridPattern",
      "StripedPattern",
      "HexagonPattern",
      "ScalesPattern",
      "ドット背景",
    ],
  },
  {
    name: "AnimatedGridPattern",
    title: "点滅する方眼背景（升目がランダムに点灯）",
    purpose:
      "方眼の升目がランダムな位置でふわっと点いて消えるを繰り返す SVG 背景（reduced-motion では静止）。",
    ref: "Magic UI Animated Grid Pattern",
    tags: ["background", "grid", "animation"],
    aliases: [
      "Animated Grid Pattern",
      "アニメーショングリッド",
      "方眼背景",
      "グリッドアニメーション",
    ],
  },
  {
    name: "FlickeringGrid",
    title: "明滅グリッド・光る点の背景（canvas）",
    purpose:
      "canvas に敷いた小さな升目がちらちら明滅する背景と、点がゆっくり光っては消える背景。画面外・非表示では停止。",
    ref: "Magic UI Flickering Grid, Aceternity Dotted Glow Background",
    tags: ["background", "canvas", "grid"],
    aliases: [
      "FlickeringGrid",
      "DottedGlowBackground",
      "Flickering Grid",
      "Dotted Glow Background",
      "明滅グリッド",
    ],
  },
  {
    name: "InteractiveGrid",
    title:
      "反応する升目背景（ホバーで光る方眼・斜めの箱・クリック波紋・浮く立方体）",
    purpose:
      "カーソルやクリックに反応して升目が光る・箱が色付く・波紋が広がる・立方体が浮く背景。上に重ねた中身があっても反応する。",
    ref: "Magic UI Interactive Grid Pattern, Aceternity Background Boxes, Aceternity Background Ripple Effect, Aceternity Background Cubes Grid",
    tags: ["background", "interactive", "grid", "hover"],
    aliases: [
      "InteractiveGridPattern",
      "BackgroundBoxes",
      "BackgroundRippleEffect",
      "CubesGrid",
      "ホバーグリッド",
      "波紋背景",
    ],
  },
  {
    name: "RetroGrid",
    title: "レトロな遠近グリッド（奥へ流れる床）",
    purpose:
      "床に敷いた方眼が地平線へ向かって流れ続ける、遠近感のあるレトロな背景（CSS のみ）。",
    ref: "Magic UI Retro Grid",
    tags: ["background", "grid", "perspective"],
    aliases: ["Retro Grid", "レトログリッド", "遠近グリッド", "シンセウェイブ"],
  },
  {
    name: "Ripple",
    title: "同心円の波紋背景（中心から脈打つ）",
    purpose:
      "中心から同心円が順番に脈打つ背景。接続待ち・音声入力中・ヒーローの奥行きに。",
    ref: "Magic UI Ripple",
    tags: ["background", "ripple", "animation"],
    aliases: ["Ripple", "リップル", "同心円", "波紋", "パルス"],
  },
  {
    name: "Spotlight",
    title: "スポットライト・光の筋・ランプ見出し",
    purpose:
      "斜めのスポットライト・左右から揺れる光・上から差す光の筋と、ランプの光で見出しを照らすセクション。",
    ref: "Aceternity Spotlight, Aceternity Spotlight New, Aceternity Lamp Section Header, Magic UI Light Rays",
    tags: ["background", "light", "hero"],
    aliases: [
      "Spotlight",
      "SpotlightNew",
      "LightRays",
      "LampHeader",
      "Lamp Section Header",
      "スポットライト",
    ],
  },
  {
    name: "WarpBackground",
    title: "ワープ背景（カードの周りの遠近トンネルを光が走る）",
    purpose:
      "中央のカードの周りに遠近の床・天井・壁を作り、その上を光の筋が奥から手前へ走る背景。",
    ref: "Magic UI Warp Background",
    tags: ["background", "perspective", "card"],
    aliases: ["Warp Background", "ワープ", "トンネル背景", "光の筋"],
  },
  {
    name: "NoiseTexture",
    title: "ノイズ質感・ノイズグラデーション・流れる雲",
    purpose:
      "SVG feTurbulence のざらつき、ノイズ入りの動くグラデーション、自前バリューノイズで canvas に流れる雲を描く。",
    ref: "Magic UI Noise Texture, Aceternity Noise Background, Aceternity Cloud Shader",
    tags: ["background", "noise", "texture", "canvas"],
    aliases: [
      "NoiseTexture",
      "NoiseBackground",
      "CloudBackground",
      "Noise Texture",
      "Cloud Shader",
      "グレイン",
    ],
  },
  {
    name: "AuroraBackground",
    title: "オーロラ・漂うグラデーション球・回る縁グラデーション",
    purpose:
      "オーロラのように揺らめく帯、カーソルを追う色の球が漂う背景、カードやボタンの後ろで回る縁グラデーション。",
    ref: "Aceternity Aurora Background, Aceternity Background Gradient Animation, Aceternity Background Gradient",
    tags: ["background", "gradient", "animation"],
    aliases: [
      "AuroraBackground",
      "BackgroundGradientAnimation",
      "BackgroundGradient",
      "Aurora Background",
      "オーロラ",
      "グラデーション背景",
    ],
  },
  {
    name: "Meteors",
    title: "流星・星空と流れ星",
    purpose:
      "斜めに降る流星（CSS）と、canvas に描く星空・ときどき横切る流れ星の背景。",
    ref: "Magic UI Meteors, Aceternity Meteor Effect, Aceternity Shooting Stars and Stars Background",
    tags: ["background", "stars", "canvas"],
    aliases: [
      "Meteors",
      "ShootingStars",
      "StarsBackground",
      "Meteor Effect",
      "流れ星",
      "星空",
    ],
  },
  {
    name: "Particles",
    title: "粒子の背景（漂う粒・きらめき・回転する 3D の粒）",
    purpose:
      "canvas に浮遊粒子（カーソルで少し動く）・きらめく粒・奥行きを持って回転する粒を描く背景。",
    ref: "Magic UI Particles, Magic UI Floating 3D Particles, Aceternity Sparkles",
    tags: ["background", "particles", "canvas"],
    aliases: [
      "Particles",
      "Sparkles",
      "FloatingParticles3D",
      "Floating 3D Particles",
      "パーティクル",
      "きらめき",
    ],
  },
  {
    name: "BackgroundBeams",
    title: "光の線の背景（流れる曲線・床で弾ける光・波打つ線）",
    purpose:
      "曲線を光が流れる・上から落ちた光が床で弾ける・波打つ線が描かれては消える SVG/CSS の背景。",
    ref: "Aceternity Background Beams, Aceternity Background Beams With Collision, Aceternity Background Lines",
    tags: ["background", "beams", "svg"],
    aliases: [
      "BackgroundBeams",
      "BeamsWithCollision",
      "BackgroundLines",
      "Background Beams With Collision",
      "ビーム",
      "光の線",
    ],
  },
  {
    name: "WavyBackground",
    title: "波・渦の背景（canvas）",
    purpose:
      "自前ノイズでゆらゆら重なる色の波と、中心のまわりを渦巻いて流れる粒子を canvas に描く背景。",
    ref: "Aceternity Wavy Background, Aceternity Vortex Background",
    tags: ["background", "canvas", "wave"],
    aliases: [
      "WavyBackground",
      "Vortex",
      "Wavy Background",
      "Vortex Background",
      "波背景",
      "渦",
    ],
  },
  {
    name: "GlowingStars",
    title: "光る星のカード（ホバーで星が順に光る）",
    purpose:
      "星を格子に並べ、待機中は数個が光り、カードにホバー・フォーカスすると全部が順に光るカード装飾。",
    ref: "Aceternity Glowing Background Stars Card",
    tags: ["background", "card", "stars", "hover"],
    aliases: [
      "GlowingStars",
      "GlowingStarsCard",
      "Glowing Background Stars Card",
      "光る星",
      "スターカード",
    ],
  },
  {
    name: "CanvasRevealEffect",
    title: "キャンバスリビール（ホバーでドットが中心から広がるカード背景）",
    purpose:
      "ホバー・フォーカスで canvas のドット行列が中心から順に浮かび上がって色付くカード背景。",
    ref: "Aceternity UI Canvas Reveal Effect",
    tags: ["effect", "canvas", "hover"],
    aliases: [
      "Canvas Reveal Effect",
      "キャンバスリビール",
      "ドットリビール",
      "ホバーエフェクト",
    ],
  },
  {
    name: "Cover",
    title: "カバー強調（ホバーで光の筋と星が飛ぶ囲み）",
    purpose:
      "見出しの一語やボタンを囲み、ホバーで光の筋が走って星が飛び散る強調表示。",
    ref: "Aceternity UI Cover",
    tags: ["effect", "text", "hover"],
    aliases: ["Cover", "カバー", "強調", "スパークル", "光の筋"],
  },
  {
    name: "GeminiEffect",
    title: "Gemini 風スクロール線描（SVG 曲線のヒーロー演出）",
    purpose:
      "スクロール量に合わせて複数の SVG 曲線が順に描かれていくヒーロー演出。",
    ref: "Aceternity UI Google Gemini Effect",
    tags: ["effect", "scroll", "svg"],
    aliases: [
      "Google Gemini Effect",
      "Gemini エフェクト",
      "スクロールアニメーション",
      "線描",
      "SVG パス",
    ],
  },
  {
    name: "Confetti",
    title: "紙吹雪（Confetti・useConfetti・ConfettiButton）",
    purpose:
      "canvas の紙吹雪を ref の fire()・useConfetti フック・ボタン位置から噴き出す ConfettiButton で発射する。",
    ref: "Magic UI Confetti",
    tags: ["effect", "canvas", "celebration"],
    aliases: [
      "Confetti",
      "紙吹雪",
      "useConfetti",
      "ConfettiButton",
      "お祝い",
      "クラッカー",
    ],
  },
  {
    name: "CoolMode",
    title: "クールモード（クリック・長押しで粒子が飛び散る）",
    purpose:
      "子要素をクリック・長押し・Enter すると押した位置から粒子や絵文字が飛び散る。",
    ref: "Magic UI Cool Mode",
    tags: ["effect", "particles", "click"],
    aliases: [
      "Cool Mode",
      "クールモード",
      "パーティクル",
      "クリックエフェクト",
      "絵文字が飛ぶ",
    ],
  },
  {
    name: "Backlight",
    title: "バックライト・オーラ（画像の色の光・脈打つ光輪）",
    purpose:
      "画像や動画の後ろにその色をぼかした光を敷く Backlight と、要素の周りに脈打つ光輪を出す Aura。",
    ref: "Magic UI Backlight, daisyUI Aura",
    tags: ["effect", "glow", "image"],
    aliases: [
      "Backlight",
      "Aura",
      "バックライト",
      "オーラ",
      "グロー",
      "アンビエントライト",
    ],
  },
  {
    name: "ProgressiveBlur",
    title: "プログレッシブブラー（スクロール端の段階ぼかし）",
    purpose:
      "スクロール領域の上下端だけを段階的にぼかし、続きがあることを示す。",
    ref: "Magic UI Progressive Blur",
    tags: ["effect", "scroll", "blur"],
    aliases: [
      "Progressive Blur",
      "プログレッシブブラー",
      "段階ぼかし",
      "スクロールフェード",
      "backdrop-filter",
    ],
  },
  {
    name: "Lens",
    title: "拡大レンズ（ホバー・キーボードで円形ズーム）",
    purpose:
      "ホバー位置を円形に拡大して見せ、キーボードでも移動・倍率変更できるレンズ。",
    ref: "Magic UI Lens, Aceternity UI Lens",
    tags: ["effect", "zoom", "image"],
    aliases: ["Lens", "レンズ", "拡大鏡", "ズーム", "ルーペ"],
  },
  {
    name: "MaskReveal",
    title: "マスクリビール（カーソルの円から隠れた内容が見える）",
    purpose:
      "カーソル位置の円形マスクから、下に隠れた別の内容がのぞく表示（キーボードでも移動）。",
    ref: "Aceternity UI SVG Mask Effect",
    tags: ["effect", "mask", "hover"],
    aliases: [
      "SVG Mask Effect",
      "マスクエフェクト",
      "マスクリビール",
      "スポットライト",
      "隠しテキスト",
    ],
  },
  {
    name: "LiquidGlass",
    title: "リキッドグラス（背景が屈折するガラス面）",
    purpose:
      "backdrop-filter と SVG 変位フィルターで背景を屈折させるガラス面。非対応環境はぼかしか半透明で代替する。",
    ref: "Aceternity UI Liquid Glass",
    tags: ["effect", "glass", "filter"],
    aliases: [
      "Liquid Glass",
      "リキッドグラス",
      "ガラスモーフィズム",
      "glassmorphism",
      "屈折",
    ],
  },
  {
    name: "PixelImage",
    title: "ピクセル画像（モザイクから鮮明・歪むドット・カメラのドット格子）",
    purpose:
      "粗いモザイクから鮮明になる PixelImage、カーソルで歪む PixelatedCanvas、カメラ映像をドット表示する WebcamPixelGrid と pixelate 関数。",
    ref: "Magic UI Pixel Image, Aceternity UI Pixelated Canvas, Aceternity UI Webcam Pixel Grid",
    tags: ["effect", "image", "canvas", "camera"],
    aliases: [
      "Pixel Image",
      "PixelImage",
      "PixelatedCanvas",
      "WebcamPixelGrid",
      "モザイク",
      "ピクセル化",
    ],
  },
  {
    name: "AsciiArt",
    title: "ASCII アート変換（画像を文字で描く）",
    purpose:
      "画像を文字セット・列数を指定して ASCII 文字に変換して表示する（toAscii 関数付き）。",
    ref: "Aceternity UI ASCII Art",
    tags: ["effect", "image", "text"],
    aliases: [
      "ASCII Art",
      "AsciiArt",
      "アスキーアート",
      "テキストアート",
      "toAscii",
    ],
  },
  {
    name: "DitherImage",
    title: "ディザ画像（Bayer 組織的ディザの 2 色化・波打つディザ背景）",
    purpose:
      "Bayer 行列の組織的ディザで画像を 2 色化して表示する DitherImage と、ディザの点が波打つ背景 DitherField。",
    ref: "Magic UI Dither, Aceternity UI Dither Shader",
    tags: ["effect", "image", "background", "canvas"],
    aliases: [
      "Dither",
      "Dither Shader",
      "DitherImage",
      "DitherField",
      "ディザ",
      "ditherPixels",
    ],
  },
  {
    name: "GlyphMatrix",
    title: "グリフマトリクス（文字の格子が波のように入れ替わる背景・ロゴ）",
    purpose:
      "文字や記号の格子が波のように入れ替わる canvas 背景。文字を渡すとその形が浮かぶロゴ表示になる。",
    ref: "Magic UI Glyph Matrix",
    tags: ["background", "canvas", "text"],
    aliases: [
      "Glyph Matrix",
      "グリフマトリクス",
      "マトリックス",
      "文字の雨",
      "デジタルレイン",
    ],
  },
  {
    name: "ChromaticImage",
    title: "色収差画像（ホバーで RGB がずれて傾く）",
    purpose:
      "ホバーで RGB の 3 色がずれ、カーソルの方へ傾く画像（CSS と SVG フィルターの重ね合わせ）。",
    ref: "Aceternity UI Chromatic Image",
    tags: ["effect", "image", "hover"],
    aliases: ["Chromatic Image", "色収差", "RGB ずれ", "グリッチ", "チルト"],
  },
  {
    name: "ShimmerButton",
    title: "光るボタン（縁を回る光・横切る光・虹色の縁・脈打つ輪）",
    purpose:
      "縁を光が回る・光の帯が横切る・虹色の縁が流れる・輪が脈打つ、目を引く 4 種の装飾ボタン（動きを減らす設定で静止）。",
    ref: "Magic UI Shimmer Button, Magic UI Shiny Button, Magic UI Rainbow Button, Magic UI Pulsating Button",
    tags: ["action", "button", "effect", "animation"],
    aliases: [
      "ShimmerButton",
      "ShinyButton",
      "RainbowButton",
      "PulsatingButton",
      "光るボタン",
      "虹色ボタン",
    ],
  },
  {
    name: "RippleButton",
    title: "反応するボタン（波紋・ホバーで矢印に入れ替え・吸い寄せ）",
    purpose:
      "押した位置から波紋が広がる・ホバーやフォーカスで矢印付きに入れ替わる・カーソルに少し吸い寄せられる 3 種のボタン。",
    ref: "Magic UI Ripple Button, Magic UI Interactive Hover Button, Aceternity UI Magnetic Button",
    tags: ["action", "button", "effect"],
    aliases: [
      "RippleButton",
      "InteractiveHoverButton",
      "MagneticButton",
      "波紋ボタン",
      "マグネットボタン",
    ],
  },
  {
    name: "MovingBorder",
    title: "縁を光が走る装飾（ボタン・任意の要素の縁）",
    purpose:
      "光の点が縁を一周するボタン、ホバー方向へ回る縁のグラデーション、任意の要素の縁を走る光・流れる光沢・カーソルに近い縁の発光。",
    ref: "Aceternity UI Moving Border, Aceternity UI Hover Border Gradient, Aceternity UI Glowing Effect, Magic UI Border Beam, Magic UI Shine Border, Ant Design BorderBeam",
    tags: ["effect", "border", "button", "animation"],
    aliases: [
      "MovingBorderButton",
      "HoverBorderGradient",
      "BorderBeam",
      "ShineBorder",
      "GlowingEffect",
      "光る枠線",
    ],
  },
  {
    name: "StatefulButton",
    title: "状態が変わる送信ボタン（読み込み中→成功・失敗）",
    purpose:
      "onClick の Promise に合わせて読み込み中・成功・失敗の表示に切り替え、二重押しを防いで結果を読み上げるボタン。",
    ref: "Aceternity UI Stateful Button",
    tags: ["action", "button", "feedback"],
    aliases: [
      "StatefulButton",
      "送信ボタン",
      "ローディングボタン",
      "二重送信防止",
    ],
  },
  {
    name: "AnimatedThemeToggler",
    title: "円形に広がるテーマ切り替えボタン（ライト・ダーク）",
    purpose:
      "押した位置から円形に新しい配色が広がる（View Transitions API）ライト／ダークの切り替えボタン。非対応なら即時切替。",
    ref: "Magic UI Animated Theme Toggler",
    tags: ["action", "theme", "dark-mode", "animation"],
    aliases: [
      "AnimatedThemeToggler",
      "ダークモード切り替え",
      "View Transitions",
      "テーマトグル",
    ],
    portal: "flushSync を使用（View Transitions で切り替えるため）。",
  },
  {
    name: "SpotlightCard",
    title: "スポットライトカード（カーソル位置の光・ネオンの縁）",
    purpose:
      "カーソル位置に光の円が出るカード、放射グラデーションと点模様が浮かぶ暗いカード、ネオンの縁が流れるカード。",
    ref: "Magic UI Magic Card, Magic UI Neon Gradient Card, Aceternity UI Card Spotlight",
    tags: ["display", "card", "effect"],
    aliases: [
      "MagicCard",
      "CardSpotlight",
      "NeonGradientCard",
      "スポットライト",
      "ネオンカード",
    ],
  },
  {
    name: "TiltCard",
    title: "3D で傾くカード（浮き上がる中身・強い遠近・揺れ）",
    purpose:
      "カーソルに合わせて 3D に傾き中の要素が浮くカード、遠近の強い傾きと光沢のカード、中身がずれて揺れるカード。",
    ref: "Aceternity UI 3D Card Effect, Aceternity UI Comet Card, Aceternity UI Wobble Card, daisyUI Hover 3D card",
    tags: ["display", "card", "effect", "3d"],
    aliases: [
      "TiltCard",
      "CardItem",
      "CometCard",
      "WobbleCard",
      "3D Card",
      "チルトカード",
    ],
  },
  {
    name: "GlareCard",
    title: "反射光のカード（虹色の照り返し・斜めに走る光）",
    purpose:
      "傾きと虹色の反射がカーソルに合わせて動くトレカ風のカードと、ホバーで斜めの反射光が走る包み要素。",
    ref: "Aceternity UI Glare Card, Magic UI Glare Hover",
    tags: ["display", "card", "effect"],
    aliases: ["GlareCard", "GlareHover", "反射", "ホログラム", "トレカ風"],
  },
  {
    name: "EvervaultCard",
    title: "暗号文字が浮かぶカード",
    purpose:
      "ホバーやフォーカスで、カーソルの周りに暗号のようなランダム文字列が浮かび上がるカード。",
    ref: "Aceternity UI Evervault Card",
    tags: ["display", "card", "effect"],
    aliases: [
      "EvervaultCard",
      "暗号カード",
      "ランダム文字",
      "セキュリティ演出",
    ],
  },
  {
    name: "DraggableCard",
    title: "ドラッグで投げられるカード（ばねで戻る・散らして重ねる）",
    purpose:
      "つかんで投げると傾きながらばねで元の位置へ戻るカード。矢印キーでも動かせ、散らして重ねる入れ物付き。",
    ref: "Aceternity UI Draggable Card",
    tags: ["display", "card", "drag", "interaction"],
    aliases: [
      "DraggableCard",
      "DraggableCardContainer",
      "ドラッグカード",
      "投げるカード",
      "ポラロイド",
    ],
  },
  {
    name: "DirectionAwareHover",
    title: "方向に応じて説明が滑り込む画像カード",
    purpose:
      "カーソルが入ってきた方向から説明が滑り込み、出た方向へ抜ける画像カード（方向判定の純粋関数付き）。",
    ref: "Aceternity UI Direction Aware Hover",
    tags: ["display", "card", "image", "hover"],
    aliases: [
      "DirectionAwareHover",
      "方向検知ホバー",
      "画像キャプション",
      "ホバー方向",
    ],
  },
  {
    name: "FocusCards",
    title: "フォーカスカード（ほかがぼける画像グリッド）",
    purpose:
      "ホバーやフォーカスしたカード以外をぼかして暗くし、注目中のカードのタイトルを浮かび上がらせる画像グリッド。",
    ref: "Aceternity UI Focus Cards",
    tags: ["display", "card", "grid", "image"],
    aliases: ["FocusCards", "フォーカスカード", "ぼかし", "画像グリッド"],
  },
  {
    name: "ExpandableCards",
    title: "開いて拡大するカード一覧（詳細ダイアログ）",
    purpose:
      "一覧のカードを押すと拡大した詳細が開き、Esc・外側クリックで閉じてフォーカスを戻すカード一覧。",
    ref: "Aceternity UI Expandable Cards",
    tags: ["display", "card", "dialog", "list"],
    aliases: [
      "ExpandableCards",
      "Expandable Card",
      "拡大カード",
      "詳細ダイアログ",
    ],
  },
  {
    name: "HoverEffectCards",
    title: "ハイライトが滑るカード一覧",
    purpose:
      "ホバーやフォーカス中のカードへ背景のハイライトが滑って移動する、機能紹介などのカード一覧。",
    ref: "Aceternity UI Card Hover Effect",
    tags: ["display", "card", "grid", "hover"],
    aliases: [
      "HoverEffectCards",
      "Card Hover Effect",
      "ハイライト",
      "機能一覧",
    ],
  },
  {
    name: "CardStack",
    title: "重なったカードの束（自動で回る・押して次へ）",
    purpose:
      "一定間隔で一番上のカードが後ろへ回る束（停止ボタン付き）と、一番上を押すと次のカードへ進む束。",
    ref: "Aceternity UI Card Stack, daisyUI Stack",
    tags: ["display", "card", "stack", "carousel"],
    aliases: [
      "CardStack",
      "StackedCards",
      "Stack",
      "カードの束",
      "重なったカード",
    ],
  },
  {
    name: "AppleCardsCarousel",
    title: "縦長カードの横スクロール（押すと全画面の詳細）",
    purpose:
      "縦長のカードを横にスクロールして眺め、押すと全画面の詳細が開くカルーセル（前後ボタン・Esc・フォーカス復帰）。",
    ref: "Aceternity UI Apple Cards Carousel",
    tags: ["display", "carousel", "card", "dialog"],
    aliases: [
      "AppleCardsCarousel",
      "Apple Cards Carousel",
      "横スクロールカード",
      "記事カルーセル",
    ],
  },
  {
    name: "AnimatedTestimonials",
    title: "推薦文カルーセル（写真が重なって替わる）",
    purpose:
      "写真が重なって入れ替わるお客様の声のカルーセル。前後ボタン・矢印キー・自動再生の停止に対応。",
    ref: "Aceternity UI Animated Testimonials",
    tags: ["display", "testimonial", "carousel"],
    aliases: [
      "AnimatedTestimonials",
      "Testimonials",
      "お客様の声",
      "推薦文",
      "レビュー",
    ],
  },
  {
    name: "Marquee3D",
    title: "3D マーキー（傾けた平面を流れる画像の列）",
    purpose:
      "斜めに傾けた平面の上を、画像の列が交互に逆方向へ流れ続ける 3D のマーキー（停止ボタン付き）。",
    ref: "Aceternity UI 3D Marquee",
    tags: ["display", "marquee", "image", "3d"],
    aliases: ["Marquee3D", "3D Marquee", "3D マーキー", "画像ウォール"],
  },
  {
    name: "LayoutGrid",
    title: "広がるレイアウトグリッド（押したカードが拡大）",
    purpose:
      "大小のカードを並べたグリッドで、押したカードがグリッド全体に広がって詳細を見せる。",
    ref: "Aceternity UI Layout Grid",
    tags: ["layout", "grid", "card", "image"],
    aliases: ["LayoutGrid", "Layout Grid", "拡大グリッド", "ギャラリー"],
  },
  {
    name: "BentoGrid",
    title: "ベントーグリッド（大小カードの機能紹介）",
    purpose:
      "大小のカードを弁当箱のように並べ、ホバーやフォーカスでリンクが現れる機能紹介グリッド。",
    ref: "Magic UI Bento Grid, Aceternity UI Bento Grid",
    tags: ["layout", "grid", "card", "marketing"],
    aliases: [
      "BentoGrid",
      "BentoCard",
      "Bento Grid",
      "ベントーグリッド",
      "機能紹介",
    ],
  },
  {
    name: "TweetCard",
    title: "SNS 投稿カード（データを渡して表示）",
    purpose:
      "名前・認証印・本文のリンクとハッシュタグ・画像・日時を、取得せずに渡したデータから描く投稿カード。",
    ref: "Magic UI Tweet Card, Magic UI Client Tweet Card",
    tags: ["display", "social", "card"],
    aliases: [
      "TweetCard",
      "Tweet Card",
      "ツイート",
      "SNS 投稿",
      "ポスト埋め込み",
    ],
  },
  {
    name: "AnimatedPin",
    title: "3D ピンのリンクカード（倒れて光るピン）",
    purpose:
      "ホバーやフォーカスでカードが 3D に奥へ倒れ、上に光るピンとラベルが立つリンクカード。",
    ref: "Aceternity UI 3D Animated Pin",
    tags: ["display", "card", "link", "3d"],
    aliases: ["AnimatedPin", "3D Pin", "ピン", "リンクカード"],
  },
  {
    name: "ImagesBadge",
    title: "画像が扇状に飛び出すバッジ",
    purpose:
      "バッジにホバーやフォーカスすると、上に画像が扇状に飛び出すリンク・ボタン型のバッジ。",
    ref: "Aceternity UI Images Badge",
    tags: ["display", "badge", "image", "hover"],
    aliases: ["ImagesBadge", "Images Badge", "画像バッジ", "扇状"],
  },
  {
    name: "HoverGallery",
    title: "ホバーで切り替わる商品画像",
    purpose:
      "横方向のホバー位置で画像が切り替わり、下のインジケーターや矢印キーでも選べる商品画像。",
    ref: "daisyUI Hover Gallery",
    tags: ["display", "gallery", "image", "product"],
    aliases: ["HoverGallery", "Hover Gallery", "商品画像", "画像切り替え"],
  },
  {
    name: "Dock",
    title: "ドック（カーソルに近いアイコンが拡大するバー・狭い画面では開閉）",
    purpose:
      "カーソルに近いアイコンほど大きくなるアイコンバーと、狭い画面ではボタンで開閉する浮かぶドック。",
    ref: "Magic UI Dock, Aceternity UI Floating Dock",
    tags: ["navigation", "dock", "effect"],
    aliases: [
      "Dock",
      "FloatingDock",
      "Floating Dock",
      "ドック",
      "アイコンバー",
    ],
  },
  {
    name: "FloatingNavbar",
    title:
      "浮かぶナビゲーションバー（スクロールで出入り・縮む・ホバーで開くメニュー）",
    purpose:
      "下へスクロールすると隠れ上へ戻すと現れるナビ、スクロールで幅が縮むナビ、ホバーやクリックで項目が開くナビメニュー。",
    ref: "Aceternity UI Floating Navbar, Aceternity UI Resizable Navbar, Aceternity UI Navbar Menu",
    tags: ["navigation", "navbar", "header"],
    aliases: [
      "FloatingNavbar",
      "ResizableNavbar",
      "NavbarMenu",
      "Floating Navbar",
      "浮かぶナビ",
      "ヘッダーナビ",
    ],
  },
  {
    name: "Notch",
    title: "ノッチ（画面上端の黒い島が広がって詳細を表示）",
    purpose:
      "画面上端の小さな黒い島をクリックすると滑らかに広がって通知や操作を表示する部品（Esc・外側クリックで閉じる）。",
    ref: "Aceternity UI Notch",
    tags: ["navigation", "notch", "effect"],
    aliases: ["Notch", "ノッチ", "ダイナミックアイランド", "上端の島"],
  },
  {
    name: "StickyBanner",
    title: "上端に貼り付くお知らせ帯（スクロールで隠れる・閉じられる）",
    purpose:
      "画面上端に貼り付き、下へスクロールすると隠れて上へ戻すと現れる、閉じるボタン付きのお知らせ帯。",
    ref: "Aceternity UI Sticky Banner",
    tags: ["navigation", "banner", "sticky"],
    aliases: ["StickyBanner", "Sticky Banner", "貼り付くバナー", "お知らせ帯"],
  },
  {
    name: "GooeyInput",
    title: "ぷにっと広がる検索欄（ボタンから溶け出す入力）",
    purpose:
      "丸いボタンを押すと液体のようにつながって検索欄が広がる入力（SVG フィルターで粘りのある見た目）。",
    ref: "Aceternity UI Gooey Input",
    tags: ["form", "search", "effect"],
    aliases: ["GooeyInput", "Gooey Input", "ぷにぷに入力", "広がる検索欄"],
  },
  {
    name: "VanishInput",
    title: "送信で粒になって消える入力（例文が切り替わるプレースホルダー）",
    purpose:
      "例文が順に入れ替わるプレースホルダーと、送信すると文字が粒になって飛び散り消える入力欄。",
    ref: "Aceternity UI Placeholders And Vanish Input",
    tags: ["form", "input", "effect"],
    aliases: [
      "VanishInput",
      "Placeholders And Vanish Input",
      "消える入力",
      "切り替わるプレースホルダー",
    ],
  },
  {
    name: "Footer",
    title: "サイトフッター（列ごとのリンク・SNS・著作権表示）",
    purpose:
      "ロゴと説明、列ごとのリンク、SNS アイコン、著作権年を並べるサイト下部のフッター（列型・中央寄せ）。",
    ref: "daisyUI Footer",
    tags: ["layout", "footer", "navigation"],
    aliases: ["Footer", "サイトフッター", "フッター", "コピーライト"],
  },
  {
    name: "Hero",
    title: "ヒーローセクション（中央・左右分割・背景画像）",
    purpose:
      "ページ冒頭の大見出し・説明・行動ボタン・画像を、中央寄せ／左右分割／背景いっぱいの 3 形で置くセクション。",
    ref: "daisyUI Hero, Aceternity UI Hero Sections",
    tags: ["block", "hero", "layout"],
    aliases: [
      "Hero",
      "Hero Section",
      "ヒーロー",
      "ファーストビュー",
      "メインビジュアル",
    ],
  },
  {
    name: "FeatureSection",
    title: "機能紹介セクション（アイコン付きの格子・カード）",
    purpose:
      "アイコン・見出し・説明の機能一覧を、区切り線の格子やカードで並べる紹介セクション。",
    ref: "Aceternity UI Feature Sections",
    tags: ["block", "feature", "layout"],
    aliases: ["FeatureSection", "Feature Section", "機能紹介", "特長一覧"],
  },
  {
    name: "SignupForm",
    title: "会員登録フォーム（姓名・メール・パスワード・SNS 登録）",
    purpose:
      "姓名・メール・パスワードの入力チェック、送信中・完了の表示、SNS での登録ボタンを持つ登録フォーム。",
    ref: "Aceternity UI Signup Form",
    tags: ["block", "form", "auth"],
    aliases: [
      "SignupForm",
      "Signup Form",
      "会員登録",
      "サインアップ",
      "新規登録",
    ],
  },
  {
    name: "DeviceMockup",
    title: "端末の枠（ブラウザ・スマホ・ウィンドウ・コード）",
    purpose:
      "中身を囲んでブラウザ・スマートフォン・アプリのウィンドウ・コード表示の枠に見せるモックアップ。",
    ref: "daisyUI Mockup Browser, daisyUI Mockup Code, daisyUI Mockup Phone, daisyUI Mockup Window, Magic UI Safari, Magic UI iPhone, Magic UI Android",
    tags: ["display", "mockup", "frame"],
    aliases: [
      "BrowserMockup",
      "PhoneMockup",
      "WindowMockup",
      "CodeMockup",
      "Safari",
      "iPhone",
    ],
  },
  {
    name: "Terminal",
    title: "ターミナル風の表示（コマンドが 1 文字ずつ打たれる）",
    purpose:
      "コマンドと出力が順に打ち込まれていくターミナル風の表示（動きを減らす設定では最初から全文）。",
    ref: "Magic UI Terminal, Aceternity UI Terminal",
    tags: ["display", "terminal", "animation"],
    aliases: ["Terminal", "ターミナル", "コンソール", "コマンド表示"],
  },
  {
    name: "HeroVideoDialog",
    title: "動画のサムネイルと再生ダイアログ",
    purpose:
      "再生ボタン付きのサムネイルを押すと全画面のダイアログで動画を開く（Esc・フォーカス閉じ込め・背景のスクロール停止）。",
    ref: "Magic UI Hero Video Dialog",
    tags: ["overlay", "video", "dialog"],
    aliases: [
      "HeroVideoDialog",
      "Hero Video Dialog",
      "動画ダイアログ",
      "動画再生",
    ],
    portal: true,
  },
  {
    name: "AnimatedList",
    title: "順に追加されるリスト（通知が上から積み上がる）",
    purpose: "通知や記録が一定間隔で上から 1 件ずつ現れて積み重なるリスト。",
    ref: "Magic UI Animated List",
    tags: ["display", "list", "animation"],
    aliases: [
      "AnimatedList",
      "Animated List",
      "追加アニメーション",
      "通知リスト",
    ],
  },
  {
    name: "BlurFade",
    title: "ぼかしから浮かび上がる表示（画面に入ると出現）",
    purpose:
      "要素が画面に入ったときにぼかしと透明から浮かび上がって表示される演出（遅延を付けて順番にも）。",
    ref: "Magic UI Blur Fade",
    tags: ["effect", "reveal", "scroll"],
    aliases: ["BlurFade", "Blur Fade", "ぼかしフェード", "フェードイン"],
  },
  {
    name: "OrbitingCircles",
    title: "周回するアイコン（中心のまわりを回る円軌道）",
    purpose:
      "中心のロゴのまわりをアイコンが円軌道で回り続ける装飾（軌道を複数重ねられる）。",
    ref: "Magic UI Orbiting Circles",
    tags: ["effect", "orbit", "animation"],
    aliases: [
      "OrbitingCircles",
      "Orbit",
      "Orbiting Circles",
      "周回アイコン",
      "軌道",
    ],
  },
  {
    name: "IconCloud",
    title: "回る球状のアイコン雲（ドラッグ・矢印キーで回転）",
    purpose:
      "アイコンや文字を球面に並べて立体的に回転させる表示（ドラッグや矢印キーで向きを変えられる）。",
    ref: "Magic UI Icon Cloud",
    tags: ["display", "sphere", "3d"],
    aliases: [
      "IconCloud",
      "Icon Cloud",
      "アイコンクラウド",
      "タグクラウド",
      "3D 球",
    ],
  },
  {
    name: "Globe",
    title: "回る点描の地球儀（都市を結ぶ弧）",
    purpose:
      "陸地を点で描いた地球儀が回り、指定した都市を印と光る弧で結ぶ表示（canvas）。",
    ref: "Magic UI Globe, Aceternity UI GitHub Globe, Aceternity UI 3D Globe",
    tags: ["display", "globe", "3d"],
    aliases: ["Globe", "GitHub Globe", "地球儀", "グローブ", "世界"],
    extra: ["worldLand.ts"],
  },
  {
    name: "DottedMap",
    title: "点描の世界地図（拠点の印・結ぶ線）",
    purpose:
      "陸地を点で描いた世界地図に拠点の印を置き、拠点どうしを線が描かれていくアニメーションで結ぶ表示（SVG）。",
    ref: "Magic UI Dotted Map, Aceternity UI World Map",
    tags: ["display", "map", "svg"],
    aliases: ["DottedMap", "WorldMap", "World Map", "世界地図", "点描地図"],
    extra: ["worldLand.ts"],
  },
  {
    name: "CustomCursor",
    title: "独自カーソル（追従する矢印・なめらかな点・名札付き）",
    purpose:
      "領域内でカーソルを好きな形に替える・ばねのように遅れて追う点・名札が付いて追う矢印の 3 種（マウス操作時のみ）。",
    ref: "Magic UI Pointer, Magic UI Smooth Cursor, Aceternity UI Following Pointer",
    tags: ["effect", "cursor", "pointer"],
    aliases: [
      "Pointer",
      "SmoothCursor",
      "FollowingPointer",
      "Following Pointer",
      "カスタムカーソル",
    ],
  },
  {
    name: "ScrollProgress",
    title: "スクロール進捗バー（読んだ割合を上端に表示）",
    purpose:
      "ページや領域をどこまで読んだかを画面上端の細いバーで示す（progressbar として値を通知）。",
    ref: "Magic UI Scroll Progress",
    tags: ["feedback", "progress", "scroll"],
    aliases: [
      "ScrollProgress",
      "Scroll Progress",
      "読了バー",
      "スクロール進捗",
    ],
  },
  {
    name: "AnimatedTooltip",
    title: "傾くツールチップ（人物アバターの名札・カード）",
    purpose:
      "アバターに触れると名前と役割の札が揺れながら現れる人物一覧と、カーソルに付いて出る説明カード。",
    ref: "Aceternity UI Animated Tooltip, Aceternity UI Tooltip Card",
    tags: ["overlay", "tooltip", "avatar"],
    aliases: [
      "AnimatedTooltip",
      "TooltipCard",
      "Animated Tooltip",
      "アバター名札",
      "揺れるツールチップ",
    ],
  },
  {
    name: "LinkPreview",
    title: "リンクの中身を先に見せるプレビュー",
    purpose:
      "リンクにホバーやフォーカスをすると、行き先のサムネイルと題名・ドメインを浮かべて見せる表示。",
    ref: "Aceternity UI Link Preview",
    tags: ["overlay", "link", "preview"],
    aliases: [
      "LinkPreview",
      "Link Preview",
      "リンクプレビュー",
      "ホバープレビュー",
    ],
  },
  {
    name: "MacKeyboard",
    title: "Mac 風キーボード（押したキーが光る・打鍵音）",
    purpose:
      "実際のキー入力に合わせて押したキーが沈み光る Mac 風のキーボード表示（打鍵音は任意）。",
    ref: "Aceternity UI Keyboard",
    tags: ["display", "keyboard", "effect"],
    aliases: [
      "MacKeyboard",
      "Keyboard",
      "キーボード",
      "打鍵表示",
      "Mac キーボード",
    ],
  },
  {
    name: "Loaders",
    title: "読み込み表示いろいろ（点・棒・脈・回転・入力中・画像生成）",
    purpose:
      "点・棒・脈打つ円・軌道・入力中・リングの 6 種の待ち表示と、上から少しずつ現れる画像生成の待ち表示。",
    ref: "Aceternity UI Loaders, Aceternity UI Image Generation Loader",
    tags: ["feedback", "loader", "animation"],
    aliases: [
      "Loader",
      "ImageGenerationLoader",
      "Loaders",
      "ローダー",
      "スピナー",
      "画像生成中",
    ],
  },
  {
    name: "MultiStepLoader",
    title: "段階表示の読み込み（手順が順に完了していく）",
    purpose:
      "「準備中→確認中→完了」のように手順の一覧が順にチェックされていく全画面の待ち表示。",
    ref: "Aceternity UI Multi Step Loader",
    tags: ["feedback", "loader", "steps"],
    aliases: [
      "MultiStepLoader",
      "Multi Step Loader",
      "段階ローダー",
      "進行ステップ",
    ],
  },
  {
    name: "ContainerScroll",
    title: "スクロールで起き上がる画面（傾いた画面・ノート PC が開く）",
    purpose:
      "スクロールに合わせて奥へ傾いた画面が起き上がる演出と、ノート PC のふたが開いて画面が現れる演出。",
    ref: "Aceternity UI Container Scroll Animation, Aceternity UI Macbook Scroll",
    tags: ["effect", "scroll", "hero"],
    aliases: [
      "ContainerScroll",
      "MacbookScroll",
      "Container Scroll Animation",
      "Macbook Scroll",
      "スクロール演出",
    ],
  },
  {
    name: "HeroParallax",
    title: "パララックスのヒーロー（作品の列が傾いて流れる・格子・浮かぶ画像）",
    purpose:
      "スクロールで作品カードの列が傾きながら左右へ流れるヒーロー、列ごとに速さが違う格子、層ごとに動く浮かぶ画像。",
    ref: "Aceternity UI Hero Parallax, Aceternity UI Parallax Grid Scroll, Aceternity UI Parallax Hero Images",
    tags: ["effect", "parallax", "scroll"],
    aliases: [
      "HeroParallax",
      "ParallaxGridScroll",
      "ParallaxHeroImages",
      "Hero Parallax",
      "Parallax Grid Scroll",
      "パララックス",
    ],
  },
  {
    name: "StickyScrollReveal",
    title: "スクロールで切り替わる説明（左に文章・右に貼り付く図）",
    purpose:
      "左の段落をスクロールすると、右に貼り付いた図がいま読んでいる段落に合わせて切り替わる紹介。",
    ref: "Aceternity UI Sticky Scroll Reveal",
    tags: ["layout", "scroll", "sticky"],
    aliases: [
      "StickyScrollReveal",
      "Sticky Scroll Reveal",
      "スティッキースクロール",
      "スクロール連動",
    ],
  },
  {
    name: "TracingBeam",
    title: "読んだところまで伸びる縦の光線（記事の左線）",
    purpose:
      "記事の左に沿った線が、読み進めた位置まで光りながら伸びていく装飾。",
    ref: "Aceternity UI Tracing Beam",
    tags: ["effect", "scroll", "article"],
    aliases: ["TracingBeam", "Tracing Beam", "光線", "読み進め線"],
  },
  {
    name: "ScrollTimeline",
    title: "スクロールで線が伸びる年表（貼り付く年見出し）",
    purpose:
      "年や日付の見出しが貼り付き、スクロールに合わせて縦線が色づいて伸びていく年表・沿革。",
    ref: "Aceternity UI Timeline",
    tags: ["display", "timeline", "scroll"],
    aliases: [
      "ScrollTimeline",
      "Timeline",
      "年表",
      "沿革",
      "スクロールタイムライン",
    ],
  },
];

const dir = join(projectRoot, "scripts/catalog/ui-library");
const store = new CatalogStore();
const existing = await store.list();
const bySource = new Map(
  existing.map((s) => [String(s.source?.path ?? ""), s]),
);
let updated = 0;
const now = new Date().toISOString();
let added = 0;
for (const s of SPECS) {
  const ext = s.ext ?? "tsx";
  const rel = `scripts/catalog/ui-library/${s.name}.${ext}`;
  const prev = bySource.get(rel);
  const read = async (f: string) =>
    (await readFile(join(dir, f), "utf8")).replace(/\r\n/g, "\n");
  const code = await read(`${s.name}.${ext}`);
  const exampleCode = await read(`${s.name}.example.tsx`);
  const impl = {
    name: `${s.name}.${ext}`,
    language: ext === "ts" ? "typescript" : "tsx",
    code,
    role: "implementation" as const,
  };
  // 拡張子付き（qrEncode.ts など）はそのまま、拡張子なしは .tsx として読む
  const extras = await Promise.all(
    (s.extra ?? []).map(async (n) => {
      const file = /\.tsx?$/.test(n) ? n : `${n}.tsx`;
      return {
        name: file,
        language: file.endsWith(".tsx") ? "tsx" : "typescript",
        code: await read(file),
        role: "implementation" as const,
      };
    }),
  );
  const example = {
    name: "Example.tsx",
    language: "tsx",
    code: exampleCode,
    role: "example" as const,
  };
  const analyzed = analyzeFiles([impl, ...extras]);
  const deps = [
    {
      name: "react",
      range: null,
      kind: "peer" as const,
      notes: "React 18 以上。確認済みの組み合わせは検証記録を参照。",
    },
    ...(s.portal
      ? [
          {
            name: "react-dom",
            range: null,
            kind: "peer" as const,
            notes:
              typeof s.portal === "string" ? s.portal : "createPortal を使用。",
          },
        ]
      : []),
    ...(s.category === "Hooks"
      ? []
      : [
          {
            name: "tailwindcss",
            range: null,
            kind: "style" as const,
            notes: "標準ユーティリティのみ使用。テーマ拡張は不要。",
          },
        ]),
  ];
  const snippet = normalizeSnippet({
    schemaVersion: 2,
    id: prev?.id ?? randomUUID(),
    title: s.title,
    description: [
      s.purpose,
      s.category === "Hooks"
        ? "前提・注意: React 18以上が必要。ブラウザ環境（window / document）で動作する。"
        : "前提・注意: React 18以上・Tailwind CSS 3以上が必要。利用先のTailwindのcontentまたはsourceにコピー先ファイルを含める。",
      `設計参考: ${s.ref}（実装は独自。外部 UI ライブラリには依存しない）。`,
      "出典: 本リポジトリで作成（scripts/catalog/ui-library）。",
    ].join("\n"),
    technologies: ["React", "TypeScript"],
    category: s.category ?? "Components",
    tags: [
      ...(s.category === "Hooks" ? ["react"] : ["ui", "tailwind"]),
      ...s.tags,
    ],
    files: [impl, ...extras, example],
    favorite: prev?.favorite ?? false,
    createdAt: prev?.createdAt ?? now,
    updatedAt: now,
    revision: prev ? prev.revision + 1 : 1,
    reuse: {
      status: "ready",
      purpose: s.purpose,
      useCases: [`${s.title}が必要な画面を実装するとき。`, s.purpose],
      notFor: [
        "サーバー処理だけで完結させる用途",
        "外部 UI ライブラリ（MUI・Vuetify 等）の完全な代替",
      ],
      aliases: [
        s.name,
        "ui",
        "tailwind",
        "UI",
        "部品",
        ...s.aliases,
        ...s.tags,
      ],
      runtime: "browser",
      ssr: "client-only",
      dependencies: deps,
      requirements: [
        ...(s.category === "Hooks"
          ? []
          : [
              "Tailwind CSSを設定し、コピー先をcontent/source走査対象に含める。",
            ]),
        'DOMが使えるクライアント側で実行する。Next.jsではクライアント境界（"use client"）内に配置する。',
      ],
      exports: analyzed.exports,
      exampleFiles: ["Example.tsx"],
      steps: [
        "対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。",
        `実装ファイル ${[impl, ...extras].map((f) => f.name).join("、")} を同じフォルダへ配置し、importパスを調整する。`,
        "Example.tsxを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。",
      ],
      adaptations: [
        "配置先・importパス・名前を対象アプリの規約に合わせる。",
        "色（blue / slate 等）・角丸・余白を既存のデザイントークンへ置き換える。",
      ],
      invariants: [
        "キーボード操作と ARIA 属性を維持する。",
        "イベント・タイマー・購読は破棄時に解放する。",
      ],
      limitations: [
        "目視・キーボード操作の確認は利用先で行う。",
        "日本語UI文言を含む。多言語化は利用先で対応する。",
      ],
      checks: [
        "対象アプリの型チェック・ビルドを実行する。",
        "表示・クリック・キーボード操作・狭い画面（320px）を確認する。",
        "アンマウント後にイベント・タイマーが残らないことを確認する。",
      ],
    },
    source: {
      path: rel,
      commit: null,
      sha256: createHash("sha256").update(code).digest("hex"),
      modified: false,
    },
    provenance: [
      {
        file: `${s.name}.${ext}`,
        path: rel,
        commit: null,
        note: `本リポジトリで作成。設計参考: ${s.ref}`,
      },
    ],
  });
  if (sameAuthored(prev, snippet)) continue;
  await store.write(keepVerification(prev, snippet));
  if (prev) updated++;
  else added++;
}
console.log(`updated ${updated}, registered ${added} UI components`);
