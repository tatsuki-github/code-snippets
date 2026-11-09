# promptCache

ID: 2943495d-a03f-4ebf-88ed-7204a2ca6cd4
Revision: 1
Fingerprint: 00b754e144a99fcc6bff62cdafad40ebe1b543e7561ecfa109b06e3ee13bf44c

## 用途
Azure OpenAI Responses API prompt caching helpers.
- promptCache.ts の処理を他プロジェクトで再利用するとき。
- Azure OpenAI Responses API prompt caching helpers.

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- promptCache.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル promptCache.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-studio/backend/src/utils/promptCache.ts",
    "commit": "2d2849b5a561c0f279762d96d407200be614d803",
    "sha256": "64aff3023f22f7393529e72dc03313a82111cdb5b4b8defb0630d4ad715a2370",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-studio/backend/src/utils/promptCache.ts"
  },
  "provenance": [
    {
      "file": "promptCache.ts",
      "path": "narekomu-ai-agent-studio/backend/src/utils/promptCache.ts",
      "commit": "2d2849b5a561c0f279762d96d407200be614d803",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
