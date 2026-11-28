# Azure Service Bus キューの送受信（Python・公式 SDK・マネージド ID：サイズ上限でのバッチ分割・message_id / session_id・PEEK_LOCK で complete / abandon / デッドレター）

ID: f37a8911-e2bf-49df-bff6-5db46a06995f
Revision: 2
Fingerprint: f77aea3ca7bf7a8d7c7266bf0b0d29568155dca275d921f9e313c42ff0c85839

## 用途
ServiceBusClient(fully_qualified_namespace, credential) でキューへ送る。create_message_batch に詰めて上限で分割し、message_id（重複検出）と session_id を付ける。受信は PEEK_LOCK で、成功は complete、恒久的な失敗は dead_letter_message、それ以外は abandon_message にし、max_wait_time で待ちを打ち切り、with で正常に閉じる。
- Azure の Service Bus を Python から公式 SDK で使う案件の実装で。
- ServiceBusClient(fully_qualified_namespace, credential) でキューへ送る。create_message_batch に詰めて上限で分割し、message_id（重複検出）と session_id を付ける。受信は PEEK_LOCK で、成功は complete、恒久的な失敗は dead_letter_message、それ以外は abandon_message にし、max_wait_time で待ちを打ち切り、with で正常に閉じる。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- __future__: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- json: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- logging: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- uuid: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- dataclasses: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- azure.core.credentials: >=1.31.0 (runtime) pip install azure-core。pip install azure-core（各 Azure SDK の依存として入る）。例外・MatchConditions・資格情報の型。
- azure.servicebus: >=7.11.0 (runtime) pip install azure-servicebus。pip install azure-servicebus。公式 SDK。7.15 で検証。
- azure.servicebus.exceptions: >=7.11.0 (runtime) pip install azure-servicebus。pip install azure-servicebus。公式 SDK。7.15 で検証。
- Python 3.10 以上。pip install azure-servicebus azure-core。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azure_service_bus.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azure_service_bus.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_azure_service_bus.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 送信は「Azure Service Bus データ送信者」、受信は「データ受信者」が必要。バッチの上限は Standard 256 KB・Premium 1 MB 以上で、1 件で超えると ValueError。配信は少なくとも 1 回なのでハンドラーは冪等にし、ロック期間より長い処理は AutoLockRenewer を付ける。再試行は ServiceBusClient の既定に任せる。
- 同梱テスト（本物の ServiceBusMessageBatch でサイズを計算する偽の送信者、偽の受信者）でバッチ分割と順序・1 件超過の ValueError・complete / dead_letter / abandon / ロック喪失・空バッチでの終了・PEEK_LOCK と with での終了を確認。実際の Azure への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_azure_service_bus.py）を実行する（pip install azure-servicebus azure-core pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（7 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azure_service_bus.py",
    "commit": null,
    "sha256": "4e25b3a604b998cd5b63d770a202ee93861854855c26869fb15c4010f7163b74",
    "modified": false
  },
  "provenance": [
    {
      "file": "azure_service_bus.py",
      "path": "scripts/catalog/cloud-library/azure/azure_service_bus.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
