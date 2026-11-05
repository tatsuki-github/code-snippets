/**
 * Register the authored scaffold snippets (scripts/catalog/scaffold-library/*): backend skeleton (Web-standard Request/Response),
 * SQL schemas, infra configs (GitHub Actions / Docker / Wrangler), test kits and delivery documents.
 * Idempotent by source.path. Usage: tsx scripts/catalog/register-scaffold-library.ts
 */
import { createHash, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import { join } from 'node:path';
import { CatalogStore, projectRoot } from '../../backend/src/catalog/store';
import { analyzeFiles } from '../../backend/src/catalog/analyze';
import { normalizeSnippet } from '../../shared/snippet';

type Dep = { name: string; kind: 'runtime' | 'peer' | 'builtin'; notes: string };
type Spec = {
  main: string; example: string; extra?: string[]; title: string; purpose: string; area: 'バックエンド' | 'SQL' | 'インフラ' | 'テスト' | '納品・案件運営';
  tech: string[]; category: 'Utilities' | 'Config'; tags: string[]; aliases: string[]; caution: string; verified: string;
  runtime?: 'node' | 'universal' | 'unknown'; deps?: Dep[]; place?: string;
};
const TESTED = '単体テスト（tests/scaffold-*.test.ts）で境界値・異常系・攻撃的入力を検証済み。';
const WEB = 'Web 標準 API のみ使用（Node.js 20 以上 / Cloudflare Workers / Deno / Bun）。外部ライブラリ不要。';
const SPECS: Spec[] = [
  // --- バックエンド雛形（Web 標準 Request/Response）
  { main: 'httpApp.ts', example: 'httpApp.example.ts', title: 'HTTP API の最小フレームワーク（ルーティング・ミドルウェア・エラー処理）', purpose: 'Request/Response だけで動くルーター + ミドルウェア + 統一エラー形式。Workers / Node / Deno / Bun で共通。', area: 'バックエンド', tech: ['TypeScript'], category: 'Utilities', tags: ['api', 'router', 'middleware', 'workers', 'hono-like'], aliases: ['APIサーバー', 'REST API', 'ルーティング', 'Cloudflare Workers', 'バックエンド雛形'], caution: '機能は最小限（ワイルドカード・ネストルーターは無し）。大規模化する場合は Hono / Fastify などへ移行する前提のインターフェースにしてある。', verified: TESTED, runtime: 'universal' },
  { main: 'middleware.ts', example: 'middleware.example.ts', extra: ['httpApp.ts'], title: 'API ミドルウェア集（リクエストID・CORS・レート制限・セキュリティヘッダー・Bearer 認証）', purpose: 'requestId / securityHeaders / cors / bodyLimit / rateLimit / bearerAuth / accessLog。', area: 'バックエンド', tech: ['TypeScript'], category: 'Utilities', tags: ['middleware', 'cors', 'rate-limit', 'security-headers'], aliases: ['CORS', 'レート制限', 'セキュリティヘッダー', 'アクセスログ', 'API保護'], caution: 'レート制限はメモリ内の固定窓（複数台構成では Redis / Durable Objects / API Gateway で行う）。X-Forwarded-For は信頼できるプロキシ経由でのみ使うこと。', verified: TESTED, runtime: 'universal' },
  { main: 'validateInput.ts', example: 'validateInput.example.ts', extra: ['httpApp.ts'], title: '入力検証（型推論つきスキーマ・422 エラー）', purpose: 'JSON ボディ／クエリを型付きで検証し、未定義キーを捨てる（マスアサインメント対策）。項目別のエラーを 422 で返す。', area: 'バックエンド', tech: ['TypeScript'], category: 'Utilities', tags: ['validation', 'schema', 'zod-like'], aliases: ['バリデーション', '入力チェック', 'マスアサインメント対策', 'スキーマ検証'], caution: 'Zod が使える案件では Zod を優先してよい（同じ考え方の最小実装）。ネストの深さ・配列の件数に上限を設けている。', verified: TESTED, runtime: 'universal' },
  { main: 'crudResource.ts', example: 'crudResource.example.ts', extra: ['httpApp.ts', 'validateInput.ts'], title: 'CRUD API 一式（ページング・並び替え・楽観ロック・認可フック）', purpose: '1 リソース分の一覧・取得・作成・更新・削除 API を登録する。version による楽観ロック（409）、ページング、許可リスト方式のソート、認可フック付き。', area: 'バックエンド', tech: ['TypeScript'], category: 'Utilities', tags: ['crud', 'rest', 'optimistic-lock', 'pagination'], aliases: ['CRUD', '管理画面API', 'REST', '一覧API', '楽観ロック'], caution: 'Repository を DB 実装（ORM / SQL）に差し替えて使う。メモリ実装はテスト用。DB の一意制約・外部キー違反は Repository 内で HttpError(409) に変換する（そのままでは 500）。filter は完全一致のみ（部分一致検索は Repository 側で追加）。テナント分離は Repository 側のクエリ条件で必ず担保すること。', verified: TESTED + '同時更新で片方だけ成功することも確認。', runtime: 'universal' },
  { main: 'authApi.ts', example: 'authApi.example.ts', extra: ['httpApp.ts', 'validateInput.ts', 'jwt.ts', 'passwordHash.ts'], title: '認証 API（登録・ログイン・本人情報・ロール確認）', purpose: 'メール+パスワードの登録/ログイン、短命 JWT、ログイン試行のロック、ユーザー不在でも同じ応答・同程度の処理時間、ロール確認ミドルウェア。', area: 'バックエンド', tech: ['TypeScript'], category: 'Utilities', tags: ['auth', 'login', 'jwt', 'api'], aliases: ['ログインAPI', '会員登録API', '認証基盤', 'JWT認証'], caution: 'パスワードハッシュに node:crypto（scrypt）を使うため Node.js 向け（Workers では jwt のみ流用し、ハッシュは別実装にする）。リフレッシュトークン・メール確認・パスワードリセットは含まない（biz-library の passwordReset を併用）。ロックはメモリ内のため複数台構成では共有ストアが必要。', verified: TESTED, runtime: 'node' },
  { main: 'nodeServer.ts', example: 'nodeServer.example.ts', extra: ['httpApp.ts'], title: 'Node.js で fetch ハンドラーを動かすサーバー（グレースフルシャットダウン）', purpose: 'app.fetch を node:http で配信する。ボディ上限・Set-Cookie 複数・ストリーミング・SIGTERM での停止待ち。', area: 'バックエンド', tech: ['TypeScript'], category: 'Utilities', tags: ['node', 'server', 'graceful-shutdown', 'docker'], aliases: ['Nodeサーバー', 'グレースフルシャットダウン', 'コンテナ起動'], caution: 'HTTP/2・WebSocket は未対応。リバースプロキシ配下では trustProxy を指定し、X-Forwarded-* を信頼できる経路に限定する。', verified: TESTED + '実際に listen して応答を確認。', runtime: 'node', deps: [{ name: 'http', kind: 'builtin', notes: '標準ライブラリ。' }] },
  { main: 'staticFiles.ts', example: 'staticFiles.example.ts', extra: ['httpApp.ts'], title: '静的ファイル配信（SPA フォールバック・トラバーサル対策）', purpose: 'ビルド済みフロントを配信するミドルウェア。未知の画面パスは index.html へ、拡張子付きの未存在ファイルは 404、ハッシュ付き assets は長期キャッシュ。', area: 'バックエンド', tech: ['TypeScript'], category: 'Utilities', tags: ['static', 'spa', 'server', 'docker'], aliases: ['静的配信', 'SPA配信', 'フロント配信', 'index.html フォールバック'], caution: 'Node.js のファイルシステム（node:fs）を使う。大容量ファイル・Range リクエスト・圧縮配信（gzip/br）は未対応（CDN / リバースプロキシで行う）。', verified: TESTED + '実コンテナ（ダミー案件）で SPA 表示を確認。', runtime: 'node', deps: [{ name: 'fs', kind: 'builtin', notes: '標準ライブラリ。' }, { name: 'path', kind: 'builtin', notes: '標準ライブラリ。' }] },
  // --- SQL
  { main: 'rbac_schema.sql', example: 'rbac_schema.example.sql', title: 'ユーザー・ロール・権限・セッションのスキーマ（SQL）', purpose: 'RBAC 用の users / roles / permissions / sessions と、論理削除に対応した部分ユニークインデックス、実効権限ビュー。', area: 'SQL', tech: ['SQL'], category: 'Utilities', tags: ['sql', 'rbac', 'schema', 'sqlite', 'postgres'], aliases: ['権限テーブル', 'ユーザーテーブル設計', 'ロール設計'], caution: 'SQLite で実行確認。PostgreSQL へは末尾の移植メモ（IDENTITY・TIMESTAMPTZ・正規表現・citext）に従って変更する。', verified: 'SQLite（node:sqlite）で制約・外部キー・ビュー・論理削除の挙動を実行して確認済み。PostgreSQL では未実行。', runtime: 'unknown' },
  { main: 'audit_log.sql', example: 'audit_log.example.sql', title: '監査ログ（トリガーによる変更履歴・追記専用）', purpose: '業務テーブルの insert / update / delete を変更前後の JSON と操作者つきで自動記録し、監査ログの改ざんを禁止する。', area: 'SQL', tech: ['SQL'], category: 'Utilities', tags: ['sql', 'audit', 'trigger', 'sqlite', 'postgres'], aliases: ['変更履歴', '監査ログ', '操作履歴', 'トリガー'], caution: 'SQLite で実行確認。PostgreSQL は 1 つのトリガー関数 + to_jsonb で共通化できる（移植メモ参照）。対象テーブルごとにトリガー 3 つが必要。', verified: 'SQLite（node:sqlite）で記録内容・追記専用・ロールバックを実行して確認済み。PostgreSQL では未実行。', runtime: 'unknown' },
  { main: 'optimistic_lock.sql', example: 'optimistic_lock.example.sql', title: '楽観ロック（version 列と更新パターン）', purpose: '同時更新による後勝ち上書きを防ぐ version 列、更新パターン（RETURNING で競合検知）、version の飛ばしを検出するガード。', area: 'SQL', tech: ['SQL'], category: 'Utilities', tags: ['sql', 'concurrency', 'optimistic-lock'], aliases: ['同時更新', '排他制御', '競合検知', 'version列'], caution: 'アプリ側は 0 行更新を 409 として扱い、最新を再取得させる。PostgreSQL でもそのまま使える。', verified: 'SQLite（node:sqlite）で競合時に 0 行になること・ガードを実行して確認済み。', runtime: 'unknown' },
  { main: 'billing_schema.sql', example: 'billing_schema.example.sql', title: '請求・サブスクリプションのスキーマ（SQL）', purpose: '顧客・プラン・サブスク・請求書・明細・決済イベント。有効サブスクは顧客あたり 1 つ、決済 Webhook の冪等処理、税率別集計ビュー。', area: 'SQL', tech: ['SQL'], category: 'Utilities', tags: ['sql', 'billing', 'subscription', 'invoice', 'sqlite', 'postgres'], aliases: ['請求テーブル', 'サブスクDB設計', '決済イベント', 'インボイスDB'], caution: '金額は最小通貨単位の整数。税額の端数処理方法（切り捨て等）は取引条件に合わせる。PostgreSQL へは移植メモ参照。', verified: 'SQLite（node:sqlite）で制約・一意性・冪等挿入・集計を実行して確認済み。ダミー案件（請求書管理）の本体スキーマとして通し検証済み。PostgreSQL では未実行。', runtime: 'unknown' },
  { main: 'reporting_queries.sql', example: 'reporting_queries.example.sql', title: '売上集計クエリ集（ウィンドウ関数）', purpose: '月次売上と前月比・累計・月別上位N・顧客ごとの最新1件・リピーター抽出。', area: 'SQL', tech: ['SQL'], category: 'Utilities', tags: ['sql', 'report', 'window-function', 'analytics'], aliases: ['売上集計', 'レポートSQL', 'ランキング', '前月比'], caution: 'sales テーブルの列名に合わせて修正する。PostgreSQL では substr(sold_at,1,7) を to_char(date,\'YYYY-MM\') に置き換えると型が扱いやすい。', verified: 'SQLite（node:sqlite）でサンプルデータの期待値と一致することを実行して確認済み。', runtime: 'unknown' },
  // --- インフラ
  { main: 'ci-node.yml', example: 'ci-node.example.md', title: 'GitHub Actions: Node.js の CI（lint・型・テスト・ビルド）', purpose: 'push / PR で lint・型検査・テスト・ビルドを Node 20/22 で実行する。権限は読み取りのみ・並行実行の制御・タイムアウト付き。', area: 'インフラ', tech: ['GitHub Actions'], category: 'Config', tags: ['ci', 'github-actions', 'node'], aliases: ['CI', '自動テスト', 'GitHub Actions', 'ワークフロー'], caution: 'package.json のスクリプト名に合わせる。実際の GitHub 上での実行は未確認（YAML 構造と安全設定は静的に検証）。', verified: 'YAML 構造・権限・タイムアウト・アクションのバージョン固定を静的テストで確認済み。GitHub 上での実行は未確認。', place: '.github/workflows/ci.yml' },
  { main: 'deploy-cloudflare.yml', example: 'deploy-cloudflare.example.md', title: 'GitHub Actions: Cloudflare Pages へのデプロイ（本番/プレビュー）', purpose: 'main へ push で本番、PR でプレビューへデプロイ。フォーク PR は除外し、ブランチ名は環境変数経由で渡す。', area: 'インフラ', tech: ['GitHub Actions', 'Cloudflare'], category: 'Config', tags: ['deploy', 'cloudflare', 'github-actions'], aliases: ['デプロイ', 'Cloudflare Pages', '自動デプロイ', 'プレビュー環境'], caution: 'API トークンは Pages 編集のみのスコープに絞る。実際のデプロイは未確認（構造と安全設定を静的に検証）。', verified: 'YAML 構造・フォーク除外・コマンドインジェクション対策を静的テストで確認済み。実デプロイは未確認。', place: '.github/workflows/deploy.yml' },
  { main: 'dependabot.yml', example: 'dependabot.example.md', title: 'Dependabot 設定（npm・Actions・Docker を週次更新）', purpose: '依存関係の更新 PR を週次で自動作成し、マイナー/パッチをまとめる。', area: 'インフラ', tech: ['GitHub Actions'], category: 'Config', tags: ['dependabot', 'dependencies', 'security'], aliases: ['依存更新', '自動アップデート', 'Dependabot'], caution: '使わないエコシステムは削除する。更新 PR は CI が通ることを確認してからマージする。', verified: 'YAML 構造を静的テストで確認済み。', place: '.github/dependabot.yml' },
  { main: 'docker-publish.yml', example: 'docker-publish.example.md', title: 'GitHub Actions: GHCR へ Docker イメージを公開', purpose: 'タグ(v*)の push でビルドして GHCR へ公開。最小権限・メタデータタグ・ビルドキャッシュ。', area: 'インフラ', tech: ['GitHub Actions', 'Docker'], category: 'Config', tags: ['docker', 'ghcr', 'release', 'github-actions'], aliases: ['Dockerイメージ公開', 'コンテナレジストリ', 'リリース自動化'], caution: 'file: を実際の Dockerfile 名に合わせる。実際の公開は未確認（構造と権限を静的に検証）。', verified: 'YAML 構造・権限・認証方式を静的テストで確認済み。実公開は未確認。', place: '.github/workflows/docker-publish.yml' },
  { main: 'Dockerfile.node', example: 'Dockerfile.node.example.md', title: 'Dockerfile（Node.js 本番用・マルチステージ・非 root）', purpose: 'Node.js アプリの本番イメージ。マルチステージ・非 root・tini・ヘルスチェック・本番依存のみ。', area: 'インフラ', tech: ['Docker'], category: 'Config', tags: ['docker', 'node', 'production'], aliases: ['Dockerfile', 'コンテナ', '本番イメージ', 'Node Docker'], caution: 'ビルド出力が dist/server.js である前提。.dockerignore を必ず用意する。ベースイメージはダイジェスト固定を推奨。', verified: '実際に docker build → 起動 → ヘルスチェック healthy → 非 root(uid 1000) → SIGTERM で即時停止まで確認済み（Node 22-alpine）。', place: 'Dockerfile' },
  { main: 'Dockerfile.python', example: 'Dockerfile.python.example.md', title: 'Dockerfile（Python/FastAPI 本番用・非 root）', purpose: 'Python アプリの本番イメージ。非 root・依存レイヤーのキャッシュ・ヘルスチェック。', area: 'インフラ', tech: ['Docker', 'Python'], category: 'Config', tags: ['docker', 'python', 'fastapi', 'production'], aliases: ['Dockerfile', 'Python Docker', 'FastAPI コンテナ'], caution: 'app.main:app と /healthz を用意する前提。requirements.txt はバージョンを固定する。', verified: '実際に docker build → 起動 → ヘルスチェック healthy → 非 root(uid 10001) まで確認済み（python:3.12-slim + FastAPI）。', place: 'Dockerfile' },
  { main: 'docker-compose.dev.yml', example: 'docker-compose.dev.example.md', title: 'docker-compose（開発用: アプリ + PostgreSQL + Redis）', purpose: 'ヘルスチェックで起動順を保証する開発用構成。DB/Redis はローカルのみ公開、パスワードは環境変数必須。', area: 'インフラ', tech: ['Docker'], category: 'Config', tags: ['docker-compose', 'postgres', 'redis', 'development'], aliases: ['開発環境', 'docker compose', 'PostgreSQL', 'Redis'], caution: '開発専用。本番構成には流用しない（永続化・バックアップ・認証・TLS が別途必要）。', verified: 'docker compose config での検証と、パスワード未設定時のエラーを確認済み。', place: 'docker-compose.dev.yml' },
  { main: 'wrangler.toml', example: 'wrangler.example.md', title: 'wrangler.toml（Cloudflare Workers 設定テンプレート）', purpose: 'Workers の設定雛形。nodejs_compat・ログ有効化・ステージング環境・KV/D1/R2 の例。', area: 'インフラ', tech: ['Cloudflare'], category: 'Config', tags: ['cloudflare', 'workers', 'wrangler'], aliases: ['Cloudflare Workers', 'wrangler', 'Workers設定'], caution: 'compatibility_date は作成時の日付に更新する。秘密情報は wrangler secret で登録し、このファイルに書かない。', verified: 'TOML として解析できること・必須項目・秘密情報の非含有を静的テストで確認済み。実デプロイは未確認。', place: 'wrangler.toml' },
  // --- テスト
  { main: 'apiTestKit.ts', example: 'apiTestKit.example.ts', extra: ['httpApp.ts'], title: 'API テストキット（HTTP サーバー不要のテストクライアント）', purpose: 'app.fetch を直接呼ぶ JSON クライアント。Cookie の引き継ぎ・Bearer トークン・エラー形式の検証ヘルパー。', area: 'テスト', tech: ['TypeScript', 'Vitest'], category: 'Utilities', tags: ['testing', 'api', 'vitest'], aliases: ['APIテスト', '結合テスト', 'テストクライアント'], caution: 'ネットワーク層（TLS・プロキシ・CORS のブラウザ挙動）は対象外。httpApp 形式の app 向け（fetch メソッドを持つ任意のアプリでも使える）。', verified: TESTED, runtime: 'universal' },
  { main: 'renderWithProviders.tsx', example: 'renderWithProviders.example.tsx', title: 'React テスト用ヘルパー（Provider 包み + userEvent）', purpose: 'Testing Library で Provider をまとめて包み、userEvent を併せて返す render ヘルパー。', area: 'テスト', tech: ['React', 'TypeScript', 'Vitest'], category: 'Utilities', tags: ['testing', 'react', 'testing-library'], aliases: ['Reactテスト', 'Testing Library', 'コンポーネントテスト'], caution: 'jsdom 環境（// @vitest-environment jsdom）で使う。実ブラウザでの確認は E2E（Playwright）で行う。', verified: 'jsdom で Provider の入れ子順と userEvent 操作を確認済み。', runtime: 'unknown', deps: [{ name: 'react', kind: 'peer', notes: 'React 18 以上。' }, { name: '@testing-library/react', kind: 'runtime', notes: 'devDependencies に追加する。' }, { name: '@testing-library/user-event', kind: 'runtime', notes: 'devDependencies に追加する。' }] },
  { main: 'playwright.config.ts', example: 'playwright.example.ts', title: 'Playwright E2E 設定とログインテスト例', purpose: 'CI で再試行・トレース保存・test.only 検出を行う Playwright 設定と、ログイン/誤パスワード/保護ページの E2E 例。', area: 'テスト', tech: ['Playwright', 'TypeScript'], category: 'Config', tags: ['e2e', 'playwright', 'testing'], aliases: ['E2Eテスト', 'ブラウザテスト', 'Playwright'], caution: '型検査のみ確認（ブラウザを起動した実行は未確認）。npx playwright install でブラウザを取得し、ログイン画面のラベル文言を実際の画面に合わせる。', verified: '型検査済み。ブラウザでの実行は未確認。', runtime: 'node', deps: [{ name: '@playwright/test', kind: 'runtime', notes: 'devDependencies に追加する。' }] },
  { main: 'pytest_template.py', example: 'pytest_template.example.py', title: 'pytest 共通テンプレート（conftest: 一時DB・時刻固定・外部通信遮断）', purpose: 'テストごとの一時 SQLite、時刻の固定、ユニットテスト中の外部通信の遮断（network マーカーで例外）。', area: 'テスト', tech: ['Python'], category: 'Utilities', tags: ['pytest', 'testing', 'python'], aliases: ['pytest', 'conftest', 'Pythonテスト'], caution: 'conftest.py としてコピーして使う。frozen_now は time.time を差し替えるため、アプリ側が datetime.now() を直接使う場合は clock を経由する設計にする。', verified: 'pytest 9 で fixture の動作（FK 有効・時刻固定・通信遮断・network マーカー）を実行して確認済み。', runtime: 'unknown' },
  // --- 納品・案件運営（文書）
  { main: 'security-checklist.md', example: 'security-checklist.example.md', title: '納品前セキュリティチェックリスト', purpose: '認証・認可・インジェクション・CSRF・秘密情報・アップロード・依存関係・ログ・インフラの 60 項目超の確認表（OWASP 準拠）。', area: '納品・案件運営', tech: ['Markdown'], category: 'Config', tags: ['security', 'checklist', 'delivery', 'owasp'], aliases: ['セキュリティチェック', '脆弱性チェック', '納品前確認', 'OWASP'], caution: '網羅を保証するものではない。重要な案件では第三者による脆弱性診断も検討する。', verified: '節・項目数・主要な脅威（IDOR/SSRF/CSRF/CSP/ReDoS ほか）の網羅を静的テストで確認済み。', runtime: 'unknown' },
  { main: 'estimate-template.md', example: 'estimate-template.example.md', title: '見積書テンプレート（3点見積もり・バッファ・前提/対象外）', purpose: '作業項目ごとの 3 点見積もり（期待値の自動検算つき）、不確実性バッファ、前提条件・対象外・変更管理・単価の考え方。', area: '納品・案件運営', tech: ['Markdown'], category: 'Config', tags: ['estimate', 'freelance', 'template'], aliases: ['見積もり', '見積書', '工数見積', 'フリーランス', '単価'], caution: '係数は目安。契約形態（請負/準委任）や税務・社会保険の扱いは自身の状況で確認する（法務・税務の助言ではない）。', verified: '表の期待値と小計が 3 点見積もりの計算式と一致することをテストで確認済み。', runtime: 'unknown' },
  { main: 'requirements-hearing-sheet.md', example: 'requirements-hearing-sheet.example.md', title: '要件ヒアリングシート', purpose: '目的・利用者・機能/非機能・環境・体制・運用・リスクまで、初回打ち合わせで確認する 35 項目超のシート。', area: '納品・案件運営', tech: ['Markdown'], category: 'Config', tags: ['requirements', 'hearing', 'freelance', 'template'], aliases: ['要件定義', 'ヒアリング', '打ち合わせ', '要件確認'], caution: '案件の規模に合わせて項目を取捨選択する。回答の空欄は見積もりの前提に反映する。', verified: '節・チェック項目数と形式を静的テストで確認済み。', runtime: 'unknown' },
  { main: 'delivery-checklist.md', example: 'delivery-checklist.example.md', title: '納品チェックリスト（成果物・品質・引き継ぎ・権利・検収）', purpose: '成果物・品質確認・アカウント/秘密情報の引き継ぎ・OSS ライセンス・検収・請求・納品後フォローの確認表。', area: '納品・案件運営', tech: ['Markdown'], category: 'Config', tags: ['delivery', 'checklist', 'freelance', 'handover'], aliases: ['納品', '検収', '引き継ぎ', '納品物一覧'], caution: '契約書の条項（権利帰属・検収・契約不適合責任）は契約ごとに確認する（法務の助言ではない）。', verified: '節・チェック項目数と形式を静的テストで確認済み。', runtime: 'unknown' },
  { main: 'readme-template.md', example: 'readme-template.example.md', title: 'プロジェクト README テンプレート', purpose: '概要・構成・セットアップ・環境変数表・コマンド・デプロイ・運用・障害時対応・権利を含む README の雛形。', area: '納品・案件運営', tech: ['Markdown'], category: 'Config', tags: ['readme', 'documentation', 'handover', 'template'], aliases: ['README', 'ドキュメント', '引き継ぎ資料', 'セットアップ手順'], caution: '手順は必ず新しい環境で実行して確認してから納品する。環境変数表は .env.example と一致させる。', verified: '必須の節とコードブロックの対応を静的テストで確認済み。', runtime: 'unknown' },
];

const dir = join(projectRoot, 'scripts/catalog/scaffold-library');
const langOf = (n: string): string => (/^Dockerfile/.test(n) ? 'docker' : /\.tsx$/.test(n) ? 'tsx' : /\.ts$/.test(n) ? 'typescript' : /\.sql$/.test(n) ? 'sql' : /\.ya?ml$/.test(n) ? 'yaml' : /\.toml$/.test(n) ? 'toml' : /\.py$/.test(n) ? 'python' : /\.md$/.test(n) ? 'markdown' : 'text');
const store = new CatalogStore();
const existing = await store.list();
const bySource = new Map(existing.map((s) => [String(s.source?.path ?? ''), s]));
const importDeps = (imports: string[]): Dep[] =>
  [...new Set(imports.filter((x) => !x.startsWith('.')).map((x) => (x.startsWith('node:') ? x.slice(5).split('/')[0]! : x.startsWith('@') ? x.split('/').slice(0, 2).join('/') : x.split('/')[0]!)))].map((name) => ({ name, kind: 'builtin' as const, notes: '標準ライブラリ。' }));

const now = new Date().toISOString();
let added = 0, updated = 0;
for (const s of SPECS) {
  const rel = `scripts/catalog/scaffold-library/${s.main}`;
  const prev = bySource.get(rel);
  const read = async (f: string) => (await readFile(join(dir, f), 'utf8')).replace(/\r\n/g, '\n');
  const impl = { name: s.main, language: langOf(s.main), code: await read(s.main), role: 'implementation' as const };
  const extras = await Promise.all((s.extra ?? []).map(async (n) => ({ name: n, language: langOf(n), code: await read(n), role: 'implementation' as const })));
  const ext = s.example.slice(s.example.indexOf('.example') + '.example'.length) || '.md';
  const example = { name: `example${ext}`, language: langOf(`x${ext}`), code: await read(s.example), role: 'example' as const };
  const analyzed = analyzeFiles([impl, ...extras]);
  const deps = s.deps ?? importDeps(analyzed.imports);
  const isTs = /\.tsx?$/.test(s.main);
  const snippet = normalizeSnippet({
    schemaVersion: 2, id: prev?.id ?? randomUUID(), title: s.title,
    description: [
      s.purpose,
      `前提・注意: ${s.caution}`,
      isTs && !s.deps && s.runtime !== 'node' ? `動作環境: ${WEB}` : s.runtime === 'node' ? '動作環境: Node.js 20 以上。' : s.place ? `配置先: ${s.place}` : '',
      `検証: ${s.verified}`,
      '出典: 本リポジトリで作成（scripts/catalog/scaffold-library）。',
    ].filter(Boolean).join('\n'),
    technologies: s.tech, category: s.category, tags: [s.area, ...s.tags, 'authored', 'scaffold'],
    files: [impl, ...extras, example], favorite: prev?.favorite ?? false, createdAt: prev?.createdAt ?? now, updatedAt: now, revision: prev ? prev.revision + 1 : 1,
    reuse: {
      status: 'ready', purpose: s.purpose, useCases: [`${s.title}が必要な案件の立ち上げで。`, s.purpose],
      notFor: ['内容を確認せずそのまま本番へ適用すること', '実績のある公式ライブラリ／マネージドサービスが使える場合の無条件な置き換え'],
      aliases: [s.main, s.area, ...s.aliases, ...s.tags], runtime: s.runtime && s.runtime !== 'unknown' ? s.runtime : 'universal', ssr: 'compatible',
      dependencies: deps.map((d) => ({ name: d.name, range: null as string | null, kind: d.kind, notes: d.notes })),
      requirements: [s.place ? `配置先: ${s.place}` : '対象プロジェクトに合わせて配置する。', isTs ? 'TypeScript（strict）。' : '対象ツールのバージョンを確認する。'],
      exports: analyzed.exports, exampleFiles: [example.name],
      steps: ['対象プロジェクトの規約・既存の構成を確認する。', `実装ファイル ${[impl, ...extras].map((f) => f.name).join('、')} を配置する${s.place ? `（${s.place}）` : ''}。`, `${example.name} を参考に組み込む。`, '前提・注意に書かれた制約と、実環境での動作（ビルド・起動・権限）を確認する。'],
      adaptations: ['名前・パス・ポート・バージョンを対象プロジェクトに合わせる。', 'ログ・環境変数・認証の方式を既存の設計に合わせる。'],
      invariants: ['セキュリティ上の設定（権限の最小化・非 root・HTTPS・入力検証・秘密情報の非埋め込み）を弱めない。'],
      limitations: [s.caution, s.verified],
      checks: ['対象プロジェクトのビルド・型検査・テストを実行する。', `${example.name} の内容を実際に試す。`, '本番相当の設定値で異常系（不正入力・権限なし・外部障害）を確認する。'],
    },
    source: { path: rel, commit: null, sha256: createHash('sha256').update([impl, ...extras].map((f) => f.code).join('\n')).digest('hex'), modified: false },
    provenance: [impl, ...extras].map((f) => ({ file: f.name, path: `scripts/catalog/scaffold-library/${f.name}`, commit: null, note: '本リポジトリで作成。' })),
  });
  if (prev && JSON.stringify(prev.files) === JSON.stringify(snippet.files) && prev.description === snippet.description && JSON.stringify(prev.reuse.exports) === JSON.stringify(snippet.reuse.exports)) continue;
  await store.write(snippet);
  if (prev) updated++;
  else added++;
}
console.log(`updated ${updated}, registered ${added} scaffold snippets`);
