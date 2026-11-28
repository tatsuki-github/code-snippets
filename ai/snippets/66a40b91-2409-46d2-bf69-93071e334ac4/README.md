# Amazon DynamoDB のリポジトリ（Python・boto3 公式 SDK 版・resource の Table：作成のみの put・バージョンでの楽観ロック・query のページングトークン・transact_write_items・batch_writer）

ID: 66a40b91-2409-46d2-bf69-93071e334ac4
Revision: 2
Fingerprint: e11d31049746ca2a2cf7c99b978e0d2fc46b0976e47afbbc18cd5d1781cc55ac

## 用途
boto3.resource('dynamodb').Table を受け取り、get、attribute_not_exists による作成、バージョン属性での楽観ロック更新と削除、LastEvaluatedKey を base64url のトークンにした query のページング、transact_write_items、batch_writer での一括書き込みを行う。
- AWS の DynamoDB を Python から公式 SDK で使う案件の実装で。
- boto3.resource('dynamodb').Table を受け取り、get、attribute_not_exists による作成、バージョン属性での楽観ロック更新と削除、LastEvaluatedKey を base64url のトークンにした query のページング、transact_write_items、batch_writer での一括書き込みを行う。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- base64: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- json: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- os: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- decimal: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- boto3: >=1.35.0 (runtime) pip install boto3。pip install boto3。公式 SDK（resource・TypeSerializer・batch_writer）。
- boto3.dynamodb.types: >=1.35.0 (runtime) pip install boto3。pip install boto3。公式 SDK（resource・TypeSerializer・batch_writer）。
- botocore.config: >=1.35.0 (runtime) pip install botocore。boto3 に同梱（Config・ClientError）。
- botocore.exceptions: >=1.35.0 (runtime) pip install botocore。boto3 に同梱（Config・ClientError）。
- Python 3.10 以上。pip install boto3 botocore。
- 認証はアクセスキーを書かず、既定の資格情報チェーン（Lambda / ECS の IAM ロール、ローカルは AWS SSO などのプロファイル）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- aws_dynamo_repository.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル aws_dynamo_repository.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_aws_dynamo_repository.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 数値は Decimal で返り、float は書けない（Decimal で渡す）。batch_writer は UnprocessedItems を待たずに再送し続けるため、容量不足が続く場合はオンデマンドや容量の見直しが必要。ページトークンは署名していないため、同じパーティションのものかだけを確かめている。
- 同梱テスト（Table の meta.client に botocore の Stubber）で ConditionalCheckFailedException（modeled の Item 付き）・TransactionCanceledException の変換、ページトークンの往復、batch_writer の 25 件分割と UnprocessedItems の再送を確認。boto3 1.44.13 で実行。実際の AWS への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_aws_dynamo_repository.py）を実行する（pip install boto3 botocore pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（9 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/aws/aws_dynamo_repository.py",
    "commit": null,
    "sha256": "de31dd970cdf4e2065da1eed7977a4360eccf5d0136e1cd5ee61b1a8512f9b22",
    "modified": false
  },
  "provenance": [
    {
      "file": "aws_dynamo_repository.py",
      "path": "scripts/catalog/cloud-library/aws/aws_dynamo_repository.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
