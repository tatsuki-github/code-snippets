# Azure Functions のトリガーと出力バインド（Node.js v4 モデル・ID ベース接続：タイマー・キューと有害メッセージ・Blob（Event Grid）・Service Bus・Cosmos DB 変更フィード）

ID: a79d4e60-ac3a-459a-a48a-1f80dbcfe0e3
Revision: 1
Fingerprint: cff250d124fb280148c78d646af706da13f8bfebe69e146cf8c1952506261391

## 用途
タイマー（isPastDue・再試行ポリシー）、ストレージ キュー（dequeueCount と有害メッセージ、不正な入力は output.storageQueue で隔離キューへ）、Blob（source: 'EventGrid'）、Service Bus キュー（deliveryCount）、Cosmos DB の変更フィード（リース コンテナー）のハンドラーと登録をまとめる。接続はすべて ID ベースで、必要なアプリ設定名（__accountName・__queueServiceUri・__fullyQualifiedNamespace・__accountEndpoint など）をコメントで示す。
- Azure の Azure Functions を TypeScript から公式 SDK で使う案件の実装で。
- タイマー（isPastDue・再試行ポリシー）、ストレージ キュー（dequeueCount と有害メッセージ、不正な入力は output.storageQueue で隔離キューへ）、Blob（source: 'EventGrid'）、Service Bus キュー（deliveryCount）、Cosmos DB の変更フィード（リース コンテナー）のハンドラーと登録をまとめる。接続はすべて ID ベースで、必要なアプリ設定名（__accountName・__queueServiceUri・__fullyQualifiedNamespace・__accountEndpoint など）をコメントで示す。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- @azure/functions: ^4.17.1 (runtime) Azure Functions の Node.js v4 プログラミングモデル。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @azure/functions。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azureFunctionsTriggers.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azureFunctionsTriggers.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（azureFunctionsTriggers.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
5. 開発環境のクラウドで、ロールの割り当てと実際の読み書きを確認する。

## 使用例
- example.ts

## 調整できる箇所
- リソース名・エンドポイント・リージョンを環境変数や設定から渡す。
- ログ出力・エラーの型を既存の設計に合わせる。

## 維持すべき動作
- 秘密情報（キー・接続文字列・パスワード）をコードに書かず、キーなしの認証を使う。
- 条件付き書き込み（ETag・バージョン・上書き禁止）や、存在しないときの扱い（404 を値なしにする）を弱めない。
- SDK の既定の再試行と、ここで足した再試行を二重にしない。

## 制約
- ID ベース接続には拡張機能バンドル 4.x（各拡張の 5.x 以降）と、MI へのデータプレーンのロール付与が必要。Blob の Event Grid ソースには Event Grid のサブスクリプション作成が別途必要。リース コンテナー（パーティションキー /id）は IaC で先に作る。
- 同梱テストで InvocationContext（triggerMetadata・extraOutputs）を作ってハンドラーを直接呼び、isPastDue の警告・隔離キューへの出力・dequeueCount の最終回の記録・Blob 名・Service Bus の不正本文の破棄を確認。Functions ホスト上での実行・アプリ設定名の実機確認は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（azureFunctionsTriggers.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azureFunctionsTriggers.ts",
    "commit": null,
    "sha256": "9189b070cd865f13f590d353e0a7ff05f24df221d9992b41d31be2fecc22a62e",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureFunctionsTriggers.ts",
      "path": "scripts/catalog/cloud-library/azure/azureFunctionsTriggers.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
