# Google Cloud Storage の操作（Python 公式 SDK・ADC：if_generation_match=0・list_blobs のページング・V4 署名付き URL を Cloud Run で鍵なしで作る）

ID: 7d00c317-0a7c-413a-8907-ab96d436231c
Revision: 2
Fingerprint: 24bef224b2a36c9f011893aa3c372d173f46d53d6fb78879a95c475c614c5f7e

## 用途
google-cloud-storage でアップロード（if_generation_match=0 で上書き禁止）・bytes へのダウンロード（NotFound → None）・exists・page_size と page_token の一覧・冪等な削除・V4 署名付き URL を提供する。Cloud Run では ADC のサービスアカウントのメールとアクセストークンを渡して IAM に署名させる。
- Google Cloud の Cloud Storage を Python から公式 SDK で使う案件の実装で。
- google-cloud-storage でアップロード（if_generation_match=0 で上書き禁止）・bytes へのダウンロード（NotFound → None）・exists・page_size と page_token の一覧・冪等な削除・V4 署名付き URL を提供する。Cloud Run では ADC のサービスアカウントのメールとアクセストークンを渡して IAM に署名させる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- urllib.parse: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- google.api_core: >=2.44.0 (runtime) pip install google-api-core。google-cloud-storage の依存。NotFound / PreconditionFailed の例外に使う。
- google.cloud.storage: >=3.17.2 (runtime) pip install google-cloud-storage。pip install google-cloud-storage。公式 SDK。
- google.auth: >=2.63.1 (runtime) pip install google-auth。google-cloud-storage の依存。ADC の資格情報の取得に使う（requests も必要）。
- google.auth.transport.requests: >=2.63.1 (runtime) pip install google-auth。google-cloud-storage の依存。ADC の資格情報の取得に使う（requests も必要）。
- Python 3.10 以上。pip install google-cloud-storage google-api-core google-auth。
- 認証は鍵ファイルを使わず、ADC（Cloud Run / Functions にアタッチしたサービスアカウント、ローカルは gcloud auth application-default login）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- gcp_cloud_storage.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル gcp_cloud_storage.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_gcp_cloud_storage.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 署名付き URL を鍵なしで作るには、実行サービスアカウントに自分自身への「サービス アカウント トークン作成者」（roles/iam.serviceAccountTokenCreator）が要る。ローカルのユーザー資格情報では署名できないので、サービスアカウントへの成り代わりを使う。V4 の有効期限は最長 7 日。
- 同梱テスト（偽の Bucket / Blob / Client と unittest.mock）で PreconditionFailed・NotFound の扱い、page_token のページング、generate_signed_url の version="v4"・service_account_email・access_token の受け渡し、ADC からのメールとトークンの取得を確認。実際の GCP への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_gcp_cloud_storage.py）を実行する（pip install google-cloud-storage google-api-core google-auth pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（6 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/gcp/gcp_cloud_storage.py",
    "commit": null,
    "sha256": "97a41d524849b63b2983bf21a53ec726db991d0af9c51544917df78a52bc2a01",
    "modified": false
  },
  "provenance": [
    {
      "file": "gcp_cloud_storage.py",
      "path": "scripts/catalog/cloud-library/gcp/gcp_cloud_storage.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
