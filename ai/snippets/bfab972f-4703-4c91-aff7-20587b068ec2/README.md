# Durable Functions の基本パターン（Python v2・df.Blueprint：関数チェーン・同時実行数の上限つきファンアウト/ファンイン・call_activity_with_retry・サブオーケストレーション・HTTP スターター）

ID: bfab972f-4703-4c91-aff7-20587b068ec2
Revision: 2
Fingerprint: 9e5518840860d4f7787387f4646b0e19845566524363c8f8985e1876a9beb57e

## 用途
azure-functions-durable の df.Blueprint で、関数チェーン、最大 N 件ずつ task_all で待つファンアウト/ファンイン、RetryOptions による call_activity_with_retry、決定的な子 ID のサブオーケストレーション、create_check_status_response を返す HTTP スターター（instanceId 指定時は実行中なら 409）を定義する。
- Azure の Durable Functions を Python から公式 SDK で使う案件の実装で。
- azure-functions-durable の df.Blueprint で、関数チェーン、最大 N 件ずつ task_all で待つファンアウト/ファンイン、RetryOptions による call_activity_with_retry、決定的な子 ID のサブオーケストレーション、create_check_status_response を返す HTTP スターター（instanceId 指定時は実行中なら 409）を定義する。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- json: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- logging: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- collections.abc: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- azure.durable_functions: >=1.2.9 (runtime) pip install azure-functions-durable。pip install azure-functions-durable。df.Blueprint / DFApp。1.7 で検証。
- azure.functions: >=1.21.0 (runtime) pip install azure-functions。pip install azure-functions。Python v2 プログラミングモデル（Blueprint）。2.4 で検証。
- Python 3.10 以上。pip install azure-functions-durable azure-functions。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azure_durable_orchestrations.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azure_durable_orchestrations.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_azure_durable_orchestrations.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- オーケストレーターは再生されるので datetime.now()・uuid・乱数・I/O を使わない。Python の RetryOptions は間隔の係数を指定できない（一定間隔）。task_all は 1 件でも最後まで失敗すると例外になる。ホストのストレージ（AzureWebJobsStorage）も ID ベースにできる。
- 同梱テスト（偽の context でオーケストレーターのジェネレーターを動かすドライバー）で手順の順序と RetryOptions・10 件ずつの分割と集計・子インスタンス ID を確認し、HTTP スターターは偽の DurableOrchestrationClient で 202・404・400・409・instanceId の検証を確認。DFApp への登録も確認。Functions ホストでの実行は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_azure_durable_orchestrations.py）を実行する（pip install azure-functions-durable azure-functions pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（7 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azure_durable_orchestrations.py",
    "commit": null,
    "sha256": "9d935fca8da45bd60f30ba51b9b2dc89b74faf78f455892014d2a23af119b6b0",
    "modified": false
  },
  "provenance": [
    {
      "file": "azure_durable_orchestrations.py",
      "path": "scripts/catalog/cloud-library/azure/azure_durable_orchestrations.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
