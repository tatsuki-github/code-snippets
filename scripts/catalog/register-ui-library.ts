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

type Spec = { name: string; title: string; purpose: string; ref: string; tags: string[]; aliases: string[]; portal?: boolean; note?: string };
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
];

const dir = join(projectRoot, 'scripts/catalog/ui-library');
const store = new CatalogStore();
const existing = await store.list();
const bySource = new Set(existing.map((s) => String(s.source?.path ?? '')));
const now = new Date().toISOString();
let added = 0;
for (const s of SPECS) {
  const rel = `scripts/catalog/ui-library/${s.name}.tsx`;
  if (bySource.has(rel)) continue;
  const code = (await readFile(join(dir, `${s.name}.tsx`), 'utf8')).replace(/\r\n/g, '\n');
  const exampleCode = (await readFile(join(dir, `${s.name}.example.tsx`), 'utf8')).replace(/\r\n/g, '\n');
  const impl = { name: `${s.name}.tsx`, language: 'tsx', code, role: 'implementation' as const };
  const example = { name: 'Example.tsx', language: 'tsx', code: exampleCode, role: 'example' as const };
  const analyzed = analyzeFiles([impl]);
  const deps = [
    { name: 'react', range: null, kind: 'peer' as const, notes: 'React 18 以上。確認済みの組み合わせは検証記録を参照。' },
    ...(s.portal ? [{ name: 'react-dom', range: null, kind: 'peer' as const, notes: 'createPortal を使用。' }] : []),
    { name: 'tailwindcss', range: null, kind: 'style' as const, notes: '標準ユーティリティのみ使用。テーマ拡張は不要。' },
  ];
  const snippet = normalizeSnippet({
    schemaVersion: 2, id: randomUUID(), title: s.title,
    description: [s.purpose, '前提・注意: React 18以上・Tailwind CSS 3以上が必要。利用先のTailwindのcontentまたはsourceにコピー先ファイルを含める。', `設計参考: ${s.ref}（実装は独自。外部 UI ライブラリには依存しない）。`, '出典: 本リポジトリで作成（scripts/catalog/ui-library）。'].join('\n'),
    technologies: ['React', 'TypeScript'], category: 'Components', tags: ['ui', 'tailwind', ...s.tags],
    files: [impl, example], favorite: false, createdAt: now, updatedAt: now, revision: 1,
    reuse: {
      status: 'ready', purpose: s.purpose, useCases: [`${s.title}が必要な画面を実装するとき。`, s.purpose],
      notFor: ['サーバー処理だけで完結させる用途', '外部 UI ライブラリ（MUI・Vuetify 等）の完全な代替'],
      aliases: [s.name, 'ui', 'tailwind', 'UI', '部品', ...s.aliases, ...s.tags],
      runtime: 'browser', ssr: 'client-only', dependencies: deps,
      requirements: ['Tailwind CSSを設定し、コピー先をcontent/source走査対象に含める。', 'DOMが使えるクライアント側で実行する。Next.jsではクライアント境界（"use client"）内に配置する。'],
      exports: analyzed.exports, exampleFiles: ['Example.tsx'],
      steps: ['対象アプリのAGENTS.md、既存実装、package.json、スタイル方式を確認する。', `実装ファイル ${s.name}.tsx を同じフォルダへ配置し、importパスを調整する。`, 'Example.tsxを参考に呼び出しを組み込む。使用例自体は実装ファイルへ混ぜない。'],
      adaptations: ['配置先・importパス・名前を対象アプリの規約に合わせる。', '色（blue / slate 等）・角丸・余白を既存のデザイントークンへ置き換える。'],
      invariants: ['キーボード操作と ARIA 属性を維持する。', 'イベント・タイマー・購読は破棄時に解放する。'],
      limitations: ['目視・キーボード操作の確認は利用先で行う。', '日本語UI文言を含む。多言語化は利用先で対応する。'],
      checks: ['対象アプリの型チェック・ビルドを実行する。', '表示・クリック・キーボード操作・狭い画面（320px）を確認する。', 'アンマウント後にイベント・タイマーが残らないことを確認する。'],
    },
    source: { path: rel, commit: null, sha256: createHash('sha256').update(code).digest('hex'), modified: false },
    provenance: [{ file: `${s.name}.tsx`, path: rel, commit: null, note: `本リポジトリで作成。設計参考: ${s.ref}` }],
  });
  await store.write(snippet);
  added++;
}
console.log(`registered ${added} UI components`);
