# Cloud Run functions の Python ハンドラー（functions-framework：@functions_framework.http・@functions_framework.cloud_event の Pub/Sub と Storage）

ID: a8d635a6-be39-433f-8f99-423ad56f134b
Revision: 2
Fingerprint: 7024e37f1b6ff9b2730de15fa87b6120cbb3baca3b3c93ee3567ffa5964b7356

## 用途
functions-framework で、JSON の HTTP 関数本体（405・415・400・500 の統一したエラー応答）、messagePublished の CloudEvent の base64 デコード、Cloud Storage の finalized イベントの解析と絞り込みを、テストしやすい本体関数として提供する。デコレーターを付けたエントリーポイントを名前から作る関数付き。
- Google Cloud の Cloud Functions を Python から公式 SDK で使う案件の実装で。
- functions-framework で、JSON の HTTP 関数本体（405・415・400・500 の統一したエラー応答）、messagePublished の CloudEvent の base64 デコード、Cloud Storage の finalized イベントの解析と絞り込みを、テストしやすい本体関数として提供する。デコレーターを付けたエントリーポイントを名前から作る関数付き。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- base64: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- binascii: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- json: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- logging: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- re: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- flask: >=3.1.3 (runtime) pip install Flask。functions-framework の依存。HTTP 関数の request の型に使う。
- functions_framework: >=3.10.2 (runtime) pip install functions-framework。pip install functions-framework。公式の Functions Framework。
- cloudevents.http: >=1.12.0 (runtime) pip install cloudevents。functions-framework の依存。CloudEvent の型に使う。
- Python 3.10 以上。pip install functions-framework Flask cloudevents。
- 認証は鍵ファイルを使わず、ADC（Cloud Run / Functions にアタッチしたサービスアカウント、ローカルは gcloud auth application-default login）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- gcp_cloud_functions_handlers.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル gcp_cloud_functions_handlers.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_gcp_cloud_functions_handlers.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- --retry を付けた関数は失敗すると最長 7 日再試行されるため、形が不正なイベントは例外にせず記録して終える。functions-framework は関数名で登録し、--entry-point と同名のモジュール属性を呼ぶので、生成したエントリーポイントは同じ名前の変数に代入する。同じバケットへの書き戻しは無限起動に注意。
- 同梱テスト（Flask の test_request_context と cloudevents の CloudEvent で本体を直接呼ぶ）で HTTP の各エラー応答、base64 の厳密なデコード、古い・重複・不正なイベントの除外、接頭辞・フォルダー・サイズの絞り込み、デコレーターと生成関数の登録を確認。実際のデプロイは未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_gcp_cloud_functions_handlers.py）を実行する（pip install functions-framework Flask cloudevents pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（9 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/gcp/gcp_cloud_functions_handlers.py",
    "commit": null,
    "sha256": "4dbb3197d22e54a512c5a8167d05e33d8a3e0a06842f6bac10d2a25a2db62570",
    "modified": false
  },
  "provenance": [
    {
      "file": "gcp_cloud_functions_handlers.py",
      "path": "scripts/catalog/cloud-library/gcp/gcp_cloud_functions_handlers.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
