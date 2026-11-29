# Supabase の RLS ポリシー（公開データは全員が閲覧・変更は管理者だけ）

ID: a897e0ff-ec29-4602-aa65-e2639cdb961a
Revision: 2
Fingerprint: c862fa38739ec506b63df90b1758f44e7587bc02b492839aab8dca7dd3ab77d4

## 用途
Supabase Data API 向けに、公開データは全員が閲覧・管理者のみ変更できる RLS ポリシーを定義する。
- Supabase で管理者のみ更新可能な公開テーブルを作るとき。

## 適さない場面
- アプリ固有のスキーマ・環境をそのまま流用すること

## 環境と依存
Runtime: universal; SSR: compatible

- 対象の DB（PostgreSQL / Supabase）で実行できること。

## 配置する実装
- supabaseRlsAdminPolicies.sql

## 導入手順
1. 対象環境と既存スキーマ／構成を確認する。
2. supabaseRlsAdminPolicies.sql を配置し、名前・パスを調整する。
3. example.sql を参考に適用・実行する。

## 使用例
- example.sql

## 調整できる箇所
- 名前・パス・環境変数を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 個別環境との組み合わせは未検証。

## 導入先での確認
- ステージング環境で適用・実行して結果を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "Desktop/private/owntra/prisma/migrations/20260418000000_rls_policies/migration.sql",
    "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
    "sha256": "1b0ee31ede6eb897b6e23b1bcefb9c89798a524268e4022ba8fa63b994db01f4",
    "modified": false,
    "scannedFrom": "Desktop/private/owntra/prisma/migrations/20260418000000_rls_policies/migration.sql"
  },
  "provenance": [
    {
      "file": "supabaseRlsAdminPolicies.sql",
      "path": "Desktop/private/owntra/prisma/migrations/20260418000000_rls_policies/migration.sql",
      "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
