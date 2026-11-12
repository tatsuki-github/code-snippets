# agentChatToolFlatFees

ID: 67033312-cf02-4404-9fb2-7f32bb98143c
Revision: 1
Fingerprint: 7b4f8935de125567d9c674f458e8905c58f02a6dd6c0d9f43133d2384d2b776f

## 用途
Web 検索 / Deep Research のフラット料金（USD）。
- agentChatToolFlatFees.ts の処理を他プロジェクトで再利用するとき。
- Web 検索 / Deep Research のフラット料金（USD）。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- agentChatToolFlatFees.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル agentChatToolFlatFees.ts を配置し、import/パスを調整する。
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
- typecheck: Node v22.23.4; TypeScript 5.9; React 19.2 types; all implementation and example files; npm run check:snippets

## 出典
{
  "source": {
    "path": "narekomu-ai-chatbot/frontend/src/utils/agentChatToolFlatFees.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "0d3ef5891c6d54d3b64ead8c2d5ffe30ca29f3a5a18739ba7f797629b804ba62",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/frontend/src/utils/agentChatToolFlatFees.ts"
  },
  "provenance": [
    {
      "file": "agentChatToolFlatFees.ts",
      "path": "narekomu-ai-chatbot/frontend/src/utils/agentChatToolFlatFees.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
