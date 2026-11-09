# codeInterpreterArtifactExpiry

ID: f23dbd43-1c57-4339-9d33-185db7b895ca
Revision: 1
Fingerprint: d7c8f8b99b5fd8d5fa528735c9e1b81ba6208f190104b256716dbcf7c60c13fc

## 用途
Azure Code Interpreter コンテナ成果物（cfile_*）の UI 期限（分）
- codeInterpreterArtifactExpiry の処理を他プロジェクトで再利用するとき。
- Azure Code Interpreter コンテナ成果物（cfile_*）の UI 期限（分）

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- codeInterpreterArtifactExpiry.ts
- agentCoreCiCost.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 同梱ファイル(codeInterpreterArtifactExpiry.ts, agentCoreCiCost.ts)を同じディレクトリに配置する。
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
- 対象アプリの型チェックを実行する。
- 使用例の入出力を確認する。

## 検証記録
状態: current
- typecheck: Node v24.12.0; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/frontend/src/utils/codeInterpreterArtifactExpiry.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "5480bcf381fa92726eee87981b7fd4ce855059f50058e3f55c93f971d03bec22",
    "modified": true,
    "scannedFrom": "narekomu-ai-chatbot/frontend/src/utils/codeInterpreterArtifactExpiry.ts"
  },
  "provenance": [
    {
      "file": "codeInterpreterArtifactExpiry.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/codeInterpreterArtifactExpiry.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出（相対import書き換えあり）。"
    },
    {
      "file": "agentCoreCiCost.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/agentCoreCiCost.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出（相対import書き換えあり）。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
