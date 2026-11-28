# AWS Lambda のハンドラーの雛形（Node.js・@types/aws-lambda：HTTP API v2 の JSON 検証とエラー応答・S3 イベントのキーのデコード・EventBridge のスケジュール・SQS の batchItemFailures）

ID: 0c2e21fe-e8fa-456e-8677-6a1751da195c
Revision: 2
Fingerprint: 16b34e78978cc5083f59bd2caac493331c18070312d0863aa51c304f162d70a3

## 用途
API Gateway HTTP API（ペイロード v2）・S3 イベント通知・EventBridge のスケジュール・SQS の各トリガー向けに、入力の検証、エラー応答、キーの URL デコード、部分失敗の報告までを備えたハンドラーを作る関数群。
- AWS の Lambda を TypeScript から公式 SDK で使う案件の実装で。
- API Gateway HTTP API（ペイロード v2）・S3 イベント通知・EventBridge のスケジュール・SQS の各トリガー向けに、入力の検証、エラー応答、キーの URL デコード、部分失敗の報告までを備えたハンドラーを作る関数群。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- aws-lambda: 対応バージョン未確認 (runtime) 型定義は @types/aws-lambda（npm install -D @types/aws-lambda）。型定義のみ（import type）。実行時の依存はない。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @types/aws-lambda。
- 認証はアクセスキーを書かず、既定の資格情報チェーン（Lambda / ECS の IAM ロール、ローカルは AWS SSO などのプロファイル）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- awsLambdaHandlers.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル awsLambdaHandlers.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（awsLambdaHandlers.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- SQS の部分失敗はイベントソースマッピングで ReportBatchItemFailures を有効にしないと無視される。S3 ハンドラーは 1 件でも失敗すると全体を投げるため、非同期呼び出しの再試行で成功済みの分も再実行される（冪等にする）。SDK を使わない部分バッチ処理だけなら biz-library の sqsBatch.ts。
- 同梱テスト（手で組んだイベントと Context）で 415 / 400 / 413 / 500 の応答と例外内容の非公開、base64 本文、S3 キーのデコードと失敗時の throw、スケジュールの情報、SQS の標準・FIFO の batchItemFailures を確認。実際の Lambda での実行は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（awsLambdaHandlers.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/aws/awsLambdaHandlers.ts",
    "commit": null,
    "sha256": "c744944f973a5491683c32fe381759e9a6c33aea20a751ef603f479669942471",
    "modified": false
  },
  "provenance": [
    {
      "file": "awsLambdaHandlers.ts",
      "path": "scripts/catalog/cloud-library/aws/awsLambdaHandlers.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
