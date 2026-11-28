# Azure の資格情報の選択と使い回し（Python・公式 SDK：ローカルは DefaultAzureCredential・Azure 上はマネージド ID・ChainedTokenCredential・トークン取得）

ID: 5abe13b2-9168-40a5-9a62-1e08ed6403ed
Revision: 2
Fingerprint: 3243508fac954db7ecfff2f4f295ab336f4f98dca5c694f7c87966ff45640d62

## 用途
環境変数から、ローカルは開発者の DefaultAzureCredential、App Service / Functions / Container Apps はマネージド ID（AZURE_CLIENT_ID があればユーザー割り当て）、AKS はワークロード ID を選び、プロセスで 1 つを使い回す。REST 用のトークン取得と Bearer ヘッダーも作る。
- Azure の Microsoft Entra ID を Python から公式 SDK で使う案件の実装で。
- 環境変数から、ローカルは開発者の DefaultAzureCredential、App Service / Functions / Container Apps はマネージド ID（AZURE_CLIENT_ID があればユーザー割り当て）、AKS はワークロード ID を選び、プロセスで 1 つを使い回す。REST 用のトークン取得と Bearer ヘッダーも作る。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- os: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- threading: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- time: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- azure.core.credentials: >=1.31.0 (runtime) pip install azure-core。pip install azure-core（各 Azure SDK の依存として入る）。例外・MatchConditions・資格情報の型。
- azure.identity: >=1.19.0 (runtime) pip install azure-identity。pip install azure-identity。DefaultAzureCredential / ManagedIdentityCredential。
- Python 3.10 以上。pip install azure-identity azure-core。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azure_credential.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azure_credential.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_azure_credential.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- Azure VM は IMDS の環境変数が出ないので AZURE_CREDENTIAL_KIND=managed_identity を明示する。ローカルの developer モードはマネージド ID と環境変数の秘密（EnvironmentCredential）を除外する。SDK のクライアントには資格情報をそのまま渡し、トークンは自分で保持しない。
- 同梱テスト（環境変数の辞書と unittest.mock）で種類の選択・ユーザー割り当ての client_id・共有と close・get_token_info / get_token のフォールバックを確認。実際の Entra ID からのトークン取得は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_azure_credential.py）を実行する（pip install azure-identity azure-core pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（10 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azure_credential.py",
    "commit": null,
    "sha256": "34092bc415a79d1130536ff51c5d137b35f2321e4790e4a24d17750315bf2ece",
    "modified": false
  },
  "provenance": [
    {
      "file": "azure_credential.py",
      "path": "scripts/catalog/cloud-library/azure/azure_credential.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
