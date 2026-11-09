# kcLibraryAgentTypes

ID: db5dcfa8-f5de-4ced-be21-024a9cbd58e5
Revision: 1
Fingerprint: 130d716b918014708ba4bbfe002bd1ecfb0abb3c6ce246c6e1cc677de1478b31

## 用途
kcLibraryAgentTypes.ts の再利用可能な処理。
- kcLibraryAgentTypes.ts の処理を他プロジェクトで再利用するとき。
- kcLibraryAgentTypes.ts の再利用可能な処理。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- kcLibraryAgentTypes.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル kcLibraryAgentTypes.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-teams/backend/src/platform/lib/kcLibraryAgentTypes.ts",
    "commit": "e27c924c226944d9fc2e7e3dd90a7a6a139b6f30",
    "sha256": "d4b8f96ae095cbd8f94e0b082b6c1ff19026a5b8c076aef974aaa18ec7bcdd61",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-teams/backend/src/platform/lib/kcLibraryAgentTypes.ts"
  },
  "provenance": [
    {
      "file": "kcLibraryAgentTypes.ts",
      "path": "narekomu-ai-agent-teams/backend/src/platform/lib/kcLibraryAgentTypes.ts",
      "commit": "e27c924c226944d9fc2e7e3dd90a7a6a139b6f30",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
