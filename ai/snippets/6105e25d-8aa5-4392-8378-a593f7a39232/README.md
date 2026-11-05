# simpleAiAgentConversationStarters

ID: 6105e25d-8aa5-4392-8378-a593f7a39232
Revision: 1
Fingerprint: 3a96e0dfdedf80c82c13059fb614da80cbe6404083c529f907fe90a738d51ef6

## 用途
simple-ai-agent-v2 固有の会話スターターを扱うドメインロジック。
- simpleAiAgentConversationStarters.ts の処理を他プロジェクトで再利用するとき。
- simple-ai-agent-v2 固有の会話スターターを扱うドメインロジック。

## 適さない場面
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- simpleAiAgentConversationStarters.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル simpleAiAgentConversationStarters.ts を配置し、import/パスを調整する。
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
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/frontend/src/utils/simpleAiAgentConversationStarters.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "266c6c09469c67882f78d3e9e8509b6ca2113ea94bfa20563fd21a6e789b0633",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/frontend/src/utils/simpleAiAgentConversationStarters.ts"
  },
  "provenance": [
    {
      "file": "simpleAiAgentConversationStarters.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/simpleAiAgentConversationStarters.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
