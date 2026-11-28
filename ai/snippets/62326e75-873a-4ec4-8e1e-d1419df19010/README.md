# Azure Cosmos DB のリポジトリ（Python・公式 SDK・マネージド ID：404 は None・409・ETag 楽観ロック（412）・読み直し更新・patch・継続トークンのページング）

ID: 62326e75-873a-4ec4-8e1e-d1419df19010
Revision: 2
Fingerprint: 04fdce728857258bc6fe1e99f69b9baff3555e15547e3a0439c6dc9b73ca83de

## 用途
azure-cosmos の ContainerProxy を包み、ポイント読み取り（404 は None）、作成（409 は独自例外）、upsert、ETag と MatchConditions.IfNotModified による置き換え（412 は独自例外）、412 のたびに読み直す update、patch_item（filter_predicate 付き）、冪等な delete、パラメーター付きクエリ、by_page と継続トークンによる 1 ページ取得を提供する。
- Azure の Cosmos DB を Python から公式 SDK で使う案件の実装で。
- azure-cosmos の ContainerProxy を包み、ポイント読み取り（404 は None）、作成（409 は独自例外）、upsert、ETag と MatchConditions.IfNotModified による置き換え（412 は独自例外）、412 のたびに読み直す update、patch_item（filter_predicate 付き）、冪等な delete、パラメーター付きクエリ、by_page と継続トークンによる 1 ページ取得を提供する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- copy: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- azure.core: >=1.31.0 (runtime) pip install azure-core。pip install azure-core（各 Azure SDK の依存として入る）。例外・MatchConditions・資格情報の型。
- azure.core.credentials: >=1.31.0 (runtime) pip install azure-core。pip install azure-core（各 Azure SDK の依存として入る）。例外・MatchConditions・資格情報の型。
- azure.cosmos: >=4.7.0 (runtime) pip install azure-cosmos。pip install azure-cosmos。公式 SDK。4.17 で検証。
- azure.cosmos.exceptions: >=4.7.0 (runtime) pip install azure-cosmos。pip install azure-cosmos。公式 SDK。4.17 で検証。
- Python 3.10 以上。pip install azure-cosmos azure-core。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azure_cosmos_repository.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azure_cosmos_repository.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_azure_cosmos_repository.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- データプレーン RBAC の「Cosmos DB 組み込みデータ共同作成者」をマネージド ID に割り当てる（キー認証は使わない）。429 は SDK が再試行するので重ねない。patch は 1 回 10 操作まで、update の mutate は再実行されるので副作用を入れない。パーティションをまたぐ ORDER BY などは継続トークンの扱いに制限がある。接続文字列だけで動く SDK なしの TypeScript 版は pc-library の azureCosmosClient.ts。
- 同梱テスト（偽の ContainerProxy と本物の azure.core.paging.ItemPaged）で 404→None・409・412・競合時の読み直し・filter_predicate の 412・冪等な削除・パラメーターの組み立て・継続トークンのページングを確認。実際の Azure への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_azure_cosmos_repository.py）を実行する（pip install azure-cosmos azure-core pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（10 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azure_cosmos_repository.py",
    "commit": null,
    "sha256": "3a6f503707e193a6f9c65da969247b72c87b1ab396449bcd98b1b2a0f6fa632f",
    "modified": false
  },
  "provenance": [
    {
      "file": "azure_cosmos_repository.py",
      "path": "scripts/catalog/cloud-library/azure/azure_cosmos_repository.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
