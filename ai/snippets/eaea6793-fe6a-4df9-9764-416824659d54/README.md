# Secret Manager の値の取得（Python 公式 SDK・ADC：access_secret_version・CRC32C の検証・スレッド安全な TTL キャッシュ・NotFound）

ID: eaea6793-fe6a-4df9-9764-416824659d54
Revision: 2
Fingerprint: 8aeec6200582923e6103cfd94c45f482aa50c758d78e7962f0a757d70e910a75

## 用途
google-cloud-secret-manager の access_secret_version で秘密の値を取り出し、data_crc32c が設定されていれば google_crc32c（なければ標準ライブラリだけの実装）で検証する。スレッド安全な TTL キャッシュ（同時取得の集約・失敗はキャッシュしない）と、NotFound・無効化された版・権限不足を分けた例外を提供する。
- Google Cloud の Secret Manager を Python から公式 SDK で使う案件の実装で。
- google-cloud-secret-manager の access_secret_version で秘密の値を取り出し、data_crc32c が設定されていれば google_crc32c（なければ標準ライブラリだけの実装）で検証する。スレッド安全な TTL キャッシュ（同時取得の集約・失敗はキャッシュしない）と、NotFound・無効化された版・権限不足を分けた例外を提供する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- json: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- threading: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- time: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- google.api_core: >=2.44.0 (runtime) pip install google-api-core。google-cloud-secret-manager の依存。NotFound などの例外に使う。
- google.cloud.secretmanager: >=2.32.0 (runtime) pip install google-cloud-secret-manager。pip install google-cloud-secret-manager。公式 SDK。
- google_crc32c: >=1.9.0 (runtime) pip install google-crc32c。CRC32C の C 実装（任意。無ければ標準ライブラリだけで計算する）。
- Python 3.10 以上。pip install google-cloud-secret-manager google-api-core google-crc32c。
- 認証は鍵ファイルを使わず、ADC（Cloud Run / Functions にアタッチしたサービスアカウント、ローカルは gcloud auth application-default login）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- gcp_secret_manager.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル gcp_secret_manager.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_gcp_secret_manager.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 実行サービスアカウントに roles/secretmanager.secretAccessor を（できればシークレット単位で）付与する。latest は TTL の間は古い版が返るので、ローテーション直後に旧版を無効化しない。値はログや例外のメッセージに出さない。
- 同梱テスト（本物の AccessSecretVersionResponse を返す偽のクライアント）で CRC32C の既知の値（C 実装と純 Python の両方）、破損の検知、data_crc32c が未設定のときの扱い、NotFound・FailedPrecondition・PermissionDenied の変換、TTL・スレッドでの同時取得の集約・失敗の非キャッシュを確認。実際の GCP への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_gcp_secret_manager.py）を実行する（pip install google-cloud-secret-manager google-api-core google-crc32c pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（6 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/gcp/gcp_secret_manager.py",
    "commit": null,
    "sha256": "48b7de4bf7fa0c872960e1ecf1daf64bf04ffdbc6a2a2f0d2a8a74752752dc56",
    "modified": false
  },
  "provenance": [
    {
      "file": "gcp_secret_manager.py",
      "path": "scripts/catalog/cloud-library/gcp/gcp_secret_manager.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
