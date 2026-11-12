# jwwSidecar（narekomu-ai-agent-studio 2）

ID: 8ebe79f6-f55f-4ad0-b122-b484afd7fa77
Revision: 1
Fingerprint: 689066030368b1af222749449bb9162f4120428bb46d152da65f2c174f20bdff

## 用途
Azure GPT-4o accepts 10 images per request.
- jwwSidecar.ts の処理を他プロジェクトで再利用するとき。
- Azure GPT-4o accepts 10 images per request.

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- jwwSidecar.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル jwwSidecar.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-agent-studio/frontend/src/utils/jwwSidecar.ts",
    "commit": "2d2849b5a561c0f279762d96d407200be614d803",
    "sha256": "d4e598088491ec27c572af89b8a87df5fa72faa6de218be90a7a27e9e34e2d7d",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-agent-studio/frontend/src/utils/jwwSidecar.ts"
  },
  "provenance": [
    {
      "file": "jwwSidecar.ts",
      "path": "narekomu-ai-agent-studio/frontend/src/utils/jwwSidecar.ts",
      "commit": "2d2849b5a561c0f279762d96d407200be614d803",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
