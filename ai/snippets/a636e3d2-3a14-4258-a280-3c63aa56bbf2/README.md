# Amazon SQS の送受信（Python・boto3 公式 SDK 版・IAM ロール：バッチ送信と再送・FIFO・ロングポーリングの受信ループ・可視性の延長スレッド・停止フラグ）

ID: a636e3d2-3a14-4258-a280-3c63aa56bbf2
Revision: 2
Fingerprint: 2db79c8047c136aba905b9950ae330f47892577d322504df62e0ac8c3254d8e0

## 用途
send_message_batch を 10 件・合計サイズの上限で分割して送り、サーバー側の失敗だけを再送する。受信はロングポーリングのループで、処理中は別スレッドで可視性タイムアウトを延ばし、成功分を delete_message_batch で消し、threading.Event で止める。
- AWS の SQS を Python から公式 SDK で使う案件の実装で。
- send_message_batch を 10 件・合計サイズの上限で分割して送り、サーバー側の失敗だけを再送する。受信はロングポーリングのループで、処理中は別スレッドで可視性タイムアウトを延ばし、成功分を delete_message_batch で消し、threading.Event で止める。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- logging: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- os: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- threading: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- time: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- boto3: >=1.35.0 (runtime) pip install boto3。pip install boto3。公式 SDK。receive_message の MessageSystemAttributeNames を使う。
- botocore.config: >=1.35.0 (runtime) pip install botocore。boto3 に同梱（Config）。
- Python 3.10 以上。pip install boto3 botocore。
- 認証はアクセスキーを書かず、既定の資格情報チェーン（Lambda / ECS の IAM ロール、ローカルは AWS SSO などのプロファイル）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- aws_sqs_queue.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル aws_sqs_queue.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_aws_sqs_queue.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 必要な権限は sqs:SendMessage / ReceiveMessage / DeleteMessage / ChangeMessageVisibility。受信中のロングポーリングは中断できないため、停止まで最大 wait_time_seconds かかる。配信は少なくとも 1 回なのでハンドラーは冪等にする。
- 同梱テスト（botocore の Stubber と呼び出しを記録する偽の client）で分割・SenderFault の扱い・FIFO の属性、削除対象、可視性の延長、FIFO のグループ単位の飛ばし、停止を確認。boto3 1.44.13 で実行。実際の AWS への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_aws_sqs_queue.py）を実行する（pip install boto3 botocore pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（6 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/aws/aws_sqs_queue.py",
    "commit": null,
    "sha256": "c7fcefd6015e6986a7834469d42b9b1e718cb78593c4e6afc8f8135d3df61676",
    "modified": false
  },
  "provenance": [
    {
      "file": "aws_sqs_queue.py",
      "path": "scripts/catalog/cloud-library/aws/aws_sqs_queue.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
