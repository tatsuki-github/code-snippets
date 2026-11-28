# Durable Functions の承認待ちと監視（Python v2・df.Blueprint：wait_for_external_event と create_timer を task_any・タイマーの cancel・raise_event の HTTP・continue_as_new の監視）

ID: c911aedc-9f08-4406-a98e-f4b649a8841e
Revision: 2
Fingerprint: 881da89c85ca08378ae38c57aab549819f59373112928b9b509628167e0aa30e

## 用途
承認依頼を送って外部イベントと期限のタイマーを task_any で競わせ、承認が先なら残ったタイマーを cancel、期限が先ならエスカレーションする。承認の HTTP は Easy Auth のサインイン名が承認者本人で実行中のときだけ raise_event する。監視パターンは状態を確認し、未完了ならタイマーで待って continue_as_new する。
- Azure の Durable Functions を Python から公式 SDK で使う案件の実装で。
- 承認依頼を送って外部イベントと期限のタイマーを task_any で競わせ、承認が先なら残ったタイマーを cancel、期限が先ならエスカレーションする。承認の HTTP は Easy Auth のサインイン名が承認者本人で実行中のときだけ raise_event する。監視パターンは状態を確認し、未完了ならタイマーで待って continue_as_new する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- json: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- logging: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- azure.durable_functions: >=1.2.9 (runtime) pip install azure-functions-durable。pip install azure-functions-durable。df.Blueprint / DFApp。1.7 で検証。
- azure.functions: >=1.21.0 (runtime) pip install azure-functions。pip install azure-functions。Python v2 プログラミングモデル（Blueprint）。2.4 で検証。
- azure.durable_functions.models.Task: >=1.2.9 (runtime) pip install azure-functions-durable。pip install azure-functions-durable。df.Blueprint / DFApp。1.7 で検証。
- Python 3.10 以上。pip install azure-functions-durable azure-functions。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azure_durable_human_interaction.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azure_durable_human_interaction.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_azure_durable_human_interaction.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- 承認の HTTP は auth_level=ANONYMOUS で、App Service 認証（Easy Auth）を必ず有効にする（無効だと x-ms-client-principal-name を偽装できる）。期限切れ判定の時刻は起動側で入力に入れ、オーケストレーター内で現在時刻を取らない。既定では同じ instanceId で起動すると実行中でも上書きされるので、監視の起動前に状態を確かめている。
- 同梱テスト（偽の context とタイマー・外部イベントのタスク）で承認時のタイマー cancel・却下（JSON 文字列のイベント）・期限切れのエスカレーションと上限・監視の continue_as_new と終了条件を確認し、HTTP は偽のクライアントで 202・401・403・404・409・422 を確認。Functions ホストでの実行は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_azure_durable_human_interaction.py）を実行する（pip install azure-functions-durable azure-functions pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（10 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azure_durable_human_interaction.py",
    "commit": null,
    "sha256": "c9d12f4acf2e1e727fd364ee0b9563676e5a583f25e91921284f03abd9069dc0",
    "modified": false
  },
  "provenance": [
    {
      "file": "azure_durable_human_interaction.py",
      "path": "scripts/catalog/cloud-library/azure/azure_durable_human_interaction.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
