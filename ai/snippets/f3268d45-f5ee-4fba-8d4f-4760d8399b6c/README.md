# PostgreSQL の部分一致検索を速くする（pg_trgm と検索用の列・GIN 索引）

ID: f3268d45-f5ee-4fba-8d4f-4760d8399b6c
Revision: 2
Fingerprint: f41f48dc3caad7a0890fa603fb85a05051fa6848933e94ba3bcbfd4586a00e88

## 用途
pg_trgm と検索用列で ILIKE 部分一致を DB 側で高速化する。
- PostgreSQL で部分一致検索のインデックスを追加するとき。

## 適さない場面
- アプリ固有のスキーマ・環境をそのまま流用すること

## 環境と依存
Runtime: universal; SSR: compatible

- 対象の DB（PostgreSQL / Supabase）で実行できること。

## 配置する実装
- pgTrgmSearchDocument.sql

## 導入手順
1. 対象環境と既存スキーマ／構成を確認する。
2. pgTrgmSearchDocument.sql を配置し、名前・パスを調整する。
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
    "path": "Desktop/private/owntra/prisma/migrations/20260419000000_page_search_document/migration.sql",
    "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
    "sha256": "204012754031894c7cf7af6f34b770cf112bb1de2b4ed8ed2811a7643356bc48",
    "modified": false,
    "scannedFrom": "Desktop/private/owntra/prisma/migrations/20260419000000_page_search_document/migration.sql"
  },
  "provenance": [
    {
      "file": "pgTrgmSearchDocument.sql",
      "path": "Desktop/private/owntra/prisma/migrations/20260419000000_page_search_document/migration.sql",
      "commit": "6aa268b4db115baf78a4b374419084c46e5c7cb6",
      "note": "手動選定して抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
