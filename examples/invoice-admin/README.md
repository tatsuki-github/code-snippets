# invoice-admin（通し検証用のダミー案件）

「会員登録・ログイン → 顧客管理 → 請求書発行 → CSV 出力 → Docker でデプロイ」を、**code-snippets の MCP サーバー経由で取得したスニペットだけで**組み立てた参照実装です。スニペット同士がつながること、実環境（コンテナ・ブラウザ）で動くことを確認する目的で作りました。

## 使ったスニペット（MCP で取得 → `src/lib` `web/src/lib` `db` に配置）
認証 API・CRUD API・ミドルウェア・Node サーバー・静的配信・CSV・消費税/インボイス計算・祝日/営業日・環境変数検証・API テストキット・RBAC と請求の SQL スキーマ・データテーブル・認証ガード・管理画面レイアウト・useForm・useQuery・Dockerfile。取得した版（ID・revision・fingerprint）は `snippet-usage.json` に記録しています。

## 手順
```bash
# 1) リポジトリ直下で MCP サーバーをビルド
npm ci && npm run build

# 2) このディレクトリで、MCP からスニペットを取得して依存を入れる
cd examples/invoice-admin
npm run fetch:snippets
npm ci

# 3) 検証
npm run typecheck && npm test      # 統合テスト 8 件（認証・顧客 CRUD・請求・CSV）
npm run build                      # dist/public（フロント）と dist/server.js

# 4) 起動（Docker）
docker build -t invoice-admin .
docker run -d -p 3000:3000 -v invoice-admin-data:/data \
  -e JWT_SECRET=$(openssl rand -hex 32) -e ADMIN_EMAIL=admin@example.com -e ADMIN_PASSWORD='change-me-please' invoice-admin
```
開発時は `npm run dev:server`（要 `JWT_SECRET`）と `npm run dev:web`。

## 通し検証で確認したこと
- Docker イメージを実際にビルドして起動し、ヘルスチェック healthy・非 root・再起動後もデータ保持・graceful な停止まで確認
- ブラウザで、ログイン → 顧客登録（入力検証）→ 請求書発行（税率別集計・連番・支払期日）→ CSV（BOM 付き）→ サーバー側ページング → スマホ幅のドロワーまで確認
- 見つかった問題は code-snippets 側へ反映済み（静的配信スニペットの追加、DataTable のサーバー側ページング、`billing_schema` の `version` 列、年末年始を避ける支払期日、Dockerfile のデータ永続化の注記 ほか）

## 注意（ダミーです）
- アクセストークンは 15 分で失効し、リフレッシュ機能はありません（失効すると自動でログイン画面に戻ります）。
- トークンは `sessionStorage` に保存しています。XSS 対策（CSP 設定済み）を前提にした簡易実装で、実案件では HttpOnly Cookie 方式を検討してください。
- SQLite（`node:sqlite`、Node 22.13 以上）を使用。マイグレーション管理・バックアップ・複数台構成は含みません。
