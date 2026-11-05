# mergeAssistantTimestampOnFinalize

ID: 7aa5f4f8-dc20-40cf-b393-23bd18c332c8
Revision: 1
Fingerprint: 8ae55814077c5bacec293add97f50f02e19359ea8efcdb030938fa82bae8b2c4

## 用途
finalizeAssistantMessage 用: 再生成時は一覧 API の lastMessageTimestamp（最終メッセージの timestamp）が
- mergeAssistantTimestampOnFinalize.ts の処理を他プロジェクトで再利用するとき。
- finalizeAssistantMessage 用: 再生成時は一覧 API の lastMessageTimestamp（最終メッセージの timestamp）が

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- mergeAssistantTimestampOnFinalize.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル mergeAssistantTimestampOnFinalize.ts を配置し、import/パスを調整する。
3. Example.ts を参考に呼び出す。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・名前を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。

## 導入先での確認
- 対象アプリの型チェック／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v24.22.1; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/frontend/src/utils/mergeAssistantTimestampOnFinalize.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "cfffd37b715a8665fd0d1ef4737e638dcea209dd814d6c4c0ea9c7fce1709713",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/frontend/src/utils/mergeAssistantTimestampOnFinalize.ts"
  },
  "provenance": [
    {
      "file": "mergeAssistantTimestampOnFinalize.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/mergeAssistantTimestampOnFinalize.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
