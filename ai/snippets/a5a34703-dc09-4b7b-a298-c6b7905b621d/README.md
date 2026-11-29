# AWS SQS Lambda の部分バッチ再試行

ID: a5a34703-dc09-4b7b-a298-c6b7905b621d
Revision: 2
Fingerprint: fb6ffdd09983c7a0da99c6a4ecd63d95c3dc7970faf3be6f12b7ca8f80eb37b0

## 用途
レコード単位の失敗を Lambda の batchItemFailures に変換する。標準キューは残りを処理し、FIFO キューは最初の失敗以降を未処理で返す。
- AWS SQS Lambda の部分バッチ再試行が必要な案件の実装で。
- レコード単位の失敗を Lambda の batchItemFailures に変換する。標準キューは残りを処理し、FIFO キューは最初の失敗以降を未処理で返す。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- sqsBatch.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル sqsBatch.ts を同じフォルダへ配置し、import パスを調整する。
3. example.ts を参考に呼び出しを組み込む。
4. 前提・注意に書かれた制約（保存先・上限・外部サービス設定）を満たす。

## 使用例
- example.ts

## 調整できる箇所
- 配置先・import パス・エラー型を対象プロジェクトの規約に合わせる。
- ログ出力・環境変数の取得方法を対象環境に合わせる。

## 維持すべき動作
- セキュリティ上の検証（署名・有効期限・許可リスト・エスケープ）を弱めない。
- 入力が不正な場合は黙って成功させず、例外または明示的な失敗を返す。

## 制約
- イベントソースマッピングで ReportBatchItemFailures を有効にする。メッセージの再配信に備えて処理を冪等にし、可視性タイムアウトと DLQ を設定する。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（sqsBatch.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/sqsBatch.ts",
    "commit": null,
    "sha256": "81aa72f1f8916831d0555ab111491ca9ef68e31480f826c27871fd76be01f262",
    "modified": false
  },
  "provenance": [
    {
      "file": "sqsBatch.ts",
      "path": "scripts/catalog/biz-library/sqsBatch.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
