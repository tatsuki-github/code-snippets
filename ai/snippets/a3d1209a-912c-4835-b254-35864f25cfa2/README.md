# Azure Blob Storage の操作（Python・公式 SDK・マネージド ID：上書き禁止のアップロード・404 は None・接頭辞の一覧とページング・ユーザー委任 SAS）

ID: a3d1209a-912c-4835-b254-35864f25cfa2
Revision: 2
Fingerprint: a29a8e5d61eaf94ac215c3bab2648e361dded63d1ef9ee3f5d61745401657dfa

## 用途
azure-storage-blob の BlobServiceClient を資格情報で使い、Content-Type 付きで上書きしないアップロード、ダウンロード（404 は None）、exists、冪等な削除、接頭辞と継続トークンでの一覧、アカウントキーなしのユーザー委任 SAS（委任キーの使い回し・時計ずれ対策・有効期限の上限）を提供する。
- Azure の Blob Storage を Python から公式 SDK で使う案件の実装で。
- azure-storage-blob の BlobServiceClient を資格情報で使い、Content-Type 付きで上書きしないアップロード、ダウンロード（404 は None）、exists、冪等な削除、接頭辞と継続トークンでの一覧、アカウントキーなしのユーザー委任 SAS（委任キーの使い回し・時計ずれ対策・有効期限の上限）を提供する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- threading: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- azure.core.credentials: >=1.31.0 (runtime) pip install azure-core。pip install azure-core（各 Azure SDK の依存として入る）。例外・MatchConditions・資格情報の型。
- azure.core.exceptions: >=1.31.0 (runtime) pip install azure-core。pip install azure-core（各 Azure SDK の依存として入る）。例外・MatchConditions・資格情報の型。
- azure.storage.blob: >=12.19.0 (runtime) pip install azure-storage-blob。pip install azure-storage-blob。公式 SDK。12.31 で検証。
- Python 3.10 以上。pip install azure-storage-blob azure-core。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azure_blob_storage.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azure_blob_storage.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_azure_blob_storage.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 読み書きと委任キーの取得には「ストレージ BLOB データ共同作成者」（読み取りだけなら閲覧者または BLOB 委任者）が必要。ユーザー委任 SAS と委任キーは最長 7 日。SAS URL 自体が鍵なのでログに出さない。download は全体をメモリに読むので大きいものは chunks() で読む。接続文字列だけで動く SDK なしの TypeScript 版は pc-library にある。
- 同梱テスト（偽のサービス・コンテナー・BLOB と本物の ItemPaged）で上書き禁止・404・接頭辞の一覧と継続トークンを確認し、SAS は本物の generate_blob_sas でオフライン生成して sp・st（5 分前）・se・rscd と委任キーの使い回し・取り直しを確認。実際の Azure への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_azure_blob_storage.py）を実行する（pip install azure-storage-blob azure-core pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（6 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azure_blob_storage.py",
    "commit": null,
    "sha256": "9cb9f002c6aff0df5279b1bfe73d45721f0f4efec7ac657360e45de8d9023838",
    "modified": false
  },
  "provenance": [
    {
      "file": "azure_blob_storage.py",
      "path": "scripts/catalog/cloud-library/azure/azure_blob_storage.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
