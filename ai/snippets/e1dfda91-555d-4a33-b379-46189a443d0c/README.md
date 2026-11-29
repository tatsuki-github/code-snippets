# エージェントの完了報告を外部操作の確認票と照合

ID: e1dfda91-555d-4a33-b379-46189a443d0c
Revision: 2
Fingerprint: 6aea6cac4f1b411902532695278a230b5e89a25f66bf1883e6aa148d8e13e50e

## 用途
エージェントの報告前に、必要な操作が対象ワークスペースと同じ提案内容で確定したことを確認します。
- エージェントの完了報告を外部操作の確認票と照合が必要な案件の実装で。
- エージェントの報告前に、必要な操作が対象ワークスペースと同じ提案内容で確定したことを確認します。

## 適さない場面
- 実績のある専用ライブラリ／公式 SDK が使える場合の無条件な置き換え
- 法令・税務・セキュリティの最終判断（利用先で確認する）

## 環境と依存
Runtime: universal; SSR: compatible

- Web 標準 API（fetch / crypto.subtle / URL）が使える環境（Node.js 20 以上など）。

## 配置する実装
- agentCompletionReceipts.ts

## 導入手順
1. 対象プロジェクトの設計・規約・既存の認証/ログ方針を確認する。
2. 実装ファイル agentCompletionReceipts.ts を同じフォルダへ配置し、import パスを調整する。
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
- 確認票は接続先の照会など、信頼済みの記録から用意します。モデルの自己申告を確認票に使いません。
- 外部サービスとの実接続・負荷条件は利用先で確認する。

## 導入先での確認
- 対象プロジェクトの型チェック・ビルドを実行する。
- 同梱のテスト（agentCompletionReceipts.test.ts）を利用先のvitestで実行する。
- 使用例（example.ts）の入出力を確認する。
- 本番相当の設定値（鍵・URL・上限）で、異常系（不正入力・期限切れ・外部障害）を確認する。

## 検証記録
状態: current
- unit: Node v24.12.0; vitest; 同梱テストを実装と同じ階層へ展開して実行; npm run catalog:test-snippets

## 出典
{
  "source": {
    "path": "scripts/catalog/biz-library/agentCompletionReceipts.ts",
    "commit": null,
    "sha256": "a67b2f1e89dc988d31ca543077e9c3fba66d7a899005bca775f80f83a2375d90",
    "modified": false
  },
  "provenance": [
    {
      "file": "agentCompletionReceipts.ts",
      "path": "scripts/catalog/biz-library/agentCompletionReceipts.ts",
      "commit": null,
      "note": "本リポジトリで作成。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
