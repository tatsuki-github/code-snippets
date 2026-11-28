# Drizzle ORM + node-postgres の接続とトランザクション（Pool を globalThis に 1 つ・サーバーレス向けの max・TLS 検証・statement_timeout・40001 / 40P01 の再試行・テナントで絞るリポジトリ）

ID: 4fde0a4c-7c98-4700-a9d9-2be7cac45f96
Revision: 1
Fingerprint: 7112da1029340ec3b22fc793831a2bad4c883b20c2f7e83e4bf2c67da1b11f49

## 用途
pg の Pool から Drizzle を作り、Next.js の開発時ホットリロードやサーバーレスで接続が増えないよう globalThis に保持する。TLS の検証・サーバー側のタイムアウト・接続文字列の sslmode の扱いを整え、直列化失敗とデッドロックを指数バックオフで再試行するトランザクションのヘルパーと、所属とロールを確かめてから必ず organization_id で絞る案件のリポジトリ（zod の入力検証・403 / 404 / 409 のエラー）を含む。
- Postgres（Drizzle / Prisma）を新しい案件に組み込むときの土台として。
- pg の Pool から Drizzle を作り、Next.js の開発時ホットリロードやサーバーレスで接続が増えないよう globalThis に保持する。TLS の検証・サーバー側のタイムアウト・接続文字列の sslmode の扱いを整え、直列化失敗とデッドロックを指数バックオフで再試行するトランザクションのヘルパーと、所属とロールを確かめてから必ず organization_id で絞る案件のリポジトリ（zod の入力検証・403 / 404 / 409 のエラー）を含む。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- pg: ^8.23.1 (runtime) node-postgres。型は @types/pg（npm install -D @types/pg）。
- drizzle-orm: ^0.45.4 (runtime) Drizzle ORM（node-postgres ドライバー）。
- zod: ^4.6.7 (runtime) 接続設定と入力の検証。
- Node.js 20 以上（ESM・TypeScript strict）。npm install pg drizzle-orm zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- drizzleClient.ts
- tenantRepository.ts
- drizzleSchema.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. drizzleClient.ts、tenantRepository.ts、drizzleSchema.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（drizzleClient.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
5. 開発環境で、実際のサービスへの接続と画面・API の動きを確認する。

## 使用例
- example.ts

## 調整できる箇所
- 環境変数の名前・ルートのパス・テーブル名を案件に合わせる。
- エラーの形・ログ出力を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。
- 入力の検証と権限の確認をサーバー側で行い、クライアントの値を信用しない。

## 制約
- サーバー専用（クライアント コンポーネントから import しない。Edge ランタイムでは pg が動かないので runtime = 'nodejs'）。max は 1 インスタンスあたりの接続数で、サーバーレスでは同時インスタンス数を掛けた数が DB の上限を超えないようにする（PgBouncer / Supavisor の transaction モードでは SET やセッション単位の機能が使えない）。sslMode の require は証明書を検証しない。withTransaction は処理を丸ごと再実行するため、中に DB 以外の副作用を入れない。drizzleSchema.ts は drizzleSchema スニペットと同じもの（スキーマを変えたらリポジトリも合わせる）。
- 同梱テスト（drizzleClient.test.ts）で、PoolConfig の既定値・TLS の 3 方式・接続文字列の sslmode の除去・入力の誤りの拒否、globalThis での保持と破棄、DrizzleQueryError の cause からの SQLSTATE の取得、偽の Pool で 40001 の再試行（BEGIN の分離レベル・ROLLBACK・接続の返却）・40P01 の上限・他のエラーの非再試行、リポジトリが organization_id で絞る SQL と権限・404・409 を確認。実際の PostgreSQL への接続は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（drizzleClient.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/postgres/drizzleClient.ts",
    "commit": null,
    "sha256": "5956b2f1ece3a781ada1c6c44a541502a36b8b6ceb494f0cda4846652b5d3481",
    "modified": false
  },
  "provenance": [
    {
      "file": "drizzleClient.ts",
      "path": "scripts/catalog/stack-library/postgres/drizzleClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "tenantRepository.ts",
      "path": "scripts/catalog/stack-library/postgres/tenantRepository.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "drizzleSchema.ts",
      "path": "scripts/catalog/stack-library/postgres/drizzleSchema.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
