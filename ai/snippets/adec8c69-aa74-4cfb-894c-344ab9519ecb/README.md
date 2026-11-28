# AWS Secrets Manager の TTL つきキャッシュ（Python・boto3 公式 SDK 版・スレッドセーフ：同時取得の重複排除・JSON の秘密の取り出し・ResourceNotFound のエラー）

ID: adec8c69-aa74-4cfb-894c-344ab9519ecb
Revision: 2
Fingerprint: fa18263807de23b7f646f56d15bbf7ab0b5afc14279a8ec98d0c657c6100bad8

## 用途
get_secret_value の結果を TTL だけ保持するスレッドセーフなキャッシュ。秘密ごとのロックで同時取得を 1 回にまとめ、JSON の秘密から項目を取り出し、見つからない秘密は SecretNotFoundError にする。
- AWS の Secrets Manager を Python から公式 SDK で使う案件の実装で。
- get_secret_value の結果を TTL だけ保持するスレッドセーフなキャッシュ。秘密ごとのロックで同時取得を 1 回にまとめ、JSON の秘密から項目を取り出し、見つからない秘密は SecretNotFoundError にする。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- json: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- logging: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- os: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- threading: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- time: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- boto3: >=1.35.0 (runtime) pip install boto3。pip install boto3。公式 SDK。
- botocore.config: >=1.35.0 (runtime) pip install botocore。boto3 に同梱（Config・ClientError）。
- botocore.exceptions: >=1.35.0 (runtime) pip install botocore。boto3 に同梱（Config・ClientError）。
- Python 3.10 以上。pip install boto3 botocore。
- 認証はアクセスキーを書かず、既定の資格情報チェーン（Lambda / ECS の IAM ロール、ローカルは AWS SSO などのプロファイル）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- aws_secrets_manager.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル aws_secrets_manager.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_aws_secrets_manager.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 必要な権限は secretsmanager:GetSecretValue（カスタマー管理の KMS キーなら kms:Decrypt も）。ローテーション後も TTL の間は古い値が返るので、認証エラー時に invalidate() する。値はログや例外メッセージに出さない。
- 同梱テスト（botocore の Stubber と遅い偽の client）で TTL・invalidate・VersionStage 別の保持・8 スレッド同時取得で 1 回の呼び出し・ResourceNotFoundException の変換・stale_if_error を確認。boto3 1.44.13 で実行。実際の AWS への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_aws_secrets_manager.py）を実行する（pip install boto3 botocore pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（7 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/aws/aws_secrets_manager.py",
    "commit": null,
    "sha256": "854ada602e4ae9be201db89e8a024529446b6fc62c6ca60b3310ec4ba506f5a5",
    "modified": false
  },
  "provenance": [
    {
      "file": "aws_secrets_manager.py",
      "path": "scripts/catalog/cloud-library/aws/aws_secrets_manager.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
