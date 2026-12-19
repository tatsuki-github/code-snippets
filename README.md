# Code Snippets

React と TypeScript のコードをローカルで管理するアプリです。Node.js 20.19 以降または 22.12 以降が必要です。

```bash
npm install
npm run dev
```

http://127.0.0.1:10081 を開いてください。データは `data/snippets/` に保存されます。画面のエクスポートから JSON のバックアップを取得できます。フロントエンドと API はローカルホストのみで待ち受けます。

`npm run build` で型検査とフロントエンドのビルドを実行します。保存したコードは「プレビュー」を開いたときだけ、分離したiframe内で実行します。

## 検証とCI

```bash
npm test                         # カタログ・API・部品の振る舞い
npm run build                    # 型検査とWeb / MCPビルド
npm run check:snippets            # 全登録部品のスキーマ・型・構文
npm run catalog:check             # 正本と生成物の一致
npx playwright install chromium # 初回のみ
npm run test:e2e                  # 管理画面の作成・編集・409競合・削除・検索・プレビュー
npm run catalog:test-databricks -- --no-record # Databricks 部品の同梱テスト（要 pyspark / delta-spark / Java）
npm run check:examples            # 代表4案件を独立した依存環境で型検査・テスト・ビルド
npm run check:integration -- --no-record # MCP経由で新規Vite / Next.js / Node環境に導入
npm run format:check              # 管理アプリと検証コードの書式
python3 scripts/catalog/terraform-doccheck.py scripts/catalog/scaffold-library # Terraform の引数名を公式文書と照合（要 python-hcl2・ネットワーク）
```

ブラウザテストは一時ディレクトリにデータを作り、APIを20180、画面を10083で起動します。`data/snippets/` は書き換えません。管理画面は一覧の概要だけを取得し、コード本文は選択時に取得します。検索はサーバーで本文まで調べ、既定では関連度順、検索語が空の場合は更新順です。保存後は対象の項目だけを更新します。

CIは上記の検証に加え、PRとmainへのpushで変更されたサンプル案件・利用記録で紐づく案件・代表案件を検証します。週次と手動実行では全案件を8グループに分けて検証します。`invoice-admin` は `prepare:check` で無視対象のライブラリをMCPから再取得するため、事前にルートで `npm ci && npm run build:mcp` を実行してください。案件の検証は `EXAMPLE_PROJECTS='["invoice-admin"]' npm run check:examples` のように絞れます。全案件の計画は `node scripts/plan-examples.mjs --all` で確認できます。

`catalog:verify` は同じfingerprintに対する既存の検証記録を保持して型検査を更新します。変更前の検証は `verificationHistory` に保存し、変更後の成功としては表示しません。`check:integration` に `--no-record` を付けると正本へ記録しません。

## PC の作業を自動化する

ファイル・コマンド・アーカイブ・定期実行の部品として、`fsScan`（走査）・`fsPlan`（計画・dry-run・実行・取り消し）・`fsRename`（一括リネーム・仕分け）・`fsDuplicates`（重複ファイル）・`fsRetention`（世代管理）・`fsSync`（フォルダ同期）・`runCommand`（外部コマンドの安全な実行と ffmpeg・ImageMagick・ssh・rsync などの引数ビルダー）・`zipArchive`（ZIP の作成・安全な展開）・`jobScheduler`（定期実行）・`csvStream`（巨大 CSV のストリーム処理）・`logAnalyzer`（ログ解析）・`fsWatch`（フォルダ監視）があります。ファイルを変更する処理はすべて「計画 → 検査 → dry-run → 実行 → 取り消し」を通ります。依頼別の使い方と、できないことは [skills/pc-automation/SKILL.md](skills/pc-automation/SKILL.md) にあります。

CLI・デスクトップアプリの部品として `cliTerminal`（色・日本語の表・進捗・対話・標準入力・終了コード・シェル補完）・`appState`（階層設定・版つきの設定保存・単一インスタンス・ローテーションログ・クラッシュレポート）・`desktopScaffold`（Electron・Manifest V3 拡張・VS Code 拡張の安全な雛形）があります。使い方と限界は [skills/cli-desktop-builder/SKILL.md](skills/cli-desktop-builder/SKILL.md) にあります。

データ処理の部品として `tableOps`（結合・集計・ピボット・重複除去・型の推定。SQLite と照合）・`statsKit`（統計・移動平均・外れ値・ヒストグラム・リサンプル。numpy と照合）・`jsonDiff`（RFC 6902 の差分とパッチ）・`fuzzyMatch`（あいまい一致・日本語の名寄せ）・`configFormats`（TOML・YAML の安全な読み取り。tomllib・PyYAML と照合）があります。使い方と限界は [skills/data-processing/SKILL.md](skills/data-processing/SKILL.md) にあります。

Web・API 連携の部品として `httpClient`（再試行・指数バックオフ・Retry-After・タイムアウト・レート制限・サーキットブレーカー・ページング・GraphQL・冪等キー）・`mockServer`（テスト用のモック HTTP サーバー）・`wsServer`（RFC 6455 の WebSocket サーバー）があります。いずれも実際の HTTP・TCP 通信で検証しています。使い方と限界は [skills/api-integration/SKILL.md](skills/api-integration/SKILL.md) にあります。

`jsonSchema`（JSON Schema の検証。Python の jsonschema と照合）・`textDiff`（Myers 法の差分と unified diff。GNU diff・patch と照合）・`xmlConvert`（XML ⇄ JSON。lxml と照合）・`htmlTables`（HTML の表の抽出。BeautifulSoup と照合）・`jsonPath`（RFC 9535 の JSONPath。準拠実装と照合）・`markdown`（CommonMark + 表。markdown-it と照合）・`parquet`（Parquet の読み取り。PyArrow と照合）・`unitConvert`（単位・通貨の換算。pint・decimal と照合）もデータ処理の部品として加わりました。LLM 関連では `llmText`（トークン数の概算・予算への切り詰め・長文の分割要約）を追加し、既存の LLM の部品との選び方は [skills/ai-workflow/SKILL.md](skills/ai-workflow/SKILL.md) にあります。

## アプリ・システムを作る

仕様を書くだけで動く業務システムの部品として `appRuntime`（業務システムの生成実行）があります。データの種類・項目・役割・承認フロー・通知・添付を書くと、ログイン・役割別の権限・SQLite・JSON API・管理画面・楽観ロック・監査ログ・CSV 出力に加えて、ファイルの添付、通知（画面の未読 + メール / Slack 向けの送信待ち）、承認フロー（申請・複数人の承認・却下・履歴・確定後の変更禁止）、ユーザー管理（管理者の画面で追加・招待メール・役割変更・無効化・一時パスワード）、パスワード再設定（本人の変更・メールのリンク）、多要素認証（TOTP・QR コードで登録・リカバリーコード・役割ごとの必須化）が動きます。在庫・顧客・案件・予約・購買申請・稟議・台帳のようなシステムを、仕様の書き換えだけで作り分けます。ほかの種類（API・CLI・バッチ・Bot・データ処理・デスクトップ・自動化）の作り方、独自の業務ルールの足し方、できないことは [skills/app-builder/SKILL.md](skills/app-builder/SKILL.md) にあります。

```bash
# MCP の search_snippets で「業務システムの生成実行」を検索 → get_snippet_files で取得し、example.ts の仕様を書き換える
APP_SECRET=$(openssl rand -hex 32) ADMIN_PASSWORD=<10文字以上> npx tsx src/main.ts   # http://127.0.0.1:3000
```

## サイトを作る

依頼から多ページの静的サイトを作る部品として `siteBuilder`（サイト一式の生成）があります。ページ・区画・テーマ・記事のデータを渡すと、HTML・CSS・`sitemap.xml`・`robots.txt`・`feed.xml`・`404.html`・`_headers` を返します。会社・店舗・クリニック・教室・ポートフォリオ・イベント・採用・ブログなどを、区画の組み合わせとテーマだけで作り分けます。依頼別のページ構成と、静的サイトで足りない要件（フォーム受信・予約・会員・決済など）の扱いは [skills/site-builder/SKILL.md](skills/site-builder/SKILL.md) にあります。

```bash
# MCP の search_snippets で「サイト一式の生成」を検索 → get_snippet_files で取得し、example.ts の内容を書き換えて実行
npx tsx site/build.ts   # dist/ に一式を出力（Cloudflare Pages / Netlify / GitHub Pages にそのまま置ける）
```

## 抽出した共通パーツ

aiplatformから抽出したUI・ユーティリティの一覧は [共通パーツ一覧](docs/extracted-snippets.md) を参照してください。出典、取得時のコミット、実行環境、追加ライブラリ、利用上の制約はスニペットの説明に記録しています。元ファイルの内容のSHA-256も出典メタデータに保持しています。

Tailwind CSSを使うUIをコピーする場合、利用先でTailwindを設定し、コピー先をスタイル生成の走査対象に含めてください。登録されたコードは自動実行されません。

```bash
npm run check:snippets  # JSONの整合性と、抽出コードを含む全スニペットの型チェック
npm test               # 非同期処理・文字コード・UI描画などの振る舞いを確認
```


## コード／プレビュー

スニペットを選び、詳細画面の「プレビュー」を押すとUIを確認できます。登録済みの共通UI17種類には操作用のサンプルを用意しています。「コード」でソース表示に戻れます。

独自のコンポーネントやHookの使用例は、同じスニペットに `Preview.tsx` を追加してdefault exportしてください。このファイルが組み込みサンプルより優先されます。

```tsx
// Preview.tsx
import { Button } from './Button';
export default function Preview() {
  return <Button onClick={() => console.log('clicked')}>クリック</Button>;
}
```

TypeScript／JSX、同じスニペット内のファイル参照、CSS、JSON、Tailwind CSSに対応します。外部依存はReact、React DOM、prism-react-renderer、react-icons/fi・io5を使用できます。その他の依存やコンパイルエラーは画面に表示します。型の正しさはプレビュー時の変換とは別に確認してください。

プレビューはsandbox付きiframeで実行し、親画面のDOM・ストレージへのアクセスと外部通信を制限しています。APIアクセス・Cookie・外部画像・ポップアップを必要とする例はこのプレビューでは動作しません。CPUやメモリの消費を制限する実行環境ではないため、信頼するコードで利用してください。UIを持たないユーティリティには案内を表示します。

## Claude Code / デスクトップへのプラグイン導入

このリポジトリはプラグインのマーケットプレイスを兼ねています。MCPサーバーと使い方のスキルが入ります。

```sh
claude plugin marketplace add t-tsuchiyama-7056/code-snippets
claude plugin install code-snippets --marketplace t-tsuchiyama-7056/code-snippets
```

mainに push すると `Rebuild plugin bundle` ワークフローが `plugin-dist/index.mjs` を再生成してコミットし、プラグインはコミットSHAで更新を検知します。ローカルで反映するときは `npm run build:plugin` を実行します（`catalog:sync` にも含まれます）。非公開リポジトリの自動更新には、環境変数 `GITHUB_TOKEN` が必要です。

## AIによる別アプリへの導入

MCPは読み取り専用のスニペットカタログです。検証済み・テスト同梱の絞り込み、Workers / Deno / Bun への適合の推定、案件の構成例（レシピ）、利用先の規約に合わせたファイル取得にも対応します。日本語の依頼文で検索し、導入条件と検証項目を確認した版の実装・使用例を一括取得できます。`implement_with_snippets` プロンプトには、部品選びから利用先の動作確認までの手順が入っています。 [AI向け利用手順](docs/ai/README.md) · [ファイル参照用の索引](ai/README.md) · [スキャン抽出パーツ](docs/scanned-snippets.md)

```sh
npm run build            # WebとMCPをビルド
npm run catalog:generate # AI向けファイルを生成
npm run catalog:check    # 正本との一致を確認
```



## 部品・案件カタログ

Databricks / クラウド公式 SDK / Next.js・AI チャット・RAG・Supabase 土台 / 案件向け定型機能 / AI ワークフロー・エージェント・ボット 50 案件 / コンテナ・サンドボックス 30 案件の詳細一覧は **[docs/CATALOG.md](docs/CATALOG.md)** にまとめています。

## 品質について

全スニペットのレビュー結果・修正内容・保証できない範囲は [docs/quality-review.md](docs/quality-review.md) を参照してください。`readiness: draft`（タグ `app-specific`）のスニペットは、元アプリ固有の要素を含むため、そのままでは他案件に流用できません。

他案件への導入しやすさについては [再利用レビュー](docs/reuse-review.md) を参照してください。MCP では `readiness: "ready"` で候補を絞り、bundle の依存不足・同名ファイルの衝突・配置例を確認できます。[導入手順](docs/ai/README.md#別案件へ導入する最短の手順)に沿って、必要な実装と使用例を取得してください。
