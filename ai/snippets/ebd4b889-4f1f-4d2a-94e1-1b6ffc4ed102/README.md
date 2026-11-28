# Amazon DynamoDB のリポジトリ（AWS SDK v3 公式 SDK 版・lib-dynamodb：作成のみの put・バージョンでの楽観ロック・query のページングトークン・TransactWrite・BatchWrite の再送）

ID: ebd4b889-4f1f-4d2a-94e1-1b6ffc4ed102
Revision: 1
Fingerprint: 68ed5284390df8539d43022095ad2cc8dcd4e5cb863a1d0e1f0901cbfae75be5

## 用途
DynamoDBDocumentClient を受け取り、get、attribute_not_exists による作成、バージョン属性での楽観ロック更新、query の LastEvaluatedKey を base64url のトークンにしたページング、TransactWrite、25 件ずつの BatchWrite（UnprocessedItems の再送）を行う。
- AWS の DynamoDB を TypeScript から公式 SDK で使う案件の実装で。
- DynamoDBDocumentClient を受け取り、get、attribute_not_exists による作成、バージョン属性での楽観ロック更新、query の LastEvaluatedKey を base64url のトークンにしたページング、TransactWrite、25 件ずつの BatchWrite（UnprocessedItems の再送）を行う。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @aws-sdk/client-dynamodb: ^3.1179.0 (runtime) 公式 SDK。DynamoDBClient と例外クラス。
- @aws-sdk/lib-dynamodb: ^3.1179.0 (runtime) DynamoDBDocumentClient（JavaScript の型のまま読み書き）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @aws-sdk/client-dynamodb @aws-sdk/lib-dynamodb。
- 認証はアクセスキーを書かず、既定の資格情報チェーン（Lambda / ECS の IAM ロール、ローカルは AWS SSO などのプロファイル）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- awsDynamoRepository.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル awsDynamoRepository.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（awsDynamoRepository.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
5. 開発環境のクラウドで、ロールの割り当てと実際の読み書きを確認する。

## 使用例
- example.ts

## 調整できる箇所
- リソース名・エンドポイント・リージョンを環境変数や設定から渡す。
- ログ出力・エラーの型を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（キー・接続文字列・パスワード）をコードに書かず、キーなしの認証を使う。
- 条件付き書き込み（ETag・バージョン・上書き禁止）や、存在しないときの扱い（404 を値なしにする）を弱めない。
- SDK の既定の再試行と、ここで足した再試行を二重にしない。

## 制約
- 必要な権限は dynamodb:GetItem / PutItem / UpdateItem / DeleteItem / Query / BatchWriteItem（トランザクションは対象テーブルの各権限）。ページトークンは署名していないため、同じパーティションのものかだけを確かめている。BatchWrite は条件を付けられず上書きになる。
- 同梱テスト（send を差し替えた DynamoDBDocumentClient の疑似テーブル）で ConditionalCheckFailedException・TransactionCanceledException の変換、ページトークンの往復と別パーティションの拒否、25 件分割と UnprocessedItems の再送を確認。実際の AWS への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（awsDynamoRepository.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/aws/awsDynamoRepository.ts",
    "commit": null,
    "sha256": "26a27053fd8b843205b58afc7eb5010ae21b2bd6ff4fc95da9ea05eb9bc343b9",
    "modified": false
  },
  "provenance": [
    {
      "file": "awsDynamoRepository.ts",
      "path": "scripts/catalog/cloud-library/aws/awsDynamoRepository.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
