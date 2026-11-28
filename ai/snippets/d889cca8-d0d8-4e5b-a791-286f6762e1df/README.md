# AWS Lambda のハンドラーの雛形（Python：HTTP API v2 の JSON 検証とエラー応答・S3 イベントのキーのデコード・EventBridge のスケジュール・SQS の batchItemFailures）

ID: d889cca8-d0d8-4e5b-a791-286f6762e1df
Revision: 2
Fingerprint: 6bc3a974b7896d4b51896b4ccd527fae406a8e8193f00bd8712894be13d359b7

## 用途
API Gateway HTTP API（ペイロード v2）・S3 イベント通知・EventBridge のスケジュール・SQS の各トリガー向けに、入力の検証、エラー応答、キーの URL デコード、部分失敗の報告までを備えたハンドラーを作るデコレーター群（標準ライブラリのみ）。
- AWS の Lambda を Python から公式 SDK で使う案件の実装で。
- API Gateway HTTP API（ペイロード v2）・S3 イベント通知・EventBridge のスケジュール・SQS の各トリガー向けに、入力の検証、エラー応答、キーの URL デコード、部分失敗の報告までを備えたハンドラーを作るデコレーター群（標準ライブラリのみ）。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- base64: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- functools: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- json: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- logging: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- urllib.parse: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- Python 3.10 以上。
- 認証はアクセスキーを書かず、既定の資格情報チェーン（Lambda / ECS の IAM ロール、ローカルは AWS SSO などのプロファイル）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- aws_lambda_handlers.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル aws_lambda_handlers.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_aws_lambda_handlers.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
5. 開発環境のクラウドで、ロールの割り当てと実際の読み書きを確認する。

## 使用例
- example.py

## 調整できる箇所
- リソース名・エンドポイント・リージョンを環境変数や設定から渡す。
- ログ出力・エラーの型を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（キー・接続文字列・パスワード）をコードに書かず、キーなしの認証を使う。
- 条件付き書き込み（ETag・バージョン・上書き禁止）や、存在しないときの扱い（404 を値なしにする）を弱めない。
- SDK の既定の再試行と、ここで足した再試行を二重にしない。

## 制約
- SQS の部分失敗はイベントソースマッピングで ReportBatchItemFailures を有効にしないと無視される。S3 ハンドラーは 1 件でも失敗すると全体を投げるため、成功済みの分も再実行される（冪等にする）。
- 同梱テスト（手で組んだイベントと Context）で 415 / 400 / 413 / 500 の応答と例外内容の非公開、base64 本文、S3 キーのデコード、スケジュールの情報、SQS の標準・FIFO の batchItemFailures を確認。実際の Lambda での実行は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_aws_lambda_handlers.py）を実行する（pip install  pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（11 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/aws/aws_lambda_handlers.py",
    "commit": null,
    "sha256": "de31f6669854a51e031f884907abc704907fb8540d5e4901de04196e97b93377",
    "modified": false
  },
  "provenance": [
    {
      "file": "aws_lambda_handlers.py",
      "path": "scripts/catalog/cloud-library/aws/aws_lambda_handlers.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
