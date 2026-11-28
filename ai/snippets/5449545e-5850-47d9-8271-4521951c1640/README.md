# Azure Service Bus の送受信（公式 SDK・マネージド ID：上限ごとのバッチ送信・messageId の重複検出・complete／deadLetter／abandon・正常終了）

ID: 5449545e-5850-47d9-8271-4521951c1640
Revision: 2
Fingerprint: 8b42b8436e336c10bac839a24c0b3c2ba0e84d616a133c93798f219a9ca9390c

## 用途
ServiceBusClient を完全修飾名前空間 + 資格情報で作り、createMessageBatch と tryAddMessage でサイズ上限ごとに分割して送る（sessionId ごとにバッチを分け、messageId を必ず付ける）。受信は subscribe（autoCompleteMessages: false）で、成功は complete、恒久的な失敗は deadLetter、一時的な失敗は abandon にし、SIGTERM での正常終了も扱う。
- Azure の Service Bus を TypeScript から公式 SDK で使う案件の実装で。
- ServiceBusClient を完全修飾名前空間 + 資格情報で作り、createMessageBatch と tryAddMessage でサイズ上限ごとに分割して送る（sessionId ごとにバッチを分け、messageId を必ず付ける）。受信は subscribe（autoCompleteMessages: false）で、成功は complete、恒久的な失敗は deadLetter、一時的な失敗は abandon にし、SIGTERM での正常終了も扱う。

## 適さない場面
- 内容を確認せずそのまま本番へ適用すること
- キーや接続文字列での認証が前提の既存環境に、設定を変えずに入れること（ロールの割り当てが必要）

## 環境と依存
Runtime: node; SSR: compatible
- crypto: 対応バージョン未確認 (builtin) Node.js の標準モジュール。
- @azure/service-bus: ^7.10.0 (runtime) 公式 SDK（Service Bus）。
- @azure/identity: ^4.14.1 (runtime) TokenCredential の型（資格情報は呼び出し側で作る）。
- Node.js 20 以上（ESM・TypeScript strict）。npm install @azure/service-bus @azure/identity。
- 認証はキーや接続文字列を使わず、Microsoft Entra ID（ローカルは DefaultAzureCredential、Azure 上はマネージド ID）で行う。
- 前提・注意に書いたロール・権限を、実行する ID に割り当てる。

## 配置する実装
- azureServiceBus.ts

## 導入手順
1. 対象の案件のリソース名・リージョン・既存の認証方式（マネージド ID / IAM ロール / サービスアカウント）を確認する。
2. 実装ファイル azureServiceBus.ts を配置する（import のパスを調整する）。
3. example.ts を参考に組み込む。
4. 同梱のテスト（azureServiceBus.test.ts）を同じフォルダーに置き、vitest で実行する（偽のクライアントで動き、クラウドへは接続しない）。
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
- MI に Azure Service Bus Data Sender／Data Receiver が必要。重複検出はキュー／トピックの requiresDuplicateDetection を有効にしたときだけ効く。途中で送信に失敗すると前半のバッチは送信済みになるので、messageId を業務キーから決めて再送する。
- 同梱テスト（偽の sender／receiver）でサイズ上限での分割・sessionId ごとのバッチ・大きすぎるメッセージ・complete／deadLetter／abandon の振り分け・close の順序とタイムアウトを確認。実際の Service Bus への接続は未検証。
- 実際のクラウドへの接続・権限・費用は利用先で確認する。

## 導入先での確認
- 対象の案件の型検査・構文チェックを実行する。
- 同梱のテスト（azureServiceBus.test.ts）を実行する。
- example.ts の内容を開発環境で試す。
- 権限がない場合・存在しない場合・競合した場合の挙動を確認する。

## 検証記録
状態: current
- unit: Node v22.23.5; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets
- typecheck: Node v22.23.5; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/cloud-library/azure/azureServiceBus.ts",
    "commit": null,
    "sha256": "d116b0ef028777e18b99135a6b1477d9ddb2c9b13343466ff56c1cfc3ae972ce",
    "modified": false
  },
  "provenance": [
    {
      "file": "azureServiceBus.ts",
      "path": "scripts/catalog/cloud-library/azure/azureServiceBus.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
