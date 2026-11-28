# Firestore のリポジトリ（Python 公式 SDK・ADC：create の AlreadyExists・write_option(last_update_time) の楽観ロック・start_after のページング・@transactional・500 件ずつのバッチ）

ID: c30e337a-b550-4ebd-8039-3327c32e6f45
Revision: 2
Fingerprint: 4ab7922f78a35fe2bb25fc8c4bf0181ab73297174ff51efcebe2f12255d42f37

## 用途
google-cloud-firestore で 1 コレクションを from_dict / to_dict で型付きに扱うリポジトリ。get（なければ None）・create（既存なら DocumentAlreadyExistsError）・last_update_time 前提条件での更新・カーソルでのページング・トランザクションでの読み取り→変更→書き込み・WriteBatch の分割コミットを提供する。
- Google Cloud の Firestore を Python から公式 SDK で使う案件の実装で。
- google-cloud-firestore で 1 コレクションを from_dict / to_dict で型付きに扱うリポジトリ。get（なければ None）・create（既存なら DocumentAlreadyExistsError）・last_update_time 前提条件での更新・カーソルでのページング・トランザクションでの読み取り→変更→書き込み・WriteBatch の分割コミットを提供する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- base64: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- json: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- google.api_core: >=2.44.0 (runtime) pip install google-api-core。google-cloud-firestore の依存。AlreadyExists / FailedPrecondition / NotFound の例外に使う。
- google.cloud.firestore: >=2.34.1 (runtime) pip install google-cloud-firestore。pip install google-cloud-firestore。公式 SDK。
- Python 3.10 以上。pip install google-cloud-firestore google-api-core。
- 認証は鍵ファイルを使わず、ADC（Cloud Run / Functions にアタッチしたサービスアカウント、ローカルは gcloud auth application-default login）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- gcp_firestore_repository.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル gcp_firestore_repository.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_gcp_firestore_repository.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 実行サービスアカウントに roles/datastore.user が要る。where と order_by の組み合わせには複合インデックスが必要。トランザクションの関数は Aborted のとき SDK が再実行するので副作用を持たせない。バッチ間は原子的ではない。
- 同梱テスト（メモリ上の偽の Firestore。トランザクションは本物の @transactional を通す）で AlreadyExists・FailedPrecondition・NotFound の変換、文書 ID 順とフィールド順のページング、Aborted での再実行とロールバック、500 件ずつのバッチを確認。実際の Firestore への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_gcp_firestore_repository.py）を実行する（pip install google-cloud-firestore google-api-core pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（9 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/gcp/gcp_firestore_repository.py",
    "commit": null,
    "sha256": "f6e90bcd4cec4f78cfa260c2a420da4947c7570198adf2cbfa5649b40f600674",
    "modified": false
  },
  "provenance": [
    {
      "file": "gcp_firestore_repository.py",
      "path": "scripts/catalog/cloud-library/gcp/gcp_firestore_repository.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
