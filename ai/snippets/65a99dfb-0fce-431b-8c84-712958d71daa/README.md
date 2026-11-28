# Amazon SQS の送受信（AWS SDK v3 公式 SDK 版・IAM ロール：10 件・サイズ上限でのバッチ送信と再送・FIFO・ロングポーリングの受信ループ・可視性の延長・AbortSignal で停止）

ID: 65a99dfb-0fce-431b-8c84-712958d71daa
Revision: 1
Fingerprint: 79a4df324e5dba363c5f62ab9cf2270e6fa8ee24b06ac2a2385fc4d789e6cd95

## 用途
SendMessageBatch を 10 件・合計サイズの上限で分割して送り、サーバー側の失敗だけを再送する。受信はロングポーリングのループで、処理中は ChangeMessageVisibility で延長し、成功分を DeleteMessageBatch で消し、AbortSignal で止める。
- AWS の SQS を TypeScript から公式 SDK で使う案件の実装で。
- SendMessageBatch を 10 件・合計サイズの上限で分割して送り、サーバー側の失敗だけを再送する。受信はロングポーリングのループで、処理中は ChangeMessageVisibility で延長し、成功分を DeleteMessageBatch で消し、AbortSignal で止める。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @aws-sdk/client-sqs: ^3.1179.0 (runtime) 公式 SDK（AWS SDK for JavaScript v3）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @aws-sdk/client-sqs。
- 認証はアクセスキーを書かず、既定の資格情報チェーン（Lambda / ECS の IAM ロール、ローカルは AWS SSO などのプロファイル）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- awsSqsQueue.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル awsSqsQueue.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（awsSqsQueue.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 必要な権限は sqs:SendMessage / ReceiveMessage / DeleteMessage / ChangeMessageVisibility。配信は少なくとも 1 回なのでハンドラーは冪等にする。サイズ上限の既定は 256 KiB で、キューの MaximumMessageSize を上げている場合は maxBatchBytes で広げる。Lambda のイベントソースで受ける場合は awsLambdaHandlers や biz-library の sqsBatch.ts を使う。
- 同梱テスト（send を差し替えた SQSClient）で分割・SenderFault とサーバー側失敗の扱い・FIFO の属性、受信ループの削除対象・可視性の延長・FIFO のグループ単位の飛ばし・abort での停止を確認。実際の AWS への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（awsSqsQueue.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/aws/awsSqsQueue.ts",
    "commit": null,
    "sha256": "e354072ef6a0f713751d38b32e575589e990d9a86e869d6d8208579ef54d683a",
    "modified": false
  },
  "provenance": [
    {
      "file": "awsSqsQueue.ts",
      "path": "scripts/catalog/cloud-library/aws/awsSqsQueue.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
