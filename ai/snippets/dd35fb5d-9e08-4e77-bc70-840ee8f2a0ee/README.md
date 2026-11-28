# Amazon S3 のオブジェクト操作（Python・boto3 公式 SDK 版・IAM ロール：上書き禁止の put・get・head の 404・list_objects_v2 のページネーター・署名付き GET / PUT）

ID: dd35fb5d-9e08-4e77-bc70-840ee8f2a0ee
Revision: 2
Fingerprint: aaf1f943e4372e828d4a28f11889e3e15ad6adcf7b27461da8a9a48d0176830a

## 用途
boto3 の S3 クライアントを受け取り、IfNoneMatch による作成のみのアップロード、bytes での取得、head での存在確認、get_paginator('list_objects_v2') による一覧、削除、generate_presigned_url による署名付き GET / PUT URL の発行を行う。
- AWS の S3 を Python から公式 SDK で使う案件の実装で。
- boto3 の S3 クライアントを受け取り、IfNoneMatch による作成のみのアップロード、bytes での取得、head での存在確認、get_paginator('list_objects_v2') による一覧、削除、generate_presigned_url による署名付き GET / PUT URL の発行を行う。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- os: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- urllib.parse: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- boto3: >=1.35.0 (runtime) pip install boto3。pip install boto3。公式 SDK。
- botocore.config: >=1.35.0 (runtime) pip install botocore。boto3 に同梱（Config・ClientError）。put_object の IfNoneMatch に対応した版が必要。
- botocore.exceptions: >=1.35.0 (runtime) pip install botocore。boto3 に同梱（Config・ClientError）。put_object の IfNoneMatch に対応した版が必要。
- Python 3.10 以上。pip install boto3 botocore。
- 認証はアクセスキーを書かず、既定の資格情報チェーン（Lambda / ECS の IAM ロール、ローカルは AWS SSO などのプロファイル）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- aws_s3_storage.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル aws_s3_storage.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_aws_s3_storage.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 必要な権限は s3:PutObject / GetObject / ListBucket / DeleteObject。signature_version='s3v4' を指定しないと署名付き URL が旧方式で作られることがあるため create_s3_client で明示している。有効期限は最大 7 日だが、IAM ロールの一時資格情報ではセッションの失効時刻で先に切れる。
- 同梱テスト（botocore の Stubber）で IfNoneMatch と 412、NoSuchKey / 404、ContinuationToken のページングを確認し、署名付き URL は本物の generate_presigned_url でオフライン生成して確認。boto3 1.44.13 で実行。実際の AWS への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_aws_s3_storage.py）を実行する（pip install boto3 botocore pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（9 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/aws/aws_s3_storage.py",
    "commit": null,
    "sha256": "4e74806766b944c3c6444efff03114d9e4d29b7e4d871bb528017c711dcfe9dd",
    "modified": false
  },
  "provenance": [
    {
      "file": "aws_s3_storage.py",
      "path": "scripts/catalog/cloud-library/aws/aws_s3_storage.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
