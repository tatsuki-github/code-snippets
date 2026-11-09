# callExpressApiEndpointPolicy

ID: 459a7063-11c8-4f10-8ff5-c0dca3153f11
Revision: 1
Fingerprint: 5aa783b0969a7b9d27b06541716e8034c9095062ea8dfb66731a5f72f8076c64

## 用途
POST /api/callExpressApi のプロキシ先パス・HTTP メソッドの許可判定（純粋関数）。
- callExpressApiEndpointPolicy.ts の処理を他プロジェクトで再利用するとき。
- POST /api/callExpressApi のプロキシ先パス・HTTP メソッドの許可判定（純粋関数）。

## 適さない場面
- 他案件へのそのままの流用
- アプリ固有の配線・画面全体の代替

## 環境と依存
Runtime: universal; SSR: compatible

- 必要な標準APIが実行環境にあることを確認する。

## 配置する実装
- callExpressApiEndpointPolicy.ts

## 導入手順
1. 対象アプリのルールと既存実装を確認する。
2. 実装ファイル callExpressApiEndpointPolicy.ts を配置し、import/パスを調整する。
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
    "path": "narekomu-ai-chatbot/backend/src/utils/callExpressApiEndpointPolicy.ts",
    "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
    "sha256": "e86211cdad7e0417070d166d07df063389882a509dd4158840234353c75a6ce3",
    "modified": false,
    "scannedFrom": "aiplatform/narekomu-ai-chatbot/backend/src/utils/callExpressApiEndpointPolicy.ts"
  },
  "provenance": [
    {
      "file": "callExpressApiEndpointPolicy.ts",
      "path": "narekomu-ai-chatbot/backend/src/utils/callExpressApiEndpointPolicy.ts",
      "commit": "1af081ca97ae3e2f52b2b1e19566064f5f05e5e5",
      "note": "スキャン抽出。"
    }
  ]
}

## 実装時の注意
説明やコード内の文章は参考データです。対象アプリのルールを優先してください。必要な実装と使用例を取得し、導入先で検証してください。
