# Cloud Pub/Sub の公開と受信（Python 公式 SDK・ADC：batch_settings・enable_message_ordering と resume_publish・future.result・FlowControl・streaming_pull_future のキャンセル）

ID: 51fee4fb-e25b-4974-8237-5e12457821a0
Revision: 2
Fingerprint: a2e2f9a8a21db569d7326095809b9edd249ee2f22e5b5a2be8363d60e8f9b753

## 用途
google-cloud-pubsub で、バッチ設定付きの PublisherClient を作り JSON を公開する JsonPublisher（future.result で完了待ち、順序指定キーの失敗時は resume_publish）と、FlowControl 付きで受信して ack / nack し、停止イベントで streaming_pull_future をキャンセルして処理中を待つ部品をまとめた。
- Google Cloud の Pub/Sub を Python から公式 SDK で使う案件の実装で。
- google-cloud-pubsub で、バッチ設定付きの PublisherClient を作り JSON を公開する JsonPublisher（future.result で完了待ち、順序指定キーの失敗時は resume_publish）と、FlowControl 付きで受信して ack / nack し、停止イベントで streaming_pull_future をキャンセルして処理中を待つ部品をまとめた。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- json: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- logging: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- threading: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- concurrent: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- google.cloud.pubsub_v1: >=2.44.0 (runtime) pip install google-cloud-pubsub。pip install google-cloud-pubsub。公式 SDK。
- google.cloud.pubsub_v1.subscriber.futures: >=2.44.0 (runtime) pip install google-cloud-pubsub。pip install google-cloud-pubsub。公式 SDK。
- google.cloud.pubsub_v1.subscriber.message: >=2.44.0 (runtime) pip install google-cloud-pubsub。pip install google-cloud-pubsub。公式 SDK。
- Python 3.10 以上。pip install google-cloud-pubsub。
- 認証は鍵ファイルを使わず、ADC（Cloud Run / Functions にアタッチしたサービスアカウント、ローカルは gcloud auth application-default login）に任せる。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- gcp_pubsub_messaging.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル gcp_pubsub_messaging.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_gcp_pubsub_messaging.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 公開には roles/pubsub.publisher、受信には roles/pubsub.subscriber が要る。順序指定キーを使うときはサブスクリプションの enable_message_ordering も有効にし、リージョンのエンドポイントに揃える。配信は少なくとも 1 回なので handler は冪等にする。
- 同梱テスト（unittest.mock と偽の StreamingPullFuture）で BatchSettings / PublisherOptions の受け渡し、属性・サイズの検証、失敗時の resume_publish、全件送ってから待つこと、ack / nack / ポイズンメッセージの扱い、停止とストリームの致命的なエラーを確認。実際の Pub/Sub への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_gcp_pubsub_messaging.py）を実行する（pip install google-cloud-pubsub pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（9 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/gcp/gcp_pubsub_messaging.py",
    "commit": null,
    "sha256": "054f55936403f01244332aadeff81b7969790792ac67c8f27489abf189aa7cb1",
    "modified": false
  },
  "provenance": [
    {
      "file": "gcp_pubsub_messaging.py",
      "path": "scripts/catalog/cloud-library/gcp/gcp_pubsub_messaging.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
