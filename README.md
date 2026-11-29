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


## 成果物を作る部品

コード以外の納品物を作る部品も収録しています（タグ `成果物・出力`、外部ライブラリなし、同梱テストつき）。Excel の書き出し（`xlsxWrite`）、請求書・見積書などの印刷用 HTML（`invoiceHtml`）、SVG グラフ（`svgChart`）、QR コード（`qrCode`）、Markdown からのスライド（`mdSlides`）、ランディングページ（`landingPage`）、SQL からの ER 図とテーブル定義書（`sqlToMermaid`）、コマンドラインツールの引数解析（`cliArgs`）です。文書のひな形として、提案書・要件定義書・基本設計書・テスト計画書・運用手順書も追加しました（タグ `template`）。

`tests/biz-deliverables.test.ts` では、書き出した Excel を `xlsxRead` で読み戻し、QR コードを独立したデコーダーで読み取り、成果物の依頼文から目的の部品が検索の先頭に出ることを確認しています。検索結果には一致の確からしさ（`match.confidence`）が付き、該当する部品がない依頼は `low` と注意書きで分かります。

## Databricks の案件向けの部品

Databricks のレイクハウスを構築する案件向けに、PySpark / SQL / 設定ファイルの部品を収録しています（`scripts/catalog/databricks-library`、タグ `Databricks`）。取り込み（`bronze_ingest`）、整形（`spark_clean`）、データ品質（`dq_checks`）、MERGE と SCD Type 2（`delta_merge`）、Bronze → Silver → Gold の日次ジョブ（`lakehouse_job`）、宣言型パイプライン（`dlt_pipeline`）、表の保守（`delta_maintenance`）、Unity Catalog の権限と初期設定（`uc_grants`・`uc_setup.sql`）、Asset Bundles と CI（`databricks.yml`・`ci-databricks.yml`）、環境別の設定（`dbx_config`）、テスト雛形（`conftest.py`）です。アプリから SQL ウェアハウスへ問い合わせる TypeScript のクライアント（`databricksSql`）と、データ基盤設計書のテンプレートも追加しました。

難度の高い案件向け（タグ `advanced`）には、遅れて届いた変更や訂正を含む SCD Type 2（`scd2_history`）、Change Data Feed による増分処理（`cdf_incremental`）、ストリームからの upsert（`stream_merge`）、移行での新旧データの突き合わせ（`table_reconcile`）、スキーマの安全な変更（`schema_evolution`）、複数の表の巻き戻し（`delta_recovery`）、競合の再試行・排他・再開できるバックフィル（`job_control`）、リークのない学習データの作成（`point_in_time_join`）、性能の診断（`perf_diagnose`）、個人情報の削除依頼（`pii_erasure`）、費用と運用の監視クエリ（`system_tables_monitoring.sql`）、移行計画書と本番移行前チェックリストがあります。

```bash
pip install -r scripts/catalog/databricks-library/requirements-test.txt   # Java 17 以上が必要
npm run catalog:test-databricks -- --no-record                            # 部品ごとに展開して pytest を実行
```

テストはローカルの PySpark + Delta Lake で実行します。実際の Databricks ワークスペースでは実行していないため、Unity Catalog・Auto Loader・パイプラインの実行・`databricks bundle validate` は利用先で確認してください。検証した範囲は [AI向け利用手順](docs/ai/README.md) の表にまとめています。

## クラウドの公式 SDK を使う部品

Azure・AWS・Google Cloud の公式 SDK を使う TypeScript と Python の部品を収録しています（`scripts/catalog/cloud-library`、タグ `公式SDK`）。どれもキーや接続文字列をコードに書かず、Azure は DefaultAzureCredential / マネージド ID、AWS は既定の資格情報チェーン（IAM ロール）、Google Cloud は ADC で認証します。

- **Azure（TypeScript 11 件・Python 10 件・IaC 2 件）:** 資格情報の選択、Cosmos DB（ETag 楽観ロック・継続トークン）、Blob Storage（上書き禁止・ユーザー委任 SAS）、Key Vault、Service Bus、Azure OpenAI（Entra ID 認証）、Functions の HTTP とトリガー（v4 / Python v2 モデル・ID ベース接続）、Durable Functions（チェーン・ファンアウト・承認待ち・監視）、App Service（Node 22 の起動処理と Bicep / Terraform）
- **AWS（TypeScript 5 件・Python 5 件）:** S3、DynamoDB、SQS、Lambda のハンドラー、Secrets Manager
- **Google Cloud（TypeScript 5 件・Python 5 件）:** Cloud Storage、Firestore、Pub/Sub、Cloud Run functions のハンドラー、Secret Manager

```bash
npm run catalog:test-snippets -- --no-record                               # TypeScript の同梱テスト（vitest）
pip install -r scripts/catalog/cloud-library/requirements-test.txt
npm run catalog:test-cloud-python -- --no-record                           # Python の同梱テスト（pytest）
```

テストは偽のクライアントで動き、実際のクラウドへは接続しません。ロールの割り当て・実環境での読み書き・`az bicep build` / `terraform validate` は利用先で確認してください。型検査のために公式 SDK を devDependencies に入れています（アプリ本体は使いません）。

## 案件の土台（Next.js・AI チャット・RAG・Postgres・Supabase など）

受託案件の立ち上げで毎回書く土台を、TypeScript と Python で収録しています（`scripts/catalog/stack-library`、タグ `案件の土台`）。キーや接続文字列はコードに書かず、環境変数とマネージド ID から読みます。

- **Next.js（6 件）:** Server Action、Route Handler、認証の proxy.ts（Next 16）、環境変数の検証、metadata、error / not-found
- **AI チャット（4 件）:** Vercel AI SDK のモデル選択（Claude / Azure OpenAI）、streamText の Route Handler、useChat の画面、ツール呼び出し
- **RAG（5 件）:** 埋め込み、Azure AI Search・pgvector・Cosmos DB のベクトル検索、検索結果を根拠にした回答
- **Postgres（4 件）:** Drizzle のスキーマ・接続とリポジトリ・マイグレーションとシード、Prisma のスキーマと接続
- **Supabase（5 件）:** SSR のクライアント、Auth（サインイン・コールバック）、Realtime、Edge Functions、型付きクエリ
- **認証（3 件）:** Auth.js v5（beta）、Entra External ID、Clerk
- **FastAPI（3 件）:** アプリの土台、Pydantic の CRUD ルーター、JWT 認証
- **監視（3 件）:** Sentry（Next.js）、Application Insights、OpenTelemetry の Node SDK
- **Cloudflare Workers（4 件）:** Hono の API、D1 のリポジトリ、Hono RPC のクライアント、Cron と Queues
- **Express（1 件）:** Express 4 の API の土台（async の例外・リクエスト ID・セキュリティヘッダー・CORS・zod の検証・problem+json・グレースフルシャットダウン）
- **多言語化（3 件）:** next-intl のルーティングとメッセージ、訳のキーの突き合わせ、日付・数値の書式
- **テンプレート（2 件）:** 稼働報告書（準委任の時間精算）、業務委託基本契約書（準委任型）。どちらも一般的な雛形で、法的助言ではありません。

案件の穴を埋める部品（依頼文で検索して見つからなかったものから追加。いずれもテスト同梱）は、次のように分野で探せます。

- **経理・人事・税:** 請求の締め日と支払サイト（`billingTerms`）、減価償却（`depreciation`）、予算差異と損益分岐点（`budgetVariance`）、資金繰り予測（`cashflowForecast`）、棚卸資産の原価（`inventoryCosting`）、簡易課税（`simplifiedTax`）、有給休暇（`paidLeave`）、年度・四半期・ISO 週（`fiscalCalendar`）、不動産の利回り（`realEstateYield`）、明細の自動分類（`categorizeTransactions`）
- **EC・予約・会員:** カート合計（`cartTotals`）、部分返金（`partialRefund`）、キャンセル料とキャンセル待ち（`cancellationPolicy`）、回数券（`ticketBook`）、会員ランク（`memberTier`）、重み付き抽選（`weightedLottery`）、ガチャの天井（`gachaPity`）
- **認証・権限・運用:** CAPTCHA 検証（`captchaVerify`）、リフレッシュトークンのローテーション（`refreshRotation`）、招待リンク（`inviteLinks`）、期限つき一時権限（`temporaryGrant`）、同意の履歴（`consentLedger`）、メールの正規化（`emailNormalize`）、NG ワード（`ngWordFilter`）
- **分散処理・基盤:** 分散ロック（`leaseLock`）、冪等なメッセージ消費（`idempotentConsumer`）、順序入れ替わり対策（`sequenceGate`）、再開できるバッチ（`checkpointRunner`）、タグ付きキャッシュ（`taggedCache`）、DataLoader（`dataLoader`）、サガ（`sagaRunner`）、ハッシュリング（`consistentHash`）、並び順キー（`fractionalIndex`）、アラートの重複抑制（`alertDedup`）、オンライン状態（`presenceTracker`）
- **データ・分析:** A/B テスト（`abExperiment`）、SaaS 指標（`saasMetrics`）、管理図（`controlChart`）、テクニカル指標（`technicalIndicators`）、時系列の集約と間引き（`timeseriesRollup`）、巡回ルート（`routeOptimizer`）、成績の統計（`scoreStats`）、温度の逸脱と積算温度（`temperatureExcursions`）、重複レコードの統合（`recordSurvivorship`）
- **日本語・出力:** 数値の万・億・漢数字（`jaNumber`）、五十音の並び替え（`jaSort`）、JSON-LD（`jsonLd`）、OGP 画像（`ogpCard`）、リリースノート（`releaseNotes`）、オフライン同期のマージ（`syncMerge`）
- **言語別:** Python の汎用部品（安全な ZIP 展開・文字コード判定・同時実行数の制限・JSON ログ・原子的な書き込み・和暦・メール・環境変数）、Go の HTTP API の土台（`http_kit`）
- **文書のひな形:** 議事録・障害報告書・変更管理申請書・WBS とリスク管理表・稟議書・日報と週報・利用規約・プライバシーポリシー・特商法表記・事業計画書・ペルソナとジャーニー（法務の 3 件は骨子で、公開前に専門家の確認が必要）

```bash
npm run catalog:test-snippets -- --no-record                               # TypeScript の同梱テスト（vitest）
pip install -r scripts/catalog/stack-library/requirements-test.txt
npm run catalog:test-stack-python -- --no-record                           # FastAPI の同梱テスト（pytest）
```

テストは偽のクライアントと差し替えたモデルで動き、IdP・クラウド・DB・Cloudflare へは接続しません。Next.js の実ビルドでの描画、`wrangler dev`、`prisma validate` / `prisma generate` は利用先で確認してください。型検査のために使うライブラリを devDependencies に入れています（アプリ本体は使いません）。

## 案件向けの定型機能

認証（JWT・パスワード・2FA・OAuth・RBAC・Webhook 署名）、金額・消費税・インボイス、日本向け（祝日・和暦・かな・郵便番号・電話番号）、CSV・ページネーション・ファイル検証、メール・ジョブ・署名付き URL、Slack／LINE／GAS／スクレイピング、生成 AI（Claude クライアント・ストリーミング・ツール利用・構造化出力・RAG・コスト管理・個人情報マスキング）を、外部ライブラリなしの TypeScript で収録しています（`scripts/catalog/biz-library`、タグ `authored`）。

案件の立ち上げ用に、HTTP API の雛形（ルーター・ミドルウェア・入力検証・CRUD・認証 API・Node サーバー）、SQL スキーマ（RBAC・監査ログ・楽観ロック・請求）、管理画面の部品（データテーブル・ウィザード・認証ガード・レイアウト・useForm・useQuery）、インフラ設定（GitHub Actions・Docker・compose・wrangler）、テストの雛形（API・React・E2E・pytest）、納品用の文書（セキュリティチェックリスト・見積書・ヒアリングシート・納品チェックリスト・README）も収録しています（タグ `scaffold`）。

`examples/invoice-admin` は、これらのスニペットを MCP サーバー経由で取得して組み立てた通し検証用のダミー案件（会員登録・顧客管理・請求書・CSV・Docker）です。つなぎ目の確認と、案件の進め方の参考に使えます。

`examples/salon-booking` は、より実案件に近い2本目のダミー案件（予約・Stripe事前決済と返金・LINE/メール通知・二要素認証・権限・監査ログ）です。案件の想定と見積は `examples/salon-booking/docs/案件概要.md`。構築中に見つかった不足は `authApi`（ロール・二要素認証）、`stripeApi`（動的金額・返金）、`httpApp`（5xx のメッセージ）、SQL 3種（例ブロックの分離）へ反映し、`sqliteDb`・`sqliteRepository`・`bookingSlots` を新規に追加しました。

`examples/kintai-hub` は、比較ビズに実在する見積依頼（勤怠打刻・CSV出力・給与明細配布）をもとにした3本目のダミー案件です。構築中に見つかった不足を、`csv`（Shift_JIS 出力）として反映し、`pin`（暗証番号）と `workHours`（労働時間の集計）を新規に追加しました。

`examples/oyo-trainer` は、YOUTRUST の生成AI受託開発の募集にある案件例をもとにした4本目のダミー案件（応対トレーニングAI）です。AI 系スニペットの実用検証で、`claudeClient`/`claudeStream`（中止・無通信タイムアウト）、`sse`（サーバー側の送信）、`nodeServer`（切断の伝播）、`structuredOutput`（独自検証）、`envConfig`（小数）を修正し、`textSearch`（日本語全文検索）を追加しました。

`examples/fukushi-billing` は、比較ビズの見積依頼（障害福祉サービス向け請求業務）をもとにした5本目のダミー案件です（個人情報の暗号化・Excel 取り込み・請求の確定フロー）。実用検証で `wareki`（全角・表記ゆれ・`parseJpDate`）と `csv`（`decodeCsvBytes`）を改善し、`fieldCrypto`・`xlsxRead`・`tableImport` を追加しました。

`examples/audit-verifier` は、比較ビズ案件 992884（監査手続検証エンジンの RFP）をもとにした6本目のダミー案件です。AI・時刻・乱数に依存しない決定論の判定カーネル（確定／未確定／欠損の3値論理）、仕様書の写像表・決定表の全組合せテスト、評価セットと変異テスト、ルールの版管理・署名、凍結・再実行、ハッシュチェーンの履歴、テナント分離までを実装しています。実用検証で `canonicalJson`・`hashChain`・`ruleExpr`・`rulePackage` を追加し、`money`（`parseJpAmount`）・`kana`（`normalizeCompanyName`）・`validateInput`（`unknown`/`record`）・`httpApp`（`readJsonOptional`）・`apiTestKit`（`put`）・`audit_log.sql`（注意書き）を改善しました。

案件の幅を広げる追加部品（16種、タグ `authored`）も収録しています。外部連携は `chatwork`・`kintoneApi`・`freeeApi`・`twilioSms`・`googleApi`、日本向けは `geo`（都道府県・住所正規化・距離）、認証・データ・基盤は `webauthn`（パスキー）・`magicLink`・`multiTenant`（テナント分離と論理削除）・`imageMeta`（画像検査と EXIF 除去）・`wsClient`（自動再接続の WebSocket）、生成 AI は `visionExtract`（画像・PDF の構造化抽出）・`meetingNotes`（議事録）・`mcpServerTemplate`（自作 MCP サーバー）・`agentMemory`（履歴の要約と記憶）・`promptInjectionGuard`（インジェクションの検知と出力検査）です。いずれも `tests/biz-extended-*.test.ts` で境界値・異常系・攻撃的入力を検証しています。外部サービスへの実接続は未検証です。

`examples/knowledge-chat` は、Wantedly の募集（LLM×検索/生成の新規事業）をもとにした8本目のダミー案件（社内ナレッジ検索チャット: テナント分離・取り込み文書の隔離・出力検査・費用上限）です。実用検証で `sqliteTenantAdapter`・`sqliteUserStore` を新規に追加し、`rag`（`refused`）と `llmCost`（注意書き）を改善しました。

`examples/geo-share` は、IT求人ナビの「GIS空間情報共有プラットフォーム開発」をもとにした9本目のダミー案件（レイヤーと図形の共有・空間検索・共有リンク・履歴）です。実用検証で `geoJson` を新規に追加し、`middleware`（`onPath`: 状態を持つミドルウェアを特定パスだけに適用）を改善しました。

`examples/b2b-market` は、フリーランスHub の「B2B マーケットプレイス（フィンテック組込み）」をもとにした10本目のダミー案件（与信枠・受注フロー・月次請求・入金消込・ブランドへの支払い）です。実用検証で `stateMachine`・`documentNumber`・`sqliteIdempotency` を新規に追加し、`kana`（銀行の振込人名義）と `sqliteDb`（`transaction` の入れ子）を改善、重複していた `corpNumber` を `invoiceNumber` へ統合しました。

`examples/ec-saas` は、レバテックフリーランスの「EC系SaaS改修案件」をもとにした11本目のダミー案件（店舗ごとのデータ分離・税込価格とクーポン・Stripe の通知検証・店舗の外部システムへの Webhook 配信）です。実用検証で `webhookDelivery`・`safeUrl` を新規に追加し、`cors`（判定関数）と `stripeApi`（`expiresAt` の範囲検査）を改善しました。

`examples/used-car-portal` は、エンゲージの「業務委託 フロントエンド」（案件例: 中古車情報サイト）をもとにした12本目のダミー案件（掲載・審査・写真の GPS 除去・ファセット検索・お気に入り・問い合わせ）です。実用検証で `facetSearch` を新規に追加し、`apiTestKit`（バイナリの本文）を改善しました。

`examples/msg-delivery` は、Relance の「アドテク・マーケティングプロダクト新規開発」をもとにした13本目のダミー案件（MFA・招待・組織/アカウントのロール・ポップアップ配信の判定・配信結果の集計）です。実用検証で `urlMatch`・`frequencyCap` を新規に追加し、`magicLink`（`payload`）を改善しました。

`examples/invoice-inbox` は、PE-BANK の「AIバックオフィスSaaS開発」（CQRS・Event Sourcing）をもとにした14本目のダミー案件（AI 請求書読み取り・承認・支払い、追記専用のイベントと参照用の表）です。実用検証で `eventStore` を新規に追加し、`httpApp`（`readBytes`: 読みながら上限を確認）と `validateInput`（`oneOf`）を改善しました。

`examples/lab-pipeline` は、BizDev Tech の「遺伝子解析業務向けシステム機能追加・設計改善支援」をもとにした15本目のダミー案件（検体の受付・プレート配置・解析パイプラインの実行管理・承認・廃棄）です。実用検証で `workflowDag`（依存関係つき処理の実行管理）と `labIds`（ウェル位置・検体 ID の検査文字）を新規に追加し、`documentNumber`（`nextSequence`）を改善しました。

`examples/tax-rules` は、nice-anken の税額計算まわりの案件(NA002771)をもとにした16本目のダミー案件（施行日つきの税率・保険料率、改正の影響確認と承認、差額の調整）です。実用検証で `effectiveDated`（施行日つきの設定値）を新規に追加し、`jpTax`（改正後の税率を受け付ける）と `money`（五捨六入 `halfDown`・銀行丸め `halfEven`）を改善しました。

`examples/price-quote` は、BizDev Tech の価格査定まわりの案件をもとにした17本目のダミー案件（外部価格フィードの差分・異常検知・承認、説明つきの査定と見積）です。実用検証で `feedDiff`（取り込みデータの差分と異常検知）を新規に追加し、`tableImport`（金額セルの `yenCell`）を改善しました。

`examples/support-desk` は、サポート窓口系の案件の類型をもとにした18本目のダミー案件（営業時間で進む SLA、返信待ちでの時計停止、期限超過のエスカレーション）です。実用検証で `slaClock`（営業時間で進む SLA の時計）を新規に追加しました。

`examples/training-lms` は、Findy Freelance の「製造業向けeラーニングプラットフォーム」をもとにした19本目のダミー案件（必須研修の割り当て・確認テスト・修了証の有効期限と更新）です。実用検証で `quizGrading`（出題と採点）を新規に追加し、`jpHolidays`（`addMonths`・`toJstDate`）と `validateInput`（`discriminated`）を改善しました。

`examples/parking-contract` は、ITプロパートナーズの「基幹プロダクト開発（モビリティ×不動産Tech）」をもとにした20本目のダミー案件（月極駐車場の区画の空き・契約の状態・日割り・解約予告と返金・管理会社への送金明細）です。実用検証で `proration`（月額の日割りと解約予告）を新規に追加し、`validateInput`（実在する日付の `date`）を改善しました。

`examples/mall-app` は、HiPro Tech の「大手ショッピングモール運営のアプリ構築・バックエンド開発」をもとにした21本目のダミー案件（駐車料金とお買い上げの無料時間・レシートの二重利用防止・精算の再送対策・先着クーポン）です。実用検証で `parkingFee`（時間貸し駐車場の料金）を新規に追加し、`validateInput`（時差つき日時の `dateTime`）を改善しました。

`examples/hoikuen` は、テクフリの「教育系アプリ（保育園向け）」をもとにした22本目のダミー案件（クラス年齢による入園と進級・おたよりの公開範囲と既読・写真の位置情報除去と公開範囲・写真販売）です。実用検証で `schoolYear`（年度・クラス年齢・学年）を新規に追加し、`imageMeta`（既定で向きを残す）を改善しました。

`examples/wms-allocation` は、Midworks の「物流業界向けシステムの Claude Code 活用による開発手順構築」をもとにした23本目のダミー案件（賞味期限の早い順の引当・納品期限 1/3 ルール・出荷先ごとの日付逆転防止・ピッキングリスト）と、Claude Code と MCP を使った開発手順（`docs/開発手順.md`）です。実用検証で `stockAllocation`（在庫引当）を新規に追加しました。

24〜33本目のダミー案件は、The Forward・ZOOA・TechReach の案件一覧の題名をもとに、各案件で決まりが多い部分を API とテストまで作ったものです（実在の発注元とは無関係で、応募・連絡はしていません）。実用検証で新規に追加・修正した部品を併記します。

| 案件 | 元の題名（サイト） | 内容 | 追加・修正した部品 |
|---|---|---|---|
| `examples/condo-fees` | マンション組合管理システムPJにおける品質管理支援（ZOOA） | 管理費・修繕積立金の月次請求、引落日、滞納の遅延損害金、入金の充当、督促 | `arrears`（`accruedFee` を追加し `dueOnly` を廃止） |
| `examples/receivables` | 債権管理システムリニューアル（TechReach） | 売掛金の年齢別の滞留、消滅時効（承認による更新・催告・訴訟）、貸倒 | `receivables`（無視した記録の理由を `notes` に残す） |
| `examples/assembly` | 組合向け管理システム開発（The Forward） | 総会の招集、議決権行使書、定足数と普通・特別決議の判定 | `quorumVote` |
| `examples/media-delivery` | 動画・電子書籍配信サイトのバックエンド開発（The Forward） | 購入・レンタル・見放題の視聴権利、同時視聴の制限 | `mediaAccess`（未再生のレンタルを後回し、初回再生の期限を修正） |
| `examples/assessment` | 教育・アセスメント領域の新規Webシステム開発（The Forward） | 招待トークンでの受検、制限時間、尺度ごとの偏差値 | `scoreNorm`（`tieBreak` を追加） |
| `examples/supply-order` | 需要家サプライチェーンシステム新規開発（TechReach） | 発注点の提案、発注の確定と入荷予定日、入荷の取り込み | `reorderPlan` |
| `examples/vuln-tracker` | 脆弱性管理SaaSのWebアプリ開発支援（TechReach）・脆弱性管理/サービスの提案/事業化推進支援（ZOOA） | スキャン結果の取り込み、深刻度に応じた対応期限、リスクの受容 | `cvss` |
| `examples/pay-recon` | 大手エンタメサービス決済基盤のモダナイゼーション（The Forward） | 台帳と精算ファイルの突合、二重請求の検知、振込の消込 | `reconcile`（重複・グループの報告を整理） |
| `examples/crew-roster` | 航空系運航・乗員管理システム保守開発支援（TechReach） | 乗員の勤務割の規則チェック（勤務間インターバル・連続勤務・乗務時間）、例外の記録 | `dutyRoster` |
| `examples/shuro-wage` | 福祉事業会社向け 就労支援事業システム 開発支援（ZOOA） | 就労継続支援 B 型の工賃（利用日数の上限・按分・最低工賃・平均工賃月額） | `wageShare` |

34〜43本目のダミー案件は、続けて The Forward・ZOOA・TechReach の案件一覧の題名をもとに、各案件で決まりが多い部分を API とテストまで作ったものです（実在の発注元とは無関係で、応募・連絡はしていません）。

| 案件 | 元の題名（サイト） | 内容 | 追加・修正した部品 |
|---|---|---|---|
| `examples/card-installment` | 大手クレジットカード会社向け基幹システム更改支援（TechReach） | 分割払い・リボ払いの返済予定表、実質年率、締め日・支払日、遅れた入金の充当 | `amortization` |
| `examples/auto-insurance` | Guidewire クラウド製品（損保向け）の日本市場向け機能開発（ZOOA） | 1 年契約の短期料率の解約返戻、ノンフリート等級の更新、満期の案内 | `insuranceRating` |
| `examples/transit-timetable` | 交通情報サービスクラウド化対応（TechReach） | 25 時台の深夜便、平日/土曜/休日ダイヤ、臨時ダイヤ、次の発車と終電 | `timetable` |
| `examples/telecom-plans` | 某通信会社向けAIチャットボット開発（TechReach） | データ超過・通話料・頭打ち、日割り、プランの提案 | `tieredPricing`（`per` の指定の説明を追加） |
| `examples/ad-pacing` | 広告事業向けツール開発・技術選定支援（The Forward） | 日予算を超えない配信の判断、時間帯の曲線にそった消化、期間予算 | `budgetPacing`（`withinPace` を追加、確率の既定を見直し） |
| `examples/freight-loading` | 物流業界向け自社プロダクト開発支援（TechReach） | 荷物の車両への振り分け、混載禁止、距離運賃 | `binPack` |
| `examples/log-ingest` | オンプレ(kubernetes)のログをDatabricksへ蓄積（ZOOA） | 1 分窓の集計、遅れて届くイベント・再送の重複・補正 | `windowAgg` |
| `examples/llm-qa-lab` | AI SaaS の品質保証・テスト自動化（The Forward） | LLM 出力の検査、信頼区間、基準との比較によるゲート | `testStats` |
| `examples/product-catalog` | BtoB商品情報サイトの開発業務（ZOOA） | 版の管理・承認・公開日時の予約・必須項目の確認 | `contentVersions` |
| `examples/interview-scheduler` | AIを活用したHR領域のフルスタック開発（The Forward） | 面接官と候補者の空き時間からの候補枠、仮押さえ | `meetingSlots` |

44〜48本目のダミー案件は、レバテッククリエイター・テックタレント・SOKUDAN・TechSpace の案件一覧にある案件をもとに、各案件で決まりが多い部分を API とテストまで作ったものです（実在の発注元とは無関係で、応募・連絡はしていません）。

| 案件 | 元の題名（サイト） | 内容 | 追加・修正した部品 |
|---|---|---|---|
| `examples/rental-yard` | 建材レンタル管理システムリプレイス（レバテッククリエイター） | 在庫つきの貸出、一部返却、日曜・祝日を除く課金日数、日額/週額/月額の最安、延滞、紛失 | `rentalFee` |
| `examples/point-service` | ポイントサービス基幹システムのリプレイス（テックタレント） | ロットごとの有効期限、期限の近いものから利用、失効バッチ、返品の戻し | `pointLedger` |
| `examples/bookkeeping-agency` | 士業向け記帳代行システム開発支援（テックタレント） | 明細の取り込みと重複除去、仕訳の候補、確定と赤伝、試算表、月の締め | `bookkeeping` |
| `examples/foreign-staff` | 食品業界向け外国人材受入れの法人営業（SOKUDAN） | 在留期限、更新の申請の時期、特例期間、通算の上限、在留カード番号の暗号化 | `residencePeriod`（`fieldCrypto` を再利用） |
| `examples/daily-reports` | Tableau 含む全国日報ダッシュボード（TechSpace） | 前年同曜日との比較、週/月/会計四半期の集計、提出率と未提出 | `periodCompare` |

49〜58本目のダミー案件は、GEECHS（ギークス）の案件一覧にある案件（TypeScript 以外の案件も、決まりが多い部分を TypeScript で）をもとに、API とテストまで作ったものです（実在の発注元とは無関係で、応募・連絡はしていません）。この 10 本から、案件の雛形を作る `scripts/new-example.mjs` が生まれました（下記）。

| 案件 | 元の題名（サイト） | 内容 | 追加・修正した部品 |
|---|---|---|---|
| `examples/site-schedule` | 建築現場向け工程管理Webシステム開発（GEECHS） | 稼働日の工程表・余裕日数・クリティカルパス・休工日（雨天）・遅れの影響・基準との差 | `projectSchedule` |
| `examples/restaurant-orders` | 飲食店向けオーダーシステム開発（GEECHS） | 席・注文・厨房・店内 10%/テイクアウト 8% の会計・割り勘・二重送信の防止 | `billSplit`、`httpApp`・冪等性キーの例外（`expose`） |
| `examples/welfare-claims` | 福祉事業所向けSaaS型業務システム開発（GEECHS） | 提供実績・1 割負担と月額上限・上限額管理・月の締め・受給者証番号の暗号化 | `copayCap` |
| `examples/dental-recall` | 歯科医院向けAI活用SaaSの開発（GEECHS） | リコールの目安日・案内の時期と連絡の間隔・休診日 | `recallSchedule`、`jpPhone`（`isValidPhone`） |
| `examples/subscription-box` | 大手美容D2C基幹システムの保守運用（GEECHS） | 定期便の出荷日・スキップ・一時停止・変更の締切・回数割引・注文の確定 | `subscriptionCycle` |
| `examples/smart-building` | スマートビルアプリの新機能開発（GEECHS） | 会議室の定例予約（繰り返し）・休館日・チェックインと自動解放 | `recurrence` |
| `examples/inspection-plan` | 交通インフラにおける点検業務自動化（GEECHS） | 点検の期限・判定による周期の短縮・1 日の上限での作業計画 | `inspectionCycle` |
| `examples/ev-charging` | EV領域のエネルギーマネジメント事業（GEECHS） | 時間帯別料金で安い時間に充電・拠点の上限内で複数台・節約額・請求 | `chargePlan` |
| `examples/pii-vault` | 決済プラットフォーム個人情報保護基盤（GEECHS） | 項目の暗号化・閲覧記録・保存期間・開示/削除請求・匿名化バッチ | `retentionPolicy`（`fieldCrypto`・`piiMask` を再利用） |
| `examples/theme-park-tickets` | テーマパーク向け基幹システム刷新（GEECHS） | 日別ランク料金・年齢区分・前売割引・定員・返金・年間パス | `dayPricing` |

59本目の `examples/wp-to-emdash` は、「WordPress を EmDash に移行する案件」を想定したダミー案件です（CLI とテスト。EmDash への書き込みは含みません）。EmDash の公式の取り込み（WXR のアップロードと Gutenberg → Portable Text の変換）が担当しない、移行前の監査・旧 URL のリダイレクト・本文の前処理・取り込み後の補完・移行後の突き合わせを部品にしました。手順は [`examples/wp-to-emdash/docs/移行手順.md`](examples/wp-to-emdash/docs/移行手順.md)。

| 部品 | 内容 |
|---|---|
| `wxrParse` | WXR の読み取り、PHP のシリアライズ値の展開、本文だけを差し替えた WXR の書き出し |
| `wpMigrationAudit` | 移行前の監査（ショートコード・ページビルダー・動的ブロック・カスタムフィールド・スラッグ・メディア・内部リンク）と注意点の一覧 |
| `wpRedirects` | 旧 URL のリダイレクト（日本語パス・検査・seed / `_redirects` / CSV・404 ログからの救済） |
| `wpContent` | ショートコードの展開、本文内の旧サイトの内部リンクの書き換え（HTML / Portable Text） |
| `wpSlugs` | %エンコードされた日本語スラッグのデコードと重複の解消 |
| `wpEmdashPatch` | 取り込み後に `content_update` で当てる更新（カスタムフィールド・SEO・分類・byline） |
| `inventoryDiff` | 移行元と移行先の突き合わせ、WordPress → EmDash のステータス対応 |

### 新しい案件の雛形を作る

認証・RBAC・監査ログ・テスト基盤・部品の取得スクリプトつきの API 案件を、1 コマンドで作れます（先に `npm run build:mcp`）。`--need` はカタログのタイトルと突き合わせ、見つからなければ失敗します。

```sh
node scripts/new-example.mjs my-project --roles admin,staff --need "部品のタイトルの先頭" --pii --install   # CLI・変換ツールなら --tool（認証・DB・サーバーを作らない）
cd examples/my-project && npm run fetch:snippets   # MCP から部品を取得して配置
```

その後 `db/app_schema.sql`（表名に注意: `sessions` などは予約済み）・`src/service.ts`・`src/app.ts` のルート・`test/` を書きます。新しい部品は `scripts/catalog/biz-library/` に追加し（`register-biz-library.ts` の `SPECS` に 1 行足す）、`npm run catalog:sync`（登録 → `check:snippets` → 生成 → MCP のビルド。どれかが失敗したら止まる）で反映します。

60〜69本目のダミー案件は、GEECHS（7 本）と Offers（2 本）の案件例をもとに、これまでに作っていない分野（製造・海洋・環境・音楽・広告・文書管理など）を API とテストまで作ったものです（実在の発注元とは無関係で、応募・連絡はしていません）。各案件で見つかった不足を、新規の部品 10 件と既存部品の修正に反映しました。

| 案件 | 内容 | 新規の部品 | 実用検証での修正 |
|---|---|---|---|
| `examples/factory-oee` | 設備総合効率（稼働・性能・良品）とロスのパレート | `oee` | — |
| `examples/webtoon-coins` | 電子コミックのコインと、待てば無料のチケット | `waitFree` | — |
| `examples/vessel-tracking` | 船の位置の軌跡の清掃・停泊・入出港・到着予想 | `trackEvents` | 入力検査（経度の範囲）をテストで固定 |
| `examples/dj-mixer` | キーとテンポでつなぎやすい曲の提案 | `harmonicMix` | 相性の無い候補を除外 |
| `examples/carbon-ledger` | 温室効果ガスの算定と削減目標の進み具合 | `emissions` | — |
| `examples/ad-channel-mix` | 媒体ごとの効果曲線と予算の配分 | `channelMix` | — |
| `examples/mall-coupons` | クーポンの条件判定と最良の組み合わせ | `couponRules` | 利用回数の関数、日をまたぐ時間帯の意味を修正 |
| `examples/matching-reco` | 相互の相性スコアと多様性を考えた推薦 | `matchScore` | — |
| `examples/task-hub` | 複数ツールのタスクの正規化と重複の検出 | `taskMerge` | 句読点の正規表現に `u` フラグを追加 |
| `examples/doc-archive` | フォルダ階層のアクセス権の継承・版・書類番号・ごみ箱 | `aclInherit` | — |

70本目の `examples/expense-claims` は、特定の求人ではなく需要の大きい案件類型（インボイス制度・電子帳簿保存法に対応する経費精算）のダミー案件です（申請・承認・仮払の精算・仕入税額控除の判定・仕訳・支払い・改ざん検知。API とテストまで）。新規の部品 `invoiceDeduction`（適格請求書・少額特例・帳簿のみの特例・経過措置の割合）を追加し、登録番号の「未照会」と「未登録」を区別できるよう改善しました。

71本目の `examples/einvoice-gateway` は、2026年の求人（経理業務効率化の AI エージェント・SaaS バックエンドなどの TypeScript 案件）とデジタル庁の電子インボイスの動きを踏まえた、直近で需要が見込まれる類型（デジタルインボイス JP PINT の送受信ゲートウェイ）のダミー案件です（発行・規則の検査・送信状態・受信・登録番号の確認・保存。API とテストまで、Peppol のアクセスポイントとの実際の送受信は含みません）。新規の部品 `jpPintInvoice`（UBL の作成・読み取り・公開の規則 ID つきの検査）と `xmlLite`（DOCTYPE・ENTITY を拒否する安全な XML の読み取り）を追加しました。

72本目の [`examples/subtitle-converter`](examples/subtitle-converter) は、スマートTV向けプレーヤーの公開募集から外部字幕の同期を切り出したダミー案件です。SRT を WebVTT に変換し、ミリ秒単位で遅延・前倒しできる CLI を実装しました。変換処理は、字幕の重なりと複数行の本文を保持する `srtToWebVtt` としてカタログに追加しました。

- 73本目の [`examples/gpx-preview`](examples/gpx-preview) は、GPSナビのGPX取り込みを題材に、GeoJSONと距離・累積上昇を出力するCLIです。新規の `gpxPreview` は `geo` と `xmlLite` を再利用し、トラックの途切れを保持します。検証で見つかった `xmlLite` の未定義の実体参照の扱いも修正しました。
- 74本目の [`examples/event-ical`](examples/event-ical) は、イベントサービスのカレンダー書き出しを題材に、終日とUTCの予定をICSに変換するCLIです。新規の `eventIcal` はテキストのエスケープとUTF-8の行折り返しに対応します。
- 75本目の [`examples/openapi-contract-check`](examples/openapi-contract-check) は、API連携の契約変更を題材に、操作や成功ステータスの削除、入力の必須化をチェックするCLIです。新規の `openapiCompatibility` の結果をJSONで出力し、終了コードでCIから判定できます。

76〜85本目は、公開募集の一部を切り出したダミー案件です。それぞれCLI・サンプル・テストを用意し、処理をMCPで取得できるようにしました。

- [`seo-sitemap`](examples/seo-sitemap) はサイトの正規URL一覧をXMLに変換し、重複・サイズ・オリジンを検査する `sitemapXml` を使います。
- [`barcode-loading-check`](examples/barcode-loading-check) はバーコード検品で不足・二重読み取り・予定外・再送を区別する `scanAudit` を使います。
- [`video-mask-plan`](examples/video-mask-plan) は固定の黒塗り矩形と時刻からFFmpegフィルターを生成する `redactionFilter` を使います。
- [`dmarc-report`](examples/dmarc-report) はDMARC集計XMLからアラインメントと適用処置を別々に集計する `dmarcAggregate` を使います。
- [`rss-ingest`](examples/rss-ingest) は複数のRSSを記事一覧に正規化し、再掲を重複排除する `rssArticles` を使います。
- [`chess-rank`](examples/chess-rank) は対局結果から勝点とSonneborn–Bergerで順位を集計する `chessStandings` を使います。
- [`wallpaper-crop`](examples/wallpaper-crop) は壁の縦横比と焦点を保つ切り抜き矩形を計算する `focalCrop` を使います。
- [`backup-restore-check`](examples/backup-restore-check) は復元ファイルをSHA-256で照合し、不足・予定外・破損を区別する `restoreDigest` を使います。
- [`scim-group-sync`](examples/scim-group-sync) はSCIMグループの現在と希望の差から追加・削除のPATCH本文を生成する `scimGroupPatch` を使います。
- [`locale-qa`](examples/locale-qa) は翻訳JSONで欠落キーとi18next補間の変化を検出する `localeAudit` を使います。

サイトマップ・DMARC・RSSで再利用した `xmlLite` は、入力サイズの上限をUTF-8の実バイト数で判定するよう修正しました。

86〜95本目は、LINE系4件を中心にした外部サービス連携のダミー案件です。各例はローカルの署名付き入力・模擬APIで動きます。

- [`line-webhook-inbox`](examples/line-webhook-inbox) はLINE Webhookを署名検証し、SQLiteの一意制約で再送を重複排除します。
- [`line-reminder-retry`](examples/line-reminder-retry) はLINEのリマインダー送信を同じRetry Keyと本文で再試行します。
- [`line-menu-tabs`](examples/line-menu-tabs) はLINEリッチメニューのタブ切替とエイリアス作成・更新のリクエストを生成します。
- [`line-works-task-intake`](examples/line-works-task-intake) はLINE WORKSのBotコールバックから署名済みのタスク受付テキストを抽出します。
- [`slack-leave-command`](examples/slack-leave-command) はSlack Slash Commandの署名・時刻・アプリを確認してロール別に応答します。
- [`discord-role-command`](examples/discord-role-command) はDiscord Botの署名済みPINGとチャット入力コマンドの入口を実装します。
- [`shopify-order-inbox`](examples/shopify-order-inbox) はShopifyの注文Webhookを署名検証し、配送IDで重複排除します。
- [`calendar-booking-sync`](examples/calendar-booking-sync) はGoogle Calendarを差分同期し、410とページングから再同期します。
- [`twilio-delivery-status`](examples/twilio-delivery-status) はTwilio SMSの配信コールバックを検証し、順序逆転と終端競合を判定します。
- [`kintone-sales-sync`](examples/kintone-sales-sync) はkintoneの営業データをrevision付きで差分更新し、競合を検知します。

既存の `webhookSignature` は生バイト列に対応し、`lineBot` はLINEの仕様どおりUTF-16単位でテキストを分割します。`kintoneApi` にはリビジョンを必須とする単件更新を追加しました。

96〜100本目は、大容量アップロード、IaCのレビュー、CRM同期、PR受付、アクセシビリティ検査を題材にしたダミー案件です。各案件のREADMEに公開募集、公式仕様、実行手順を載せています。

- [`s3-media-multipart`](examples/s3-media-multipart) は大容量ファイルの分割・パート署名・完了リストを生成します。
- [`terraform-plan-review`](examples/terraform-plan-review) はTerraformの削除・置換・管理解除を検出してCIへ終了コードを返すします。
- [`salesforce-bulk-sync`](examples/salesforce-bulk-sync) はSalesforce Bulk APIの外部ID照合、CSV生成、送信受付を検証します。
- [`github-pr-review-intake`](examples/github-pr-review-intake) は署名済みPR Webhookから許可ブランチのレビュー候補を抽出します。
- [`design-contrast-check`](examples/design-contrast-check) はデザイントークンの文字色と背景色をWCAGの閾値で検査します。

既存の `s3Presign` は、クエリ名をURIエンコードした後に並べ替えます。URLクライアントが正規化する `.` と `..` のキー区間、および署名パラメーターの外部指定も拒否します。

101〜105本目は、機能権限同期、商品識別、分散トレース、配信失敗処理、性能予算を題材にしたダミー案件です。各案件のREADMEに公開募集、公式仕様、実行手順を載せています。

- [`stripe-feature-sync`](examples/stripe-feature-sync) はStripeの有効な機能キーを全ページ取得し、追加・削除を抽出します。
- [`gs1-product-link`](examples/gs1-product-link) はGTINを検査し、ロットとシリアルを含むDigital Linkを生成します。
- [`http-trace-propagation`](examples/http-trace-propagation) は信頼境界に応じてHTTPのトレースを引き継ぐか新規に開始します。
- [`ses-feedback-queue`](examples/ses-feedback-queue) はSESの通知を抑止候補・要確認・無視に分類します。
- [`lighthouse-performance-gate`](examples/lighthouse-performance-gate) は同一条件のLighthouse結果を中央値で評価し、性能予算をCIで判定します。

既存の `stripeApi` は、JSONが壊れた成功応答をエラーとして扱い、エラー応答の本文が `null` でもHTTP状態とリクエストIDを返すよう改善しました。

106〜108本目は、CRMのバックグラウンド処理、Teamsへの申請通知、メディアの部分取得を題材にしたダミー案件です。各案件のREADMEに公開募集、公式仕様、実行手順を載せています。

- [`sqs-batch-recovery`](examples/sqs-batch-recovery) はSQSとLambdaの部分バッチ再試行を標準キューとFIFOキューで比較します。
- [`teams-request-notify`](examples/teams-request-notify) はTeams Workflows向けに申請通知のAdaptive Cardを組み立て、モックに送信します。
- [`http-media-range`](examples/http-media-range) はHEAD、バイト範囲、ETagを使ったダウンロード再開をローカルHTTPサーバーで再現します。

既存の `nodeServer` は、受信側の読み取り速度に合わせて応答をストリーミングし、転送中のエラーで接続を終了するよう改善しました。

109〜138本目は、公開募集から切り出した以下の30件です。各READMEに募集元、公式仕様、実行手順とサンプルで確認できる動作を載せています。

### Webhookの認証と受信

- [`hubspot-crm-hook`](examples/hubspot-crm-hook) は、HubSpotから届くCRM通知を、生のURI・本文・ミリ秒タイムスタンプで検証します。
- [`zoom-webhook-challenge`](examples/zoom-webhook-challenge) は、Zoomの署名付きWebhookを受け付け、URL検証イベントにチャレンジ応答を生成します。
- [`gitlab-push-deploy`](examples/gitlab-push-deploy) は、GitLabのPush通知から、指定プロジェクトとブランチに対応するデプロイ候補SHAを取り出します。
- [`woocommerce-order-hook`](examples/woocommerce-order-hook) は、WooCommerceの注文Webhookを検証し、再取得する注文IDを取り出します。
- [`telegram-text-intake`](examples/telegram-text-intake) は、Telegram BotのWebhookから、認証済みテキストと重複排除用のupdate_idを取り出します。
- [`paddle-billing-hook`](examples/paddle-billing-hook) は、Paddle Billingの署名ヘッダーを検証し、課金イベントIDを取り出します。
- [`resend-svix-delivery`](examples/resend-svix-delivery) は、Resendなどが配送するSvix形式のWebhookを、生本文、ID、時刻、Base64の秘密鍵で検証します。
- [`square-payment-hook`](examples/square-payment-hook) は、Squareの決済Webhookを、登録済みの通知URLとパース前の本文で検証します。
- [`dropbox-change-trigger`](examples/dropbox-change-trigger) は、Dropboxの署名付き通知から、変更の差分取得が必要なアカウントを重複なく取り出します。
- [`mailchimp-audience-intake`](examples/mailchimp-audience-intake) は、Mailchimpのフォーム形式の購読通知から、登録済みリストの変更を抽出します。

### 外部API同期・ストリーム・監視

- [`ndjson-stream-import`](examples/ndjson-stream-import) は、分割されたUTF-8のJSON Linesを、行のバイト上限を守って逐次読み込みます。
- [`shopify-catalog-bulk-import`](examples/shopify-catalog-bulk-import) は、ShopifyのBulk Operation出力を読み、商品ごとにバリエーションをまとめて取り込みます。
- [`onedrive-drive-delta`](examples/onedrive-drive-delta) は、OneDriveとSharePointのdeltaを最後まで読み、更新・削除と次回のチェックポイントをまとめます。
- [`search-console-page-export`](examples/search-console-page-export) は、Search ConsoleのSearch Analyticsを行オフセットで取得し、APIから得られる行をまとめます。
- [`app-store-sales-units`](examples/app-store-sales-units) は、App Store ConnectのSales and Trendsレポートから、SKUと国ごとの正負のUnitsを集計します。
- [`ga4-consent-purchase`](examples/ga4-consent-purchase) は、購入明細の整数金額からGA4 purchaseを作り、計測同意がある場合にだけ送信候補を返します。
- [`s3-document-event-order`](examples/s3-document-event-order) は、S3オブジェクト通知のURLエンコードされたキーを復元し、同一キー内の通知順序を比較します。
- [`pubsub-push-ingest`](examples/pubsub-push-ingest) は、認証済みPub/Sub Pushのラップを検証し、メッセージIDと生バイトを取り出します。
- [`cloudevents-inbox-routing`](examples/cloudevents-inbox-routing) は、CloudEventsの構造化JSONから、許可された送信元と種類のイベントをルーティングします。
- [`prometheus-queue-exporter`](examples/prometheus-queue-exporter) は、監視用の数値をPrometheusテキスト形式へ変換し、ラベルの改行や引用符をエスケープします。

### 監視・HTTP・業務データ

- [`grafana-alert-triage`](examples/grafana-alert-triage) は、Grafanaのアラート通知から、発報・解消の処理キーと通知に含まれなかった件数を取り出します。
- [`settings-json-merge-patch`](examples/settings-json-merge-patch) は、RFC 7396に従い、設定の部分更新でオブジェクトをマージし、nullによる削除と配列の置換を扱います。
- [`json-pointer-field-map`](examples/json-pointer-field-map) は、RFC 6901のJSON Pointerで、連携データから設定済みのフィールドを安全に取り出します。
- [`junit-ci-report`](examples/junit-ci-report) は、複数のJUnit XMLを読み、実際のtestcaseから成功・失敗・エラー・スキップを集計します。
- [`accept-language-routing`](examples/accept-language-routing) は、対応する言語からAccept-Languageに合う候補を選び、q=0の除外を適用します。
- [`calendly-reschedule-link`](examples/calendly-reschedule-link) は、Calendlyの署名検証済みWebhookから、予約・取消・再予約に必要な招待者IDと関連URIを取り出します。
- [`quickbooks-batch-outcomes`](examples/quickbooks-batch-outcomes) は、QuickBooks Onlineのバッチ応答を、送信時のbIdで照合して成功・Fault・結果不明に分けます。
- [`http-etag-revalidation`](examples/http-etag-revalidation) は、GET・HEADの再検証で、ETagのリストを弱い比較で照合して304を判断します。
- [`sheets-raw-form-append`](examples/sheets-raw-form-append) は、フォームの値を数式にせずGoogle Sheetsに追記するリクエストを作ります。
- [`stripe-payout-balance-check`](examples/stripe-payout-balance-check) は、Stripeの自動入金額と、その入金に割り当てられた残高取引の純額を照合します。

複数の案件で共用する `webhookSignature` は、生バイトを保持したまま署名対象の前後に情報を追加でき、バイナリ鍵も扱えるようにしました。`csv` には引用符の厳密検査と、TSVで引用符を文字として保持するモードを追加しました。新規案件のMCP取得では、カタログIDで取得先を固定し、タイトル・版・配置先の衝突を検査してから書き込みます。

139〜188本目では、10分野にわたり既存案件で未収録の形式・規格を扱います。案件ごとに公式仕様、実行手順、正常入力と異常入力を用意しています。関連する公開募集がある場合は各READMEに載せています。

### ゲノム解析

- [`fasta-reference-qc`](examples/fasta-reference-qc) は、参照ゲノムのFASTAを逐次読み、配列ごとの塩基数とGC比を検査します。
- [`fastq-sequencing-qc`](examples/fastq-sequencing-qc) は、シーケンサーのFASTQを読み、リードの整合性とQ30以上の塩基割合を集計します。
- [`vcf-target-snv`](examples/vcf-target-snv) は、VCFの1始まりの座標とFILTERを確認し、対象領域の一塩基変異を抽出します。
- [`sam-cigar-span`](examples/sam-cigar-span) は、SAMのPOSとCIGARから、参照座標とクエリ配列の消費長を求めます。
- [`bed-target-coverage`](examples/bed-target-coverage) は、BED3の0始まり半開区間を重ね、指定領域に含まれる塩基数を二重計上せずに求めます。

### 科学画像・点群

- [`fits-image-preflight`](examples/fits-image-preflight) は、天体画像のFITSヘッダーから軸長、格納位置、必要なデータ量を算出します。
- [`nifti-volume-preflight`](examples/nifti-volume-preflight) は、NIfTI-1のヘッダーから画像寸法、データ型、ボクセル開始位置を読み取ります。
- [`las-point-cloud-header`](examples/las-point-cloud-header) は、LASのヘッダーだけで点数、XYZ範囲、点レコードに必要なファイル長を照合します。
- [`pcd-ascii-cloud-qc`](examples/pcd-ascii-cloud-qc) は、PCDのASCII点群を読み、NaNの点を分けて有効点のXYZ範囲を集計します。
- [`coco-yolo-bbox-export`](examples/coco-yolo-bbox-export) は、COCOのxywh注釈を画像境界で切り取り、YOLO形式の正規化座標へ変換します。

### 貿易EDI

- [`container-number-ocr-check`](examples/container-number-ocr-check) は、コンテナ番号を正規化し、OCRで読み取った番号のチェックディジットを照合します。
- [`x12-purchase-order-preflight`](examples/x12-purchase-order-preflight) は、EDIで受け取った850発注のISA・GS・STの制御番号、件数、発注番号を検査します。
- [`edifact-desadv-preflight`](examples/edifact-desadv-preflight) は、EDIFACTの区切りとリリース文字を解釈し、出荷通知のメッセージ参照と件数を照合します。
- [`epcis-shipping-dedupe`](examples/epcis-shipping-dedupe) は、EPCISの出荷ObjectEventを選び、同じeventIDの再送と内容の衝突を区別します。
- [`unlocode-port-routing`](examples/unlocode-port-routing) は、UN/LOCODEの港機能とステータスを使い、船積み先コードを事前検査します。

### 産業機器

- [`modbus-holding-register-read`](examples/modbus-holding-register-read) は、取得済みのModbus RTU応答のCRC・機器アドレス・件数を照合してレジスタを読みます。
- [`mqtt-sensor-subscriptions`](examples/mqtt-sensor-subscriptions) は、MQTTトピックを購読フィルターと照合し、階層ワイルドカードとシステムトピックを扱います。
- [`can-dbc-signal-read`](examples/can-dbc-signal-read) は、CANフレームからビット位置と長さで信号を切り出し、符号と係数を適用します。
- [`intel-hex-flash-plan`](examples/intel-hex-flash-plan) は、ファームウェアのIntel HEXを検査し、実機へ書き込む前のアドレス区間を抽出します。
- [`bacnet-priority-relinquish`](examples/bacnet-priority-relinquish) は、BACnetの優先順位配列から有効値を求め、上位の解除で下位の値へ戻る動作を再現します。

### 医療データ交換

- [`hl7-v2-ack-routing`](examples/hl7-v2-ack-routing) は、受信済みのHL7 v2メッセージからMSHを読み、送受信先を反転したアプリケーションACKを組み立てます。
- [`fhir-transaction-reference-check`](examples/fhir-transaction-reference-check) は、FHIRの新規作成トランザクションでローカルUUID参照を照合し、参照が欠けたBundleを送信前に検出します。
- [`fhir-bulk-download-manifest`](examples/fhir-bulk-download-manifest) は、FHIR Bulk Dataの完了応答からNDJSON成果物とエラー出力を分け、取得先とトークン送付先を照合します。
- [`dicom-uid-import`](examples/dicom-uid-import) は、DICOM UIの数値成分と終端パディングを検査し、UUIDを2.25形式へ変換します。
- [`cda-document-index`](examples/cda-document-index) は、CDA文書の識別子、文書コード、文書日時を索引用に取り出します。

### 電子図書館

- [`epub-package-discovery`](examples/epub-package-discovery) は、EPUBのcontainer.xmlからOPFを見つけ、ZIP内にあることとパスの安全性を確認します。
- [`iiif-scan-crop`](examples/iiif-scan-crop) は、デジタルアーカイブの画像で、元画像の範囲に収まるIIIF切り抜きURLを作ります。
- [`oai-pmh-harvest-page`](examples/oai-pmh-harvest-page) は、リポジトリのOAI-PMH応答から更新と削除を分け、継続トークンをそのまま次の取得に使います。
- [`orcid-author-import`](examples/orcid-author-import) は、研究者のORCID iDを検査して、論文メタデータへ保存する同一形式のURLに変換します。
- [`isbn-book-catalog-dedupe`](examples/isbn-book-catalog-dedupe) は、書籍カタログでISBNの検査桁を確認し、10桁と13桁で重複する書誌を同じキーにします。

### 放送メディア

- [`smpte-dropframe-cue`](examples/smpte-dropframe-cue) は、放送素材の29.97／59.94 fpsタイムコードを、欠番を考慮して連続フレーム番号に変換します。
- [`wav-pcm-ingest-check`](examples/wav-pcm-ingest-check) は、WAVE音源のチャンクをたどり、PCM形式、1フレームの幅、サンプル数を照合します。
- [`hls-live-window-resume`](examples/hls-live-window-resume) は、ライブプレイリストの更新で、再取得済みの区間、新規区間、取り逃したシーケンス数を区別します。
- [`dash-segment-timeline-expansion`](examples/dash-segment-timeline-expansion) は、MPDのSegmentTimelineから、取り出すセグメントの時刻と長さを展開します。
- [`mp4-top-level-preflight`](examples/mp4-top-level-preflight) は、MP4のトップレベルboxを読み、moovとmdatの位置を確認します。

### ネットワーク

- [`cidr-firewall-overlap`](examples/cidr-firewall-overlap) は、アクセス許可リストのIPv4とIPv6のCIDRを正規化して、重なる範囲を確認します。
- [`dns-zone-serial-rollover`](examples/dns-zone-serial-rollover) は、ゾーン転送のSOAシリアルを、32ビットの周回を考慮して比較します。
- [`openssh-ed25519-inventory`](examples/openssh-ed25519-inventory) は、インベントリに取り込むOpenSSH公開鍵を検査し、SHA256指紋に正規化します。
- [`jwk-thumbprint-key-rotation`](examples/jwk-thumbprint-key-rotation) は、JWKの公開メンバーだけからSHA-256のthumbprintを求め、kidが変わっても同じ鍵を識別します。
- [`sri-release-asset-check`](examples/sri-release-asset-check) は、配信前の静的アセットをSRIメタデータと比較し、指定された最強のハッシュだけで判定します。

### 地理・気象

- [`cap-alert-revision-links`](examples/cap-alert-revision-links) は、CAP XMLの識別子と参照を取り出し、更新・取消を元の通知と結び付けます。
- [`xyz-antimeridian-tile-cover`](examples/xyz-antimeridian-tile-cover) は、日付変更線をまたぐ地図範囲を分割し、必要なXYZタイルを重複なく求めます。
- [`nmea-gga-fix-import`](examples/nmea-gga-fix-import) は、GPS受信機のGGA文を検査し、測位できた行から緯度経度と高度を取り出します。
- [`metar-wind-ingest`](examples/metar-wind-ingest) は、METARとSPECIから地上風のグループを読み、固定風向、可変風向、無風を区別します。
- [`raster-world-file-footprint`](examples/raster-world-file-footprint) は、World Fileの6係数を読み、ピクセル中心と画像外周の違いを考慮して四隅を求めます。

### ソフトウェア供給網

- [`git-lfs-object-audit`](examples/git-lfs-object-audit) は、Git LFSポインターと実ファイルを照合し、欠損や別オブジェクトを検出します。
- [`sarif-ci-baseline-gate`](examples/sarif-ci-baseline-gate) は、SARIFのルールID・相対パス・指紋で基準との差分を求め、新規警告をCIへ渡します。
- [`slsa-artifact-subject-check`](examples/slsa-artifact-subject-check) は、署名検証後のprovenanceに記録されたビルダーと成果物SHA256を、配布ファイルに照合します。
- [`cyclonedx-release-bom-diff`](examples/cyclonedx-release-bom-diff) は、リリース間のSBOMから、追加・削除されたパッケージと同じ版のハッシュ変化を抽出します。
- [`unified-patch-hunk-audit`](examples/unified-patch-hunk-audit) は、単一ファイルのunified diffを読み、hunkヘッダーと実際の変更行数の整合性を確認します。

既存の `ndjsonStream` から行番号付きUTF-8読み取りを共用できるようにし、FASTA・FASTQ・VCF・PCDでも使いました。`xmlLite` には名前空間の厳密検査と、OAI-PMHの継続トークンに必要なテキスト保持を追加しました。短いバイナリ形式では、共通の `protocolBytes` でデコード上限とバッファ境界を検査します。

189〜238本目は、最近の公開募集を参考にした生成AI関連の実行例です。RAGアシスタント、電話受付、WhatsAppとCRM連携、PDFからの構造化抽出などの要件を、個別に試せる形にしました。各READMEに関連募集、参考仕様、実行手順を載せています。

### AIチャットの応答と会話状態

- [`ai-sdk-support-chat`](examples/ai-sdk-support-chat) は、問い合わせを許可済みのFAQで回答し、根拠がない場合は有人対応へ引き継ぎます。
- [`chat-reply-revision-commit`](examples/chat-reply-revision-commit) は、生成中に履歴が更新されても別のターンに回答を書き込まないよう、リビジョンとリクエストIDを照合します。
- [`chat-sse-cursor-replay`](examples/chat-sse-cursor-replay) は、切断したチャットのSSEを確定済みイベント番号から再開し、欠番や途中終了を検出します。
- [`chat-user-parts-admission`](examples/chat-user-parts-admission) は、クライアントから届くメッセージ部品を検査し、偽のassistant・toolメッセージを会話履歴へ混入させません。
- [`chat-generation-tab-race`](examples/chat-generation-tab-race) は、再生成の後で届いた古い応答やキャンセル済みイベントをUIの状態に反映しないようにします。

### 問い合わせ対応・有人引き継ぎ

- [`support-human-handoff`](examples/support-human-handoff) は、問い合わせを自動回答・要確認・有人引き継ぎに振り分け、利用者の有人希望を優先します。
- [`order-status-chat-privacy`](examples/order-status-chat-privacy) は、注文照会で本人・店舗・注文番号のすべてを照合し、応答に必要な項目だけをモデルへ渡します。
- [`chat-crm-ticket-dedupe`](examples/chat-crm-ticket-dedupe) は、同じチャットターンから繰り返し起票された依頼を識別し、別の問い合わせと混ぜずにまとめます。
- [`chat-handoff-evidence-packet`](examples/chat-handoff-evidence-packet) は、要約が参照する発言を照合し、担当者に渡す抜粋から連絡先をマスクします。
- [`multilingual-chat-queue`](examples/multilingual-chat-queue) は、利用者の言語希望に対応できる有効なキューへ振り分け、該当言語が閉じていれば受付に残します。

### RAG検索と根拠

- [`rag-hybrid-rank-fusion`](examples/rag-hybrid-rank-fusion) は、キーワード検索とベクトル検索を順位で統合し、尺度が異なるスコアを直接比較せずに再ランクします。
- [`rag-revision-acl-query`](examples/rag-revision-acl-query) は、資料の有効版を先に確定し、新版で閲覧権限が外れた利用者に旧版が出ないようにします。
- [`rag-verbatim-evidence-spans`](examples/rag-verbatim-evidence-spans) は、生成AIの引用が資料の版・位置・原文に一致するかを検証し、再現可能な引用を返します。
- [`rag-source-index-reconcile`](examples/rag-source-index-reconcile) は、資料スナップショットを比較し、本文変更と権限変更を別の更新として扱います。
- [`rag-markdown-section-chunking`](examples/rag-markdown-section-chunking) は、文書を見出しごとに分け、埋め込みと引用に使う見出し階層と元テキストの位置を保持します。

### AIエージェントの実行制御

- [`agent-approved-action-binding`](examples/agent-approved-action-binding) は、人が承認した操作を署名し、操作実行時に担当者・期限・変更されていない引数を照合します。
- [`agent-effect-execution-ledger`](examples/agent-effect-execution-ledger) は、同じ操作の再実行を防ぎ、通信途絶で結果が不明な処理を照会待ちにします。
- [`agent-role-tool-inventory`](examples/agent-role-tool-inventory) は、セッションの権限に合うツールだけをモデルに公開し、書き込み操作には承認要否を付けます。
- [`agent-fetch-route-allowlist`](examples/agent-fetch-route-allowlist) は、モデルが指定したURLを、信頼済みの公開オリジンと許可パスに限定します。
- [`agent-validated-tool-runner`](examples/agent-validated-tool-runner) は、モデルから届くツール引数をスキーマで検査してから実行し、内部エラーの詳細をモデルへ返さないようにします。

### 音声受付

- [`voice-vad-utterance-boundaries`](examples/voice-vad-utterance-boundaries) は、短いノイズで応答を開始しないよう、連続フレームのVADスコアから発話の開始・終了を求めます。
- [`voice-barge-in-playback`](examples/voice-barge-in-playback) は、利用者が話し始めたとき、現在の応答を停止し、実際に再生された位置で会話履歴を切り詰めます。
- [`voice-transcript-final-order`](examples/voice-transcript-final-order) は、順不同の文字起こしイベントから、最新の確定セグメントだけを時刻順にまとめます。
- [`voice-contact-readback`](examples/voice-contact-readback) は、音声認識した折り返し番号を本人の再入力と照合し、古い会話の確認を拒否します。
- [`voice-booking-slot-hold`](examples/voice-booking-slot-hold) は、同じ枠を複数の通話が予約しないよう、確定枠と有効な仮押さえを照合します。

### 文書AI

- [`ocr-columns-reading-order`](examples/ocr-columns-reading-order) は、順不同のOCRブロックを、ページ、列、行、横位置の順で並べてモデルへ渡します。
- [`pdf-ai-page-budget-batches`](examples/pdf-ai-page-budget-batches) は、文書AIに渡すページを原順序のまま分割し、トークンと画像サイズの上限を同時に守ります。
- [`document-ai-contract-field-proof`](examples/document-ai-contract-field-proof) は、契約書などの抽出候補を、ページ原文と項目別の形式に照らして確認します。
- [`document-ai-intake-dedupe`](examples/document-ai-intake-dedupe) は、同じ文書の再受領、同一番号の内容変更、同一バイトの再利用を別々に扱います。
- [`document-ai-field-review-queue`](examples/document-ai-field-review-queue) は、OCRとテキスト抽出が食い違う項目や、根拠が足りない必須項目をレビューへ回します。

### LLM評価と段階リリース

- [`llm-blind-answer-review`](examples/llm-blind-answer-review) は、同じ設問の回答をモデル名を伏せてA/Bに並べ、評価者ごとに再現可能な割り当てを作ります。
- [`rag-retrieval-recall-mrr`](examples/rag-retrieval-recall-mrr) は、既知の正解資料で、上位K件の取りこぼしと最初の正解順位を測ります。
- [`llm-eval-language-slice-gate`](examples/llm-eval-language-slice-gate) は、全体平均で見落としやすい言語・用途ごとに、評価件数と合格率の基準を確認します。
- [`prompt-paired-regression-gate`](examples/prompt-paired-regression-gate) は、同じケースの旧・新の結果を照合し、合計が改善しても重要なケースが失敗した変更を止めます。
- [`chat-canary-first-token-gate`](examples/chat-canary-first-token-gate) は、少量トラフィックの初回トークン時間と失敗率から、配信範囲を拡大するか判断します。

### LLM運用と計測

- [`chat-provider-failover-decision`](examples/chat-provider-failover-decision) は、モデル接続が失敗したとき、既に受理・配信した応答の二重生成を避けて再試行を判断します。
- [`chat-token-quota-reservation`](examples/chat-token-quota-reservation) は、同時に走る生成のためトークンを先に予約し、実測値で一度だけ精算します。
- [`chat-context-tool-pair-budget`](examples/chat-context-tool-pair-budget) は、会話の直近履歴を予算内に入れながら、ツール呼び出しと結果の組を途中で切りません。
- [`genai-telemetry-attributes`](examples/genai-telemetry-attributes) は、モデル呼び出しの属性とトークン数を、プロンプトや回答本文を含めずに計測基盤へ渡します。
- [`llm-budget-capability-routing`](examples/llm-budget-capability-routing) は、必要な機能を満たす候補だけを比較し、見積上限に収まるモデルを選びます。

### AIプライバシーと配布管理

- [`rag-source-erasure-plan`](examples/rag-source-erasure-plan) は、資料を削除するとき、その資料から派生した索引と回答キャッシュを同じテナント内で追跡します。
- [`chat-quality-export-pseudonyms`](examples/chat-quality-export-pseudonyms) は、同じ評価エクスポート内だけで発言者を関連付け、別テナントのログと連絡先を除きます。
- [`chat-mask-reference-boundary`](examples/chat-mask-reference-boundary) は、個人情報をリクエスト専用のプレースホルダーに置き換え、回答中の未発行参照を拒否します。
- [`chat-safe-link-cards`](examples/chat-safe-link-cards) は、モデルにはリンクIDだけを選ばせ、表示するURLとラベルはサーバー管理のカタログから取り出します。
- [`llm-prompt-version-lock`](examples/llm-prompt-version-lock) は、プロンプトとモデル設定を同じ版として固定し、後から違う内容を同じ版名で公開する操作を拒否します。

### MCP・メッセージ連携

- [`mcp-tool-token-audience-scope`](examples/mcp-tool-token-audience-scope) は、署名確認済みのトークンを、対象MCPサーバーと必要スコープに照合します。
- [`mcp-tool-contract-drift`](examples/mcp-tool-contract-drift) は、ツール一覧の前後差分から、追加・削除と説明やスキーマが変わったツールを検出します。
- [`whatsapp-ai-reply-window`](examples/whatsapp-ai-reply-window) は、顧客の直近メッセージをもとに、自由文、承認済みテンプレート、送信保留を切り分けます。
- [`slack-ai-thread-router`](examples/slack-ai-thread-router) は、認証済みのSlackイベントを、許可したチャンネルでのメンションやボットが担当するスレッドだけへ振り分けます。
- [`discord-ai-mention-safe-reply`](examples/discord-ai-mention-safe-reply) は、生成した長文を文字上限内に分割し、モデルが出したメンションで通知を発生させない投稿データを作ります。

既存の `sse` にイベント上限、途中終了を区別する読み取り、切断時の上流中止を追加しました。`toolLoop` は引数検査、同一呼び出しIDの拒否、内部エラー詳細の非公開を選べます。`piiMask` のリクエスト別名前空間、`chunkText` の小さい分割上限、`canonicalJson` の疎配列検査も案件例に反映しています。

## AIワークフロー・エージェント・ボットの50案件

239〜288本目は、公開募集と製品仕様を参考にした、架空データで実行できる案件例です。各案件にMCPで取得できるスニペット、CLI、正常系と異常系のテストがあります。DotsとMuseは常駐エージェントの機能を題材にし、Grok Botは公開されている推論フックの仕様を使用しています。 [Dots](https://openai.com/index/introducing-dots/) [Muse](https://about.fb.com/news/2026/09/introducing-muse-personal-ai-agent/) [Grok Bot推論フック](https://docs.x.ai/grok-bot/inference-hooks)

### ワークフローの定義と起動

- [`workflow-compile-port-bindings`](examples/workflow-compile-port-bindings) は、AIや外部APIの出力を後続ステップへつなぐ定義を検査し、実行できる並列段階を求めます。
- [`workflow-exclusive-switch`](examples/workflow-exclusive-switch) は、構造化したAI出力から実行する分岐を一つ選び、複数の条件に当てはまる定義を検出します。
- [`workflow-fan-in-item-retries`](examples/workflow-fan-in-item-retries) は、並列処理の結果を項目ごとに照合し、未到着や再試行待ちと確定済みを区別します。
- [`workflow-record-change-trigger`](examples/workflow-record-change-trigger) は、CRMなどの更新で、指定項目が変わった場合だけワークフローを開始します。
- [`workflow-cron-catchup`](examples/workflow-cron-catchup) は、停止中に予定されていた実行を、チェックポイントから上限つきで回収します。

### ワークフローの再開・再試行

- [`workflow-replay-checkpoint`](examples/workflow-replay-checkpoint) は、中断したワークフローを再開するとき、検証済み成果物のあるステップだけを再利用します。
- [`workflow-worker-fencing-lease`](examples/workflow-worker-fencing-lease) は、ワーカー交代時にフェンシング番号を進め、前のワーカーの遅延した完了を拒否します。
- [`workflow-retry-after-deadline`](examples/workflow-retry-after-deadline) は、一時障害で、外部サービスの再試行指定と実行全体の期限を両方守る時刻を求めます。
- [`workflow-saga-rollback-order`](examples/workflow-saga-rollback-order) は、書き込みに成功したステップだけを逆順で取り消し、結果が不明な補償は先に照合します。
- [`workflow-signal-timeout-race`](examples/workflow-signal-timeout-race) は、外部完了通知を受信時刻で照合し、遅れて配送された期限内通知を取りこぼさないようにします。

### 人による承認と修正

- [`workflow-multi-role-approval`](examples/workflow-multi-role-approval) は、同じ提案版に対する承認を役割別に数え、担当者の二重投票と自分の申請の承認を防ぎます。
- [`workflow-reviewer-capacity-dispatch`](examples/workflow-reviewer-capacity-dispatch) は、レビュー待ちの案件を期限の早い順に、担当可能なレビュアーへ割り当てます。
- [`workflow-approval-form-admission`](examples/workflow-approval-form-admission) は、ボットの承認カードから返る値を、提示した選択肢、入力上限、フォームの版に照合します。
- [`workflow-human-correction-resume`](examples/workflow-human-correction-resume) は、レビュー担当者が訂正できる項目を絞り、古い版への訂正で新しい結果を上書きしないようにします。
- [`workflow-operator-dry-run`](examples/workflow-operator-dry-run) は、提案された変更を実行前に確認し、対象環境と許可された操作の範囲から外れた変更を止めます。

### エージェントのツール実行

- [`agent-tool-batch-budget`](examples/agent-tool-batch-budget) は、複数のツール呼び出しを受けたとき、呼び出し数と操作単位を合算して実行前に判定します。
- [`agent-replan-stale-dependencies`](examples/agent-replan-stale-dependencies) は、参照データの版が変わったとき、影響のあるステップだけを失効させ、無関係な結果を再利用します。
- [`agent-conflicting-tool-layers`](examples/agent-conflicting-tool-layers) は、モデルが提案した並列操作から、同じ資源を変更する操作だけを順番に並べます。
- [`agent-artifact-export-manifest`](examples/agent-artifact-export-manifest) は、隔離環境から出力された成果物を、許可フォルダー、サイズ、型、チェックサムで検査します。
- [`agent-completion-receipt-gate`](examples/agent-completion-receipt-gate) は、エージェントの報告前に、必要な操作が対象ワークスペースと同じ提案内容で確定したことを確認します。

### A2Aエージェント間連携

- [`a2a-task-lifecycle-reducer`](examples/a2a-task-lifecycle-reducer) は、エージェント間タスクを状態通知から更新し、別タスクの通知や終了後の巻き戻りを拒否します。
- [`a2a-agent-card-skill-endpoint`](examples/a2a-agent-card-skill-endpoint) は、外部エージェントのカードから、要求スキルを持つ許可済みのHTTPS接続先を選びます。
- [`a2a-artifact-text-assembly`](examples/a2a-artifact-text-assembly) は、エージェントから届く分割成果物を、appendとlastChunkを照合して確定します。
- [`a2a-task-input-resume`](examples/a2a-task-input-resume) は、人への質問で止まっているタスクに、同じ担当者・コンテキスト・版からの回答だけを受け付けます。
- [`a2a-delegation-data-minimization`](examples/a2a-delegation-data-minimization) は、別のエージェントに渡す項目を明示的に選び、同じ担当へ戻る循環や再委任の増えすぎを防ぎます。

### 複数チャネルのボット運用

- [`chat-sdk-workflow-status-bot`](examples/chat-sdk-workflow-status-bot) は、同じ進捗照会ハンドラーを複数チャネルで使い、本人に許可された状態だけを返信します。
- [`bot-thread-state-rehydrate`](examples/bot-thread-state-rehydrate) は、再起動したボットが保存済みスレッドを復元するとき、ワークスペースと設定版を確認します。
- [`bot-inbound-quiet-window`](examples/bot-inbound-quiet-window) は、利用者の連投を一つの処理にまとめ、最後のメッセージから一定時間後に確定します。
- [`bot-outbox-reply-reconcile`](examples/bot-outbox-reply-reconcile) は、ボット返信の送信結果が不明なとき、チャネルの記録で確認できるまで二重送信を保留します。
- [`bot-bridge-loop-guard`](examples/bot-bridge-loop-guard) は、メッセージの転送履歴からボット間のループを検出し、許可した接続先へだけ転送します。

### Grok Bot推論フック

- [`grok-hook-signed-intake`](examples/grok-hook-signed-intake) は、署名済みの生ボディを照合し、テナントとリクエストIDで再配信を判定します。
- [`grok-hook-prompt-policy`](examples/grok-hook-prompt-policy) は、複数のブロック型を対象に固定マーカーを検出し、本文を含まない拒否理由を返します。
- [`grok-hook-tool-batch-policy`](examples/grok-hook-tool-batch-policy) は、同じ応答から生じたすべてのツール呼び出しを検査し、外部ツールの名前・ツールセット・検証済みオリジン・対象を照合します。
- [`grok-hook-rollout-mode`](examples/grok-hook-rollout-mode) は、判定結果と通信障害を区別し、監視専用と本番適用の想定結果を比較します。
- [`grok-hook-audit-correlation`](examples/grok-hook-audit-correlation) は、同じテナントとリクエストIDのログを突合し、疎通確認を集計対象から分離します。

### 常駐リサーチアシスタント

- [`assistant-watchlist-change-detection`](examples/assistant-watchlist-change-detection) は、監視項目ごとに観測履歴を保存し、一時的な欠落を待ってから変更を通知します。
- [`assistant-research-evidence-freshness`](examples/assistant-research-evidence-freshness) は、主張ごとに有効な期間内の出典を絞り、賛否が混在する主張を確認待ちに回します。
- [`assistant-clarification-slots`](examples/assistant-clarification-slots) は、信頼できる条件定義から入力候補を検査し、不足や曖昧さがある項目の質問だけを返します。
- [`assistant-digest-checkpoint`](examples/assistant-digest-checkpoint) は、確定済みの取込連番区間から決定的な配信IDと出力順序を作ります。
- [`assistant-source-independence`](examples/assistant-source-independence) は、登録済みの配信元と編集主体を照合し、同じ主体による転載を1票にまとめます。

### 常駐エージェントの権限と操作履歴

- [`dot-style-agent-permission-layers`](examples/dot-style-agent-permission-layers) は、接続済みアプリの操作権限に組織と利用者の制約を重ね、現在のポリシー版で判定します。
- [`dot-style-agent-draft-approval`](examples/dot-style-agent-draft-approval) は、承認後に宛先や件名、本文が変わっていないことをハッシュと有効期限で確かめ、送信計画を作ります。
- [`agent-browser-action-viewport-guard`](examples/agent-browser-action-viewport-guard) は、画面認識時のタブ・文書・表示領域が一致する場合だけ、領域内の座標を実行計画に含めます。
- [`dot-style-agent-routine-revocation`](examples/dot-style-agent-routine-revocation) は、定期タスクが登録されたときの権限と現在の接続状態を比較し、失効や接続の変更で一時停止します。
- [`dot-style-agent-activity-view`](examples/dot-style-agent-activity-view) は、本人の操作履歴を実行・世代単位に絞り、同じ実行の最新状態と確認が必要な操作を返します。

### 本番運用とワークフローの組み合わせ

- [`bot-channel-attachment-routing`](examples/bot-channel-attachment-routing) は、チャネルのMIME・サイズ・件数制約で添付を分け、共有リンクが許可されない場合は手動確認に回します。
- [`agent-tenant-fair-queue`](examples/agent-tenant-fair-queue) は、テナントごとの同時実行枠を守り、ラウンドロビンで待機中のジョブを選びます。
- [`agent-connector-secret-binding`](examples/agent-connector-secret-binding) は、実行テナント・コネクタ・アクション・許可された送信先に資格情報の参照を束縛します。
- [`workflow-dead-letter-redrive`](examples/workflow-dead-letter-redrive) は、隔離時と一致するリビジョン、回数上限、原因コードを確認し、元ジョブを参照する新しい試行を作ります。
- [`workflow-research-brief-approval`](examples/workflow-research-brief-approval) は、調査の根拠、ブリーフ生成、承認、配信計画をDAGとしてつなぎ、再試行と承認待ちを確認します。

共通の `workflowDag` では、再試行中に届いた古い完了通知を `expectedAttempt` で拒否できるようにし、不正な再試行待ち時間も検査します。`cron` では不正なステップ指定を拒否し、Unixエポック前後の分境界を正しく計算します。

## コンテナ・サンドボックスの30案件

289〜318本目は、固定したイメージの検証、制限付き起動、結果の回収と後片付けまでを試す実行例です。各案件のCLIは架空データで動き、MCPからスニペットを取得できます。Dockerの一連の操作を実コンテナで試す手順は `docker-verified-container-run` にあります。 [Docker](https://docs.docker.com/engine/containers/run/) [Kubernetes Pod Security Standards](https://kubernetes.io/docs/concepts/security/pod-security-standards/) [Vercel Sandbox](https://vercel.com/docs/sandbox)

### Docker隔離ジョブ

- [`docker-isolated-job-argv`](examples/docker-isolated-job-argv) は、固定ダイジェストの許可済みイメージを、ネットワークなし・非root・読み取り専用・リソース上限付きで起動する引数を作ります。
- [`docker-job-exit-outcome`](examples/docker-job-exit-outcome) は、Dockerの状態を使って、ジョブ自身の終了コード、OOM、起動エラー、キャンセルを区別します。
- [`docker-job-runtime-inspection`](examples/docker-job-runtime-inspection) は、Docker inspectの出力を読み、起動前にネットワーク、特権、マウント、制約の設定を照合します。
- [`docker-job-deadline-signal`](examples/docker-job-deadline-signal) は、期限・キャンセルで停止要求を送り、同じ試行が停止猶予を超えた場合だけ強制終了を選びます。
- [`docker-workspace-bind-approval`](examples/docker-workspace-bind-approval) は、解決済みの入力パスがジョブ専用ディレクトリ配下にあるときだけ、読み取り専用マウントを計画します。

### OCIイメージとレジストリ

- [`oci-platform-manifest-pinning`](examples/oci-platform-manifest-pinning) は、OS・CPU・バリアントが一致する実行用マニフェストを1つ選び、子イメージのダイジェストを返します。
- [`oci-blob-descriptor-verify`](examples/oci-blob-descriptor-verify) は、展開前の実バイトをOCI descriptorのサイズとSHA-256に照合します。
- [`registry-tag-pagination-origin`](examples/registry-tag-pagination-origin) は、タグ一覧の次ページURLを同じHTTPSオリジンとリポジトリに制限し、カーソル循環を検知します。
- [`container-release-provenance-gate`](examples/container-release-provenance-gate) は、固定イメージのダイジェストと、CIの由来証跡、脆弱性スキャンの対象と有効期間を照合します。
- [`registry-image-promotion-cas`](examples/registry-image-promotion-cas) は、検証済みのダイジェストを昇格し、現在のタグと期待値の違いや再試行を区別します。

### Kubernetesの隔離Job

- [`kubernetes-sandbox-job-manifest`](examples/kubernetes-sandbox-job-manifest) は、許可済みイメージとRuntimeClassを固定し、Podの特権、ホストとの共有、リソースを制限したJobを生成します。
- [`kubernetes-job-network-policy`](examples/kubernetes-job-network-policy) は、ジョブPodの受信を遮断し、指定したnamespaceとPodラベルの組にだけTCP送信を許可します。
- [`kubernetes-job-terminal-conditions`](examples/kubernetes-job-terminal-conditions) は、Jobの早期判定と全Pod停止後の終了条件を分け、成果物回収に進める時点を判定します。
- [`kubernetes-runtime-overhead-budget`](examples/kubernetes-runtime-overhead-budget) は、コンテナ要求とRuntimeClassのPodオーバーヘッドを合算し、利用可能なCPU・メモリ・Pod枠で並列数を求めます。
- [`kubernetes-job-output-before-ttl`](examples/kubernetes-job-output-before-ttl) は、実行時のUIDと回収台帳を照合し、成果物の回収・確定済み・削除間際を区別します。

### Vercel Sandboxの一時VM

- [`microvm-ephemeral-job-lifecycle`](examples/microvm-ephemeral-job-lifecycle) は、一時VMを閉域で作成し、コマンドが失敗した場合も停止して両方のエラーを区別します。
- [`microvm-approved-tool-command`](examples/microvm-approved-tool-command) は、登録済みのツールIDだけから実行ファイルと引数を作り、モデルが任意のコマンドやオプションを追加できないようにします。
- [`microvm-network-allowlist`](examples/microvm-network-allowlist) は、必要な送信先だけをVercel Sandboxの許可ホストに変換し、ワイルドカードや未承認ホストを拒否します。
- [`microvm-snapshot-restore-approval`](examples/microvm-snapshot-restore-approval) は、利用者、固定イメージ、ポリシー版、期限が一致する場合に限りスナップショットを再利用します。
- [`microvm-preview-readiness-session`](examples/microvm-preview-readiness-session) は、現在のセッションだけの疎通を数え、連続成功を確認してからプレビューを公開します。

### 成果物・ログ・作業領域

- [`sandbox-archive-extraction-manifest`](examples/sandbox-archive-extraction-manifest) は、アーカイブの相対パス、ファイル型、重複、展開サイズを検査し、展開可能な項目だけを計画します。
- [`sandbox-output-content-verification`](examples/sandbox-output-content-verification) は、実行ID・成果物名・MIME・バイト列を許可された出力宣言と照合します。
- [`sandbox-job-log-byte-budget`](examples/sandbox-job-log-byte-budget) は、標準出力・標準エラーを個別に制限し、分割されたUTF-8文字を途中で表示しません。
- [`sandbox-artifact-range-continuity`](examples/sandbox-artifact-range-continuity) は、部分取得の開始オフセットと強いETagを照合し、途中で置き換わったファイルへの追記を拒否します。
- [`sandbox-scratch-cleanup-selection`](examples/sandbox-scratch-cleanup-selection) は、実行基盤の管理ラベルとリース期限を照合し、活動中の領域を除いた削除候補を返します。

### コンテナCIと実行検証

- [`buildkit-secret-env-plan`](examples/buildkit-secret-env-plan) は、CIの資格情報をBuildKitのシークレット参照に変換し、秘密値を起動引数に含めません。
- [`buildkit-cache-trust-scope`](examples/buildkit-cache-trust-scope) は、CIで検証したリポジトリ・イベント・コミットから、読み書きできるキャッシュ名前空間を分けます。
- [`compose-ephemeral-test-stack`](examples/compose-ephemeral-test-stack) は、実行と試行からComposeのプロジェクト名を作り、同じ名前を使う起動と後片付けの引数を生成します。
- [`sandbox-job-retry-boundary`](examples/sandbox-job-retry-boundary) は、コンテナの起動失敗と処理中断を区別し、書き込みの結果が不明な場合は照会に回します。
- [`docker-verified-container-run`](examples/docker-verified-container-run) は、作成した不変IDで設定を照合し、制約に合うコンテナだけを実行して、成功・失敗に関係なく削除します。

成果物の検証にはOCIと同じサイズ・ダイジェスト照合を使います。Dockerの実行例は起動引数生成と `docker inspect` の設定照合を組み合わせ、同じコンテナIDで起動から削除まで行います。

## 品質について

全スニペットのレビュー結果・修正内容・保証できない範囲は [docs/quality-review.md](docs/quality-review.md) を参照してください。`readiness: draft`（タグ `app-specific`）のスニペットは、元アプリ固有の要素を含むため、そのままでは他案件に流用できません。

他案件への導入しやすさについては [再利用レビュー](docs/reuse-review.md) を参照してください。MCP では `readiness: "ready"` で候補を絞り、bundle の依存不足・同名ファイルの衝突・配置例を確認できます。[導入手順](docs/ai/README.md#別案件へ導入する最短の手順)に沿って、必要な実装と使用例を取得してください。
