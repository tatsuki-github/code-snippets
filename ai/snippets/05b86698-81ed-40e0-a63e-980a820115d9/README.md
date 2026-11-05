# publishGuardTrigger

ID: 05b86698-81ed-40e0-a63e-980a820115d9
Revision: 1
Fingerprint: e34770c4a5280161f3cc0817c5fa4ed47e9a8920c4e6f0a8f6558b2d745a58e9

## 用途
検証済みの公開バージョンだけを有効化できるようにするガード用トリガー。
- 公開フローで未検証バージョンの有効化を DB で防ぎたいとき。

## 適さない場面
- アプリ固有のスキーマ・環境をそのまま流用すること

## 環境と依存
Runtime: universal; SSR: compatible

- 対象の DB（PostgreSQL / Supabase）で実行できること。

## 配置する実装
- publishGuardTrigger.sql

## 導入手順
1. 対象環境と既存スキーマ／構成を確認する。
2. publishGuardTrigger.sql を配置し、名前・パスを調整する。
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
    "path": "Desktop/INBOX/supabase/migrations/202610060007_publish_guard.sql",
    "commit": "ff75d8c1e077a39de0a66300334d519d723d1198",
    "sha256": "7e801d1cee6f9dcd550b9b38952294b0685549f6ebf6cc5dc7634b18028b84b6",
    "modified": false,
    "scannedFrom": "Desktop/INBOX/supabase/migrations/202610060007_publish_guard.sql"
  },
  "provenance": [
    {
      "file": "publishGuardTrigger.sql",
      "path": "Desktop/INBOX/supabase/migrations/202610060007_publish_guard.sql",
      "commit": "ff75d8c1e077a39de0a66300334d519d723d1198",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
