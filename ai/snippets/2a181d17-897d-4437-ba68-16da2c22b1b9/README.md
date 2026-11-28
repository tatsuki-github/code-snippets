# Drizzle のマイグレーション実行と冪等なシード（node-postgres migrator・advisory lock で二重適用を防ぐ・lock_timeout・onConflictDoUpdate / DoNothing・drizzle-kit generate の SQL と _journal.json の例）

ID: 2a181d17-897d-4437-ba68-16da2c22b1b9
Revision: 2
Fingerprint: 56ae35a1cdb3c5331d3a82388c3e28104e34ea2a899782bd989e7168e33b6477

## 用途
drizzle-kit generate が出した SQL を drizzle-orm/node-postgres/migrator でデプロイ時に適用するスクリプト（複数インスタンスの同時起動に備えた advisory lock、ロック待ち・1 文の上限、失敗時のロールバックとロックの解放）と、一意キーで upsert / do nothing して何度実行しても同じ結果になる開発用シード。drizzle-kit 0.31 が実際に生成したマイグレーション SQL と meta/_journal.json を同梱する。
- Postgres（Drizzle / Prisma）を新しい案件に組み込むときの土台として。
- drizzle-kit generate が出した SQL を drizzle-orm/node-postgres/migrator でデプロイ時に適用するスクリプト（複数インスタンスの同時起動に備えた advisory lock、ロック待ち・1 文の上限、失敗時のロールバックとロックの解放）と、一意キーで upsert / do nothing して何度実行しても同じ結果になる開発用シード。drizzle-kit 0.31 が実際に生成したマイグレーション SQL と meta/_journal.json を同梱する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- pg: ^8.23.1 (runtime) node-postgres。型は @types/pg（npm install -D @types/pg）。
- drizzle-orm: ^0.45.4 (runtime) Drizzle ORM（migrator・クエリビルダー）。
- zod: ^4.6.7 (runtime) シードデータの検証。
- Node.js 20 以上（ESM・TypeScript strict）。npm install pg drizzle-orm zod。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- drizzleMigrateSeed.ts
- drizzleSeed.ts
- drizzleSchema.ts
- 0000_initial_schema.sql
- _journal.json

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. drizzleMigrateSeed.ts、drizzleSeed.ts、drizzleSchema.ts、0000_initial_schema.sql、_journal.json を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（drizzleMigrateSeed.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- Drizzle の migrator は「最後に適用した when より新しい」マイグレーションだけを流す（ハッシュでは比べない）ので、ブランチで作った古い日時のマイグレーションを後からマージすると適用されない。全件を 1 トランザクションで流すため、CREATE INDEX CONCURRENTLY などは別の手順にする。接続は DDL 権限のある直接接続（pooler の transaction モードは不可）。シードは本番で既定では拒否し、実在の個人情報を書かない。0000_initial_schema.sql と _journal.json は drizzle/ と drizzle/meta/ に置く（フォルダー構成は使用例を参照）。
- 同梱テスト（drizzleMigrateSeed.test.ts）で、偽の pg Client と一時フォルダーに置いた同梱の SQL・_journal.json を使い、advisory lock の取得 → BEGIN → 4 表の作成 → 記録 → COMMIT → 解放の順、適用済みなら DDL を流さないこと、失敗時の ROLLBACK・解放・切断、設定の誤り（SQL を埋め込む値）の接続前の拒否、シードの on conflict の SQL・トランザクション・本番での拒否を確認。SQL は drizzle-kit 0.31.11 の generate で生成。実際の PostgreSQL への適用は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（drizzleMigrateSeed.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/postgres/drizzleMigrateSeed.ts",
    "commit": null,
    "sha256": "62f47dccd9d9353bf185be27c25f604d3e06f1ec9ea6365397192ed71764baf1",
    "modified": false
  },
  "provenance": [
    {
      "file": "drizzleMigrateSeed.ts",
      "path": "scripts/catalog/stack-library/postgres/drizzleMigrateSeed.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "drizzleSeed.ts",
      "path": "scripts/catalog/stack-library/postgres/drizzleSeed.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "drizzleSchema.ts",
      "path": "scripts/catalog/stack-library/postgres/drizzleSchema.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "0000_initial_schema.sql",
      "path": "scripts/catalog/stack-library/postgres/0000_initial_schema.sql",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "_journal.json",
      "path": "scripts/catalog/stack-library/postgres/_journal.json",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
