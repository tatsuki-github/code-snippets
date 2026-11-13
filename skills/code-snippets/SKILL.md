---
name: code-snippets
description: 実装したい機能に再利用できる部品（認証・CSV・Webhook署名・帳票・Databricks 等）がカタログにあるか探し、導入条件を確認して実装とテストを取得するときに使う。「部品がある？」「既存の実装を流用したい」「テスト付きで入れたい」という依頼で使う。
---

# code-snippets カタログの使い方

`code-snippets` MCPサーバーは読み取り専用の部品カタログです。自前で書く前に、次の順で確認します。

1. `search_snippets` で依頼文をそのまま検索する。`readiness: "ready"`、`language`、`runtime`、`verifiedOnly`、`hasTests` で絞れる。`match.confidence` が `low` の結果は該当なしの可能性が高いので、用途が合わなければ採用しない。
2. 候補を決めたら `get_integration_bundle`（最大10件）で依存・実行環境・配置の衝突・検証項目を確認する。利用先の `package.json` の内容を `target.packages` と `target.packageVersions` に渡す。
3. bundle の `manifest` の `fingerprint` を指定して `get_snippet_files` で実装・使用例・テストを取得し、利用先の規約（`target.conventions`）に合わせて配置する。
4. 利用先でテストを実行して確認する。同梱テストは実装と同じ階層に置く。

複数の部品を組み合わせる案件は `search_recipes` → `get_recipe` で構成例（部品の組み合わせ・配置・調整点）を先に見る。プロンプト `implement_with_snippets` には部品選びから動作確認までの手順がある。

該当する部品がなければ、無理に当てはめず利用先で実装する。
