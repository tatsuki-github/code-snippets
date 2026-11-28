# Azure Functions のトリガーとバインド（Python v2・Blueprint・ID ベース接続：タイマー（past_due）・キュー（dequeue_count と -poison）・Blob（EventGrid）・Service Bus・Cosmos DB 変更フィード・queue_output）

ID: 43c0bf53-90b3-49e5-bcc2-2569d5db2c63
Revision: 2
Fingerprint: ac927a9fe9ca99fe1ef2615686391f0ab51f49386aa79265e4705fa2d79bbbb6

## 用途
タイマーから queue_output で作業を投入し、Storage キューで dequeue_count を見て恒久的な失敗を -poison キューへ退避、Blob トリガー（source=func.BlobSource.EVENT_GRID）、Service Bus キュー、Cosmos DB トリガー（v4 拡張の connection / container_name / lease_container_name）を Blueprint にまとめる。ID ベース接続のアプリ設定名と必要なロールをコメントで示す。
- Azure の Azure Functions を Python から公式 SDK で使う案件の実装で。
- タイマーから queue_output で作業を投入し、Storage キューで dequeue_count を見て恒久的な失敗を -poison キューへ退避、Blob トリガー（source=func.BlobSource.EVENT_GRID）、Service Bus キュー、Cosmos DB トリガー（v4 拡張の connection / container_name / lease_container_name）を Blueprint にまとめる。ID ベース接続のアプリ設定名と必要なロールをコメントで示す。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: universal; SSR: compatible
- json: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- logging: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- datetime: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- typing: 対応バージョン未確認 (builtin) Python の標準ライブラリ。
- azure.functions: >=1.21.0 (runtime) pip install azure-functions。pip install azure-functions。Python v2 プログラミングモデル（Blueprint）。2.4 で検証。
- Python 3.10 以上。pip install azure-functions。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azure_function_triggers.py

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azure_function_triggers.py を配置する（import のパスを調整する）。
3. example.py を参考に組み込む。
4. 同梱のテスト（test_azure_function_triggers.py）を同じフォルダーに置き、pytest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- from __future__ import annotations を使わず、複数メッセージの出力は typing.List[str] で書く（list[str] はワーカーの型検査を通らない）。Cosmos DB トリガーのリース用コンテナーは RBAC では自動作成できないので先に作る。Blob トリガー（EventGrid）は Event Grid のサブスクリプションを別途作る。配信は少なくとも 1 回なのでハンドラーは冪等にする。
- 同梱テスト（本物の func.TimerRequest・QueueMessage・InputStream・ServiceBusMessage・DocumentList と偽の Out）で各ハンドラーの分岐と、FunctionApp に登録したバインドの JSON（containerName / leaseContainerName / source=EventGrid / -poison の出力）・出力の型注釈がワーカーの検査を通ることを確認。Functions ホストでの実行は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（test_azure_function_triggers.py）を実行する（pip install azure-functions pytest）。
- example.py の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Python 3.13.18; pytest; 同梱テストを実装と同じフォルダーへ展開して実行（9 passed）。クライアントは偽物で、実クラウドへは未接続; npm run catalog:test-databricks -- --library=cloud-library
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azure_function_triggers.py",
    "commit": null,
    "sha256": "fb02c344a60d8b1373e8aad0f359fa32c21e8d4b6e5ff4fb529e1705ae32d67e",
    "modified": false
  },
  "provenance": [
    {
      "file": "azure_function_triggers.py",
      "path": "scripts/catalog/cloud-library/azure/azure_function_triggers.py",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
