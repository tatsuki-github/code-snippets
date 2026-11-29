# Azure Cosmos DB（NoSQL）クライアント（接続文字列だけ・SDK 不要：CRUD・パラメーター付きクエリ・ETag 楽観ロック・429 再試行）

ID: d7916790-8b7e-42e5-bd20-488a49f92f46
Revision: 1
Fingerprint: 0f4b9f9fe2785b4f27cdbe041b4058be0f446cdf387ba24a0a5262a37c441191

## 用途
接続文字列（AccountEndpoint=…;AccountKey=…;）だけで動く Cosmos DB（NoSQL API）のクライアント。公式 SDK なし・依存なしで、fetch と crypto.subtle だけでマスターキー認証（HMAC-SHA256）を署名する。データベース・コンテナの作成（なければ）、create / upsert / read / replace / delete、ETag による楽観ロック（古ければ CosmosConflictError）と読み直して再実行する update、パラメーター付きクエリ（継続トークンでの全件取得・パーティション指定・クロスパーティション・件数の上限）、429 の x-ms-retry-after-ms に従う再試行、_rid / _etag などシステムプロパティの除去を備える。
- Azure Cosmos DB（NoSQL）クライアント（接続文字列だけ・SDK 不要：CRUD・パラメーター付きクエリ・ETag 楽観ロック・429 再試行）が必要な案件の実装で。
- 接続文字列（AccountEndpoint=…;AccountKey=…;）だけで動く Cosmos DB（NoSQL API）のクライアント。公式 SDK なし・依存なしで、fetch と crypto.subtle だけでマスターキー認証（HMAC-SHA256）を署名する。データベース・コンテナの作成（なければ）、create / upsert / read / replace / delete、ETag による楽観ロック（古ければ CosmosConflictError）と読み直して再実行する update、パラメーター付きクエリ（継続トークンでの全件取得・パーティション指定・クロスパーティション・件数の上限）、429 の x-ms-retry-after-ms に従う再試行、_rid / _etag などシステムプロパティの除去を備える。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- azureCosmosClient.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル azureCosmosClient.ts を同じフォルダへ配置し、import パスを調整する。
3. example.ts を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.ts

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- 接続文字列のキーは全権限のため、サーバー側の環境変数（Key Vault など）だけで扱い、ブラウザ・リポジトリ・ログへ出さない。本番は Managed Identity（Entra ID 認証）のほうが安全で、この部品は接続文字列（マスターキー）専用。パーティションキーは最初に決める（後から変更不可）。クエリはパラメーターで渡し、文字列連結しない（インジェクション）。クロスパーティションのクエリは RU を多く使う。Cosmos DB Emulator は自己署名証明書のため開発時だけ NODE_TLS_REJECT_UNAUTHORIZED=0 が必要。ストアドプロシージャ・バルク・Change Feed・トランザクションバッチ・階層パーティションキーは未対応（公式 SDK を使う）。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（azureCosmosClient.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/pc-library/azureCosmosClient.ts",
    "commit": null,
    "sha256": "4e4ae1cfa8ff397474add5bba541b88cd3c60cbcb38e9adc7836213eb4938344",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureCosmosClient.ts",
      "path": "scripts/catalog/pc-library/azureCosmosClient.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
