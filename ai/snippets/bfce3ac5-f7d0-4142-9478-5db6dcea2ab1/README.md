# agentStudioUsageMeter

ID: bfce3ac5-f7d0-4142-9478-5db6dcea2ab1
Revision: 1
Fingerprint: aecbf579d0819f97ff788b1dc4c5ea8bd18765d21a48f55c362148733f39535d

## 用途
Agent Studio usage meters and 70/90/100 cap warnings (shared by evaluate + GET).
- agentStudioUsageMeter.ts の処理を他プロジェクトで再利用するとき。
- Agent Studio usage meters and 70/90/100 cap warnings (shared by evaluate + GET).

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- agentStudioUsageMeter.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル agentStudioUsageMeter.ts を配置し、import/パスを調整する。
3. Example.ts を参考に呼び出す。

## 使用例
- Example.ts

## 調整できる箇所
- 配置先・名前を対象アプリの規約に合わせる。

## 維持すべき動作
- 入力条件とエラー時の挙動を維持する。

## 制約
- アプリ固有の概念・名称・定数に依存する。そのままでは他案件に流用できないため、必要な部分だけを抜き出して改変して使うこと（設計の参考用）。
- 個別アプリとの組み合わせは未検証。
- 利用先での動作を検証する。
- draft: 案件固有の前提を確認し、再利用に必要な変更を行ってください

## 導入先での確認
- 対象アプリの型チェック／構文チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-agent-studio/backend/src/utils/agentStudioUsageMeter.ts",
    "commit": "2d2849b5a561c0f279762d96d407200be614d803",
    "sha256": "7ef08ea0ee97f8fa25b3ef953e25dd85eac5e5a01269b1d381827ee588efe41f",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-studio/backend/src/utils/agentStudioUsageMeter.ts"
  },
  "provenance": [
    {
      "file": "agentStudioUsageMeter.ts",
      "path": "narekomu-ai-agent-studio/backend/src/utils/agentStudioUsageMeter.ts",
      "commit": "2d2849b5a561c0f279762d96d407200be614d803",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
