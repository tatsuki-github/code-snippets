# Azure Key Vault のシークレットを TTL つきでキャッシュ（Python・公式 SDK・マネージド ID：スレッドセーフ・見つからない/無効の例外・一時障害時は前回値）

ID: 536b8e06-0852-47fe-8ed1-3af1256bf87d
Revision: 2
Fingerprint: 26906be8cd5071df935f9bea516e9fa8527cace3f068f65fc00154eafcb97845

## 用途
SecretClient の get_secret を TTL（既定 5 分）でキャッシュし、同じ名前の同時取得を 1 回にまとめる。見つからないときは SecretNotFoundError、無効化・期限切れ・有効化前は SecretUnavailableError を送出し、ネットワーク障害・429・5xx のときは期限切れのキャッシュを返す。
- Azure の Key Vault を Python から公式 SDK で使う案件の実装で。
- SecretClient の get_secret を TTL（既定 5 分）でキャッシュし、同じ名前の同時取得を 1 回にまとめる。見つからないときは SecretNotFoundError、無効化・期限切れ・有効化前は SecretUnavailableError を送出し、ネットワーク障害・429・5xx のときは期限切れのキャッシュを返す。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- threading: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- time: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- azure.core.exceptions: >=1.31.0 (runtime) pip install azure-core。pip install azure-core（各 Azure SDK の依存として入る）。例外・MatchConditions・資格情報の型。
- azure.core.credentials: >=1.31.0 (runtime) pip install azure-core。pip install azure-core（各 Azure SDK の依存として入る）。例外・MatchConditions・資格情報の型。
- azure.keyvault.secrets: >=4.7.0 (runtime) pip install azure-keyvault-secrets。pip install azure-keyvault-secrets。公式 SDK。4.12 で検証。
- Python 3.10 以上。pip install azure-keyvault-secrets azure-core。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azure_keyvault_secrets.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azure_keyvault_secrets.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_azure_keyvault_secrets.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- RBAC モードのキー コンテナーで「Key Vault シークレット ユーザー」を割り当てる。値は例外メッセージにもログにも出さない。権限不足（401/403）は前回値で隠さずに送出する。Functions / App Service で起動時に読むだけなら Key Vault 参照のアプリ設定でもよい。
- 同梱テスト（偽の SecretClient・時計の差し替え・8 スレッドの同時呼び出し）で TTL・invalidate・404・無効化（属性と 403）・期限切れ・一時障害時の前回値・同時取得の 1 回化を確認。実際の Azure への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_azure_keyvault_secrets.py）を実行する（pip install azure-keyvault-secrets azure-core pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（6 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azure_keyvault_secrets.py",
    "commit": null,
    "sha256": "adef91436c6cadb6fc5a841ec56e2e4d4155dac578fea7f6f8a4be49edfeabcd",
    "modified": false
  },
  "provenance": [
    {
      "file": "azure_keyvault_secrets.py",
      "path": "scripts/catalog/cloud-library/azure/azure_keyvault_secrets.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
