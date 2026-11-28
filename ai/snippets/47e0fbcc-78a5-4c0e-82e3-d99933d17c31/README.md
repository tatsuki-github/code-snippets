# Drizzle ORM のマルチテナント業務スキーマ（drizzle-orm 0.45 pg-core：organizations / users / memberships / projects・uuid 主キー・enum・外部キーの onDelete・複合ユニーク・索引・relations・drizzle.config.ts）

ID: 47e0fbcc-78a5-4c0e-82e3-d99933d17c31
Revision: 1
Fingerprint: a7f4e0fae6a4de195a8791e1ebe60fbcba4f3666c94dbdcbcd1390846e861bfc

## 用途
Drizzle ORM（pg-core）で、テナント（organizations）・利用者・所属とロール・テナントに属する案件の 4 表を定義する土台。uuid 主キー、timestamptz の created_at / updated_at（$onUpdate）、enum、onDelete（cascade / set null）、複合ユニーク、一覧用の複合索引、check 制約、relations と推論型をそろえ、drizzle-kit の設定（接続先は環境変数）も同梱する。
- Postgres（Drizzle / Prisma）を新しい案件に組み込むときの土台として。
- Drizzle ORM（pg-core）で、テナント（organizations）・利用者・所属とロール・テナントに属する案件の 4 表を定義する土台。uuid 主キー、timestamptz の created_at / updated_at（$onUpdate）、enum、onDelete（cascade / set null）、複合ユニーク、一覧用の複合索引、check 制約、relations と推論型をそろえ、drizzle-kit の設定（接続先は環境変数）も同梱する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- 既存の設計（認証・データモデル・エラーの形）と合わないまま差し込むこと

## 環境と依存
Runtime: node; SSR: compatible
- drizzle-orm: ^0.45.4 (runtime) Drizzle ORM（pg-core）。
- drizzle-kit: ^0.31.11 (runtime) マイグレーション SQL の生成（devDependencies に入れる）。drizzle.config.ts が import する。
- Node.js 20 以上（ESM・TypeScript strict）。npm install drizzle-orm drizzle-kit。
- 秘密情報（API キー・接続文字列・パスワード）はコードに書かず、環境変数やシークレットストアから渡す。

## 配置する実装
- drizzleSchema.ts
- drizzle.config.ts

## 導入手順
1. 対象の案件のフレームワークの版・既存の認証やデータモデルを確認する。
2. drizzleSchema.ts、drizzle.config.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（drizzleSchema.test.ts）を同じフォルダーに置き、vitest で実行する（外部サービスには接続しない）。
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
- gen_random_uuid() は PostgreSQL 13 以上で拡張不要。updated_at の $onUpdate は Drizzle 経由の update でだけ効くため、SQL を直接流す運用なら DB のトリガー（既存スニペット updated_at_trigger）も併用する。メールは小文字で保存する check 制約があるので、入力側で toLowerCase する。列・表の改名は drizzle-kit generate が削除と追加に解釈することがあるため、生成された SQL を必ず読む。drizzle.config.ts は DATABASE_URL がないと例外を投げる。
- 同梱テスト（drizzleSchema.test.ts）で getTableConfig による外部キーの onDelete・複合ユニーク・索引・check 制約・列の型と既定値、drizzle.mock() の toSQL で $onUpdate とテナントで絞るクエリの SQL を確認。drizzle-kit 0.31.11 の generate がこのスキーマから 4 表・索引・外部キーの SQL を出すこと（drizzleMigrateSeed 同梱の 0000_initial_schema.sql）を確認。実際の PostgreSQL への適用は未検証。
- 実際のサービスへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・lint を実行する。
- 同梱のテスト（drizzleSchema.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 未ログイン・権限なし・入力の誤り・外部サービスの失敗のときの挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/stack-library/postgres/drizzleSchema.ts",
    "commit": null,
    "sha256": "fe8c1520deae993532b728a9832ca084c53a41d021fe64cd6f3f0904ebb6cfb0",
    "modified": false
  },
  "provenance": [
    {
      "file": "drizzleSchema.ts",
      "path": "scripts/catalog/stack-library/postgres/drizzleSchema.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    },
    {
      "file": "drizzle.config.ts",
      "path": "scripts/catalog/stack-library/postgres/drizzle.config.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
